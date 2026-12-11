import { NextResponse } from 'next/server';
import { amountInSmallestUnit, createPaymentReference, getAdminClient, getPaystackSecretKey } from '@/lib/paystack';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.mellsfashion.co.ke';

function inventorySetupError(error: { code?: string; message?: string } | null | undefined) {
  const message = error?.message || '';
  return ['PGRST202', '42P01', '42883', '42501'].includes(error?.code || '') || /reserve_order_inventory|release_expired_inventory|inventory_reservations|relation .* does not exist|could not find the function|permission denied/i.test(message);
}

export async function POST(req: Request) {
  let orderId: string | null = null;
  const supabase = getAdminClient();
  try {
    const body = await req.json();
    const { customer, items } = body;
    let authenticatedCustomerId: string | null = null;
    const authorization = req.headers.get('authorization');
    if (authorization?.startsWith('Bearer ')) {
      const { data: { user: authenticatedUser } } = await supabase.auth.getUser(authorization.slice(7));
      authenticatedCustomerId = authenticatedUser?.id || null;
    }
    if (!customer?.email || !customer?.firstName || !customer?.lastName || !customer?.phone || !customer?.address || !customer?.city) {
      return NextResponse.json({ message: 'Please complete all required customer and delivery details.' }, { status: 400 });
    }
    if (!Array.isArray(items) || items.length === 0 || items.some((item) => !item?.id || !Number.isInteger(item.quantity) || item.quantity < 1 || (item.variant_id != null && typeof item.variant_id !== 'string'))) {
      return NextResponse.json({ message: 'Your cart is empty or invalid.' }, { status: 400 });
    }

    const quantities = new Map<string, number>();
    for (const item of items as Array<{ id: string; quantity: number; variant_id?: string }>) { const key = `${item.id}:${item.variant_id || 'base'}`; quantities.set(key, (quantities.get(key) || 0) + item.quantity); }
    const productIds = [...new Set([...quantities.keys()].map((key) => key.split(':')[0]))];
    const { error: expiryError } = await supabase.rpc('release_expired_inventory');
    if (expiryError && inventorySetupError(expiryError)) {
      console.error('Inventory migration is not installed:', expiryError);
      return NextResponse.json({ message: 'Checkout inventory is not configured. Please apply inventory_migration.sql to the production Supabase project.' }, { status: 503 });
    }

    const { data: products, error: productError } = await supabase
      .from('products')
      .select('id, name, price, image_url, category, stock_quantity, reserved_quantity, variants')
      .in('id', productIds);
    if (productError) throw productError;
    if (!products || products.length !== productIds.length) return NextResponse.json({ message: 'One or more products are no longer available.' }, { status: 409 });

    const productMap = new Map(products.map((product) => [product.id, product]));
    for (const [key, quantity] of quantities) {
      const [id, variantId] = key.split(':');
      const product = productMap.get(id)!;
      const variant = variantId !== 'base' ? (product.variants || []).find((entry: any) => String(entry.id).toLowerCase() === variantId.toLowerCase()) : null;
      const stockQuantity = variant ? variant.stock_quantity : product.stock_quantity;
      const reservedQuantity = variant ? (variant.reserved_quantity || 0) : (product.reserved_quantity || 0);
      if (variantId !== 'base' && !variant) return NextResponse.json({ message: `${product.name} colour is no longer available.` }, { status: 409 });
      if (stockQuantity != null && stockQuantity - reservedQuantity < quantity) {
        return NextResponse.json({ message: `${product.name} has only ${Math.max(0, stockQuantity - reservedQuantity)} available.` }, { status: 409 });
      }
    }
    const verifiedItems = [...quantities].map(([key, quantity]) => { const [id, requestedVariantId] = key.split(':'); const product = productMap.get(id)!; const variant = requestedVariantId !== 'base' ? (product.variants || []).find((entry: any) => String(entry.id).toLowerCase() === requestedVariantId.toLowerCase()) : null; return { id, variant_id: requestedVariantId === 'base' ? undefined : String(variant!.id), quantity, name: product.name, colour: variant?.name, selectedColor: variant?.name, price: Number(product.price), image_url: variant?.image_url || product.image_url, category: product.category }; });
    const amountKes = verifiedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const paymentReference = createPaymentReference();

    const { data: order, error: orderError } = await supabase.from('orders').insert({
      customer_id: authenticatedCustomerId, phone_number: String(customer.phone).trim(), amount: amountKes, items: verifiedItems, status: 'pending', payment_provider: 'paystack', payment_reference: paymentReference,
      shipping_address: {
        name: `${customer.firstName} ${customer.lastName}`.trim(),
        email: String(customer.email).trim().toLowerCase(),
        phone: String(customer.phone).trim(),
        address: String(customer.address).trim(),
        city: String(customer.city).trim(),
      },
    }).select('id, order_number').single();
    if (orderError || !order) throw orderError || new Error('Unable to create order.');
    orderId = order.id;

    const { error: reservationError } = await supabase.rpc('reserve_order_inventory', {
      p_order_id: order.id,
      p_items: verifiedItems.map(({ id, variant_id, quantity }) => ({ id, variant_id, quantity })),
      p_expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });
    if (reservationError) {
      console.error('Inventory reservation failed:', reservationError);
      await supabase.from('orders').update({ status: 'failed' }).eq('id', order.id).eq('status', 'pending');
      if (inventorySetupError(reservationError)) {
        return NextResponse.json({ message: 'Checkout inventory is not configured. Please apply inventory_migration.sql to the production Supabase project.' }, { status: 503 });
      }
      return NextResponse.json({ message: reservationError.message.includes('OUT_OF_STOCK') ? 'One or more items are no longer available.' : /variant is no longer available/i.test(reservationError.message) ? 'A selected colour is no longer available. Please refresh your cart and choose an available colour.' : 'Unable to reserve your items. Please try again.' }, { status: 409 });
    }

    const paystackResponse = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST', headers: { Authorization: `Bearer ${getPaystackSecretKey()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: String(customer.email).trim().toLowerCase(), amount: String(amountInSmallestUnit(amountKes)), currency: 'KES', reference: paymentReference, callback_url: `${siteUrl}/payment/callback`, metadata: { order_id: order.id, payment_reference: paymentReference } }),
    });
    const paystackData = await paystackResponse.json();
    if (!paystackResponse.ok || !paystackData.status || !paystackData.data?.authorization_url) {
      await supabase.rpc('release_order_inventory', { p_order_id: order.id, p_expired: false });
      await supabase.from('orders').update({ status: 'failed' }).eq('id', order.id).eq('status', 'pending');
      return NextResponse.json({ message: paystackData.message || 'Paystack could not initialize the payment.' }, { status: 502 });
    }
    return NextResponse.json({ authorization_url: paystackData.data.authorization_url, reference: paymentReference, order_number: order.order_number });
  } catch (error) {
    console.error('Paystack initialization error:', error);
    if (orderId) {
      try { await supabase.rpc('release_order_inventory', { p_order_id: orderId, p_expired: false }); await supabase.from('orders').update({ status: 'failed' }).eq('id', orderId).eq('status', 'pending'); } catch {}
    }
    return NextResponse.json({ message: 'Unable to start payment. Please try again.' }, { status: 500 });
  }
}

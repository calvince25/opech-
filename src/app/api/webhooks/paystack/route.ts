import { NextResponse } from 'next/server';
import { getAdminClient, isValidPaystackSignature, releaseOrderInventory, settleVerifiedOrder, type PaystackTransaction } from '@/lib/paystack';
import { sendPaymentConfirmationEmail } from '@/lib/email';

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-paystack-signature') || '';
    if (!isValidPaystackSignature(rawBody, signature)) {
      return NextResponse.json({ message: 'Invalid signature.' }, { status: 401 });
    }
    const event = JSON.parse(rawBody) as { event?: string; data?: PaystackTransaction };
    if (!event.data) return NextResponse.json({ received: true });
    const supabase = getAdminClient();
    if (event.event === 'charge.success') {
      const result = await settleVerifiedOrder(supabase, event.data);
      await sendPaymentConfirmationEmail(supabase, result.orderId).catch((error) => console.error('Payment email skipped:', error));
    }
    else if (event.event === 'charge.failed' || event.event === 'charge.cancelled') {
      const orderId = event.data.metadata?.order_id;
      if (orderId) {
        await releaseOrderInventory(supabase, orderId);
        await supabase.from('orders').update({ status: 'failed' }).eq('id', orderId).eq('status', 'pending');
      }
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Paystack webhook error:', error);
    return NextResponse.json({ received: false }, { status: 500 });
  }
}

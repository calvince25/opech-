import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/paystack';

const PRODUCT_PATHS = [
  '/',
  '/shop',
  '/shop/[category]',
  '/crossbody-bags-kenya',
  '/genuine-leather-bags-kenya',
  '/leather-bags-nairobi',
  '/luxury-handbags-kenya',
  '/tote-bags-nairobi',
  '/womens-handbags-kenya',
];

const EDITABLE_FIELDS = [
  'name',
  'tagline',
  'description',
  'long_description',
  'price',
  'category',
  'image_url',
  'gallery',
  'features',
  'stock_quantity',
  'variants',
] as const;

type EditableField = (typeof EDITABLE_FIELDS)[number];

function invalidateProductPaths(id: string) {
  for (const path of PRODUCT_PATHS) revalidatePath(path, 'page');
  revalidatePath(`/product/${id}`, 'page');
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authorization = request.headers.get('authorization');
    if (!authorization?.startsWith('Bearer ')) {
      return NextResponse.json({ message: 'Authentication required.' }, { status: 401 });
    }

    const supabase = getAdminClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser(authorization.slice(7));
    if (userError || !user) return NextResponse.json({ message: 'Authentication required.' }, { status: 401 });

    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (profile?.role !== 'admin') return NextResponse.json({ message: 'Admin access required.' }, { status: 403 });

    const { id } = await params;
    if (!id || id.length > 100) return NextResponse.json({ message: 'Invalid product ID.' }, { status: 400 });

    const body = await request.json() as Record<string, unknown>;
    const update: Partial<Record<EditableField, unknown>> = {};
    for (const field of EDITABLE_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(body, field)) update[field] = body[field];
    }

    if (update.price !== undefined) {
      const price = Number(update.price);
      if (!Number.isFinite(price) || price < 0) {
        return NextResponse.json({ message: 'Price must be a nonnegative number.' }, { status: 400 });
      }
      update.price = price;
    }
    if (update.stock_quantity !== undefined && update.stock_quantity !== null) {
      const stock = Number(update.stock_quantity);
      if (!Number.isInteger(stock) || stock < 0) {
        return NextResponse.json({ message: 'Stock quantity must be a nonnegative whole number.' }, { status: 400 });
      }
      update.stock_quantity = stock;
    }
    if (update.variants !== undefined) {
      if (!Array.isArray(update.variants)) return NextResponse.json({ message: 'Variants must be an array.' }, { status: 400 });
      const variants = update.variants as Array<Record<string, unknown>>;
      for (const variant of variants) {
        if (!variant.id || !variant.name || !variant.image_url) return NextResponse.json({ message: 'Each colour needs an id, name and image.' }, { status: 400 });
        for (const field of ['stock_quantity', 'reserved_quantity']) {
          if (variant[field] != null && (!Number.isInteger(Number(variant[field])) || Number(variant[field]) < 0)) return NextResponse.json({ message: `Variant ${field} must be a nonnegative whole number.` }, { status: 400 });
        }
      }
      update.variants = variants.map((variant) => ({ ...variant, stock_quantity: variant.stock_quantity == null ? null : Number(variant.stock_quantity), reserved_quantity: Number(variant.reserved_quantity || 0) }));
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ message: 'No product changes were provided.' }, { status: 400 });
    }

    const { data: product, error } = await supabase
      .from('products')
      .update(update)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;

    invalidateProductPaths(id);
    return NextResponse.json({ product });
  } catch (error) {
    console.error('Product update error:', error);
    return NextResponse.json({ message: error instanceof Error ? error.message : 'Unable to save product.' }, { status: 500 });
  }
}

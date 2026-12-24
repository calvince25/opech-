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
] as const;

type EditableField = (typeof EDITABLE_FIELDS)[number];
type RouteContext = { params: Promise<{ id: string }> };
type AuthorizedAdmin =
  | { supabase: ReturnType<typeof getAdminClient> }
  | { response: NextResponse };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalidateProductPaths(id: string) {
  for (const path of PRODUCT_PATHS) revalidatePath(path, 'page');
  revalidatePath(`/product/${id}`, 'page');
}

async function authorizeAdmin(request: Request): Promise<AuthorizedAdmin> {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return { response: NextResponse.json({ message: 'Authentication required.' }, { status: 401 }) };
  }

  const supabase = getAdminClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser(authorization.slice(7));
  if (userError || !user) {
    return { response: NextResponse.json({ message: 'Authentication required.' }, { status: 401 }) };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError || profile?.role !== 'admin') {
    return { response: NextResponse.json({ message: 'Admin access required.' }, { status: 403 }) };
  }

  return { supabase };
}

function isProductAdminMigrationMissing(error: { code?: string; message?: string }) {
  return ['PGRST202', '42883'].includes(error.code || '')
    || /admin_update_product|admin_delete_product|schema cache|could not find the function/i.test(error.message || '');
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const auth = await authorizeAdmin(request);
    if ('response' in auth) return auth.response;
    const supabase = auth.supabase;

    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json({ message: 'Invalid product ID.' }, { status: 400 });
    }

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

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ message: 'No product changes were provided.' }, { status: 400 });
    }

    // One database transaction updates metadata and stock, reconciles the
    // reserved counter from active reservations, and prevents partial saves.
    const { data: product, error } = await supabase.rpc('admin_update_product', {
      p_product_id: id,
      p_updates: update,
    });
    if (error) {
      if (isProductAdminMigrationMissing(error)) {
        return NextResponse.json({
          message: 'Product inventory fixes are not installed in Supabase yet. Apply product_admin_migration.sql before retrying.',
        }, { status: 503 });
      }
      if (error.code === '23514') {
        return NextResponse.json({ message: error.message }, { status: 409 });
      }
      if (error.code === 'P0002') {
        return NextResponse.json({ message: 'Product not found.' }, { status: 404 });
      }
      throw error;
    }
    if (!product) return NextResponse.json({ message: 'Product not found.' }, { status: 404 });

    invalidateProductPaths(id);
    return NextResponse.json({ product });
  } catch (error) {
    console.error('Product update error:', error);
    return NextResponse.json({ message: error instanceof Error ? error.message : 'Unable to save product.' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    const auth = await authorizeAdmin(request);
    if ('response' in auth) return auth.response;
    const supabase = auth.supabase;

    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json({ message: 'Invalid product ID.' }, { status: 400 });
    }

    const { data: deleted, error } = await supabase.rpc('admin_delete_product', {
      p_product_id: id,
    });
    if (error) {
      if (isProductAdminMigrationMissing(error)) {
        return NextResponse.json({
          message: 'Safe product deletion is not installed in Supabase yet. Apply product_admin_migration.sql before retrying.',
        }, { status: 503 });
      }
      if (error.code === '23503') {
        return NextResponse.json({ message: error.message }, { status: 409 });
      }
      throw error;
    }
    if (!deleted) return NextResponse.json({ message: 'Product not found.' }, { status: 404 });

    invalidateProductPaths(id);
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error('Product deletion error:', error);
    return NextResponse.json({ message: error instanceof Error ? error.message : 'Unable to delete product.' }, { status: 500 });
  }
}

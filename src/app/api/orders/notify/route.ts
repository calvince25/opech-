import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/paystack';
import { sendDeliveryUpdateEmail } from '@/lib/email';

export async function POST(req: Request) {
  try {
    const authorization = req.headers.get('authorization');
    if (!authorization?.startsWith('Bearer ')) {
      return NextResponse.json({ message: 'Authentication required.' }, { status: 401 });
    }

    const supabase = getAdminClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser(authorization.slice(7));
    if (userError || !user) return NextResponse.json({ message: 'Authentication required.' }, { status: 401 });

    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (profile?.role !== 'admin') return NextResponse.json({ message: 'Admin access required.' }, { status: 403 });

    const body = await req.json() as { orderId?: string; status?: string };
    if (!body.orderId || !body.status || body.orderId.length > 100 || body.status.length > 50) {
      return NextResponse.json({ message: 'Invalid order notification request.' }, { status: 400 });
    }

    const sent = await sendDeliveryUpdateEmail(supabase, body.orderId, body.status);
    return NextResponse.json({ queued: sent });
  } catch (error) {
    console.error('Order notification error:', error);
    // Email delivery must not make an admin status update appear to fail.
    return NextResponse.json({ queued: false }, { status: 200 });
  }
}

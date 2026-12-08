import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/paystack';
import { sendPaidOrderEmails } from '@/lib/email';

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

    const body = await req.json() as { orderId?: string };
    if (!body.orderId || body.orderId.length > 100) {
      return NextResponse.json({ message: 'A valid order ID is required.' }, { status: 400 });
    }

    const result = await sendPaidOrderEmails(supabase, body.orderId);
    return NextResponse.json({ retried: true, ...result });
  } catch (error) {
    console.error('Paid-order email retry error:', error);
    return NextResponse.json({ message: 'Email retry could not be completed.' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { getAdminClient, releaseOrderInventory, settleVerifiedOrder, verifyPaystackTransaction } from '@/lib/paystack';
import { sendPaidOrderEmails } from '@/lib/email';

export async function GET(_req: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    const { reference } = await params;
    if (!reference || reference.length > 128) {
      return NextResponse.json({ success: false, message: 'Invalid payment reference.' }, { status: 400 });
    }
    const transaction = await verifyPaystackTransaction(reference);
    const supabase = getAdminClient();
    if (transaction.status !== 'success') {
      if (transaction.metadata?.order_id) {
        await releaseOrderInventory(supabase, transaction.metadata.order_id);
        await supabase.from('orders').update({ status: 'failed' }).eq('id', transaction.metadata.order_id).eq('status', 'pending');
      }
      return NextResponse.json({ success: false, message: 'Payment was not successful.' }, { status: 400 });
    }
    const result = await settleVerifiedOrder(supabase, transaction);
    await sendPaidOrderEmails(supabase, result.orderId).catch((error) => console.error('Paid-order emails skipped:', error));
    return NextResponse.json({ success: true, order: result.orderId, orderNumber: result.orderNumber, alreadyPaid: result.alreadyPaid });
  } catch (error) {
    console.error('Paystack verification error:', error);
    return NextResponse.json({ success: false, message: 'Payment could not be verified.' }, { status: 400 });
  }
}

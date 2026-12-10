import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

const RESEND_API_URL = 'https://api.resend.com/emails';
const SENDER = 'Mells Fashion <no-reply@mellsfashion.co.ke>';
const REPLY_TO = 'javelinemaureen@gmail.com';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.mellsfashion.co.ke';
const RETRY_DELAY_MS = 5 * 60 * 1000;
const STALE_PENDING_MS = 15 * 60 * 1000;

type OrderItem = {
  id?: string;
  name?: string;
  quantity?: number;
  price?: number | string;
  selectedColor?: string;
  color?: string;
};

type OrderRecord = {
  id: string;
  order_number?: string | null;
  created_at?: string | null;
  amount: number | string;
  status: string;
  payment_reference?: string | null;
  payment_verified_at?: string | null;
  customer_id?: string | null;
  items?: OrderItem[] | null;
  shipping_address?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
  } | null;
};

type ResendResult = { sent: boolean; error?: string };
type ClaimResult = { claimed: boolean; attempts: number };

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatKes(value: unknown): string {
  return Number(value || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatNairobi(value?: string | null): string {
  if (!value) return 'Not recorded';
  return new Intl.DateTimeFormat('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'long', timeStyle: 'short' }).format(new Date(value)) + ' EAT';
}

function formatItems(items: OrderItem[] | null | undefined): string {
  if (!items?.length) return '<p style="font-size:15px;line-height:1.6">Product details are available in your order account.</p>';
  const rows = items.map((item) => {
    const quantity = Number(item.quantity || 0);
    const colour = item.selectedColor || item.color;
    const price = Number(item.price || 0);
    return `<tr><td style="padding:10px 8px;border-bottom:1px solid #e7e5e4">${escapeHtml(item.name || 'Mells Fashion item')}${colour ? `<br><small style="color:#78716c">Colour: ${escapeHtml(colour)}</small>` : ''}</td><td style="padding:10px 8px;border-bottom:1px solid #e7e5e4;text-align:center">${quantity}</td><td style="padding:10px 8px;border-bottom:1px solid #e7e5e4;text-align:right">KES ${formatKes(price)}</td><td style="padding:10px 8px;border-bottom:1px solid #e7e5e4;text-align:right">KES ${formatKes(price * quantity)}</td></tr>`;
  }).join('');
  return `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#f5f2eb"><th style="padding:10px 8px;text-align:left">Item</th><th style="padding:10px 8px;text-align:center">Qty</th><th style="padding:10px 8px;text-align:right">Unit price</th><th style="padding:10px 8px;text-align:right">Line total</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function deliveryDetails(shipping: OrderRecord['shipping_address']): string {
  if (!shipping) return '<p style="font-size:15px;line-height:1.6">Delivery details were not provided.</p>';
  return `<p style="font-size:15px;line-height:1.6"><strong>Delivery details</strong><br>${escapeHtml(shipping.name || '')}<br>${escapeHtml(shipping.phone || '')}<br>${escapeHtml(shipping.address || '')}<br>${escapeHtml(shipping.city || '')}</p>`;
}

async function sendResendEmail(to: string, subject: string, html: string): Promise<ResendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false, error: 'RESEND_API_KEY is not configured.' };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: SENDER,
        to: [to],
        reply_to: REPLY_TO,
        subject,
        html,
      }),
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) {
      const responseText = await response.text().catch(() => '');
      return { sent: false, error: `Resend returned HTTP ${response.status}${responseText ? `: ${responseText.slice(0, 300)}` : ''}` };
    }
    return { sent: true };
  } catch (error) {
    return { sent: false, error: error instanceof Error ? error.message : 'Resend request failed.' };
  } finally {
    clearTimeout(timeout);
  }
}

async function getOrder(supabase: SupabaseClient, orderId: string): Promise<OrderRecord | null> {
  const { data, error } = await supabase
    .from('orders')
    .select('id, order_number, created_at, amount, status, payment_reference, payment_verified_at, customer_id, items, shipping_address')
    .eq('id', orderId)
    .maybeSingle();
  if (error) {
    console.error('Could not load order for transactional email:', error.message);
    return null;
  }
  return data as OrderRecord | null;
}

async function getConfiguredAdministratorEmail(supabase: SupabaseClient): Promise<string | null> {
  const { data, error } = await supabase.from('site_settings').select('email').eq('id', 1).maybeSingle();
  if (error) {
    console.error('Could not load configured administrator email:', error.message);
    return null;
  }
  const email = typeof data?.email === 'string' ? data.email.trim() : '';
  return email || null;
}

async function claimNotification(
  supabase: SupabaseClient,
  orderId: string,
  notificationType: string,
  recipient: string,
): Promise<ClaimResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const { error: insertError } = await supabase.from('email_notifications').insert({
    order_id: orderId,
    notification_type: notificationType,
    recipient,
    status: 'pending',
    attempts: 1,
    last_attempt_at: nowIso,
    next_retry_at: null,
  });
  if (!insertError) return { claimed: true, attempts: 1 };
  if (insertError.code !== '23505') {
    console.error('Could not claim transactional email notification:', insertError.message);
    return { claimed: false, attempts: 0 };
  }

  const { data: existing, error: readError } = await supabase
    .from('email_notifications')
    .select('status, attempts, next_retry_at, last_attempt_at')
    .eq('order_id', orderId)
    .eq('notification_type', notificationType)
    .maybeSingle();
  if (readError || !existing) return { claimed: false, attempts: 0 };
  if (existing.status === 'sent') return { claimed: false, attempts: Number(existing.attempts || 0) };
  if (existing.status === 'pending') {
    const lastAttempt = existing.last_attempt_at ? new Date(existing.last_attempt_at).getTime() : 0;
    if (lastAttempt && now.getTime() - lastAttempt < STALE_PENDING_MS) {
      return { claimed: false, attempts: Number(existing.attempts || 0) };
    }
  }
  if (existing.next_retry_at && new Date(existing.next_retry_at).getTime() > now.getTime()) {
    return { claimed: false, attempts: Number(existing.attempts || 0) };
  }

  const attempts = Number(existing.attempts || 0) + 1;
  const { data: reclaimed, error: reclaimError } = await supabase
    .from('email_notifications')
    .update({ status: 'pending', recipient, attempts, last_attempt_at: nowIso, next_retry_at: null, last_error: null })
    .eq('order_id', orderId)
    .eq('notification_type', notificationType)
    .in('status', ['failed', 'pending'])
    .select('order_id')
    .maybeSingle();
  if (reclaimError || !reclaimed) return { claimed: false, attempts };
  return { claimed: true, attempts };
}

async function finishNotification(
  supabase: SupabaseClient,
  orderId: string,
  notificationType: string,
  result: ResendResult,
): Promise<void> {
  if (result.sent) {
    await supabase.from('email_notifications').update({
      status: 'sent',
      sent_at: new Date().toISOString(),
      last_error: null,
      next_retry_at: null,
    }).eq('order_id', orderId).eq('notification_type', notificationType);
    return;
  }
  await supabase.from('email_notifications').update({
    status: 'failed',
    last_error: result.error || 'Email delivery failed.',
    next_retry_at: new Date(Date.now() + RETRY_DELAY_MS).toISOString(),
  }).eq('order_id', orderId).eq('notification_type', notificationType);
}

async function sendOnce(
  supabase: SupabaseClient,
  orderId: string,
  notificationType: string,
  subject: string,
  html: string,
  to: string | null,
): Promise<boolean> {
  const claim = await claimNotification(supabase, orderId, notificationType, to || 'unconfigured');
  if (!claim.claimed) return false;
  const result = to
    ? await sendResendEmail(to, subject, html)
    : { sent: false, error: 'Recipient is not configured.' };
  await finishNotification(supabase, orderId, notificationType, result);
  if (!result.sent) console.error(`${notificationType} delivery failed on attempt ${claim.attempts}:`, result.error);
  return result.sent;
}

function emailLayout(title: string, content: string) {
  return `<!doctype html><html><body style="margin:0;background:#f5f2eb;color:#2c2a26;font-family:Arial,sans-serif"><div style="max-width:680px;margin:0 auto;padding:24px 14px"><div style="background:#1c1917;color:#fff;padding:24px;text-align:center;letter-spacing:3px;font-size:18px;font-weight:700">MELLS FASHION</div><div style="background:#fff;padding:28px 22px"><h1 style="font-family:Georgia,serif;font-weight:400;font-size:28px;margin:0 0 20px">${escapeHtml(title)}</h1>${content}</div><p style="color:#78716c;font-size:12px;line-height:1.6;text-align:center">Reply to this email to reach our customer care team.</p></div></body></html>`;
}

function paidOrderHtml(order: OrderRecord, heading: string, includeAccountLink: boolean): string {
  const shipping = order.shipping_address;
  const customerName = shipping?.name || 'there';
  const accountLink = includeAccountLink
    ? `<p style="font-size:15px;line-height:1.6"><a href="${escapeHtml(`${SITE_URL}/dashboard`)}" style="color:#1c1917;font-weight:700">View your order in your Mells Fashion account</a></p>`
    : '';
  return emailLayout(heading, `<p style="font-size:16px;line-height:1.6">Hello ${escapeHtml(customerName)},</p><p style="font-size:15px;line-height:1.6">Your payment has been verified successfully by Paystack. Your order is confirmed.</p><p style="font-size:15px;line-height:1.6"><strong>Order number:</strong> ${escapeHtml(order.order_number || order.id)}<br><strong>Order placed:</strong> ${formatNairobi(order.created_at)}<br><strong>Payment verified:</strong> ${formatNairobi(order.payment_verified_at)}<br><strong>Payment status:</strong> Paid<br><strong>Total amount paid:</strong> KES ${formatKes(order.amount)}<br><strong>Payment reference:</strong> ${escapeHtml(order.payment_reference || 'Recorded securely')}</p>${formatItems(order.items)}${deliveryDetails(shipping)}${accountLink}`);
}

function adminOrderHtml(order: OrderRecord): string {
  const shipping = order.shipping_address;
  return emailLayout('New paid order', `<p style="font-size:15px;line-height:1.6"><strong>Order number:</strong> ${escapeHtml(order.order_number || order.id)}<br><strong>Order placed:</strong> ${formatNairobi(order.created_at)}<br><strong>Payment verified:</strong> ${formatNairobi(order.payment_verified_at)}<br><strong>Payment status:</strong> Paid<br><strong>Total amount:</strong> KES ${formatKes(order.amount)}<br><strong>Customer email:</strong> ${escapeHtml(shipping?.email || 'Not provided')}<br><strong>Customer phone:</strong> ${escapeHtml(shipping?.phone || 'Not provided')}</p>${formatItems(order.items)}${deliveryDetails(shipping)}<p style="font-size:15px;line-height:1.6"><a href="${escapeHtml(`${SITE_URL}/admin`)}" style="color:#1c1917;font-weight:700">Open the admin dashboard</a></p>`);
}

export async function sendPaidOrderEmails(supabase: SupabaseClient, orderId: string) {
  const order = await getOrder(supabase, orderId);
  if (!order || !['paid', 'completed'].includes(order.status) || !order.payment_verified_at) {
    console.warn('Paid-order email skipped because the order is not server-verified and paid:', orderId);
    return { customerSent: false, administratorSent: false };
  }

  const customerEmail = order.shipping_address?.email || null;
  const administratorEmail = await getConfiguredAdministratorEmail(supabase);
  const customerSent = await sendOnce(
    supabase,
    order.id,
    'payment_confirmation',
    `Order confirmed — ${order.order_number || order.id}`,
    paidOrderHtml(order, 'Your order is confirmed', Boolean(order.customer_id)),
    customerEmail,
  );
  const administratorSent = await sendOnce(
    supabase,
    order.id,
    'administrator_order_notification',
    `New paid order — ${order.order_number || order.id}`,
    adminOrderHtml(order),
    administratorEmail,
  );
  return { customerSent, administratorSent };
}

export async function sendDeliveryUpdateEmail(supabase: SupabaseClient, orderId: string, status: string) {
  const order = await getOrder(supabase, orderId);
  const shipping = order?.shipping_address;
  if (!order || !shipping?.email) return false;
  const readableStatus = status.replaceAll('_', ' ');
  const html = emailLayout('Your order status has changed', `<p style="font-size:16px;line-height:1.6">Hello ${escapeHtml(shipping.name || 'there')},</p><p style="font-size:16px;line-height:1.6">Order <strong>${escapeHtml(order.order_number || order.id)}</strong> is now marked as <strong>${escapeHtml(readableStatus)}</strong>.</p><p style="font-size:16px;line-height:1.6">Reply to this email if you need help with your delivery.</p>`);
  return sendOnce(supabase, order.id, `delivery_update:${status}`, `Order update — ${order.order_number || order.id}`, html, shipping.email);
}

export const transactionalEmailConfig = {
  sender: SENDER,
  replyTo: REPLY_TO,
};

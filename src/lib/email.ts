import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

const RESEND_API_URL = 'https://api.resend.com/emails';
const SENDER = 'Mells Fashion <no-reply@mellsfashion.co.ke>';
const REPLY_TO = 'javelinemaureen@gmail.com';

type OrderRecord = {
  id: string;
  amount: number | string;
  status: string;
  payment_reference?: string | null;
  shipping_address?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
  } | null;
};

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

async function sendResendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('RESEND_API_KEY is not configured; transactional email was skipped.');
    return false;
  }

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
      console.error('Resend email failed with status:', response.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Resend email request failed:', error);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function getOrder(supabase: SupabaseClient, orderId: string): Promise<OrderRecord | null> {
  const { data, error } = await supabase
    .from('orders')
    .select('id, amount, status, payment_reference, shipping_address')
    .eq('id', orderId)
    .maybeSingle();
  if (error) {
    console.error('Could not load order for transactional email:', error.message);
    return null;
  }
  return data as OrderRecord | null;
}

async function claimNotification(supabase: SupabaseClient, orderId: string, notificationType: string): Promise<boolean> {
  const { error } = await supabase
    .from('email_notifications')
    .insert({ order_id: orderId, notification_type: notificationType });
  if (!error) return true;
  if (error.code === '23505') return false;
  console.error('Could not claim transactional email notification:', error.message);
  return false;
}

async function finishNotification(supabase: SupabaseClient, orderId: string, notificationType: string, sent: boolean) {
  if (sent) {
    await supabase
      .from('email_notifications')
      .update({ sent_at: new Date().toISOString() })
      .eq('order_id', orderId)
      .eq('notification_type', notificationType);
  } else {
    await supabase
      .from('email_notifications')
      .delete()
      .eq('order_id', orderId)
      .eq('notification_type', notificationType);
  }
}

async function sendOnce(
  supabase: SupabaseClient,
  orderId: string,
  notificationType: string,
  subject: string,
  html: string,
  to: string,
): Promise<boolean> {
  if (!to || !process.env.RESEND_API_KEY) return false;
  const claimed = await claimNotification(supabase, orderId, notificationType);
  if (!claimed) return false;
  const sent = await sendResendEmail(to, subject, html);
  await finishNotification(supabase, orderId, notificationType, sent);
  return sent;
}

function emailLayout(title: string, content: string) {
  return `<!doctype html><html><body style="margin:0;background:#f5f2eb;color:#2c2a26;font-family:Arial,sans-serif"><div style="max-width:620px;margin:0 auto;padding:32px 20px"><div style="background:#1c1917;color:#fff;padding:24px;text-align:center;letter-spacing:3px;font-size:18px;font-weight:700">MELLS FASHION</div><div style="background:#fff;padding:32px 28px"><h1 style="font-family:Georgia,serif;font-weight:400;font-size:28px;margin:0 0 20px">${escapeHtml(title)}</h1>${content}</div><p style="color:#78716c;font-size:12px;line-height:1.6;text-align:center">Reply to this email to reach our customer care team.</p></div></body></html>`;
}

export async function sendOrderConfirmationEmail(supabase: SupabaseClient, orderId: string) {
  const order = await getOrder(supabase, orderId);
  const shipping = order?.shipping_address;
  if (!order || !shipping?.email) return false;
  const name = shipping.name || 'there';
  const html = emailLayout('We received your order', `<p style="font-size:16px;line-height:1.6">Hello ${escapeHtml(name)},</p><p style="font-size:16px;line-height:1.6">Thank you for choosing Mel's Fashion. Your order has been received and is awaiting payment confirmation.</p><p style="font-size:16px;line-height:1.6"><strong>Order:</strong> ${escapeHtml(order.id)}<br><strong>Amount:</strong> KES ${Number(order.amount).toLocaleString()}</p><p style="font-size:16px;line-height:1.6">We will send another email when your payment is confirmed.</p>`);
  return sendOnce(supabase, order.id, 'order_confirmation', `Order received — ${order.id}`, html, shipping.email);
}

export async function sendPaymentConfirmationEmail(supabase: SupabaseClient, orderId: string) {
  const order = await getOrder(supabase, orderId);
  const shipping = order?.shipping_address;
  if (!order || !shipping?.email) return false;
  const html = emailLayout('Payment confirmed', `<p style="font-size:16px;line-height:1.6">Hello ${escapeHtml(shipping.name || 'there')},</p><p style="font-size:16px;line-height:1.6">Your payment for order <strong>${escapeHtml(order.id)}</strong> was confirmed successfully.</p><p style="font-size:16px;line-height:1.6"><strong>Amount paid:</strong> KES ${Number(order.amount).toLocaleString()}<br><strong>Payment reference:</strong> ${escapeHtml(order.payment_reference || 'Recorded securely')}</p><p style="font-size:16px;line-height:1.6">We will contact you with delivery updates.</p>`);
  return sendOnce(supabase, order.id, 'payment_confirmation', `Payment confirmed — ${order.id}`, html, shipping.email);
}

export async function sendDeliveryUpdateEmail(supabase: SupabaseClient, orderId: string, status: string) {
  const order = await getOrder(supabase, orderId);
  const shipping = order?.shipping_address;
  if (!order || !shipping?.email) return false;
  const readableStatus = status.replaceAll('_', ' ');
  const html = emailLayout('Your order status has changed', `<p style="font-size:16px;line-height:1.6">Hello ${escapeHtml(shipping.name || 'there')},</p><p style="font-size:16px;line-height:1.6">Order <strong>${escapeHtml(order.id)}</strong> is now marked as <strong>${escapeHtml(readableStatus)}</strong>.</p><p style="font-size:16px;line-height:1.6">Reply to this email if you need help with your delivery.</p>`);
  return sendOnce(supabase, order.id, `delivery_update:${status}`, `Order update — ${order.id}`, html, shipping.email);
}

export const transactionalEmailConfig = {
  sender: SENDER,
  replyTo: REPLY_TO,
};

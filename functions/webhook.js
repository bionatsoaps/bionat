const SHOP = 'bionatsoap@gmail.com';
const FROM = 'BioNat <orders@bionat.co.in>'; // bionat.co.in must be verified in Resend
const done = status => new Response(null, { status });
const hexToBytes = h => /^[0-9a-f]{64}$/.test(h) ? Uint8Array.from(h.match(/../g), x => parseInt(x, 16)) : null;

export async function onRequestPost({ request, env }) {
  const secret = env.RAZORPAY_WEBHOOK_SECRET;
  const raw = await request.arrayBuffer(); // exact bytes Razorpay signed
  const sig = hexToBytes(request.headers.get('x-razorpay-signature') || '');
  if (!secret || !sig) return done(401);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('HMAC', key, sig, raw))) return done(401);

  const body = JSON.parse(new TextDecoder().decode(raw));
  if (body.event !== 'order.paid') return done(200);
  const order = body.payload.order.entity, pay = body.payload.payment.entity, n = order.notes || {};
  if (!n.items) return done(200); // an order from your other website

  const amount = 'Rs ' + order.amount / 100;
  const address = [n.address, n.landmark, n.city, n.state, n.pincode].filter(Boolean).join(', ');
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'order-paid/' + order.id // stops a retry sending a second email
      },
      body: JSON.stringify({
        from: FROM, to: [n.email], bcc: [SHOP], reply_to: SHOP,
        subject: `Your BioNat order is confirmed (${order.id})`,
        text: `Hi ${n.name},\n\nThank you for your order. We have received your payment.\n\nItems: ${n.items}\nAmount: ${amount}\nPayment ID: ${pay.id}\nDeliver to: ${address}\nPhone: ${n.phone}\n\nQuestions? Reply to this email or WhatsApp us on 9591935443.\n\nBioNat, Bengaluru`
      })
    });
    if (!r.ok) throw new Error(r.status + ' ' + (await r.text()));
  } catch (err) {
    console.error('Email failed', err);
    return done(500); // Razorpay will try again
  }

  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_ID: id } = env;
  if (token && id) {
    try {
      const r = await fetch(`https://graph.facebook.com/v23.0/${id}/messages`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: '91' + n.phone, type: 'template', template: {
          name: 'order_confirmation', language: { code: 'en' },
          components: [{ type: 'body', parameters: [n.name, n.items, amount, pay.id, address].map(t => ({ type: 'text', text: String(t).replace(/\s+/g, ' ') })) }] } })
      });
      if (!r.ok) console.error('WhatsApp failed', await r.text());
    } catch (err) { console.error('WhatsApp failed', err); }
  }
  return done(200);
}

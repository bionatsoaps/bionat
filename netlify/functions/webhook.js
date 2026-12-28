const crypto = require('crypto');
const nodemailer = require('nodemailer');
const SHOP = 'bionatsoap@gmail.com';

exports.handler = async (e) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const raw = Buffer.from(e.body || '', e.isBase64Encoded ? 'base64' : 'utf8');
  const got = Buffer.from(e.headers['x-razorpay-signature'] || '');
  const want = Buffer.from(secret ? crypto.createHmac('sha256', secret).update(raw).digest('hex') : '');
  if (!secret || got.length !== want.length || !crypto.timingSafeEqual(got, want)) return { statusCode: 401 };

  const body = JSON.parse(raw.toString());
  if (body.event !== 'order.paid') return { statusCode: 200 };
  const order = body.payload.order.entity, pay = body.payload.payment.entity, n = order.notes || {};
  if (!n.items) return { statusCode: 200 }; // an order from your other website

  const amount = 'Rs ' + order.amount / 100;
  const address = [n.address, n.landmark, n.city, n.state, n.pincode].filter(Boolean).join(', ');
  try {
    await nodemailer.createTransport({ service: 'gmail', auth: { user: SHOP, pass: process.env.GMAIL_APP_PASSWORD } }).sendMail({
      from: `BioNat <${SHOP}>`, to: n.email, bcc: SHOP,
      subject: `Your BioNat order is confirmed (${order.id})`,
      text: `Hi ${n.name},\n\nThank you for your order. We have received your payment.\n\nItems: ${n.items}\nAmount: ${amount}\nPayment ID: ${pay.id}\nDeliver to: ${address}\nPhone: ${n.phone}\n\nQuestions? Reply to this email or WhatsApp us on 9591935443.\n\nBioNat, Bengaluru`
    });
  } catch (err) {
    console.error('Email failed', err);
    return { statusCode: 500 }; // Razorpay will try again
  }

  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_ID: id } = process.env;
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
  return { statusCode: 200 };
};

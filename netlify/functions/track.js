const crypto = require('crypto');
const { connectLambda, getStore } = require('@netlify/blobs');
const STEPS = ['Order received', 'Packed', 'Dispatched', 'Delivered'];
const reply = (code, data) => ({ statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(data) });
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

exports.handler = async (e) => {
  try {
    if (e.httpMethod !== 'POST') return reply(405, {});
    connectLambda(e);
    const b = JSON.parse(e.body || '{}');
    const id = String(b.id || '').trim();
    if (!/^order_[A-Za-z0-9]+$/.test(id)) return reply(400, { error: 'Please check your order ID. It starts with order_' });
    const admin = b.password !== undefined;
    if (admin && !(process.env.ADMIN_PASSWORD && same(b.password, process.env.ADMIN_PASSWORD))) return reply(401, { error: 'Wrong password.' });
    const auth = 'Basic ' + Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64');
    const r = await fetch('https://api.razorpay.com/v1/orders/' + id, { headers: { Authorization: auth } });
    const o = await r.json();
    const n = (r.ok && o.notes) || {};
    if (!n.items || (!admin && n.phone !== String(b.phone || '').replace(/\D/g, '').slice(-10)))
      return reply(404, { error: 'No order found with these details.' });
    const store = getStore('tracking');
    if (admin && b.status) {
      if (!STEPS.includes(b.status)) return reply(400, { error: 'Unknown status.' });
      await store.setJSON(id, { status: b.status, courier: String(b.courier || '').slice(0, 60), number: String(b.number || '').slice(0, 60), date: new Date().toISOString().slice(0, 10) });
    }
    const t = (await store.get(id, { type: 'json' })) || {};
    return reply(200, { paid: o.status === 'paid', items: n.items, amount: o.amount / 100, status: t.status || STEPS[0], courier: t.courier || '', number: t.number || '', date: t.date || '', ...(admin ? { name: n.name, phone: n.phone, address: [n.address, n.landmark, n.city, n.state, n.pincode].filter(Boolean).join(', ') } : {}) });
  } catch (err) {
    console.error(err);
    return reply(500, { error: 'Something went wrong. Please try again.' });
  }
};

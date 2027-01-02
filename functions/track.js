const STEPS = ['Order received', 'Packed', 'Dispatched', 'Delivered'];
const reply = (status, data) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

// Compare hashes so the check takes the same time whatever is typed
const same = async (a, b) => {
  const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
};

export async function onRequest({ request, env }) {
  try {
    if (request.method !== 'POST') return reply(405, {});
    const b = JSON.parse((await request.text()) || '{}');
    const id = String(b.id || '').trim();
    if (!/^order_[A-Za-z0-9]+$/.test(id)) return reply(400, { error: 'Please check your order ID. It starts with order_' });
    const admin = b.password !== undefined;
    if (admin && !(env.ADMIN_PASSWORD && (await same(b.password, env.ADMIN_PASSWORD)))) return reply(401, { error: 'Wrong password.' });
    const auth = 'Basic ' + btoa(String(env.RAZORPAY_KEY_ID || '').trim() + ':' + String(env.RAZORPAY_KEY_SECRET || '').trim());
    const r = await fetch('https://api.razorpay.com/v1/orders/' + id, { headers: { Authorization: auth } });
    const o = await r.json();
    const n = (r.ok && o.notes) || {};
    if (!n.items || (!admin && n.phone !== String(b.phone || '').replace(/\D/g, '').slice(-10)))
      return reply(404, { error: 'No order found with these details.' });
    if (admin && b.status) {
      if (!STEPS.includes(b.status)) return reply(400, { error: 'Unknown status.' });
      await env.DB.prepare('INSERT OR REPLACE INTO tracking (id, status, courier, number, date) VALUES (?, ?, ?, ?, ?)')
        .bind(id, b.status, String(b.courier || '').slice(0, 60), String(b.number || '').slice(0, 60), new Date().toISOString().slice(0, 10)).run();
    }
    const t = (await env.DB.prepare('SELECT status, courier, number, date FROM tracking WHERE id = ?').bind(id).first()) || {};
    return reply(200, { paid: o.status === 'paid', items: n.items, amount: o.amount / 100, status: t.status || STEPS[0], courier: t.courier || '', number: t.number || '', date: t.date || '', ...(admin ? { name: n.name, phone: n.phone, address: [n.address, n.landmark, n.city, n.state, n.pincode].filter(Boolean).join(', ') } : {}) });
  } catch (err) {
    console.error(err);
    return reply(500, { error: 'Something went wrong. Please try again.' });
  }
}

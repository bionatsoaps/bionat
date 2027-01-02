const PRICE = 163, IDS = ['sandal', 'charcoal', 'aloe', 'papaya', 'rose'];
const NAMES = { sandal: 'Royal Heritage', charcoal: 'Charcoal', aloe: 'Aloe Vera', papaya: 'Papaya', rose: 'Rose' };
const reply = (status, data) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  try {
    const { cart, cust } = await request.json();
    const items = Object.entries(cart).filter(([i, q]) => IDS.includes(i) && Number.isInteger(q) && q > 0 && q <= 100000);
    const bars = items.reduce((s, [, q]) => s + q, 0);
    const v = k => String((cust || {})[k] || '').trim().slice(0, 250);
    if (!bars || !['first', 'last', 'email', 'phone', 'address', 'city', 'state', 'pin'].every(v) || !/^[6-9]\d{9}$/.test(v('phone')) || !/^[1-9]\d{5}$/.test(v('pin')))
      return reply(400, { error: 'Please check your contact and delivery details.' });
    const key = String(env.RAZORPAY_KEY_ID || '').trim();
    const secret = String(env.RAZORPAY_KEY_SECRET || '').trim();
    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(key + ':' + secret) },
      body: JSON.stringify({ amount: (Math.floor(bars / 4) * 599 + (bars % 4) * PRICE) * 100, currency: 'INR', notes: {
        items: items.map(([i, q]) => NAMES[i] + ' x' + q).join(', ') + (bars >= 4 ? ' + free sample' : ''),
        name: (v('first') + ' ' + v('last')).slice(0, 250), phone: v('phone'), email: v('email'),
        address: v('address'), landmark: v('landmark'), city: v('city'), state: v('state'), pincode: v('pin') } })
    });
    const o = await r.json();
    if (!r.ok) {
      console.error('Razorpay refused. Key ID used:', key, '| secret length:', secret.length);
      throw new Error(o.error && o.error.description);
    }
    return reply(200, { key, id: o.id, amount: o.amount });
  } catch (err) {
    console.error(err);
    return reply(500, { error: 'Could not start payment. Please try again.' });
  }
}

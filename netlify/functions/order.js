const PRICE = 163, IDS = ['sandal','charcoal','aloe','papaya','rose'];
exports.handler = async (e) => {
  if (e.httpMethod !== 'POST') return { statusCode: 405 };
  try {
    const { cart, cust } = JSON.parse(e.body);
    const items = Object.entries(cart).filter(([i, q]) => IDS.includes(i) && Number.isInteger(q) && q > 0 && q <= 50);
    const bars = items.reduce((s, [, q]) => s + q, 0);
    if (!bars || !cust || !['name','phone','address'].every(k => String(cust[k] || '').trim()))
      return { statusCode: 400, body: '{"error":"Please fill in your name, phone and address."}' };
    const key = process.env.RAZORPAY_KEY_ID;
    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(key + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64') },
      body: JSON.stringify({ amount: bars * PRICE * 100, currency: 'INR', notes: {
        items: items.map(([i, q]) => i + ' x' + q).join(', ') + (bars >= 4 ? ' + free sample' : ''),
        name: String(cust.name).slice(0, 250), phone: String(cust.phone).slice(0, 20), address: String(cust.address).slice(0, 500) } })
    });
    const o = await r.json();
    if (!r.ok) throw new Error(o.error && o.error.description);
    return { statusCode: 200, body: JSON.stringify({ key, id: o.id, amount: o.amount }) };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: '{"error":"Could not start payment. Please try again."}' };
  }
};

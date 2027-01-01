const PRICE = 163, IDS = ['sandal','charcoal','aloe','papaya','rose'];
exports.handler = async (e) => {
  if (e.httpMethod !== 'POST') return { statusCode: 405 };
  try {
    const { cart, cust } = JSON.parse(e.body);
    const items = Object.entries(cart).filter(([i, q]) => IDS.includes(i) && Number.isInteger(q) && q > 0 && q <= 100000);
    const bars = items.reduce((s, [, q]) => s + q, 0);
    const v = k => String((cust || {})[k] || '').trim().slice(0, 250);
    if (!bars || !['first','last','email','phone','address','city','state','pin'].every(v) || !/^[6-9]\d{9}$/.test(v('phone')) || !/^[1-9]\d{5}$/.test(v('pin')))
      return { statusCode: 400, body: '{"error":"Please check your contact and delivery details."}' };
    const key = process.env.RAZORPAY_KEY_ID;
    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(key + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64') },
      body: JSON.stringify({ amount: (Math.floor(bars / 4) * 599 + (bars % 4) * PRICE) * 100, currency: 'INR', notes: {
        items: items.map(([i, q]) => ({sandal:'Royal Heritage',charcoal:'Charcoal',aloe:'Aloe Vera',papaya:'Papaya',rose:'Rose'})[i] + ' x' + q).join(', ') + (bars >= 4 ? ' + free sample' : ''),
        name: (v('first') + ' ' + v('last')).slice(0, 250), phone: v('phone'), email: v('email'),
        address: v('address'), landmark: v('landmark'), city: v('city'), state: v('state'), pincode: v('pin') } })
    });
    const o = await r.json();
    if (!r.ok) throw new Error(o.error && o.error.description);
    return { statusCode: 200, body: JSON.stringify({ key, id: o.id, amount: o.amount }) };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: '{"error":"Could not start payment. Please try again."}' };
  }
};

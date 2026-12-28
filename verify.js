const crypto = require('crypto');
exports.handler = async (e) => {
  try {
    const b = JSON.parse(e.body);
    const want = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(b.razorpay_order_id + '|' + b.razorpay_payment_id).digest('hex');
    return { statusCode: want === b.razorpay_signature ? 200 : 400, body: '{}' };
  } catch (err) { return { statusCode: 400, body: '{}' }; }
};

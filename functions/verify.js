const enc = new TextEncoder();
const hexToBytes = h => /^[0-9a-f]{64}$/.test(h) ? Uint8Array.from(h.match(/../g), x => parseInt(x, 16)) : null;

export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json();
    const secret = String(env.RAZORPAY_KEY_SECRET || '').trim();
    const sig = hexToBytes(String(b.razorpay_signature || ''));
    if (!secret || !sig) return Response.json({}, { status: 400 });
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('HMAC', key, sig, enc.encode(b.razorpay_order_id + '|' + b.razorpay_payment_id));
    return Response.json({}, { status: ok ? 200 : 400 });
  } catch (err) {
    return Response.json({}, { status: 400 });
  }
}

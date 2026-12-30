const { connectLambda, getStore } = require('@netlify/blobs');

exports.handler = async (e) => {
  try {
    connectLambda(e);
    const store = getStore('reviews');
    if (e.httpMethod === 'POST') {
      const b = JSON.parse(e.body || '{}');
      const name = String(b.name || '').trim().slice(0, 40);
      const text = String(b.text || '').trim().slice(0, 500);
      const stars = Number(b.stars);
      if (b.website || !name || text.length < 3 || !Number.isInteger(stars) || stars < 1 || stars > 5)
        return { statusCode: 400, body: '{}' };
      await store.setJSON(Date.now() + '-' + Math.random().toString(36).slice(2, 8), { name, text, stars, date: new Date().toISOString().slice(0, 10) });
      return { statusCode: 200, body: '{}' };
    }
    const { blobs } = await store.list();
    const keys = blobs.map(x => x.key).sort().reverse().slice(0, 100);
    const all = await Promise.all(keys.map(k => store.get(k, { type: 'json' })));
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(all.filter(Boolean)) };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: '{}' };
  }
};

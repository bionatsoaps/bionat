export async function onRequestGet({ env }) {
  try {
    const { results } = await env.DB.prepare('SELECT name, text, stars, date FROM reviews ORDER BY id DESC LIMIT 100').all();
    return Response.json(results);
  } catch (err) {
    console.error(err);
    return Response.json({}, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const b = JSON.parse((await request.text()) || '{}');
    const name = String(b.name || '').trim().slice(0, 40);
    const text = String(b.text || '').trim().slice(0, 500);
    const stars = Number(b.stars);
    if (b.website || !name || text.length < 3 || !Number.isInteger(stars) || stars < 1 || stars > 5)
      return Response.json({}, { status: 400 });
    await env.DB.prepare('INSERT INTO reviews (id, name, text, stars, date) VALUES (?, ?, ?, ?, ?)')
      .bind(Date.now() + '-' + crypto.randomUUID().slice(0, 6), name, text, stars, new Date().toISOString().slice(0, 10)).run();
    return Response.json({});
  } catch (err) {
    console.error(err);
    return Response.json({}, { status: 500 });
  }
}

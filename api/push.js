// Sends Web Push notifications so Cipher alerts arrive even when the app is fully closed.
// Vercel env vars needed: VAPID_PUBLIC, VAPID_PRIVATE, SUPABASE_URL, SUPABASE_ANON_KEY
const webpush = require('web-push');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'POST') { res.status(405).json({ ok:false }); return; }
  const e = process.env;
  if (!e.VAPID_PRIVATE || !e.VAPID_PUBLIC || !e.SUPABASE_URL || !e.SUPABASE_ANON_KEY) { res.status(200).json({ ok:false, reason:'not configured' }); return; }
  webpush.setVapidDetails('mailto:cipher@magicwinter.app', e.VAPID_PUBLIC, e.VAPID_PRIVATE);
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { body = {}; } }
  body = body || {};
  const H = { apikey:e.SUPABASE_ANON_KEY, Authorization:'Bearer '+e.SUPABASE_ANON_KEY };
  const base = e.SUPABASE_URL.replace(/\/$/,'') + '/rest/v1/push_subs';
  let subs = [];
  try {
    if (body.kind === 'ann') {
      const r = await fetch(base + '?select=endpoint,sub', { headers:H });
      subs = r.ok ? await r.json() : [];
    } else {
      const to = (Array.isArray(body.to) ? body.to : []).filter(n => /^\d{4,12}$/.test(n)).slice(0,100);
      if (!to.length) { res.status(200).json({ ok:true, sent:0 }); return; }
      const inlist = to.map(n => '"'+n+'"').join(',');
      const r = await fetch(base + '?select=endpoint,sub&num=in.(' + inlist + ')', { headers:H });
      subs = r.ok ? await r.json() : [];
    }
  } catch (_) { subs = []; }
  const payload = JSON.stringify({
    title: String(body.title||'Cipher').slice(0,80),
    body: String(body.body||'New message').slice(0,160),
    tag: String(body.tag||body.num||'msg').slice(0,60),
    num: String(body.num||''),
    kind: body.kind==='ann' ? 'ann' : 'msg'
  });
  let sent = 0;
  await Promise.all(subs.map(async s => {
    try { await webpush.sendNotification(s.sub, payload); sent++; }
    catch (err) {
      if (err && (err.statusCode === 410 || err.statusCode === 404)) {
        try { await fetch(base + '?endpoint=eq.' + encodeURIComponent(s.endpoint), { method:'DELETE', headers:H }); } catch (_) {}
      }
    }
  }));
  res.status(200).json({ ok:true, sent });
};

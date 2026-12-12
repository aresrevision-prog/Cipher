// Cipher AI proxy — powers Cipher AI chat and the timetable screenshot reader.
// Keeps the Gemini key server-side. Set GEMINI_API_KEY in Vercel env.
module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  const key = process.env.GEMINI_API_KEY;
  if (!key) { res.status(500).json({ error: 'AI not set up yet — add GEMINI_API_KEY in Vercel' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { body = {}; } }
  const { mode, messages, image, text } = body || {};
  const model = 'gemini-3.5-flash';

  let contents, systemInstruction, generationConfig;
  if (mode === 'timetable') {
    if (!image || !image.data) { res.status(400).json({ error: 'no image' }); return; }
    systemInstruction = { parts: [{ text:
      'You read a school timetable from a screenshot and output ONLY a JSON array (no prose, no markdown fences). ' +
      'Each element: {"day":1-5 (Monday=1 ... Friday=5),"time":"HH:MM" 24-hour start time of the lesson,"title":subject name,"cls":class/set code or "","teacher":teacher name or "","loc":room or ""}. ' +
      'Include every lesson cell you can read. Skip registration, break, lunch and empty cells. If the screenshot shows only one day, still use the correct day number. Output just the array.' }] };
    contents = [{ role: 'user', parts: [
      { text: text || 'Extract every lesson from this timetable screenshot as JSON.' },
      { inlineData: { mimeType: image.mime || 'image/jpeg', data: image.data } }
    ] }];
    generationConfig = { temperature: 0, maxOutputTokens: 8192 };
  } else {
    systemInstruction = { parts: [{ text:
      'You are Cipher AI, a friendly, concise assistant built into the Cipher app, used mostly by students. ' +
      'Help with homework, explanations, studying, writing and general questions. Explain clearly and briefly. ' +
      'You have no internet access and cannot see the user\'s files or messages. Do not help bypass school filters or access blocked sites.' }] };
    contents = (messages || []).filter(m => m && m.content).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content).slice(0, 8000) }]
    }));
    if (!contents.length) { res.status(400).json({ error: 'no message' }); return; }
    generationConfig = { temperature: 0.7, maxOutputTokens: 1200 };
  }

  const models = [model, 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];
  const payload = JSON.stringify({ contents, systemInstruction, generationConfig });
  try {
    let j = null, ok = false, lastErr = 'AI error';
    for (const mdl of models) {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + mdl + ':generateContent?key=' + encodeURIComponent(key);
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload });
      j = await r.json();
      if (r.ok) { ok = true; break; }
      lastErr = (j && j.error && j.error.message) || 'AI error';
      // Only try the next model when THIS model is the problem (not found / unsupported); stop on key/quota errors.
      if (!/not found|not supported|does not exist|unsupported|invalid model/i.test(lastErr)) break;
    }
    if (!ok) { res.status(502).json({ error: lastErr }); return; }
    const out = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [])
      .map(p => p.text || '').join('').trim();
    if (mode === 'timetable') {
      let arr = [];
      const m = out.match(/\[[\s\S]*\]/);
      try { arr = JSON.parse(m ? m[0] : out); } catch (_) { arr = []; }
      res.status(200).json({ entries: Array.isArray(arr) ? arr : [] });
    } else {
      res.status(200).json({ text: out || '(no reply)' });
    }
  } catch (e) {
    res.status(500).json({ error: String(e && e.message || e) });
  }
}

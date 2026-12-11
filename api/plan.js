// Vercel serverless function: builds a workout plan with Google's Gemini API.
// The API key lives only here, in the GEMINI_API_KEY environment variable (Vercel → Settings → Environment Variables).
// The page sends structured settings, not a free-form prompt, so this endpoint can't be used as a general AI proxy.

const MAX_IMAGES = 6;
const MAX_IMAGE_B64 = 1_500_000; // ~1.1 MB per frame
const MAX_NOTES = 6000;
const hits = new Map(); // best-effort per-IP limit (resets when the function cold-starts)

function limited(ip) {
  const now = Date.now(), win = 10 * 60 * 1000, max = 8;
  const arr = (hits.get(ip) || []).filter(t => now - t < win);
  arr.push(now); hits.set(ip, arr);
  return arr.length > max;
}

const pick = (v, list, d) => (list.includes(v) ? v : d);

function buildPrompt(b, k) {
  return `You are a certified strength coach. From the workout video frames (if any) and the notes below, identify the exercises shown or described, then build a weekly training plan.
Person: level ${b.lvl}, goal "${b.goal}", ${b.days} training days a week, ${b.len} minutes per session, currently training at ${b.mode}.
Make ${Math.min(b.days, 4)} distinct sessions that rotate across their training days. Keep the video's exercises at the core, fill gaps for balance, and fit each session in ${b.len} minutes.
For every exercise give both a gym version and a home version (bodyweight or household items, no machines).
Notes from the person about the video:
"""${b.notes || '(none, use the frames)'}"""
${k ? `${k} still frames from the video are attached in time order. Ignore any on-screen logos or usernames.` : 'No frames attached.'}
Reply with JSON only, no prose: {"title":"short plan name","summary":"one sentence on what the video showed and how the plan uses it","sessions":[{"name":"short name","focus":"muscles or aim","items":[{"gym":"exercise","home":"exercise","sets":3,"reps":"8-10","rest":90,"cue":"one short form cue"}]}]}`;
}

async function callGemini(model, key, parts) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
    }),
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ code: 'method_not_allowed' });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ code: 'no_api_key', message: 'GEMINI_API_KEY is not set on the server.' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).json({ code: 'rate_limited' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ code: 'invalid_request' });

  const body = {
    notes: String(b.notes || '').slice(0, MAX_NOTES),
    lvl: pick(b.lvl, ['Beginner', 'Intermediate', 'Advanced'], 'Intermediate'),
    goal: pick(b.goal, ['Build muscle', 'Get stronger', 'General fitness', 'Lose fat'], 'General fitness'),
    mode: pick(b.mode, ['gym', 'home'], 'gym'),
    days: Math.max(1, Math.min(7, parseInt(b.days) || 3)),
    len: Math.max(10, Math.min(120, parseInt(b.len) || 45)),
  };
  const images = (Array.isArray(b.images) ? b.images : [])
    .filter(s => typeof s === 'string' && /^[A-Za-z0-9+/=]+$/.test(s) && s.length <= MAX_IMAGE_B64)
    .slice(0, MAX_IMAGES);
  if (!body.notes && !images.length) return res.status(400).json({ code: 'invalid_request', message: 'Send a video or a description.' });

  const parts = [{ text: buildPrompt(body, images.length) }, ...images.map(data => ({ inline_data: { mime_type: 'image/jpeg', data } }))];

  // Model names change over time: try the configured one, then Google's aliases, then ask Google which flash models exist.
  const tried = new Set();
  const order = [process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean);
  let last = null, listed = false;
  for (let i = 0; i < order.length && tried.size < 5; i++) {
    const m = order[i];
    if (tried.has(m)) continue;
    tried.add(m);
    try {
      last = await callGemini(m, key, parts);
      last.model = m;
    } catch (e) {
      last = { status: 0, data: { error: { message: String(e && e.message || e) } }, model: m };
      continue;
    }
    if (last.status === 404 || last.status >= 500) {
      if (last.status === 404 && !listed) { // discover current model names once
        listed = true;
        try {
          const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
          const j = await r.json();
          const names = (j.models || [])
            .filter(x => (x.supportedGenerationMethods || []).includes('generateContent') && /flash/.test(x.name) && !/image|tts|audio|live|embedding/.test(x.name))
            .map(x => x.name.replace(/^models\//, ''));
          names.sort((a, b) => (/lite/.test(a) - /lite/.test(b)) || (/preview|exp/.test(a) - /preview|exp/.test(b)));
          order.push(...names.slice(0, 3));
        } catch {}
      }
      continue; // try the next model
    }
    break;
  }

  const { status, data } = last || {};
  const gmsg = String(data?.error?.message || '').slice(0, 160);
  const detail = `Gemini ${status || 'no response'}${last?.model ? ' on ' + last.model : ''}${gmsg ? ': ' + gmsg : ''}`;
  if (status === 429) return res.status(429).json({ code: 'rate_limited', detail });
  if (status === 400 || status === 401 || status === 403) {
    if (/api key|permission|unauthori[sz]ed/i.test(gmsg)) return res.status(500).json({ code: 'bad_api_key', detail });
    return res.status(400).json({ code: 'refused', detail });
  }
  if (status !== 200) return res.status(502).json({ code: 'upstream_error', detail });

  const cand = data?.candidates?.[0];
  if (!cand || cand.finishReason === 'SAFETY') return res.status(400).json({ code: 'refused' });
  const text = (cand.content?.parts || []).map(p => p.text || '').join('');
  let plan = null;
  try { plan = JSON.parse(text); } catch {
    const m = text.match(/\{[\s\S]*\}/);
    try { plan = m ? JSON.parse(m[0]) : null; } catch { plan = null; }
  }
  if (!plan) return res.status(502).json({ code: 'invalid_json' });
  return res.status(200).json({ plan });
};

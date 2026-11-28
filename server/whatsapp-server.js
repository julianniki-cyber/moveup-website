/*
  MOVE UP Fitness Studio: WhatsApp server (optional).

  - /send      the dashboard posts follow-ups here; they go out through the WhatsApp Business Cloud API
  - /chat      AI auto-reply tester used by Studio Desk > Auto-reply
  - /webhook   Meta posts incoming WhatsApp messages here; the AI answers them automatically
  - /facts     the fact sheet the AI answers from, edited in Studio Desk
  - /inbox     incoming questions and the replies that were sent

  Needs Node.js 18 or newer.
  Start:  cd server  then  npm install  then  npm start
  Setup:  copy .env.example to .env and fill in your keys (see README.md).
*/
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/* ---------- load .env without extra packages ---------- */
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  });
}

const PORT = Number(process.env.PORT || 8787);
const TOKEN = process.env.WA_TOKEN || '';
const PHONE_ID = process.env.WA_PHONE_NUMBER_ID || '';
const API_VERSION = process.env.WA_API_VERSION || 'v21.0';
const ALLOW_ORIGIN = process.env.ALLOW_ORIGIN || '*';
const DRY_RUN = process.env.DRY_RUN === '1';
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const VERIFY_TOKEN = process.env.WA_VERIFY_TOKEN || '';
const APP_SECRET = process.env.WA_APP_SECRET || '';
// Hosting dashboards make it easy to paste a key with spaces, line breaks or quotes: strip them.
const rawAiKey = process.env.ANTHROPIC_API_KEY || '';
const cleanAiKey = rawAiKey.replace(/\s+/g, '').replace(/^["']+|["']+$/g, '');
if (cleanAiKey) process.env.ANTHROPIC_API_KEY = cleanAiKey;
const AI_READY = Boolean(cleanAiKey);
// Shown on /health to help spot a bad paste. Never shows the key itself.
const AI_KEY_CHECK = !cleanAiKey ? 'missing'
  : !cleanAiKey.startsWith('sk-ant-') ? 'does not start with sk-ant-'
  : cleanAiKey !== rawAiKey ? 'cleaned (had spaces or quotes)' : 'ok';

// Loaded after .env so the SDK sees ANTHROPIC_API_KEY.
const ai = require('./ai-reply');

/* ---------- auto-reply state, kept in files next to this script ---------- */
const factsPath = path.join(__dirname, 'studio-facts.md');
const botPath = path.join(__dirname, 'bot.json');
const inboxPath = path.join(__dirname, 'inbox.json');
function readJSON(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; } }
function writeJSON(file, data) { fs.writeFileSync(file, JSON.stringify(data, null, 2)); }
function readFacts() { try { return fs.readFileSync(factsPath, 'utf8'); } catch (e) { return ''; } }
const bot = Object.assign({ autoReply: true }, readJSON(botPath, {}));
// inbox: { [phone]: { name, updatedAt, handoff, turns: [{ role, text, at, topic? }] } }
const inbox = readJSON(inboxPath, {});
const seenIds = new Set();

// Limits AI test-chat requests per visitor, so a shared demo link can't run up the bill.
const CHAT_LIMIT = Number(process.env.CHAT_LIMIT_PER_HOUR || 40);
const chatHits = {};
function chatAllowed(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now();
  const hits = (chatHits[ip] || []).filter((t) => now - t < 3600 * 1000);
  if (hits.length >= CHAT_LIMIT) { chatHits[ip] = hits; return false; }
  hits.push(now); chatHits[ip] = hits;
  return true;
}

// Maps each dashboard message type to a template approved in Meta Business Manager.
const templatesPath = path.join(__dirname, 'templates.json');
const TEMPLATES = fs.existsSync(templatesPath) ? JSON.parse(fs.readFileSync(templatesPath, 'utf8')) : {};

const configured = Boolean(TOKEN && PHONE_ID);

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ALLOW_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key'
  });
  res.end(JSON.stringify(body));
}

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 200000) { reject(new Error('Request too large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

async function readBody(req) {
  const raw = await readRaw(req);
  try { return raw.length ? JSON.parse(raw.toString('utf8')) : {}; } catch (e) { throw new Error('Body is not valid JSON'); }
}

// When ADMIN_KEY is set, dashboard routes need it in the X-Admin-Key header.
function allowed(req) {
  if (!ADMIN_KEY) return true;
  const got = Buffer.from(String(req.headers['x-admin-key'] || ''));
  const want = Buffer.from(ADMIN_KEY);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// Meta signs each webhook call with the app secret.
function signatureOk(req, raw) {
  if (!APP_SECRET) return true;
  const sig = String(req.headers['x-hub-signature-256'] || '');
  const expected = 'sha256=' + crypto.createHmac('sha256', APP_SECRET).update(raw).digest('hex');
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

function mask(phone) { return String(phone).slice(0, -4) + '****'; }

/* ---------- incoming WhatsApp messages ---------- */
const HANDOFF_TEXT = 'Thanks for your message! Our team will reply to you here shortly.';
const queues = {}; // one message at a time per person, so replies stay in order

function remember(phone, name, turn) {
  const c = inbox[phone] || (inbox[phone] = { name: name || '', turns: [], handoff: false });
  if (name) c.name = name;
  c.turns.push(turn);
  if (c.turns.length > 40) c.turns = c.turns.slice(-40);
  c.updatedAt = turn.at;
  if (turn.role === 'assistant' && turn.handoff) c.handoff = true;
  // keep the 200 most recent conversations
  const keys = Object.keys(inbox);
  if (keys.length > 200) {
    keys.sort((a, b) => String(inbox[a].updatedAt).localeCompare(String(inbox[b].updatedAt)));
    keys.slice(0, keys.length - 200).forEach((k) => delete inbox[k]);
  }
  writeJSON(inboxPath, inbox);
}

async function answerIncoming(phone, name, msg) {
  const at = new Date().toISOString();
  const text = msg.type === 'text' ? msg.text.body : msg.type === 'button' ? msg.button.text : msg.type === 'interactive'
    ? ((msg.interactive.button_reply || msg.interactive.list_reply || {}).title || '') : '';
  const earlier = (inbox[phone] && inbox[phone].turns) || [];
  remember(phone, name, { role: 'user', text: text || '[' + msg.type + ' message]', at });
  if (!bot.autoReply) return;

  let out;
  if (!text) {
    out = { reply: 'Thanks! I can only read text messages here. Our team will check this and reply shortly.', handoff: true, topic: 'other' };
  } else {
    try {
      const recent = earlier.filter((t) => Date.now() - Date.parse(t.at) < 24 * 3600 * 1000);
      out = await ai.generateReply({ facts: readFacts(), history: recent, message: text });
    } catch (err) {
      console.error(at, 'AI reply failed:', ai.describeError(err));
      out = { reply: HANDOFF_TEXT, handoff: true, topic: 'other' };
    }
  }
  try {
    await sendWhatsApp({ to: phone, text: out.reply });
    remember(phone, name, { role: 'assistant', text: out.reply, at: new Date().toISOString(), topic: out.topic, handoff: out.handoff });
    console.log(at, 'auto-replied to', mask(phone), '·', out.topic + (out.handoff ? ' · needs staff' : ''));
  } catch (err) {
    console.error(at, 'reply to', mask(phone), 'failed:', err.message);
  }
}

function handleWebhook(body) {
  (body.entry || []).forEach((entry) => (entry.changes || []).forEach((change) => {
    const v = change.value || {};
    const names = {};
    (v.contacts || []).forEach((c) => { names[c.wa_id] = c.profile && c.profile.name; });
    (v.messages || []).forEach((msg) => {
      if (seenIds.has(msg.id)) return; // Meta can deliver the same message twice
      seenIds.add(msg.id);
      if (seenIds.size > 5000) seenIds.delete(seenIds.values().next().value);
      const phone = msg.from;
      queues[phone] = (queues[phone] || Promise.resolve()).then(() => answerIncoming(phone, names[phone], msg));
    });
  }));
}

// Builds the Cloud API payload: an approved template when one is mapped, otherwise plain text.
function buildPayload({ to, text, templateKey, vars }) {
  const tpl = templateKey && TEMPLATES[templateKey];
  if (tpl && tpl.name) {
    const params = (tpl.params || []).map((p) => ({ type: 'text', text: String((vars && vars[p]) ?? '') || '-' }));
    return {
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: tpl.name,
        language: { code: tpl.language || 'en' },
        components: params.length ? [{ type: 'body', parameters: params }] : []
      }
    };
  }
  // Free text is only delivered inside a 24-hour window after the person last messaged you.
  return { messaging_product: 'whatsapp', to, type: 'text', text: { body: text, preview_url: false } };
}

async function sendWhatsApp(msg) {
  const payload = buildPayload(msg);
  if (DRY_RUN) {
    console.log('[dry run]', JSON.stringify(payload));
    return { id: 'dry-run-' + Date.now() };
  }
  if (!configured) throw new Error('WA_TOKEN and WA_PHONE_NUMBER_ID are not set in server/.env');
  const url = `https://graph.facebook.com/${API_VERSION}/${PHONE_ID}/messages`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) {
    const reason = (json.error && (json.error.error_data && json.error.error_data.details || json.error.message)) || `WhatsApp replied ${r.status}`;
    throw new Error(reason);
  }
  return { id: json.messages && json.messages[0] && json.messages[0].id };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (req.method === 'OPTIONS') return send(res, 204, {});

  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, { ok: true, configured: configured || DRY_RUN, dryRun: DRY_RUN, templates: Object.keys(TEMPLATES), ai: AI_READY, aiKeyCheck: AI_KEY_CHECK, aiKeyLength: cleanAiKey.length, aiKeyFingerprint: cleanAiKey ? crypto.createHash('sha256').update(cleanAiKey).digest('hex').slice(0, 8) : '',aiModel: ai.MODEL, autoReply: bot.autoReply, webhook: Boolean(VERIFY_TOKEN), keyRequired: Boolean(ADMIN_KEY) });
  }

  // Meta checks the webhook address once when you connect it.
  if (req.method === 'GET' && url.pathname === '/webhook') {
    const ok = VERIFY_TOKEN && url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === VERIFY_TOKEN;
    res.writeHead(ok ? 200 : 403, { 'Content-Type': 'text/plain' });
    return res.end(ok ? String(url.searchParams.get('hub.challenge') || '') : 'Forbidden');
  }

  if (req.method === 'POST' && url.pathname === '/webhook') {
    let raw;
    try { raw = await readRaw(req); } catch (e) { return send(res, 413, { ok: false }); }
    if (!signatureOk(req, raw)) return send(res, 401, { ok: false, error: 'Bad signature' });
    send(res, 200, { ok: true }); // answer Meta straight away, then reply in the background
    try { handleWebhook(JSON.parse(raw.toString('utf8'))); } catch (e) { console.error('Webhook body was not valid JSON'); }
    return;
  }

  if (!allowed(req)) return send(res, 401, { ok: false, error: 'Wrong or missing server key' });

  if (req.method === 'POST' && url.pathname === '/chat') {
    try {
      const body = await readBody(req);
      const message = String(body.message || '').trim();
      if (!message) return send(res, 400, { ok: false, error: 'Type a question first' });
      if (!AI_READY) return send(res, 503, { ok: false, error: 'Add ANTHROPIC_API_KEY to server/.env and restart the server' });
      if (!chatAllowed(req)) return send(res, 429, { ok: false, error: 'Demo limit reached for this hour. Try again later.' });
      const facts = typeof body.facts === 'string' && body.facts.trim() ? body.facts : readFacts();
      const out = await ai.generateReply({ facts, history: Array.isArray(body.history) ? body.history : [], message: message.slice(0, 2000) });
      return send(res, 200, Object.assign({ ok: true }, out));
    } catch (err) {
      const why = ai.describeError(err);
      console.error(new Date().toISOString(), 'chat failed:', why);
      return send(res, 502, { ok: false, error: why });
    }
  }

  if (req.method === 'GET' && url.pathname === '/facts') {
    return send(res, 200, { ok: true, facts: readFacts(), autoReply: bot.autoReply });
  }

  if (req.method === 'POST' && url.pathname === '/facts') {
    try {
      const body = await readBody(req);
      if (typeof body.facts === 'string') fs.writeFileSync(factsPath, body.facts.slice(0, 30000));
      if (typeof body.autoReply === 'boolean') { bot.autoReply = body.autoReply; writeJSON(botPath, bot); }
      return send(res, 200, { ok: true, autoReply: bot.autoReply });
    } catch (err) {
      return send(res, 400, { ok: false, error: err.message });
    }
  }

  if (req.method === 'GET' && url.pathname === '/inbox') {
    const list = Object.keys(inbox).map((phone) => Object.assign({ phone }, inbox[phone]))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return send(res, 200, { ok: true, conversations: list });
  }

  if (req.method === 'POST' && url.pathname === '/inbox/done') {
    const body = await readBody(req).catch(() => ({}));
    const c = inbox[String(body.phone || '')];
    if (c) { c.handoff = false; writeJSON(inboxPath, inbox); }
    return send(res, 200, { ok: true });
  }

  if (req.method === 'POST' && url.pathname === '/send') {
    try {
      const body = await readBody(req);
      const to = String(body.to || '').replace(/\D/g, '');
      if (to.length < 11) return send(res, 400, { ok: false, error: 'Phone number must include the country code' });
      if (!body.text && !(body.templateKey && TEMPLATES[body.templateKey])) return send(res, 400, { ok: false, error: 'Nothing to send' });
      const result = await sendWhatsApp({ to, text: body.text, templateKey: body.templateKey, vars: body.vars });
      console.log(new Date().toISOString(), 'sent', body.templateKey || 'text', 'to', to.slice(0, -4) + '****');
      return send(res, 200, { ok: true, id: result.id });
    } catch (err) {
      console.error(new Date().toISOString(), 'failed:', err.message);
      return send(res, 502, { ok: false, error: err.message });
    }
  }

  send(res, 404, { ok: false, error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`MOVE UP WhatsApp server on http://localhost:${PORT}`);
  console.log(DRY_RUN ? 'DRY RUN: messages are printed here, not sent.' : configured ? 'Connected to WhatsApp Cloud API.' : 'WhatsApp keys missing: fill in server/.env');
  console.log(AI_READY ? 'AI auto-reply ready (' + ai.MODEL + ').' : 'AI auto-reply off: add ANTHROPIC_API_KEY to server/.env');
});

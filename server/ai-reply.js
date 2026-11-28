/*
  MOVE UP Fitness Studio: AI auto-reply for WhatsApp questions.

  Answers a customer's message from the studio fact sheet (studio-facts.md,
  editable in Studio Desk > Auto-reply) using Claude. When the answer is not in
  the fact sheet, or the person wants to book, pay, complain or talk to someone,
  the reply says the team will get back to them and the chat is flagged for staff.

  Needs ANTHROPIC_API_KEY in server/.env.
*/
'use strict';

const Anthropic = require('@anthropic-ai/sdk');

const MODEL = process.env.AI_MODEL || 'claude-opus-5-5';

const TOPICS = ['pricing', 'timings', 'location', 'offer', 'programs', 'facilities', 'trainers', 'ladies', 'joining', 'greeting', 'other'];

const REPLY_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: 'The WhatsApp message to send to the customer.' },
    handoff: { type: 'boolean', description: 'True when a staff member needs to follow up personally.' },
    topic: { type: 'string', enum: TOPICS }
  },
  required: ['reply', 'handoff', 'topic'],
  additionalProperties: false
};

const INSTRUCTIONS = `You answer WhatsApp messages for MOVE UP Fitness Studio, a unisex gym. The people writing are possible members and current members.

How to answer:
- Use only the studio fact sheet below. Never invent prices, discounts, timings, addresses, trainer names or dates. If something is not in the fact sheet, say you will check with the team and they will message back shortly, and set handoff to true.
- Set handoff to true when the person wants to book a visit or trial, join or pay, asks for a call, has a complaint, has an injury or medical condition, or asks something the fact sheet does not cover. Still answer whatever part you can.
- Reply in the language and style the person used. People here often write Tamil or Hindi in English letters, or mix them with English; match that.
- Keep it short and friendly, like a helpful front-desk person on WhatsApp: usually 1 to 4 short lines. Plain text. WhatsApp *bold* is fine for a price or time. At most one emoji.
- Do not give medical or diet prescriptions; suggest they speak with a coach.
- When it fits, end with one simple next step, such as claiming the Founding Member offer or visiting for a walkthrough.
- Latency-sensitive; begin your visible answer immediately.

Studio fact sheet:
`;

let client;
function getClient() {
  if (!client) client = new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

/*
  generateReply({ facts, history, message })
  history: earlier turns, oldest first: [{ role: 'user' | 'assistant', text }]
  Resolves with { reply, handoff, topic }.
*/
async function generateReply({ facts, history, message }) {
  const messages = (history || []).slice(-10)
    .filter((t) => t && t.text && (t.role === 'user' || t.role === 'assistant'))
    .map((t) => ({ role: t.role, content: String(t.text) }));
  messages.push({ role: 'user', content: String(message) });
  // The API needs the conversation to start with the customer.
  while (messages.length && messages[0].role !== 'user') messages.shift();

  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: REPLY_SCHEMA } },
    // The instructions and fact sheet stay the same between messages, so they are cached.
    system: [{ type: 'text', text: INSTRUCTIONS + String(facts || '').trim(), cache_control: { type: 'ephemeral' } }],
    messages
  });

  if (response.stop_reason === 'refusal') {
    return { reply: 'Thanks for your message. Our team will get back to you shortly.', handoff: true, topic: 'other' };
  }
  const textBlock = response.content.find((b) => b.type === 'text');
  let out;
  try { out = JSON.parse(textBlock ? textBlock.text : ''); } catch (e) { out = null; }
  if (!out || !out.reply) {
    return { reply: 'Thanks for your message. Our team will get back to you shortly.', handoff: true, topic: 'other' };
  }
  return { reply: String(out.reply).trim(), handoff: Boolean(out.handoff), topic: TOPICS.includes(out.topic) ? out.topic : 'other' };
}

// Turns SDK errors into a short message for the dashboard and the server log.
function describeError(err) {
  if (err instanceof Anthropic.AuthenticationError) return 'The Anthropic API key was rejected. Check ANTHROPIC_API_KEY in server/.env (on this computer) or in the host\'s environment settings (online demo). Details: ' + err.message;
  if (err instanceof Anthropic.RateLimitError) return 'Too many requests to the AI right now. Try again in a minute.';
  if (err instanceof Anthropic.BadRequestError) return 'The AI request was rejected: ' + err.message;
  if (err instanceof Anthropic.APIError) return 'AI service error' + (err.status ? ' ' + err.status : '') + ': ' + err.message;
  return err && err.message ? err.message : String(err);
}

module.exports = { generateReply, describeError, MODEL };

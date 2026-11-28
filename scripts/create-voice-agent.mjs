#!/usr/bin/env node
// Creates (or updates) the ElevenLabs voice nurse agent and its submit_triage tool.
//
//   ELEVENLABS_API_KEY=sk_... node scripts/create-voice-agent.mjs
//   ELEVENLABS_API_KEY=sk_... ELEVENLABS_AGENT_ID=agent_... node scripts/create-voice-agent.mjs   # update existing
//
// Optional: ELEVENLABS_VOICE_ID=<voice id from the ElevenLabs voice library>
// Prints the agent ID - put it in Vercel as ELEVENLABS_AGENT_ID (and in .env.local).

import { AGENT_NAME, FIRST_MESSAGE, SYSTEM_PROMPT, TOOL } from './voice-agent-config.mjs';

const KEY = process.env.ELEVENLABS_API_KEY;
const EXISTING = process.env.ELEVENLABS_AGENT_ID;
const VOICE = process.env.ELEVENLABS_VOICE_ID;
const API = 'https://api.elevenlabs.io/v1/convai';

if (!KEY) {
  console.error('Set ELEVENLABS_API_KEY first, e.g.\n  ELEVENLABS_API_KEY=sk_... node scripts/create-voice-agent.mjs');
  process.exit(1);
}

async function call(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}\n${text}`);
  return text ? JSON.parse(text) : {};
}

const tool = await call('POST', '/tools', { tool_config: TOOL });
console.log('✓ submit_triage tool:', tool.id);

const conversation_config = {
  agent: {
    first_message: FIRST_MESSAGE,
    language: 'en',
    prompt: {
      prompt: SYSTEM_PROMPT,
      tool_ids: [tool.id],
      built_in_tools: { end_call: { name: 'end_call', params: { system_tool_type: 'end_call' } } },
    },
  },
  conversation: { max_duration_seconds: 420 },
  ...(VOICE ? { tts: { voice_id: VOICE } } : {}),
};
// Private agent: the browser can only connect with a signed URL from our server,
// so nobody can spend your credits by copying the agent ID.
const platform_settings = { auth: { enable_auth: true } };

if (EXISTING) {
  await call('PATCH', `/agents/${EXISTING}`, { name: AGENT_NAME, conversation_config, platform_settings });
  console.log('✓ Updated agent:', EXISTING);
} else {
  const agent = await call('POST', '/agents/create', { name: AGENT_NAME, conversation_config, platform_settings });
  console.log('✓ Created agent:', agent.agent_id);
  console.log('\nNext: add these to Vercel (Settings → Environment Variables, as secrets) and .env.local:');
  console.log(`  ELEVENLABS_AGENT_ID=${agent.agent_id}`);
  console.log('  ELEVENLABS_API_KEY=<the same key you used here>');
}

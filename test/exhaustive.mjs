// Temporary exhaustive test harness for claude-multiplex proxy.
// Exercises real NVIDIA NIM + Google Gemini APIs through the local proxy.
// Reads keys from TEST_NVIDIA_KEY / TEST_GOOGLE_KEY env vars, never writes them anywhere
// persistent. All config I/O is redirected to a throwaway temp HOME directory
// (deleted when done, pass or fail), so the user's real ~/.claude-multiplex is
// never read or modified. Safe to delete this file after running.

import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const NVIDIA_KEY = process.env.TEST_NVIDIA_KEY;
const GOOGLE_KEY = process.env.TEST_GOOGLE_KEY;

if (!NVIDIA_KEY || !GOOGLE_KEY) {
  console.error('Missing TEST_NVIDIA_KEY / TEST_GOOGLE_KEY env vars.');
  process.exit(1);
}

// Redirect HOME to a fresh temp dir BEFORE loading any proxy/config modules,
// so src/config.js (which resolves via os.homedir()) writes there instead of
// the user's real ~/.claude-multiplex.
const TEMP_HOME = await fs.mkdtemp(path.join(os.tmpdir(), 'claude-multiplex-test-'));
process.env.USERPROFILE = TEMP_HOME; // Windows
process.env.HOME = TEMP_HOME;        // POSIX

const { startProxy, stopProxy } = await import('../src/proxy.js');

const CONFIG_PATH = path.join(TEMP_HOME, '.claude-multiplex', 'config.json');

async function writeConfig(overrides = {}) {
  const base = {
    defaultProvider: 'nvidia',
    defaultModel: 'meta/llama-3.3-70b-instruct',
    providers: {
      nvidia: { apiKey: NVIDIA_KEY },
      google: { apiKey: GOOGLE_KEY }
    },
    fallbackMap: {
      sonnet: 'meta/llama-3.3-70b-instruct',
      haiku: 'meta/llama-3.3-70b-instruct',
      opus: 'meta/llama-3.3-70b-instruct'
    },
    modelCache: {}
  };
  const cfg = { ...base, ...overrides, providers: { ...base.providers, ...(overrides.providers || {}) } };
  await fs.mkdir(path.dirname(CONFIG_PATH), { recursive: true });
  await fs.writeFile(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

function parseSSE(rawText) {
  const events = [];
  const blocks = rawText.split('\n\n').filter(Boolean);
  for (const block of blocks) {
    const lines = block.split('\n');
    let event = null, data = null;
    for (const line of lines) {
      if (line.startsWith('event: ')) event = line.slice(7).trim();
      if (line.startsWith('data: ')) data = line.slice(6).trim();
    }
    if (event) {
      let parsed = null;
      try { parsed = data ? JSON.parse(data) : null; } catch (e) { parsed = { __unparsed: data }; }
      events.push({ event, data: parsed });
    }
  }
  return events;
}

function validateStream(events) {
  const problems = [];
  if (events.length === 0) problems.push('no SSE events received');
  if (events[0]?.event !== 'message_start') problems.push(`first event was "${events[0]?.event}", expected message_start`);
  const startCount = events.filter(e => e.event === 'message_start').length;
  if (startCount !== 1) problems.push(`message_start appeared ${startCount} times, expected 1`);
  if (events[events.length - 1]?.event !== 'message_stop') problems.push(`last event was "${events[events.length - 1]?.event}", expected message_stop`);

  const openBlocks = new Set();
  for (const e of events) {
    if (e.event === 'content_block_start') {
      if (openBlocks.has(e.data.index)) problems.push(`content_block_start re-opened already-open index ${e.data.index}`);
      openBlocks.add(e.data.index);
    }
    if (e.event === 'content_block_delta') {
      if (!openBlocks.has(e.data.index)) problems.push(`content_block_delta on unopened index ${e.data.index}`);
    }
    if (e.event === 'content_block_stop') {
      if (!openBlocks.has(e.data.index)) problems.push(`content_block_stop on unopened index ${e.data.index}`);
      openBlocks.delete(e.data.index);
    }
  }
  if (openBlocks.size > 0) problems.push(`stream ended with unclosed block indices: ${[...openBlocks].join(',')}`);

  const msgStart = events.find(e => e.event === 'message_start');
  const inputTokens = msgStart?.data?.message?.usage?.input_tokens;

  const text = events.filter(e => e.event === 'content_block_delta' && e.data.delta?.type === 'text_delta')
    .map(e => e.data.delta.text).join('');
  const toolBlocks = events.filter(e => e.event === 'content_block_start' && e.data.content_block?.type === 'tool_use')
    .map(e => e.data.content_block);

  return { problems, inputTokens, text, toolBlocks };
}

async function callMessages(baseUrl, body) {
  const res = await fetch(`${baseUrl}/v1/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res;
}

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`);
}

async function main() {
  await writeConfig();
  const { server, port } = await startProxy(4777);
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`Proxy up at ${baseUrl}\n`);

  try {
    const res = await fetch(`${baseUrl}/v1/models`);
    const json = await res.json();
    const hasNvidia = json.data?.some(m => m.id.startsWith('nvidia:'));
    const hasGoogle = json.data?.some(m => m.id.startsWith('google:'));
    record('GET /v1/models aggregates both providers', res.ok && hasNvidia && hasGoogle,
      `status=${res.status} count=${json.data?.length} nvidia=${hasNvidia} google=${hasGoogle}`);
  } catch (e) { record('GET /v1/models aggregates both providers', false, e.message); }

  try {
    const res = await fetch(`${baseUrl}/v1/messages/count_tokens`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: 'hello world' }] })
    });
    const json = await res.json();
    record('POST /v1/messages/count_tokens returns a positive estimate', res.ok && json.input_tokens > 0, `input_tokens=${json.input_tokens}`);
  } catch (e) { record('POST /v1/messages/count_tokens returns a positive estimate', false, e.message); }

  try {
    const res = await callMessages(baseUrl, {
      model: 'nvidia:meta/llama-3.3-70b-instruct', max_tokens: 20, stream: false,
      messages: [{ role: 'user', content: 'Reply with exactly one word: PONG' }]
    });
    const json = await res.json();
    const text = json.content?.[0]?.text || '';
    record('NVIDIA non-streaming /v1/messages', res.ok && json.type === 'message' && json.usage?.output_tokens > 0,
      `status=${res.status} stop_reason=${json.stop_reason} usage=${JSON.stringify(json.usage)} text="${text.slice(0, 60)}"`);
  } catch (e) { record('NVIDIA non-streaming /v1/messages', false, e.message); }

  try {
    const res = await callMessages(baseUrl, {
      model: 'nvidia:meta/llama-3.3-70b-instruct', max_tokens: 30, stream: true,
      messages: [{ role: 'user', content: 'Count from 1 to 5, one number per line.' }]
    });
    const raw = await res.text();
    const events = parseSSE(raw);
    const v = validateStream(events);
    record('NVIDIA streaming /v1/messages — well-formed SSE', res.ok && v.problems.length === 0,
      v.problems.length ? v.problems.join('; ') : `events=${events.length} input_tokens_est=${v.inputTokens} text="${v.text.slice(0, 60)}"`);
  } catch (e) { record('NVIDIA streaming /v1/messages — well-formed SSE', false, e.message); }

  try {
    const res = await callMessages(baseUrl, {
      model: 'google:gemini-2.5-flash', max_tokens: 20, stream: false,
      messages: [{ role: 'user', content: 'Reply with exactly one word: PONG' }]
    });
    const json = await res.json();
    const text = json.content?.[0]?.text || '';
    record('Gemini non-streaming /v1/messages', res.ok && json.type === 'message' && json.usage?.output_tokens > 0,
      `status=${res.status} stop_reason=${json.stop_reason} usage=${JSON.stringify(json.usage)} text="${text.slice(0, 60)}"`);
  } catch (e) { record('Gemini non-streaming /v1/messages', false, e.message); }

  try {
    const res = await callMessages(baseUrl, {
      model: 'google:gemini-2.5-flash', max_tokens: 30, stream: true,
      messages: [{ role: 'user', content: 'Count from 1 to 5, one number per line.' }]
    });
    const raw = await res.text();
    const events = parseSSE(raw);
    const v = validateStream(events);
    record('Gemini streaming /v1/messages — well-formed SSE', res.ok && v.problems.length === 0,
      v.problems.length ? v.problems.join('; ') : `events=${events.length} input_tokens_est=${v.inputTokens} text="${v.text.slice(0, 60)}"`);
  } catch (e) { record('Gemini streaming /v1/messages — well-formed SSE', false, e.message); }

  try {
    const res = await callMessages(baseUrl, {
      model: 'nvidia:meta/llama-3.3-70b-instruct', max_tokens: 200, stream: true,
      tools: [{
        name: 'get_weather',
        description: 'Get the current weather for a city',
        input_schema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] }
      }],
      tool_choice: { type: 'any' },
      messages: [{ role: 'user', content: 'What is the weather in Paris?' }]
    });
    const raw = await res.text();
    const events = parseSSE(raw);
    const v = validateStream(events);
    const gotTool = v.toolBlocks.length > 0 && v.toolBlocks[0].name === 'get_weather';
    record('NVIDIA forced tool-call, streaming — well-formed + tool_use block', res.ok && v.problems.length === 0 && gotTool,
      v.problems.length ? v.problems.join('; ') : `toolBlocks=${JSON.stringify(v.toolBlocks)}`);
  } catch (e) { record('NVIDIA forced tool-call, streaming — well-formed + tool_use block', false, e.message); }

  try {
    const res = await callMessages(baseUrl, {
      model: 'google:gemini-2.5-flash', max_tokens: 200, stream: true,
      tools: [{
        name: 'get_weather',
        description: 'Get the current weather for a city',
        input_schema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] }
      }],
      tool_choice: { type: 'any' },
      messages: [{ role: 'user', content: 'What is the weather in Paris?' }]
    });
    const raw = await res.text();
    const events = parseSSE(raw);
    const v = validateStream(events);
    const gotTool = v.toolBlocks.length > 0 && v.toolBlocks[0].name === 'get_weather';
    record('Gemini forced tool-call, streaming — well-formed + tool_use block', res.ok && v.problems.length === 0 && gotTool,
      v.problems.length ? v.problems.join('; ') : `toolBlocks=${JSON.stringify(v.toolBlocks)}`);
  } catch (e) { record('Gemini forced tool-call, streaming — well-formed + tool_use block', false, e.message); }

  try {
    const res = await callMessages(baseUrl, {
      model: 'nvidia:meta/llama-3.3-70b-instruct', max_tokens: 200, stream: false,
      tools: [{
        name: 'get_weather',
        description: 'Get the current weather for a city',
        input_schema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] }
      }],
      tool_choice: { type: 'any' },
      messages: [{ role: 'user', content: 'What is the weather in Tokyo?' }]
    });
    const json = await res.json();
    const toolBlock = json.content?.find(c => c.type === 'tool_use');
    record('NVIDIA forced tool-call, non-streaming', res.ok && json.stop_reason === 'tool_use' && toolBlock?.name === 'get_weather' && typeof toolBlock.input === 'object',
      `stop_reason=${json.stop_reason} tool=${JSON.stringify(toolBlock)}`);
  } catch (e) { record('NVIDIA forced tool-call, non-streaming', false, e.message); }

  try {
    const res = await callMessages(baseUrl, {
      model: 'claude-3-5-sonnet-20241022', max_tokens: 20, stream: false,
      messages: [{ role: 'user', content: 'Reply with exactly one word: PONG' }]
    });
    const json = await res.json();
    record('Fallback slot mapping (claude-* -> nvidia model)', res.ok && json.type === 'message',
      `status=${res.status} model_echoed=${json.model}`);
  } catch (e) { record('Fallback slot mapping (claude-* -> nvidia model)', false, e.message); }

  try {
    const res = await callMessages(baseUrl, {
      model: 'nvidia:totally-fake-model-does-not-exist', max_tokens: 10, stream: false,
      messages: [{ role: 'user', content: 'hi' }]
    });
    const json = await res.json();
    record('Error path: invalid model name is relayed as an error', !res.ok && json.error,
      `status=${res.status} message="${(json.error?.message || '').slice(0, 100)}"`);
  } catch (e) { record('Error path: invalid model name is relayed as an error', false, e.message); }

  try {
    await writeConfig({ providers: { nvidia: { apiKey: 'nvapi-INVALID-KEY-FOR-TESTING' } } });
    const res = await callMessages(baseUrl, {
      model: 'nvidia:meta/llama-3.3-70b-instruct', max_tokens: 10, stream: false,
      messages: [{ role: 'user', content: 'hi' }]
    });
    const json = await res.json();
    record('Error path: bad API key returns provider auth error', res.status === 401 || res.status === 403,
      `status=${res.status} message="${(json.error?.message || '').slice(0, 100)}"`);
  } catch (e) { record('Error path: bad API key returns provider auth error', false, e.message); }
  finally { await writeConfig(); }

  try {
    await writeConfig({ defaultProvider: null });
    const res = await callMessages(baseUrl, { model: 'x', messages: [{ role: 'user', content: 'hi' }] });
    record('No default provider -> 400', res.status === 400, `status=${res.status}`);
  } catch (e) { record('No default provider -> 400', false, e.message); }
  finally { await writeConfig(); }

  try {
    const res = await fetch(`${baseUrl}/v1/does-not-exist`);
    record('Unknown endpoint -> 404', res.status === 404, `status=${res.status}`);
  } catch (e) { record('Unknown endpoint -> 404', false, e.message); }

  try {
    const addr = server.address();
    record('Server bound to loopback only', addr.address === '127.0.0.1', `bound address=${addr.address}`);
  } catch (e) { record('Server bound to loopback only', false, e.message); }

  await stopProxy(server);

  const passCount = results.filter(r => r.pass).length;
  console.log(`\n${passCount}/${results.length} tests passed.`);

  await fs.rm(TEMP_HOME, { recursive: true, force: true });

  process.exit(results.every(r => r.pass) ? 0 : 1);
}

main().catch(async (e) => {
  console.error('Harness crashed:', e);
  await fs.rm(TEMP_HOME, { recursive: true, force: true }).catch(() => {});
  process.exit(1);
});

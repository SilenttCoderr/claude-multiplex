import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI_PATH = path.join(PROJECT_ROOT, 'bin', 'claude-multiplex.js');
const tempDirectories = [];

afterEach(async () => {
  await Promise.all(tempDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })));
});

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve(server.address().port);
    });
  });
}

function close(server) {
  return new Promise(resolve => server.close(resolve));
}

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`Timed out running ${command} ${args.join(' ')}`));
    }, 15_000);

    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on('close', code => {
      clearTimeout(timeout);
      resolve({ code, stdout, stderr });
    });
  });
}

function parseResult(stdout) {
  const match = stdout.match(/E2E_RESULT:(.+)/);
  assert.ok(match, `Fake Claude did not report a result. Output:\n${stdout}`);
  return JSON.parse(match[1]);
}

async function canListen(port) {
  const server = net.createServer();
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });
    return true;
  } catch {
    return false;
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

async function writeFakeClaude(directory) {
  const scriptPath = path.join(directory, 'fake-claude.mjs');
  const commandPath = path.join(directory, 'claude.cmd');

  await writeFile(scriptPath, String.raw`
if (process.argv.includes('--version')) {
  console.log('fake-claude 1.0.0');
  process.exit(0);
}

const baseUrl = process.env.ANTHROPIC_BASE_URL;
const scenario = process.env.FAKE_CLAUDE_SCENARIO;
const request = async (url, options = {}) => fetch(baseUrl + url, options);

if (scenario === 'provider-error') {
  const response = await request('/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 32,
      messages: [{ role: 'user', content: 'Explain the error.' }]
    })
  });
  console.log('E2E_RESULT:' + JSON.stringify({ status: response.status, body: await response.json() }));
  process.exit(response.ok ? 1 : 0);
}

const modelsResponse = await request('/v1/models');
const models = await modelsResponse.json();
const tokenResponse = await request('/v1/messages/count_tokens', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ model: 'claude-3-5-sonnet-20241022', messages: [{ role: 'user', content: 'Hello' }] })
});
const tokenCount = await tokenResponse.json();
const streamResponse = await request('/v1/messages', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    model: 'claude-3-5-sonnet-20241022',
    max_tokens: 64,
    stream: true,
    system: [{ type: 'text', text: 'You are a coding assistant.', cache_control: { type: 'ephemeral' } }],
    tools: [{
      name: 'get_weather',
      description: 'Get a city weather report.',
      input_schema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] }
    }],
    tool_choice: { type: 'any' },
    messages: [{ role: 'user', content: 'What is the weather in Paris?' }]
  })
});
const stream = await streamResponse.text();
const events = [...stream.matchAll(/^event: (.+)$/gm)].map(match => match[1]);
const frames = [...stream.matchAll(/^data: (.+)$/gm)].map(match => JSON.parse(match[1]));
const toolStart = frames.find(frame => frame.content_block?.type === 'tool_use');
console.log('E2E_RESULT:' + JSON.stringify({
  modelsStatus: modelsResponse.status,
  models: models.data.map(model => model.id),
  inputTokens: tokenCount.input_tokens,
  streamStatus: streamResponse.status,
  events,
  toolStart
}));
`, 'utf8');

  await writeFile(commandPath, `@echo off\r\nnode "${scriptPath}" %*\r\n`, 'utf8');
}

async function createSession({ mode }) {
  const state = { modelRequests: 0, completionRequests: [] };
  const provider = createServer(async (req, res) => {
    const body = await new Promise(resolve => {
      let raw = '';
      req.on('data', chunk => { raw += chunk; });
      req.on('end', () => resolve(raw ? JSON.parse(raw) : undefined));
    });

    if (req.url === '/models') {
      state.modelRequests += 1;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ object: 'list', data: [{ id: 'local-coder', object: 'model', created: 1, owned_by: 'local' }] }));
      return;
    }

    if (req.url !== '/chat/completions') {
      res.writeHead(404).end();
      return;
    }

    state.completionRequests.push(body);
    if (mode === 'provider-error') {
      res.writeHead(429, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'Provider quota exhausted', type: 'rate_limit_error' } }));
      return;
    }

    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end([
      'data: {"id":"chatcmpl_local","object":"chat.completion.chunk","created":1,"model":"local-coder","choices":[{"index":0,"delta":{"content":"I will check the weather."},"finish_reason":null}]}',
      '',
      'data: {"id":"chatcmpl_local","object":"chat.completion.chunk","created":1,"model":"local-coder","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call_weather","type":"function","function":{"name":"get_weather","arguments":"{\\"city\\":\\"Paris\\"}"}}]},"finish_reason":null}]}',
      '',
      'data: {"id":"chatcmpl_local","object":"chat.completion.chunk","created":1,"model":"local-coder","choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":7}}',
      '',
      'data: [DONE]',
      ''
    ].join('\n'));
  });
  const providerPort = await listen(provider);

  const tempHome = await mkdtemp(path.join(os.tmpdir(), 'claude-multiplex-e2e-'));
  tempDirectories.push(tempHome);
  const fakeBin = path.join(tempHome, 'bin');
  await (await import('node:fs/promises')).mkdir(fakeBin);
  await writeFakeClaude(fakeBin);
  const configDirectory = path.join(tempHome, '.claude-multiplex');
  await (await import('node:fs/promises')).mkdir(configDirectory);
  await writeFile(path.join(configDirectory, 'config.json'), JSON.stringify({
    providers: { custom: { apiKey: 'test-key', baseUrl: `http://127.0.0.1:${providerPort}` } },
    defaultProvider: 'custom',
    defaultModel: 'local-coder',
    fallbackMap: { sonnet: 'local-coder' },
    modelCache: {}
  }), 'utf8');

  return {
    state,
    provider,
    tempHome,
    environment: {
      ...process.env,
      HOME: tempHome,
      USERPROFILE: tempHome,
      PATH: `${fakeBin};${process.env.PATH}`,
      FAKE_CLAUDE_SCENARIO: mode
    }
  };
}

test('a configured user can launch Claude Code and receive a streamed tool call from a custom provider', async () => {
  const session = await createSession({ mode: 'happy' });
  try {
    const result = await run(process.execPath, [CLI_PATH], { cwd: PROJECT_ROOT, env: session.environment });
    assert.equal(result.code, 0, result.stderr || result.stdout);

    const report = parseResult(result.stdout);
    assert.equal(report.modelsStatus, 200);
    assert.deepEqual(report.models, ['custom:local-coder']);
    assert.ok(report.inputTokens > 0);
    assert.equal(report.streamStatus, 200);
    assert.deepEqual(report.events, [
      'message_start', 'content_block_start', 'content_block_delta', 'content_block_stop',
      'content_block_start', 'content_block_delta', 'content_block_stop', 'message_delta', 'message_stop'
    ]);
    assert.equal(report.toolStart.content_block.name, 'get_weather');
    assert.equal(report.toolStart.content_block.input.city, undefined);

    assert.equal(session.state.modelRequests, 1);
    assert.equal(session.state.completionRequests.length, 1);
    assert.deepEqual(session.state.completionRequests[0].messages[0], {
      role: 'system', content: 'You are a coding assistant.'
    });
    assert.equal(session.state.completionRequests[0].model, 'local-coder');
    assert.equal(session.state.completionRequests[0].tool_choice, 'required');
    assert.deepEqual(session.state.completionRequests[0].tools[0].function.parameters.required, ['city']);

    const plainOutput = result.stdout.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '');
    const portMatch = plainOutput.match(/active on port (\d+)/);
    assert.ok(portMatch, `Proxy port was not logged. Output:\n${result.stdout}`);
    assert.equal(await canListen(Number(portMatch[1])), true, 'The proxy listener should close when Claude exits.');
  } finally {
    await close(session.provider);
  }
});

test('a configured user receives the upstream provider error instead of a hung Claude session', async () => {
  const session = await createSession({ mode: 'provider-error' });
  try {
    const result = await run(process.execPath, [CLI_PATH], { cwd: PROJECT_ROOT, env: session.environment });
    assert.equal(result.code, 0, result.stderr || result.stdout);

    const report = parseResult(result.stdout);
    assert.equal(report.status, 429);
    assert.match(report.body.error.message, /Provider quota exhausted/);
    assert.equal(session.state.completionRequests.length, 1);
    assert.equal(session.state.completionRequests[0].model, 'local-coder');
  } finally {
    await close(session.provider);
  }
});

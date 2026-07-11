#!/usr/bin/env node

import { loadConfig } from '../src/config.js';
import { runSetup } from '../src/tui.js';
import { initLogger, logMessage } from '../src/logger.js';
import { startProxy, stopProxy } from '../src/proxy.js';
import { spawnSync, spawn } from 'child_process';
import pc from 'picocolors';

/**
 * Checks if a global installation of the claude CLI is available on system PATH.
 * @returns {boolean} True if global claude runs successfully, false otherwise.
 */
function hasGlobalClaude() {
  try {
    const res = spawnSync('claude', ['--version'], { stdio: 'ignore', shell: true });
    return res.status === 0;
  } catch (e) {
    return false;
  }
}

/**
 * Custom raw keypress listener to confirm default startup or open menu.
 * @param {string} promptText - The prompt text to display
 * @returns {Promise<string>} The key pressed
 */
function waitForKeypress(promptText) {
  if (!process.stdin.isTTY) {
    return Promise.resolve('\n');
  }

  process.stdout.write(promptText);
  
  // Enable raw mode to read single character keypresses
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding('utf8');

  return new Promise((resolve) => {
    process.stdin.once('data', (data) => {
      const key = data.toString();
      
      // Clean up raw mode
      process.stdin.setRawMode(false);
      process.stdin.pause();
      
      // Clean newline in terminal
      process.stdout.write('\n');

      // Respect Ctrl+C (Interrupt)
      if (key === '\u0003') {
        process.exit(0);
      }
      resolve(key);
    });
  });
}

async function main() {
  // Print colorful banner
  console.log(pc.cyan('\n  ┌──────────────────────────────────────────────┐'));
  console.log(pc.cyan(`  │      ${pc.bold(pc.white('Claude Code Multiplexer (v1.0.0)'))}       │`));
  console.log(pc.cyan('  └──────────────────────────────────────────────┘\n'));

  const args = process.argv.slice(2);
  const forceSelect = args.includes('--select') || args.includes('-s');

  const config = await loadConfig();
  const hasDefault = config.defaultProvider && config.defaultModel;

  let selectedConfig = null;
  let ranSetup = false;

  if (forceSelect || !hasDefault) {
    // Run setup menu
    selectedConfig = await runSetup();
    ranSetup = true;
  } else {
    // Present defaults and offer bypass
    console.log(pc.white(`  Active Default Configuration:`));
    console.log(pc.white(`    Provider: ${pc.green(config.defaultProvider)}`));
    console.log(pc.white(`    Model:    ${pc.green(config.defaultModel)}`));
    console.log('');

    const key = await waitForKeypress(
      pc.gray(`  Press ${pc.white('[Enter]')} to launch, or ${pc.white('[Any Other Key]')} to open menu: `)
    );

    if (key === '\r' || key === '\n') {
      selectedConfig = { provider: config.defaultProvider, model: config.defaultModel };
    } else {
      console.log(pc.yellow('\n  Opening provider configuration menu...\n'));
      selectedConfig = await runSetup();
      ranSetup = true;
    }
  }

  if (selectedConfig) {
    console.log(pc.cyan(`\n  Initializing session logger...`));
    await initLogger();
    await logMessage(`Starting session with provider: ${selectedConfig.provider}, model: ${selectedConfig.model}`);

    console.log(pc.cyan(`  Starting local HTTP proxy server...`));
    // startProxy(4040) dynamically binds to a free port to avoid conflict collisions.
    // If the setup menu ran, pin this session to the menu selection even when the
    // user declined to persist it as the disk default.
    const sessionOverride = ranSetup
      ? { sessionProvider: selectedConfig.provider, sessionModel: selectedConfig.model }
      : undefined;
    const { server, port } = await startProxy(4040, sessionOverride);
    console.log(pc.green(`  [Proxy] Interception server active on port ${pc.bold(port)}`));

    // Determine launch command and arguments
    let cmd = 'npx';
    let childArgs = ['@anthropic-ai/claude-code'];

    if (hasGlobalClaude()) {
      cmd = 'claude';
      childArgs = [];
    }

    // Forward any CLI flags passed, excluding setup menu commands
    const forwardedArgs = process.argv.slice(2).filter(arg => arg !== '-s' && arg !== '--select');
    childArgs.push(...forwardedArgs);

    // Build process environment variables with dynamic proxy port
    const env = {
      ...process.env,
      ANTHROPIC_BASE_URL: `http://localhost:${port}`,
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || config.providers.anthropic?.apiKey || 'sk-ant-dummy-multiplex-123'
    };

    console.log(pc.cyan(`  Spawning Claude Code session (using ${pc.bold(cmd)})...`));
    console.log('');

    // Spawn child
    const child = spawn(cmd, childArgs, {
      stdio: 'inherit',
      env: env,
      shell: true
    });

    // Propagate signals to child process group
    const forwardSignal = (sig) => {
      if (child.pid) {
        try {
          child.kill(sig);
        } catch (e) {}
      }
    };
    process.on('SIGINT', () => forwardSignal('SIGINT'));
    process.on('SIGTERM', () => forwardSignal('SIGTERM'));

    child.on('exit', async (code) => {
      logMessage(`Claude Code session exited with code ${code}`);
      await stopProxy(server);
      process.exit(code ?? 0);
    });

    child.on('error', async (err) => {
      console.error(pc.red(`  [Proxy] Failed to launch Claude Code CLI: ${err.message}`));
      await stopProxy(server);
      process.exit(1);
    });
  }
}

main().catch((err) => {
  console.error(pc.red(`\n  Fatal Error: ${err.message}`));
  process.exit(1);
});

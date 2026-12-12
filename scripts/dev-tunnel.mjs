/**
 * dev:tunnel — starts the Astro dev server, waits until it is ready,
 * then opens a quick Cloudflare Tunnel and prints the public URL.
 *
 * On startup the script first asks the developer whether the tunnel
 * should run "langsung" (foreground: cloudflared output streams to the
 * console) or as a "background service" (output goes to a log file).
 *
 * Both processes are children of this script: Ctrl+C (SIGINT) stops
 * the dev server and the tunnel together.
 */
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';

import { waitForServer } from './wait-for-server.mjs';

const DEV_PORT = 4321;
const DEV_URL = `http://localhost:${DEV_PORT}`;
const READY_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 500;

const TUNNEL_URL_PATTERN = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/gi;
const TUNNEL_LOG_FILE = join(tmpdir(), 'dev-tunnel.log');

function run(name, command, args, onOutput) {
  // detached + negative PID lets shutdown() kill the whole process group
  // (npx → astro → esbuild), so no grandchild outlives this script.
  const child = spawn(command, args, {
    stdio: onOutput ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    detached: process.platform !== 'win32',
  });

  if (onOutput) {
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => onOutput(chunk));
    child.stderr.on('data', (chunk) => onOutput(chunk));
  }

  child.on('error', (error) => {
    console.error(`✖ ${name} failed to start: ${error.message}`);
    shutdown(1);
  });

  return child;
}

function extractTunnelUrl(text) {
  const match = text.match(TUNNEL_URL_PATTERN);
  return match ? match[0] : undefined;
}

const children = [];

let tunnelLogStream;

function shutdown(exitCode) {
  for (const child of children) {
    if (child.killed || child.exitCode !== null) continue;
    try {
      if (process.platform === 'win32') {
        child.kill('SIGTERM');
      } else {
        process.kill(-child.pid, 'SIGTERM');
      }
    } catch {
      // already gone
    }
  }
  tunnelLogStream?.end();
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function askTunnelMode() {
  // Non-interactive shells (CI, piped output) can't answer a prompt:
  // fall back to the classic foreground behaviour.
  if (!stdin.isTTY) return 'foreground';

  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await rl.question(
      '\n❓ Tunnel: [1] berjalan langsung (output ke console) atau [2] background service (output ke file log)? ',
    );
    const choice = answer.trim().toLowerCase();
    if (choice === '2' || choice === 'b' || choice.startsWith('background')) return 'background';
    if (
      choice !== '1' &&
      choice !== '' &&
      !choice.startsWith('l') &&
      !choice.startsWith('langsung')
    ) {
      console.log(`   Pilihan "${answer.trim()}" tidak dikenal — memakai mode langsung.`);
    }
    return 'foreground';
  } finally {
    rl.close();
  }
}

try {
  // Abort early if something already answers on the dev port, so we never
  // open a tunnel to a stale server that happens to occupy the port.
  try {
    const existing = await fetch(DEV_URL);
    if (existing.ok) {
      throw new Error(
        `Port ${DEV_PORT} is already in use. Stop the other dev server first (e.g. 'npm run dev' elsewhere) or change DEV_PORT in scripts/dev-tunnel.mjs`,
      );
    }
  } catch (error) {
    if (!(error instanceof TypeError)) throw error; // TypeError = connection refused → port free
  }

  // Ask first — before starting anything — per the dev:tunnel contract.
  const tunnelMode = await askTunnelMode();
  const isBackground = tunnelMode === 'background';

  console.log('▶ Starting dev server...');
  const dev = run('dev server', 'npx', ['astro', 'dev', `--port=${DEV_PORT}`, '--host=0.0.0.0']);
  children.push(dev);

  await waitForServer(DEV_URL, { timeoutMs: READY_TIMEOUT_MS, intervalMs: POLL_INTERVAL_MS });
  console.log(`✔ Dev server ready at ${DEV_URL}`);

  console.log(`▶ Starting Cloudflare tunnel (${tunnelMode})...`);
  let tunnelUrl;

  const onTunnelOutput = (chunk) => {
    if (isBackground) {
      tunnelLogStream?.write(chunk);
    } else {
      process.stderr.write(chunk);
    }
    if (!tunnelUrl) {
      tunnelUrl = extractTunnelUrl(chunk);
      if (tunnelUrl) {
        if (isBackground) {
          console.log(`\n🌐 Public URL: ${tunnelUrl}`);
          console.log(`   Log tunnel: ${TUNNEL_LOG_FILE}\n`);
        } else {
          console.log(
            `\n🌐 Public URL: ${tunnelUrl}\n   (quick tunnel — the URL changes on every restart)\n`,
          );
        }
      }
    }
  };

  if (isBackground) {
    tunnelLogStream = createWriteStream(TUNNEL_LOG_FILE, { flags: 'w' });
  }

  const tunnel = run('cloudflared', 'cloudflared', ['tunnel', '--url', DEV_URL], onTunnelOutput);
  children.push(tunnel);

  tunnel.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`✖ cloudflared exited with code ${code}`);
      shutdown(code);
    }
  });

  console.log('   Tekan Ctrl+C untuk menghentikan dev server & tunnel.');
} catch (error) {
  console.error(`✖ ${error.message}`);
  shutdown(1);
}

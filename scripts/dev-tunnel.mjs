/**
 * dev:tunnel — starts the Astro dev server, waits until it is ready,
 * then opens a quick Cloudflare Tunnel and prints the public URL.
 *
 * Both processes are children of this script: Ctrl+C (SIGINT) stops
 * the dev server and the tunnel together.
 */
import { spawn } from 'node:child_process';

const DEV_PORT = 3000;
const DEV_URL = `http://localhost:${DEV_PORT}`;
const READY_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 500;

const TUNNEL_URL_PATTERN = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/gi;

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
    process.exit(1);
  });

  return child;
}

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // server not up yet — keep polling
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Dev server did not become ready within ${timeoutMs / 1000}s`);
}

function extractTunnelUrl(text) {
  const match = text.match(TUNNEL_URL_PATTERN);
  return match ? match[0] : undefined;
}

const children = [];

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
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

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

  console.log('▶ Starting dev server...');
  const dev = run('dev server', 'npx', ['astro', 'dev', `--port=${DEV_PORT}`, '--host=0.0.0.0']);
  children.push(dev);

  await waitForServer(DEV_URL, READY_TIMEOUT_MS);
  console.log(`✔ Dev server ready at ${DEV_URL}`);

  console.log('▶ Starting Cloudflare tunnel...');
  let tunnelUrl;
  const tunnel = run('cloudflared', 'cloudflared', ['tunnel', '--url', DEV_URL], (chunk) => {
    process.stderr.write(chunk);
    if (!tunnelUrl) {
      tunnelUrl = extractTunnelUrl(chunk);
      if (tunnelUrl) {
        console.log(
          `\n🌐 Public URL: ${tunnelUrl}\n   (quick tunnel — the URL changes on every restart)\n`,
        );
      }
    }
  });
  children.push(tunnel);

  tunnel.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`✖ cloudflared exited with code ${code}`);
      shutdown(code);
    }
  });
} catch (error) {
  console.error(`✖ ${error.message}`);
  shutdown(1);
}

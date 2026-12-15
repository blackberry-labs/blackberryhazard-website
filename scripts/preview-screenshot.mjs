/**
 * preview:screenshot — builds the site, serves it with `astro preview`,
 * and captures full-page screenshots of every page in mobile and desktop
 * viewports into the `screenshots/` directory.
 *
 * Routes are discovered from the built HTML files in dist/ — this covers
 * both src/pages routes and integration-generated routes (e.g. Starlight
 * content-collection pages like /wiki). The 404 page is visited via a
 * nonexistent path so the real 404 page is rendered.
 */
import { spawn } from 'node:child_process';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const PREVIEW_PORT = 4321;
const BASE_URL = `http://localhost:${PREVIEW_PORT}`;
const READY_TIMEOUT_MS = 60_000;
const NAV_TIMEOUT_MS = 30_000;
const SETTLE_DELAY_MS = 500;
const POLL_INTERVAL_MS = 500;
const OUTPUT_DIR = 'screenshots';
const DIST_DIR = 'dist';

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
];

/** Map a built HTML file in dist to its URL path. */
function routeFromHtmlFile(relativePath) {
  if (!relativePath.endsWith('.html') || relativePath.startsWith('_')) return undefined;
  if (relativePath === 'index.html') return '/';
  if (relativePath === '404.html') return '/__not_found__';
  return `/${relativePath
    .replace(/(^|\/)index\.html$/, '/')
    .replace(/\.html$/, '')
    .replace(/\/$/, '')}`;
}

async function discoverRoutes() {
  const files = await readdir(DIST_DIR, { recursive: true });
  const routes = files
    .map(routeFromHtmlFile)
    .filter((route) => route !== undefined)
    .sort();
  if (routes.length === 0) {
    throw new Error(`No HTML pages found in ${DIST_DIR}/`);
  }
  return routes;
}

function run(name, command, args) {
  // detached + negative PID lets us kill the whole process group (npx → astro
  // → esbuild), so no grandchild keeps the parent's stdio pipe open forever.
  const child = spawn(command, args, { stdio: 'inherit', detached: process.platform !== 'win32' });
  child.on('error', (error) => {
    console.error(`✖ ${name} failed to start: ${error.message}`);
    process.exit(1);
  });
  return child;
}

function killTree(child) {
  if (child.killed || child.exitCode !== null) return;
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

/** Abort early if something else already answers on the preview port, so we
 * never screenshot a stale server that happens to occupy the port. */
async function ensurePortIsFree(url) {
  try {
    const response = await fetch(url);
    if (response.ok) {
      throw new Error(
        `Port ${PREVIEW_PORT} is already in use. Stop the other server on it, or change PREVIEW_PORT in scripts/preview-screenshot.mjs`,
      );
    }
  } catch (error) {
    if (error instanceof TypeError) return; // connection refused → port is free
    throw error;
  }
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
  throw new Error(`Preview server did not become ready within ${timeoutMs / 1000}s`);
}

const previewServer = run('preview server', 'npx', ['astro', 'preview', `--port=${PREVIEW_PORT}`]);

let browser;
try {
  const routes = await discoverRoutes();
  await ensurePortIsFree(BASE_URL);
  await waitForServer(BASE_URL, READY_TIMEOUT_MS);
  await mkdir(OUTPUT_DIR, { recursive: true });

  browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  // Block external requests (e.g. the analytics script): they keep the network
  // busy forever in offline environments and make screenshots non-deterministic.
  await page.route(/^(?!http:\/\/localhost)/, (route) => route.abort());

  let captured = 0;
  for (const route of routes) {
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'load', timeout: NAV_TIMEOUT_MS });
      await page.waitForTimeout(SETTLE_DELAY_MS);
      const slug = route === '/' ? 'index' : route.replace(/^\//, '').replace(/\W+/g, '-');
      const file = path.join(OUTPUT_DIR, `${slug}-${viewport.name}.png`);
      await page.screenshot({ path: file, fullPage: true });
      console.log(`📸 ${file} (${viewport.name} ${viewport.width}x${viewport.height})`);
      captured += 1;
    }
  }
  console.log(`\n✔ ${captured} screenshots saved to ${OUTPUT_DIR}/`);
} catch (error) {
  console.error(`✖ ${error.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  killTree(previewServer);
}

/**
 * Wait for a URL to respond — works both for `fetch`-able URLs and for
 * bare hosts (e.g. `http://localhost:3000`) via `http.get` fallback.
 */
import http from 'node:http';

export function waitForServer(url, { timeoutMs = 60_000, intervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;

  const tryOnce = () =>
    new Promise((resolve, reject) => {
      const req = http.get(url, { timeout: 2_000 }, (res) => {
        res.resume(); // drain
        resolve(res.statusCode != null);
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
    });

  return new Promise((resolve, reject) => {
    const poll = async () => {
      try {
        if (await tryOnce()) return resolve(true);
      } catch {
        // server not up yet — keep polling
      }
      if (Date.now() >= deadline) {
        return reject(new Error(`Dev server did not become ready within ${timeoutMs / 1000}s`));
      }
      setTimeout(poll, intervalMs);
    };
    poll();
  });
}

export default waitForServer;

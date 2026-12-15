- **UI Refactoring Strategy**: Split a large component (like `App.tsx`) by identifying its main sections and extracting them into individual files in `src/components/`.
- **Component Naming**: Used PascalCase for components per `AGENTS.md` (e.g., `Navbar.tsx`, `Hero.tsx`).
- **Imports Tracking**: Ensured that the newly extracted components retained required dependencies like `motion/react` and `lucide-react`.
- **Pre-commit Routine**: Remember to check `AGENTS.md` for conventions, commit atomic changes (like `refactor: extract UI sections to reusable components`), and fire webhook updates with plain text payload.
  \n- Added `config.json` to handle site configurations like title, description, and community links.
  \n- Integrated `config.json` into the React application, dynamically setting page title, description, and updating components like Hero, Community, Navbar, and Footer to use the configured data.
- **Astro Migration**: Migrated a Vite-React project to Astro.js by setting up `astro.config.mjs` with React and Tailwind integrations. Ported the root component to `src/pages/index.astro` and used `client:load` on interactive React components. Updated tsconfig.json properly to handle Astro setup alongside existing React code.
- **Navigation Redesign**: Changed navigation layout iteratively to match user preferences. Adopted a hybrid approach: sticky top navigation bar for desktop and a right-aligned slide-in half-sidebar for mobile.
- **Design System Application**: Enforced "Digital Verdance" design principles globally across components: sharp 0px border-radiuses, deep dark backgrounds (`#0e150f`, `#121212`), primary green `#4ade80` for accents, and the `Outfit` font for typography.
- **Post-submission Hotfix:** Refined CSS variables and overridden legacy Tailwind gradient classes (`from-primary-500 to-primary-600`) to strictly adhere to the Digital Verdance theme. Also ensured components properly use `#121212` backgrounds instead of previous configuration backgrounds that skewed colors.
- **Astro Integrations:** Installed and configured `astro-seo` to streamline Open Graph, Canonical, and Twitter meta tags inside `src/pages/index.astro`.
- **Astro Utilities:** Added `astro-robots-txt` and `@astrojs/sitemap` to auto-generate SEO files during build time. Configured via `astro.config.mjs` and required `site` url.
- **Analytics:** Added Umami script to the `<head>` in `index.astro` as per instructions.
- **Icons Migration:** Removed `lucide-react` dependency to reduce bundle footprint, replacing it with `@iconify/react` handling `lucide:*` strings, as `astro-icon` cannot be used directly inside interactive React components (`client:load`).

## Digital Verdance Design System

- The UI adheres strictly to the "Digital Verdance" design system from DESIGN.md.
- Organic shapes are strictly prohibited: All components MUST have sharp edges with exactly `0px` border-radius.
- Semantic tokens defined in `src/index.css` (`var(--color-surface)`, `var(--color-primary-container)`, etc.) MUST be used instead of hardcoded hex colors.
- Shadows and drop-shadows are largely avoided unless explicitly permitted for real-time active indicators.
- Base background and component cards rely on layered surface tokens (e.g., `surface`, `surface-container`, `surface-container-high`).

## Config Updates

- Links and navigation metadata are controlled within `config.json`.
- The navbar dynamically resolves link names and assigns generic icons, but overrides like `lucide:rocket` (for Space) and `lucide:building-2` (for Organization) must be added directly into the `getIconForLink` switch function in `src/components/Navbar.tsx`.

## Pages & Routing

- The project runs on Astro, so top-level pages correspond to `.astro` files inside `src/pages`.
- For React integration, interactive components inside Astro pages require the `client:load` or `client:idle` directive.
- **Astro Component Architecture**: Created `BaseHead.astro` and `BaseLayout.astro` to encapsulate common head elements (SEO, Umami tracking) and structural layout (Navbar, Footer, main container) to avoid code duplication across multiple Astro pages (`index.astro`, `organization.astro`).
- **Navbar Routing Logic**: In an Astro multi-page setup combined with React, `Navbar.tsx` needs to track active paths using `window.location.pathname` for full page routes (like `/` or `/organization`) and `window.location.hash` for section links, avoiding false-positive active states on the home link `#` when navigated to other pages. Home link should simply be `/`.
- **Astro/React Prop Limitations**: When passing complex JSX elements as props to a React component instantiated in an Astro file (`<Component title={<>...</>} client:load />`), it causes parsing errors (`Unexpected ">"`) during the build process because Astro's compiler has issues directly injecting HTML/JSX fragments into component props. Instead of passing JSX, it's safer to break down the text into string props (e.g. `titleText1`, `titleText2`) or use named slots if rewriting to Astro components.

## Session — Repo review (Dec 2025)

- No `public/` folder exists: `config.json` references `./thumbnail.jpg` (Hero img + og:image) and `./logo.png` (navbar logo) — both currently 404.
- All landing sections ship as `client:load` React islands though mostly static; biggest perf win is moving static parts to Astro components or `client:visible`.
- Testimonials + OrganizationPage team/tech-stack data are hardcoded in components, contrary to the config.json rule; Hero "0 Member" stat and example/placeholder links (discord.gg/example, Privacy/Terms `#`) still placeholder.
- No ESLint/Prettier/Vitest/CI yet; `lint` = tsc only (AGENTS.md lists these as targets). node_modules not installed in this env, so build not verified here.

## Session — bun dev server + cloudflared tunnel (Dec 2026)

- User explicitly asked to use bun despite AGENTS.md "npm only" rule; used `bun install` (469 pkgs, 6s) and `bun run dev` (Astro v6.3.7, port 3000).
- Vite blocked the trycloudflare hostname (403 "not allowed"); fixed by adding `server.allowedHosts: ['.trycloudflare.com']` to astro.config.mjs, committed as f92915c (used repo owner's git identity from log; global git identity unset in this env).
- Tunnel URL this session: https://hence-william-aquatic-charts.trycloudflare.com (quick tunnel — URL changes on each restart). Logs: /tmp/astro-dev.log, /tmp/cloudflared.log.

## Session — "fix all" refactor (Dec 2026, cont.)
- All static sections now .astro components; only Navbar hydrates (1 astro-island vs 6 before); motion no longer shipped; entrance animations replaced by CSS `.reveal` classes in index.css.
- Astro gotcha learned: .astro frontmatter is plain TS, NOT TSX — helpers cannot return JSX (broke astro check in Community/Footer); moved icon selection into template conditionals.
- Astro gotcha: escaped quotes in HTML attributes break parsing — JoinCta SVG data-URI background moved to `.pattern-diagonal` CSS class.
- astro check was crashing: @astrojs/check 0.9.12 ships @astrojs/astro2tsx 0.1.6 (wasm) with @napi-rs/wasm-runtime 1.2.7 + @emnapi 2.0.0-beta.3 that fail to init; fixed via npm overrides (wasm-runtime ^1.3.0, @emnapi/* ^1.11.3). Node 22 and 26 both affected.
- Biome 2.6 replaces ESLint+Prettier; scoped to JS/TS/CSS/JSON (not .astro, not .md — it reformats markdown and collapses AGENTS.md aligned columns). Scripts: lint (tsc), lint:biome, lint:astro, format, check.
- bun.lock generated by bun install is untracked on purpose (project standard is npm per AGENTS.md).
- Tunnel still live: https://hence-william-aquatic-charts.trycloudflare.com (org page verified 200).

## Sesi Dev Tunnel & Tooling (Des 2026)
- **Git identity dikonfirmasi owner**: `Indra Sah Noeldy <twinightwheel50@gmail.com>` — sudah diset repo-lokal via `git config`, commit berikutnya tidak perlu flag `-c` inline.
- `scripts/dev-tunnel.mjs`: prompt interaktif `[1] langsung` vs `[2] background service` (readline, non-TTY → fallback foreground). Log background: `os.tmpdir()/dev-tunnel.log`.
- `scripts/wait-for-server.mjs`: helper poll `http.get` (timeoutMs/intervalMs) — dipakai dev-tunnel & preview-screenshot.
- `package.json` overrides: `@napi-rs/wasm-runtime ^1.3.0` + `@emnapi/runtime` — fix crash `preview:screenshot` di Node 26.
- `npm run check` = `tsc --noEmit` + `biome check .` + `astro check` (13 file, 0 error).
- Gotcha pkill: `pkill -f cloudflared` self-match dengan cmdline bash sendiri → gunakan bracket trick `pkill -f 'cloudflared[ ]tunnel'` atau `pkill -x`.
- Gotcha komentar `**/`: di dalam block comment JS/TS, `**/` menutup komentar lebih awal — hindari pola glob di komentar.
- Branding diperbarui ke "Blackberry Empire"; `bun.lock` di-gitignore (standar npm).
- Commit sesi: `3430063` (config/branding), `0366d7a` (dev tunnel interaktif), `af9e2b9` (gitignore), `72160dc` (tooling lucide/biome).

## Identitas Git yang Sah (Owner)
- `Indra Sah Noeldy <twinightwheel50@gmail.com>` — identitas utama, diset repo-lokal.
- `girsang395@gmail.com` — **juga milik owner** (konfirmasi langsung, Des 2026). Jika muncul di commit/log mana pun, perlakukan sebagai sah — jangan ditandai sebagai identitas asing/palsu.
- `google-labs-jules[bot]` — bot sesi coding ini, normal.
- `root <root@indra87g..>` — commit fallback tanpa identitas terkonfigurasi; aman diabaikan.
- Keputusan 404 (Des 2026): pakai halaman 404 bawaan Starlight; `src/pages/404.astro` custom dihapus untuk menghindari bentrok route (hard error di Astro mendatang). Terverifikasi: title "404 | Blackberry Empire", teks "Halaman tidak ditemukan" (locale id).

## Sesi Wiki Starlight & Upgrade Astro (Des 2026)
- Upgrade astro 6 → 7.5.1; semua integrasi ikut (@astrojs/react 7.1.10, sitemap 3.7.8, astro-icon, robots-txt, seo). Baru: @astrojs/starlight 0.43.3.
- **Gotcha Starlight 0.43 + Astro 7**: WAJIB ada `src/content.config.ts` yang mendefinisikan koleksi `docs` (`docsLoader()` + `docsSchema()` dari `@astrojs/starlight/loaders` & `/schema`) — tanpa itu build "sukses" tapi halaman wiki TIDAK dibuat (warning: `collection "docs" does not exist or is empty`).
- Sidebar Starlight 0.43: API baru — grup butuh `{ label, items: [{ autogenerate: { directory } }] }`, bukan `autogenerate` langsung di grup.
- Halaman Starlight TIDAK memuat `src/index.css` situs — font (Outfit) & radius-0 harus dideklarasikan ulang di customCss.
- Tema wiki: `src/styles/starlight.css` memetakan `--sl-color-*` ke token Digital Verdance via `customCss`. Verifikasi computed style Playwright: bg #0e150f, teks #dde5da, font Outfit, link #6bfb9a — exact match.
- `preview:screenshot` kini memindai `dist/**/*.html` (14 screenshot, /wiki ikut); fix suffix '-index' nyangkut pada rute nested.
- Kuota `look_at_image` 403 dua kali → fallback verifikasi: computed style Playwright (lebih presisi untuk token) + grep bundle CSS di dist/.
- Commit sesi: `9c08517` (dev tunnel interaktif), `7ad0ae4` (upgrade astro), `83f866e` (wiki), `3c1be5f` (identitas), `c81bbe8` (404), `8091c22` (tema wiki), `0f059ed` (screenshot dist).

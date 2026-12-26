@AGENTS.md

# sarmadmir.dev — v2 (branch `v2`)

The full portfolio, built from the "Sarmad OS" v3 design system. `main` is the holding page that production serves; it stays untouched until Sarmad merges `v2` into it.
Read `../command-center/PORTFOLIO_BRIEF.md` first: its stack (§7), budgets (§9) and process (§10) are binding. The design system's README and mockups are in `../command-center/design-reference/sarmad-os-v3/`; the build plan and its decisions are in `../command-center/plans/2026-12-11-v2-site-from-sarmad-os-v3.md`.

One page (`/`) in five sections: hero, About, Work, Play, Contact. Every section is server-rendered and complete without script; motion, the field and the boot are layered over it. Content that Sarmad has not supplied yet is written `[placeholder: …]` through `<Pending>`.

## Map
- `src/app/layout.tsx` (fonts, theme bootstrap, the boot's once-per-session head script) → `src/app/providers.tsx` (theme, the one Lenis, the stage) → `src/app/(site)/layout.tsx` (skip link, boot, field, taskbar, theme control) → `src/app/(site)/page.tsx` (the sections, then `Choreography`). `src/app/lab/` is outside the site group: dev pages, noindex (`/lab/tokens`, `/lab/cube` which replays the boot).
- `src/styles/tokens.json` → `npm run tokens` → `src/styles/tokens.css`. Generated, never hand-edited; see `src/styles/README.md`. Other stylesheets: `material.css` (stone, grain, frosted slate), `controls.css`, `frames.css`, `shell.css` (taskbar), `work.css` (the strip and its reserved travel), `reveals.css` (arrivals), `story.css` (Play's beats while their story runs), `boot.css` (the veil).
- `src/content/*.ts`, `src/config/site.ts`: all copy and links. `src/config/metadata.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`: SEO.
- `src/lib/stage/`: **the stage**, the page's one canvas and one WebGL context. three.js and R3F run in a Web Worker on an OffscreenCanvas (`stage.worker.ts` → `core.tsx` → `StageRoot.tsx`). `Stage.tsx` is the page side: it starts the worker, and draws on the page instead when a worker cannot hold a canvas or has no WebGL there (Safari 16). `protocol.ts` is every message, `client.ts` the page's handle (`stage.set()`, `stage.subscribe`), `inputs.ts` what scenes read inside the stage. three.js must never be imported by anything that runs on the page (an e2e test checks the chunks).
- `src/components/field/`: the particle field behind the page. `Field.tsx` (page) measures where each formation's section is and builds the particles as data (`formations.ts`, pure); `FieldLayer.tsx` and `field-material.ts` (stage) draw one points buffer. Formations: hero band, orbit round the About render, lanes for Work, a shot's arc, the chess lattice, a horizon at Contact, and the mark's seam between sections. Particles drift by depth as the page scrolls (none under reduced motion: the field is carried with the page). Leaving the hero is a camera move, not a scroll: the camera travels forward through the hero's particles (`dolly()` in `formations.ts`, the same sum in the shader). `signals.ts` carries the Work travel, the reveal and the pin to it.
- `src/components/boot/`: the boot. The page owns the run and its time (`run.ts`, `rig.ts`, `timeline.ts`, `driver.ts` on the GSAP ticker) and sends the cube's pose each frame; `BootScene.tsx` draws it on the stage; `framing.ts` (the camera's distances, larger on an upright phone) and `lighting.ts` (the key falls on the carved face; its strength follows the theme's ground) are pure and tested. `session.ts` keeps it to once per session. `Boot.tsx` is the veil, the loader and Skip. The scramble is two turns (`SCRAMBLE_LENGTH` in `model.ts`), each of a layer that carries part of the mark: the stages after the solve are fixed by the tokens at 2.88 s, and the boot must land under 4 s on a fast network (a rig test holds the sequence to 3.4 s).
- `src/components/motion/`: scroll choreography, all of it set up from `Choreography.tsx` in idle periods after hydration. `reveals.ts` (one IntersectionObserver; arrivals are CSS animations in `reveals.css`; section titles rise letter by letter and are put back as plain text), `work-travel.ts` (the Work strip: a sticky stage whose travel is the page's scroll; it fires `work-window` from `work-window.ts` when it names the window in focus, which can be after the page stopped moving, and the taskbar listens), `folds.ts` (Contact swings up from its top edge as it arrives: a fold, wide frames with motion only), `story.ts` (Play's beats: each game's scroll progress, set on `[data-beat]` as `--story`, a `story` event and `data-step`), `parallax.ts`, `tilt.ts`. Pure logic lives in `*-state.ts` with unit tests. Once its first idle period has set everything up, `Choreography` marks `<html data-choreography="N">` (N parts); e2e tests wait on it instead of sleeping.
- `src/components/shell/`: `Taskbar.tsx` (pill at the top from 768px, bar at the bottom on phones; Flip morph to the docked title, the lens), `taskbar-state.ts`, `ThemeControl.tsx` (fixed top right, `data-theme-control`; on phones it hides and comes back with the bar, except at the bottom of the page, where it would sit on the contact buttons: `smallControlShown`).
- `src/components/sections/`: the five sections, `Section.tsx`, `ContactForm.tsx` (posts to `src/app/api/contact/route.ts`; rules in `src/lib/contact.ts`). With script the form posts JSON and gets JSON; without, it posts urlencoded and the route answers with a 303 to `src/app/contact/sent` or `src/app/contact/not-sent` (noindex). The route reads at most about 50 KB as a stream (the longest valid message, written the most expensive way).
- `src/components/play/`: `GameSlot.tsx` loads each game's chunk when its beat is near and holds the start control. `story.ts` is a beat's story (three steps, shared thresholds, `followStory()`); until a game starts, its title screen plays it: `basketball/demo.ts` (one swish from the game's own physics), `chess/demo.ts` (the Italian Game). `basketball/` (physics, 2D canvas drawing), `chess/` (board on chess.js, `opponent.ts`, `announce.ts`).
- `src/lib/motion/`: `gsap.ts` (gsap, ScrollTrigger, useGSAP), `flip.ts` (the opt-in Flip plugin), `SmoothScroll.tsx` (the one Lenis, `useLenis()`), `tokens.ts` (durations and eases read from CSS), `useReducedMotion.ts`.
- `src/lib/theme/`: `ThemeProvider.tsx` (`useTheme()`), `theme.ts` (rules and the inline bootstrap).

## Rules
- System values only. The colour, font, text, radius, shadow and ease namespaces of Tailwind are reset, so `bg-red-500`, `text-sm`, `rounded-2xl`, `shadow-md`, `ease-in-out` do not exist. Use `bg-ground`, `text-ink-2`, `rounded-lg`, `shadow-stone`, `ease-spring`, `t-fast`, and a type role for text (`type-hero`, `type-title-1`, `type-body-lg`, `type-small`, `type-label`, `eyebrow`): a role sets face, size, line height, weight and tracking together. Spacing is N × 4px.
- Tailwind scans only `src/**/*.{ts,tsx}` for class names (`source(none)` in `globals.css`).
- Theming is `data-theme` on `<html>`; it also works on any nested element. Never hard-code a colour.
- One scroll runtime: import GSAP only from `@/lib/motion/*`; never import `lenis` elsewhere. ESLint enforces it. No anime.js, Barba or Rellax.
- One WebGL context: never render `<Canvas>`. Anything 3D is a scene inside `StageRoot.tsx`, fed plain data through `stage.set()` (rarely changing state) or the per-frame message. Scenes touch no DOM: they may run in a worker.
- Breakpoints: 768px puts the bar at the top; layouts stay one column until 1024px; two-column compositions, the Work strip and parallax start at 1024px.
- Every moving thing has a static state under reduced motion, and the page must read whole with scripts off.
- Bare text on the ground carries `data-field-quiet`: the field draws no particle over it. A new block of body copy outside a stone slab needs the attribute (the scene keeps 16 blocks; see `QUIET_LIMIT`).
- Things that arrive say so in markup (`data-reveal`, `data-reveal="open"`, `data-reveal-stagger`, `data-arrive` in the hero, `data-parallax="-0.3"`, `data-fold` on a section's content). Folds only on sections whose own object does not move on scroll (not Hero, Work or Play). Motion code reads the attributes; sections never import motion code.
- Startup work goes in its own task after hydration (`setTimeout(…, 0)` or an idle callback). The hydration task is the TBT budget.
- Write the standard `backdrop-filter` only.
- Copy: facts only, no emoji. Pending content is `[placeholder: …]`.

## Gotchas
- `cacheComponents` is on. Routes you navigate away from stay mounted but hidden (React Activity); their effects clean up and re-run. Read `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md` before adding stateful UI.
- Turbopack ships the worker as a same-origin classic script whose URL carries a `#params=` fragment. A Playwright route for it must match the URL without the fragment.
- The CSP in `next.config.ts` has no `blob:` or `worker-src`. GLB textures, Draco and KTX2 loaders will need them.
- `three` is pinned to 0.182.0: R3F 9.8 constructs `THREE.Clock`, and r183+ logs a deprecation warning for it. Unpin when R3F moves to `THREE.Timer`.
- R3F resets its clock whenever the `frameloop` prop changes. The stage keeps it at `demand` and `src/lib/three/frame-driver.ts` asks for frames (`drawMode` in `inputs.ts` decides: never, demand, always).
- The React Compiler lint rejects assigning to a `useMemo` value inside `useFrame`. Put per-frame writes behind a method on the object (see `createFieldMaterial().update`).
- GSAP writes `translate/rotate/scale: none` inline on anything it transforms. Arrivals are CSS animations so they never fight an element's own transitions; do not animate a `data-reveal` element's opacity or translate with GSAP.
- Setting `inert` or a root-level attribute forces a whole-document style recalculation (30 to 40 ms on a throttled phone). Do it outside the hydration task.
- Work's travel is reserved in CSS from the number of windows (`--work-windows`), so the page's height is right in the first HTML. `work-travel.ts` measures the same distance and overrides it; it measures only when the layout changes, never while the strip moves.
- Section titles are split into letters only while they rise, with measured `margin-left` per letter so kerning pairs do not shift when the plain text returns.
- `npm run typecheck` needs a prior build or `next dev` run (route types are generated into `.next/types`). The build type-checks `tests/` too.
- A test that counts work "while something moves" must first wait for the page to settle (travel set up, `canvas[data-stage="ready"]`, fonts): a slow CI runner is still starting up when the first paint is done.

## Ports
- Dev and `next start` are pinned to 3200. QA tools (crawl, Playwright, Lighthouse) use 3100.
- Never start a server on 3001 (Input2PDF). Never run an unpinned `next dev`: it falls through to 3001 when 3000 is busy.

## Commands and gates
- `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`
- `npm run test:run`: Vitest (`tests/**/*.test.ts(x)`: tokens, theme, stage, boot, field formations, choreography state, taskbar state, games, contact rules, QR).
- `npm run e2e`: Playwright against the production build on 3100 (needs `npm run build`). Specs in `tests/e2e/`; `fixtures.ts` marks the boot as seen, `boot.spec.ts` does not.
- `npm run qa:crawl -- --strict`: route crawl at 375 / 768 / 1440; exits 1 on a blocker.
- `npm run qa:lighthouse`: the §9 budgets on `/` (LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms, mobile, median of 5). `tests/e2e/budget.spec.ts` holds route JS to 250 KB gz.
- CI (`.github/workflows/ci.yml`) runs all of them on every push to `v2`. The browser gates report independently, so a Playwright failure still shows the Lighthouse numbers.

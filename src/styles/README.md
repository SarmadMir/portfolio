# Styles

| File | What it is |
| --- | --- |
| `tokens.json` | The Sarmad OS design system tokens, version 3. Copied unchanged from `project/tokens.json` in the "Sarmad OS" artifact (https://claude.ai/artifact/5knsSoYnAUY4vFJGM5N37s) on 2026-12-11 (sha256 `79b4906a…5278`). |
| `tokens.css` | Generated from `tokens.json`. One CSS variable per token, the grain tile as one data URI (`--grain`), the Tailwind `@theme` aliases from the system's build notes, the `t-fast` / `t-base` / `t-slow` / `t-boot` utilities and one `type-<role>` utility per type role. |
| `frames.css` | The 375 frame: the few token variables the system gives a different value under 768px (hero 52px, taskbar 13px, lens 36px, blur 14px) and the 36px section title, which is a pending token. Hand-written; every line cites its source. |
| `material.css` | The README's two recipes as utilities: `stone` (colour, then grain) and `frost` (frosted slate), plus `grain` on its own. Hand-written; nothing in it animates. |
| `fonts.ts` | Marcellus 400, Instrument Sans (`wdth`), Geist Mono through `next/font`, as `--font-display`, `--font-text`, `--font-mono` on `<html>`. |

`tokens.css` is never edited by hand. To change a value, change it in the design system, replace `tokens.json`, run `npm run tokens`, and commit both files. `tests/tokens.test.ts` fails when the two drift apart, and `tests/tailwind-theme.test.ts` checks what the utilities compile to.

Theming: dark values sit on `:root` and `[data-theme="dark"]`, light values on `[data-theme="light"]`. Utilities read the variables directly, so `data-theme` also works on any nested element.

Using the material:

- `stone` is `surface` with the grain. For a `surface-2` slab (title bars, inputs, media frames) add `[--stone:var(--surface-2)]`.
- `frost` is for the taskbar, its pill and the lens only. The pill swaps the shadow with `[--frost-shadow:var(--shadow-pill)]`.
- The ground carries the grain through `body::before` (fixed, behind the canvas and the page).

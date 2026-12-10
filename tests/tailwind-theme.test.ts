import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { compile } from "tailwindcss";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Compiles src/app/globals.css with Tailwind itself and checks what the
 * utilities turn into: the contract between tokens.css and the class names
 * the site is written in.
 */
const require = createRequire(import.meta.url);
const entry = resolve(process.cwd(), "src/app/globals.css");

const ON_SYSTEM = [
  "bg-ground", "text-ink-2", "border-line-strong", "font-display", "font-mono",
  "text-hero", "text-label", "rounded-lg", "rounded-pill", "ease-spring",
  "t-fast", "t-base", "t-slow", "t-boot", "p-6", "shadow-stone", "shadow-frost", "transition-colors",
  "type-hero", "type-label", "text-taskbar", "stone", "frost", "grain",
];
const OFF_SYSTEM = [
  "bg-red-500", "text-white", "bg-black", "rounded-2xl", "ease-in-out",
  "font-sans", "text-sm", "text-9xl", "shadow", "shadow-md",
];

let css = "";

beforeAll(async () => {
  const compiler = await compile(readFileSync(entry, "utf8"), {
    base: dirname(entry),
    from: entry,
    loadStylesheet: async (id, base) => {
      const path = id === "tailwindcss" ? require.resolve("tailwindcss/index.css") : resolve(base, id);
      return { path, base: dirname(path), content: readFileSync(path, "utf8") };
    },
  });
  css = compiler.build([...ON_SYSTEM, ...OFF_SYSTEM]);
});

/** Declarations of the rule for one utility class. */
function utility(name: string): string {
  const start = css.indexOf(`.${name} {`);
  if (start === -1) return "";
  return css.slice(start, css.indexOf("\n  }", start));
}

describe("utilities resolve to token variables", () => {
  it("colours read the theme variable directly, so a nested [data-theme] scope repaints", () => {
    expect(utility("bg-ground")).toContain("background-color: var(--ground)");
    expect(utility("text-ink-2")).toContain("color: var(--ink-2)");
    expect(utility("border-line-strong")).toContain("border-color: var(--line-strong)");
  });

  it("font utilities use the next/font variables with the system's fallbacks", () => {
    expect(utility("font-display")).toContain('font-family: var(--font-display), Georgia, "Times New Roman", serif');
    expect(utility("font-mono")).toContain('font-family: var(--font-mono), ui-monospace, "SF Mono", Menlo, monospace');
  });

  it("a type role sets size, line height, weight and tracking together", () => {
    const hero = utility("text-hero");
    expect(hero).toContain("font-size: var(--text-hero)");
    expect(hero).toContain("var(--text-hero--line-height)");
    expect(hero).toContain("var(--text-hero--font-weight)");
    expect(utility("text-taskbar")).toContain("var(--text-taskbar--letter-spacing)");
  });

  it("a type-* utility is the whole role: face included", () => {
    expect(utility("type-hero")).toContain("font-family: var(--font-display), Georgia");
    expect(utility("type-hero")).toContain("font-size: var(--text-hero)");
    expect(utility("type-label")).toContain("font-family: var(--font-mono)");
  });

  it("radii and easings are the system's", () => {
    expect(utility("rounded-lg")).toContain("border-radius: var(--radius-lg)");
    expect(utility("rounded-pill")).toContain("border-radius: var(--radius-pill)");
    expect(utility("ease-spring")).toContain("transition-timing-function: var(--ease-spring)");
  });

  it("shadows are the system's, never Tailwind's black ones", () => {
    expect(utility("shadow-stone")).toContain("--tw-shadow: var(--shadow-stone)");
    expect(utility("shadow-frost")).toContain("--tw-shadow: var(--shadow-frost)");
  });

  it("a transition with no t-* still runs on a system duration and curve", () => {
    expect(utility("transition-colors")).toContain("var(--default-transition-duration)");
    expect(css).toContain("--default-transition-duration: var(--duration-fast)");
    expect(css).toContain("--default-transition-timing-function: var(--ease-standard)");
  });

  it("t-fast, t-base and t-slow set the three durations", () => {
    expect(utility("t-fast")).toContain("transition-duration: var(--duration-fast)");
    expect(utility("t-base")).toContain("transition-duration: var(--duration-base)");
    expect(utility("t-slow")).toContain("transition-duration: var(--duration-slow)");
  });

  it("spacing steps are multiples of 4px", () => {
    expect(utility("p-6")).toContain("padding: calc(var(--spacing) * 6)");
    expect(css).toMatch(/--spacing: 4px;/);
  });
});

/** The text of the at-rule or rule that starts at `marker`, braces balanced. */
function block(source: string, marker: string): string {
  const start = source.indexOf(marker);
  if (start === -1) return "";
  let depth = 0;
  for (let i = source.indexOf("{", start); i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    if (source[i] === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  return "";
}

describe("material", () => {
  it("stone is surface, then the grain layer over it", () => {
    const stone = block(css, ".stone {");
    // surface by default; --stone swaps the fill (surface-2 for bars, inputs and media frames).
    expect(stone).toContain("background-color: var(--stone, var(--surface))");
    expect(stone).toContain("position: relative");
    expect(stone).toMatch(/&::before\s*\{[^}]*background-image: var\(--grain\)/);
    expect(stone).toMatch(/&::before\s*\{[^}]*background-size: var\(--grain-tile\) var\(--grain-tile\)/);
    expect(stone).toMatch(/&::before\s*\{[^}]*opacity: var\(--grain-opacity\)/);
    expect(stone).toMatch(/&::before\s*\{[^}]*mix-blend-mode: overlay/);
    expect(stone).toMatch(/&::before\s*\{[^}]*border-radius: inherit/);
    expect(stone).toMatch(/&::before\s*\{[^}]*pointer-events: none/);
  });

  it("frost is surface at 72% over a soft blur, with a cut edge, the grain, and an opaque fallback", () => {
    const frost = block(css, ".frost {");
    expect(frost).toContain("background-color: var(--frost-tint)");
    expect(frost).toContain("border: 1px solid var(--frost-border)");
    expect(frost).toContain("box-shadow: var(--frost-shadow, var(--shadow-frost))");
    expect(frost).toContain("backdrop-filter: blur(var(--frost-blur)) saturate(var(--frost-saturate))");
    expect(frost).toMatch(/&::before\s*\{[^}]*background-image: var\(--grain\)/);
    expect(frost).toMatch(/@supports not \(backdrop-filter: blur\(1px\)\)\s*\{[^}]*background-color: var\(--surface-2\)/);
  });

  it("writes only the standard backdrop-filter property; the build adds any prefix", () => {
    for (const file of ["src/styles/material.css", "src/app/globals.css", "src/styles/frames.css"]) {
      expect(readFileSync(resolve(process.cwd(), file), "utf8"), file).not.toContain("-webkit-backdrop-filter");
    }
  });

  it("never animates the material: no transition or animation on blur, grain or tint", () => {
    const source = readFileSync(resolve(process.cwd(), "src/styles/material.css"), "utf8");
    expect(source).not.toMatch(/transition|animation/);
  });
});

describe("the 375 frame", () => {
  const frames = readFileSync(resolve(process.cwd(), "src/styles/frames.css"), "utf8");

  it("takes the small-frame values the system names, under 768px", () => {
    const small = block(frames, "@media (max-width: 767px)");
    expect(small).toContain("--text-hero: 52px;");
    expect(small).toContain("--text-taskbar: 13px;");
    expect(small).toContain("--lens-size: 36px;");
    expect(small).toContain("--frost-blur: 14px;");
  });

  it("marks the 36px section title as a pending token, not a system value", () => {
    expect(frames).toMatch(/--text-title-1: 36px;\s*\/\*[^*]*pending token/i);
  });

  it("is loaded after the tokens it overrides", () => {
    const source = readFileSync(entry, "utf8");
    expect(source.indexOf("frames.css")).toBeGreaterThan(source.indexOf("tokens.css"));
  });
});

describe("nothing outside the system exists", () => {
  it.each(OFF_SYSTEM)("%s generates no rule", (name) => {
    expect(utility(name)).toBe("");
  });
});

describe("the theme layer", () => {
  it("never declares a variable as itself (tokens stay the single declaration)", () => {
    expect(css).not.toMatch(/(--[a-z0-9-]+): var\(\1\)/);
  });

  it("scans only the app's TypeScript for class names, not docs, tests or scripts", () => {
    const source = readFileSync(entry, "utf8");
    expect(source).toContain('@import "tailwindcss" source(none);');
    expect(source).toContain('@source "../**/*.{ts,tsx}";');
  });
});

describe("base rules", () => {
  it("paints the page in ground and ink and sets the text face", () => {
    expect(css).toMatch(/body\s*\{[^}]*background-color: var\(--ground\)/);
    expect(css).toMatch(/body\s*\{[^}]*color: var\(--ink\)/);
    expect(css).toContain("--default-font-family: var(--font-text), system-ui, sans-serif");
  });

  it("draws the focus ring the system specifies", () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline: 2px solid var\(--focus\)/);
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline-offset: 2px/);
  });

  it("lays the grain over the ground, fixed, behind the page", () => {
    expect(css).toMatch(/body::before\s*\{[^}]*position: fixed/);
    expect(css).toMatch(/body::before\s*\{[^}]*background-image: var\(--grain\)/);
    expect(css).toMatch(/body::before\s*\{[^}]*z-index: -1/);
  });

  it("balances headings", () => {
    expect(css).toMatch(/h1,\s*h2,\s*h3\s*\{[^}]*text-wrap: balance/);
  });

  it("never turns on native smooth scrolling (Lenis is the one scroll runtime)", () => {
    expect(css).not.toMatch(/scroll-behavior:\s*smooth/);
  });
});

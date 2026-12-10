/**
 * scripts/brand/render.ts — the seam mark as files, for the places that need an
 * image: the favicon, the Apple touch icon and the Open Graph card.
 *
 *   npm run brand
 *
 * Everything is drawn from the same constants the site uses (src/lib/mark.ts)
 * and the design tokens, then rasterised with Playwright's Chromium. In the
 * interface the mark is always an inline <svg>; these files exist because an
 * <img> cannot inherit colour. Re-run after the mark or its inks change.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { site } from "../../src/config/site";
import { MARK_BOX, MARK_STROKE, markPath } from "../../src/lib/mark";
import { readTokens } from "../../src/lib/tokens/model";

const ROOT = process.cwd();
const PUBLIC = resolve(ROOT, "public");
const colour = Object.fromEntries(
  readTokens()
    .sections.find((section) => section.id === "color")!
    .tokens.map((token) => [token.name, token.value]),
);
const INK = { dark: colour.ink.dark, light: colour.ink.light };
const GROUND = colour.ground.dark;
const INK_2 = colour["ink-2"].dark;

const mark = (ink: string, extra = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARK_BOX} ${MARK_BOX}"${extra}>` +
  `<path d="${markPath()}" fill="none" stroke="${ink}" stroke-width="${MARK_STROKE}" stroke-linejoin="miter" stroke-linecap="butt"/></svg>`;

/** The favicon: the ink follows the browser's own theme. */
const iconSvg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARK_BOX} ${MARK_BOX}">` +
  `<style>path{stroke:${INK.dark}}@media (prefers-color-scheme: light){path{stroke:${INK.light}}}</style>` +
  `<path d="${markPath()}" fill="none" stroke-width="${MARK_STROKE}" stroke-linejoin="miter" stroke-linecap="butt"/></svg>\n`;

const font = (file: string) => readFileSync(resolve(ROOT, "scripts/brand/fonts", file)).toString("base64");

/** A 32px PNG wrapped as a one-image .ico, for clients that ask for /favicon.ico. */
function ico(png: Buffer): Buffer {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // one image
  header.writeUInt8(32, 6); // width
  header.writeUInt8(32, 7); // height
  header.writeUInt16LE(1, 10); // colour planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(22, 18); // offset of the image data
  return Buffer.concat([header, png]);
}

async function main() {
  const browser = await chromium.launch();
  const render = async (html: string, width: number, height: number, transparent: boolean) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<!doctype html><html><body style="margin:0">${html}</body></html>`);
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot({ omitBackground: transparent, clip: { x: 0, y: 0, width, height } });
    await page.close();
    return png;
  };

  writeFileSync(resolve(PUBLIC, "icon.svg"), iconSvg);

  // 32px fallbacks in both inks: 4px of air around the mark so it does not touch the tab's edge.
  const small = (ink: string) => `<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center">${mark(ink, ' width="26" height="26"')}</div>`;
  const onDark = await render(small(INK.dark), 32, 32, true);
  const onLight = await render(small(INK.light), 32, 32, true);
  writeFileSync(resolve(PUBLIC, "icon-32-on-dark.png"), onDark);
  writeFileSync(resolve(PUBLIC, "icon-32-on-light.png"), onLight);
  writeFileSync(resolve(ROOT, "src/app/favicon.ico"), ico(onLight));

  // Apple touch icon: the mark in ink on ground (iOS adds the rounding).
  const apple = `<div style="width:180px;height:180px;background:${GROUND};display:flex;align-items:center;justify-content:center">${mark(INK.dark, ' width="96" height="96"')}</div>`;
  writeFileSync(resolve(PUBLIC, "apple-icon.png"), await render(apple, 180, 180, false));

  // Open Graph, 1200×630 (README, The mark): the mark at 240px, left, on ground,
  // the name in the hero style and the domain in the label style. Type is sized
  // from the quarter-scale drawing on the Seam mark page (20px and 9px there).
  const og = `
    <style>
      @font-face { font-family: Display; src: url(data:font/woff2;base64,${font("Marcellus-Regular.woff2")}) format("woff2"); }
      @font-face { font-family: Mono; font-weight: 100 900; src: url(data:font/woff2;base64,${font("GeistMono-Variable.woff2")}) format("woff2"); }
    </style>
    <div style="width:1200px;height:630px;box-sizing:border-box;background:${GROUND};display:flex;align-items:center;gap:80px;padding:0 112px">
      ${mark(INK.dark, ' width="240" height="240"')}
      <div style="display:flex;flex-direction:column;gap:16px">
        <div style="font-family:Display;font-size:80px;line-height:1;font-weight:400;color:${INK.dark}">${site.name}</div>
        <div style="font-family:Mono;font-size:36px;line-height:48px;font-weight:500;letter-spacing:0.08em;text-transform:uppercase;color:${INK_2}">${site.domain}</div>
      </div>
    </div>`;
  writeFileSync(resolve(PUBLIC, "og.png"), await render(og, 1200, 630, false));

  await browser.close();
  console.log("[brand] icon.svg, icon-32-on-dark.png, icon-32-on-light.png, apple-icon.png, og.png → public/; favicon.ico → src/app/");
}

void main();

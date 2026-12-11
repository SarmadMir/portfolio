import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { siteMetadata as metadata } from "@/config/metadata";
import { site } from "@/config/site";
import { markPath } from "@/lib/mark";

const inPublic = (path: string) => resolve(process.cwd(), "public", path.replace(/^\//, ""));

describe("the site's icons", () => {
  const icons = metadata.icons as { icon: { url: string; media?: string; type?: string }[]; apple: { url: string }[] };

  it("are the seam mark: an SVG whose ink follows the browser's theme, and a 32px PNG in each ink", () => {
    expect(icons.icon.map((icon) => icon.url)).toEqual(["/icon.svg", "/icon-32-on-dark.png", "/icon-32-on-light.png"]);
    expect(icons.icon[1].media).toBe("(prefers-color-scheme: dark)");
    expect(icons.icon[2].media).toBe("(prefers-color-scheme: light)");
    for (const icon of [...icons.icon, ...icons.apple]) expect(existsSync(inPublic(icon.url)), icon.url).toBe(true);
  });

  it("draw the mark's own path in the two inks, and nothing else", () => {
    const svg = readFileSync(inPublic("/icon.svg"), "utf8");
    expect(svg).toContain(`d="${markPath()}"`);
    expect(svg).toContain("path{stroke:#e7e4de}");
    expect(svg).toContain("@media (prefers-color-scheme: light){path{stroke:#1f1e1b}}");
    expect(svg.match(/<path/g)).toHaveLength(1);
  });

  it("leave nothing of the holding page's set behind", () => {
    for (const old of ["icon0.svg", "icon1.png", "apple-icon.png"]) {
      expect(existsSync(resolve(process.cwd(), "src/app", old)), old).toBe(false);
    }
  });
});

describe("the share card", () => {
  it("is 1200 by 630 and named for the site", () => {
    const image = (metadata.openGraph as { images: { url: string; width: number; height: number; alt: string }[] }).images[0];
    expect(image).toMatchObject({ url: "/og.png", width: 1200, height: 630 });
    expect(image.alt).toContain(site.name);
    expect(existsSync(inPublic(image.url))).toBe(true);
    // PNG header: width and height are the two big-endian words after the IHDR tag.
    const png = readFileSync(inPublic(image.url));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("is what large-card previews use", () => {
    expect((metadata.twitter as { card: string }).card).toBe("summary_large_image");
  });
});

describe("the home's title", () => {
  const home = `${site.name} · ${site.role}`;

  it("is the name and the role, and the share previews say the same", () => {
    expect((metadata.title as { default: string }).default).toBe(home);
    expect((metadata.openGraph as { title: string }).title).toBe(home);
    expect((metadata.twitter as { title: string }).title).toBe(home);
  });

  it("leaves other pages as 'Page · name'", () => {
    expect((metadata.title as { template: string }).template).toBe(`%s · ${site.name}`);
  });
});

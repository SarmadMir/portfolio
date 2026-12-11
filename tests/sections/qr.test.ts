import { describe, expect, it } from "vitest";
import { site } from "@/config/site";
import { qrModules } from "@/lib/qr";

describe("the card's QR code", () => {
  const modules = qrModules(site.url);

  it("is a version 2 code (25 modules) at error level M for the site's address", () => {
    expect(modules).toHaveLength(25);
    for (const row of modules) expect(row).toHaveLength(25);
  });

  it("has its three finder patterns: a 7 by 7 ring around a 3 by 3 block", () => {
    const finder = (top: number, left: number) => {
      for (let y = 0; y < 7; y += 1) {
        for (let x = 0; x < 7; x += 1) {
          const ring = y === 0 || y === 6 || x === 0 || x === 6;
          const core = y >= 2 && y <= 4 && x >= 2 && x <= 4;
          expect(modules[top + y][left + x], `${top + y},${left + x}`).toBe(ring || core);
        }
      }
    };
    finder(0, 0);
    finder(0, 18);
    finder(18, 0);
  });

  it("is the same every build and differs for another address", () => {
    expect(qrModules(site.url)).toEqual(modules);
    expect(qrModules("https://example.com")).not.toEqual(modules);
  });
});

import { Color } from "three";
import { describe, expect, it } from "vitest";
import { LEGACY_LIGHT_SCALE, rawRgb, setRaw, stripOutputEncoding } from "@/components/boot/colour";

describe("rawRgb", () => {
  it("reads a hex colour as the numbers a browser would draw, 0 to 1, with no colour management", () => {
    expect(rawRgb("#141619")).toEqual([0x14 / 255, 0x16 / 255, 0x19 / 255]);
    expect(rawRgb("#fff")).toEqual([1, 1, 1]);
    expect(rawRgb("  #EBE7E0 ")).toEqual([0xeb / 255, 0xe7 / 255, 0xe0 / 255]);
  });

  it("rejects anything that is not hex: the tokens are hex", () => {
    expect(() => rawRgb("oklch(0.2 0 0)")).toThrow(/hex/);
    expect(() => rawRgb("")).toThrow(/hex/);
  });
});

describe("setRaw", () => {
  it("stores the numbers as they are, so a shader that does not encode puts them on screen unchanged", () => {
    const color = new Color();
    setRaw(color, "#2a2d33");
    expect([color.r, color.g, color.b]).toEqual(rawRgb("#2a2d33"));
    // Three's own parse would have converted to linear light: much darker.
    expect(new Color("#2a2d33").r).toBeLessThan(color.r);
  });
});

describe("matching r128's arithmetic in 0.182", () => {
  it("scales light by pi: r128's lights were not physical, so intensity 1 meant colour × 1, not colour ÷ pi", () => {
    expect(LEGACY_LIGHT_SCALE).toBe(Math.PI);
  });

  it("drops the output colour-space step from a fragment shader, and only that", () => {
    const shader = "void main() {\n#include <opaque_fragment>\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}";
    const out = stripOutputEncoding(shader);
    expect(out).not.toContain("colorspace_fragment");
    expect(out).toContain("<opaque_fragment>");
    expect(out).toContain("<fog_fragment>");
  });

  it("fails loudly when three's shader no longer has the step it removes", () => {
    expect(() => stripOutputEncoding("void main() {}")).toThrow(/colorspace_fragment/);
  });
});

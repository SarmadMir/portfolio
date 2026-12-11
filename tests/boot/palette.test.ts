import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readPalette } from "@/components/boot/palette";

/** The generated stylesheet's dark values stand in for getComputedStyle. */
const css = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
const style = {
  getPropertyValue: (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1] ?? "",
};

describe("the boot's palette", () => {
  it("is read from the system's variables, not repeated", () => {
    expect(readPalette(style)).toEqual({
      ground: "#141619",
      stone: "#2a2d33",
      seam: "#0b0c0e",
      groove: "#121417",
      hi: "#31353c",
      sh: "#08090b",
    });
  });

  it("fails loudly on a token that is missing or not hex", () => {
    expect(() => readPalette({ getPropertyValue: () => "" })).toThrow(/--ground/);
    expect(() => readPalette({ getPropertyValue: () => "oklch(0.2 0 0)" })).toThrow(/--ground/);
  });
});

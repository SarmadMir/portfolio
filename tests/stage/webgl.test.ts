import { describe, expect, it, vi } from "vitest";
import { canMakeWebGL } from "@/lib/stage/webgl";

/** A surface whose getContext answers as given. */
const surface = (answer: (kind: string) => unknown) => ({ getContext: vi.fn(answer) });

describe("whether WebGL can be had here, asked before three is run", () => {
  it("is false where no WebGL 2 or WebGL context can be made (no GPU and no software fallback)", () => {
    const made = surface(() => null);
    expect(canMakeWebGL(() => made)).toBe(false);
    expect(made.getContext.mock.calls.map(([kind]) => kind)).toEqual(["webgl2", "webgl"]);
  });

  it("is true where one can, and gives the trial context back at once", () => {
    const loseContext = vi.fn();
    const gl = { getExtension: (name: string) => (name === "WEBGL_lose_context" ? { loseContext } : null) };
    expect(canMakeWebGL(() => surface((kind) => (kind === "webgl2" ? gl : null)))).toBe(true);
    expect(loseContext).toHaveBeenCalledTimes(1);
    expect(canMakeWebGL(() => surface((kind) => (kind === "webgl" ? gl : null)))).toBe(true);
  });

  it("is false when asking throws, or there is no surface to ask", () => {
    expect(
      canMakeWebGL(() =>
        surface(() => {
          throw new Error("blocked");
        }),
      ),
    ).toBe(false);
    expect(canMakeWebGL(() => null)).toBe(false);
  });
});

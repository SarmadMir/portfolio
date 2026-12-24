import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The renderer's root is configured twice over its life: when it starts, and
 * on every resize. R3F treats a configuration without a frameloop as "always"
 * and resets its clock when the loop changes, so every call must keep it at
 * "demand" (the frame driver decides when frames are drawn).
 */
const configured: Record<string, unknown>[] = [];

vi.mock("@react-three/fiber", () => ({
  extend: () => {},
  createRoot: () => ({
    configure: (options: Record<string, unknown>) => {
      configured.push(options);
      return Promise.resolve();
    },
    render: () => {},
  }),
}));
vi.mock("@/lib/stage/StageRoot", () => ({ StageRoot: () => null }));
const webgl = { here: true };
vi.mock("@/lib/stage/webgl", () => ({ canMakeWebGL: () => webgl.here }));

describe("the stage's root", () => {
  beforeEach(() => {
    configured.length = 0;
    webgl.here = true;
    vi.resetModules();
  });

  it("stays on demand when the page is resized, so the frame driver keeps deciding when to draw", async () => {
    const { handle } = await import("@/lib/stage/core");
    const reply = () => {};
    handle({ type: "init", canvas: {} as HTMLCanvasElement, width: 1440, height: 900, dpr: 2 }, reply);
    handle({ type: "resize", width: 800, height: 900, dpr: 2 }, reply);
    handle({ type: "resize", width: 375, height: 812, dpr: 3 }, reply);
    expect(configured).toHaveLength(3);
    for (const options of configured) expect(options.frameloop).toBe("demand");
    expect(configured[2]).toMatchObject({ size: { width: 375, height: 812 }, dpr: 3 });
  });

  it("says it failed where no WebGL context can be made, without making a renderer (so three never tries and logs)", async () => {
    webgl.here = false;
    const { handle } = await import("@/lib/stage/core");
    const reply = vi.fn();
    handle({ type: "init", canvas: {} as HTMLCanvasElement, width: 1440, height: 900, dpr: 2 }, reply);
    expect(reply).toHaveBeenCalledWith({ type: "failed" });
    expect(configured).toHaveLength(0);
  });
});

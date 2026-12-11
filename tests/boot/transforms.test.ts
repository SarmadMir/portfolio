import { describe, expect, it } from "vitest";
import { applyMove, createCube, type Move } from "@/components/boot/model";
import { cubieMatrix, transformPoint } from "@/components/boot/transforms";

const near = (actual: readonly number[], expected: readonly number[]) =>
  actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 9));

describe("a cubie's matrix", () => {
  it("places a solved cubie at its cell, at its scale", () => {
    const cubie = createCube().find((c) => c.home.join() === "1,-1,0")!;
    const m = cubieMatrix(cubie, null, 0.5);
    near(transformPoint(m, [0, 0, 0]), [1, -1, 0]);
    near(transformPoint(m, [1, 0, 0]), [1.5, -1, 0]);
  });

  it("follows the model: a landed turn and a finished in-flight turn put the cubie in the same place", () => {
    const move: Move = { axis: 1, layer: 1, turns: -1 };
    const cube = createCube();
    const index = cube.findIndex((c) => c.home.join() === "1,1,1");
    const inFlight = cubieMatrix(cube[index], { move, angle: (move.turns * Math.PI) / 2 }, 1);
    const landed = cubieMatrix(applyMove(cube, move)[index], null, 1);
    near(inFlight, landed);
  });

  it("leaves cubies outside the turning layer alone", () => {
    const move: Move = { axis: 0, layer: -1, turns: 1 };
    const cubie = createCube().find((c) => c.home.join() === "1,0,0")!;
    near(cubieMatrix(cubie, { move, angle: 0.7 }, 1), cubieMatrix(cubie, null, 1));
  });
});

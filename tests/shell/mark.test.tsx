// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Mark } from "@/components/Mark";
import { MARK_APEX_M, MARK_APEX_S, MARK_STROKE, markPath } from "@/lib/mark";
import { readTokens } from "@/lib/tokens/model";

afterEach(cleanup);

const tokens = Object.fromEntries(
  readTokens()
    .sections.find((section) => section.id === "mark")!
    .tokens.map((token) => [token.name, token.value.dark]),
);

describe("the seam mark's geometry", () => {
  it("is the design system's path, stroke and apexes", () => {
    expect(markPath(MARK_APEX_M)).toBe(tokens["mark-path"]);
    expect(MARK_STROKE).toBe(Number(tokens["mark-stroke"]));
    expect(MARK_APEX_S).toBe(Number(tokens["mark-apex-s"]));
    expect(MARK_APEX_M).toBe(Number(tokens["mark-apex-m"]));
  });

  it("bends by moving one node: the apex", () => {
    expect(markPath(MARK_APEX_S)).toBe("M83 17 H17 V50 L50 50 L83 50 V83 H17");
    expect(markPath(61.237)).toBe("M83 17 H17 V50 L50 61.24 L83 50 V83 H17");
    expect(markPath()).toBe(markPath(MARK_APEX_M));
  });
});

describe("<Mark>", () => {
  it("is one stroked path in a 0 0 100 100 box: no fill, mitred joins, butt caps, the ink of its context", () => {
    const { container } = render(<Mark />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 100 100");
    const paths = svg.querySelectorAll("path");
    expect(paths).toHaveLength(1);
    const path = paths[0];
    expect(path.getAttribute("d")).toBe(markPath(MARK_APEX_M));
    expect(path.getAttribute("fill")).toBe("none");
    expect(path.getAttribute("stroke")).toBe("currentColor");
    expect(path.getAttribute("stroke-width")).toBe("11");
    expect(path.getAttribute("stroke-linejoin")).toBe("miter");
    expect(path.getAttribute("stroke-linecap")).toBe("butt");
  });

  it("is decoration unless it is given a name", () => {
    const plain = render(<Mark />).container.querySelector("svg")!;
    expect(plain.getAttribute("aria-hidden")).toBe("true");
    expect(plain.getAttribute("role")).toBeNull();

    const named = render(<Mark title="Sarmad Mir" />).container.querySelector("svg")!;
    expect(named.getAttribute("role")).toBe("img");
    expect(named.getAttribute("aria-label")).toBe("Sarmad Mir");
    expect(named.getAttribute("aria-hidden")).toBeNull();
  });

  it("draws the flat S when asked", () => {
    const { container } = render(<Mark apex={MARK_APEX_S} />);
    expect(container.querySelector("path")!.getAttribute("d")).toBe(markPath(50));
  });
});

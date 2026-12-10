/**
 * The Work windows, in order. Copy is the mockups' own; anything not yet
 * supplied is written [placeholder] and stays that way until it is.
 */
export interface WorkWindow {
  id: string;
  title: string;
  problem: string;
  built: string;
  stack: string;
  href: string;
  capture: string;
  detail: { title: string; note: string };
}

export const WORK: readonly WorkWindow[] = [
  {
    id: "input2pdf",
    title: "Input2PDF",
    problem: "[placeholder: the problem, one sentence]",
    built:
      "A Next.js site whose landing is a pinned parallax stage: one GSAP ScrollTrigger timeline per fold. [placeholder: the product in one line]",
    stack: "Next.js · TypeScript · Tailwind v4 · GSAP",
    href: "https://input2pdfsolution.com",
    capture: "[placeholder: screen capture of the parallax stage]",
    detail: { title: "Signature detail · one timeline per fold", note: "[placeholder: why it holds 60fps, one line]" },
  },
  {
    id: "tabdeep",
    title: "TabDeep",
    problem: "[placeholder: the problem, one sentence]",
    built: "[placeholder: what was built]",
    stack: "[placeholder: stack]",
    href: "https://github.com/SarmadMir/tabdeep",
    capture: "[placeholder: screen capture]",
    detail: { title: "[placeholder: signature detail]", note: "[placeholder: one line]" },
  },
];

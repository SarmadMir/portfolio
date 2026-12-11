/** About: the facts paragraph and the Now rows, as the mockups write them. Pending content stays [placeholder]. */
export const ABOUT = {
  facts:
    "Full-stack engineer at Insight Corp, building Confidant Health, a mental wellbeing platform. 5+ years in TypeScript, React and Node. [placeholder: one more fact]",
  /** Newest first, dated in ISO months, three to five rows. */
  now: [
    { date: "2026-11", title: "Healthcare systems at Insight Corp", body: "Confidant Health. [placeholder: what shipped this month]" },
    { date: "2026-11", title: "Agentic learning", body: "[placeholder: what is being built or studied]" },
    { date: "2026-11", title: "This site, in public", body: "Movement M0: design system, mark, boot prototype, these screens." },
    { date: "[date]", title: "[placeholder]", body: "[placeholder]" },
  ],
  clip: { title: "AI doesn't replace the driver", note: "[placeholder: race, drivers, the split second]", media: "[placeholder: F1 clip, embedded from an official source]" },
  render: "[placeholder: moshed 3D self-render · GLB]",
  signature: "[placeholder: signature vector]",
  listening: { track: "[placeholder: track]", artist: "[placeholder: artist]" },
} as const;

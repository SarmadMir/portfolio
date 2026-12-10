export const site = {
  name: "Sarmad Mir",
  role: "Software engineer",
  url: "https://sarmadmir.dev",
  domain: "sarmadmir.dev",
  description:
    "Sarmad Mir, software engineer. Projects: Input2PDF, a custom PDF generation service, and TabDeep, a Chrome extension for tab-level browser history analysis.",
} as const;

/** The taskbar's five items, in order. Home is the mark, not a label. Each is a section of the home page. */
export const NAV = [
  { id: "home", label: "Home", anchor: "top" },
  { id: "about", label: "About", anchor: "about" },
  { id: "work", label: "Work", anchor: "work" },
  { id: "play", label: "Play", anchor: "play" },
  { id: "contact", label: "Contact", anchor: "contact" },
] as const;

export type NavId = (typeof NAV)[number]["id"];

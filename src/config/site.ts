export const site = {
  name: "Sarmad Mir",
  role: "Software engineer",
  url: "https://sarmadmir.dev",
  domain: "sarmadmir.dev",
  /** The hero's one line of fact. */
  fact: "Software engineer. 5+ years in TypeScript, React and Node, mostly on healthcare systems.",
  description:
    "Sarmad Mir, software engineer. Projects: Input2PDF, a custom PDF generation service, and TabDeep, a Chrome extension for tab-level browser history analysis.",
  links: {
    github: "https://github.com/SarmadMir",
    linkedin: "https://www.linkedin.com/in/sarmadmir",
    /** A prefilled ChatGPT question with web search asked for. */
    chatgpt: "https://chatgpt.com/?hints=search&q=Who+is+Sarmad+Mir%2C+the+software+engineer+behind+sarmadmir.dev%3F",
  },
  /** The contact card as a file. */
  vcard: "/sarmad-mir.vcf",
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

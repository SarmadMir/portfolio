import { Geist_Mono, Instrument_Sans, Marcellus } from "next/font/google";

/**
 * The three faces of the design system, self-hosted by next/font.
 * Each sets its CSS variable on <html>; tokens.css turns the variables into
 * the font-* and type-* utilities.
 */

/** Display: the hero name and titles. One weight, no italic; never synthesized. */
const display = Marcellus({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});

/** Text: everything that is read. Width stays variable. */
const text = Instrument_Sans({
  subsets: ["latin"],
  display: "swap",
  axes: ["wdth"],
  variable: "--font-text",
});

/** Mono: labels, dates, code, the loader readout, the player time. */
const mono = Geist_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-mono",
});

/** Class names for <html> that define --font-display, --font-text and --font-mono. */
export const fontVariables = `${display.variable} ${text.variable} ${mono.variable}`;

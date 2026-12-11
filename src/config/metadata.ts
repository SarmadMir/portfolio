import type { Metadata } from "next";
import { site } from "./site";

/** The home's title: the name and the role, as the site states them. */
const homeTitle = `${site.name} · ${site.role}`;

/** The root metadata. Kept out of the layout so it can be read without loading fonts. */
export const siteMetadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: homeTitle,
    template: `%s · ${site.name}`,
  },
  description: site.description,
  // The seam mark as files (npm run brand). In the interface it is always inline SVG.
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-32-on-dark.png", type: "image/png", sizes: "32x32", media: "(prefers-color-scheme: dark)" },
      { url: "/icon-32-on-light.png", type: "image/png", sizes: "32x32", media: "(prefers-color-scheme: light)" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    url: site.url,
    siteName: site.name,
    title: homeTitle,
    description: site.description,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: `The seam mark beside the name ${site.name} and ${site.domain}` }],
  },
  twitter: { card: "summary_large_image", title: homeTitle, description: site.description },
};

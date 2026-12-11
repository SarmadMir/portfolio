import { Boot } from "@/components/boot/Boot";
import { Cursor } from "@/components/shell/Cursor";
import { Field } from "@/components/field/Field";
import { Taskbar } from "@/components/shell/Taskbar";
import { ThemeControl } from "@/components/shell/ThemeControl";

/**
 * The site's shell: the skip link, the boot (a veil over the page on a first visit), the field behind everything, the taskbar,
 * the theme control at the top right of the screen, then the page, and the cursor's dot over all of it. The lab sits outside this group and has none of it.
 */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="type-taskbar sr-only rounded-md bg-surface text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-(--z-scrim) focus:px-4 focus:py-3"
      >
        Skip to content
      </a>
      <Boot />
      <Field />
      <Taskbar />
      <header className="pointer-events-none absolute inset-x-0 top-0 z-(--z-taskbar)">
        <ThemeControl />
      </header>
      {children}
      <Cursor />
    </>
  );
}

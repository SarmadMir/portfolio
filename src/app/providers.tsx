import type { ReactNode } from "react";
import { SmoothScroll } from "@/lib/motion/SmoothScroll";
import { ThemeProvider } from "@/lib/theme/ThemeProvider";
import { Stage } from "@/lib/stage/Stage";

/**
 * The app-wide runtime: theme, the one scroll runtime, and the stage (the one
 * canvas and the one WebGL context, drawn by a worker).
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <SmoothScroll>
        <Stage />
        {children}
      </SmoothScroll>
    </ThemeProvider>
  );
}

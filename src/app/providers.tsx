import type { ReactNode } from "react";
import { SmoothScroll } from "@/lib/motion/SmoothScroll";
import { ThemeProvider } from "@/lib/theme/ThemeProvider";
import { Stage } from "@/lib/stage/Stage";
import { CanvasHost } from "@/lib/three/CanvasHost";

/**
 * The app-wide runtime: theme, the one scroll runtime, and the stage (the one
 * canvas, drawn by a worker). CanvasHost is the lab's older main-thread canvas;
 * it loads nothing unless a lab scene registers with it.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <SmoothScroll>
        <Stage />
        <CanvasHost>{children}</CanvasHost>
      </SmoothScroll>
    </ThemeProvider>
  );
}

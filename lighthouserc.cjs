/**
 * Lighthouse CI: the brief's §9 budgets as fail thresholds, on / only.
 *
 *   npm run build && npm run qa:lighthouse     (needs Node 22.19 or newer)
 *
 * Lighthouse's default run is the mobile one (Moto G class device, slow 4G,
 * 4x CPU), which is what the "mobile release gate" means. Each assertion uses
 * the median of five runs. Five, because on GitHub's runner the first run is
 * regularly the slow one (TBT 286 ms against 114 ms for the next two), and a
 * median of three fails as soon as a second run is noisy.
 *
 * Throttling is applied ("devtools"), not simulated. On this page the
 * simulation put LCP anywhere from 0.76 s to 3.5 s for the same build, while
 * the LCP it observed always equalled first paint; with the throttle really
 * applied LCP is measured and stays within about 50 ms run to run.
 *
 * WebGL. A runner's Chrome may have no GPU and, since Chrome 159 here, no
 * software fallback unless asked: the stage then fails, three is loaded for
 * nothing and the boot waits for it, and the run measures that path instead of
 * the page (TBT 307 ms on 2026-12-24). --enable-unsafe-swiftshader gives it
 * WebGL in software again, and a console error fails the run, so a run that
 * lost WebGL says so instead of passing or failing on the wrong path.
 *
 * §9 budget                     asserted as
 * LCP < 2.5 s                   largest-contentful-paint ≤ 2500 ms
 * CLS < 0.1                     cumulative-layout-shift ≤ 0.1
 * INP < 200 ms                  total-blocking-time ≤ 200 ms. INP needs a real
 *                               interaction and cannot be measured on a page
 *                               load; TBT is its lab proxy.
 * Route JS < 250 KB gz          not here: tests/e2e/budget.spec.ts. §9 excludes
 *                               lazy 3D and game chunks, and Lighthouse's script
 *                               total cannot leave out the stage's worker
 *                               (three.js), which the page's thread never loads.
 */
const PORT = 3100;
const median = { aggregationMethod: "median" };

module.exports = {
  ci: {
    collect: {
      startServerCommand: `npx next start -p ${PORT}`,
      startServerReadyPattern: "Ready in",
      startServerReadyTimeout: 60_000,
      url: [`http://localhost:${PORT}/`],
      numberOfRuns: 5,
      // Throttling: see the note above. WebGL: see the note on SwiftShader above.
      settings: { throttlingMethod: "devtools", chromeFlags: "--enable-unsafe-swiftshader" },
    },
    assert: {
      assertions: {
        "largest-contentful-paint": ["error", { maxNumericValue: 2500, ...median }],
        "cumulative-layout-shift": ["error", { maxNumericValue: 0.1, ...median }],
        "total-blocking-time": ["error", { maxNumericValue: 200, ...median }],
        // A run without WebGL logs three's errors: it would be measuring the fallback, not the page.
        "errors-in-console": ["error", { maxLength: 0 }],
      },
    },
    upload: {
      // Reports stay in the workspace (CI uploads qa-report as an artifact); nothing is sent to a public store.
      target: "filesystem",
      outputDir: "qa-report/lighthouse",
    },
  },
};

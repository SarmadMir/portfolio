import qrcode from "qrcode-generator";

/**
 * The QR code for a short text as rows of modules (true is dark). Built on
 * the server at render; nothing of the generator reaches the browser.
 * Error level M, the smallest version that fits.
 */
export function qrModules(text: string): boolean[][] {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => code.isDark(row, column)));
}

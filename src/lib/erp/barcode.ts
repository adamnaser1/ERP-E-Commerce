/**
 * High-precision, dependency-free Code 128B SVG barcode generator.
 * Generates vector SVG barcodes suitable for crisp 300+ DPI thermal and laser printing.
 */

// Code 128 pattern widths: 107 patterns (each 6 alternating bar/space widths)
const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", // 0-9
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", // 10-19
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", // 20-29
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", // 30-39
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", // 40-49
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", // 50-59
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", // 60-69
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", // 70-79
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", // 80-89
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", // 90-99
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112" // 100-106 (106 is STOP)
];

const START_B = 104;
const STOP = 106;

/**
 * Generate a Code 128B barcode pattern as an array of alternating bar/space modules.
 */
export function encodeCode128B(text: string): { modules: boolean[]; checksum: number } | null {
  if (!text) return null;

  const codes: number[] = [START_B];
  let checksum = START_B;

  for (let i = 0; i < text.length; i++) {
    const charCode = text.charCodeAt(i);
    // Code 128B supports ASCII 32 to 126
    if (charCode < 32 || charCode > 126) continue;
    const value = charCode - 32;
    codes.push(value);
    checksum += value * (i + 1);
  }

  checksum = checksum % 103;
  codes.push(checksum);
  codes.push(STOP);

  const modules: boolean[] = [];

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) continue;

    let isBar = true;
    for (let j = 0; j < pattern.length; j++) {
      const width = parseInt(pattern[j], 10);
      for (let k = 0; k < width; k++) {
        modules.push(isBar);
      }
      isBar = !isBar;
    }
  }

  return { modules, checksum };
}

/**
 * Render a Code 128 barcode as a standalone SVG string or path data.
 */
export function generateBarcodeSvg(text: string, options: { height?: number; moduleWidth?: number } = {}) {
  const enc = encodeCode128B(text);
  if (!enc) return null;

  const height = options.height ?? 40;
  const moduleWidth = options.moduleWidth ?? 1.5;
  const totalWidth = enc.modules.length * moduleWidth;

  let x = 0;
  const rects: string[] = [];

  for (let i = 0; i < enc.modules.length; i++) {
    if (enc.modules[i]) {
      // Find contiguous bar length
      let barLength = 1;
      while (i + 1 < enc.modules.length && enc.modules[i + 1]) {
        barLength++;
        i++;
      }
      rects.push(`<rect x="${x * moduleWidth}" y="0" width="${barLength * moduleWidth}" height="${height}" fill="black" />`);
      x += barLength;
    } else {
      x++;
    }
  }

  return {
    svg: `<svg viewBox="0 0 ${totalWidth} ${height}" width="${totalWidth}" height="${height}" xmlns="http://www.w3.org/2000/svg">${rects.join("")}</svg>`,
    width: totalWidth,
    height,
    encodedText: text,
  };
}


/**
 * Client-side color detection and classification for fashion apparel images.
 * Uses HTML5 Canvas sampling and nearest-color perceptual distance.
 */

export interface DetectedColor {
  hex: string;
  name: string;
  nameAr: string;
  nameEn: string;
  isLight: boolean;
}

const COLOR_PALETTE: Array<{ hex: string; name: string; nameAr: string; nameEn: string; rgb: [number, number, number] }> = [
  { hex: "#18181b", name: "Noir", nameAr: "أسود", nameEn: "Black", rgb: [24, 24, 27] },
  { hex: "#f8fafc", name: "Blanc", nameAr: "أبيض", nameEn: "White", rgb: [248, 250, 252] },
  { hex: "#64748b", name: "Gris", nameAr: "رمادي", nameEn: "Gray", rgb: [100, 116, 139] },
  { hex: "#607181", name: "Jean / Gris délavé", nameAr: "جينز باهت", nameEn: "Faded Denim", rgb: [96, 113, 129] },
  { hex: "#1e3a8a", name: "Bleu Marine", nameAr: "أزرق داكن", nameEn: "Navy Blue", rgb: [30, 58, 138] },
  { hex: "#0284c7", name: "Bleu Ciel", nameAr: "أزرق فاتح", nameEn: "Sky Blue", rgb: [2, 132, 199] },
  { hex: "#2563eb", name: "Bleu Roy", nameAr: "أزرق ملكي", nameEn: "Royal Blue", rgb: [37, 99, 235] },
  { hex: "#d6c7b2", name: "Beige / Camel", nameAr: "بيج / جملي", nameEn: "Beige / Camel", rgb: [214, 199, 178] },
  { hex: "#78350f", name: "Marron", nameAr: "بني", nameEn: "Brown", rgb: [120, 53, 15] },
  { hex: "#3f6212", name: "Vert Olive / Kaki", nameAr: "زيتي / كاكي", nameEn: "Olive / Khaki", rgb: [63, 98, 18] },
  { hex: "#15803d", name: "Vert Émeraude", nameAr: "أخضر", nameEn: "Green", rgb: [21, 128, 61] },
  { hex: "#991b1b", name: "Bordeaux", nameAr: "عنابي", nameEn: "Burgundy", rgb: [153, 27, 27] },
  { hex: "#dc2626", name: "Rouge", nameAr: "أحمر", nameEn: "Red", rgb: [220, 38, 38] },
  { hex: "#f472b6", name: "Rose Poudré", nameAr: "وردي فاتح", nameEn: "Powder Pink", rgb: [244, 114, 182] },
  { hex: "#e11d48", name: "Fuchsia", nameAr: "فوشيا", nameEn: "Fuchsia", rgb: [225, 29, 72] },
  { hex: "#7c3aed", name: "Violet / Pourpre", nameAr: "بنفسجي", nameEn: "Purple", rgb: [124, 58, 237] },
  { hex: "#d97706", name: "Moutarde / Ocre", nameAr: "خردلي", nameEn: "Mustard", rgb: [217, 119, 6] },
  { hex: "#eab308", name: "Jaune", nameAr: "أصفر", nameEn: "Yellow", rgb: [234, 179, 8] },
  { hex: "#ea580c", name: "Orange", nameAr: "برتقالي", nameEn: "Orange", rgb: [234, 88, 12] },
];

function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  // Weighted Euclidean distance for human perception
  const rmean = (r1 + r2) / 2;
  const r = r1 - r2;
  const g = g1 - g2;
  const b = b1 - b2;
  return Math.sqrt((((512 + rmean) * r * r) >> 8) + 4 * g * g + (((767 - rmean) * b * b) >> 8));
}

export function matchNamedColor(hex: string): DetectedColor {
  const cleanHex = hex.replace("#", "");
  const num = parseInt(cleanHex, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  let best = COLOR_PALETTE[0];
  let minD = Infinity;

  for (const item of COLOR_PALETTE) {
    const d = colorDistance(r, g, b, item.rgb[0], item.rgb[1], item.rgb[2]);
    if (d < minD) {
      minD = d;
      best = item;
    }
  }

  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  return {
    hex: hex.startsWith("#") ? hex : `#${hex}`,
    name: best.name,
    nameAr: best.nameAr,
    nameEn: best.nameEn,
    isLight: brightness > 160,
  };
}

/**
 * Extracts dominant non-background color from an image URL.
 */
export async function extractDominantColor(imageUrl: string): Promise<DetectedColor | null> {
  if (typeof window === "undefined") return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);

        const sampleSize = 64;
        canvas.width = sampleSize;
        canvas.height = sampleSize;
        ctx.drawImage(img, 0, 0, sampleSize, sampleSize);

        const imgData = ctx.getImageData(0, 0, sampleSize, sampleSize);
        const data = imgData.data;

        // Sample center area where the garment is typically positioned (skip 15% outer frame)
        const minX = Math.floor(sampleSize * 0.15);
        const maxX = Math.floor(sampleSize * 0.85);
        const minY = Math.floor(sampleSize * 0.15);
        const maxY = Math.floor(sampleSize * 0.85);

        const colorBuckets: Record<string, { r: number; g: number; b: number; count: number }> = {};

        for (let y = minY; y < maxY; y++) {
          for (let x = minX; x < maxX; x++) {
            const idx = (y * sampleSize + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];

            if (a < 128) continue; // transparent

            // Skip plain white / studio background (> 245 in all channels)
            if (r > 245 && g > 245 && b > 245) continue;

            // Quantize to 16 levels to group similar tones
            const qr = Math.round(r / 16) * 16;
            const qg = Math.round(g / 16) * 16;
            const qb = Math.round(b / 16) * 16;
            const key = `${qr},${qg},${qb}`;

            if (!colorBuckets[key]) {
              colorBuckets[key] = { r, g, b, count: 0 };
            }
            colorBuckets[key].count++;
          }
        }

        const sorted = Object.values(colorBuckets).sort((a, b) => b.count - a.count);
        if (sorted.length === 0) {
          // If all pixels were pure white/background, fallback to Blanc
          return resolve(matchNamedColor(COLOR_PALETTE[1].hex));
        }

        const top = sorted[0];
        const hex = `#${((1 << 24) + (top.r << 16) + (top.g << 8) + top.b).toString(16).slice(1)}`;
        resolve(matchNamedColor(hex));
      } catch (err) {
        console.warn("Could not extract dominant color:", err);
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}

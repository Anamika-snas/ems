/**
 * Colour palette from a poster, used to tint the event page backdrop.
 *
 * Pure maths lives in `buildPalette` (testable, no DOM). `loadPalette` is the
 * browser-only part that decodes an image and feeds it pixels.
 */

export type Palette = string[]; // 5 CSS colours, strongest first

const BINS = 12; // hue buckets (30° each)
const WANT = 5;

export type Hsl = { h: number; s: number; l: number };

export function rgbToHsl(r: number, g: number, b: number): Hsl {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s, l };
}

/** `hsl(h s% l%)`: the notation the sky's colour reader (`hslToRgb`) parses. */
export const hsl = ({ h, s, l }: Hsl) =>
  `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;

const hueDist = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/**
 * Pull the poster's main colours out of RGBA pixel data.
 * Colourful pixels outweigh dull ones; near-white / near-black are ignored so
 * a white-bordered poster still yields its real palette. The result is
 * tuned for a gradient behind white text: vivid, but never too light.
 */
export function buildPalette(data: ArrayLike<number>): Palette {
  type Bin = {
    n: number;
    w: number;
    s: number;
    l: number;
    x: number;
    y: number;
  };
  const bins: Bin[] = Array.from({ length: BINS }, () => ({
    n: 0,
    w: 0,
    s: 0,
    l: 0,
    x: 0,
    y: 0,
  }));
  let grayN = 0;
  let grayL = 0;
  let total = 0;

  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const c = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    total++;
    if (c.l > 0.94 || c.l < 0.06) continue; // paper white / pure black
    if (c.s < 0.18) {
      grayN++;
      grayL += c.l;
      continue;
    }
    const b = bins[Math.floor(c.h / (360 / BINS)) % BINS];
    // Vivid, mid-lightness pixels are the poster's "brand" colours.
    const weight = 0.25 + c.s * (1 - Math.abs(c.l - 0.5));
    b.n++;
    b.w += weight;
    b.s += c.s;
    b.l += c.l;
    // Circular mean of hue via unit vector so 350° and 10° average to 0°.
    const rad = (c.h * Math.PI) / 180;
    b.x += Math.cos(rad) * weight;
    b.y += Math.sin(rad) * weight;
  }

  const ranked = bins
    .filter((b) => b.n > 0)
    .sort((a, b) => b.w - a.w)
    .map((b) => ({
      h: ((Math.atan2(b.y, b.x) * 180) / Math.PI + 360) % 360,
      s: b.s / b.n,
      l: b.l / b.n,
      w: b.w,
    }));

  // Keep colours that are visibly different from ones already chosen.
  const picked: Hsl[] = [];
  const minW = ranked.length ? ranked[0].w * 0.04 : 0;
  for (const c of ranked) {
    if (c.w < minW) break;
    if (picked.every((p) => hueDist(p.h, c.h) >= 28)) picked.push(c);
    if (picked.length === WANT) break;
  }

  // Greyscale or near-empty poster: build from its tone, no invented hues.
  if (picked.length === 0) {
    const base = grayN && total ? grayL / grayN : 0.5;
    return Array.from({ length: WANT }, (_, i) =>
      hsl({ h: 240, s: 0.06, l: clamp(base * 0.6 + i * 0.05, 0.22, 0.5) })
    );
  }

  // Too few distinct hues (e.g. a two-tone poster): extend with analogous
  // shifts of the strongest colours so the mesh still has five points.
  for (let i = 0; picked.length < WANT; i++) {
    const src = picked[i % picked.length];
    const shift =
      (i < picked.length ? 1 : -1) * (22 + 12 * Math.floor(i / picked.length));
    picked.push({ h: (src.h + shift + 360) % 360, s: src.s, l: src.l });
  }

  return picked.map((c) =>
    hsl({
      h: c.h,
      s: clamp(c.s, 0.5, 0.92),
      l: clamp(c.l, 0.36, 0.6),
    })
  );
}

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

/** Stable colours for events with no usable poster: seeded from the id. */
export function fallbackPalette(seed: string): Palette {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const a = Math.abs(h) % 360;
  return [0, 38, 150, 215, 290].map((d, i) =>
    hsl({ h: (a + d) % 360, s: 0.7, l: i % 2 ? 0.46 : 0.52 })
  );
}

/** Browser only. Rejects when the image can't be read (CORS, 404, decode). */
export function loadPalette(url: string): Promise<Palette> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        const size = 64; // plenty for colour; keeps this under a millisecond
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("no 2d context");
        ctx.drawImage(img, 0, 0, size, size);
        resolve(buildPalette(ctx.getImageData(0, 0, size, size).data));
      } catch (e) {
        reject(e); // tainted canvas etc.
      }
    };
    img.onerror = () => reject(new Error("poster failed to load"));
    img.src = url;
  });
}

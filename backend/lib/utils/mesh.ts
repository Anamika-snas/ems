/**
 * 5-point mesh gradient in OKLab, for the event page backdrop.
 *
 * Five colour points drift slowly; every pixel is an inverse-distance blend
 * of them in OKLab (perceptually even, so no grey/olive mud between
 * complementary colours), with a chroma-protect step that keeps the blend as
 * vivid as its sources. Pure functions, no DOM: the component only uploads
 * the result to a canvas.
 */

export type Lab = [number, number, number]; // OKLab L, a, b
export type Mode = "dark" | "light";

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

// ── colour maths ──────────────────────────────────────────────────────────

const toLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

export function srgbToOklab(r: number, g: number, b: number): Lab {
  const lr = toLinear(r / 255);
  const lg = toLinear(g / 255);
  const lb = toLinear(b / 255);
  const l = Math.cbrt(
    0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb
  );
  const m = Math.cbrt(
    0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb
  );
  const s = Math.cbrt(
    0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb
  );
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Linear-light RGB (unclamped) for an OKLab colour. */
function oklabToLinear(L: number, a: number, b: number): Lab {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

// 12-bit gamma-encode table: linear 0..1 → 0..255.
const GAMMA = new Uint8ClampedArray(4096);
for (let i = 0; i < 4096; i++) {
  const c = i / 4095;
  GAMMA[i] = Math.round(
    255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
  );
}
const enc = (c: number) => GAMMA[(clamp(c, 0, 1) * 4095 + 0.5) | 0];

export function oklabToSrgb(
  L: number,
  a: number,
  b: number
): [number, number, number] {
  const [r, g, bl] = oklabToLinear(L, a, b);
  return [enc(r), enc(g), enc(bl)];
}

/**
 * Write an OKLab colour as sRGB bytes at `out[o..o+2]`. Same maths as
 * `oklabToSrgb` without the arrays, for images of hundreds of thousands of
 * pixels. `dither` is added in linear light (pass ±½ LSB to hide banding).
 */
export function writeOklab(
  out: Uint8ClampedArray,
  o: number,
  L: number,
  a: number,
  b: number,
  dither = 0
) {
  const l1 = L + 0.3963377774 * a + 0.2158037573 * b;
  const m1 = L - 0.1055613458 * a - 0.0638541728 * b;
  const s1 = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l1 * l1 * l1;
  const m = m1 * m1 * m1;
  const s = s1 * s1 * s1;
  out[o] = enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s + dither);
  out[o + 1] = enc(
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s + dither
  );
  out[o + 2] = enc(
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s + dither
  );
}

const inGamut = (L: number, a: number, b: number) => {
  const [r, g, bl] = oklabToLinear(L, a, b);
  const e = 0.001;
  return (
    r >= -e && r <= 1 + e && g >= -e && g <= 1 + e && bl >= -e && bl <= 1 + e
  );
};

/** Shrink chroma (keeping hue + lightness) until the colour fits sRGB. */
function fitGamut(L: number, a: number, b: number): Lab {
  if (inGamut(L, a, b)) return [L, a, b];
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(L, a * mid, b * mid)) lo = mid;
    else hi = mid;
  }
  return [L, a * lo, b * lo];
}

/** `hsl(h s% l%)` (as buildPalette emits) → sRGB 0..255. */
export function hslToRgb(css: string): [number, number, number] {
  const m = /hsl\(\s*([\d.]+)[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i.exec(css);
  if (!m) return [128, 128, 128];
  const h = Number(m[1]);
  const s = Number(m[2]) / 100;
  const l = Number(m[3]) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** OKLab → `#rrggbb`. */
export function labToHex([L, a, b]: Lab): string {
  return (
    "#" +
    oklabToSrgb(L, a, b)
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

// ── theme tuning ──────────────────────────────────────────────────────────

/**
 * Poster palette → mesh colours for a theme.
 *  dark:  rich, saturated jewel tones behind white text.
 *  light: bright, clearly coloured tones behind dark text.
 * Near-neutral posters stay neutral instead of being forced colourful.
 */
export function toneColors(palette: string[], mode: Mode): Lab[] {
  return palette.map((css) => {
    const [L, a, b] = srgbToOklab(...hslToRgb(css));
    const C = Math.hypot(a, b);
    const hue = Math.atan2(b, a);
    const neutral = C < 0.03;
    let L2: number;
    let C2: number;
    if (mode === "dark") {
      L2 = clamp(L, 0.44, 0.62);
      C2 = neutral ? C : clamp(C * 1.2, 0.13, 0.22);
    } else {
      // Bright but clearly coloured: dark text still has plenty of contrast.
      L2 = clamp(0.74 + (L - 0.45) * 0.5, 0.74, 0.86);
      C2 = neutral ? C * 0.6 : clamp(C * 0.95, 0.1, 0.17);
    }
    return fitGamut(L2, Math.cos(hue) * C2, Math.sin(hue) * C2);
  });
}

// ── mesh ──────────────────────────────────────────────────────────────────

// Home positions (0..1) and drift settings for the five points. The first
// two sit where the title and the poster are, so the strongest colours frame
// the header.
const HOME: [number, number][] = [
  [0.14, 0.2],
  [0.86, 0.14],
  [0.5, 0.52],
  [0.1, 0.82],
  [0.9, 0.74],
];
const DRIFT = [
  { f: 0.17, g: 0.13, p: 0.0, q: 1.3 },
  { f: 0.12, g: 0.19, p: 2.1, q: 0.4 },
  { f: 0.15, g: 0.11, p: 4.0, q: 2.6 },
  { f: 0.1, g: 0.16, p: 1.1, q: 3.4 },
  { f: 0.14, g: 0.12, p: 5.2, q: 0.9 },
];
const AMP = 0.11;
const SHARP = 1.15; // higher = tighter blobs
const SOFT = 0.1; // keeps the peak at each point from going singular

/**
 * Fill `out` (RGBA, w*h) with the mesh at time `t` seconds.
 * `dither` adds ±½ LSB noise so wide soft gradients don't band.
 */
export function renderMesh(
  out: Uint8ClampedArray,
  w: number,
  h: number,
  colors: Lab[],
  t: number,
  dither = false
) {
  const n = colors.length;
  const aspect = w / h;
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  const chroma = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const d = DRIFT[i % DRIFT.length];
    const home = HOME[i % HOME.length];
    px[i] = (home[0] + AMP * Math.sin(t * d.f * 2 + d.p)) * aspect;
    py[i] = home[1] + AMP * Math.cos(t * d.g * 2 + d.q);
    chroma[i] = Math.hypot(colors[i][1], colors[i][2]);
  }

  let o = 0;
  for (let y = 0; y < h; y++) {
    const v0 = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u0 = x / (w - 1);
      // Gentle domain warp so the blobs fold like liquid, not like circles.
      const u = (u0 + 0.045 * Math.sin(3.1 * v0 + t * 0.35)) * aspect;
      const v = v0 + 0.045 * Math.sin(2.7 * u0 + t * 0.3);

      let sw = 0;
      let L = 0;
      let A = 0;
      let B = 0;
      let C = 0;
      for (let i = 0; i < n; i++) {
        const dx = u - px[i];
        const dy = v - py[i];
        const wgt = 1 / (dx * dx + dy * dy + SOFT) ** SHARP;
        sw += wgt;
        L += wgt * colors[i][0];
        A += wgt * colors[i][1];
        B += wgt * colors[i][2];
        C += wgt * chroma[i];
      }
      L /= sw;
      A /= sw;
      B /= sw;
      C /= sw;

      // Chroma protect: blending opposite hues cancels colour; pull the
      // result back toward the sources' average vividness.
      // Capped: where opposite hues cancel exactly, the direction is
      // unstable, and a big boost there would show up as a seam.
      const cm = Math.hypot(A, B);
      if (cm > 1e-4) {
        const k = Math.min(1 + ((C - cm) / cm) * 0.5, 1.3);
        if (k > 1) {
          A *= k;
          B *= k;
        }
      }

      const [r, g, bl] = oklabToLinear(L, A, B);
      if (dither) {
        const d = (Math.random() - 0.5) / 255;
        out[o] = enc(r + d);
        out[o + 1] = enc(g + d);
        out[o + 2] = enc(bl + d);
      } else {
        out[o] = enc(r);
        out[o + 1] = enc(g);
        out[o + 2] = enc(bl);
      }
      out[o + 3] = 255;
      o += 4;
    }
  }
}

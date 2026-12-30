/**
 * lib/events/posters.ts
 *
 * The three posters a club gives an event, what each one is for, and the size
 * rules the upload forms enforce. They are stored in events.banners (jsonb)
 * under "16:9", "21:9" and "1x1"; the student pages pick one by shape (see
 * components/student/Poster.tsx), so an event with fewer posters still works.
 */

/** Key inside events.banners. */
export type PosterShape = "16:9" | "21:9" | "1x1";

export type PosterSlot = {
  shape: PosterShape;
  /** Storage file prefix: <eventId>/banners/<file>-<time>.<ext> */
  file: string;
  title: string;
  /** Width / height. */
  ratio: number;
  ratioLabel: string;
  /** Recommended size in pixels. */
  width: number;
  height: number;
  /** Smallest width accepted, so the artwork stays sharp. */
  minWidth: number;
  /** Where students see it. */
  usedOn: string;
};

export const POSTER_SLOTS: readonly PosterSlot[] = [
  {
    shape: "16:9",
    file: "banner_16x9",
    title: "Card poster",
    ratio: 16 / 9,
    ratioLabel: "16:9 wide",
    width: 1280,
    height: 720,
    minWidth: 960,
    usedOn:
      "Event cards on the Events page, your club page, the calendar and search.",
  },
  {
    shape: "21:9",
    file: "banner_21x9",
    title: "Registration banner",
    ratio: 21 / 9,
    ratioLabel: "21:9 cinema",
    width: 2100,
    height: 900,
    minWidth: 1260,
    usedOn:
      "The big banner on the home and Events pages, the top of the registration panel, and the past-events strip.",
  },
  {
    shape: "1x1",
    file: "banner_1x1",
    title: "Square poster",
    ratio: 1,
    ratioLabel: "1:1 square",
    width: 1080,
    height: 1080,
    minWidth: 600,
    usedOn:
      "The home page tiles, the big banner on phones, the dashboard, and the event's About section.",
  },
];

export const MAX_POSTER_MB = 5;
export const MAX_POSTER_BYTES = MAX_POSTER_MB * 1024 * 1024;
/** Raster formats only: no SVG (it can carry scripts) and no animated GIF. */
export const POSTER_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];
/** How far from the exact shape an image may be (3%: 1280 × 740 still passes). */
export const RATIO_TOLERANCE = 0.03;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** File extension for an accepted image type. */
export function posterExt(type: string): string {
  return EXT[type] ?? "png";
}

/** "1280 × 720 px" */
export function sizeText(slot: PosterSlot): string {
  return `${slot.width} × ${slot.height} px`;
}

export type ImageSize = { width: number; height: number };

/**
 * Why this file cannot be this poster, in words for the club admin, or null
 * when it is fine. `dims` is null when the browser could not read the image.
 */
export function posterProblem(
  slot: PosterSlot,
  file: { type: string; size: number },
  dims: ImageSize | null
): string | null {
  if (!POSTER_TYPES.includes(file.type)) {
    return "Use a JPG, PNG or WebP image.";
  }
  if (file.size > MAX_POSTER_BYTES) {
    return `The image is over ${MAX_POSTER_MB} MB. Export it smaller (JPG at about 80% quality is usually enough).`;
  }
  if (!dims || !(dims.width > 0) || !(dims.height > 0)) {
    return "Couldn't read this image. Save it again as a JPG or PNG and retry.";
  }
  const off = Math.abs(dims.width / dims.height / slot.ratio - 1);
  if (off > RATIO_TOLERANCE) {
    return `This image is ${dims.width} × ${dims.height} px, which is the wrong shape. The ${slot.title.toLowerCase()} must be ${slot.ratioLabel}, for example ${sizeText(slot)}.`;
  }
  if (dims.width < slot.minWidth) {
    return `This image is only ${dims.width} px wide and would look blurry. Use at least ${slot.minWidth} px wide (${sizeText(slot)} is ideal).`;
  }
  return null;
}

/** Browser only: the pixel size of an image file, or null if it won't decode. */
export function readImageSize(file: Blob): Promise<ImageSize | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/** The image the forms use for previews and "From poster" colours. */
export function cardBanner(
  banners: Record<string, string> | null | undefined
): string | null {
  const b = banners ?? {};
  return b["16:9"] || b["21:9"] || b["1x1"] || null;
}

/**
 * A square poster that is its own artwork, or null. Older events saved one
 * upload under both "16:9" and "1x1"; showing that wide image as a square
 * would crop it, so it only counts when it differs from the card poster.
 */
export function distinctSquare(
  banners: Record<string, string> | null | undefined
): string | null {
  const b = banners ?? {};
  const sq = b["1x1"];
  return sq && sq !== b["16:9"] && sq !== b["21:9"] ? sq : null;
}

// Backfill script - run once with: node scripts/backfill-theme-colors.js
// Extracts a 3-color theme from each event's existing 1x1 banner image for
// rows that predate the theme_colors column (e.g. seeded Unsplash banners).
async function extractTheme(imageUrl) {
  const { Vibrant } = await import("node-vibrant/node");
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error(`Failed to fetch ${imageUrl}: ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const palette = await Vibrant.from(buffer).getPalette();

  const primary = palette.Vibrant?.hex;
  const dark = palette.DarkVibrant?.hex ?? palette.DarkMuted?.hex;
  const light = palette.LightVibrant?.hex ?? palette.LightMuted?.hex;
  if (!primary || !dark || !light) return null;
  return { primary, dark, light };
}

async function main() {
  const { createClient } = await import("@supabase/supabase-js");
  const { existsSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  for (const file of [".env.local", ".env"]) {
    const path = resolve(__dirname, "..", file);
    if (existsSync(path)) process.loadEnvFile(path);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"
    );
  }
  const supabase = createClient(url, key);
  const { data: events, error } = await supabase
    .from("events")
    .select("id,name,banners,theme_colors");

  if (error) {
    console.error("Failed to fetch events:", error.message);
    process.exit(1);
  }

  const pending = [];
  for (const event of events ?? []) {
    if (event.theme_colors) continue;
    try {
      const banners =
        typeof event.banners === "string"
          ? JSON.parse(event.banners)
          : event.banners;
      if (banners?.["1x1"]) pending.push({ event, url: banners["1x1"] });
    } catch {
      console.warn("Skipping invalid banners for event", event.id);
    }
  }
  console.log("Events needing a theme:", pending.length);

  for (const { event, url } of pending) {
    try {
      const theme = await extractTheme(url);
      if (!theme) {
        console.warn(
          `  skip "${event.name}" (${event.id}) — no usable palette`
        );
        continue;
      }
      const { error: updateError } = await supabase
        .from("events")
        .update({ theme_colors: theme })
        .eq("id", event.id);
      if (updateError) {
        console.error(
          `  failed "${event.name}" (${event.id}):`,
          updateError.message
        );
      } else {
        console.log(`  done "${event.name}" (${event.id}) →`, theme);
      }
    } catch (err) {
      console.error(
        `  error "${event.name}" (${event.id}):`,
        err.message || err
      );
    }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

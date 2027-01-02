# Season paintings, version 2

One lake, four seasons, by day and by night. The website loads only the finished files in `public/season/lake-*`.

1. `lake/lake.py` builds the lake in Blender and renders a layout for each scene (`tools/lay.sh spring-day summer-night-tall`).
   With `LAKE_MASKS=1` it writes the masks that say what may move.
2. `tools/paint.py` paints over each layout with FLUX.2-klein-4B, an open image model (Apache 2.0) that runs on this
   computer. `tools/words*.json` holds the descriptions, `tools/words.py` prepares them, and `tools/q*.json` lists the jobs.
   The wide pictures come from `q7.json`; the upright ones from `q5.json`, with summer and autumn night from `q6.json` (seed 8).
3. `tools/finish.py final masks <out>` grades the paintings and writes the AVIF and WebP files, the movement maps and
   `pictures.css`. Copy `lake-*` to `public/season/` and `pictures.css` to `components/student/season/`.

`final/` (chosen paintings) and `masks/` are needed for step 3. They are large, so they are not in git: keep a copy.

Movement is tuned in `components/student/season/scenes.ts`; the haze behind text at the top of
`components/student/season-sky.css`.

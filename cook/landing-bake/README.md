# Landing hero bake (local tools, not shipped)

Turns the Unicorn Studio export into the three files in `public/landing/`.
Needs Python 3 with numpy, opencv-python, pillow, scipy, and ffmpeg (set `FF` in `vid.py`).

1. In Unicorn Studio (design "iPhone Video Mockup (Remix)"): export video, mp4, 30 fps, 720p, 9 s.
   The free plan caps video at 30 fps / 720p, so 60 fps is made here.
2. `python rmslab.py <export.mp4> clean.mkv`
   Paints the stone pedestal out of every frame (the shader cannot shrink it below a small block).
   Finds the near-black faces, grows the hole over the lit side faces and the top face, then fills it from the wall
   around it (push-pull interpolation plus a seam correction). The phone is protected by a silhouette built from the
   screen track, and so is its lit side strip. Lossless FFV1 intermediate, about 4 min.
3. `python bake.py clean.mkv out.mp4 --w 1440 --h 900 --crf 16`
   30 fps -> DIS optical-flow midpoints (60 fps) -> Lanczos -> deband -> unsharp -> paint display dark
   (same rounded shape and track the page overlay uses) -> grade -> x264. About 6 min.
4. Export a still (image, png, width 2880) at t=8500, then
   `python mkstills.py hero.png 8.5 phone-hero.webp 98 --rm`.
   The poster is frame 0 of the finished video, so there is no jump when playback starts:
   `ffmpeg -i out.mp4 -frames:v 1 -vf "scale=in_range=tv:out_range=pc:in_color_matrix=bt709,format=rgb24" start.png`,
   then save `start.png` as WebP, quality 98.
5. Copy to `public/landing/` as `phone-intro.mp4`, `phone-hero.webp`, `phone-start.webp`.
6. `python vcheck.py out.mp4 phone-hero.webp` prints size, background noise, hero match, and writes a lifted
   (x8) banding strip next to the video.

Without step 2 (skip it and pass the export straight to `bake.py`, and leave `--rm` off) the pedestal stays in.

`grade.py` and `slab.py` read the screen track from `components/landing/phone-track.json`
(path is absolute: edit if the repo moves).

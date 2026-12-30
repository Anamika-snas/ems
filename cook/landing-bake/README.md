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

## 1080p versions (120 fps and 60 fps)

`public/landing/` ships two bakes of the same camera move, both 1728x1080 (1080 lines, same 16:10 shape, so
`phone-track.json` and the overlay line up unchanged): `phone-intro-120.mp4` (120 fps) and `phone-intro.mp4`
(60 fps). `PhoneStage.tsx` reads the display's refresh rate and picks one (>= 100 Hz gets the 120 fps file).
Both are made from the 1440x900 / 60 fps video that steps 1-5 produce, so keep that file (or the old
`phone-intro.mp4` from git history) as the source:

    FFMPEG=<ffmpeg.exe> python up120.py <1440x900-60fps.mp4> phone-intro-120.mp4 --crf 16
    FFMPEG=<ffmpeg.exe> python up120.py <1440x900-60fps.mp4> phone-intro.mp4 --fps 60 --crf 16

`up120.py` puts a DIS-flow midpoint between every pair of frames (120 fps only), scales with Lanczos and
sharpens a little. The ffmpeg bgr24 -> yuv420 round trip loses about one level, so it adds `BIAS = 1.0` back;
measured shift against the source is within 0.1 level on every brightness band. The poster `phone-start.webp`
is frame 0 of the new video, 1728x1080.
Source detail is still the Unicorn export (30 fps / 720p on the free plan); 1080p and 120 fps are
upscaled and interpolated from it, not rendered natively.

## AI upscale (what ships now)

The shipped 1080p files are not plain Lanczos. `sr_bake.py` runs Real-ESRGAN (`realesrgan-x4plus`, ncnn-vulkan,
models from the xinntao/Real-ESRGAN v0.2.5.0 Windows zip) over every frame of the 1440x900 / 60 fps video, area-scales
to 1728x1080 and re-adds the grade dither. This removes the stair-step aliasing on the bezel highlights.
About 7 s/frame on the RTX 5050 (`--gpu 1`), ~1 h for 511 frames, resumable.
120 fps: `rife-ncnn-vulkan -m rife-v4.6 -n 1021 -g 1` over that frame folder (3 min).
Encode either folder with `enc_frames.py <dir> <out.mp4> <fps> 16`.
Detail is AI-restored from the 720p Unicorn export, not rendered. Native Unicorn stills were tried and rejected:
their timeline does not match `phone-track.json`, and batches over 6 frames time out.

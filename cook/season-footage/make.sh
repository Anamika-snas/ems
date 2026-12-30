#!/bin/bash
# make.sh <variant> <source.mp4> <light|dark> [lift-curve] [colorbalance]
# Real footage -> seamless loop -> cinematic bokeh (even soft focus + highlight glow) -> grade.
# Output: ../../public/season/<variant>.mp4 (1920x1080) + .webp poster.
cd "$(dirname "$0")"
FF="${FFMPEG:-C:/Users/faiza/AppData/Local/Temp/claude/s/063442205177/scratchpad/pylib/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe}"
V=$1; SRC=$2; MODE=$3; F=2
L=$("$FF" -hide_banner -i "$SRC" 2>&1 | grep -o 'Duration: [0-9:.]*' | awk -F'[: ]' '{print $3*3600+$4*60+$5}')
LF=$(awk -v l=$L -v f=$F 'BEGIN{print l-f}')
OUT=../../public/season
if [ "$MODE" = light ]; then
  LIFT=${4:-0/0.06 1/1}
  GRADE="curves=all='$LIFT',eq=saturation=1.18:contrast=1.02,vignette=PI/9${5:+,colorbalance=$5}"
else
  GRADE="eq=brightness=-0.25:contrast=1.04:saturation=0.98,colorbalance=bs=0.06:bm=0.05:rs=-0.03,vignette=PI/6"
fi
"$FF" -y -loglevel error -i "$SRC" -filter_complex "
[0]fps=30,scale=960:540:force_original_aspect_ratio=increase,crop=960:540,setsar=1,format=yuv420p,split=3[o][t0][h0];
[t0]trim=start=$LF:end=$L,setpts=PTS-STARTPTS[tail];
[h0]trim=start=0:end=$F,setpts=PTS-STARTPTS[head];
[tail][head]xfade=transition=fade:duration=$F:offset=0[x];
[o]trim=start=$F:end=$LF,setpts=PTS-STARTPTS[body];
[x][body]concat=n=2:v=1[loop];
[loop]gblur=sigma=${BLUR:-11}:steps=3,split[s1][s2];
[s2]gblur=sigma=30:steps=3,format=gbrp[glow];
[s1]format=gbrp[base];
[base][glow]blend=all_mode=screen:all_opacity=0.30,format=yuv420p,scale=1920:1080:flags=bicubic,$GRADE,noise=alls=2:allf=u,format=yuv420p" \
  -an -c:v libx264 -preset slow -crf 27 -x264-params aq-mode=3:aq-strength=1.2:deblock=-1,-1 -pix_fmt yuv420p -movflags +faststart "$OUT/$V.mp4"
"$FF" -y -loglevel error -i "$OUT/$V.mp4" -frames:v 1 -c:v libwebp -quality 82 "$OUT/$V.webp"
echo "$V done $(stat -c%s $OUT/$V.mp4)"

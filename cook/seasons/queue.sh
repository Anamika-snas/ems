#!/bin/bash
# queue.sh : every final render, then its grade; skips what exists. Landscape 2560x1440 first, then portrait 960x1920.
cd "$(dirname "$0")"; mkdir -p f; export BT=13
one(){ out=f/$1_$3$6; [ -f ${out}_fg.npz ] || ./bl.sh $2.py $3 $4 $5 26 $out; [ -f ${out}_c.npz ] || python $2_c.py $3 $4 $5 $out ${out}_c; }
for x in "s spring" "u summer" "a autumn" "w winter"; do for m in day night; do one $x $m 2560 1440 ""; done; done
for x in "s spring" "u summer" "a autumn" "w winter"; do for m in day night; do one $x $m 960 1920 _p; done; done
echo ALL DONE

#!/bin/bash
# lay.sh <scene[-tall]> ... : layouts at full size
cd "$(dirname "$0")/../lake"
for j in "$@"; do b=${j%-tall}; if [ "$b" = "$j" ]; then W="2048 1152"; else W="1024 2048"; fi; ./bl.sh lake.py ${b%-*} ${b#*-} $W 96 r/$j | grep RENDERED; done

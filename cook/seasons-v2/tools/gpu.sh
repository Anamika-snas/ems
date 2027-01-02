#!/bin/bash
# gpu.sh <command...> : waits until the graphics card is ours (shared with other sessions), then runs the command
L=/c/Users/faiza/AppData/Local/Temp/ems-gpu.lock
until mkdir "$L" 2>/dev/null; do sleep 3; done
trap 'rmdir "$L"' EXIT
n=0; while nvidia-smi --query-compute-apps=name --format=csv,noheader | grep -qi blender; do sleep 3; n=$((n+1)); [ $n -gt 250 ] && { echo "card still busy"; exit 9; }; done
"$@"

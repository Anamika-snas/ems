#!/bin/bash
# bl.sh <scene.py> <args...> : run Blender in the background on the CPU, print only results and errors
export MSYS_NO_PATHCONV=1
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P "$1" -- "${@:2}" 2>&1 | grep -E "RENDERED|Error|error|Traceback|line [0-9]+|Warning: |LOG" | head -20

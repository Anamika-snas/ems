#!/bin/bash
export MSYS_NO_PATHCONV=1
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P "$1" -- "${@:2}" 2>&1 | grep -E "RENDERED|Error|error|Traceback|line [0-9]+|LOG" | grep -v HIPEW | head -20

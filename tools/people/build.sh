#!/bin/sh
# Usage: MAKEHUMAN=<makehuman>/makehuman/data CMU=<folder of .bvh takes> tools/people/build.sh
set -e
cd "$(dirname "$0")"; out=$(mktemp -d)
python3 body.py "$out/body.npz"
python3 clips.py "$out/body.npz" "$out/clips.npz"
python3 pack.py "$out/body.npz" "$out/clips.npz" ../../src/render/peopleData.ts

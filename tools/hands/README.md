# Hands

`src/render/handsData.ts` is generated here from [PSX First Person Arms](https://drillimpact.itch.io/psx-first-person-arms-free) by Drillimpact, version 1.1.0, which its page releases under CC0 (Creative Commons Zero v1.0 Universal).

`pack.mjs` keeps the bare arms, their painted skin and the clips the game plays. It measures every hand from the pack's own camera, so `src/render/hands.ts` can mix the clips with poses of our own.

To rebuild, download the pack, make the texture smaller with ImageMagick, and run:

```
convert arms_01.png -alpha off -depth 8 -quality 90 skin.webp
node tools/hands/pack.mjs arms_rig.glb skin.webp
```

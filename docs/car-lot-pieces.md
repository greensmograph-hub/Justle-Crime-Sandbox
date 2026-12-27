# Car lot pieces

Import `carLotPiece` from `src/render/carLotPieces.ts`. Add `carLotPiece(key, material, cars)` to the scene with the existing world material and loaded CarModels. Mesh geometry is shared by key. Showroom panels share the existing glass shader design. The crushed stack bakes the sedan, wreck and hatchback into one stationary mesh without moving their original vertices.

- Call `slideLotGate(fence, fraction)` with 0 closed and 1 fully left. This moves the visual leaf only.
- Call `turnDisplay(platform, seconds)` each frame. One turn takes 36 seconds. Parent the display mesh to `platform.getObjectByName('turntable')` at local Y +0.105.
- For a windshield tag, pass a whole dollar display value as the fourth argument, or omit it to show SALE. The pictured $2490 is sample text. Dispose the unique price child geometry when replacing its text. Keep shared mesh geometry and materials.
- Office shells are props only. No interiors, placement, collision, lot rules, pricing, or save changes. Counts include moving parts, both panes and the sample digits.


Dimensions in metres, rounded up to the next centimetre. The origin is on the floor near the centre unless specified. Local +Z faces the viewer, +Y points up, and +X runs right. Rotate around Y to aim the front.

## Junk lot

Model | W × D × H | Triangles | Placement
---|---|---:|---
Sheet fence and sliding gate (`fence`) | 8.23 × 0.66 × 2.42 | 468 | Centre on the opening. Allow 6 m left of centre for the open leaf.
Hand-painted RUST board (`scrapSign`) | 2.68 × 0.29 × 1.94 | 146 | Stand both posts on grade with lettering toward the approach.
Trailer office (`trailer`) | 6.07 × 3.46 × 3.33 | 878 | Steps project to Z +2.16. Leave X +3.5 clear for the tow tongue.
Tire pile (`tires`) | 1.42 × 1.35 × 0.59 | 936 | Set on grade. Tallest stack at front left.
Crushed cars (`crushed`) | 4.77 × 2.12 × 1.50 | 1264 | Long side along X. Centre on grade and leave the projecting bumpers clear.

## Used car lot

Model | W × D × H | Triangles | Placement
---|---|---:|---
Pennant strip (`pennants`) | 6.41 × 0.13 × 1.12 | 192 | Tie ends at X ±3.20, Y +1.13. Allow 1.12 m of sag including flags.
AUTO pole sign (`poleSign`) | 3.40 × 0.66 × 5.18 | 924 | Centre on pole base. Double sided, visible along both directions of Z.
Sales office (`salesOffice`) | 4.69 × 3.11 × 3.37 | 474 | Front step and awning on +Z. Leave 1.86 m in front of the origin unobstructed.
Double floodlight (`lightPole`) | 2.06 × 0.61 × 5.48 | 168 | Set on pole base. Both heads face forward. No light source is added.
Windshield tag (`windshield`) | 0.67 × 0.09 × 0.27 | 58 | Bottom centre origin. Match glass tilt and keep the back 4 cm clear of the windshield.

## Dealership

Model | W × D × H | Triangles | Placement
---|---|---:|---
Showroom glass (`glassPanels`) | 4.00 × 0.21 × 3.24 | 66 | Align frame centres 4 m apart along X. Two transparent panes per frame.
Turning platform (`platform`) | 5.72 × 5.72 × 0.33 | 624 | Reserve a 5.74 m circle. Display surface at Y +0.298. Centre a display vehicle on the moving top.
Sales desk and chairs (`salesDesk`) | 2.22 × 2.38 × 1.16 | 770 | Two visitor seats on +Z, staff chair behind. Allow extra access around the sides.
ARC illuminated pylon (`dealerSign`) | 1.96 × 0.96 × 5.98 | 282 | Centre on plinth. Lettering faces both +Z and −Z.

# Club pieces

Import `clubPiece` from `src/render/clubPieces.ts`. Add `clubPiece(key, material)` to the caller's scene using the existing world material. Geometry is cached by key. Remove individual instances without disposing shared resources. To batch static shapes use `CLUB_PIECES[key](a)` with a local Shape. Use the mesh factory for the truss so it includes the movable bank. Call `aimClubLights(truss, seconds)` each frame for the downward sweep.

Models only. The caller supplies placement and any room lighting or collision. Fixture glow uses the world shader. One mesh per piece, two for the truss including its shared bank.


Dimensions in metres, rounded up to the next centimetre. The origin is on the floor near the centre unless specified. Local +Z faces the viewer, +Y points up, and +X runs right. Rotate around Y to aim the front.

## Street club

Model | W × D × H | Triangles | Placement
---|---|---:|---
Blank marquee (`marquee`) | 3.67 × 1.59 × 1.06 | 870 | Rear edge 0.76 m behind origin. Mount above entrance with at least 2.5 m below bulbs.
Velvet rope (`velvetRope`) | 2.02 × 0.33 × 1.06 | 426 | Align posts along X. Space adjoining segments by 2.05 m or leave an entry gap.
Coat check (`coatCheck`) | 2.68 × 1.34 × 2.00 | 750 | Counter faces visitors. Leave access at the ends to reach the rail.
Neon cocktail (`neon`) | 2.16 × 0.30 × 1.32 | 198 | Put origin 0.10 m out from wall at eye level.

## Warehouse club

Model | W × D × H | Triangles | Placement
---|---|---:|---
DJ booth (`djBooth`) | 2.24 × 0.92 × 1.24 | 796 | Operator stands behind at Z −0.85. Keep the decks clear.
Speaker stack (`speakerStack`) | 1.10 × 0.77 × 2.60 | 450 | Cones forward. Pair on the flanks of the booth.
Lighting truss (`truss`) | 4.06 × 0.40 × 0.82 | 616 | Suspend along X with top at Y +0.97. Reserve 0.55 m depth and 1 m height for the sweep.
Pallet bar (`palletBar`) | 3.18 × 0.98 × 1.42 | 809 | Foot rail faces customers. Leave staff aisle behind.

## Supper club

Model | W × D × H | Triangles | Placement
---|---|---:|---
Host stand (`hostStand`) | 0.98 × 0.71 × 1.19 | 210 | Book on staff side. Set near entry facing the queue.
Curved banquette (`banquette`) | 2.88 × 1.28 × 1.19 | 360 | Open arc faces forward. Seat top Y +0.48. Allow 0.60 m behind origin.
Lamp table (`lampTable`) | 1.20 × 1.20 × 1.11 | 452 | Centre on floor. Cloth edge radius 0.62 m. Keep lamp and plates clear.
Curtained stage (`stage`) | 4.03 × 2.04 × 2.80 | 964 | Curtain at rear. Stage surface Y +0.32. Leave step access in front.
Grand piano (`piano`) | 1.53 × 2.18 × 1.70 | 624 | Keyboard faces forward. Allow 0.9 m beyond keys for a bench.
Chandelier (`chandelier`) | 1.44 × 1.44 × 0.70 | 725 | Centre below ceiling. Mount at ceiling height minus 0.7 m.
Tall back bar (`backBar`) | 3.16 × 0.62 × 2.72 | 1214 | Rear face 0.28 m behind origin. Face shelves toward staff.

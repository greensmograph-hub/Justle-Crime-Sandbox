# Justle World object and material audit

Baseline `fa95d2cb3e` on justle-next. All counts are triangles per generated object, before visibility and instancing. The three catalogs overlap because some furniture and goods call shared builders. Do not total them to estimate a scene.

## What changed

- Shop aisles, vending displays and home shelves share a 128 px stock tile. Short runs of related products, tin rims, foil caps, printed bands and cover illustrations replace plain rectangles. The three stock patterns keep the same board heights used by shopDetail.ts. Player storage still shows actual cartons according to inventory.
- Pavers and masonry now wrap split blocks with the same shade on both halves. Floorboards have staggered seams and wrapping grain. Rounding crate board edges closes fractional alpha gaps. Layer count, UV scale and material count stay fixed.
- Four-row gondolas drop hidden stock ends and top. Register keys merge by colour in lite mode. The strip bench keeps its hammer but loses two lower tools in lite mode. The vape bench omits its lower gas mask there. Placed furniture uses lite above 60 pieces in the list, so those accessories may disappear when crossing the threshold.
- Disc stacks share one continuous profile from base to spindle. This removes the covered lid and bevel and slightly tapers the stack. Nine stacks remain.

## Next detail and performance priorities

| Area | Finding | Recommended next pass |
| --- | --- | --- |
| Goods | 25 item IDs fall through to the same taped carton in load(), including gloves, jewellery and electronics. Some are rarely shown as freight. | Check which appear in public-facing stock. Give common groups distinct stamps or label colours using the existing carton. Keep sealed goods discreet. |
| Retail | The same four cover rows repeat on long tape walls. Price tags are blank cream faces. | Vary cover order between bays via UV offsets if the repetition still stands out in play. Preserve the board grid. |
| Homes and workshops | Chess still costs 956 triangles in lite and the fish tank 946. | Group distant chess ranks and simplify small interior fittings before touching the outer silhouettes. |
| Entertainment | Card tables and club bars are expensive but mostly focal objects. | Check a full gaming room before reducing edge trim. Prioritize repeated seating and props over one-off pieces. |
| Freight | Saffron, discs, edibles and rows of bottles are costly per load. Static crate geometry is reused through instancing. | Profile a packed truck. Reduce small circular profiles first if GPU cost scales with crate count. |
| Streets and yards | Barrel and dumpster already have cheaper alternatives. Repeated low slabs and pickets cost 164 and 156 triangles per segment. | Count visible fence spans in a long block. Consider a distant silhouette for dense fences. Preserve gate openings. |
| Trees and vegetation | Tree crowns already use cutout cards. | Check overlapping foliage and alpha overdraw before adding leaves. Keep trunk profiles simple. |
| Buildings and rooftops | Facade windows correspond to gameplay openings. Ledges, roof equipment and fire escapes repeat. | Keep openings fixed. Inspect roof silhouettes from the overhead map and prioritize distant railing runs. |
| Vehicles | Car bodies span 288–595 triangles. A single rideable bicycle wheel costs 572. | Test a lower spoke count on parked bicycles in groups. Keep steering and moving pieces independent. |
| Landmarks, docks and airport | Boats, planes and service vehicles have distinctive silhouettes. | Check distant wheel sets, rails and repeated stair steps from the public approaches before cutting hull geometry. |
| People, held gear and security | Characters already have three detail levels. Held tools, camera heads and DVR controls are seen close up. | Preserve readable front faces and moving parts. Check transitions against busy shop backgrounds. |

## Scope and verification

An isolated Node harness ran MeshBuilder and Shape with a stub texture index, without WebGL. It checked finite positions and index bounds in both modes. Furniture used catalog dimensions, standard tier, zero growth and empty output. Goods used each item key. Shared builders used illustrative inputs including seed 42, 1.5 m width and height, 0.6 m depth and four rows where applicable. Counts depend on dimensions, seed and state. The counter stool entry draws one seat. These are samples, not maximum costs.

Canvas previews used the game painters and per-layer seeds in Edge. All seven revised surfaces filled their tiles opaquely. Private overrides, scene lighting, mipmaps, frame times, all possible room and vehicle combinations and the full game build were not verified. Street, landmark, character and equipment systems received source review. Packed mesh counts below use index counts divided by three.

For in-game review, compare a long grocery aisle from each end, a bar fridge, a tape wall, a wood floor and an exterior paving run. Check shelf lip alignment at an angle and verify both bench states at 60 and 61 pieces. Compare the same seed, view and settings for timing.

## Shared models (89)

| Asset | Full before | Full after | Lite before | Lite after |
| --- | ---: | ---: | ---: | ---: |
| forklift | 1092 | 1092 | 606 | 606 |
| produce | 910 | 910 | 250 | 250 |
| poolTable | 840 | 840 | 520 | 520 |
| drumKit | 786 | 786 | 394 | 394 |
| motorbike | 704 | 704 | 412 | 412 |
| bicycle | 584 | 584 | 238 | 238 |
| bookcase | 564 | 564 | 262 | 262 |
| cashRegister | 506 | 506 | 474 | 284 |
| barberChair | 450 | 450 | 176 | 176 |
| sofa | 442 | 442 | 124 | 124 |
| grandPiano | 388 | 388 | 280 | 280 |
| stove | 384 | 384 | 232 | 232 |
| bed | 376 | 376 | 160 | 160 |
| plant | 315 | 315 | 114 | 114 |
| counterStools | 288 | 288 | 174 | 174 |
| radiator | 288 | 288 | 92 | 92 |
| wheelie | 270 | 270 | 162 | 162 |
| pump | 268 | 268 | 62 | 62 |
| toilet | 262 | 262 | 152 | 152 |
| officeChair | 252 | 252 | 78 | 78 |
| drum | 246 | 246 | 30 | 30 |
| uprightPiano | 244 | 244 | 128 | 128 |
| waterCooler | 242 | 242 | 146 | 146 |
| basin | 232 | 232 | 126 | 126 |
| vessel | 216 | 216 | 78 | 78 |
| mopBucket | 202 | 202 | 158 | 158 |
| amp | 194 | 194 | 26 | 26 |
| drawers | 192 | 192 | 160 | 160 |
| tools | 192 | 192 | 144 | 144 |
| roundTable | 188 | 188 | 102 | 102 |
| rail | 188 | 188 | 114 | 114 |
| arcade | 180 | 180 | 98 | 98 |
| serverRack | 170 | 170 | 62 | 62 |
| wardrobe | 168 | 168 | 84 | 84 |
| jukebox | 156 | 156 | 104 | 104 |
| tyre | 156 | 156 | 72 | 72 |
| stool | 154 | 154 | 72 | 72 |
| bath | 152 | 152 | 88 | 88 |
| vending | 148 | 148 | 108 | 108 |
| copier | 146 | 146 | 122 | 122 |
| cafeChair | 144 | 144 | 48 | 48 |
| deskLamp | 144 | 144 | 96 | 96 |
| extinguisher | 144 | 144 | 96 | 96 |
| wheel | 144 | 144 | 66 | 66 |
| gondola | 140 | 134 | 124 | 118 |
| speaker | 138 | 138 | 82 | 82 |
| floorLamp | 130 | 130 | 78 | 78 |
| bench | 128 | 128 | 60 | 60 |
| pot | 121 | 121 | 81 | 81 |
| washer | 118 | 118 | 66 | 66 |
| woodChair | 116 | 116 | 48 | 48 |
| microphone | 104 | 104 | 78 | 78 |
| bag | 102 | 102 | 102 | 102 |
| fridge | 100 | 100 | 76 | 76 |
| ladder | 100 | 100 | 96 | 96 |
| fan | 100 | 100 | 64 | 64 |
| bin | 99 | 99 | 54 | 54 |
| shelving | 96 | 96 | 72 | 72 |
| showcase | 94 | 94 | 70 | 70 |
| pendant | 92 | 92 | 48 | 48 |
| bottle | 91 | 91 | 78 | 78 |
| tubeTv | 82 | 82 | 58 | 58 |
| lampShade | 80 | 80 | 48 | 48 |
| pallet | 80 | 80 | 40 | 40 |
| table | 78 | 78 | 52 | 52 |
| clock | 72 | 72 | 36 | 36 |
| folded | 72 | 72 | 40 | 40 |
| valve | 72 | 72 | 42 | 42 |
| mouse | 56 | 56 | 10 | 10 |
| sack | 56 | 56 | 18 | 18 |
| lcd | 46 | 46 | 28 | 28 |
| mug | 43 | 43 | 30 | 30 |
| crt | 42 | 42 | 34 | 34 |
| books | 40 | 40 | 40 | 40 |
| cupboard | 38 | 38 | 22 | 22 |
| curtain | 36 | 36 | 16 | 16 |
| candle | 35 | 35 | 30 | 30 |
| microwave | 32 | 32 | 22 | 22 |
| castor | 32 | 32 | 22 | 22 |
| phone | 30 | 30 | 22 | 22 |
| tap | 30 | 30 | 18 | 18 |
| panelled | 26 | 26 | 10 | 10 |
| disc | 24 | 24 | 12 | 12 |
| papers | 20 | 20 | 20 | 20 |
| keyboard | 18 | 18 | 10 | 10 |
| carton | 18 | 18 | 10 | 10 |
| garment | 12 | 12 | 12 | 12 |
| front | 10 | 10 | 10 | 10 |
| picture | 10 | 10 | 10 | 10 |

## Placeable furniture (115)

| Asset | Full before | Full after | Lite before | Lite after |
| --- | ---: | ---: | ---: | ---: |
| strip | 1326 | 1326 | 1216 | 664 |
| cardtable | 1226 | 1226 | 666 | 666 |
| vaper | 1103 | 1103 | 971 | 208 |
| fishtank | 1075 | 1075 | 946 | 946 |
| clubbar | 1068 | 1068 | 590 | 590 |
| chess | 1050 | 1050 | 956 | 956 |
| blackjack | 1044 | 1044 | 632 | 632 |
| engine | 1028 | 1028 | 472 | 472 |
| strongdoor | 984 | 984 | 546 | 546 |
| stage | 848 | 848 | 402 | 402 |
| pooltable | 840 | 840 | 520 | 520 |
| armchair | 748 | 748 | 260 | 260 |
| roulette | 672 | 672 | 518 | 518 |
| guncase | 670 | 670 | 402 | 402 |
| housebar | 668 | 668 | 545 | 545 |
| still | 667 | 667 | 334 | 334 |
| denimsofa | 660 | 660 | 210 | 210 |
| decks | 660 | 660 | 400 | 400 |
| rig | 656 | 656 | 436 | 436 |
| hatstand | 656 | 656 | 372 | 372 |
| chsofa | 638 | 638 | 190 | 190 |
| beertap | 606 | 606 | 336 | 336 |
| statue | 606 | 606 | 406 | 406 |
| neonsign | 602 | 602 | 196 | 196 |
| booth | 600 | 600 | 372 | 372 |
| stereorack | 598 | 598 | 438 | 438 |
| dicetable | 589 | 589 | 504 | 504 |
| recliner | 572 | 572 | 224 | 224 |
| press | 560 | 560 | 340 | 340 |
| setter | 560 | 560 | 390 | 390 |
| drives | 548 | 548 | 388 | 388 |
| workbench | 548 | 548 | 492 | 492 |
| railsofa | 540 | 540 | 256 | 256 |
| bottler | 535 | 535 | 384 | 384 |
| bigwheel | 534 | 534 | 258 | 258 |
| oven | 515 | 515 | 323 | 323 |
| sofa | 498 | 498 | 142 | 142 |
| gamedesk | 462 | 462 | 192 | 192 |
| chchair | 446 | 446 | 136 | 136 |
| grandclock | 434 | 434 | 258 | 258 |
| citykey | 414 | 414 | 186 | 186 |
| lamp | 412 | 412 | 334 | 334 |
| twinbed | 408 | 408 | 266 | 266 |
| goldphone | 406 | 406 | 210 | 210 |
| node | 394 | 394 | 210 | 210 |
| slots | 382 | 382 | 300 | 300 |
| photos | 382 | 382 | 306 | 306 |
| bed | 376 | 376 | 160 | 160 |
| bust | 370 | 370 | 290 | 290 |
| vidconsole | 350 | 350 | 294 | 294 |
| bftable | 341 | 341 | 208 | 208 |
| books | 336 | 336 | 222 | 222 |
| treelamp | 330 | 330 | 198 | 198 |
| modelship | 328 | 328 | 246 | 246 |
| oakbarrel | 324 | 324 | 142 | 142 |
| ovaltable | 321 | 321 | 188 | 188 |
| bookdesk | 318 | 318 | 222 | 222 |
| uplighter | 292 | 292 | 164 | 164 |
| planter | 290 | 290 | 194 | 194 |
| cutter | 288 | 288 | 164 | 164 |
| lift | 286 | 286 | 210 | 210 |
| lab | 280 | 280 | 174 | 174 |
| bikejig | 278 | 278 | 142 | 142 |
| mashbarrel | 276 | 276 | 124 | 124 |
| dome | 270 | 270 | 144 | 144 |
| trap | 268 | 268 | 172 | 172 |
| framedbat | 268 | 268 | 148 | 148 |
| jeanssew | 264 | 264 | 180 | 180 |
| bagsew | 264 | 264 | 180 | 180 |
| railchair | 260 | 260 | 162 | 162 |
| printer | 252 | 252 | 154 | 154 |
| laminator | 252 | 252 | 154 | 154 |
| pump | 242 | 242 | 122 | 122 |
| wheelstand | 234 | 234 | 144 | 144 |
| cerlamp | 227 | 227 | 150 | 150 |
| crucible | 226 | 226 | 122 | 122 |
| vinylchair | 224 | 224 | 94 | 94 |
| blackout | 216 | 216 | 118 | 118 |
| netrack | 214 | 214 | 110 | 110 |
| computer | 212 | 212 | 152 | 152 |
| phonestand | 196 | 196 | 164 | 164 |
| phonewall | 190 | 190 | 136 | 136 |
| tv | 190 | 190 | 106 | 106 |
| corkboard | 190 | 190 | 110 | 110 |
| bikerack | 188 | 188 | 108 | 108 |
| cutting | 184 | 184 | 118 | 118 |
| fan | 184 | 184 | 118 | 118 |
| arcade | 180 | 180 | 98 | 98 |
| server | 178 | 178 | 82 | 82 |
| scope | 174 | 174 | 106 | 106 |
| punchbag | 172 | 172 | 104 | 104 |
| rug | 170 | 170 | 170 | 170 |
| burner | 160 | 160 | 152 | 152 |
| filter | 158 | 158 | 74 | 74 |
| stitchlamp | 158 | 158 | 78 | 78 |
| extinguisher | 158 | 158 | 86 | 86 |
| jukebox | 156 | 156 | 104 | 104 |
| camera | 152 | 152 | 98 | 98 |
| vent | 152 | 152 | 108 | 108 |
| bagger | 142 | 142 | 92 | 92 |
| diamondrug | 142 | 142 | 142 | 142 |
| safe | 142 | 142 | 118 | 118 |
| tester | 142 | 142 | 92 | 92 |
| nightstand | 116 | 116 | 92 | 92 |
| uvcheck | 116 | 116 | 82 | 82 |
| simcheck | 116 | 116 | 82 | 82 |
| bikestand | 114 | 114 | 60 | 60 |
| duplicator | 114 | 114 | 88 | 88 |
| dryer | 110 | 110 | 62 | 62 |
| shelf | 96 | 96 | 72 | 72 |
| cooler | 94 | 94 | 68 | 68 |
| table | 78 | 78 | 52 | 52 |
| scanner | 72 | 72 | 46 | 46 |
| dancefloor | 68 | 68 | 60 | 60 |
| fobdoor | 34 | 34 | 26 | 26 |

## Goods (113)

| Asset | Full before | Full after | Lite before | Lite after |
| --- | ---: | ---: | ---: | ---: |
| discs | 1008 | 765 | 684 | 522 |
| saffron | 792 | 792 | 540 | 540 |
| edibles | 684 | 684 | 588 | 588 |
| thread | 684 | 684 | 522 | 522 |
| water | 676 | 676 | 514 | 514 |
| jars | 676 | 676 | 514 | 514 |
| hooch | 676 | 676 | 514 | 514 |
| rotgut | 676 | 676 | 514 | 514 |
| scent | 672 | 672 | 516 | 516 |
| paint | 658 | 658 | 406 | 406 |
| drybags | 640 | 640 | 226 | 226 |
| baggies | 640 | 640 | 226 | 226 |
| loot | 606 | 606 | 508 | 508 |
| sparkle | 604 | 604 | 412 | 412 |
| tile | 592 | 592 | 352 | 352 |
| cognac | 578 | 578 | 500 | 500 |
| whisky | 576 | 576 | 498 | 498 |
| topshelf | 574 | 574 | 496 | 496 |
| aged | 574 | 574 | 496 | 496 |
| cash | 554 | 554 | 456 | 456 |
| empties | 540 | 540 | 414 | 414 |
| pipes | 524 | 524 | 308 | 308 |
| snacks | 484 | 484 | 116 | 116 |
| watches | 472 | 472 | 364 | 364 |
| inhaler | 468 | 468 | 276 | 276 |
| designerglasses | 468 | 468 | 404 | 404 |
| coffee | 436 | 436 | 436 | 436 |
| stones | 430 | 430 | 430 | 430 |
| sneakers | 428 | 428 | 268 | 268 |
| bugspray | 426 | 426 | 366 | 366 |
| fert | 426 | 426 | 366 | 366 |
| silk | 420 | 420 | 182 | 182 |
| bags | 420 | 420 | 372 | 372 |
| ink | 414 | 414 | 288 | 288 |
| neon | 414 | 414 | 288 | 288 |
| denim | 388 | 388 | 260 | 260 |
| weed | 364 | 364 | 136 | 136 |
| parts | 364 | 364 | 136 | 136 |
| shake | 364 | 364 | 136 | 136 |
| tees | 340 | 340 | 212 | 212 |
| knockoffs | 340 | 340 | 212 | 212 |
| chip | 324 | 324 | 196 | 196 |
| fittings | 324 | 324 | 196 | 196 |
| bricks | 322 | 322 | 322 | 322 |
| shimmer | 318 | 318 | 318 | 318 |
| processors | 316 | 316 | 316 | 316 |
| propane | 308 | 308 | 196 | 196 |
| shells | 298 | 298 | 178 | 178 |
| designerbag | 292 | 292 | 260 | 260 |
| chains | 286 | 286 | 222 | 222 |
| vapes | 276 | 276 | 180 | 180 |
| ids | 276 | 276 | 180 | 180 |
| burners | 276 | 276 | 180 | 180 |
| dtgink | 276 | 276 | 180 | 180 |
| emeralds | 268 | 268 | 268 | 268 |
| brick | 260 | 260 | 196 | 196 |
| carparts | 240 | 240 | 132 | 132 |
| bootlegs | 216 | 216 | 216 | 216 |
| rawdenim | 196 | 196 | 124 | 124 |
| bikeframes | 188 | 188 | 124 | 124 |
| lumber | 182 | 182 | 110 | 110 |
| seeds | 180 | 180 | 180 | 180 |
| sims | 180 | 180 | 180 | 180 |
| oldtools | 180 | 180 | 92 | 92 |
| vinyl | 176 | 176 | 176 | 176 |
| bikeparts | 176 | 176 | 112 | 112 |
| guns | 174 | 174 | 110 | 110 |
| leather | 168 | 168 | 108 | 108 |
| mash | 160 | 160 | 94 | 94 |
| paper | 148 | 148 | 100 | 100 |
| sheet | 148 | 148 | 92 | 92 |
| cigars | 138 | 138 | 98 | 98 |
| cards | 120 | 120 | 96 | 96 |
| marble | 118 | 118 | 78 | 78 |
| oldrecords | 118 | 118 | 118 | 118 |
| labels | 116 | 116 | 84 | 84 |
| soil | 114 | 114 | 38 | 38 |
| sugar | 114 | 114 | 38 | 38 |
| drill | 114 | 114 | 72 | 72 |
| hot | 100 | 100 | 70 | 70 |
| gold | 100 | 100 | 100 | 100 |
| bicycles | 98 | 98 | 52 | 52 |
| strongbox | 94 | 94 | 56 | 56 |
| oldgoods | 92 | 92 | 62 | 62 |
| bars | 88 | 88 | 88 | 88 |
| sheets | 66 | 66 | 58 | 58 |
| file | 38 | 38 | 22 | 22 |
| parcel | 30 | 30 | 22 | 22 |
| tapwater | 18 | 18 | 10 | 10 |
| yarddirt | 18 | 18 | 10 | 10 |
| j_fake | 18 | 18 | 10 | 10 |
| j_silver | 18 | 18 | 10 | 10 |
| j_gold | 18 | 18 | 10 | 10 |
| j_diamond | 18 | 18 | 10 | 10 |
| j_digital | 18 | 18 | 10 | 10 |
| j_steel | 18 | 18 | 10 | 10 |
| j_goldwatch | 18 | 18 | 10 | 10 |
| j_iced | 18 | 18 | 10 | 10 |
| j_ring | 18 | 18 | 10 | 10 |
| j_necklace | 18 | 18 | 10 | 10 |
| j_watch | 18 | 18 | 10 | 10 |
| g_bandana | 18 | 18 | 10 | 10 |
| g_skimask | 18 | 18 | 10 | 10 |
| g_balaclava | 18 | 18 | 10 | 10 |
| g_kevlar | 18 | 18 | 10 | 10 |
| g_platevest | 18 | 18 | 10 | 10 |
| g_workgloves | 18 | 18 | 10 | 10 |
| g_tacgloves | 18 | 18 | 10 | 10 |
| ride | 18 | 18 | 10 | 10 |
| jammer | 18 | 18 | 10 | 10 |
| handtruck | 18 | 18 | 10 | 10 |
| tarp | 18 | 18 | 10 | 10 |
| picks | 18 | 18 | 10 | 10 |

## Packed meshes

| Object | Triangles |
| --- | ---: |
| dumpster | 413 |
| barrel | 655 |
| hammer | 386 |
| crowbar | 196 |
| flashlight | 356 |
| gasMask | 763 |
| brickWall | 10 |
| brickWallCap | 26 |
| brickPost | 10 |
| brickPostCap | 26 |
| slabs | 152 |
| slabsChipped | 96 |
| slabsBroken | 128 |
| slabsLow | 164 |
| picket | 156 |
| rails | 108 |
| railsCrossed | 108 |
| chainFrame | 44 |
| Bicycle frame | 327 |
| Bicycle saddle | 36 |
| Bicycle fork | 300 |
| Bicycle wheel | 572 |
| Bicycle crank | 112 |
| Bicycle pedal | 12 |

## Vehicle components

Body and interior only. Wheels, opening panels, equipment and occupants are separate.

| Kind | Body | Interior |
| --- | ---: | ---: |
| sedan | 288 | 114 |
| hatch | 425 | 90 |
| wagon | 403 | 114 |
| van | 464 | 114 |
| cruiser | 460 | 114 |
| taxi | 442 | 114 |
| police | 486 | 114 |
| truck | 306 | 90 |
| vintage | 377 | 78 |
| coupe | 557 | 90 |
| pickup | 543 | 78 |
| limo | 560 | 114 |
| offroad | 587 | 114 |
| riot | 354 | 90 |
| icecream | 370 | 90 |
| wreck | 304 | — |
| tow | 543 | 78 |
| ambulance | 464 | 114 |
| boxtruck | 595 | 90 |
| armored | 306 | 90 |
| lowrider | 460 | 114 |
| compact | 425 | 90 |
| gt | 485 | 90 |
| minivan | 464 | 114 |
| hearse | 403 | 114 |
| trail | 543 | 78 |
| luxsuv | 403 | 114 |
| wedge | 485 | 90 |
| executive | 460 | 114 |
| roundback | 288 | 114 |
| roadster | 428 | — |
| sportbike | 262 | — |
| steambike | 670 | — |

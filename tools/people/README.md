# People

`src/render/peopleData.ts` is generated here from two free sources, so the game itself downloads nothing.

- **Bodies**: the [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh and shape targets, released under CC0.
- **Motion**: the Carnegie Mellon University motion capture database (mocap.cs.cmu.edu), free for any use, in Bruce Hahne's BVH conversion ([copy](https://github.com/una-dinosauria/cmu-mocap)). The database was created with funding from NSF EIA-0196217.

`body.py` cuts the 13,000 vertex body down to one shared triangulation with three levels of detail that suits every body shape, fits shoes, and records each shape as small offsets. `clips.py` lines captured limbs up with our skeleton and finds loops. `pack.py` writes the result.

To rebuild, install `numpy scipy trimesh embreex`, clone MakeHuman, download the takes named in `clips.py`, and run:

```
MAKEHUMAN=<makehuman>/makehuman/data CMU=<folder of .bvh files> tools/people/build.sh
```

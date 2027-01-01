# The 3D café

The café is a 3D model written in Python and ray traced with Blender's Cycles. Nothing here runs when the app runs.

```sh
pip install bpy numpy scipy pillow                 # Python 3.13
node prints.mjs work                               # cloth, signs (needs Chrome)
python build.py inside wide work renders/inside-wide .25 20   # a quick look, a quarter of full size
python build.py inside wide work renders/inside-wide 1 48     # full size, 10 to 30 minutes on a laptop
python pack.py renders work ../../src/scene/cafe
```

`work` also needs the pet: `clean.png`, `dirty.png` (cut out, see-through) and `clean_z.png`, `dirty_z.png` (depth, white is near). About 1,300 pixels wide looks sharp. Keep the fur at the edge soft and half see-through, and clean the old background's colour out of it, or the pet looks like a sticker.

`food.py` photographs the drinks and sweets shown on the till and the A-frame menu: `python food.py work ../../src/scene/food.webp`.

`grade.py` sets the colour mood while packing. For a warmer or cooler café, change its three numbers and pack again. No new render is needed.

Render all four views before packing: `inside` and `outside`, each `wide` and `tall`. To redo only some layers, name them last, such as `clean,dirty`.

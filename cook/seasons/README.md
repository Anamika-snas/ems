# Season paintings (local tools, not shipped)

Makes everything in `public/season/` and `components/student/season/pictures.css`: the lake behind the site, once
per season, by day (light theme) and by night (dark theme). Nothing here comes from stock pictures or an image
generator: each scene is built in Blender from code, then graded and painted over with numpy and OpenCV.

Needs Blender 5.3 (path in `bl.sh`) and Python 3 with numpy, opencv-python and pillow (AVIF support).
Renders on the processor, about 3 GB of memory, 4 to 8 minutes a picture.

## Files

| File                                                       | What it does                                                            |
| ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| `blc.py`, `land.py`, `flora.py`, `assets.py`               | Building blocks: noise, terrain, plants, the boat, lanterns             |
| `spring.py`, `summer.py`, `autumn.py`, `winter.py`         | One scene each. Renders a far and a near layer with depth and wind data |
| `spring_c.py`, `summer_c.py`, `autumn_c.py`, `winter_c.py` | Sky, mist, light and colour for that scene, day and night               |
| `comp.py`, `finish.py`                                     | Shared steps: clouds, light shafts, the quiet middle, the brush strokes |
| `sprites.py`, `spr.py`                                     | Drifting petals and leaves                                              |
| `encode.py`                                                | Writes the web files                                                    |

## Making them again

    mkdir -p r && ./bl.sh sprites.py petals r/petals && ./bl.sh sprites.py leaves r/leaves && python spr.py
    ./queue.sh                     # renders and grades everything into f/, skips what is already there
    python encode.py f out         # web files into out/
    cp out/*.avif out/*.webp ../../public/season/
    cp out/pictures.css ../../components/student/season/

To change only light or colour, edit the `_c.py` file and run it alone, for example:

    python autumn_c.py night 2560 1440 f/a_night f/a_night_c

`python encode.py f out a tall` then encodes only autumn's phone pictures.

Add `fast` and a small size (1280 720) for a quick look without brush strokes. Every run prints the contrast of
the site's own text colours against the area where text sits.

## Files per picture

- `<season>-<theme>-far`, `-near` (2048 x 1152): two layers, so branches and grass can move in front of the lake.
- `<season>-<theme>-tall` (900 x 1800): one flat picture for phones, composed for that shape.
- `<season>-<theme>-map.webp` (512 x 288): where things move. Red is mist. Green is water below the far shore
  (the upper half of its range is light on the ripples) and stars above it. Blue is how far the near layer gives
  in the wind.
- Pictures come as AVIF with a WebP copy for older browsers.

The looping videos these paintings replaced are in `cook/season-footage/old-*`, next to the clips they were cut from.
The code that showed them is in `cook/season-footage/old-code/`. The videos are too large for git, so they only exist
on the computer they were made on.

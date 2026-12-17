# Unitrack Planner

Plan a Kato N gauge Unitrack layout piece by piece, with the real track geometry, and get the parts list: how many packets of each piece, plus the insulated and terminal UniJoiners for your blocks.

It runs in the browser, on a phone too: **https://s3bw.github.io/unitrack-planner/**

## Using it

The **?** button in the app explains all of this too, and opens by itself the first time.

- Pick a piece from the tray at the bottom. It joins on at the selected end (the blue dot), and the next piece goes on its far end.
- Tap any orange dot (an open end) to build from there instead.
- **Left / Right** sets which way curves and turnouts bend. Changing it straight after placing a piece redoes that piece.
- **Flip** attaches the piece just placed by its other end. For a turnout it steps through all three ends, so you can come into it from the straight or diverging side.
- Tap a piece to select it and **Delete** it. Tap a joint between two pieces to make it a **Gap** (insulated joiners, the edge of an electrical block) or a **Feed** (a terminal UniJoiner).
- Pinch or scroll to zoom, drag to pan.
- When two ends nearly meet but don't, a red dashed line shows the gap in mm. Ends within 1.5 mm and 1° join by themselves, which is about the play Unitrack joiners take up.
- **Parts** shows the size, track length, blocks (and any without a feed), whether it fits your board, and the list of Kato items and packets to buy. **Copy list** puts it on the clipboard.
- **Layouts** has examples, including an oval with four passing loops split into 12 blocks, and lets you download or open a layout file. Your layout saves itself in the browser.

## Pieces

| Code | Piece | Kato no. | Pack |
| --- | --- | --- | --- |
| S248, S186, S124, S64, S62 | Straights | 20-000, 20-010, 20-020, 20-030, 20-040 | 4, 4, 4, 2, 4 |
| Feed | 62 mm feeder track | 20-041 | 1 |
| R315, R282, R183 | 45° curves | 20-120, 20-110, 20-172 | 4 |
| R315·15, R481·15 | 15° curves | 20-121, 20-160 | 4 |
| R718·15 | 15° curve, as in the V1 passing siding set | | |
| #6 | Electric turnout, 186 mm, R718 15° | 20-202 left, 20-203 right | 1 |

All dimensions are Kato's published ones. Check part numbers and pack sizes with your shop before ordering.

## Development

No build step: it's plain HTML, CSS and JavaScript modules. Serve the folder and open it:

```sh
python3 -m http.server
```

Tests (geometry, joins, blocks and the parts list) run with Node 20 or later:

```sh
node --test test/*.test.mjs
```

- `js/catalog.js`: the pieces and their geometry
- `js/layout.js`: placing pieces, finding joints and gaps, blocks, the parts list, the examples
- `js/app.js`: the canvas, touch input and panels

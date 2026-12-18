# Unitrack Planner

Plan a Kato N gauge Unitrack layout piece by piece, with the real track geometry, and get the parts list: how many packets of each piece, plus the insulated and terminal UniJoiners for your blocks.

It runs in the browser, on a phone too: **https://s3bw.github.io/unitrack-planner/**

## Using it

The **?** button in the app explains all of this too, and opens by itself the first time.

- Pick a piece from the tray at the bottom. It joins on at the selected end (the blue dot), and the next piece goes on its far end.
- Tap any orange dot (an open end) to build from there instead, or drag a piece up out of the tray: drop it on an open end to join it there, or anywhere else to leave it loose.
- Select a piece and drag it to move it and everything joined to it; it snaps onto a nearby open end when you let go. **Rotate** turns the selection by 15°.
- The expansion track stretches from 78 to 108 mm. Laid pointing at an open end in that range, it fits itself; select it to set the length with a slider.
- **Train** (in the tray's scenery section) puts a little red train on the track for scale: 133 mm cars, the size of a 20 m Japanese EMU car at 1:150. It follows curves and takes the straight route through points. Select it to add or remove cars (1–10), drag it along the track, or turn it round.
- The tray ends with top-down scenery mock-ups (platform, station building, shop, tree) at roughly N gauge size. A platform dropped by track lines up beside it, and between a passing loop's tracks it fits as an island platform. Scenery isn't on the parts list.
- **Left / Right** sets which way curves and turnouts bend. Changing it straight after placing a piece redoes that piece.
- **Flip** attaches the piece just placed by its other end. For a turnout it steps through all three ends, so you can come into it from the straight or diverging side.
- Tap a piece to select it and **Delete** it. Tap a joint between two pieces to make it a **Gap** (insulated joiners, the edge of an electrical block) or a **Feed** (a terminal UniJoiner).
- Pinch or scroll to zoom, drag to pan.
- When two ends nearly meet but don't, a red dashed line shows the gap in mm. Ends within 1.5 mm and 1° join by themselves, which is about the play Unitrack joiners take up.
- **Join** fills the space between two open ends with track: the selected end to its nearest open end, or else the two closest open ends. It searches for the cheapest chain of everyday pieces, weighting each piece by price and how hard it is to buy. It doesn't check for crossing other track, and Undo removes what it added.
- **English or Japanese:** the planner opens in Japanese when the browser's language is Japanese, and the button at the top switches between English and 日本語 (the choice is remembered). Track pieces use Kato's own Japanese names.
- **Parts** shows the size, track length, blocks (and any without a feed), whether it fits your board, and the list of Kato items and packets to buy with a rough UK price and total. Pieces that are less common or only come in sets are marked, in the list and with a dot in the tray. **Copy list** puts it on the clipboard.
- **Layouts** has Kato's M1 and M2 sets, the V3–V6 variation sets added to M1 (V1 is the siding in M2; V2 is a viaduct, which needs height), and an oval with four passing loops split into 12 blocks. It also downloads or opens a layout file. Your layout saves itself in the browser.

## Pieces

| Code | Piece | Kato no. | Pack | Buying |
| --- | --- | --- | --- | --- |
| S248, S186, S124, S64, S62 | Straights | 20-000, 20-010, 20-020, 20-030, 20-040 | 4, 4, 4, 2, 4 | Common |
| S60 | 60 mm cut-side straight | | | Comes with #4 turnouts |
| Feed | 62 mm feeder track | 20-041 | 1 | Less common |
| X124 | 124 mm road crossing / rerailer | 20-021 | 1 | Less common |
| Exp | Expansion track, 78–108 mm | 20-050 | 1 | Common |
| Stop | 62 mm buffer stop (type B) | 20-047 | 2 | Common |
| R348, R315, R282 | 45° curves | 20-132, 20-120, 20-110 | 4 | Common |
| R183 | 45° curve | 20-172 | 4 | Less common |
| R315·15, R481·15 | 15° curves | 20-121, 20-160 | 4 | Common |
| R718·15 | 15° curve | | | Comes in the V1 and V3 sets |
| #6 | Electric turnout, 186 mm, R718 15° | 20-202 left, 20-203 right | 1 | Common |
| #4 | Electric turnout, 126 mm, R481 15° | 20-220 left, 20-221 right | 1 | Common |

All dimensions are Kato's published ones; the #4 turnout's 126 mm straight route is worked out from Kato's track-centre plans. Prices are from UK shops in 2025–26 and the rarity tiers are a rough guide. Check part numbers, pack sizes and prices with your shop before ordering.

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
- `js/autojoin.js`: the Join search
- `js/scenery.js`: the scenery mock-ups
- `js/train.js`: the scale train and walking along the track
- `js/i18n.js`: English and Japanese text
- `js/app.js`: the canvas, touch input and panels

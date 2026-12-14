<p align="center">
  <img src="docs/stairflow-banner.svg" alt="StairFlow — Lay out / Estimate / Fabricate" width="100%">
</p>

<p align="center">
  <img alt="Go" src="https://img.shields.io/badge/Go-1.22%2B-00ADD8?style=flat-square&amp;logo=go&amp;logoColor=white">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-3D-333333?style=flat-square&amp;logo=threedotjs">
  <img alt="Local first" src="https://img.shields.io/badge/Local-first-ef762d?style=flat-square">
  <img alt="Version" src="https://img.shields.io/badge/version-1.0.0-e0592a?style=flat-square">
  <img alt="Testing" src="https://img.shields.io/badge/tests-36%20%2B%201000--run%20fuzz-526d82?style=flat-square">
  <a href="https://meistro57.github.io/StairFlow/"><img alt="Live demo" src="https://img.shields.io/badge/live%20demo-open-2d7a4b?style=flat-square"></a>
</p>

<p align="center"><strong>Floor to floor in, priced steel stair out.</strong></p>

<p align="center"><a href="https://meistro57.github.io/StairFlow/"><strong>▶ Try the live demo</strong></a> — runs in your browser; bids save on your machine only.</p>

# StairFlow Estimator

**Lay out steel stairs in 3D and price them — the sister app to [RailFlow](https://github.com/meistro57/RailFlow).**

Type the floor-to-floor height, pick the layout, and StairFlow:

- solves the risers to the code;
- builds the stringers, treads, landings and rails live in 3D;
- screens the stair against IBC, IRC or OSHA;
- gives you a priced bill of materials, shop and field hours, a cut list, and a customer proposal you can print to PDF.

Runs on your own machine or your shop's network. No cloud, no subscription, no data leaving the building.

---

## What It Is

Same three panes as RailFlow:

| Left | Center | Right |
|---|---|---|
| An 8-step questionnaire | Live 3D, plan, elevation, or 3D + drawing side by side | The running price, materials, cut list and code check |

Every answer rebuilds the stair and the price. Change 12'-0" to 13'-4" and the riser count, stringer lengths, landing elevation, posts, pickets and total all move together.

## What It Builds

| | |
|---|---|
| **Layouts** | Straight run · straight + landing · L (left / right) · U / switchback · multi-story stair tower · arrival at a slab (floor opening, floor edge or nothing above) or a steel platform |
| **Stringers** | C or MC channel (AISC weights), plate, or HSS monostringer with tread arms — real plumb and level cuts |
| **Treads** | Concrete-filled pans (10 / 12 / 14 ga, fill depth, cast abrasive nosings) · 19-W-4 bar grating · diamond plate · steel plate — open or closed risers |
| **Landings** | Channel perimeter + joists, pan / grating / diamond-plate deck, posts to the level below (stacked through towers), hanger rods, wall clips or building steel |
| **Rails** | Pickets · rake-parallel bars · cable · mesh · top + mid rail; posts side-mounted on the stringers or on the treads; wall rails with wall material selected for the bracket fasteners; IBC extensions; continuous inside rail at switchbacks; guard around the floor opening |
| **Walls** | Open, wall left / right / both, or a shaft — wall sides get wall rails instead of guards |

## Quick Start

Just looking? Open the **[live demo](https://meistro57.github.io/StairFlow/)**. It's the full app with nothing to install, and bids save in that browser. To share bids across the shop, run it locally:

Two ways to run it. Both serve the app from the repo root and pick the next free port if **8091** is taken. RailFlow uses 8090, so both apps can run on the same machine.

| | Shop server (Go) | Static (Python) |
|---|---|---|
| Needs | Go 1.22+ to build once | Python 3.7+ |
| Bids & library | Shared by everyone on the LAN, saved as JSON in `data/` | Saved in each browser |
| Start | `run.bat` / `./run.sh` with Go installed | `python serve.py` (or `run.bat` / `./run.sh` without Go) |

### Windows

```bat
run.bat
```

With Go installed, `run.bat` builds **`stairflow.exe`** and starts it. Without Go, it falls back to `serve.py`. Open **http://localhost:8091**. Other machines on the network use the LAN address it prints.

### WSL / Linux / Mac

```bash
./run.sh                           # Go installed: builds + runs the shop server
STAIRFLOW_STATIC=1 ./run.sh        # force the static Python server
go build -o stairflow . && ./stairflow   # by hand
python3 serve.py --host 0.0.0.0    # static, shared on the LAN
```

### Server options

```bash
stairflow -addr :9001                 # pick the port
stairflow -addr 127.0.0.1:8091        # this machine only
stairflow -data D:\StairFlowData      # keep bids somewhere else (a backed-up drive)
stairflow -dev                        # serve the app files from disk — edit JS without rebuilding
```

> Double-clicking `index.html` won't work, because browsers block the app's modules from `file://`. Use one of the servers above.

---

## Using It

### The eight steps

| # | Step | What you answer |
|---|---|---|
| 1 | **Project** | Job info; code basis (IBC 2021 / IRC 2021 / OSHA 1910 / custom); occupant load under 50; not open to the public |
| 2 | **Layout** | Straight, in-line landing, L, U, tower; turn direction; walls; floor opening, floor edge, nothing above or a platform at the top |
| 3 | **Rise & run** | Floor to floor, stories, risers (solve or set), tread, nosing, width, well gap, landing depths, floor opening when there is one |
| 4 | **Stringers** | Channel / plate / mono and size; top of stringer above nosings; tread type and options — each card prices this stair with that tread |
| 5 | **Landings** | Frame, joists and spacing, deck, support and post size |
| 6 | **Rails** | Guard style, heights, post mount and spacing, members, handrail sides, wall rails, wall material for bracket fasteners, extensions, opening guard when there is one |
| 7 | **Connect** | Stringer base / top / landing connections, finish and color, preferred maker and per-part overrides |
| 8 | **Review** | Markups for this bid, tread alternates, proposal text, cut list, BOM |

### The views

- **3D:** drag to orbit, right-drag to pan, scroll to zoom. *Iso / Front / Side / Top* snap the camera. Click a flight or landing to select it; double-click a stringer, tread, rail or landing to jump to the step that edits it.
- **Plan:** flights with nosing lines and UP arrows, landings with elevations, guards, posts, handrails, walls, and the floor opening above when there is one. Towers show the typical story.
- **Elevation:** the stair unfolded along the walking line. It shows the tread and riser profile, the stringer profiles with their lengths, the guard and handrail lines, landings and floors, `nR @ r` and `nT @ g` dims, and angles. Straight stairs under a slab also show the 80" headroom line and where the opening starts.
- **Plan and Elevation are paper drawings:** white paper, black lines and black dimensions, independent of the app's dark or light theme.
- **Site** toggles floors, slabs and walls. **Dims** toggles labels. **Canvas** sets the 3D background color; **Auto** returns it to the page theme.

### The estimate panel

- **Breakdown:** material, finish, labor by trade with the hour drivers, delivery and other costs, markups. KPIs are **$ per riser**, tons and hours.
- **Materials:** stock pieces to buy, sheet and plate, connection plates, purchased parts, counts.
- **Cut list:** overall piece lengths for ordering and nesting — stringers, landing frame, joists and posts.
- **Code:** every screening check, grouped.

---

## Setting Up Your Prices (do this first)

1. **Libraries › Parts catalog.** Grating treads, abrasive nosings, anchors, bolts, rail hardware and cable ship as placeholders. Type over them or import a CSV (`mfr, role, partNo, name, unit, price`).
2. **Libraries › Labor & rates.** Shop / field / drafting rates, crew size, $/lb by family, production hours, delivery, equipment per crew-day, engineering and permit allowances.
3. **Settings › Private shop data.** Import your shop pack or steel shapes database. **A RailFlow shop pack imports as-is**: company, branding, labor, finishes, markups and $/lb carry over. See [`docs/PRIVATE_DATA.md`](docs/PRIVATE_DATA.md).

## How the Price Is Built

```
Stock steel   = pieces to buy × stock length × lb/ft × $/lb (by family, or $/ft override)
Sheet & plate = sq ft × psf × $/lb × (1 + waste)       pans, risers, diamond plate, landing pans
Plates        = plate weight × plate $/lb × (1 + waste) clips, shoes, bases, caps, tread arms
Parts         = qty × unit price                       grating, nosings, anchors, bolts, brackets…
Finish        = max(minimum, lb × weight factor × $/lb + sq ft × $/sq ft)   (grating bought galvanized)

Shop hours    = stringers + stringer ends + treads (by type) + separate risers + mono arms
              + landings + landing sq ft (by deck) + landing posts
              + guard LF × style rate (× raked factor on stairs) + rail posts + handrail LF + brackets + extensions
Field hours   = flights + landings + loose treads + landing posts + anchors + guard LF + handrail LF + brackets
              + hoisting per story above the first
Drafting      = base + per flight + per landing + per LF of rail
Other         = consumables + delivery + trips + equipment × crew-days + concrete (if by us) + allowances
Total         = material + finish + markup + tax + labor + overhead + other, + contingency, + profit
```

## Code Screening — what it is and isn't

| | IBC 2021 | IRC 2021 | OSHA 1910 |
|---|---|---|---|
| Riser | 4" – 7" | ≤ 7-3/4" | 6" – 7-1/2" |
| Tread | ≥ 11" | ≥ 10" (nosing 3/4"–1-1/4" under 11") | ≥ 9-1/2" |
| Width | 44" (36" under 50 occupants) | 36" | 22" |
| Headroom | 80" | 80" | 80" |
| Rise per flight | 12'-0" | 12'-7" | — |
| Landing depth | ≥ width (≤ 48" needed on straight runs) | ≥ 36" | ≥ 30" and ≥ width |
| Handrails | both sides, 34"–38", extensions | one side at 4+ risers, 34"–38" | by width, 30"–38" |
| Guards | 42", 4" sphere (4-3/8" from 36" up), 6" triangle | 36" / 34" on stairs, 4-3/8" on stairs | 42", midrail |
| Open risers | 4" sphere unless not on an accessible route | 4" sphere above 30" rise | allowed |
| Angle | — | — | 30° – 50° |

**What the screen checks:**
- Headroom, sampled along each flight against the upper slab and any flight or landing overhead. For straight runs it also gives the floor opening needed.
- Stringers as simple spans on the horizontal projection: live load plus treads, concrete and self-weight, with bending at 0.6Fy and deflection at L/360.
- The landing perimeter frame under uniform load.

**It isn't** an engineered design. It doesn't check connections, anchorage, supporting structure, header reactions, monostringer torsion, vibration or concentrated loads. Many jurisdictions amend these codes. Chicago, for one, writes its own. Use **Custom** for local values. The AHJ and the engineer of record (or delegated design) have the final word.

## Data & Storage

| Running as | Bids & library saved in | In git? |
|---|---|---|
| Go shop server | `data/projects/*.json`, `data/library.json` (one `.bak` kept per file) | no |
| Static server / GitHub Pages | this browser's local storage | no |

Use **File › Export bid** to move a bid between machines. **Libraries › Backup** does the same for the library.

## Architecture

```
index.html, css/, fonts/, vendor/three/     the static app (all GitHub Pages serves)
vendor/flowcore/ FlowCore web part (util, dialogs, form kit, UI icons) — synced, don't edit here
js/
  stair.js       solver + layout: risers, flights, landings, walls, opening, context
  geometry.js    3D members, stringer profiles, BOM, cut list, rails, labor drivers
  codecheck.js   IBC / IRC / OSHA screening + headroom
  estimate.js    BOM → priced estimate, tread alternates
  viewer3d.js    Three.js: instanced members, extruded stringers, picking, snapshots
  draw2d.js      plan + unfolded elevation (SVG), proposal exports
  data/          sections (AISC channels, HSS, pipe, plate, angle, bar), rates & code bases,
                 parts catalog, private shop-data import
  ui/            wizard, summary, libraries, settings, proposal, icons (forms + dialogs are FlowCore shims)
main.go          optional shop server config (the server is FlowCore's flowserver)
serve.py         static server config (FlowCore's flowserve.py; pins MIME types, Windows-safe)
tools/flowcore/  FlowCore servers — synced, never served, don't edit here
test/            node --test: solver, layouts, estimate, code checks, shop import, 1,000-stair fuzz
```

Shared with RailFlow through [FlowCore](https://github.com/meistro57/FlowCore): the feet-inch helpers, dialogs, the form kit, the UI icons, `serve.py` and the shop server. Fix those in FlowCore and run its `sync.sh` into this repo; `test/flowcore.test.mjs` fails if the synced copy is edited here. Still copied from RailFlow and due to move into FlowCore next: storage, the instanced 3D renderer, settings and branding, shop-data import, and versioning.

## GitHub Pages (optional)

The app is static and lives at the repo root, so Pages can serve it straight from `main` with no workflow. Go to **Settings › Pages › Build and deployment**, set **Source: Deploy from a branch**, and pick **Branch: `main` / `(root)`**. Every push to `main` then redeploys `https://meistro57.github.io/StairFlow/` within a minute or two. `.nojekyll` makes Pages serve the files as they are.

On the hosted page, bids save in the visitor's browser; the shared shop server only runs locally. If you'd rather publish only the web root (`index.html CHANGELOG.md css js vendor fonts`), use the Actions workflow in [`docs/deploy-pages.yml.example`](docs/deploy-pages.yml.example) instead.

## Your shop's data stays private

The repo ships structure and templates only. Real prices, shapes databases, shop packs and logos are imported on the shop's machines and saved outside git (`private/`, `*.private.json` and `data/` are ignored). See [`docs/PRIVATE_DATA.md`](docs/PRIVATE_DATA.md).

## Versioning

`js/version.js` is the single version. It shows in the header next to **Issues** and in Help › About; click the header badge to read `CHANGELOG.md` in the app. `package.json` and `main.go` must match it, and `CHANGELOG.md` needs an entry; `test/version.test.mjs` fails if they drift.

## Tests

```bash
npm test          # or: node --test test/*.test.mjs   (Node 18+, no dependencies)
go vet ./... && go build .
```

## Honest Limits

- Straight flights only: no winders, spirals or curved stairs (yet).
- One stair width for every flight. The inside switchback handrail steps one riser at the landing (no offset-flight option yet).
- Grating treads come in fixed depths by bearing-bar count, so confirm the nearest stock depth with the supplier.
- Purchased-part prices are placeholders until you load yours.

## Roadmap

- Winders and quarter-space landings with winders
- Ship ladders and alternating-tread devices (OSHA / IBC 1011.15–16)
- Per-flight overrides (width, tread type), multiple stairs per bid
- Embed plate schedules and stringer shop-drawing sketches
- Share the RailFlow railing engine for glass and ornamental guards on feature stairs

## License

MIT — see [LICENSE](LICENSE). Three.js (MIT) and Barlow fonts (OFL) are vendored.

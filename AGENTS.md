# AGENTS.md

StairFlow is a local-first steel-stair layout and estimating app. A static web app (plain ES modules, no bundler) sits at the repo root; an optional Go binary embeds it and adds a shared bid/library API; a Python script serves the same files when Go is unavailable.

## Commands

| Task | Command |
|---|---|
| Run every test | `npm test` (runs `node --test test/*.test.mjs`) |
| Run one test file | `node --test test/stair.test.mjs` |
| Static server (browser-safe modules) | `python3 serve.py` or `npm run serve` |
| Go shop server | `go run .` / `./run.sh` |
| Build the single binary | `go build -o stairflow .` |
| Serve edited JS without rebuilding | `./stairflow -dev` |
| Force static mode via run script | `STAIRFLOW_STATIC=1 ./run.sh` |
| Go checks | `go vet ./... && go build .` |

Requirements: Node 18+ for tests (no npm dependencies), Go 1.22+ for the shop server, Python 3.7+ for the static server. Ports start at **8091** and walk forward to the next free port. See `README.md` for Windows `run.bat` behavior.

Never open `index.html` from `file://`; browsers block the app's ES modules there. Use one of the servers.

## Architecture and data flow

The app is one reactive pipeline. `js/main.js` calls, in order:

```
store.project + store.lib
  -> resolveStair()   js/stair.js       layout: risers, flights, landings, walls, opening, site context
  -> buildModel()     js/geometry.js    members, solids, panels, BOM bins, cut list, counts, guard/handrail LF
  -> estimate()       js/estimate.js    priced stock/plates/sheets/parts/labor/finish/markups
  -> codeCheck()      js/codecheck.js   array of { level, title, detail, group }
  -> Viewer3D.update(), View2D.update(), SummaryPanel.render(), Wizard.afterModel()
```

`app.layout`, `app.model`, `app.est`, and `app.checks` are the canonical results (exposed as `window.stairflow` for console debugging). `recompute()` runs synchronously; `schedule()` coalesces store events into one `requestAnimationFrame` and autosaves unless the change was a library edit.

The store (`createStore` in `js/state.js`) emits `project`, `load`, `history`, or `library` and keeps JSON-snapshot undo/redo. Use `store.set(path, value, { coalesce })` for field edits (rapid typing coalesces into one undo step) and `store.mutate(fn)` for multi-field changes.

### Module map

| Path | Responsibility |
|---|---|
| `js/stair.js` | Code-basis resolution, riser solving, flight/landing chain layout, walls, floor opening, site boxes. Pure, no DOM. |
| `js/geometry.js` | Fabrication model: stringer profiles with plumb/level cuts, treads, landing frames, guards, posts, handrails, purchased-part counts, cut list. Pure. |
| `js/estimate.js` | BOM to money. Also exports `resolvePart`, `runAll`, `compareTreads`. Pure. |
| `js/codecheck.js` | IBC/IRC/OSHA/custom screening and headroom. Pure. |
| `js/state.js` | Constants (`CONFIGS`, `TREADS`, `STRINGERS`, `GUARD_STYLES`, `FINISH_COLORS`), defaults, project/library normalization, undo/redo store. |
| `js/storage.js` | One API over the Go server (`api/...`) or `localStorage`; probes `api/health` to choose. |
| `js/viewer3d.js` | Three.js scene, instanced members, extruded stringers, picking, camera presets, PNG snapshot. |
| `js/draw2d.js` | SVG plan and unfolded elevation, pan/zoom, dimensions, selection. |
| `js/data/sections.js` | AISC-like section table plus geometry helpers (`weightPerFt`, `Sx`, `IxOf`, `screenable`). |
| `js/data/rates.js` | Labor/production/material/finish/markup defaults and `CODE_BASES`. |
| `js/data/catalog.js` | Purchased-parts catalog keyed by `ROLES`; prices are placeholders. |
| `js/data/shopImport.js` | Detect and apply shop packs, RailFlow packs, steel shapes databases, library backups. Pure. |
| `js/ui/` | Wizard steps, summary, libraries, settings, proposal, icons. `forms.js` and `dialogs.js` are FlowCore shims; `icon()` is re-exported from FlowCore's glyphs. |
| `js/util.js` | FlowCore shim: length parsing/formatting, money, ids, `setPath`/`getPath`, escaping. |
| `main.go` | Optional server config: embed set, port, served roots. The server is FlowCore's `tools/flowcore/flowserver`. |
| `serve.py` | Static server config. The server is FlowCore's `tools/flowcore/flowserve.py` (pinned MIME types, app-root allowlist). |
| `vendor/flowcore/`, `tools/flowcore/` | FlowCore 0.1.0, synced by FlowCore's `sync.sh`. Never edit here — fix FlowCore and re-sync; `test/flowcore.test.mjs` checks the copy against its manifest. |

## Units and coordinate conventions

- **Everything internal is inches.** `ftIn()`, `inch()`, `money()`, and `num()` are display-only. `parseLen()` accepts the loose shop forms documented in its tests.
- Plan coordinates are `[x, y]`; elevation is `z`. Flight 1 runs up `+x`. A flight has `O` (origin), `u` (direction), `v` (left), and `fpt(F, s, lat)` gives a plan point at station `s`.
- `nosingZ(F, s)` is the nosing-line elevation. `F.run = F.t * F.g`; `F.z1` must equal the next floor/landing elevation.
- `bf` is one stringer's width outside the clear tread width; `Wo = W + 2*bf`.
- Stair layout is deliberately limited to straight flights, L, U, and towers. Do not add winders/spirals without broad changes in `stair.js`, geometry, drawing, and checks.

## Data model

`project` is a plain object seeded by `newProject(lib, config)` in `js/state.js`. `library` is `{ version, company, report, sections, catalog, rates }` seeded by `defaultLibrary()`.

Key conventions:

- **Defaults live in `js/state.js`.** Adding a project field means adding it to `defaultLayout()`/`newProject()` (and nested defaults). `normalizeProject()` deep-merges saved/imported bids onto the current defaults, so old bids must continue to load.
- **Libraries are normalized too.** `normalizeLibrary()` adds new default sections and fills missing rate keys; it deliberately never deletes user data.
- **Sections are referenced by string key** (`project.stringer.section`, `landing.frame`, `rails.post`, etc.). `buildModel()`'s `need()` returns a fallback section and records any missing key in `model.missing`; it does not throw.
- **Code basis** is resolved by `codeBasis(project)` from `CODE_BASES`; basis `CUSTOM` spreads `project.code.custom` over the IBC defaults.
- **Model aggregates** (`model.bom.linear/plates/sheet/parts`, `model.counts`, `model.lf`, `model.cut`) are the contract between geometry, estimate, proposal, and UI. Add to the aggregate in `geometry.js` rather than computing costs in `estimate.js`.
- **Catalog roles** are the stable purchase-part keys used by geometry (`addPart`) and priced by `estimate.js` via `resolvePart`. Per-bid overrides are `project.parts[role]`.
- **Money is not stored in the project.** It is recomputed from the project + library every time, so rate changes flow through existing bids.

## Code-style conventions

- One ES module per concern; every source file starts with a `// filename: ...` header comment describing its job.
- Pure calculation modules (`stair.js`, `geometry.js`, `estimate.js`, `codecheck.js`, `data/shopImport.js`) must not touch the DOM so Node can import them directly.
- JavaScript uses single quotes, semicolons, 2-space indentation, and small helper functions at the top of each module.
- Go is ordinary `gofmt`-style code with all server state under `data/`; writes are atomic (temp file + rename) and keep one `.bak`.
- CSS is one file, `css/app.css`, driven by custom properties and `light-dark()`; reuse tokens instead of hard-coded colors.
- `index.html` declares an import map for `three` and `three/addons/`; vendor Three.js lives in `vendor/three/`.

## Testing

- Runner: Node's built-in `node:test` with `node:assert/strict`; no Jest/Vitest.
- Tests build state with `defaultLibrary()` + `newProject(lib, config)` and exercise pure functions directly.
- `test/fuzz.test.mjs` runs 1,000 random stairs across every layout/option and asserts no throw, finite money/weight/member coordinates, and non-empty code checks. Geometry changes that produce `NaN`, `Infinity`, or a zero/negative total will fail here.
- `test/version.test.mjs` enforces that `js/version.js`, `package.json`, `main.go` (`const version`), and `CHANGELOG.md` all name the same version.
- There are no DOM/component tests; browser behavior must be verified by serving the app.

## Releasing and versioning

`js/version.js` is the source of truth. To release, bump `VERSION` there, bump `package.json` and `main.go`, add a `## [X.Y.Z]` entry to `CHANGELOG.md`, then tag `vX.Y.Z`. The version test fails otherwise. Semantic rules: PATCH = fixes, MINOR = features that keep saved bids/libraries loading, MAJOR = price or file-format breaks.

## Server behavior (non-obvious)

- The Go binary embeds `index.html css js vendor fonts CHANGELOG.md` at build time. After editing JS/CSS, rebuild or run with `-dev`; otherwise the binary serves the old embedded copy.
- The header version button fetches `CHANGELOG.md` at runtime. Keep it in the Go embed set, `Roots` in `main.go` / `roots` in `serve.py`, and the Pages workflow, or the dialog shows a load error.
- Both `main.go`'s `Roots` and `serve.py`'s `roots` whitelist served paths (plus the `//go:embed` line). A new top-level asset directory needs entries in all three, or it will 404. `tools/` is deliberately in none of them.
- API routes are `GET /api/health`, `GET|PUT|DELETE /api/projects/{id}`, `GET /api/projects`, `GET|PUT /api/library`. Browser code uses relative paths (`api/...`), so it works from the root or a subpath.
- Server data is `data/projects/<id>.json`, `data/library.json`, and `data/trash/` for deletes; one `.bak` per file. `data/`, `private/`, `*.private.json`, `*shop-pack*.json`, and similar files are git-ignored.
- If `api/health` does not answer within 1.2 s, `storage.js` silently uses browser `localStorage` (`sf.index`, `sf.p.<id>`, `sf.library`).

## Gotchas

- **Do not commit shop data.** Real prices, shapes databases, shop packs and logos belong in `private/` or outside the repo; only templates under `templates/` are tracked.
- Changing a saved bid's price or file shape is a MAJOR version change. Adding optional fields is normal; keep `normalizeProject`/`normalizeLibrary` backward compatible.
- `codeCheck` is a screening tool, not engineering. Keep that distinction in UI copy and docs; connections, anchorage, supporting structure, vibration, and torsion are intentionally out of scope.
- The floor opening is computed only for an in-line stair under a slab with `topCondition: 'opening'` (`stair.js`); other layouts produce a plan opening without a headroom-derived length. `edge` and `none` suppress the top opening and its guard.
- `model.treadThickness`, `model.flightData`, `model.landingData`, and `model.hr` are consumed by code checks and proposal text. Renaming or removing them breaks more than the 3D view.
- The default IBC screen is expected to pass for the default `landing`, `l`, `u`, and `tower` projects; `estimate.test.mjs` asserts this. If a geometry change introduces a default failure, that is a regression, not just a test update.
- `npm test` is the whole suite, including the fuzz run; it takes noticeably longer than a single file.
- Optional GitHub Pages workflow is only an example at `docs/deploy-pages.yml.example`; there is no active CI configuration in the repo.
- Pickable 3D members must carry `tag: { el, kind }`; `kind` is `stringer`, `tread`, `landing`, or `rail`. `app.editMember` maps those kinds to wizard steps, so a new pickable member without both fields will not answer double-click.
- The 3D canvas color is a per-browser pref (`sf.canvas`); `null` means follow the page theme. `Viewer3D.setTheme()` must keep honoring `canvasColor` when the theme changes.
- The Libraries › Sections select-all checkbox toggles every section matching the current filter, not only the first 400 rendered rows.
- `layout.topArrival` chooses a slab or steel platform; `layout.topCondition` (`opening`, `edge`, `none`) chooses what is above a slab arrival. `resolveStair` derives `topOpen`; geometry and code checks read that, not `topCondition` directly.
- Plan and elevation use a fixed paper palette in `draw2d.js` (white sheet, black lines) so they do not follow the app theme. Keep the on-screen CSS and the SVG export palette in sync.
- Wall bracket fasteners use the separate `wallAnchor` catalog role, filtered by `layout.wallMaterial`; do not reuse the concrete `anchor` role for wall brackets.
- `Viewer3D` keeps the ground and grid just below the slab top (`SURFACE_Y`, `GRID_Y`) so the site plane does not clip the base slab.

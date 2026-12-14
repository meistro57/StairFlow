# Changelog

All notable changes to StairFlow. Versions follow [semantic versioning](https://semver.org/):
**patch** = fixes, **minor** = new features that keep saved bids and libraries loading,
**major** = anything that changes a saved bid's price or breaks a saved file.
The version shows in the app header next to **Issues**.

## [Unreleased]

### Changed
- StairFlow now runs on **FlowCore 0.1.0**, the shared base for the Flow apps (RailFlow, StairFlow, TrackFlow, RadiiFlow). The feet-inch helpers, dialogs, form kit, UI icons, `serve.py` and the Go shop server come from `vendor/flowcore/` and `tools/flowcore/`, so a fix made once reaches every app. Nothing changes for estimators: same screens, same prices, same saved bids, same ports.

## [1.4.0] — 2026-12-03

### Added
- The header version badge opens the in-app changelog dialog instead of linking to GitHub.

## [1.3.0] — 2026-12-03

### Added
- Wall material selection for wall-mounted handrails; wall bracket fasteners filter to the selected wall material.

### Fixed
- Dropped the 3D ground plane an inch so it no longer clips the base slab.

## [1.2.0] — 2026-12-03

### Added
- Top-of-stair conditions: a floor opening, a floor edge with no opening, nothing above, or a steel platform.

### Changed
- Plan and elevation render as paper drawings with black lines, independent of the app theme.

## [1.1.0] — 2026-12-03

### Added
- Double-click a stringer, tread, rail or landing in 3D to jump to the wizard step that edits it.
- Canvas color swatch in the 3D toolbar, with **Auto** to return to the page theme.
- Select-all checkbox in Libraries › Sections that follows the active profile, use and search filters.

## [1.0.0] — 2026-12-03

First release. StairFlow is RailFlow's sister app for steel stairs. It runs on the same shell: the static web app, the optional Go shop server, bid storage, forms, settings and branding, private shop-data import, versioning and the test harness.

### Added
- **Stair solver.** Floor-to-floor rise → risers sized to the code maximum (or a set count) → treads, runs, angle and 2R+T. Odd riser counts go to the first flight, or set the split yourself.
- **Layouts:** straight run, straight + landing, L (left or right), U / switchback, and multi-story stair towers. Towers alternate odd splits story to story, so the mid landings stack and the shaft stays square. The top of the stair arrives at a slab or a steel platform. Walls: left, right, both, or outer / shaft. Wall sides get wall rails instead of guards.
- **Stringers:** C and MC channel (AISC weights), plate, or an HSS monostringer with tread arms. Profiles have real plumb and level cuts, and the overall length goes on the cut list.
- **Treads:** concrete-filled pans (gauge, fill depth, cast abrasive nosings, concrete by us or by others), 19-W-4 bar grating (bolted, bought galvanized), diamond plate, or steel plate. Risers are open or closed.
- **Landings:** channel perimeter frame and joists, with a pan, grating or diamond-plate deck. Support is posts to the level below (stacked through towers), hanger rods, wall clips or building steel.
- **Rails:** pickets, rake-parallel bars, cable, mesh, or top + mid rail. Posts are side-mounted on the stringers or set on the treads. Code-driven handrail sides with IBC extensions, wall rails on brackets, a continuous inside rail at switchbacks, and a guard around the floor opening.
- **Code screening** for IBC 2021, IRC 2021, OSHA 1910 Subpart D, or custom values:
  - riser and tread limits, nosing, open risers, stair angle and width;
  - headroom against the slab and the flights and landings overhead, with the floor opening needed for it;
  - rise per flight and landing depth;
  - handrail sides, height, grip and extensions;
  - guard height, openings, and the gap at the bottom of the guard;
  - simple-span stringer and landing-frame screens.
- **Views:** live 3D, a plan, and an elevation unfolded along the walking line, with riser / tread dims, stringer profiles and stringer lengths.
- **Estimate:**
  - stock bought in full lengths, sheet and floor plate, connection plates, purchased parts and finish;
  - shop, field, drafting and measure hours;
  - delivery, equipment, concrete and allowances, then markups.
  - The panel shows $ per riser and per vertical foot, and each tread card prices this same stair with that tread. Tread alternates go on the proposal.
- **Cut list** (CSV), **BOM** (CSV), and a **proposal** with the 3D view, plan and elevation.
- **Private shop data:** StairFlow shop packs, RailFlow shop packs (company, branding, labor, finishes, markups and $/lb carry over), and the same steel shapes database RailFlow reads. Channels are matched to the AISC table, and stair-size tube, pipe, plate, angle and bar come in with the supplier's lb/ft.
- Default port **8091**, so StairFlow and RailFlow (8090) can run on the same shop PC.

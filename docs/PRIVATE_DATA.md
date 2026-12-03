# Private shop data

StairFlow is public. A shop's numbers are not. The repo ships **structure and templates**. Each shop's real data is **imported** on its own machines and saved outside git.

## Where it lives

| Running StairFlow as | Saved in | In git? |
|---|---|---|
| Static page or GitHub Pages | this browser's local storage | no |
| Go shop server (`stairflow`) | `data/library.json` next to the server | no (`/data/` is ignored) |

Keep source files in `private/` inside your clone, or anywhere outside it. Everything in `private/` except its README is git-ignored. So are `*.private.json`, `*shop-pack*.json`, price books, shapes databases and handoff bundles. See `.gitignore`.

## What you can import

Use **File › Settings & branding › Private shop data › Import a file…**. StairFlow works out what the file is and shows a preview before anything changes. An import never deletes anything.

1. **StairFlow shop pack** (`"stairflow": "shop-pack"`). This covers company details, logo, report look, rate overrides, sections and parts. Start from [`templates/shop-pack.example.json`](../templates/shop-pack.example.json). Every block is optional, and keys starting with `_` are comments.
2. **RailFlow shop pack** (`"railflow": "shop-pack"`). You can import the same file you use in RailFlow.
   - Carried over: company details, branding (except a railing proposal title), labor rates, finishes, markups, the carbon-steel $/lb, and family $/lb. RailFlow's *tube & pipe* rate becomes *tube*, and *angle & bar* becomes *structural*.
   - Carried over when they're priced: wall brackets, post brackets, returns, caps, anchors and cable parts.
   - Left alone: railing-only parts, railing sections, production hours and clarifications.
3. **Steel shapes database.** This is the same array RailFlow reads: `{ id, fam, mat, desig, grade, size1, size2, thick, plf, std, src, nps?, sched?, cat? }`.
   - Carbon steel only.
   - **Channels** (`C…` / `MC…`) are matched to the AISC table for their dimensions and keep the supplier's `plf`. A channel that isn't in the table is skipped and the preview says why.
   - **Rect / square tube** comes in for stringers, landing posts or rail posts by size. **Pipe** comes in for handrails, rails or posts. **Flat** 10"+ wide at 3/8"+ becomes a plate stringer, and small flats become pickets and bars. **Angle** comes in for clips, joists or frames. **Bar** comes in for pickets.
   - Stock length comes from `std`: 40 ft for channel and big HSS, 24 ft for small HSS, 21 ft for pipe, 20 ft for the rest.
   - Large imports can be added *hidden*. Pick the sizes you stock in Libraries › Sections.
   - Example rows: [`templates/steel-db.example.json`](../templates/steel-db.example.json).
4. **StairFlow library backup.** This is the same file as Libraries › Backup.

**Export** in that tab saves your shop as one pack, `<shop>-shop-pack.private.json`. It includes company, logo, branding, changed rates, custom and imported sections, and priced parts. The file name keeps it out of git.

## Pricing method (Settings › Pricing method)

- **$/lb** for structural and rail steel, plate, pan sheet and diamond plate. You can also set **$/lb by family**, split between HSS & pipe and channel, angle, plate & bar. Leave a family blank to use the main rate.
- **Sales tax on material only.** Labor isn't taxed.
- **Bid markups.** For example, material at cost × 1.30 is a 30% markup. Set labor overhead to 0% when the shop rate is already a sell rate.
- **Galvanizing:** `max(minimum, weight × billing factor × rate)`. Grating treads and panels are bought galvanized and aren't in the finish weight.
- **Customer price format:** one lump sum, or subtotal, sales tax and total. Proposals never show line prices or labor unless "Price breakdown" is ticked.

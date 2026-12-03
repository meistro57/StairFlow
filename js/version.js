// filename: js/version.js
// The single app version. Semantic versioning: MAJOR.MINOR.PATCH.
//   PATCH — bug fixes, no data or price changes for existing bids
//   MINOR — new features / catalog sizes; existing bids and libraries still load
//   MAJOR — anything that changes a saved bid's price or breaks a saved file
// package.json, main.go and CHANGELOG.md must match — test/version.test.mjs enforces it.
// To release: bump here + package.json + main.go, add a CHANGELOG entry, tag vX.Y.Z.

export const VERSION = '1.4.0';
export const RELEASE_URL = `https://github.com/meistro57/StairFlow/releases/tag/v${VERSION}`;

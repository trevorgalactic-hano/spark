# How to Add a Sound Kit to Spark

Adding a new downloadable Sound Kit to Spark requires **no JavaScript code changes** — just add a folder under `kits/`, update `kits/manifest.json`, and log every sound in `SOUND-CREDITS.md`.

## Step 1: Create the kit folder
Create `kits/<kit-id>/kit.json` using a unique lowercase kebab-case `<kit-id>` (for example `kits/rock/kit.json`).
Follow `kits/MANIFEST-SCHEMA.md`:
- Include `schemaVersion: "1.0.0"`, `id`, `name`, `category`, `release`, `releaseName`, `version`, `defaultKey`, `defaultTempo`, and `license`.
- Add `instruments[]` (original Web Audio recipes compatible with `galaSparkLab.registerInst`). Use distinct instrument names that do not collide with built-in or other kit names.
- Add `drumKits[]` (original `__sdk2` synthesis recipes covering at least `kick`, `snare`, `clap`, `hat`, `ohat`, `tom`, `crash`, `ride`, `rim`).
- Add `midi` (`drums[]`, `bass[]`, `melodies[]`, `chords[]`) with `defaultKey`, `defaultTempo`, `bars`, and `license`.
- If a kit includes audio sample files, place them inside `kits/<kit-id>/` and reference them with relative paths so they lazy-load only when that kit is downloaded.

## Step 2: Register the kit in `kits/manifest.json`
1. Add a kit summary entry to `kits[]` in `kits/manifest.json` with exact `sizeBytes` (the byte length of `kit.json` plus any assets) and `counts`.
2. If this starts a new release (e.g. Release 2), bump top-level `release` and `releaseName` and add an entry to `releases[]`.
3. Update `updatedAt`.

## Step 3: Record licenses in `SOUND-CREDITS.md`
Every instrument, drum kit, sample, and MIDI loop/progression **must** be either original code synthesis or verified CC0 / royalty-free with commercial use allowed. Add a row for the new kit in `SOUND-CREDITS.md`.

## Step 4: Verify
- Open Spark locally, open **Sound Kits**, filter by release, and click **Preview** and **Download**.
- Confirm the new instruments appear in the Instrument Picker, the new drum kits appear in the Drum Pads kit selector, and MIDI loops preview in project key/tempo and drop onto the selected layer.
- For Desktop Electron, run `cd desktop && npm run bundle:web` — `bundle-web.js` automatically copies `kits/` into `desktop/web/kits/`.

# Spark Sound Kit Library — Manifest & Kit Schema

Owner: Spark Instruments & Sound (Totally New Technologies)
Coordinated with: Spark Audio Engine (`kits/kit-store-engine.js`), Spark Design, Spark QA
Schema Version: `1.0.0`

## 1. Overview & Hosting Model

Sound kits live in the repository under `kits/`, served same-origin from Spark's own host (`https://spark.trevorgalactic.com/kits/` on web, `http://127.0.0.1:<port>/kits/` in the Electron desktop app).

The loader's base URL is configurable via `window.sparkKitLoader.setBaseUrl(url)` (default `"/kits"`), so hosting can move to another origin or CDN later without changing kit files or instrument code. **No third-party or off-site requests are made by default.**

```
kits/
  manifest.json            # Master catalog of releases & downloadable kits
  MANIFEST-SCHEMA.md       # This schema specification
  HOW-TO-ADD-A-KIT.md      # Guide for publishing a new kit
  RELEASES.md              # Multi-release roadmap (Releases 1–3)
  kit-loader.js            # Thin facade (delegates to kits/kit-store-engine.js when present)
  <kit-id>/
    kit.json               # Kit definition (sounds, drumKits, MIDI clips)
    [optional audio files] # Only for future kits with lazy-loaded CC0/royalty-free samples
```

## 2. `kits/manifest.json` Schema (Library)

```json
{
  "schemaVersion": "1.0.0",
  "libraryVersion": "1.0.0",
  "release": 1,
  "releaseName": "Release 1 — Essentials & Galactic",
  "updatedAt": "2026-12-30",
  "releases": [
    {
      "id": "release-1",
      "version": 1,
      "title": "Release 1 — Essentials & Galactic",
      "date": "2026-12-30",
      "status": "available"
    }
  ],
  "kits": [
    {
      "id": "trap",
      "version": "1.0.0",
      "release": 1,
      "releaseName": "Release 1 — Essentials & Galactic",
      "title": "Trap",
      "name": "Trap",
      "category": "Hip-Hop & Trap",
      "description": "Hard-hitting 808s, dark bells, leads, pads, 5 studio trap drum kits, and 28 royalty-free MIDI clips.",
      "defaultKey": "Cm",
      "defaultTempo": 140,
      "path": "trap/kit.json",
      "files": [
        {
          "path": "trap/kit.json",
          "bytes": 18420,
          "sha256": "<64-hex-chars computed at build time>"
        }
      ],
      "totalBytes": 18420,
      "sizeBytes": 18420,
      "license": "Royalty-free for Spark users, original by Spark Instruments & Sound",
      "counts": {
        "instruments": 15,
        "drumKits": 5,
        "midiDrums": 8,
        "midiBass": 6,
        "midiMelodies": 6,
        "midiChords": 8
      },
      "tags": ["trap", "808", "hip-hop"]
    }
  ]
}
```

### Required Library Fields
- `libraryVersion` (semver string), `schemaVersion` (`"1.0.0"`)
- `release` (number, latest available release), `releaseName` (string), `updatedAt` (ISO date)
- `releases[]`: `{ id, version, title, date, status? }`
- `kits[]`:
  - `id` (stable kebab-case string), `version` (semver string), `release` (number), `releaseName` (string), `title` (string)
  - `files[]`: `{ path, bytes, sha256 }` for **every downloadable file including `kit.json`** — computed automatically by a build script, never hand-written.
  - `totalBytes` (number, exact sum of `files[].bytes`)
  - `path` (relative path to `kit.json`), `category`, `description`, `defaultKey`, `defaultTempo`, `license`, `counts`, `tags`

### Optional Kit Inventory
- `inventory`: a lightweight, read-only search summary of the kit's sounds:
  - `inventory.instruments[]`: `{ name, category, type }`, one per melodic instrument, in the same order as the kit's `instruments[]`. `category` is the instrument category (for example `bass`, `keys`, `strings`); `type` is `"synth"` or `"sample"`.
  - `inventory.drumKits[]`: `{ name }`, one per full drum kit, in the same order as the kit's `drumKits[]`.
- All Release 1 entries include it. `scripts/build-release1-kits.js` generates it from the same kit data used to write `kit.json`; do not hand-edit it. It lets the instrument picker and drum kit selector search and list sounds before a kit is downloaded, without fetching kit contents. It contains no audio, synthesis recipes or MIDI, and it does not count toward `totalBytes` (the downloadable kit size).
- Backward compatible: older manifest entries without `inventory` remain valid. The browser then loads kit details when the user expands that kit. Once a kit's contents are loaded, the browser uses those contents. Add this field to new kits when publishing them.

## 3. `kits/<kit-id>/kit.json` Schema

### Sound Entry (`sounds[]`)
Every playable sound (melodic instrument or drum piece) uses this common shape:
```json
{
  "id": "trap-sub-808",
  "name": "Trap Sub 808",
  "kind": "instrument",
  "type": "synth",
  "category": "bass",
  "polyphony": 16,
  "gain": 0,
  "pan": 0,
  "envelope": { "attack": 0.005, "release": 0.42 },
  "recipe": {
    "fam": "bass",
    "waves": [["sine", 0, 0.85], ["triangle", -1200, 0.35]],
    "a": 0.005, "d": 0.38, "s": 0.62, "r": 0.42, "fc": 320, "vib": 0
  },
  "license": "Royalty-free for Spark users, original by Spark Instruments & Sound"
}
```

For drum sounds (`kind: "drum"`), include:
- `drumKitId`, `drumKitName`
- `pad` (e.g. `"kick"`, `"snare"`, `"hat"`, `"ohat"`, `"clap"`, `"tom"`, `"crash"`, `"ride"`, `"rim"`)
- `note` (GM MIDI note number, e.g. `36` kick, `38` snare, `39` clap, `42` closed hat, `46` open hat)
- `chokeGroup` (string, optional — **closed/pedal hat and open hat share `"chokeGroup": "hihat"` in every drum kit**)
- `gain` (dB), `pan` (`-1..1`), optional `polyphony`, optional `envelope: { attack, release }`
- For `type: "synth"`: `recipe` (opaque to `kit-store-engine.js`, rendered by Spark's synth / `__sdk2` drum synthesizer)
- For `type: "sample"`: `zones[]` with optional per-sample fields:
  ```json
  {
    "file": "samples/kick-01.wav",
    "rootNote": 36,
    "keyRange": [36, 36],
    "velRange": [1, 127],
    "rrGroup": 1,
    "loop": { "start": 0, "end": 0 },
    "tune": 0,
    "gain": 0,
    "size": 44100,
    "sha256": "<64-hex-chars>"
  }
  ```

Kit JSON also includes `drumKits[]` grouping the full 15-piece drum kits (`{ id, name, category, genre, bus, vinyl, chokeGroups: { hihat: ["hat", "ohat"] }, pieces, license }`) for fast registration into `galaSparkLab.drumKits`.

### Drum Recipe Fields
Drum kit `pieces` and drum sound `recipe` arrays use the fields read by `spark-drum-kits-v1.js`, the same as Spark's built-in kits. Common fields: `d` (duration in seconds), `p` (peak), optional `dl` (delay in seconds).
- Oscillator: `{ k: "o", w, f0, f1, d, p }`, optional `atk`, `lp`, `hp`, or bandpass `bp` with `bq`.
- Noise: `{ k: "n", ft, ff, d, p }`, optional `q` and `atk`. `ft` is the filter type and `ff` its frequency.
- Metallic: `{ k: "m", fr, hp, d, p }`, where `fr` is an array of oscillator frequencies.
- Kit `bus`: flat `low`, `mid`, `high` EQ gains, `drive` (saturation multiplier; active above 1), `comp`, `bits`, and `room`.

Release 1 kits are version **1.0.1**, which corrects the drum recipe fields from the pre-release 1.0.0 build. The store treats an installed copy of the same version as complete, so the correction needs a new version for devices to receive it. The library still translates 1.0.0 drum data when registering a previously downloaded copy.

### MIDI Clips (`clips[]`)
```json
{
  "id": "trap-drum-01",
  "title": "Midnight Hi-Hat Roll",
  "category": "drum-loop",
  "bpm": 140,
  "key": "C",
  "mode": "minor",
  "meter": [4, 4],
  "lengthBeats": 8,
  "targetSound": "Trap: ATL Midnight",
  "license": "Royalty-free for Spark users, original by Spark Instruments & Sound",
  "notes": [
    { "beat": 0, "durBeats": 0.25, "note": 36, "vel": 120, "row": "kick" }
  ]
}
```
- `category`: `"drum-loop" | "bass" | "chords" | "melody"`
- `bpm`, `key`, `mode`, `meter: [num, den]`, `lengthBeats`, optional `targetSound`
- `notes[]`: `{ beat, durBeats, note, vel, row? }` (or `file` pointing to a relative `.mid` file)

## 4. Project Layer Reference

Layers using a downloaded kit sound store:
```json
"kitRef": {
  "kitId": "trap",
  "kitVersion": "1.0.0",
  "soundId": "trap-sub-808"
}
```
- Existing projects without `kitRef` (built-in sounds) continue working unchanged with zero prompts.
- If `kitId` is not on device, Spark prompts to download it with a Download button.
- If `kitId` is on device with a newer manifest version than `kitVersion`, Spark keeps the project pinned and shows an **Update available** badge.

## 5. Loader Facade (`kits/kit-loader.js`)

`window.sparkKitLoader` is a thin facade that delegates to `window.sparkKitStoreEngine` (`kits/kit-store-engine.js`) when present, and falls back to a minimal built-in IndexedDB store otherwise:
- `getBaseUrl()` / `setBaseUrl(url)`
- `list({ forceRefresh })`
- `isOnDevice(kitId)` / `isOnDeviceSync(kitId)`
- `download(kitId, { onProgress })`
- `load(kitId)`
- `remove(kitId)`
- `listInstalled()`
- `getStorageUsage()`
- `importUserKit(kit)` / `listUserKits()` / `loadUserKit(id)` / `removeUserKit(id)` (device-only user audio kits; never uploaded)

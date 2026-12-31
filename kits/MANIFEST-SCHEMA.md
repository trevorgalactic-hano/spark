# Spark Sound Kit Library — Manifest & Kit Schema

Owner: Spark Instruments & Sound (Totally New Technologies)
Schema Version: `1.0.0`
Branch / Coordination: `instruments-drum-kits` (shared with Spark Audio Engine, Spark Design, Spark QA)

## 1. Overview & Hosting Model

Sound kits live in the repository under `kits/`, served same-origin from Spark's own host (`https://spark.trevorgalactic.com/kits/` on web, `http://127.0.0.1:<port>/kits/` in the Electron desktop app).

The loader's base URL is configurable via `window.sparkKitLoader.setBaseUrl(url)` (default `"/kits"`), so hosting can move to another origin or CDN later without changing kit files or instrument code. **No third-party or off-site requests are made by default.**

```
kits/
  manifest.json            # Master catalog of available releases & kits
  MANIFEST-SCHEMA.md       # This schema specification
  HOW-TO-ADD-A-KIT.md      # Guide for adding a new kit
  RELEASES.md              # Multi-release roadmap (Releases 1–3)
  kit-loader.js            # Small, swappable download/cache/load layer
  <kit-id>/
    kit.json               # Kit definition (instruments, drum kits, MIDI loops & progressions)
    [optional audio files] # Only if a future kit includes lazy-loaded CC0/royalty-free samples
```

## 2. `kits/manifest.json` Schema

```json
{
  "schemaVersion": "1.0.0",
  "release": 1,
  "releaseName": "Release 1 — Essentials & Galactic",
  "updatedAt": "2026-12-30",
  "releases": [
    {
      "release": 1,
      "releaseName": "Release 1 — Essentials & Galactic",
      "status": "available"
    }
  ],
  "kits": [
    {
      "id": "trap",
      "name": "Trap",
      "category": "Hip-Hop & Trap",
      "release": 1,
      "releaseName": "Release 1 — Essentials & Galactic",
      "version": "1.0.0",
      "description": "Hard-hitting 808s, dark bells, leads, pads, and 5 studio trap drum kits plus 28 royalty-free MIDI loops & progressions.",
      "defaultKey": "Cm",
      "defaultTempo": 140,
      "sizeBytes": 18420,
      "path": "trap/kit.json",
      "license": "Royalty-free for Spark users, original by Spark Instruments & Sound",
      "counts": {
        "instruments": 15,
        "drumKits": 5,
        "midiDrums": 8,
        "midiBass": 6,
        "midiMelodies": 6,
        "midiChords": 8
      },
      "tags": ["trap", "808", "hip-hop", "dark"]
    }
  ]
}
```

### Top-level fields (`manifest.json`)
| Field | Type | Required | Description |
|---|---|---|---|
| `schemaVersion` | string | Yes | Semver of this schema (`"1.0.0"`). |
| `release` | number | Yes | Latest available release number (e.g. `1`). |
| `releaseName` | string | Yes | Human-readable label for the latest release. |
| `updatedAt` | string | Yes | ISO date (`YYYY-MM-DD`). |
| `releases` | array | No | Optional list of release objects (`{ release, releaseName, status }`) for UI grouping/filtering. |
| `kits` | array | Yes | Array of kit summary entries (see below). |

### Kit Summary Entry fields (`kits[]`)
| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string | Yes | Unique kebab-case identifier (matches folder name, e.g. `"trap"`). Stable forever once published. |
| `name` | string | Yes | Display name in the Library UI. |
| `category` | string | Yes | Primary genre/category label. |
| `release` | number | Yes | Release number this kit belongs to (`1`, `2`, `3`, ...). |
| `releaseName` | string | Yes | Human-readable release name. |
| `version` | string | Yes | Per-kit semver string (`"1.0.0"`). Incrementing lets the loader detect updates. |
| `description` | string | Yes | Short description shown on the kit card. |
| `defaultKey` | string | Yes | Default musical key (e.g. `"Cm"`, `"Am"`, `"F"`, `"Dm"`). |
| `defaultTempo` | number | Yes | Default BPM (e.g. `140`, `82`, `118`). |
| `sizeBytes` | number | Yes | Byte size of `kit.json` plus any kit assets, shown in the Library UI. |
| `path` | string | Yes | Relative path from the loader base URL to the kit JSON (e.g. `"trap/kit.json"`). |
| `license` | string | Yes | Clear license string (must be original synthesis, CC0, or royalty-free allowing commercial use). |
| `counts` | object | Yes | `{ instruments, drumKits, midiDrums, midiBass, midiMelodies, midiChords }`. |
| `tags` | string[] | No | Optional search/filter tags. |

## 3. `kits/<kit-id>/kit.json` Schema

```json
{
  "schemaVersion": "1.0.0",
  "id": "trap",
  "name": "Trap",
  "category": "Hip-Hop & Trap",
  "release": 1,
  "releaseName": "Release 1 — Essentials & Galactic",
  "version": "1.0.0",
  "defaultKey": "Cm",
  "defaultTempo": 140,
  "license": "Royalty-free for Spark users, original by Spark Instruments & Sound",
  "instruments": [
    {
      "id": "trap-sub-808",
      "name": "Trap Sub 808",
      "category": "bass",
      "fam": "bass",
      "waves": [["sine", 0, 0.85], ["triangle", -1200, 0.35]],
      "a": 0.005,
      "d": 0.38,
      "s": 0.62,
      "r": 0.42,
      "fc": 320,
      "vib": 0,
      "license": "Royalty-free for Spark users, original by Spark Instruments & Sound"
    }
  ],
  "drumKits": [
    {
      "id": "trap-atl-midnight",
      "name": "Trap: ATL Midnight",
      "category": "hiphop",
      "genre": "Trap",
      "license": "Royalty-free for Spark users, original by Spark Instruments & Sound",
      "bus": { "eq": { "low": 4, "mid": -1, "high": 2 }, "drive": 0.28, "comp": 3.5, "room": { "type": "room", "time": 0.35, "mix": 0.08 } },
      "vinyl": false,
      "pieces": {
        "kick": [ { "k": "o", "w": "sine", "f0": 155, "f1": 40, "d": 0.28, "p": 0.9 } ],
        "snare": [],
        "clap": [],
        "hat": [],
        "ohat": [],
        "tom": [],
        "crash": [],
        "ride": [],
        "rim": [],
        "shaker": [],
        "cowbell": [],
        "conga": [],
        "timpani": [],
        "sub808": [],
        "zap": []
      }
    }
  ],
  "midi": {
    "drums": [
      {
        "id": "trap-drum-01",
        "name": "Midnight Hi-Hat Roll",
        "bars": 2,
        "defaultKey": "Cm",
        "defaultTempo": 140,
        "license": "Royalty-free for Spark users, original by Spark Instruments & Sound",
        "hits": [
          { "beat": 0, "row": "kick", "vel": 120 },
          { "beat": 2, "row": "snare", "vel": 116 }
        ]
      }
    ],
    "bass": [
      {
        "id": "trap-bass-01",
        "name": "808 Bounce C Minor",
        "bars": 2,
        "defaultKey": "Cm",
        "defaultTempo": 140,
        "license": "Royalty-free for Spark users, original by Spark Instruments & Sound",
        "notes": [
          { "beat": 0, "midi": 36, "len": 1.5, "vel": 115 }
        ]
      }
    ],
    "melodies": [],
    "chords": []
  }
}
```

### Drum Piece Layer Recipe Format (`pieces.<piece>[]`)
Compatible with `spark-drum-kits-v1.js` (`__sdk2` studio drum synthesizer):
- Oscillator layer: `{ "k": "o", "w": "sine"|"triangle"|"sawtooth"|"square", "f0": Hz, "f1": Hz, "d": sec, "p": peak, "delay"?: sec, "att"?: sec, "f"?: filterType, "ff"?: Hz, "q"?: Q }`
- Noise layer: `{ "k": "n", "d": sec, "p": peak, "f": "bandpass"|"highpass"|"lowpass"|"peaking", "ff": Hz, "q"?: Q, "delay"?: sec, "att"?: sec }`
- Metallic/FM layer: `{ "k": "m", "f0": Hz, "d": sec, "p": peak, "ff"?: Hz, "delay"?: sec }`

Required minimum pieces per drum kit: `kick`, `snare`, `clap`, `hat`, `ohat`, `tom`, `crash`, `ride`, `rim` (plus optional `shaker`, `cowbell`, `conga`, `timpani`, `sub808`, `zap`).

### Melodic Instrument Format (`instruments[]`)
Compatible with `galaSparkLab.registerInst(name, def, meta)`. Voice graphs are never instantiated at load time — only when a note is triggered — and all Web Audio nodes disconnect on `ended`.

### MIDI Format (`midi.drums[]`, `midi.bass[]`, `midi.melodies[]`, `midi.chords[]`)
- `beat`: 0-based beat offset within the clip (quarter note = `1.0`, sixteenth = `0.25`).
- `midi`: integer MIDI note number (`0..127`) in the item's `defaultKey`. When previewed or dropped onto a track, Spark transposes melodic/bass/chord notes by the semitone delta between `defaultKey` and the current project key, and renders/commits at the current project tempo.
- `len`: duration in beats.
- `vel`: velocity `1..127`.
- Drum hits use `row` matching Spark's drum piece names (`kick`, `snare`, `clap`, `hat`, `ohat`, `tom`, `crash`, `ride`, `rim`, `shaker`, `cowbell`, `conga`, `timpani`, `sub808`, `zap`).

## 4. Loader Interface (`kits/kit-loader.js`)

Spark Audio Engine can optimize caching, prefetching, or storage backends behind `window.sparkKitLoader` without modifying instrument definitions or UI:

- `getBaseUrl()` / `setBaseUrl(url)` — get/set same-origin or custom manifest root (default `"/kits"`).
- `list({ forceRefresh })` — fetches `<baseUrl>/manifest.json` (falls back to cached manifest when offline), validates structure, returns `{ schemaVersion, release, releaseName, releases, kits }`.
- `isOnDevice(kitId)` — `Promise<boolean>` (plus synchronous `isOnDeviceSync(kitId)` after init).
- `download(kitId, { onProgress })` — fetches `<baseUrl>/<entry.path>`, validates JSON, persists to IndexedDB (`sparkSoundKitLibraryV1`), returns the kit object.
- `load(kitId)` — loads a downloaded kit definition from device storage (works 100% offline).
- `remove(kitId)` — deletes a downloaded kit from device storage and updates usage stats.
- `listInstalled()` — returns installed kit metadata array.
- `getStorageUsage()` — returns `{ totalBytes, kitBytes, userKitBytes, kitCount, userKitCount }`.
- `importUserKit({ id, name, pads })` / `listUserKits()` / `loadUserKit(id)` / `removeUserKit(id)` — device-only storage for user-imported local audio drum kits (never uploaded).

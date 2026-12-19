# External Libraries and Fonts

Every external host the app loads is listed here, and tests/external-pins.mjs checks it. Each esm.sh
package in the import map (index.html) and each esm.sh import in the source must carry an exact
`major.minor.patch` version. Vendored copies under `vendor/`, `export/vendor/` and `tests/vendor/` are
recorded with their SHA-256 in CREDITS.md (tests/vendor-provenance.mjs).

## Hosts

| Host | Used for | Pinning |
| --- | --- | --- |
| `esm.sh` | Runtime libraries loaded through the import map | Exact version in every URL |
| `fonts.googleapis.com` | Google Fonts stylesheet (styles.css) | Not versioned by the host. Font data is served by the family URL; accepted as a known exception |
| `fonts.gstatic.com` | Font files that the Google Fonts stylesheet references (allowed in the CSP only) | Chosen by the stylesheet; not referenced directly by app code |

## Outbound links (not loaded)

| Host | Used for |
| --- | --- |
| `love2d.org` | Text link in the exported LÖVE project notes (export/exporter.js) |
| `github.com` | Source reference in a comment of the Rust export runtime (export/rust-export.js) |

## esm.sh packages (index.html import map)

| Package | Version |
| --- | --- |
| jszip | 3.10.1 |
| tone | 14.7.77 |
| @tonejs/midi | 2.0.28 |
| @wasm-audio-decoders/ogg-vorbis | 0.1.20 |
| preact (with hooks and compat) | 10.19.2 |
| htm | 3.1.1 |
| fast-json-patch | 3.1.1 |
| clsx | 2.1.0 |
| yaml | 2.3.4 |

Local vendored copies (`vendor/jszip.min.js`, `export/vendor/*`) are listed in CREDITS.md with
their versions and SHA-256 values.

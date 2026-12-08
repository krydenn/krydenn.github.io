# Reapify

A standalone music player for a Google Drive library. No lock screen — open the
link and it plays.

**Live:** https://kryreaper.github.io/reapify/

## What it does

- Reads a public Google Drive folder (`music/`), grouped into artists,
  albums and playlists (`music/Playlists/<name>/` or `.m3u`).
- Flat **All songs** list (A→Z), daily mixes, liked songs, custom playlists.
- Synced LRC lyrics, queue, shuffle/repeat, offline audio cache.
- Two API keys with automatic failover, plus per-user caching.

## Local run

```powershell
python -m http.server 8765 --bind 127.0.0.1
# http://127.0.0.1:8765/
```

## Notes

- The Drive folder must be public (anyone with the link) for the API key to read it.
- Audio is cached in IndexedDB (4 GB LRU) so replays never hit Drive.
- `Sync Drive` re-crawls to pick up new files.


## If Google shows "automated queries" / "We're sorry..."

That page is Google blocking the **network's IP**, not the API key. It cannot be
fixed from the page itself. Two mitigations are built in:

1. **One request per track.** Audio is downloaded as a single blob, cached in
   IndexedDB, and played from there, instead of opening a streaming connection
   with many Range requests. Replays never touch Google.
2. **Proxy mode.** Set `window.REAPERHUB_API_BASE` in `index.html` to a proxy on
   a host you control (for example a CloudFront behavior that forwards to
   `www.googleapis.com`). The app then performs every Drive call and every audio
   download through that host, so Google sees the proxy's IP rather than yours.
   The proxy must return `Access-Control-Allow-Origin` for this origin.
## Hybrid library (GitHub packs + Drive)

Light files (`.opus` / `.m4a` / `.mp3`) are split across public GitHub Pages
repositories (`reapify-pack-1` … `reapify-pack-6`, 812 files, 4.3 GB, all
under 780 MB per pack and under 100 MB per file). `data/pack_urls.json` maps
every file name to its pack URL.

At play time Reapify looks the track up in that manifest first:

- **found** → the file is fetched from `kryreaper.github.io` (same origin, no
  Google Drive API, no API key) and played from the local audio cache;
- **not found** (the FLACs) → Google Drive with the existing cache, retries and
  two-key failover.

Rebuild the packs after adding music:

```powershell
python scripts/build_packs.py --music "C:\Users\bendy\Music\Mornye" --push
```

(`--push` creates the repos and enables Pages; without it the script only
prints the plan and regenerates `data/pack_urls.json`.)
### Bundled index (data/library.json)

The track list is also baked into ``data/library.json`` (1191 tracks, 455 albums,
8 playlists). On a first visit the app reads that file instead of crawling
Drive, so opening the page makes **zero** Google requests; light tracks then
play from the packs. ``Sync Drive`` (force) still re-crawls when you need fresh
metadata. Regenerate the file after adding music by exporting the current index
(from a sync) and replacing ``data/library.json``.

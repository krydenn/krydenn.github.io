# Reapify

A self-hosted music player for a Google Drive library. No lock screen, no
account: open the link and it plays.

**Live:** https://kryreaper.github.io/reapify/

## What it does

- Reads a public Drive folder (`music/`), grouped into artists, albums and
  playlists (`music/Playlists/<name>/` or `.m3u`).
- Flat **All songs** list (A→Z), daily mixes, liked songs, custom playlists.
- Synced LRC lyrics, queue, shuffle/repeat, offline audio cache.
- Two API keys with automatic failover.

## Hybrid storage

Light files (`.opus`, `.m4a`, `.mp3`) live in public GitHub Pages packs
(`reapify-pack-1` … `reapify-pack-6`), mapped by `data/pack_urls.json`. They play
from `kryreaper.github.io` — no Google Drive API, no API key.

Heavy FLACs stay on Google Drive with the local audio cache and retries.

The first visit reads the bundled index `data/library.json` (1191 tracks) instead
of crawling Drive, so opening the page makes no Google request at all.

Rebuild the packs after adding music:

```powershell
python scripts/build_packs.py --music "C:\Users\bendy\Music\Mornye" --push
```

## Local run

```powershell
python -m http.server 8765 --bind 127.0.0.1
# http://127.0.0.1:8765/
```

## Notes

- The Drive folder must be public (anyone with the link) for the API key to read it.
- Audio is cached in IndexedDB (4 GB LRU), so replays never hit the network.
- `Sync Drive` re-crawls the music folder; the bundled index is only replaced
  when you export a new `data/library.json`.
- If Google shows an "automated queries" page, that is a network-level block.
  Set `window.REAPIFY_API_BASE` in `index.html` to a proxy you control (it must
  return `Access-Control-Allow-Origin`) to route Drive calls through it.

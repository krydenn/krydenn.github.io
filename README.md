# Reapify

A self-hosted music player for a Google Drive library. No lock screen, no
account: open the link and it plays.

**Live:** https://krydenn.github.io/

## What it does

- Reads a public Drive folder (`music/`), grouped into artists, albums and
  playlists (`music/Playlists/<name>/` or `.m3u`).
- Flat **All songs** list (Aâ†’Z), daily mixes, liked songs, custom playlists.
- Synced LRC lyrics, queue, shuffle/repeat, offline audio cache.
- Two API keys with automatic failover.

## Hybrid storage

Light files (`.opus`, `.m4a`, `.mp3`) live in public GitHub Pages packs
(`reapify-pack-1` â€¦ `reapify-pack-8`), mapped by `data/pack_urls.json`. They play
from `kryreaper.github.io` â€” no Google Drive API, no API key.

Heavy FLACs stay on Google Drive with the local audio cache and retries.

The first visit reads the bundled index `data/library.json` (1353 tracks) instead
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
## Entry point when github.io is blocked

If the network flags `*.github.io`, serve the app through **Google Apps Script**
(script.google.com): it fetches the page from jsDelivr and returns it from a
Google host, so the browser never visits github.io.

1. script.google.com -> New project -> paste `apps-script-Code.gs`
2. Deploy -> New deployment -> Web app (Execute as: Me, Access: Anyone)
3. Open the `/exec` URL.

`mirror-shell.html` (built by `scripts/build_mirror_shell.py`) is the same page
for any other static host you control: it loads every asset, the index and the
packs from `cdn.jsdelivr.net`.

## Native k.edgerunner overlay

The **Reapify** module in k.edgerunner uploads songs and edits the library without
requiring a Google upload credential. The web player loads
`data/native_overlay.json` after the bundled index or a Drive sync and merges new
and edited tracks, albums, playlists, covers and lyrics. Fresh Drive syncs and
cached pages also receive the overlay, so native uploads and edits are not lost.
Audio uploaded from the module is AAC stored in the public
`krydenn/reapify-uploads` repository and mapped in `data/pack_urls.json`.

The module keeps original files and its private settings under
`%APPDATA%\KRYREAPER\reapify`. Browser-only likes and browser-created playlists
remain local to the web player; likes, playlists and edits made in the native
module are stored locally and published changes go through the overlay.

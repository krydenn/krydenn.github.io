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

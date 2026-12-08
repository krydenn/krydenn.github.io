"""Fetch artist artwork for albums that still have no cover file."""
import io
import json
import sys
import os
import time

import requests
from PIL import Image

sys.stdout.reconfigure(encoding='utf-8', errors='replace')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.path.join(ROOT, "data", "library.json")
META = os.path.join(ROOT, "data", "catalog_meta.json")
COVERS = os.path.join(ROOT, "assets", "covers")
ITUNES = "https://itunes.apple.com/search"

session = requests.Session()
session.headers.update({"User-Agent": "ReapifyCovers/1.0 (https://kryreaper.github.io/reapify/)"})


def fetch_artist_art(artist):
    if not artist:
        return None
    for attempt in range(2):
        response = session.get(
            ITUNES,
            params={"term": artist, "entity": "album", "media": "music", "limit": 5, "country": "US"},
            timeout=20,
        )
        if response.status_code == 200:
            break
        time.sleep(4 + attempt * 6)
    if response.status_code != 200:
        return None
    results = response.json().get("results") or []
    for item in results:
        art = item.get("artworkUrl100")
        if not art:
            continue
        return art.replace("100x100bb", "600x600bb")
    return None


def download_cover(url):
    response = session.get(url, timeout=25)
    if response.status_code != 200:
        return None
    image = Image.open(io.BytesIO(response.content)).convert("RGB")
    image = image.resize((500, 500), Image.LANCZOS)
    out = io.BytesIO()
    image.save(out, "JPEG", quality=88, optimize=True)
    return out.getvalue()


def main():
    library = json.load(open(LIB, encoding="utf-8"))
    meta = json.load(open(META, encoding="utf-8"))
    albums = {a["id"]: a for a in library["music"]["albums"]}
    os.makedirs(COVERS, exist_ok=True)

    missing = []
    for album in library["music"]["albums"]:
        entry = meta["albums"].get(album["id"])
        if not entry or not entry.get("cover") or not os.path.isfile(os.path.join(ROOT, entry["cover"])):
            missing.append(album["id"])
    print(f"{len(missing)} albums without a cover")

    artist_cache = {}

    fixed = 0
    for index, album_id in enumerate(missing, 1):
        album = albums.get(album_id)
        artist = (album or {}).get("artistName") or meta["albums"][album_id].get("artist")
        if not artist:
            continue
        if artist not in artist_cache:
            artist_cache[artist] = fetch_artist_art(artist)
        art_url = artist_cache[artist]
        if not art_url:
            print(f"  [{index}/{len(missing)}] no match for {artist}")
            continue
        data = download_cover(art_url)
        if not data:
            print(f"  [{index}/{len(missing)}] download failed for {artist}")
            continue
        rel = f"assets/covers/{album_id}.jpg"
        with open(os.path.join(ROOT, rel), "wb") as fh:
            fh.write(data)
        entry = meta["albums"].setdefault(album_id, {})
        entry["artist"] = artist
        entry["album"] = (album or {}).get("name") or ""
        entry["cover"] = rel
        entry["source"] = "itunes"
        entry["updated_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        fixed += 1
        print(f"  [{index}/{len(missing)}] {artist} -> ok")
        time.sleep(1.0)

    meta["last_sync"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    json.dump(meta, open(META, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"fixed {fixed} covers")


if __name__ == "__main__":
    main()

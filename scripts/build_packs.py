"""Split the light tracks (opus/m4a/mp3) into GitHub Pages packs and build
data/pack_urls.json.

Usage:
    python scripts/build_packs.py [--music "C:\\Users\\bendy\\Music\\Mornye"] [--push]

Without --push it only writes the plan and the manifest; with --push it creates
reapify-pack-1..N, pushes them and enables Pages.

Limits respected: 780 MB per pack, 100 MB per file (GitHub), 1 GB per repo.
Heavy files (FLAC) are never packed — they stay on Google Drive.
"""
import argparse
import json
import os
import shutil
import subprocess
import time
import unicodedata
from urllib.parse import quote

LIGHT_EXT = {".opus", ".m4a", ".mp3", ".ogg", ".oga"}
REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(REPO_ROOT, "data", "pack_urls.json")
STAGING = os.path.join(os.path.dirname(REPO_ROOT), "reapify-packs")


def scan(folder):
    files = []
    for dirpath, _, names in os.walk(folder):
        for name in names:
            if os.path.splitext(name)[1].lower() in LIGHT_EXT:
                path = os.path.join(dirpath, name)
                files.append((name, path, os.path.getsize(path)))
    return files


def dedupe(files):
    seen = {}
    for name, path, size in files:
        key = unicodedata.normalize("NFC", name).lower().strip()
        if key not in seen or size > seen[key][2]:
            seen[key] = (name, path, size)
    return list(seen.values())


def batch(files, cap_bytes):
    files = sorted(files, key=lambda f: f[2], reverse=True)
    packs = []
    for item in files:
        if not packs or packs[-1]["size"] + item[2] > cap_bytes:
            packs.append({"size": 0, "files": []})
        packs[-1]["files"].append(item)
        packs[-1]["size"] += item[2]
    return packs


def run(cmd, cwd=None):
    result = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    if result.returncode != 0:
        print("  !", " ".join(cmd[:2]), result.stderr.strip()[:200])
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--music", default=r"C:\Users\bendy\Music\Mornye")
    parser.add_argument("--owner", default="kryreaper")
    parser.add_argument("--cap-mb", type=int, default=780)
    parser.add_argument("--push", action="store_true")
    args = parser.parse_args()

    files = dedupe(scan(args.music))
    total = sum(f[2] for f in files)
    print(f"{len(files)} light files, {total/1e9:.2f} GB")

    too_big = [f for f in files if f[2] > 100 * 1_000_000]
    if too_big:
        raise SystemExit(f"{len(too_big)} files exceed 100 MB: {too_big[0][0]}")

    packs = batch(files, args.cap_mb * 1_000_000)
    print(f"{len(packs)} packs")

    urls = {}
    for index, pack in enumerate(packs, 1):
        name = f"reapify-pack-{index}"
        print(f"[{index}/{len(packs)}] {name}: {len(pack['files'])} files, {pack['size']/1e6:.0f} MB")
        base = f"https://{args.owner}.github.io/{name}/"
        for original, path, size in pack["files"]:
            key = unicodedata.normalize("NFC", original).lower().strip()
            urls[key] = f"{name}/{quote(original, safe='')}"

        if not args.push:
            continue

        staging = os.path.join(STAGING, name)
        shutil.rmtree(staging, ignore_errors=True)
        os.makedirs(staging, exist_ok=True)
        for original, path, size in pack["files"]:
            shutil.copy2(path, os.path.join(staging, original))
        open(os.path.join(staging, ".nojekyll"), "w").close()
        with open(os.path.join(staging, ".gitattributes"), "w", encoding="utf-8") as fh:
            fh.write("* -text\n*.opus binary\n*.m4a binary\n*.mp3 binary\n")

        run(["git", "init", "-q", "-b", "main"], cwd=staging)
        run(["git", "config", "user.name", args.owner], cwd=staging)
        run(["git", "config", "user.email", f"{args.owner}@users.noreply.github.com"], cwd=staging)
        run(["git", "add", "-A"], cwd=staging)
        run(["git", "commit", "-q", "-m", f"feat: audio pack {index}"], cwd=staging)
        run(["gh", "repo", "create", f"{args.owner}/{name}", "--public",
             "--source", ".", "--remote", "origin", "--push"], cwd=staging)
        run(["gh", "api", "-X", "POST", f"repos/{args.owner}/{name}/pages",
             "-f", "source[branch]=main", "-f", "source[path]=/"], cwd=staging)
        print(f"  -> {base}")

    os.makedirs(os.path.dirname(MANIFEST), exist_ok=True)
    with open(MANIFEST, "w", encoding="utf-8") as fh:
        json.dump({"generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "files": urls}, fh, ensure_ascii=False, indent=0)
    print(f"wrote {MANIFEST} ({len(urls)} entries)")


if __name__ == "__main__":
    main()

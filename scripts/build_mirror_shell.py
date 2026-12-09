"""Build mirror-shell.html: the app HTML with a jsDelivr <base> and pack base.

The shell is what the Apps Script wrapper serves (it fetches index.html and
injects the same tags at runtime). Usage:

    python scripts/build_mirror_shell.py [sha]
"""
import re
import subprocess
import sys

import requests

OWNER = "krydenn"
REPO = "krydenn.github.io"


def main():
    sha = sys.argv[1] if len(sys.argv) > 1 else subprocess.check_output(
        ["git", "rev-parse", "--short", "HEAD"], text=True
    ).strip()
    base = f"https://cdn.jsdelivr.net/gh/{OWNER}/{REPO}@{sha}/"
    html = requests.get(base + "index.html", timeout=40).text
    inject = (
        f'<base href="{base}">'
        '<script>window.REAPIFY_PACK_BASE="https://cdn.jsdelivr.net/gh/krydenn";</script>'
    )
    out = re.sub(r"<head([^>]*)>", lambda m: m.group(0) + inject, html, count=1, flags=re.I)
    with open("mirror-shell.html", "w", encoding="utf-8") as fh:
        fh.write(out)
    print(f"mirror-shell.html written for {sha} ({len(out)} bytes)")


if __name__ == "__main__":
    main()

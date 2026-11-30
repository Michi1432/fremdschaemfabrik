#!/usr/bin/env python3
"""Entfernt doppelte Karten (spätere Vorkommen) aus content-src/<datei>. Aufruf: dedupe.py datei.txt feldindex"""
import sys, pathlib
p = pathlib.Path(__file__).resolve().parent.parent / "content-src" / sys.argv[1]; idx = int(sys.argv[2])
seen, out, removed = set(), [], []
for line in p.read_text(encoding="utf-8").splitlines():
    parts = [x.strip() for x in line.split(" | ")]
    if line.strip() and not line.startswith("#") and len(parts) > idx:
        key = parts[idx].lower()
        if key in seen: removed.append(parts[idx]); continue
        seen.add(key)
    out.append(line)
p.write_text("\n".join(out) + "\n", encoding="utf-8")
print(f"{sys.argv[1]}: {len(removed)} Dubletten entfernt: {', '.join(removed)}")

#!/usr/bin/env python3
"""Entfernt doppelte Karten (spätere Vorkommen) aus content-src/<datei>. Aufruf: dedupe.py datei.txt feldindex"""
import sys, pathlib
p = pathlib.Path(__file__).resolve().parent.parent / "content-src" / sys.argv[1]; idx = int(sys.argv[2])
# Sicherung: Ein Feld, das nur aus Ziffern/einem Buchstaben besteht (z. B. Schwierigkeit), ist kein Vergleichswert.
_probe = [l.split(" | ") for l in p.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]
_vals = {x[idx].strip() for x in _probe if len(x) > idx}
if len(_vals) <= 5: sys.exit(f"Abbruch: Feld {idx} hat nur {len(_vals)} verschiedene Werte – falscher Feldindex?")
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

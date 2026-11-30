#!/usr/bin/env python3
"""Prüft, ob jede Kategorie jedes Spiels mindestens 30 Minuten ohne Wiederholung trägt.

Annahme: durchschnittliche Spielzeit pro Karte (inkl. Übergabe/Diskussion), vorsichtig geschätzt.
Aufruf: python3 tools/check_playtime.py   (Exit-Code 1, wenn eine Kategorie zu klein ist)
"""
import json, math, pathlib, sys
from collections import Counter

MIN_MINUTES = 30
# Minuten pro Karte/Runde
MINUTES_PER_CARD = {
    "imposter": 3.0,          # Hinweisrunde + Abstimmung
    "spy": 6.0,               # Fragerunde mit Timer
    "charades": 0.4,          # ca. 2,5 Begriffe pro Minute inkl. Wechsel
    "bomb": 1.0,              # eine Bombenrunde
    "taboo": 1 / 3,           # ca. 3 Karten pro Minute inkl. Teamwechsel
    "hundred_questions": 1.0,
    "ten_out_of_ten": 0.5,
    "most_likely": 2 / 3,
    "would_rather": 0.75,
    "truth_or_dare": 1.0,
    "liar": 2.0,
    "facts": 2 / 3,
}

root = pathlib.Path(__file__).resolve().parent.parent / "content"
bad = 0
for game, mpc in MINUTES_PER_CARD.items():
    items = json.loads((root / f"{game}.json").read_text(encoding="utf-8"))
    need = math.ceil(MIN_MINUTES / mpc)
    counts = Counter(x["category"] for x in items)
    low = {c: n for c, n in counts.items() if n < need}
    status = "OK " if not low else "ZU WENIG"
    print(f"{status} {game:18} {len(items):5} Karten, Ziel ≥{need}/Kategorie" + (f" → fehlt: {low}" if low else ""))
    bad += bool(low)
sys.exit(1 if bad else 0)

#!/usr/bin/env python3
"""Erzeugt content/*.json aus den Textquellen in content-src/*.txt.

Format: eine Karte pro Zeile, Felder mit „ | “ getrennt, „#“ = Kommentar.
Kategorie „18+“ = nur sichtbar, wenn 18+-Inhalte freigeschaltet sind.
Schwierigkeit: 1 leicht, 2 mittel, 3 schwer.

Aufruf: python3 tools/build_content.py   (bricht bei Fehlern mit Meldung ab)
"""
import hashlib, json, pathlib, sys
from collections import Counter

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "content-src", ROOT / "content"
errors = []

def rows(name, n):
    out = []
    for no, line in enumerate((SRC / name).read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split(" | ")]
        if len(parts) != n or any(not p for p in parts):
            errors.append(f"{name}:{no}: erwartet {n} Felder – „{line[:70]}“")
            continue
        out.append(parts)
    return out

def uid(prefix, text):
    return f"{prefix}-{hashlib.sha1(text.lower().encode()).hexdigest()[:10]}"

def diff(value, where):
    if value not in ("1", "2", "3"):
        errors.append(f"{where}: Schwierigkeit muss 1, 2 oder 3 sein, nicht „{value}“")
        return 2
    return int(value)

def base(prefix, cat, key):
    return {"id": uid(prefix, key), "category": cat, "adult": cat == "18+"}

def unique(name, items, key):
    seen = Counter(key(i).lower() for i in items)
    for k, c in seen.items():
        if c > 1:
            errors.append(f"{name}: doppelt ({c}×): „{k}“")

def build():
    data = {}
    data["imposter"] = [{**base("imp", c, w), "difficulty": diff(d, f"imposter/{w}"), "word": w, "hint": hnt} for c, d, w, hnt in rows("imposter.txt", 4)]
    unique("imposter", data["imposter"], lambda x: x["word"])
    data["spy"] = [{**base("spy", c, o), "difficulty": diff(d, f"spy/{o}"), "name": o, "roles": [r.strip() for r in rs.split(",") if r.strip()]} for c, d, o, rs in rows("spy.txt", 4)]
    unique("spy", data["spy"], lambda x: x["name"])
    for s in data["spy"]:
        if len(s["roles"]) < 5: errors.append(f"spy/{s['name']}: mindestens 5 Rollen nötig")
    data["charades"] = [{**base("cha", c, t), "difficulty": diff(d, f"charades/{t}"), "text": t} for c, d, t in rows("charades.txt", 3)]
    unique("charades", data["charades"], lambda x: x["text"])
    data["bomb"] = [{**base("bomb", c, t), "difficulty": diff(d, f"bomb/{t}"), "text": t} for c, d, t in rows("bomb.txt", 3)]
    unique("bomb", data["bomb"], lambda x: x["text"])
    data["taboo"] = [{**base("tab", c, t), "difficulty": diff(d, f"taboo/{t}"), "term": t, "forbidden": [w.strip() for w in f.split(",") if w.strip()]} for c, d, t, f in rows("taboo.txt", 4)]
    unique("taboo", data["taboo"], lambda x: x["term"])
    for k in data["taboo"]:
        if len(k["forbidden"]) != 5: errors.append(f"taboo/{k['term']}: genau 5 verbotene Wörter nötig ({len(k['forbidden'])})")
    data["most_likely"] = [{**base("ml", c, t), "text": t} for c, t in rows("most_likely.txt", 2)]
    unique("most_likely", data["most_likely"], lambda x: x["text"])
    data["would_rather"] = [{**base("wr", c, a + b), "optionA": a, "optionB": b} for c, a, b in rows("would_rather.txt", 3)]
    unique("would_rather", data["would_rather"], lambda x: x["optionA"] + "|" + x["optionB"])
    tod = []
    for c, k, t in rows("truth_or_dare.txt", 3):
        if k not in ("W", "P"): errors.append(f"truth_or_dare: W oder P erwartet – „{t[:40]}“"); continue
        tod.append({**base("tod", c, t), "kind": "truth" if k == "W" else "dare", "text": t})
    data["truth_or_dare"] = tod
    unique("truth_or_dare", tod, lambda x: x["text"])
    data["liar"] = [{**base("liar", c, q), "question": q, "liarQuestion": lq} for c, q, lq in rows("liar.txt", 3)]
    unique("liar", data["liar"], lambda x: x["question"])
    for p in data["liar"]:
        if p["question"] == p["liarQuestion"]: errors.append(f"liar: zwei gleiche Fragen – „{p['question'][:40]}“")
    data["hundred_questions"] = [{**base("q", c, t), "text": t} for c, t in rows("hundred_questions.txt", 2)]
    unique("hundred_questions", data["hundred_questions"], lambda x: x["text"])
    data["ten_out_of_ten"] = [{**base("ten", c, t), "text": t} for c, t in rows("ten_out_of_ten.txt", 2)]
    unique("ten_out_of_ten", data["ten_out_of_ten"], lambda x: x["text"])
    facts = []
    for c, d, k, st, ex in rows("facts.txt", 5):
        if k not in ("W", "F"): errors.append(f"facts: W oder F erwartet – „{st[:40]}“"); continue
        facts.append({**base("fact", c, st), "difficulty": diff(d, f"facts/{st[:30]}"), "isTrue": k == "W", "statement": st, "explanation": ex})
    data["facts"] = facts
    unique("facts", facts, lambda x: x["statement"])
    return data

data = build()
if errors:
    print("FEHLER:\n  " + "\n  ".join(errors[:80]) + (f"\n  … und {len(errors) - 80} weitere" if len(errors) > 80 else ""))
    sys.exit(1)
OUT.mkdir(exist_ok=True)
total = 0
for name, items in data.items():
    (OUT / f"{name}.json").write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    cats = Counter(i["category"] for i in items)
    diffs = Counter(i.get("difficulty") for i in items if "difficulty" in i)
    total += len(items)
    extra = f"  Schwierigkeit {dict(sorted(diffs.items()))}" if diffs else ""
    print(f"{name:18} {len(items):4}  {dict(cats)}{extra}")
print(f"Gesamt: {total} Karten")

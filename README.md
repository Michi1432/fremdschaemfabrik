# Fremdschämfabrik – Web-Version

14 Partyspiele für 2–20 Leute auf **einem** Handy, direkt im Browser. Keine Installation, keine
Anmeldung, keine Werbung, kein Tracking, nichts wird gespeichert. Nach dem ersten Aufruf läuft die Seite auch offline.

**Spiele:** Imposter · Spion · Wer ist der Lügner? · Werwölfe · Wer bin ich? · Bombe · Tabu-Blitz ·
Wer würde eher …? · Würdest du eher …? · Wahrheit oder Pflicht · 100 Fragen · 10/10, aber … ·
Fakt oder Fake · Chooser (Finger, Namen, Teams)

---

## Veröffentlichen auf GitHub Pages (kostenlos, ca. 10 Minuten)

1. **Konto:** Auf [github.com](https://github.com) kostenlos registrieren (falls noch nicht vorhanden).
2. **Repository anlegen:** Oben rechts **„+“ → „New repository“**
   - Name: `fremdschaemfabrik` (wird Teil der Adresse)
   - **Public** auswählen (GitHub Pages ist für öffentliche Repositorys kostenlos)
   - Haken bei „Add a README“ **nicht** setzen → **„Create repository“**
3. **Dateien hochladen:** Auf der leeren Repository-Seite den Link **„uploading an existing file“** anklicken.
   Dann im Windows-Explorer den Ordner `Web` öffnen, **alle Dateien und Ordner darin markieren**
   (Strg + A) und ins Browserfenster ziehen. Warten, bis alles hochgeladen ist → unten **„Commit changes“**.
4. **Pages einschalten:** Im Repository **„Settings“ → links „Pages“** →
   bei „Build and deployment“ **Source: „Deploy from a branch“**, Branch: **`main`**, Ordner: **`/ (root)`** → **„Save“**.
5. **Warten (1–2 Minuten),** dann die Seite neu laden. Oben steht die Adresse:
   **`https://DEIN-NAME.github.io/fremdschaemfabrik/`**

**Wichtig:** `index.html` muss direkt im Repository liegen, nicht in einem Unterordner.
Falls GitHub stattdessen einen Ordner `Web/` anzeigt, wurde der Ordner statt seines Inhalts hochgeladen.

## Auf dem Handy wie eine App nutzen

- **iPhone:** Adresse in **Safari** öffnen → Teilen-Symbol (□↑) → **„Zum Home-Bildschirm“**.
- **Android:** In Chrome öffnen → Menü (⋮) → **„App installieren“** bzw. „Zum Startbildschirm hinzufügen“.

Danach startet die Seite mit eigenem Icon, ohne Browserleiste und funktioniert auch ohne Internet.

## Später etwas ändern

1. Geänderte Dateien im Repository erneut über **„Add file → Upload files“** hochladen (gleicher Name = wird ersetzt).
2. In `sw.js` die Zeile `const VERSION = 'fsf-v1';` hochzählen (z. B. `fsf-v2`), damit alle Handys die neue Fassung laden.

## Lokal ausprobieren (am PC)

Doppelklick auf `index.html` funktioniert **nicht** (Browser blockieren das aus Sicherheitsgründen).
Stattdessen im Ordner `Web` eine Eingabeaufforderung öffnen und `python -m http.server 8000` starten,
dann im Browser `http://localhost:8000` öffnen.

## Inhalte bearbeiten

Alle Karten stehen als einfache Textdateien in `content-src/` – eine Karte pro Zeile, Felder mit ` | ` getrennt
(das Format steht oben in jeder Datei). Kategorie `18+` ist nur nach Freischaltung in den Einstellungen sichtbar,
Schwierigkeit: 1 leicht, 2 mittel, 3 schwer. Nach dem Ändern `python tools/build_content.py` ausführen – das Skript
prüft auf Dubletten und fehlende Felder und erzeugt `content/*.json`.

**Umfang (v6):** 9.990 Karten, davon 1.316 × 18+ – Imposter 4.594 Begriffe (209 × 18+) · Wer bin ich? 988 · Tabu 946 ·
Wahrheit oder Pflicht 930 (388 × 18+) · 100 Fragen 450 · 10/10 aber 443 · Fakt oder Fake 375 · Bombe 338 · Wer würde eher 333 ·
Würdest du eher 302 · Lügner 160 Fragenpaare · Spion 131 Orte.

**Neu in v6:** Tages-Banner „… ist sus“ (Helena, Fynn, Jule, Stina oder Lisa – per Zufall aus dem Datum, für alle gleich) ·
Werwolf-Erzähler (sarkastisch-sympathisch, Sprachausgabe des Geräts, abschaltbar) · Erklärvideo für jedes Spiel
(`videos/*.mp4`, neu erzeugen mit `python3 tools/make_videos.py`) · kein Flackern mehr beim Spielstart und bei Timern
(Bildschirm wird aktualisiert statt neu aufgebaut).

**Spielzeit:** Jede einzelne Kategorie jedes Spiels reicht für mindestens 30 Minuten ohne Wiederholung.
Annahmen pro Karte: Imposter 3 Min · Spion 6 Min · Wer bin ich? 0,4 Min · Bombe 1 Min · Tabu 0,33 Min ·
100 Fragen 1 Min · 10/10 0,5 Min · Wer würde eher 0,67 Min · Würdest du eher 0,75 Min · Wahrheit/Pflicht 1 Min ·
Lügner 2 Min · Fakt oder Fake 0,67 Min. Prüfen mit `python3 tools/check_playtime.py`. Im Spiel-Setup steht die
geschätzte Spielzeit der aktuellen Auswahl.

**Zufall:** Alles läuft über den kryptografischen Zufall des Browsers (`crypto.getRandomValues`, ohne Modulo-Verzerrung).
Karten werden gemischt und wiederholen sich erst, wenn der Stapel durch ist. Startperson, geheime Rollen, Teams,
Zündschnur und Gleichstände werden zufällig bestimmt. Gleichverteilung ist per Test abgesichert.

## Technik

- Reines HTML, CSS und JavaScript (ES-Module), keine Bibliotheken, kein Build-Schritt
- `js/logic.js` – Spiellogik (übertragen aus der getesteten iOS-Version)
- `js/games.js` – Oberflächen der Spiele · `js/app.js` – Start, Spieler, Einstellungen, Navigation
- `js/strings.js` – alle Texte · `content/*.json` – alle Spielinhalte (Begriffe, Fragen, Orte …)
- `sw.js` + `manifest.webmanifest` – Offline-Betrieb und „Zum Home-Bildschirm“
- **Es wird nichts gespeichert.** Beim Schließen bzw. Neuladen startet die Seite komplett frisch (Spieler, Einstellungen, Spielstand). Nach mehr als 30 Minuten im Hintergrund setzt sie sich ebenfalls zurück.
- Schlichtes Farbschema: Neutraltöne + eine Akzentfarbe (`--accent` in `css/app.css`)

**Tests:** `node --test tests/logic.test.mjs` (Spiellogik) und `python3 tests/e2e.py` (Klick-Durchlauf aller
Spiele im Browser auf iPhone-Größe, benötigt Playwright).

**Bekannte Grenzen:** Vibration gibt es im iPhone-Browser nicht (Android: ja). Online-Räume (jede Person am
eigenen Handy) bräuchten einen Server und sind nicht enthalten.

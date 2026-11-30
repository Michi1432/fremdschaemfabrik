# Fremdschämfabrik – Web-Version

14 Partyspiele für 2–20 Leute auf **einem** Handy, direkt im Browser. Keine Installation, keine
Anmeldung, keine Werbung, kein Tracking. Nach dem ersten Aufruf läuft die Seite auch offline.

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

## Technik

- Reines HTML, CSS und JavaScript (ES-Module), keine Bibliotheken, kein Build-Schritt
- `js/logic.js` – Spiellogik (übertragen aus der getesteten iOS-Version)
- `js/games.js` – Oberflächen der Spiele · `js/app.js` – Start, Spieler, Einstellungen, Navigation
- `js/strings.js` – alle Texte · `content/*.json` – alle Spielinhalte (Begriffe, Fragen, Orte …)
- `sw.js` + `manifest.webmanifest` – Offline-Betrieb und „Zum Home-Bildschirm“
- Gespeichert werden nur Spielernamen und Einstellungen im Browser (localStorage) – nichts verlässt das Gerät

**Tests:** `node --test tests/logic.test.mjs` (Spiellogik) und `python3 tests/e2e.py` (Klick-Durchlauf aller
Spiele im Browser auf iPhone-Größe, benötigt Playwright).

**Bekannte Grenzen:** Vibration gibt es im iPhone-Browser nicht (Android: ja). Online-Räume (jede Person am
eigenen Handy) bräuchten einen Server und sind nicht enthalten.

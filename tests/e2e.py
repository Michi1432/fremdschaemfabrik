"""Browser-Durchlauf auf iPhone-Größe: jedes Spiel starten und durchspielen, Konsole prüfen, Screenshots.
Aufruf: python3 tests/e2e.py  (startet selbst einen lokalen Server)"""
import http.server, socketserver, threading, functools, os, sys, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "screenshots"; SHOTS.mkdir(exist_ok=True)
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
handler.log_message = lambda *a: None
srv = socketserver.TCPServer(("127.0.0.1", 0), handler); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{port}/"
errors = []; results = []

def ok(name, cond):
    results.append((name, bool(cond))); print(("✓" if cond else "✗"), name)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    def new_page(dark=False):
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                                  color_scheme="dark" if dark else "light", locale="de-DE")
        pg = ctx.new_page()
        pg.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        return pg
    page = new_page()
    page.goto(URL); page.wait_for_selector(".game-card")
    ok("Startseite lädt mit 14 Spielkarten", page.locator(".game-card").count() == 14)
    page.screenshot(path=str(SHOTS / "01-start.png"))
    T = lambda s: page.get_by_role("button", name=s)

    # Spieler auf 6 bringen
    page.click(".pill-btn"); page.wait_for_selector(".modal")
    for _ in range(2): page.get_by_role("button", name="➕ Spieler hinzufügen").click()
    page.locator(".player-row input").first.fill("Anna")
    page.screenshot(path=str(SHOTS / "02-spieler.png"))
    page.get_by_role("button", name="Fertig").click()
    ok("6 Spieler", "6 Spieler" in page.inner_text(".pill-btn"))

    def start(game_id):
        page.goto(URL + f"#/setup/{game_id}"); page.wait_for_selector(".sticky-bottom .btn")
        page.click(".sticky-bottom .btn")

    def deal(n=6, shot=None):
        for i in range(n):
            page.locator(".btn", has_text="ansehen").click()
            if shot and i == 0: page.screenshot(path=str(SHOTS / shot))
            page.locator(".btn.secret").click()

    # Imposter
    page.goto(URL + "#/setup/imposter"); page.wait_for_selector(".sticky-bottom")
    ok("Imposter: Kategorie 18+ gesperrt", page.locator(".chip", has_text="18+ ·").count() == 0 and page.locator(".chip", has_text="🔒 18+").count() == 1)
    page.locator(".chip", has_text="🔒 18+").click(); page.locator(".dialog .btn", has_text="freischalten").click()
    ok("Imposter: 18+ nach Bestätigung sichtbar", page.locator(".chip", has_text="18+ ·").count() == 1)
    page.locator(".segmented button", has_text="Schwer").click()
    ok("Schwierigkeit wählbar", "Karten in dieser Auswahl" in page.inner_text(".screen"))
    page.locator(".chip", has_text="Tiere ·").click()
    ok("Kategorie wählbar", page.locator(".chip[aria-pressed=true]", has_text="Tiere").count() == 1)
    page.screenshot(path=str(SHOTS / "03-setup-imposter.png"), full_page=True)
    page.click(".sticky-bottom .btn")
    page.screenshot(path=str(SHOTS / "04-uebergabe.png"))
    deal(shot="05-geheim.png")
    ok("Imposter: Diskussion erreicht", page.locator("text=Diskussion!").count() == 1)
    page.screenshot(path=str(SHOTS / "06-diskussion.png"))
    page.locator(".btn", has_text="Zur Abstimmung").click()
    page.locator(".grid .btn").first.click()
    ok("Imposter: Auflösung", page.locator("text=Noch eine Runde").count() == 1)
    page.screenshot(path=str(SHOTS / "07-aufloesung.png"))
    page.locator(".btn", has_text="Noch eine Runde").click()
    ok("Imposter: neue Runde startet bei Übergabe", page.locator("text=Gib das Handy an").count() == 1)
    # Zurück-Taste während der Partie → Sicherheitsabfrage
    page.go_back(); page.wait_for_selector(".dialog")
    ok("Zurück-Taste fragt nach", page.locator(".dialog").count() == 1)
    page.locator(".dialog .btn", has_text="Beenden").click()

    # Spion & Lügner
    for gid in ["spy", "liar"]:
        start(gid); deal()
        if gid == "liar":
            page.locator(".btn", has_text="Echte Frage aufdecken").click()
            ok("Lügner: echte Frage sichtbar", page.locator("text=Die Frage für alle war:").count() == 1)
        page.locator(".btn", has_text="Zur Abstimmung").click(); page.locator(".btn", has_text="Keine Einigung").click()
        ok(f"{gid}: Auflösung", page.locator("text=Noch eine Runde").count() == 1)
        page.locator(".btn", has_text="Beenden").click()

    # Werwölfe – eine komplette Nacht + Tag
    start("werewolf")
    ok("Werwolf: Erzähler begrüßt", page.locator(".narrator").count() == 1)
    page.screenshot(path=str(SHOTS / "08a-werwolf-erzaehler.png"))
    page.locator(".btn", has_text="Rollen verteilen").click()
    deal(shot="08-werwolf-rolle.png")
    ok("Werwolf: Erzähler in der Nacht", page.locator(".narrator").count() == 1)
    page.locator(".btn", has_text="Nacht beginnen").click()
    for i in range(6):
        page.locator(".btn", has_text="ansehen").click()
        if i == 0: ok("Werwolf: Weitergeben ohne Wahl gesperrt", page.locator(".btn.secret", has_text="Verbergen").is_disabled())
        page.locator(".secret-wrap .grid .btn").first.click()
        if i == 0: page.screenshot(path=str(SHOTS / "09-werwolf-nacht.png"))
        page.locator(".btn.secret", has_text="Verbergen").click()
    ok("Werwolf: Morgen", page.locator("text=Guten Morgen!").count() == 1 and page.locator(".narrator").count() == 1)
    page.screenshot(path=str(SHOTS / "09a-werwolf-morgen.png"))
    page.locator(".btn", has_text="Zum Tag").click()
    page.locator(".btn", has_text="Niemand wird verbannt").click()
    ok("Werwolf: Tagesergebnis", page.locator("text=Abgestimmt").count() == 1)
    page.keyboard.press("Escape"); page.locator(".topbar .icon-btn").click(); page.locator(".dialog .btn", has_text="Beenden").click()

    # Bombe (kurze Zündschnur)
    page.goto(URL + "#/setup/bomb"); page.wait_for_selector(".segmented")
    page.locator(".segmented button", has_text="Kurz").click(); page.click(".sticky-bottom .btn")
    page.locator(".btn", has_text="Zünden").click()
    page.locator(".pass-btn").click(); page.screenshot(path=str(SHOTS / "10-bombe.png"))
    page.wait_for_selector("text=BUMM!", timeout=30000)
    ok("Bombe explodiert", True)
    page.screenshot(path=str(SHOTS / "11-bumm.png"))
    page.locator(".btn", has_text="Beenden").click()

    # Scharade (30 s)
    page.goto(URL + "#/setup/charades"); page.wait_for_selector(".segmented")
    page.locator(".segmented button", has_text="30 s").click(); page.click(".sticky-bottom .btn")
    page.locator(".btn", has_text="Start").click(); page.wait_for_selector(".split", timeout=6000)
    page.mouse.click(300, 400); page.mouse.click(80, 400)
    page.screenshot(path=str(SHOTS / "12-scharade.png"))
    ok("Scharade: 1 richtig gezählt", "1 richtig" in page.inner_text("#score"))
    page.locator(".icon-btn").click(); page.locator(".dialog .btn", has_text="Beenden").click()

    # Tabu
    start("taboo"); page.locator(".btn", has_text="Los!").click()
    page.locator(".act", has_text="Richtig").click(); page.locator(".act", has_text="Verboten").click(); page.locator(".act", has_text="Richtig").click()
    page.screenshot(path=str(SHOTS / "13-tabu.png"))
    ok("Tabu: Rundenpunkte 1", "Diese Runde: 1" in page.inner_text(".screen"))
    page.locator(".icon-btn").click(); page.locator(".dialog .btn", has_text="Beenden").click()

    # Karten- und Abstimmungsspiele
    start("mostLikely"); page.locator(".grid .btn").first.click()
    ok("Wer würde eher: gezählt", page.locator("text=Gezählt!").count() == 1); page.screenshot(path=str(SHOTS / "14-werwuerdeeher.png"))
    page.locator(".btn", has_text="Beenden").click()
    start("wouldRather"); page.get_by_role("button", name="A mehr").click(); page.get_by_role("button", name="A mehr").click(); page.get_by_role("button", name="B mehr").click()
    page.locator(".btn", has_text="Ergebnis zeigen").click()
    ok("Würdest du eher: 67 %", "67 %" in page.inner_text(".screen")); page.screenshot(path=str(SHOTS / "15-wuerdestdueher.png"))
    page.locator(".btn", has_text="Beenden").click()
    start("truthOrDare"); page.locator(".choice", has_text="Pflicht").click(); page.screenshot(path=str(SHOTS / "16-wahrheitpflicht.png"))
    page.locator(".btn", has_text="Erledigt").click(); ok("Wahrheit/Pflicht: nächste Person", page.locator(".choice").count() == 2)
    page.locator(".btn", has_text="Beenden").click()
    start("hundredQuestions"); page.locator(".btn", has_text="Beantwortet").click(); ok("100 Fragen: Karte 2", "2 Karten gespielt" in page.inner_text(".screen"))
    page.locator(".btn", has_text="Beenden").click()
    start("tenOutOfTen"); page.screenshot(path=str(SHOTS / "17-zehn.png")); page.locator(".btn", has_text="Beenden").click()
    start("factOrFake"); page.locator(".choice").first.click(); ok("Fakt oder Fake: Auflösung", page.locator("text=Nächste Karte").count() == 1)
    page.screenshot(path=str(SHOTS / "18-fakt.png")); page.locator(".btn", has_text="Beenden").click()

    # Chooser mit 3 Fingern (Touch-Ereignisse)
    start("chooser"); page.wait_for_selector(".touch-area")
    box = page.locator(".touch-area").bounding_box()
    cdp = page.context.new_cdp_session(page)
    pts = [{"x": box["x"] + 100, "y": box["y"] + 150, "id": 1}, {"x": box["x"] + 250, "y": box["y"] + 300, "id": 2}, {"x": box["x"] + 150, "y": box["y"] + 450, "id": 3}]
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts})
    page.wait_for_timeout(1000); page.screenshot(path=str(SHOTS / "19-chooser-countdown.png"))
    page.wait_for_timeout(2300)
    ok("Chooser: Gewinner gewählt", page.locator(".finger.win").count() == 1)
    page.screenshot(path=str(SHOTS / "20-chooser-gewaehlt.png"))
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.locator(".segmented button", has_text="Teams").click(); page.locator(".btn", has_text="Teams bilden").click()
    ok("Chooser: Teams gebildet", page.locator("text=Team 2").count() == 1)

    # Dunkelmodus
    dark = new_page(dark=True); dark.goto(URL); dark.wait_for_selector(".game-card"); dark.screenshot(path=str(SHOTS / "21-start-dunkel.png"))
    browser.close()
srv.shutdown()

real_errors = [e for e in errors if "favicon" not in e]
ok("Keine Fehler in der Konsole", not real_errors)
for e in real_errors: print("  ", e)
failed = [n for n, c in results if not c]
print(f"\n{len(results) - len(failed)}/{len(results)} Prüfungen bestanden")
sys.exit(1 if failed else 0)

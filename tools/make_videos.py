#!/usr/bin/env python3
"""Erzeugt die Erklärvideos (videos/<spiel>.mp4) aus echten Aufnahmen der Seite.

Ablauf: Jedes Spiel wird im Browser (iPhone-Größe) durchgespielt, an den passenden Stellen wird ein Bildschirmfoto
gemacht. Daraus entstehen Szenen (Titel → eine Szene pro Spielregel → Abspann), die mit ffmpeg zu einem MP4
(720×1280, 30 fps, ohne Ton) zusammengefügt werden.
Aufruf: python3 tools/make_videos.py [spiel …]   (benötigt Playwright, Chrome und ffmpeg)
"""
import base64, functools, http.server, json, pathlib, re, shutil, socketserver, subprocess, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "videos"; OUT.mkdir(exist_ok=True)
WORK = pathlib.Path("/tmp/fsf-video"); shutil.rmtree(WORK, ignore_errors=True); WORK.mkdir()
W, H, FPS, SCENE, FADE = 720, 1280, 30, 4.6, 0.35

strings = open(ROOT / "js/strings.js", encoding="utf-8").read()
def S(key):
    m = re.search(r'"' + re.escape(key) + r'": "(.*?)",\n', strings); return m.group(1) if m else key
EMOJI = {"imposter": "🎭", "spy": "🕵️", "charades": "🤔", "bomb": "💣", "mostLikely": "👉", "wouldRather": "⚖️", "truthOrDare": "🎲",
         "chooser": "👆", "werewolf": "🐺", "taboo": "🤐", "liar": "🤥", "hundredQuestions": "❓", "factOrFake": "🧐", "tenOutOfTen": "🔟"}
RANGE = {}
for m in re.finditer(r"\{ id: '(\w+)',.*?min: (\d+), max: (\d+)", open(ROOT / "js/logic.js", encoding="utf-8").read()):
    RANGE[m.group(1)] = (m.group(2), m.group(3))

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)); handler.log_message = lambda *a: None
srv = socketserver.TCPServer(("127.0.0.1", 0), handler); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_address[1]}/"
NAMES = ["Helena", "Fynn", "Jule", "Stina", "Lisa", "Max"]

# ------------------------------------------------------------------ Aufnahmen
def capture(page, game):
    shots = []
    def snap():
        p = WORK / f"{game}-{len(shots)}.jpg"; page.screenshot(path=str(p), type="jpeg", quality=92); shots.append(p)
    def click(text, sel=".btn"): page.locator(sel, has_text=text).first.click(); page.wait_for_timeout(150)
    def setup(): page.evaluate(f"location.hash='#/setup/{game}'"); page.wait_for_selector(".sticky-bottom .btn")
    def start(): page.click(".sticky-bottom .btn"); page.wait_for_timeout(200)
    def deal(n=6, shot_at=0):
        for i in range(n):
            click("ansehen")
            if i == shot_at: snap()
            page.locator(".btn.secret").first.click()
    def end():
        try:
            page.evaluate("history.back()"); page.wait_for_timeout(150)
            if page.locator(".dialog .btn").count(): page.locator(".dialog .btn", has_text="Beenden").first.click()
        except Exception: pass
        page.goto(URL); page.wait_for_selector(".game-card"); add_players(page)

    setup()
    if game in ("imposter", "spy", "liar"):
        start(); deal(shot_at=0)                   # 1: geheimer Begriff
        if game == "liar": snap(); click("Echte Frage aufdecken"); snap()
        else: snap(); snap()                         # 2+3: Diskussion
        click("Zur Abstimmung"); snap()             # 4: Abstimmung
        if game == "liar": shots[1] = shots[0]
    elif game == "charades":
        page.locator(".segmented button", has_text="30 s").click(); snap(); start(); snap()
        click("Start"); page.wait_for_selector(".split", timeout=6000); snap()
        page.mouse.click(300, 400); page.mouse.click(300, 400); page.wait_for_timeout(200); snap()
    elif game == "bomb":
        page.locator(".segmented button", has_text="Kurz").click(); start(); snap(); click("Zünden"); snap()
        page.locator(".pass-btn").click(); snap(); page.wait_for_selector("text=BUMM!", timeout=40000); snap()
    elif game == "werewolf":
        start(); deal_wolf = True
        click("Rollen verteilen")
        for i in range(6):
            click("ansehen")
            if i == 0: snap()
            page.locator(".btn.secret").first.click()
        click("Nacht beginnen")
        for i in range(6):
            click("ansehen"); page.locator(".secret-wrap .grid .btn").first.click()
            if i == 0: snap()
            page.locator(".btn.secret", has_text="Verbergen").first.click()
        snap(); click("Zum Tag"); snap(); page.locator(".grid .btn").first.click(); snap()
    elif game == "taboo":
        snap(); start(); click("Los!"); snap(); page.locator(".act", has_text="Richtig").click(); snap()
        page.locator(".act", has_text="Verboten").click(); page.locator(".act", has_text="Richtig").click(); snap()
    elif game == "mostLikely":
        start(); snap(); snap(); page.locator(".grid .btn").first.click(); snap(); click("Auswertung"); snap()
    elif game == "wouldRather":
        start(); snap(); page.get_by_role("button", name="A mehr").click(); page.get_by_role("button", name="A mehr").click()
        page.get_by_role("button", name="B mehr").click(); snap(); click("Ergebnis zeigen"); snap(); snap()
    elif game == "truthOrDare":
        start(); snap(); page.locator(".choice", has_text="Wahrheit").click(); snap(); snap(); click("Erledigt"); snap()
    elif game == "hundredQuestions":
        start(); snap(); snap(); snap(); click("Beantwortet"); snap()
    elif game == "factOrFake":
        start(); snap(); snap(); page.locator(".choice").first.click(); snap(); snap()
    elif game == "tenOutOfTen":
        start(); snap(); snap(); snap(); snap()
    elif game == "chooser":
        start(); page.wait_for_selector(".touch-area"); box = page.locator(".touch-area").bounding_box()
        cdp = page.context.new_cdp_session(page)
        pts = [{"x": box["x"] + 100, "y": box["y"] + 150, "id": 1}, {"x": box["x"] + 260, "y": box["y"] + 280, "id": 2}, {"x": box["x"] + 150, "y": box["y"] + 430, "id": 3}]
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts}); page.wait_for_timeout(300); snap()
        page.wait_for_timeout(900); snap(); page.wait_for_timeout(2400); snap()
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        page.locator(".segmented button", has_text="Teams").click(); click("Teams bilden"); snap()
    end()
    return shots

def add_players(page):
    page.click(".pill-btn"); page.wait_for_selector(".modal")
    while page.locator(".player-row").count() < len(NAMES): page.get_by_role("button", name="➕ Spieler hinzufügen").click()
    for i, n in enumerate(NAMES): page.locator(".player-row input").nth(i).fill(n)
    page.get_by_role("button", name="Fertig").click()

# ------------------------------------------------------------------ Szenen gestalten (HTML → Bild)
CSS = """*{box-sizing:border-box;margin:0}body{width:720px;height:1280px;background:#2E2B33;color:#fff;font-family:'Nunito','DM Sans','Fira Sans',sans-serif;
overflow:hidden;display:flex;flex-direction:column;align-items:center}.top{margin-top:44px;font-size:24px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.7}
.phone{margin-top:26px;width:410px;height:888px;border-radius:44px;overflow:hidden;border:10px solid #111;box-shadow:0 20px 60px rgba(0,0,0,.5);background:#F6F5F3}
.phone img{width:100%;display:block}.cap{position:absolute;left:40px;right:40px;bottom:46px;background:#fff;color:#2E2B33;border-radius:28px;padding:22px 26px 24px;
display:flex;gap:18px;align-items:flex-start;box-shadow:0 10px 30px rgba(0,0,0,.3)}.num{flex:0 0 52px;height:52px;border-radius:50%;background:#E8336E;color:#fff;
font-size:28px;font-weight:900;display:flex;align-items:center;justify-content:center}.txt{font-size:29px;line-height:1.28;font-weight:700}
.center{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 60px}.emo{font-size:190px;line-height:1.1}
.title{font-size:86px;font-weight:900;margin-top:20px;line-height:1}.tag{font-size:36px;margin-top:24px;opacity:.85;line-height:1.3}.pill{margin-top:40px;background:#E8336E;
border-radius:999px;padding:14px 30px;font-size:30px;font-weight:800}.brand{position:absolute;bottom:48px;font-size:26px;font-weight:800;opacity:.55}"""

def frame(page, html, out):
    page.set_content(f"<html><head><meta charset='utf-8'><style>{CSS}</style></head><body>{html}</body></html>")
    page.wait_for_timeout(60); page.screenshot(path=str(out), type="jpeg", quality=92)

def scenes_for(page, game, shots):
    title = S(f"game.{game}.title"); rules = S(f"game.{game}.rules").split("|")
    lo, hi = RANGE.get(game, ("2", "20"))
    out = []
    f = WORK / f"{game}-s0.jpg"
    frame(page, f"<div class='center'><div class='emo'>{EMOJI[game]}</div><div class='title'>{title}</div><div class='tag'>{S(f'game.{game}.tagline')}</div>"
                f"<div class='pill'>👥 {lo}–{hi} Spieler</div></div><div class='brand'>Fremdschämfabrik · So geht's</div>", f); out.append(f)
    for i, rule in enumerate(rules):
        img = shots[min(i, len(shots) - 1)]
        b64 = base64.b64encode(img.read_bytes()).decode()
        f = WORK / f"{game}-s{i + 1}.jpg"
        frame(page, f"<div class='top'>{title} · So geht's</div><div class='phone'><img src='data:image/jpeg;base64,{b64}'></div>"
                    f"<div class='cap'><div class='num'>{i + 1}</div><div class='txt'>{rule}</div></div>", f); out.append(f)
    f = WORK / f"{game}-s9.jpg"
    frame(page, f"<div class='center'><div class='emo'>{EMOJI[game]}</div><div class='title'>Jetzt ihr!</div><div class='tag'>Zurück zur Seite und auf<br><b>„Los geht's“</b> tippen.</div></div>"
                f"<div class='brand'>Fremdschämfabrik</div>", f); out.append(f)
    return out

def encode(game, frames):
    parts = []
    for i, f in enumerate(frames):
        dur = SCENE + (1.2 if 0 < i < len(frames) - 1 else 0)  # Regel-Szenen etwas länger zum Lesen
        tmp = WORK / f"{game}-p{i}.tmp.mp4"; part = WORK / f"{game}-p{i}.mp4"
        vf = f"format=yuv420p,loop=-1:1,trim=duration={dur},fade=t=in:st=0:d={FADE},fade=t=out:st={dur - FADE}:d={FADE},fps={FPS}"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(f), "-vf", vf, "-c:v", "libx264", "-crf", "26",
                        "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", str(FPS), str(tmp)], check=True)
        tmp.rename(part); parts.append(part)
    lst = WORK / f"{game}.txt"; lst.write_text("".join(f"file '{p}'\n" for p in parts))
    tmp = WORK / f"{game}.tmp.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", "-movflags", "+faststart", str(tmp)], check=True)
    shutil.move(tmp, OUT / f"{game}.mp4")

games = sys.argv[1:] or list(EMOJI)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    app = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="de-DE").new_page()
    app.goto(URL); app.wait_for_selector(".game-card"); add_players(app)
    comp = b.new_context(viewport={"width": W, "height": H}).new_page()
    for g in games:
        shots = capture(app, g)
        frames = scenes_for(comp, g, shots)
        encode(g, frames)
        print("✓", g, len(frames), "Szenen")
    b.close()
srv.shutdown()

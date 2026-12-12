"""Run after npm run build:web using Python Playwright and a local Chromium."""
import json
import os
import pathlib
import shutil
import subprocess
import time
import urllib.request
from contextlib import ExitStack
from playwright.sync_api import sync_playwright

SITE = "http://127.0.0.1:3918"
PARTNER = "http://127.0.0.1:3919"
OUT = pathlib.Path("test-results")
OUT.mkdir(exist_ok=True)

def launch(stack, args, **env):
    process = subprocess.Popen(args, stdout=subprocess.PIPE, text=True, env={**os.environ, **env})
    stack.callback(process.wait)
    stack.callback(process.terminate)
    return process

def run(driver, session):
    browser = driver.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width":1280,"height":880})
    ctx.set_default_timeout(6500)
    errors = []
    ctx.on("page",lambda tab: tab.on("pageerror", lambda error: errors.append(str(error))))
    ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith((SITE+"/",PARTNER+"/")) else route.abort())
    ctx.route("**/transactions/*/refresh", lambda route: route.fulfill(json={"intent":{"status":"confirmed"},"matchReason":"Fixture matched"}))
    ctx.route("**/candles",lambda route: route.fulfill(json={"candles":[],"reason":"No fixture history"}))
    ctx.add_init_script('''window.events=[];
    window.addEventListener("velport",e=>events.push(e.detail.type));
    window.adena={
      GetAccount:async()=>({data:{address:"g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae"}}),
      DoContract:async tx=>{window.calls=tx;return {data:{hash:"ab".repeat(32)}}}
    }''')
    page = ctx.new_page()
    page.goto(SITE)
    assert page.get_by_label("Amount in GNOT").input_value()=="0.1"
    page.screenshot(path=str(OUT/"home.png"))
    page.goto(SITE+"/build/widgets")
    page.locator("velport-widget").wait_for()
    page.frames[-1].get_by_text("Get live quote").wait_for()
    page.screenshot(path=str(OUT/"studio.png"))
    page.get_by_text("Floating button",exact=True).click()
    page.get_by_text("Buy token ↗").click()
    page.get_by_text("Buy link",exact=True).click()
    page.get_by_text("Copy sample link").wait_for()
    print("PASS · preview placements",flush=True)
    page.set_viewport_size({"width":390,"height":844})
    page.goto(PARTNER)
    page.wait_for_function("events.includes('loaded')")
    frame = page.frames[-1]
    with page.expect_popup() as wallet:
        frame.get_by_text("Connect Adena",exact=True).click()
    wallet.value.get_by_role("button",name="Connect Adena").click()
    frame.get_by_text("Adena connected").wait_for()
    frame.get_by_text("Get live quote").click()
    frame.get_by_label("Amount in GNOT").fill("0.2")
    page.wait_for_timeout(500)
    assert frame.locator("output").inner_text()=="—" and "quote_received" not in page.evaluate("events")
    frame.get_by_label("Amount in GNOT").fill("0.1")
    frame.get_by_text("Get live quote").click()
    frame.get_by_text("Review purchase").wait_for()
    assert "0.098105" in frame.locator("output").inner_text()
    page.wait_for_timeout(150)
    assert frame.evaluate("document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight+2")
    page.screenshot(path=str(OUT/"partner.png"),full_page=True)
    with page.expect_popup() as win:
        frame.get_by_text("Review purchase").click()
    review = win.value
    review.get_by_text("Connect and review").click()
    review.get_by_text("Sign in Adena",exact=True).wait_for()
    assert "0.1 GNOT" in review.locator("dl").inner_text()
    assert "0.097614 VPTS" in review.locator("dl").inner_text()
    review.screenshot(path=str(OUT/"review.png"),full_page=True)
    review.get_by_text("Sign in Adena",exact=True).click()
    frame.get_by_text("Purchase confirmed").wait_for()
    tx = review.evaluate("calls")
    assert tx["networkInfo"]["chainId"]=="onyx-1"
    assert tx["messages"][-1]["value"]["args"][2]=="100000"
    assert page.evaluate("events")==["loaded","quote_received","review_opened","wallet_connected","signature_requested","submitted","confirmed"],page.evaluate("events")
    review.reload()
    review.get_by_text("Purchase confirmed").wait_for()
    assert review.get_by_text("Sign in Adena").count()==0
    review.close()
    print("PASS · stale quote, two origins, review, mocked Adena, submission and simulated confirmation",flush=True)
    page.evaluate("document.querySelector('velport-widget').destroy()")
    assert not page.locator("velport-widget").count()
    page.goto(PARTNER)
    page.wait_for_function("events.includes('loaded')")
    page.evaluate("""() => {
        const x = document.createElement("velport-widget")
        x.setAttribute("widget-id",document.querySelector("velport-widget").getAttribute("widget-id"))
        x.setAttribute("mode","floating")
        document.body.append(x)
    }""")
    page.get_by_text("Buy token ↗").click()
    page.get_by_text("Close ×").click()
    assert "open" in page.evaluate("events") and "close" in page.evaluate("events")
    page.goto(SITE+"/app/trade")
    page.get_by_text("Get live quote").click()
    page.get_by_label("Output token").select_option(label="GNS")
    page.get_by_text("Indexed history is unavailable",exact=False).wait_for()
    page.wait_for_timeout(500)
    assert "Review in wallet" not in page.locator("body").inner_text()
    for width in [320,390,768,1280]:
        page.set_viewport_size({"width":width,"height":840})
        for path in ["/","/buy/vpts-onyx","/build/widgets","/docs","/app/trade"]:
            page.goto(SITE+path)
            page.wait_for_timeout(160)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,path)
            if width==390 and path=="/": page.screenshot(path=str(OUT/"phone.png"))
    print("PASS · selected pair and responsive widths",flush=True)
    page.goto(SITE+"/buy/vpts-onyx")
    page.get_by_label("Amount in GNOT").fill("0.05")
    page.get_by_text("Get live quote").click()
    page.get_by_text("Review purchase").click()
    page.get_by_text("Connect and review").click()
    page.get_by_text("Sign in Adena",exact=True).wait_for()
    assert "0.05 GNOT" in page.locator("dl").inner_text()
    ctx.add_cookies([{"url":SITE,"name":"velport_session","value":session}])
    page.goto(SITE+"/build/widgets")
    page.get_by_text("Copy embed code",exact=True).wait_for()
    page.get_by_text("Pause purchases").click()
    page.get_by_text("Resume purchases").wait_for()
    page.get_by_text("Resume purchases").click()
    page.get_by_text("Pause purchases").wait_for()
    page.goto(SITE+"/build/links")
    page.locator('[name="amount"]').fill("0.15")
    page.get_by_text("Create link",exact=True).click()
    page.get_by_text("Open new link").click()
    assert page.get_by_label("Amount in GNOT").input_value()=="0.15"
    assert not page.get_by_label("Amount in GNOT").is_editable()
    assert not errors,errors
    print("PASS · founder pause, resume and fixed decimal link",flush=True)
    browser.close()

if __name__=="__main__":
    with ExitStack() as stack:
        fixture = launch(stack,["node","--import","tsx","tests/widget-browser-fixture.mjs"])
        info = json.loads(fixture.stdout.readline())
        launch(stack,["node","apps/embed-demo/server.mjs"],PORT="3919",VELPORT_WEB_ORIGIN=SITE,VELPORT_WIDGET_ID=info["widget"])
        launch(stack,["node","node_modules/next/dist/bin/next","start","apps/web","-p","3918","--hostname","127.0.0.1"],APP_ORIGIN=SITE,VELPORT_API_URL="http://127.0.0.1:3920")
        for i in range(60):
            try:
                with urllib.request.urlopen(SITE+"/api/v1/health",timeout=1) as res:
                    if res.status==200: break
            except OSError: time.sleep(.2)
        with sync_playwright() as pw: run(pw,info["session"])

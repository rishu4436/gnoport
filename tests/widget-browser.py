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

def wait_for_embed(page):
    # No unsafe-eval permission on third party sites. Observe actual SDK events.
    deadline = time.monotonic() + 7
    while time.monotonic() < deadline:
        if "loaded" in page.evaluate("window.events"):
            return
        page.wait_for_timeout(50)
    raise AssertionError("VELPORT embed did not authorize this page")

def run(driver, session):
    browser = driver.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width":1280,"height":880})
    ctx.set_default_timeout(6500)
    errors = []
    ctx.on("page",lambda tab: tab.on("pageerror", lambda error: errors.append(str(error))))
    ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith((SITE+"/",PARTNER+"/")) else route.abort())
    ctx.route("**/transactions/*/refresh", lambda route: route.fulfill(json={"intent":{"status":"confirmed"},"matchReason":"Fixture matched"}))
    ctx.route("**/portfolio/*",lambda route: route.fulfill(json={"assets":[{"symbol":"GNOT","balance":"1000000"},{"symbol":"VPTS","balance":"98122"}]}))
    ctx.route("**/purchase/*/status",lambda route: route.fulfill(json={"status":"confirmed","received":"98122"}))
    ctx.route("**/candles",lambda route: route.fulfill(json={"candles":[],"reason":"No fixture history"}))
    ctx.add_init_script('''window.events=[];
    window.addEventListener("velport",e=>events.push(e.detail.type));
    window.adena={
      GetAccount:async()=>({data:{address:"g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae"}}),
      DoContract:async tx=>{window.calls=tx;return {data:{hash:"ab".repeat(32)}}}
    }''')
    ctx.route("**/bridge/parameters/GNOT",lambda route: route.fulfill(json={"asset":"GNOT","decimals":6,"fee":"5000000","minimum":"10000000","maximum":"25000000000"}))
    page = ctx.new_page()
    api_calls = []
    page.on("request",lambda request: api_calls.append(request.url) if "/api/v1/" in request.url else None)
    page.goto(SITE)
    page.locator("#vision").wait_for()
    assert not page.locator(".purchase-card, .nav-wallet").count()
    assert page.get_by_role("link",name="Create widget").get_attribute("href")=="/build/widgets"
    page.screenshot(path=str(OUT/"home.png"))
    page.locator("#main-nav").get_by_text("Features").click()
    for label,url in [("Buy links","/buy/vpts-onyx"),("Routing","/app/swap"),("Bridge","/app/bridge"),("Widgets","https://harbor-sailing-production.up.railway.app/")]:
        page.get_by_role("button",name=label,exact=True).click()
        assert page.locator("#feature-example .text-link").get_attribute("href")==url
    page.locator("#main-nav").get_by_text("FAQ").click()
    page.locator("#faq summary").last.click()
    page.locator("#faq details[open]").wait_for()
    assert not api_calls,api_calls
    page.locator("header").get_by_role("link",name="Launch app").click()
    page.wait_for_url(SITE+"/app")
    page.get_by_text("Block 1,234",exact=True).wait_for()
    assert not page.locator(".purchase-card").count()
    rows = page.locator(".market-row")
    assert rows.count()==7
    assert page.get_by_role("link",name="Swap TAPX").count()==0
    page.screenshot(path=str(OUT/"markets.png"),full_page=True)
    page.locator(".market-tabs").get_by_text("Newest").click()
    assert rows.first.get_attribute("data-symbol")=="TAPX"
    page.locator(".market-tabs").get_by_text("Trending").click()
    assert rows.first.get_attribute("data-symbol")=="GNS"
    page.get_by_label("Search tokens").fill("astro_token")
    assert rows.count()==1
    page.get_by_role("button",name="Favorite ASTRO").click()
    page.reload()
    page.get_by_text("Block 1,234",exact=True).wait_for()
    page.locator(".market-tabs").get_by_text("Favorites").click()
    assert rows.count()==1 and rows.first.get_attribute("data-symbol")=="ASTRO"
    page.get_by_role("button",name="Details for ASTRO").click()
    assert "/astro_token.ASTRO" in page.get_by_role("dialog").inner_text()
    page.keyboard.press("Escape")
    page.locator(".market-tabs").get_by_text("All tokens").click()
    page.get_by_label("Filter markets").select_option("checkout")
    assert rows.count()==1 and rows.first.get_attribute("data-symbol")=="VPTS"
    page.get_by_label("Filter markets").select_option("swap")
    assert rows.count()==6
    page.get_by_label("Sort by Price").click()
    page.get_by_label("Sort by Price").click()
    assert rows.first.get_attribute("data-symbol")=="DXV"
    page.get_by_role("link",name="Swap ASTRO").click()
    page.wait_for_url("**/app/swap?from=GNOT&to=ASTRO")
    assert page.get_by_label("Output token").input_value().endswith("/astro_token.ASTRO")
    page.get_by_text("Review in wallet").wait_for()
    page.get_by_label("Reverse swap direction").click()
    assert page.get_by_label("Amount in ASTRO").count()==1
    page.goto(SITE+"/app/swap?from=GNOT&to=UNLISTED")
    page.get_by_text("Unsupported swap pair").wait_for()
    assert not page.locator(".purchase-card").count()
    page.locator("#main-nav").get_by_text("Swap",exact=True).click()
    page.wait_for_url(SITE+"/app/swap")
    print("PASS · token markets, rankings, search, favorites, filters and swap links",flush=True)
    assert page.get_by_label("Amount in GNOT").input_value()=="0.1"
    page.screenshot(path=str(OUT/"app.png"))
    print("PASS · marketing navigation, feature destinations and dedicated exchange",flush=True)
    page.get_by_label("Amount in GNOT").fill("0.25")
    page.locator(".widget-switch").get_by_text("Bridge").click()
    page.get_by_text("25 GNOT",exact=True).wait_for()
    page.get_by_label("Bridge amount").fill("9")
    page.get_by_text("Enter an amount within the transfer limits.").wait_for()
    assert not page.get_by_text("Review in wallet").count()
    page.locator(".widget-switch").get_by_text("Swap").click()
    assert page.get_by_label("Amount in GNOT").input_value()=="0.25"
    page.goto(SITE+"/build/widgets")
    page.get_by_text("Review purchase").wait_for()
    page.get_by_label("Use #85edc3").click()
    assert page.locator(".purchase-card").evaluate("el=>el.style.getPropertyValue('--brand')")=="#85edc3"
    page.get_by_label("Mobile preview").click()
    page.wait_for_function("document.querySelector('.preview-slot').offsetWidth<=344")
    page.get_by_label("Desktop preview").click()
    page.screenshot(path=str(OUT/"studio.png"))
    page.get_by_label("Test widget",exact=True).click()
    page.get_by_role("dialog").get_by_text("Review purchase").wait_for()
    page.get_by_label("Close test").click()
    page.get_by_text("Pool & slippage").click()
    page.locator('select[name="fee"]').select_option("0")
    page.get_by_label("Input token key").fill("gno.land/r/gnoswap/gns.GNS")
    assert page.get_by_label("Amount in GNS").input_value()=="0.1"
    page.get_by_label("Input token key").fill("gno.land/r/gnoland/wugnot.wugnot")
    page.locator('select[name="fee"]').select_option("3000")
    page.get_by_text("Pool & slippage").click()
    page.get_by_label("Receive token").select_option(label="GNS · GnoSwap")
    page.get_by_text("Preview only · Save to publish").wait_for()
    assert page.get_by_text("Review purchase").count()==0
    page.get_by_label("Receive token").select_option(label="VPTS · VELPORT")
    page.get_by_text("Floating button",exact=True).click()
    page.get_by_label("Button style").select_option("icon")
    page.get_by_role("button",name="Buy token").click()
    page.get_by_label("Amount in GNOT").wait_for()
    page.get_by_text("Magic link",exact=True).click()
    page.locator(".magic-preview button").click()
    page.get_by_label("Amount in GNOT").wait_for()
    page.get_by_role("button",name="Link",exact=True).click()
    page.get_by_text("Copy sample link").wait_for()
    page.get_by_text("Inline",exact=True).click()
    print("PASS · preview placements",flush=True)
    page.set_viewport_size({"width":390,"height":844})
    page.goto(PARTNER)
    wait_for_embed(page)
    page.locator(".hero [data-film]").click()
    page.locator("#film video").wait_for()
    page.locator("#film [data-replay]").click()
    page.get_by_text("0.2 GNOT wrapped").wait_for()
    page.locator("#replay li button").last.click()
    page.get_by_text("0.196211 VPTS received").wait_for()
    assert page.locator(".stage a").get_attribute("href").endswith("f166ac74a096a3a24fb1dfb58eb874bb81e09c8601cb20abbcd355e54e28d4f7")
    page.locator("#replay [data-buy]").click()
    frame = page.frames[-1]
    with page.expect_popup() as wallet:
        frame.get_by_text("Connect Adena",exact=True).click()
    wallet.value.get_by_role("button",name="Connect Adena").click()
    frame.get_by_text("Adena connected").wait_for()
    frame.get_by_text("25%",exact=True).click()
    assert frame.get_by_label("Amount in GNOT").input_value()=="0.25"
    page.evaluate("events=events.filter(e=>e!=='quote_received')")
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
    review.get_by_text("Received 0.098122 VPTS").wait_for()
    review.get_by_text("Wallet balance").wait_for()
    review.screenshot(path=str(OUT/"receipt.png"),full_page=True)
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
    wait_for_embed(page)
    page.evaluate("""() => {
        const x = document.createElement("velport-widget")
        x.setAttribute("widget-id",document.querySelector("velport-widget").getAttribute("widget-id"))
        x.setAttribute("mode","floating")
        document.body.append(x)
    }""")
    page.get_by_role("button", name="Buy token").click()
    page.get_by_text("Close ×").click()
    assert "open" in page.evaluate("events") and "close" in page.evaluate("events")
    page.goto(SITE+"/app/trade")
    page.get_by_label("Swap settings").click()
    page.get_by_role("button",name="1%",exact=True).click()
    page.get_by_label("Swap settings").click()
    page.get_by_label("Output token").select_option(label="GNS")
    page.get_by_text("Indexed history is unavailable",exact=False).wait_for()
    page.wait_for_timeout(500)
    assert "Review in wallet" not in page.locator("body").inner_text()
    page.get_by_text("Review in wallet").wait_for()
    assert "1%" in page.locator(".terms-body").inner_text()
    page.get_by_label("Reverse swap direction").click()
    assert page.get_by_label("Amount in GNS").count()==1
    for width in [320,390,768,1024,1280]:
        page.set_viewport_size({"width":width,"height":840})
        for path in ["/","/app","/app/swap","/buy/vpts-onyx","/build/widgets","/docs","/app/trade","/app/rewards"]:
            page.goto(SITE+path)
            page.wait_for_timeout(160)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,path)
            if width==390 and path=="/": page.screenshot(path=str(OUT/"phone.png"))
    print("PASS · selected pair and responsive widths",flush=True)
    page.goto(SITE+"/buy/vpts-onyx")
    page.get_by_label("Amount in GNOT").fill("0.05")
    page.get_by_text("Review purchase").click()
    page.get_by_text("Connect and review").click()
    page.get_by_text("Sign in Adena",exact=True).wait_for()
    assert "0.05 GNOT" in page.locator("dl").inner_text()
    page.set_viewport_size({"width":1360,"height":960})
    page.goto(SITE+"/app/rewards?ref=123456abcdef")
    page.get_by_text("Tier progression").wait_for()
    assert page.get_by_label("Invite code").input_value()=="123456abcdef"
    page.screenshot(path=str(OUT/"rewards-public.png"),full_page=True)
    ctx.add_cookies([{"url":SITE,"name":"velport_session","value":session}])
    page.reload()
    page.get_by_text("Join rewards",exact=True).click()
    page.get_by_text("This invitation is invalid",exact=False).wait_for()
    page.get_by_label("Invite code").fill("")
    page.get_by_text("Join rewards",exact=True).click()
    invite=page.get_by_label("Personal invite link")
    assert invite.input_value().startswith(SITE+"/app/rewards?ref=")
    page.reload()
    page.get_by_text("My points",exact=True).click()
    page.get_by_text("Your points history",exact=False).wait_for()
    page.get_by_text("Leaderboard",exact=True).click()
    for width in (320,390,820,1050,1360):
        page.set_viewport_size({"width":width,"height":900})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
        if width in (390,1360): page.screenshot(path=str(OUT/("rewards-"+str(width)+".png")),full_page=True)
    print("PASS · rewards signup, bad invitation, personal link, mobile and desktop",flush=True)
    page.goto(SITE+"/build/widgets")
    page.get_by_text("Copy embed code",exact=True).wait_for()
    page.get_by_text("Edit design").click()
    page.locator(".upload.logo input").set_input_files("apps/web/public/portal.webp")
    page.locator(".upload.banner input").set_input_files("apps/web/public/portal.webp")
    page.locator(".upload.logo img").wait_for()
    page.locator(".upload.banner img").wait_for()
    page.get_by_label("Show mainnet bridge estimates").check()
    page.get_by_label("Use #ffb999").click()
    page.get_by_text("Floating button",exact=True).first.click()
    page.get_by_label("Button style").select_option("icon")
    page.get_by_label("Position").select_option("left")
    page.get_by_text("Save design").click()
    page.get_by_text("Widget saved",exact=True).wait_for()
    page.get_by_text("Check installation",exact=True).click()
    page.get_by_text("Load reported",exact=False).first.wait_for()
    page.get_by_placeholder("e.g. Community launch").fill("Harbor newsletter")
    page.get_by_text("Create tracked link",exact=True).click()
    page.get_by_text("Copy tracked link",exact=True).wait_for()
    page.goto(SITE+"/build/analytics")
    page.get_by_text("Campaign results",exact=True).wait_for()
    page.locator(".campaign-result").first.wait_for()
    assert "127.0.0.1:3919" in page.locator("main").inner_text()
    page.screenshot(path=str(OUT/"campaigns.png"),full_page=True)
    print("PASS · installation, tracked campaign link and funnel",flush=True)
    page.goto(PARTNER)
    wait_for_embed(page)
    page.frames[-1].locator(".widget-banner").wait_for()
    page.frames[-1].locator(".widget-switch").get_by_text("Bridge").click()
    page.frames[-1].get_by_text("25 GNOT",exact=True).wait_for()
    page.frames[-1].locator(".widget-switch").get_by_text("Swap").click()
    page.evaluate("""() => {
        const x=document.createElement("velport-widget")
        x.setAttribute("widget-id",document.querySelector("velport-widget").getAttribute("widget-id"))
        x.setAttribute("mode","floating")
        document.body.append(x)
    }""")
    page.locator("velport-widget button img").wait_for()
    assert page.locator("velport-widget").last.evaluate("el=>el.style.left")=="16px"
    page.goto(SITE+"/build/widgets")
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
    page.locator(".market-art img").wait_for()
    assert page.locator(".purchase-card").evaluate("el=>el.style.getPropertyValue('--brand')")=="#ffb999"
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

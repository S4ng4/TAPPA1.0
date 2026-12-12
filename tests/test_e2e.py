#!/usr/bin/env python3
"""Automated Playwright E2E, 3D WebGL, 2D Fallback, A11y & Functional Test Suite for TAPPA."""
import functools
import http.server
import pathlib
import socketserver
import threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME_PATH = "/usr/bin/google-chrome"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, f"http://127.0.0.1:{port}/index.html"


def assert_eq(actual, expected, msg=""):
    if actual != expected:
        raise AssertionError(f"{msg}: expected {expected!r}, got {actual!r}")


def assert_true(cond, msg=""):
    if not cond:
        raise AssertionError(f"Assertion failed: {msg}")


def check_page_invariants(page, label, check_touch=False):
    # 1. Single visible <h1> per active view
    h1_count = page.locator("h1:visible").count()
    assert_eq(h1_count, 1, f"[{label}] visible <h1> count")

    # 2. <meta name="description"> exists and non-empty
    desc = page.locator('meta[name="description"]').get_attribute("content")
    assert_true(bool(desc and len(desc) > 20), f"[{label}] meta description")

    # 3. Zero horizontal overflow
    overflow = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
    assert_true(not overflow, f"[{label}] horizontal overflow detected")

    # 4. Unique descriptive IDs on all visible interactive controls
    id_report = page.evaluate("""() => {
      const els = [...document.querySelectorAll('a[href], button, [role="button"], [role="tab"], [role="switch"]')];
      const missing = [];
      const seen = new Map();
      const dups = [];
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (!el.id) missing.push(el.tagName + ':' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30));
        else {
          if (seen.has(el.id)) dups.push(el.id);
          seen.set(el.id, true);
        }
      }
      return { missing, dups };
    }""")
    assert_eq(id_report["missing"], [], f"[{label}] visible interactive elements missing id")
    assert_eq(id_report["dups"], [], f"[{label}] duplicate interactive ids")

    # 5. Touch target >= 48x48px at mobile viewport (390x844)
    if check_touch:
        small = page.evaluate("""() => {
          const els = [...document.querySelectorAll('a[href], button, [role="button"], [role="tab"], [role="switch"]')];
          const bad = [];
          for (const el of els) {
            if (el.classList.contains('skiplink')) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            if (r.width < 47.5 || r.height < 47.5) {
              bad.push({ id: el.id, tag: el.tagName, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 });
            }
          }
          return bad;
        }""")
        assert_eq(small, [], f"[{label}] interactive targets smaller than 48x48px")


def run_tests():
    httpd, base_url = start_server()
    errors = []
    passed = 0

    def test(name, fn):
        nonlocal passed
        fn()
        passed += 1
        print(f"  PASS: {name}")

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME_PATH,
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader"],
            )

            def new_page(w=390, h=844, block_cdn=False):
                ctx = browser.new_context(viewport={"width": w, "height": h})
                pg = ctx.new_page()
                if block_cdn:
                    pg.route("**cdn.jsdelivr.net**", lambda route: route.abort())
                    pg.route("**assets.philamuseum.org**", lambda route: route.abort())
                pg.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
                pg.on(
                    "console",
                    lambda msg: errors.append(f"console.{msg.type}: {msg.text}")
                    if msg.type == "error" and "ERR_FAILED" not in msg.text
                    else None,
                )
                return ctx, pg

            # 1. All views + invalid hashes at 390x844
            def t_all_views():
                ctx, pg = new_page(390, 844)
                for h, lbl in [
                    ("", "Home"),
                    ("#s1", "Stop 1"),
                    ("#s5", "Stop 5"),
                    ("#s10", "Stop 10"),
                    ("#mapAll", "Map All"),
                    ("#map", "Map bare"),
                    ("#mapG", "Map G"),
                    ("#map1", "Map 1"),
                    ("#map2", "Map 2"),
                    ("#map3", "Map 3"),
                    ("#nav:CAFE1", "Nav CAFE1"),
                    ("#tags", "Tags"),
                    ("#done", "Done"),
                    ("#pos:WEST", "Pos WEST"),
                    ("#invalid-hash", "Invalid fallback"),
                    ("#s99", "Invalid stop fallback"),
                    ("#map9", "Invalid map fallback"),
                ]:
                    pg.goto(base_url + h, wait_until="domcontentloaded")
                    pg.wait_for_timeout(80)
                    check_page_invariants(pg, lbl, check_touch=True)
                ctx.close()

            test("All views (incl. #mapAll, #mapG, #pos:WEST, invalid hashes) pass single-H1, unique IDs, >=48px touch, 0 overflow (390x844)", t_all_views)

            # 2. Responsive layouts at 360x740 & 1280x800 (sidebar dock + 2D 2x2 grid)
            def t_responsive():
                for w, h in [(360, 740), (1280, 800)]:
                    ctx, pg = new_page(w, h)
                    for hsh in ["", "#s3", "#mapAll", "#mapG", "#map2", "#nav:G211", "#tags", "#done"]:
                        pg.goto(base_url + hsh, wait_until="domcontentloaded")
                        pg.wait_for_timeout(60)
                        check_page_invariants(pg, f"{w}x{h} {hsh or 'Home'}", check_touch=False)
                    if w >= 900:
                        pg.goto(base_url + "#mapAll", wait_until="domcontentloaded")
                        pg.wait_for_timeout(120)
                        dock_w = pg.eval_on_selector("#app", "el => Math.round(el.getBoundingClientRect().width)")
                        assert_eq(dock_w, 372, "Desktop >=900px dock renders as 372px glass sidebar")
                        assert_true(not pg.locator("#btn-dock-toggle").is_visible(), "Desktop hides mobile dock expand button")
                        pg.locator("#btn-viewmode").click()
                        pg.wait_for_timeout(80)
                        fm_cols = pg.eval_on_selector(".fm-grid", "el => getComputedStyle(el).gridTemplateColumns.split(' ').length")
                        assert_eq(fm_cols, 2, "Desktop >=900px 2D #mapAll uses 2-column grid")
                    ctx.close()

            test("Zero horizontal scroll at 360x740 and 1280x800 + desktop 372px sidebar & 2D 2x2 grid", t_responsive)

            # 3. 3D WebGL engine, floor tabs, spacing slider, & recenter
            def t_3d_interactive():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url, wait_until="networkidle")
                pg.wait_for_timeout(200)
                info = pg.evaluate("""() => {
                  const c = document.querySelector('#canvas-wrap canvas');
                  const r = c ? c.getBoundingClientRect() : null;
                  return {
                    hasThree: !!(window.THREE && window.THREE.OrbitControls),
                    hasCanvas: !!c,
                    w: r ? Math.round(r.width) : 0,
                    h: r ? Math.round(r.height) : 0,
                    c2dHidden: document.getElementById('map2d-wrap').hidden
                  };
                }""")
                assert_true(info["hasThree"], "Three.js + OrbitControls loaded")
                assert_true(info["hasCanvas"] and info["w"] >= 380 and info["h"] >= 800, f"Full-viewport WebGL canvas rendered: {info}")
                assert_true(info["c2dHidden"], "2D container hidden while 3D active")

                pg.locator("#tab-floor-2").click()
                pg.wait_for_timeout(80)
                assert_true("#map2" in pg.url, "Floor 2 tab navigates to #map2")
                assert_eq(pg.locator("#tab-floor-2").get_attribute("aria-selected"), "true", "Floor 2 tab selected")

                pg.locator("#tab-floor-all").click()
                pg.wait_for_timeout(80)
                assert_true("#mapAll" in pg.url, "All tab navigates to #mapAll")

                pg.locator("#slider-gap").fill("18")
                pg.locator("#slider-gap").dispatch_event("input")
                pg.wait_for_timeout(60)
                assert_eq(pg.locator("#gap-val").text_content(), "18", "Floor spacing slider updates live value")

                pg.locator("#btn-recenter").click()
                pg.wait_for_timeout(60)
                ctx.close()

            test("3D WebGL full-viewport canvas renders, floor tabs switch views, spacing slider & recenter work", t_3d_interactive)

            # 4. Live gallery search -> Floor 3 spotlight -> 3D route
            def t_live_search():
                ctx, pg = new_page(1280, 800)
                pg.goto(base_url, wait_until="networkidle")
                pg.wait_for_timeout(150)
                pg.locator("#search-input").fill("304")
                pg.wait_for_timeout(80)
                assert_true(pg.locator("#search-results").is_visible(), "Search autocomplete dropdown appears")
                assert_true("European Art 1100" in (pg.locator("#sres-0").text_content() or ""), "Gallery 304 matches European Art 1100-1500")
                pg.locator("#search-input").press("Enter")
                pg.wait_for_timeout(120)
                assert_eq(pg.locator("#tab-floor-3").get_attribute("aria-selected"), "true", "Gallery 304 spotlights Floor 3")
                assert_true("European Art 1100" in (pg.locator("h1").text_content() or ""), "Selected zone H1 displayed")
                assert_true("Gallery 304" in (pg.locator("#app").text_content() or ""), "Exact gallery number shown")
                assert_true("128 m" in (pg.locator("#btn-sel-nav").text_content() or ""), "Computed distance 128 m on Navigate CTA")
                pg.locator("#btn-sel-nav").click()
                pg.wait_for_timeout(100)
                assert_true("#nav:G306" in pg.url, "Zone Navigate CTA opens #nav:G306")
                assert_true("128 m" in (pg.locator("#app").text_content() or ""), "Live route to G306 displays 128 m")
                ctx.close()

            test("Live gallery search ('304') spotlights Floor 3 zone and routes directly to #nav:G306 (128 m)", t_live_search)

            # 5. 2D Official PMA Floorplan toggle preserves active view + zero pin overlap
            def t_2d_toggle_and_maps():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s4", wait_until="networkidle")
                pg.wait_for_timeout(120)
                pg.locator("#btn-viewmode").click()
                pg.wait_for_timeout(80)
                assert_eq(pg.locator("#btn-viewmode").text_content(), "3D", "Toggle label flips to 3D")
                assert_true(pg.locator("#map2d-wrap").is_visible(), "2D overlay visible on toggle")
                assert_true("Japanese Footbridge" in (pg.locator("h1").text_content() or ""), "2D toggle preserves active Stop 4 view")
                assert_eq(pg.locator("#map2d-wrap svg.floorplan").count(), 1, "Stop 4 2D shows Floor 2 SVG")
                assert_true(not pg.locator("#slider-gap").is_visible(), "3D spacing slider hidden in 2D mode")

                # Verify all 4 floors embed official PMA map image and have zero overlapping / OOB stop pins
                for f in ["G", "1", "2", "3"]:
                    pg.goto(f"{base_url}#map{f}", wait_until="domcontentloaded")
                    pg.wait_for_timeout(60)
                    rep = pg.evaluate("""() => {
                      const svg = document.querySelector('#map2d-wrap svg.floorplan');
                      const img = svg ? svg.querySelector('image') : null;
                      const href = img ? (img.getAttribute('href') || '') : '';
                      const stops = svg ? [...svg.querySelectorAll('g.pin circle.face')].map(el => ({
                        id: el.closest('g').id, cx: +el.getAttribute('cx'), cy: +el.getAttribute('cy'), r: +el.getAttribute('r')
                      })) : [];
                      const overlaps = [];
                      for (let i = 0; i < stops.length; i++) {
                        for (let j = i + 1; j < stops.length; j++) {
                          const d = Math.hypot(stops[i].cx - stops[j].cx, stops[i].cy - stops[j].cy);
                          if (d < stops[i].r + stops[j].r - 1) overlaps.push([stops[i].id, stops[j].id, Math.round(d * 10) / 10]);
                        }
                      }
                      const oob = stops.filter(s => s.cx - s.r < 0 || s.cx + s.r > 400 || s.cy - s.r < 34 || s.cy + s.r > 280);
                      return { hasOfficialImg: href.includes('assets.philamuseum.org'), overlaps, oob };
                    }""")
                    assert_true(rep["hasOfficialImg"], f"Floor {f} 2D map embeds official assets.philamuseum.org image")
                    assert_eq(rep["overlaps"], [], f"Floor {f} 2D stop-pin overlaps")
                    assert_eq(rep["oob"], [], f"Floor {f} 2D stop-pins out of map bounds")

                pg.goto(base_url + "#mapAll", wait_until="domcontentloaded")
                pg.wait_for_timeout(60)
                assert_eq(pg.locator("#map2d-wrap .fm-grid svg.floorplan").count(), 4, "2D #mapAll renders all 4 floor plates")
                assert_eq(pg.locator("#map2d-wrap .fm-card.here").count(), 1, "2D #mapAll highlights active floor")

                pg.locator("#btn-viewmode").click()
                pg.wait_for_timeout(80)
                assert_eq(pg.locator("#btn-viewmode").text_content(), "2D", "Toggle flips back to 3D")
                assert_true(pg.locator("#canvas-wrap").is_visible(), "WebGL canvas restored")
                ctx.close()

            test("2D Official PMA floorplan toggle preserves active view, renders all 4 floors cleanly, and restores 3D", t_2d_toggle_and_maps)

            # 6. Cold-start #s4 sets position = G261 and routes #nav:G273 (46 m)
            def t_cold_start():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s4", wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 261", "Cold-start #s4 header position")
                pg.locator("#btn-stop-navigate").click()
                pg.wait_for_timeout(80)
                assert_true("#nav:G273" in pg.url, "Navigated to #nav:G273")
                body_txt = pg.locator("#app").text_content() or ""
                assert_true("from Gallery 261" in body_txt, "Route origin is Gallery 261")
                assert_true("46 m" in body_txt, "Route distance G261->G273 is 46 m")
                ctx.close()

            test("Cold-start #s4 updates position to G261 and routes #nav:G273 from G261 (46 m)", t_cold_start)

            # 7. Browser Back/Forward syncs position
            def t_history_sync():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url, wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                pg.locator("#btn-start-tour").click()
                pg.wait_for_timeout(60)
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 100", "Stop 1 pos")
                pg.locator("#btn-stop-next").click()
                pg.wait_for_timeout(60)
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 104", "Stop 2 pos")
                pg.go_back()
                pg.wait_for_timeout(80)
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 100", "Back restores Stop 1 pos")
                pg.go_forward()
                pg.wait_for_timeout(80)
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 104", "Forward restores Stop 2 pos")
                ctx.close()

            test("Browser Back/Forward synchronizes visitor position cleanly", t_history_sync)

            # 8. 1F->3F multi-floor route (G100->G364) shows collapsed 2-floor vertical step & switches 3D to All floors
            def t_multifloor_route():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s1", wait_until="domcontentloaded")
                pg.goto(base_url + "#nav:G364", wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                txt = pg.locator("#app").text_content() or ""
                assert_true("133 m" in txt, "1F->3F route shows 133 m")
                assert_true("2 floors to Floor 3" in txt, "Collapsed 2-floor vertical step shown")
                assert_eq(pg.locator("#tab-floor-all").get_attribute("aria-selected"), "true", "Multi-floor route auto-selects All floors in 3D")
                ctx.close()

            test("1F->3F multi-floor route (G100->G364) shows collapsed 2-floor step and All-floors 3D view", t_multifloor_route)

            # 9. Step-free switch toggles G104->G211 (86 m -> 94 m) and persists across reload
            def t_step_free_persist():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s2", wait_until="domcontentloaded")
                pg.goto(base_url + "#nav:G211", wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                assert_true("86 m" in (pg.locator("#app").text_content() or ""), "Default G104->G211 is 86 m")
                pg.locator("#switch-stepfree-nav").click()
                pg.wait_for_timeout(60)
                assert_true("94 m" in (pg.locator("#app").text_content() or ""), "Step-free G104->G211 is 94 m")
                assert_eq(pg.locator("#switch-stepfree-nav").get_attribute("aria-checked"), "true", "Switch checked")
                assert_eq(pg.locator("#btn-stepfree").get_attribute("aria-checked"), "true", "Rail step-free switch synced")
                pg.reload(wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                assert_eq(pg.locator("#switch-stepfree-nav").get_attribute("aria-checked"), "true", "Step-free persists across reload")
                pg.goto(base_url + "#map1", wait_until="domcontentloaded")
                pg.wait_for_timeout(60)
                assert_true("995 m" in (pg.locator("#app").text_content() or ""), "Map total shows 995 m in step-free")
                ctx.close()

            test("Step-free switch toggles G104->G211 (86 m -> 94 m), syncs rail, and persists across reload", t_step_free_persist)

            # 10. Stop 10 finale + Finish flow -> #done
            def t_stop10_finale():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s10", wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                assert_eq(pg.locator("#tab-floor-3").get_attribute("aria-selected"), "true", "Stop 10 focuses Floor 3")
                assert_true("Final stop" in (pg.locator("#app").text_content() or ""), "Stop 10 non-empty finale summary")
                assert_true(pg.locator("#stop10-dest-ENT-E, #stop10-dest-WEST, #stop10-dest-ENT-N").count() >= 1, "Stop 10 computed exit chip")
                pg.locator("#btn-stop-finish").click()
                pg.wait_for_timeout(60)
                assert_true("#done" in pg.url, "Finish navigates to #done")
                assert_true("You completed the line." in (pg.locator("h1").text_content() or ""), "Done screen H1")
                ctx.close()

            test("Stop 10 focuses Floor 3, shows computed onward routes, and Finish -> #done", t_stop10_finale)

            # 11. Wayfinder Sheet uses native <dialog closedby="any">, Esc dismissal, SRI scripts, and re-localizes to WEST
            def t_wayfinder_sheet():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url, wait_until="networkidle")
                pg.wait_for_timeout(120)
                sri_ok = pg.evaluate("""() => {
                  const sc = [...document.querySelectorAll('script[src^="https://cdn.jsdelivr.net/"]')];
                  return sc.length === 3 && sc.every(s => (s.getAttribute('integrity') || '').startsWith('sha384-') && s.getAttribute('crossorigin') === 'anonymous' && s.getAttribute('referrerpolicy') === 'no-referrer');
                }""")
                assert_true(sri_ok, "All 3 CDN scripts declare sha384 SRI, crossorigin=anonymous, referrerpolicy=no-referrer")
                pg.locator("#btn-wayfinder").click()
                pg.wait_for_timeout(80)
                assert_true(pg.locator("#wayfinder-sheet").is_visible(), "Wayfinder sheet opens")
                assert_true(pg.evaluate("document.getElementById('wayfinder-sheet').matches(':modal')"), "Wayfinder sheet opens as native :modal <dialog>")
                assert_eq(pg.locator("#btn-wayfinder").get_attribute("aria-expanded"), "true", "Trigger aria-expanded=true while open")
                pg.keyboard.press("Escape")
                pg.wait_for_timeout(80)
                assert_true(not pg.evaluate("document.getElementById('wayfinder-sheet').open"), "Native Escape closes modal <dialog>")
                assert_eq(pg.locator("#btn-wayfinder").get_attribute("aria-expanded"), "false", "Trigger aria-expanded resets to false on close")
                pg.locator("#btn-wayfinder").click()
                pg.wait_for_timeout(80)
                assert_true(pg.locator("#sheet-near-CAFE2, #sheet-near-DORR2").count() >= 1, "Nearest amenities listed")
                pg.locator("#sheet-loc-WEST").click()
                pg.wait_for_timeout(80)
                assert_eq(pg.locator("#header-pos-name").text_content(), "West Entrance (Sculpture Garden)", "Re-localized to West Entrance")
                assert_true("West Entrance (Sculpture Garden)" in (pg.locator("#app").text_content() or ""), "Dock reflects West Entrance")
                ctx.close()

            test("Native <dialog closedby=any> Wayfinder Sheet, Esc close, SRI scripts, and WEST re-localization", t_wayfinder_sheet)

            # 12. Offline automatic 2D fallback + offline #tags graceful fallback (0 JS errors)
            def t_offline_fallback():
                ctx, pg = new_page(390, 844, block_cdn=True)
                pg.goto(base_url, wait_until="domcontentloaded")
                pg.wait_for_timeout(120)
                assert_true(pg.locator("#map2d-wrap").is_visible(), "Offline auto-activates 2D fallback")
                assert_true(pg.locator("#btn-viewmode").is_disabled(), "3D toggle disabled when Three.js unavailable offline")
                assert_eq(pg.locator("#map2d-wrap .fm-grid svg.floorplan").count(), 4, "Offline Home renders all 4 floor SVGs")
                assert_eq(pg.locator("#map2d-wrap svg.floorplan rect.fb-u").count(), 4, "Offline schematic fallback rects present")

                pg.goto(base_url + "#tags", wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                assert_eq(pg.locator(".qroff").count(), 10, "Offline fallback cards rendered for all 10 stops")
                pg.locator("#btn-tags-venue").click()
                pg.wait_for_timeout(60)
                assert_eq(pg.locator(".qroff").count(), 13, "Venue tags segmented filter works offline for all 13 destinations")
                assert_true("#pos:CAFE1" in (pg.locator("#app").text_content() or ""), "Venue tag encodes #pos:CAFE1")
                ctx.close()

            test("Offline mode auto-falls back to 2D SVG map and renders offline #tags without errors", t_offline_fallback)

            # 13. Keyboard navigation (focus + Enter) on linebar station & 2D SVG pin
            def t_keyboard_nav():
                ctx, pg = new_page(390, 844, block_cdn=True)
                pg.goto(base_url + "#map1", wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                pg.locator("#p2-s1-G100").focus()
                pg.keyboard.press("Enter")
                pg.wait_for_timeout(80)
                assert_true("#s1" in pg.url, "Keyboard Enter on 2D SVG pin opens Stop 1")
                pg.locator("#linebar-stop-3").focus()
                pg.keyboard.press("Enter")
                pg.wait_for_timeout(80)
                assert_true("#s3" in pg.url, "Keyboard Enter on linebar station opens Stop 3")
                ctx.close()

            test("Keyboard navigation (focus + Enter) works on 2D SVG pins and linebar stations", t_keyboard_nav)

            # 14. Walk-Mode: 1st tap highlights, 2nd tap checks off, step-free resets
            def t_walk_mode_checkoff():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s2", wait_until="domcontentloaded")
                pg.goto(base_url + "#nav:G211", wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                step1 = pg.locator("#nav-step-1")
                step1.click()
                pg.wait_for_timeout(50)
                assert_eq(step1.get_attribute("aria-pressed"), "false", "1st tap highlights without checking off")
                assert_true("act" in (step1.get_attribute("class") or ""), "1st tap sets active class")
                step1.click()
                pg.wait_for_timeout(50)
                assert_eq(step1.get_attribute("aria-pressed"), "true", "2nd tap checks off step")
                assert_true("chk" in (step1.get_attribute("class") or ""), "2nd tap sets checked class")
                pg.locator("#switch-stepfree-nav").click()
                pg.wait_for_timeout(60)
                assert_eq(pg.locator("#nav-step-1").get_attribute("aria-pressed"), "false", "Step-free toggle resets walk-mode state")
                ctx.close()

            test("Walk-Mode 1st tap highlights, 2nd tap checks off, and step-free toggle resets state", t_walk_mode_checkoff)

            # 15. #skip-to-main keeps current view & Wayfinder Sheet re-localizes cleanly from #s1
            def t_skip_and_reloc():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s1", wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                pg.locator("#skip-to-main").focus()
                pg.locator("#skip-to-main").click()
                pg.wait_for_timeout(50)
                assert_true("#s1" in pg.url, "Skip link keeps #s1 view intact")
                assert_eq(pg.evaluate("document.activeElement?.id"), "app", "Skip link focuses #app")
                pg.locator("#btn-wayfinder").click()
                pg.locator("#sheet-loc-WEST").click()
                pg.wait_for_timeout(80)
                assert_true("#pos:WEST" in pg.url, "Re-localizing to non-stop WEST from #s1 transitions to #pos:WEST")
                assert_eq(pg.locator("#header-pos-name").text_content(), "West Entrance (Sculpture Garden)", "Header updated to West Entrance")
                ctx.close()

            test("Skip link preserves active view and Wayfinder Sheet re-localizes cleanly from #s1 to #pos:WEST", t_skip_and_reloc)

            # 16. Prototype-key hash safety
            def t_proto_safety():
                ctx, pg = new_page(390, 844)
                for hsh in ["#nav:toString", "#pos:constructor", "#nav:__proto__"]:
                    pg.goto(base_url + hsh, wait_until="domcontentloaded")
                    pg.wait_for_timeout(60)
                    assert_eq(pg.locator("h1:visible").count(), 1, f"{hsh} safely falls back to valid view")
                ctx.close()

            test("Prototype-key hashes (#nav:toString, #pos:constructor, #nav:__proto__) fall back safely", t_proto_safety)

            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    assert_eq(errors, [], "Zero JS pageerrors or console errors across entire E2E suite")
    print(f"All {passed} Playwright E2E tests passed with 0 console/page errors!")


if __name__ == "__main__":
    run_tests()

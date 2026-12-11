#!/usr/bin/env python3
"""Automated Playwright E2E, Layout, SVG, A11y & Functional Test Suite for TAPPA."""
import functools
import http.server
import os
import pathlib
import socketserver
import sys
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
    # 1. Single <h1> per active view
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


def check_svg_zone_text_fit(page, label):
    issues = page.evaluate("""() => {
      const problems = [];
      for (const svg of document.querySelectorAll('svg.floorplan')) {
        const zones = [...svg.querySelectorAll('rect.zone')].map(r => ({
          x: parseFloat(r.getAttribute('x')),
          y: parseFloat(r.getAttribute('y')),
          w: parseFloat(r.getAttribute('width')),
          h: parseFloat(r.getAttribute('height'))
        }));
        for (const t of svg.querySelectorAll('text.zonelabel')) {
          const b = t.getBBox();
          const z = zones.find(z => b.x >= z.x - 1 && b.x <= z.x + z.w + 1 && b.y >= z.y - 2 && b.y <= z.y + z.h + 2);
          if (!z) {
            problems.push({ text: t.textContent, reason: 'outside all zones', bbox: { x: b.x, y: b.y, w: b.width, h: b.height } });
            continue;
          }
          if (b.x + b.width > z.x + z.w + 0.5 || b.y + b.height > z.y + z.h + 0.5 || b.x + b.width > 400) {
            problems.push({
              text: t.textContent,
              right: Math.round((b.x + b.width) * 10) / 10,
              zoneRight: z.x + z.w,
              bottom: Math.round((b.y + b.height) * 10) / 10,
              zoneBottom: z.y + z.h
            });
          }
        }
      }
      return problems;
    }""")
    assert_eq(issues, [], f"[{label}] SVG zone label overflow")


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
            browser = p.chromium.launch(executable_path=CHROME_PATH, headless=True)

            def new_page(w=390, h=844, block_cdn=False):
                ctx = browser.new_context(viewport={"width": w, "height": h})
                pg = ctx.new_page()
                if block_cdn:
                    pg.route("**cdn.jsdelivr.net**", lambda route: route.abort())
                    pg.route("**assets.philamuseum.org**", lambda route: route.abort())
                pg.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
                pg.on("console", lambda msg: errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" and "ERR_FAILED" not in msg.text else None)
                return ctx, pg

            # 1. All views (incl. #mapAll, #mapG) + invalid hashes at 390x844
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
                    pg.wait_for_timeout(60)
                    check_page_invariants(pg, lbl, check_touch=True)
                ctx.close()

            test("All views (incl. #mapAll, #mapG) + #pos:WEST + invalid hashes pass single-H1, unique IDs, >=48px touch, 0 overflow (390x844)", t_all_views)

            # 2. Responsive zero horizontal scroll at 360x740 & 1280x800 + desktop split view & 2x2 full-map grid
            def t_responsive():
                for w, h in [(360, 740), (1280, 800)]:
                    ctx, pg = new_page(w, h)
                    for hsh in ["", "#s3", "#mapAll", "#mapG", "#map2", "#nav:G211", "#tags", "#done"]:
                        pg.goto(base_url + hsh, wait_until="domcontentloaded")
                        pg.wait_for_timeout(40)
                        check_page_invariants(pg, f"{w}x{h} {hsh or 'Home'}", check_touch=False)
                    if w >= 900:
                        pg.goto(base_url + "#mapAll", wait_until="domcontentloaded")
                        fm_disp = pg.eval_on_selector(".fm-grid", "el => getComputedStyle(el).display")
                        fm_cols = pg.eval_on_selector(".fm-grid", "el => getComputedStyle(el).gridTemplateColumns.split(' ').length")
                        assert_eq(fm_disp, "grid", "Desktop >=900px #mapAll must use CSS grid")
                        assert_eq(fm_cols, 2, "Desktop >=900px #mapAll must use 2-column grid")
                        pg.goto(base_url + "#s2", wait_until="domcontentloaded")
                        pg.goto(base_url + "#nav:G211", wait_until="domcontentloaded")
                        disp = pg.eval_on_selector(".nsplit", "el => getComputedStyle(el).display")
                        assert_eq(disp, "grid", "Desktop >=900px Navigator must use 2-column CSS grid")
                    ctx.close()

            test("Zero horizontal scroll at 360x740 and 1280x800 + >=900px #mapAll 2x2 grid & Navigator split view", t_responsive)

            # 3. Cold-start #s4 sets position = G261 and routes #nav:G273 (46 m)
            def t_cold_start():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s4", wait_until="domcontentloaded")
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 261", "Cold-start #s4 header position")
                pg.locator("#btn-stop-navigate").click()
                pg.wait_for_timeout(60)
                assert_true("#nav:G273" in pg.url, "Navigated to #nav:G273")
                body_txt = pg.locator("#app").text_content()
                assert_true("from Gallery 261" in body_txt, "Route origin is Gallery 261")
                assert_true("46 m" in body_txt, "Route distance G261->G273 is 46 m")
                ctx.close()

            test("Cold-start #s4 updates position to G261 and routes #nav:G273 from G261 (46 m)", t_cold_start)

            # 4. Browser Back/Forward syncs position
            def t_history_sync():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url, wait_until="domcontentloaded")
                pg.locator("#home-stop-1").click()
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 100", "Stop 1 pos")
                pg.locator("#btn-stop-next").click()
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 104", "Stop 2 pos")
                pg.go_back()
                pg.wait_for_timeout(60)
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 100", "Back restores Stop 1 pos")
                pg.go_forward()
                pg.wait_for_timeout(60)
                assert_eq(pg.locator("#header-pos-name").text_content(), "Gallery 104", "Forward restores Stop 2 pos")
                ctx.close()

            test("Browser Back/Forward synchronizes visitor position cleanly", t_history_sync)

            # 5. Home live map card + #mapAll 4-floor overview + individual official PMA floors + POI bar
            def t_svg_maps():
                ctx, pg = new_page(390, 844)
                # Home shows live official map for active floor (Floor 2 for ENT-E)
                pg.goto(base_url, wait_until="domcontentloaded")
                assert_eq(pg.locator(".fm-card.here svg.floorplan").count(), 1, "Home live current-floor map card")
                assert_eq(pg.locator("svg.floorplan .is-you").count(), 1, "Home live map shows YOU beacon for ENT-E")
                pg.locator("#btn-home-allfloors").click()
                pg.wait_for_timeout(60)
                assert_true("#mapAll" in pg.url, "Home 'All 4 floors' opens #mapAll")
                assert_eq(pg.locator(".fm-grid svg.floorplan").count(), 4, "#mapAll renders all 4 floor plates")
                assert_eq(pg.locator(".fm-card.here").count(), 1, "#mapAll highlights exactly 1 active floor card")
                assert_eq(pg.locator(".fm-card.here .fm-here").count(), 1, "#mapAll shows YOU ARE HERE badge on active floor")
                assert_eq(pg.locator(".fm-grid svg.floorplan .is-you").count(), 1, "#mapAll renders YOU beacon on active floor")
                # Tapping a POI in #mapAll opens inline POI action bar
                pg.locator("#pin-all-f2-CAFE2").click()
                assert_true(pg.locator("#map-poi-bar").is_visible(), "POI action bar visible in #mapAll on CAFE2 tap")
                # Focusing a floor card switches to single-floor view
                pg.locator("#btn-focus-f1").click()
                pg.wait_for_timeout(50)
                assert_true("#map1" in pg.url, "Focus F1 navigates to #map1")
                for f in ["G", "1", "2", "3"]:
                    pg.goto(f"{base_url}#map{f}", wait_until="domcontentloaded")
                    pg.wait_for_timeout(50)
                    assert_true(pg.locator('svg.floorplan [data-core="stairs"]').count() >= 1, f"F{f} STAIRS marker")
                    assert_true(pg.locator('svg.floorplan [data-core="elevator"]').count() >= 1, f"F{f} ELEV marker")
                # Default position ENT-E (Parkway) renders YOU marker on Floor 2
                pg.goto(base_url + "#map2", wait_until="domcontentloaded")
                assert_eq(pg.locator("svg.floorplan .is-you").count(), 1, "Non-stop ENT-E YOU marker on Floor 2")
                # Tapping non-stop POI CAFE2 reveals inline action bar
                pg.locator("#pin-map-f2-CAFE2").click()
                assert_true(pg.locator("#map-poi-bar").is_visible(), "POI action bar visible on CAFE2 tap")
                pg.locator("#btn-poi-nav").click()
                pg.wait_for_timeout(50)
                assert_eq(pg.locator("svg.floorplan .is-you").count(), 1, "Nav ENT-E YOU pin")
                assert_eq(pg.locator("svg.floorplan .is-target").count(), 1, "Nav CAFE2 TARGET pin")
                ctx.close()

            test("Home live map + #mapAll 4-floor overview + all 4 official PMA floors render YOU/TARGET + POI bar", t_svg_maps)

            # 6. 1F->3F route (G100->G364) omits blank Floor 2 map & shows collapsed 2-floor vertical step
            def t_multifloor_collapse():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s1", wait_until="domcontentloaded")
                pg.goto(base_url + "#nav:G364", wait_until="domcontentloaded")
                pg.wait_for_timeout(60)
                svgs = pg.locator("svg.floorplan")
                assert_eq(svgs.count(), 2, "1F->3F route must omit blank Floor 2 plate (expect 2 plates: F1 & F3)")
                labels = [svgs.nth(i).get_attribute("aria-label") for i in range(2)]
                assert_eq(labels, ["Floor 1 schematic map", "Floor 3 schematic map"], "Rendered floor plates")
                assert_true(pg.locator("#nav-transfer-1").is_visible(), "Inline transfer connector shown")
                assert_true("2 floors to Floor 3" in pg.locator("#app").text_content(), "Collapsed 2-floor vertical step")
                # Tap a corridor step to highlight leg on SVG map
                pg.locator("#nav-step-1").click()
                assert_true(pg.locator("svg.floorplan polyline.rl-hl").count() >= 1, "Walk-mode step tap highlights edge segment")
                ctx.close()

            test("1F->3F route omits blank Floor 2 map, shows transfer connector, collapsed step, and highlights leg", t_multifloor_collapse)

            # 7. Step-free switch toggles G104->G211 (86 m -> 94 m) and persists across reload
            def t_step_free_persist():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s2", wait_until="domcontentloaded")
                pg.goto(base_url + "#nav:G211", wait_until="domcontentloaded")
                assert_true("86 m" in pg.locator("#app").text_content(), "Default G104->G211 is 86 m")
                pg.locator("#switch-stepfree-nav").click()
                pg.wait_for_timeout(50)
                assert_true("94 m" in pg.locator("#app").text_content(), "Step-free G104->G211 is 94 m")
                assert_eq(pg.locator("#switch-stepfree-nav").get_attribute("aria-checked"), "true", "Switch checked")
                # Reload and verify persistence
                pg.reload(wait_until="domcontentloaded")
                pg.wait_for_timeout(50)
                assert_eq(pg.locator("#switch-stepfree-nav").get_attribute("aria-checked"), "true", "Step-free persists across reload")
                # Map shows 995 m
                pg.goto(base_url + "#map1", wait_until="domcontentloaded")
                assert_true("995 m" in pg.locator("#app").text_content(), "Map total shows 995 m in step-free")
                ctx.close()

            test("Step-free switch toggles G104->G211 (86 m -> 94 m) and persists across reload", t_step_free_persist)

            # 8. Stop 10 finale + Floor 3 map + Finish flow -> #done
            def t_stop10_finale():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s10", wait_until="domcontentloaded")
                assert_eq(pg.locator("svg.floorplan").count(), 1, "Stop 10 shows Floor 3 map")
                assert_true("Final stop on Line 1" in pg.locator("#app").text_content(), "Stop 10 non-empty summary")
                assert_true(pg.locator("#stop10-dest-ENT-E, #stop10-dest-WEST, #stop10-dest-ENT-N").count() >= 1, "Stop 10 computed exit chip")
                pg.locator("#btn-stop-finish").click()
                pg.wait_for_timeout(50)
                assert_true("#done" in pg.url, "Finish navigates to #done")
                assert_true("You completed the line." in pg.locator("h1").text_content(), "Done screen H1")
                ctx.close()

            test("Stop 10 shows Floor 3 map, non-empty finale with computed onward routes, and Finish -> #done", t_stop10_finale)

            # 9. Wayfinder Sheet re-localizes to WEST and updates live distances
            def t_wayfinder_sheet():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url, wait_until="domcontentloaded")
                pg.locator("#btn-wayfinder").click()
                assert_true(pg.locator("#wayfinder-sheet").is_visible(), "Wayfinder sheet opens")
                assert_true(pg.locator("#sheet-near-CAFE2, #sheet-near-DORR2").count() >= 1, "Nearest amenities listed")
                pg.locator("#sheet-loc-WEST").click()
                pg.wait_for_timeout(50)
                assert_eq(pg.locator("#header-pos-name").text_content(), "West Entrance (Sculpture Garden)", "Re-localized to West Entrance")
                assert_true("from West Entrance (Sculpture Garden)" in pg.locator("#app").text_content(), "Home Go Anywhere updated to West Entrance")
                ctx.close()

            test("Wayfinder Sheet lists live nearest amenities and re-localizes to WEST", t_wayfinder_sheet)

            # 10. Offline #tags & #mapAll graceful fallback + segmented filter
            def t_offline_tags():
                ctx, pg = new_page(390, 844, block_cdn=True)
                pg.goto(base_url + "#tags", wait_until="domcontentloaded")
                pg.wait_for_timeout(80)
                assert_eq(pg.locator(".qroff").count(), 10, "Offline fallback cards rendered for all 10 stops")
                pg.locator("#btn-tags-venue").click()
                pg.wait_for_timeout(50)
                assert_eq(pg.locator(".qroff").count(), 13, "Venue tags segmented filter works offline for all 13 destinations")
                assert_true("#pos:CAFE1" in pg.locator("#app").text_content(), "Venue tag encodes #pos:CAFE1")
                pg.goto(base_url + "#mapAll", wait_until="domcontentloaded")
                pg.wait_for_timeout(60)
                assert_eq(pg.locator(".fm-grid svg.floorplan").count(), 4, "Offline #mapAll renders all 4 floor SVGs")
                assert_true(pg.locator("svg.floorplan rect.fb-u").count() >= 16, "Offline U-shaped schematic fallback present")
                ctx.close()

            test("Offline #tags and #mapAll render graceful fallback without crashing + segmented filter", t_offline_tags)

            # 11. Keyboard navigation (focus + Enter) on SVG pin & linebar button
            def t_keyboard_nav():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#map1", wait_until="domcontentloaded")
                pg.locator("#pin-map-f1-G100").focus()
                pg.keyboard.press("Enter")
                pg.wait_for_timeout(60)
                assert_true("#s1" in pg.url, "Keyboard Enter on SVG pin opens Stop 1")
                pg.locator("#linebar-stop-3").focus()
                pg.keyboard.press("Enter")
                pg.wait_for_timeout(60)
                assert_true("#s3" in pg.url, "Keyboard Enter on linebar station opens Stop 3")
                ctx.close()

            test("Keyboard navigation (focus + Enter) works on SVG pins and linebar stations", t_keyboard_nav)

            # 12. Walk-Mode: 1st tap highlights (no strike-through), 2nd tap checks off, step-free resets
            def t_walk_mode_checkoff():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s2", wait_until="domcontentloaded")
                pg.goto(base_url + "#nav:G211", wait_until="domcontentloaded")
                step1 = pg.locator("#nav-step-1")
                step1.click()
                pg.wait_for_timeout(40)
                assert_eq(step1.get_attribute("aria-pressed"), "false", "1st tap highlights without checking off")
                assert_true("act" in (step1.get_attribute("class") or ""), "1st tap sets active class")
                step1.click()
                pg.wait_for_timeout(40)
                assert_eq(step1.get_attribute("aria-pressed"), "true", "2nd tap checks off step")
                assert_true("chk" in (step1.get_attribute("class") or ""), "2nd tap sets checked class")
                pg.locator("#switch-stepfree-nav").click()
                pg.wait_for_timeout(50)
                assert_eq(pg.locator("#nav-step-1").get_attribute("aria-pressed"), "false", "Step-free toggle resets walk-mode state")
                ctx.close()

            test("Walk-Mode 1st tap highlights, 2nd tap checks off, and step-free toggle resets state", t_walk_mode_checkoff)

            # 13. #skip-to-main keeps current view & Wayfinder Sheet re-localizes cleanly from #s1
            def t_skip_and_reloc():
                ctx, pg = new_page(390, 844)
                pg.goto(base_url + "#s1", wait_until="domcontentloaded")
                pg.locator("#skip-to-main").focus()
                pg.locator("#skip-to-main").click()
                pg.wait_for_timeout(40)
                assert_true("#s1" in pg.url, "Skip link keeps #s1 view intact")
                assert_eq(pg.evaluate("document.activeElement?.id"), "app", "Skip link focuses #app")
                pg.locator("#btn-wayfinder").click()
                pg.locator("#sheet-loc-WEST").click()
                pg.wait_for_timeout(60)
                assert_true("#pos:WEST" in pg.url, "Re-localizing to non-stop WEST from #s1 transitions to #pos:WEST")
                assert_eq(pg.locator("#header-pos-name").text_content(), "West Entrance (Sculpture Garden)", "Header updated to West Entrance")
                ctx.close()

            test("Skip link preserves active view and Wayfinder Sheet re-localizes cleanly from #s1 to #pos:WEST", t_skip_and_reloc)

            # 14. Prototype-key hash safety + official PMA image overlay & stop-pin bounds/non-overlap across all 4 floors
            def t_proto_and_svg_overlay():
                ctx, pg = new_page(390, 844)
                for hsh in ["#nav:toString", "#pos:constructor", "#nav:__proto__"]:
                    pg.goto(base_url + hsh, wait_until="domcontentloaded")
                    pg.wait_for_timeout(40)
                    assert_eq(pg.locator("h1:visible").count(), 1, f"{hsh} safely falls back to valid view")
                for f in ["G", "1", "2", "3"]:
                    pg.goto(f"{base_url}#map{f}", wait_until="domcontentloaded")
                    pg.wait_for_timeout(50)
                    rep = pg.evaluate("""() => {
                      const svg = document.querySelector('svg.floorplan');
                      const img = svg.querySelector('image');
                      const href = img ? (img.getAttribute('href') || '') : '';
                      const stops = [...svg.querySelectorAll('g.pin circle.face')].map(el => ({
                        id: el.closest('g').id, cx: +el.getAttribute('cx'), cy: +el.getAttribute('cy'), r: +el.getAttribute('r')
                      }));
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
                    assert_true(rep["hasOfficialImg"], f"Floor {f} embeds official assets.philamuseum.org map image")
                    assert_eq(rep["overlaps"], [], f"Floor {f} stop-pin overlaps")
                    assert_eq(rep["oob"], [], f"Floor {f} stop-pins out of map bounds")
                ctx.close()

            test("Prototype-key hashes fall back safely and all 4 floors embed official PMA maps with zero stop-pin overlap", t_proto_and_svg_overlay)

            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    assert_eq(errors, [], "Zero JS pageerrors or console errors across entire E2E suite")
    print(f"All {passed} Playwright E2E tests passed with 0 console/page errors!")


if __name__ == "__main__":
    run_tests()

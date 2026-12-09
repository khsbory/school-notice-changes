import functools
import hashlib
import os
from pathlib import Path
import threading
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import expect, sync_playwright


APP = Path(__file__).resolve().parents[1]
AXE_HASH = "29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c"
ORIGINAL = (
    "이번 주에는 책을 읽습니다. 비가 오면 5월 2일 오후 2시에 강당에서 모입니다. "
    "책은 2권씩 나눕니다. 활동을 마칩니다."
)
REVISED = (
    "이번 주에는 책을 읽습니다. 비가 오면 5월 3일 오후 3시에 체육관에서 모입니다. "
    "책은 3권씩 나눕니다. 활동을 마칩니다."
)


def tiered_notice(number):
    return "\n\n".join([
        f"5학년은 🧤 장갑을 {number}켤레 받습니다.",
        "준비물 안내.",
        f"비가 오면 표찰은  {number}장입니다.",
        f"2학년 1반은 실을 {number}개 받습니다.",
        f"전교생은 상자를 {number}개 받습니다.",
    ])


class StaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class BrowserUI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not (APP / "dist/index.html").is_file():
            raise RuntimeError("Run npm run build before browser tests")

        cls.playwright = sync_playwright().start()
        cls.addClassCleanup(cls.playwright.stop)
        chromium_path = os.environ.get("CHROMIUM_EXECUTABLE")
        options = {"executable_path": chromium_path} if chromium_path else {}
        cls.browser = cls.playwright.chromium.launch(headless=True, **options)
        cls.addClassCleanup(cls.browser.close)

        handler = functools.partial(StaticHandler, directory=APP / "dist")
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        cls.addClassCleanup(server.server_close)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        cls.addClassCleanup(server.shutdown)
        cls.url = f"http://127.0.0.1:{server.server_port}"

    def setUp(self):
        self.open_context()

    def open_context(self, **options):
        self.context = self.browser.new_context(viewport={"width": 1000, "height": 600}, **options)
        self.addCleanup(self.context.close)
        self.context.set_default_timeout(2000)
        self.context.route("**/*", lambda route: (
            route.continue_() if route.request.url.startswith(self.url + "/") else route.abort()
        ))
        self.page = self.context.new_page()
        self.requests = []
        self.page.on("request", lambda request: self.requests.append(request.url))
        self.page_errors = []
        self.page.on("pageerror", lambda error: self.page_errors.append(str(error)))

    def open(self):
        response = self.page.goto(self.url, wait_until="networkidle")
        self.assertEqual(response.status, 200)
        expect(self.page.get_by_role("heading", level=1)).to_have_count(1)
        expect(self.page.get_by_role("main")).to_have_count(1)
        self.assertIn(self.url + "/app.js", self.requests)
        self.assertIn(self.url + "/engine.js", self.requests)
        self.assertEqual(self.page_errors, [])

    def notice(self, original=ORIGINAL, revised=REVISED):
        self.page.get_by_label("원문 붙여넣기").fill(original)
        self.page.get_by_label("수정본 붙여넣기").fill(revised)
        self.page.get_by_label("학년", exact=True).select_option("2")
        self.page.get_by_label("반", exact=True).fill("1")

    def submit(self, key="Space"):
        button = self.page.get_by_role("button", name="두 판 비교")
        button.focus()
        self.page.keyboard.press(key)

    def result(self, count=1):
        return self.page.get_by_role(
            "heading", level=2,
            name=f"바뀐 문장 묶음 {count}개",
            exact=True,
        )

    def focused_and_visible(self, target):
        expect(target).to_be_focused()
        expect(target).to_be_in_viewport()

    def axe_snapshot(self, name):
        axe_setting = os.environ.get("AXE_CORE_PATH")
        axe = Path(axe_setting) if axe_setting else None
        if not axe or not axe.is_file():
            raise RuntimeError("Set AXE_CORE_PATH to the offline axe-core 4.14.1 script")
        if hashlib.sha256(axe.read_bytes()).hexdigest() != AXE_HASH:
            raise RuntimeError("Offline axe-core SHA-256 does not match the dependency receipt")
        self.page.add_script_tag(path=axe)
        audit = self.page.evaluate("""async () => ({
            version: axe.version,
            violations: (await axe.run()).violations.map(({id, nodes}) =>
                ({id, targets: nodes.map(node => node.target)}))
        })""")
        self.assertEqual(audit["version"], "4.14.1")
        self.assertEqual(audit["violations"], [], f"{name} axe snapshot")

    def assert_disclosure_ax(self, session, summary, name, expanded):
        expect(summary).to_have_accessible_name(name)
        nodes = session.send("Accessibility.getFullAXTree")["nodes"]
        matches = [node for node in nodes if not node["ignored"]
                   and node.get("name", {}).get("value") == name
                   and any(prop["name"] == "expanded" for prop in node.get("properties", []))]
        self.assertEqual(len(matches), 1)
        node = matches[0]
        self.assertEqual(node["role"]["value"], "DisclosureTriangle")
        properties = {prop["name"]: prop["value"].get("value") for prop in node["properties"]}
        self.assertIs(properties["expanded"], expanded)

    def test_01_keyboard_skips_focus_and_scroll(self):
        self.open()
        expect(self.page.locator("html")).to_have_attribute("lang", "ko")
        expect(self.page.get_by_role("banner")).to_have_count(1)
        expect(self.page.get_by_role("contentinfo")).to_have_count(1)
        skip_main = self.page.get_by_role("link", name="본문 바로가기")
        expect(skip_main).to_have_attribute("href", "#main")
        self.page.keyboard.press("Tab")
        expect(skip_main).to_be_focused()
        self.page.keyboard.press("Enter")
        self.focused_and_visible(self.page.locator("#main"))
        expect(self.page.get_by_role("link", name="결과로 건너뛰기")).to_have_count(0)
        self.page.keyboard.press("Tab")
        expect(self.page.get_by_label("원문 붙여넣기")).to_be_focused()
        self.notice()
        self.submit("Enter")
        self.focused_and_visible(self.result())
        skip = self.page.get_by_role("link", name="결과로 건너뛰기")
        skip.focus()
        self.page.keyboard.press("Enter")
        self.focused_and_visible(self.result())
        self.page.keyboard.press("Tab")
        expect(self.page.get_by_role("link", name="입력으로 돌아가기")).to_be_focused()
        self.page.keyboard.press("Enter")
        self.focused_and_visible(self.page.get_by_role("heading", name="두 판 입력", exact=True))

    def test_02_paragraph_rewrites_highlights_condition_and_empty_status(self):
        self.open()
        self.notice()
        self.submit()
        heading = self.result()
        self.focused_and_visible(heading)
        results = self.page.get_by_role("region", name=heading.inner_text(), exact=True)
        expect(results).to_have_attribute("aria-busy", "false")
        self.assertIsNone(results.get_attribute("aria-live"))
        expect(results.locator("[aria-live], [role=status], [role=alert]")).to_have_count(0)
        expect(results.locator("xpath=ancestor::*[@aria-live or @role='status' or @role='alert']")).to_have_count(0)
        cards = results.locator(".change-group > ul > li")
        expect(cards).to_have_count(1)
        card = cards.first
        expect(card.get_by_text("조건 있음", exact=True)).to_be_visible()
        self.assertEqual(card.locator(".source-text").all_text_contents(), [
            "비가 오면 5월 2일 오후 2시에 강당에서 모입니다.", "책은 2권씩 나눕니다.",
            "비가 오면 5월 3일 오후 3시에 체육관에서 모입니다.", "책은 3권씩 나눕니다.",
        ])
        self.assertEqual(card.locator("mark").all_text_contents(), [
            "5월 2일", "오후 2시", "강당", "2", "5월 3일", "오후 3시", "체육관", "3",
        ])
        snapshot = card.aria_snapshot()
        self.assertIn("조건 있음", snapshot)
        self.assertIn("바뀜: 5월 3일, 오후 3시, 체육관", snapshot)
        self.assertIn("바뀜: 3", snapshot)
        expect(results.get_by_text("이번 주에는 책을 읽습니다.", exact=True)).to_have_count(0)
        self.axe_snapshot("results")
        self.notice("같은 문장.", "같은 문장.")
        self.submit()
        self.focused_and_visible(self.result(0))
        expect(self.page.get_by_text("바뀐 문장을 찾지 못했습니다.", exact=True)).to_be_visible()
        expect(self.page.get_by_role("status")).to_have_text("")

    def test_03_exact_shared_evidence_returns_to_invoking_card(self):
        engine = self.engine_with_internal_compare() + """
            export function compareReadingOrder(...args) {
                const result = realCompareReadingOrder(...args);
                return { ...result, defaultCards: [result.defaultCards[0], result.defaultCards[0]] };
            }
        """
        self.route_engine(engine)
        self.open()
        self.notice()
        self.submit()
        self.focused_and_visible(self.result(2))
        cards = self.page.locator(".change-group > ul > li")
        label = "수정본 근거 문장 1"
        href = cards.nth(0).get_by_role("link", name=label, exact=True).get_attribute("href")
        sentence = "비가 오면 5월 3일 오후 3시에 체육관에서 모입니다."
        start = REVISED.index(sentence)
        self.assertTrue(href.endswith(f"-revised-{start}-{start + len(sentence)}"))
        revised = self.page.get_by_role("region", name="수정본", exact=True)
        original = self.page.get_by_role("region", name="원문", exact=True)
        expect(original).to_be_visible()
        target = revised.locator(href)
        expect(target).to_have_count(1)
        for index in (1, 0):
            card = cards.nth(index)
            link = card.get_by_role("link", name=label, exact=True)
            expect(link).to_have_attribute("href", href)
            link.focus()
            self.page.keyboard.press("Enter")
            self.focused_and_visible(target)
            expect(target).to_have_attribute("tabindex", "-1")
            expect(target).to_have_accessible_description("바뀜: 5월 3일, 오후 3시, 체육관")
            self.assertEqual(target.text_content(), sentence)
            self.page.keyboard.press("Tab")
            button = self.page.get_by_role("button", name="변경 카드로 돌아가기")
            self.focused_and_visible(button)
            if index == 1:
                self.axe_snapshot("evidence return focused")
            self.page.keyboard.press("Space")
            self.focused_and_visible(link)
            self.assertTrue(link.evaluate("(link) => document.activeElement === link"))
            expect(button).to_have_count(0)
            self.page.keyboard.press("Shift+Tab")
            self.page.keyboard.press("Shift+Tab")
            expect(card.get_by_role("link", name="원문 근거 문장 1", exact=True)).to_be_focused()
        self.assertEqual(self.page.url.rstrip("/"), self.url)

    def test_04_submit_errors_descriptions_and_cleanup(self):
        self.open()
        self.submit()
        summary = self.page.get_by_role("heading", name="비교할 수 없음", exact=True)
        self.focused_and_visible(summary)
        for label in ["원문 붙여넣기", "수정본 붙여넣기", "학년", "반"]:
            control = self.page.get_by_label(label, exact=True)
            expect(control).to_have_attribute("aria-invalid", "true")
            reference = control.get_attribute("aria-describedby")
            expect(self.page.locator(f'[id="{reference}"]')).to_be_visible()
            self.assertTrue(control.get_attribute("aria-describedby"))
        expect(self.result(0)).to_have_count(0)
        self.axe_snapshot("invalid")
        self.page.get_by_label("원문 붙여넣기").fill("x" * 24001)
        self.page.get_by_label("수정본 붙여넣기").fill("같은 문장.")
        self.page.get_by_label("학년", exact=True).select_option("2")
        self.page.get_by_label("반", exact=True).fill("1")
        self.submit()
        self.focused_and_visible(summary)
        original = self.page.get_by_label("원문 붙여넣기")
        expect(original).to_have_attribute("aria-invalid", "true")
        original.fill("같은 문장.")
        expect(original).to_be_focused()
        expect(summary).to_have_count(0)
        for control in self.page.locator("textarea, select, input").all():
            self.assertIsNone(control.get_attribute("aria-invalid"))
            self.assertIsNone(control.get_attribute("aria-describedby"))
        self.submit()
        self.focused_and_visible(self.result(0))

    def test_05_examples_rerun_in_memory_and_no_new_requests(self):
        self.open()
        original = self.page.get_by_label("원문 붙여넣기")
        revised = self.page.get_by_label("수정본 붙여넣기")
        expect(original).to_have_value("")
        expect(revised).to_have_value("")
        baseline = self.requests[:]
        self.assertIn(self.url + "/examples.js", baseline)
        example = self.page.get_by_role("button", name="예시 1 불러오기", exact=True)
        example.focus()
        self.page.keyboard.press("Space")
        expect(example).to_be_focused()
        self.assertTrue(original.input_value())
        self.assertTrue(revised.input_value())
        expect(self.page.get_by_role("link", name="결과로 건너뛰기")).to_have_count(0)
        self.page.get_by_label("학년", exact=True).select_option("2")
        self.page.get_by_label("반", exact=True).fill("1")
        self.submit()
        expect(self.page.get_by_role("link", name="결과로 건너뛰기")).to_be_visible()
        self.notice("같은 문장.", "같은 문장.")
        self.submit()
        self.focused_and_visible(self.result(0))
        self.assertEqual(self.requests, baseline)
        self.assertEqual(self.page_errors, [])

    def test_06_text_only_injection_missing_side_and_narrow_axe(self):
        self.page.set_viewport_size({"width": 320, "height": 568})
        self.open()
        payload = "<img src=x onerror=window.injected=true>"
        self.notice("공통 안내.", "공통 안내.\n" + payload)
        self.submit()
        expect(self.result()).to_be_focused()
        card = self.page.locator(".change-group li")
        expect(card.get_by_text(payload, exact=True)).to_be_visible()
        expect(card.get_by_text("해당 판에 대응 문장 없음", exact=True)).to_be_visible()
        expect(card.get_by_role("link", name="원문 근거", exact=False)).to_have_count(0)
        expect(self.page.locator("img, [onerror]")).to_have_count(0)
        self.assertIsNone(self.page.evaluate("window.injected"))
        self.assertFalse(any(url.endswith("/x") for url in self.requests))
        expect(self.page.get_by_text("바뀐 문장을 찾지 못했습니다.", exact=True)).to_have_count(0)
        self.assertTrue(self.page.evaluate("document.documentElement.scrollWidth === innerWidth"))
        self.axe_snapshot("narrow results")
        self.notice("공통 안내.\n" + payload, "공통 안내.")
        self.submit()
        expect(card.get_by_text(payload, exact=True)).to_be_visible()
        expect(card.get_by_text("해당 판에 대응 문장 없음", exact=True)).to_be_visible()
        expect(card.get_by_role("link", name="수정본 근거", exact=False)).to_have_count(0)

    def test_07_edit_invalidates_results_and_the_evidence_handle_once(self):
        self.open()
        self.notice()
        self.submit()
        self.page.get_by_role("link", name="수정본 근거 문장 1", exact=True).click()
        expect(self.page.get_by_role("button", name="변경 카드로 돌아가기")).to_be_visible()
        grade = self.page.get_by_label("학년", exact=True)
        grade.focus()
        self.page.evaluate("""() => {
            window.announcements = [];
            new MutationObserver(() => {
                window.announcements.push(document.querySelector('[role=status]').textContent);
            }).observe(document.querySelector('[role=status]'), {childList: true, subtree: true});
        }""")
        grade.select_option("3")
        expect(grade).to_be_focused()
        expect(self.result()).to_have_count(0)
        expect(self.page.get_by_role("button", name="변경 카드로 돌아가기")).to_have_count(0)
        expect(self.page.get_by_role("link", name="결과로 건너뛰기")).to_have_count(0)
        expect(self.page.locator('[id^="evidence-"]')).to_have_count(0)
        status = self.page.get_by_role("status")
        expect(status).to_have_text("다시 비교해 주세요")
        self.page.get_by_label("반", exact=True).fill("2")
        self.page.get_by_label("원문 붙여넣기").press("End")
        self.page.keyboard.type("!")
        self.assertEqual(self.page.evaluate("window.announcements"), ["다시 비교해 주세요"])

    def engine_with_internal_compare(self):
        engine = (APP / "dist/engine.js").read_text(encoding="utf-8")
        wrapper = engine.replace("export function compareReadingOrder(", "function realCompareReadingOrder(", 1)
        self.assertNotEqual(wrapper, engine)
        return wrapper

    def route_engine(self, source):
        self.page.route(self.url + "/engine.js", lambda route: route.fulfill(
            body=source, content_type="text/javascript; charset=utf-8"
        ))

    def hold_comparisons(self):
        self.route_engine(self.engine_with_internal_compare() + """
            window.pending = [];
            export function compareReadingOrder(...args) {
                return new Promise((resolve, reject) => {
                    window.pending.push(fail => {
                        if (fail) reject(new Error('Simulated comparison failure'));
                        else resolve(realCompareReadingOrder(...args));
                    });
                });
            }
        """)

    def test_08_delayed_comparison_busy_stale_results_and_focus_race(self):
        self.hold_comparisons()
        self.open()
        self.notice()
        self.submit()
        status = self.page.get_by_role("status")
        expect(status).to_have_text("비교 중")
        expect(self.page.get_by_role("region", name="비교 결과", exact=True)).to_have_attribute("aria-busy", "true")
        self.assertFalse(status.evaluate("node => Boolean(node.closest('[aria-busy=true]'))"))
        grade = self.page.get_by_label("학년", exact=True)
        grade.focus()
        grade.select_option("3")
        expect(status).to_have_text("다시 비교해 주세요")
        expect(self.page.locator("[aria-busy=true]")).to_have_count(0)
        self.notice()
        self.submit()
        expect(status).to_have_text("비교 중")
        self.page.evaluate("window.pending.shift()()")
        expect(self.result()).to_have_count(0)
        expect(status).to_have_text("비교 중")
        self.page.keyboard.press("Shift+Tab")
        control = self.page.get_by_label("반", exact=True)
        expect(control).to_be_focused()
        self.page.evaluate("window.pending.shift()()")
        expect(self.result()).to_be_visible()
        expect(control).to_be_focused()
        expect(status).to_have_text("")
        expect(self.page.locator("[aria-busy=true]")).to_have_count(0)

        self.submit()
        expect(status).to_have_text("비교 중")
        self.page.evaluate("window.pending.shift()(true)")
        self.focused_and_visible(self.page.get_by_role("heading", name="비교할 수 없음", exact=True))
        expect(self.page.locator("#general-error")).to_be_visible()
        expect(self.page.locator("[aria-busy=true]")).to_have_count(0)
        expect(status).to_have_text("")
        self.assertEqual(self.page.evaluate("window.pending.length"), 0)

    def assert_inert_submission(self):
        self.page.goto(self.url, wait_until="networkidle")
        baseline = self.requests[:]
        self.notice("비공개 원문", "비공개 수정본")
        form = self.page.locator("#comparison")
        form.evaluate("""form => {
            window.submissions = 0;
            form.addEventListener('submit', () => window.submissions++);
        }""")
        navigations = []
        self.page.on("framenavigated", lambda frame: navigations.append(frame.url))
        self.page.get_by_label("반", exact=True).press("Enter")
        button = self.page.get_by_role("button", name="두 판 비교")
        button.focus()
        self.page.keyboard.press("Space")
        self.page.wait_for_load_state("networkidle")
        self.assertEqual(self.requests, baseline)
        self.assertEqual(navigations, [])
        self.assertEqual(self.page.evaluate("window.submissions"), 0)
        self.assertEqual(form.evaluate("form => Array.from(new FormData(form))"), [])
        expect(button).to_be_disabled()

    def test_09_no_javascript_keeps_native_submission_inert(self):
        self.open_context(java_script_enabled=False)
        self.assert_inert_submission()

    def test_10_failed_module_is_inert_then_ready_submit_works(self):
        module = self.url + "/app.js"
        self.page.route(module, lambda route: route.abort())
        self.assert_inert_submission()
        self.assertIn(module, self.requests)
        self.assertNotIn(self.url + "/engine.js", self.requests)
        self.page.unroute(module)
        self.open()
        self.notice()
        button = self.page.get_by_role("button", name="두 판 비교")
        expect(button).to_be_enabled()
        self.assertEqual(self.page.locator("#comparison").evaluate(
            "(form, button) => Array.from(new FormData(form, button))",
            button.element_handle(),
        ), [])
        baseline = self.requests[:]
        self.page.get_by_label("반", exact=True).press("Enter")
        self.focused_and_visible(self.result())
        self.assertEqual(self.requests, baseline)

    def test_11_wheel_while_pending_keeps_focus_and_scroll(self):
        self.page.set_viewport_size({"width": 1000, "height": 400})
        self.hold_comparisons()
        self.open()
        self.notice()
        self.submit()
        status = self.page.get_by_role("status")
        expect(status).to_have_text("비교 중")
        button = self.page.get_by_role("button", name="두 판 비교")
        expect(button).to_be_focused()
        before = self.page.evaluate("scrollY")
        self.page.evaluate("""() => {
            document.addEventListener('wheel', () => {
                document.addEventListener('scrollend', () => {
                    window.wheelEndY = scrollY;
                }, {once: true});
            }, {once: true});
        }""")
        self.page.mouse.move(2, 200)
        self.page.mouse.wheel(0, -200)
        self.page.wait_for_function("before => window.wheelEndY < before", arg=before)
        after_wheel = self.page.evaluate("window.wheelEndY")
        self.page.evaluate("window.pending.shift()()")
        expect(self.result()).to_be_visible()
        expect(button).to_be_focused()
        expect(status).to_have_text("")
        expect(self.page.locator("#results")).to_have_attribute("aria-busy", "false")
        self.assertEqual(self.page.evaluate("scrollY"), after_wheel)

    def test_12_invalid_edits_retain_linked_errors_until_each_field_resolves(self):
        self.open()
        self.notice("", "같은 문장.")
        class_number = self.page.get_by_label("반", exact=True)
        class_number.fill("0")
        self.submit()
        original = self.page.get_by_label("원문 붙여넣기", exact=True)
        summary = self.page.locator("#errors")

        def assert_error(control):
            identifier = control.get_attribute("id")
            expect(control).to_have_attribute("aria-invalid", "true")
            expect(control).to_have_attribute("aria-describedby", identifier + "-error")
            expect(self.page.locator("#" + identifier + "-error")).to_be_visible()
            expect(summary.locator(f'a[href="#{identifier}"]')).to_be_visible()

        original.fill("   \n\t ")
        expect(original).to_be_focused()
        assert_error(original)
        class_number.fill("1.5")
        expect(class_number).to_be_focused()
        assert_error(class_number)
        assert_error(original)
        original.fill("x" * 1201)
        expect(original).to_be_focused()
        assert_error(original)
        expect(self.page.locator("#originalText-error")).to_contain_text("문장이나 구간")
        original.fill("같은 문장.")
        expect(original).to_be_focused()
        self.assertIsNone(original.get_attribute("aria-invalid"))
        self.assertIsNone(original.get_attribute("aria-describedby"))
        expect(summary.locator('a[href="#originalText"]')).to_have_count(0)
        assert_error(class_number)
        class_number.fill("2")
        expect(class_number).to_be_focused()
        self.assertIsNone(class_number.get_attribute("aria-invalid"))
        self.assertIsNone(class_number.get_attribute("aria-describedby"))
        expect(summary).to_be_hidden()
        self.submit()
        self.focused_and_visible(self.result(0))

    def test_13_real_engine_title_audience_and_two_version_navigation(self):
        self.open()
        title = "[2학년 1반 독서 안내]\n"
        other = "\n\n[3학년 독서 안내]\n"
        original = title + "강당에서 사진을 찍습니다." + other + "3학년은 도서관에서 모입니다."
        revised = title + "체육관에서 사진을 찍습니다." + other + "3학년은 교실에서 모입니다."
        self.notice(original, revised)
        self.submit()
        self.focused_and_visible(self.result(2))
        card = self.page.locator("#result-body > div.change-group li")
        expect(self.page.get_by_role("heading", name="우리 아이 학년·반 변경 1개", exact=True)).to_be_visible()
        expect(card.get_by_text("체육관에서 사진을 찍습니다.", exact=True)).to_be_visible()
        other_card = self.page.locator("details.change-group li")
        other_sentence = other_card.get_by_text("3학년은 교실에서 모입니다.", exact=True)
        expect(other_sentence).to_have_count(1)
        expect(other_sentence).to_be_hidden()
        summary = self.page.locator("details.change-group > summary")
        summary.press("Enter")
        expect(other_sentence).to_be_visible()
        summary.press("Space")
        expect(other_sentence).to_be_hidden()
        link = card.get_by_role("link", name="수정본 근거 문장", exact=True)
        old_href = link.get_attribute("href")
        link.press("Enter")
        self.focused_and_visible(self.page.locator(old_href))
        self.assertEqual(self.page.locator(old_href).text_content(), "체육관에서 사진을 찍습니다.")

        room = self.page.get_by_label("반", exact=True)
        room.fill("2")
        self.submit()
        self.focused_and_visible(self.result(2))
        expect(self.page.get_by_role("heading", name="전교 공통 및 기타 변경 1개", exact=True)).to_be_visible()
        expect(card.get_by_text("대상이 적혀 있지 않음", exact=True)).to_have_count(0)
        expect(other_sentence).to_be_hidden()
        expect(self.page.get_by_role("button", name="변경 카드로 돌아가기")).to_have_count(0)
        expect(self.page.locator(old_href)).to_have_count(0)

        room.fill("1")
        self.page.get_by_label("수정본 붙여넣기").fill(revised.replace("체육관", "도서관", 1))
        self.submit()
        self.focused_and_visible(self.result(2))
        href = link.get_attribute("href")
        self.assertNotEqual(href, old_href)
        expect(self.page.locator(old_href)).to_have_count(0)
        link.press("Enter")
        target = self.page.locator(href)
        self.focused_and_visible(target)
        self.assertEqual(target.text_content(), "도서관에서 사진을 찍습니다.")
        self.page.keyboard.press("Tab")
        expect(self.page.get_by_role("button", name="변경 카드로 돌아가기")).to_be_focused()
        self.page.keyboard.press("Space")
        self.focused_and_visible(link)
        self.assertTrue(link.evaluate("(link) => document.activeElement === link"))

    def test_14_split_merge_and_optional_metadata_stays_off_screen(self):
        self.open()
        single = "공통 안내. 강당에서 모여 사진을 찍습니다. 행사가 끝납니다."
        split = "공통 안내. 체육관에서 모입니다. 단체 사진을 찍습니다. 행사가 끝납니다."
        card = self.page.locator(".change-group li")
        for original, revised, counts in [(single, split, (1, 2)), (split, single, (2, 1))]:
            self.notice(original, revised)
            self.submit()
            self.focused_and_visible(self.result())
            for side, count in zip(("원문", "수정본"), counts):
                expect(card.get_by_role("link", name=side + " 근거 문장", exact=False)).to_have_count(count)
            self.assertEqual(card.locator(".source-text").all_text_contents(), [
                text for edition in (original, revised)
                for text in ("강당에서 모여 사진을 찍습니다.", "체육관에서 모입니다.", "단체 사진을 찍습니다.")
                if text in edition
            ])

        self.notice("날짜: 2026-12-10", "날짜: 2026-12-11")
        self.submit()
        self.focused_and_visible(self.result())
        self.assertEqual(card.locator(".source-text").all_text_contents(), ["날짜: 2026-12-10", "날짜: 2026-12-11"])
        self.assertEqual(card.locator("mark").all_text_contents(), ["2026-12-10", "2026-12-11"])
        for value in ("2026-12-10", "2026-12-11"):
            self.assertEqual(self.page.locator("#result-body").text_content().count(value), 4)

    def test_15_tier_counts_order_provenance_and_native_accessibility(self):
        self.open()
        self.notice(tiered_notice(2), tiered_notice(3))
        initial_requests = self.requests[:]
        self.submit()
        self.focused_and_visible(self.result(4))
        body = self.page.locator("#result-body")
        self.assertEqual(body.locator(":scope > .change-group").count(), 3)
        self.assertEqual(body.locator(":scope > div.change-group > h3").all_text_contents(), [
            "우리 아이 학년·반 변경 1개", "전교 공통 및 기타 변경 2개",
        ])
        cards = body.locator(".change-group > ul > li")
        self.assertEqual(cards.locator("h4").all_text_contents(), [f"바뀐 문장 묶음 {n}" for n in range(1, 5)])
        for card, text in zip(cards.all()[:3], [
            "2학년 1반은 실을 3개 받습니다.", "전교생은 상자를 3개 받습니다.", "비가 오면 표찰은  3장입니다.",
        ]):
            expect(card).to_be_visible()
            self.assertEqual(card.locator(".source-text").last.text_content(), text)
        expect(cards.nth(2).get_by_text("대상이 적혀 있지 않음", exact=True)).to_be_visible()
        expect(cards.nth(2).get_by_text("조건 있음", exact=True)).to_be_visible()
        expect(cards.nth(1).get_by_text("대상이 적혀 있지 않음", exact=True)).to_have_count(0)

        section = body.locator("details")
        summary = section.locator("summary")
        other_card = cards.nth(3)
        exact = "5학년은 🧤 장갑을 3켤레 받습니다."
        self.assertEqual(other_card.locator(".source-text").last.text_content(), exact)
        self.assertFalse(other_card.evaluate("node => Boolean(node.closest('[aria-hidden]'))"))
        expect(other_card.locator("[aria-hidden]")).to_have_count(0)
        expect(other_card).to_be_hidden()
        self.assertNotIn("5학년은 🧤 장갑을", body.aria_snapshot())
        expect(body.get_by_role("heading", name="바뀐 문장 묶음 4", exact=True)).to_have_count(0)
        session = self.context.new_cdp_session(self.page)
        self.assert_disclosure_ax(session, summary, "다른 학년 변경 1개, 펼치기", False)
        self.axe_snapshot("tier 3 collapsed")

        last_default_link = cards.nth(2).get_by_role("link").last
        last_default_link.focus()
        self.page.keyboard.press("Tab")
        self.focused_and_visible(summary)
        self.page.keyboard.press("Space")
        expect(other_card).to_be_visible()
        self.assertIn("5학년은 🧤 장갑을", body.aria_snapshot())
        expect(body.get_by_role("heading", name="바뀐 문장 묶음 4", exact=True)).to_be_visible()
        self.assert_disclosure_ax(session, summary, "다른 학년 변경 1개, 접기", True)
        for name in ["원문", "수정본"]:
            expect(body.get_by_role("region", name=name, exact=True)).to_have_count(1)
        for name in ["다른 학년 원래 공지", "다른 학년 수정 공지"]:
            expect(body.get_by_role("region", name=name, exact=True)).to_have_count(1)
            region = section.get_by_role("region", name=name, exact=True)
            expect(region).to_be_visible()
            expect(region.get_by_role("heading", level=4, name=name, exact=True)).to_be_visible()
        self.axe_snapshot("tier 3 expanded")
        self.page.keyboard.press("Enter")
        expect(other_card).to_be_hidden()
        self.focused_and_visible(summary)
        self.assert_disclosure_ax(session, summary, "다른 학년 변경 1개, 펼치기", False)
        self.page.keyboard.press("Enter")
        expect(other_card).to_be_visible()

        return_button = self.page.get_by_role("button", name="변경 카드로 돌아가기")
        for side, name, number in [("original", "원문", 2), ("revised", "수정본", 3)]:
            link = other_card.get_by_role("link", name=f"{name} 근거 문장", exact=True)
            href = link.get_attribute("href")
            text = f"5학년은 🧤 장갑을 {number}켤레 받습니다."
            length = len(text.encode("utf-16-le")) // 2
            self.assertTrue(href.endswith(f"-{side}-0-{length}"))
            target = section.locator(href)
            link.press("Enter")
            self.focused_and_visible(target)
            self.assertEqual(target.text_content(), text)
            expect(target).to_have_accessible_description(f"바뀜: {number}")
            self.page.keyboard.press("Tab")
            self.focused_and_visible(return_button)
            self.page.keyboard.press("Space")
            self.focused_and_visible(link)
            self.assertTrue(link.evaluate("(link) => document.activeElement === link"))
            expect(return_button).to_have_count(0)

        link.press("Enter")
        self.page.keyboard.press("Tab")
        self.focused_and_visible(return_button)
        section.evaluate("details => { details.open = false; }")
        self.focused_and_visible(summary)
        expect(return_button).to_have_count(0)
        expect(other_card).to_be_hidden()
        self.assertEqual(self.requests, initial_requests)
        self.assertEqual(self.page_errors, [])

    def test_16_only_other_grade_is_disclosed_and_input_clears_open_state(self):
        self.open()
        self.notice("5학년은 강당에서 모입니다.", "5학년은 도서관에서 모입니다.")
        self.submit()
        self.focused_and_visible(self.result())
        results = self.page.locator("#result-body")
        expect(results.get_by_text("기본으로 표시할 변경이 없습니다.", exact=True)).to_be_visible()
        expect(results.get_by_text("바뀐 문장을 찾지 못했습니다.", exact=True)).to_have_count(0)
        section = results.locator("details")
        summary = section.locator("summary")
        expect(summary).to_have_accessible_name("다른 학년 변경 1개, 펼치기")
        expect(section.locator("li")).to_be_hidden()
        self.page.keyboard.press("Tab")
        expect(self.page.get_by_role("link", name="입력으로 돌아가기")).to_be_focused()
        self.page.keyboard.press("Tab")
        self.focused_and_visible(summary)
        self.page.keyboard.press("Enter")
        expect(section.locator("li")).to_be_visible()
        link = section.get_by_role("link", name="수정본 근거 문장", exact=True)
        old_href = link.get_attribute("href")
        link.press("Enter")
        self.focused_and_visible(section.locator(old_href))
        room = self.page.get_by_label("반", exact=True)
        room.fill("2")
        expect(room).to_be_focused()
        expect(section).to_have_count(0)
        expect(self.page.locator(old_href)).to_have_count(0)
        expect(self.page.get_by_role("button", name="변경 카드로 돌아가기")).to_have_count(0)
        expect(self.page.get_by_role("status")).to_have_text("다시 비교해 주세요")
        self.submit()
        self.focused_and_visible(self.result())
        expect(summary).to_have_accessible_name("다른 학년 변경 1개, 펼치기")
        expect(section.locator("li")).to_be_hidden()
        summary.press("Space")
        expect(section.locator("li")).to_be_visible()
        self.assertNotEqual(link.get_attribute("href"), old_href)


if __name__ == "__main__":
    unittest.main(verbosity=2)

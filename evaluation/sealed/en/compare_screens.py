"""Compare built result DOM for every English pair, selection and locale."""
import functools
import hashlib
import json
import os
import sys
import threading
from contextlib import ExitStack
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def serve(stack, root):
    server = stack.enter_context(ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    stack.callback(server.shutdown)
    return f'http://127.0.0.1:{server.server_port}/'


def notice(lines, headings):
    return ''.join(('\n' if i in headings or i-1 in headings else ' ') * bool(i) + line for i, line in enumerate(lines))


CAPTURE = '''async pairs => {
  const form = document.querySelector('#comparison');
  const results = document.querySelector('#results');
  const status = document.querySelector('[role=status]');
  if (!form || !results) throw Error('Missing comparison form or results');
  const out = [];
  for (const [original,revised] of pairs) {
    document.querySelector('#originalText').value=original;
    document.querySelector('#revisedText').value=revised;
    for (let grade=1;grade<=6;grade++) for (let cls=1;cls<=2;cls++) {
      document.querySelector('#grade').value=grade;
      document.querySelector('#classNumber').value=cls;
      form.requestSubmit();
      await Promise.resolve();
      await Promise.resolve();
      const title=results.querySelector('#result-title');
      if (results.hidden || !title?.textContent || !results.querySelector('#result-body')?.childElementCount)
        throw Error(`Comparison did not render: ${out.length}`);
      const focus = document.activeElement.id;
      const statusText = status?.textContent ?? '';
      const closed = results.outerHTML;
      const disclosures = [...results.querySelectorAll('details')];
      if(disclosures.some(x=>x.open)) throw Error('Disclosure unexpectedly open');
      for(const d of disclosures) d.open=true;
      const expanded=results.outerHTML;
      for(const d of disclosures) d.open=false;
      out.push([closed,expanded,focus,statusText]);
    }
  }
  return out;
}'''


def local_route(origin):
    def handle(route):
        if route.request.url.startswith(origin):
            route.continue_()
        else:
            route.abort()
    return handle


def main():
    base, candidate = [Path(s).resolve(strict=True) for s in sys.argv[1:]]
    fixtures = Path(__file__).resolve().parent
    counts = {}
    with ExitStack() as stack, sync_playwright() as p:
        origins = [serve(stack, d) for d in (base, candidate)]
        executable = os.environ.get('CHROMIUM_EXECUTABLE')
        browser = p.chromium.launch(**({'executable_path': executable} if executable else {'channel': 'chrome'}))
        try:
            for locale in ('en','ko'):
                pages = []
                for url in origins:
                    page = browser.new_page()
                    page.set_default_timeout(8000)
                    errors = []
                    page.on('pageerror', lambda e, log=errors: log.append(str(e)))
                    page.route('**/*', local_route(url))
                    page.goto(url+'?lang='+locale)
                    page.wait_for_selector('#comparison')
                    assert page.locator('html').get_attribute('lang') == locale
                    pages.append((page,errors))
                for key in ('A','B','C'):
                    pairs = json.loads((fixtures/f'set_{key}.json').read_bytes())['pairs']
                    assert len(pairs)==28
                    texts = [[notice(row[side], row[f'{side}_headings']) for side in ('original','revised')] for row in pairs]
                    left,right=[page.evaluate(CAPTURE,texts) for page,_ in pages]
                    assert len(left)==len(right)==336
                    for i,(a,b) in enumerate(zip(left,right)):
                        if a!=b:
                            raise AssertionError(f'Result DOM mismatch: {key}/{locale} pair {i//12+1}, grade {i%12//2+1}, class {i%2+1}')
                    counts[f'{key}/{locale}']={'equal':len(left),'digest':hashlib.sha256(json.dumps(left,ensure_ascii=False).encode()).hexdigest()}
                for page,errors in pages:
                    assert not errors, errors
                    page.close()
        finally:
            browser.close()
    print(json.dumps({'comparisons':counts,'total':sum(v['equal'] for v in counts.values())},indent=2))


if __name__=='__main__':
    main()

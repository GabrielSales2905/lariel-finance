"""Gera os ícones a partir de docs/mascara.js. Precisa do Playwright e do Chrome instalados."""
from pathlib import Path

from playwright.sync_api import sync_playwright

DOCS = Path(__file__).resolve().parent.parent / "docs"
MONTA = """() => { const n = MASCARA.no, c = MASCARA.cabeca('#4dff9d'); c.setAttribute('transform', 'translate(78 58) scale(1.78)');
  const s = n('svg', { viewBox: '0 0 512 512', xmlns: 'http://www.w3.org/2000/svg' }, [n('rect', { width: 512, height: 512, fill: '#050706' }), c]);
  return new XMLSerializer().serializeToString(s); }"""

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    g = b.new_page()
    g.set_content("<body></body>")
    g.add_script_tag(path=str(DOCS / "mascara.js"))
    svg = g.evaluate(MONTA)
    (DOCS / "icones/icone.svg").write_text(svg, encoding="utf-8", newline="\n")
    for t in (192, 512):
        g.set_viewport_size({"width": t, "height": t})
        g.set_content(f"<style>*{{margin:0}}svg{{display:block;width:{t}px;height:{t}px}}</style>{svg}")
        g.screenshot(path=str(DOCS / f"icones/icone-{t}.png"))
    b.close()
print("ícones gerados")

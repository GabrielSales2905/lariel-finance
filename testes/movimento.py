"""Confere animações, folhas e gráficos: toques rápidos, arrastar, menos movimento, celular lento e saldo negativo.
Uso: python testes/movimento.py [pasta das imagens]"""
import time
import functools
import http.server
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
FOTOS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
falhas = []


class Quieto(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def ok(nome, valor, extra=""):
    print("ok   " if valor else "FALHA", nome, extra)
    if not valor:
        falhas.append(nome)


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quieto, directory=str(RAIZ / "docs")))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://localhost:{srv.server_port}/index.html"
ABA = '.abas a[href="#{}"]'.format

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    erros = []

    def celular(**extra):
        c = b.new_context(**{**p.devices["Pixel 7"], "viewport": {"width": 360, "height": 740}, **extra})
        g = c.new_page()
        g.set_default_timeout(6000)
        g.on("pageerror", lambda e: erros.append(str(e)))
        g.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
        return g

    g = celular()
    g.goto(BASE)
    g.wait_for_selector(".heroi")
    certo = g.evaluate("() => LF.util.grana(LF.semana(LF.preparar(gerarDemo(new Date().toLocaleDateString('sv'))), new Date().toLocaleDateString('sv')).porDia, true)")
    g.wait_for_timeout(1700)
    ok("número do início termina certo", g.inner_text(".heroi .valor") == certo, g.inner_text(".heroi .valor"))

    # toques rápidos: vale o último
    g.evaluate("() => { for (const a of ['contas', 'previsao', 'metas', 'dre', 'contas', 'metas']) { document.querySelector(`.abas a[href='#${a}']`).click(); } }")
    g.wait_for_timeout(700)
    ok("toques rápidos param na última aba", g.inner_text("main h1") == "Dívidas e metas" and g.get_attribute(ABA("metas"), "aria-current") == "page")
    ok("nenhuma animação de troca fica presa", g.evaluate("document.getAnimations().filter(a => (a.effect.pseudoElement || '').startsWith('::view-transition')).length") == 0)

    # card abre a tela certa
    g.click(ABA("inicio"))
    g.wait_for_timeout(450)
    g.click(".cartao.largo")
    g.wait_for_selector("main h1:text-is('Previsão')")
    t0 = time.time()
    while time.time() - t0 < 4 and not g.evaluate("[...document.querySelectorAll('main *')].every(e => !e.style.viewTransitionName)"):
        g.wait_for_timeout(50)
    ok("card leva à previsão e solta o foco", time.time() - t0 < 4, f"{time.time() - t0:.1f} s")

    # seletor 30 dias / 3 meses
    g.click("text=30 dias")
    g.wait_for_timeout(500)
    ok("30 dias", g.get_attribute(".seletor button >> nth=0", "aria-pressed") == "true" and g.locator("main .alvo svg >> text=hoje").count() == 1)
    FOTOS and g.screenshot(path=str(FOTOS / "8_30dias.png"))

    # folha: arrastar pouco volta, arrastar muito fecha, tocar fora fecha
    def abre():
        g.locator(".mesprev .ver", has_text="Ver por categoria").first.click()
        g.wait_for_selector("#folha[open]")
        g.wait_for_timeout(500)
        return g.evaluate("document.querySelector('#folha').getBoundingClientRect().top")

    def soma_matriz(titulo):
        return g.evaluate("""t => { const s = [...document.querySelectorAll('main section')].find(x => x.querySelector('h2') && x.querySelector('h2').textContent === t);
          const n = e => +e.textContent.replace('\\u2212', '-').replace(/\\./g, ''); return [...s.querySelectorAll('tbody tr')].map(r => [r.querySelector('th').textContent, ...[...r.querySelectorAll('td')].map(n)]); }""", titulo)

    def arrasta(y, dy, passos):
        g.mouse.move(150, y + 14)
        g.mouse.down()
        for i in range(1, passos + 1):
            g.mouse.move(150, y + 14 + dy * i / passos)
            g.wait_for_timeout(20)
        g.mouse.up()

    fluxo = soma_matriz("Fluxo de caixa")
    ok("fluxo de caixa na tela fecha", all(abs(sum(l[c] for l in fluxo[:-1]) - fluxo[-1][c]) <= 4 for c in (1, 2, 3, 4)), fluxo[-1])
    topo = abre()
    janeiro = g.evaluate("""() => { const v = t => [...document.querySelectorAll('#folha h3')].filter(h => h.textContent === t).flatMap(h => [...h.nextElementSibling.querySelectorAll('.num')]).reduce((s, e) => s + +e.textContent.replace(/[^0-9]/g, ''), 0);
      return [v('Entra') - v('Sai'), +document.querySelector('#folha .valor-folha').textContent.replace(/[^0-9]/g, '')]; }""")
    ok("entra menos sai bate com o resultado do mês", abs(janeiro[0] - janeiro[1]) <= 6, janeiro)
    arrasta(topo, 50, 12)
    g.wait_for_timeout(450)
    ok("arrastar pouco volta para o lugar", abs(g.evaluate("document.querySelector('#folha').getBoundingClientRect().top") - topo) < 2)
    arrasta(topo, 180, 8)
    g.wait_for_selector("#folha", state="hidden")
    ok("arrastar para baixo fecha", "#previsao" in g.url)
    abre()
    g.mouse.click(150, 30)
    g.wait_for_selector("#folha", state="hidden")
    g.wait_for_timeout(500)
    ok("tocar fora fecha e limpa os dados", g.inner_text("#folha-corpo") == "" and g.evaluate("!(history.state && history.state.folha)"))

    # histórico da DRE
    g.click(ABA("dre"))
    g.wait_for_timeout(900)
    m = {l[0]: l[1:] for l in soma_matriz("Projeção mês a mês")}
    ok("projeção da DRE na tela fecha", all(abs(m["Receita"][c] + m["Trabalho"][c] + m["Viver"][c] + m["Juros"][c] + m["Dívidas"][c] + m["Metas"][c] - m["Sobra"][c]) <= 4 for c in range(4)), m["Sobra"])
    g.click("button[aria-label='Próximo mês']")
    g.wait_for_selector(".mes h1 small")
    g.wait_for_timeout(400)
    ok("DRE de mês futuro é projeção", "Projetado" in g.inner_text(".dre .cab") and g.locator(".rosca").count() == 0)
    g.locator(".mes-barra").first.click()
    g.wait_for_timeout(500)
    ok("tocar na barra abre o mês", "ezembro" not in g.inner_text(".mes h1") and g.locator(".mes-barra").first.evaluate("e => e.classList.contains('aberto')"))

    # dívidas e simulador de acordo
    g.click(ABA("metas"))
    g.click("main .seletor button >> text=Dívidas")
    g.wait_for_selector(".divida")
    g.wait_for_timeout(700)
    FOTOS and g.screenshot(path=str(FOTOS / "8_dividas.png"))
    g.locator(".divida >> text=Simular uma parcela").first.click()
    g.wait_for_selector("#folha[open] input[type=range]")
    antes = g.inner_text("#folha-corpo .situacao")
    g.locator("#folha input[type=range]").evaluate("e => { e.value = e.max; e.dispatchEvent(new Event('input')); }")
    ok("simular muda a resposta na hora", g.inner_text("#folha-corpo .situacao") != antes, g.inner_text("#folha-corpo .situacao"))
    g.wait_for_timeout(450)
    FOTOS and g.screenshot(path=str(FOTOS / "8_acordo.png"))
    g.go_back()
    g.wait_for_selector("#folha", state="hidden")
    g.click(".seletor >> text=Guardar")
    g.wait_for_selector(".meta")
    ok("metas na mesma aba", g.locator(".meta").count() == 3)

    # saldo negativo
    g.evaluate("""() => { const d = gerarDemo; window.gerarDemo = h => { const r = d(h); r.contas[0].saldo = 60; r.contas[1].saldo = 40; r.previsoes = r.previsoes.filter(p => p.id !== 'P01' && p.id !== 'P02'); return r; }; }""")
    g.click("#atualizar")
    g.click(ABA("inicio"))
    g.wait_for_timeout(1500)
    ok("falta na semana aparece em vermelho", g.inner_text(".heroi .titulo").startswith("Vai faltar até ") and "menos" in g.get_attribute(".heroi .valor", "class") and g.inner_text(".heroi .valor").startswith("\u2212"))
    FOTOS and g.screenshot(path=str(FOTOS / "8_negativo_inicio.png"))
    g.click(ABA("previsao"))
    g.wait_for_timeout(1500)
    ok("curva abaixo de zero tem faixa própria", g.locator("main .alvo .curva").count() == 2)
    FOTOS and g.screenshot(path=str(FOTOS / "8_negativo.png"))

    # menos movimento: tudo direto
    r = celular(reduced_motion="reduce")
    r.goto(BASE)
    r.wait_for_selector(".heroi")
    ok("menos movimento: número pronto na hora", r.inner_text(".heroi .valor") == certo and r.locator(".espera").count() == 0)
    r.click(ABA("dre"))
    r.locator(".legenda button").first.click()
    ok("menos movimento: folha abre direto", r.evaluate("document.getAnimations().length") == 0 and r.is_visible("#folha .valor-folha"))

    # celular lento: processador 4 vezes mais fraco
    l = celular()
    l.goto(BASE)
    l.wait_for_timeout(1500)
    l.context.new_cdp_session(l).send("Emulation.setCPUThrottlingRate", {"rate": 4})
    medida = l.evaluate("""async () => { const r = {}; for (const a of ['contas', 'previsao', 'metas', 'dre', 'inicio']) {
      const q = []; let vivo = true, u = performance.now(); (function f(t) { q.push(t - u); u = t; if (vivo) requestAnimationFrame(f); })(u);
      const t0 = performance.now(); document.querySelector(`.abas a[href='#${a}']`).click();
      await new Promise(s => { (function v() { document.querySelector(`.abas a[href='#${a}'][aria-current]`) ? s() : setTimeout(v, 4); })(); });
      const troca = performance.now() - t0; await new Promise(s => setTimeout(s, 900)); vivo = false; q.sort((x, y) => x - y);
      r[a] = { troca: Math.round(troca), tipico: Math.round(q[q.length >> 1]), pior: Math.round(q.at(-1)) }; } return r; }""")
    ok("celular lento troca de tela em menos de 0,4 s", max(m["troca"] for m in medida.values()) < 400, medida)
    ok("sem erro no console", not erros, erros)
    b.close()
print("TUDO CERTO" if not falhas else f"{len(falhas)} FALHAS")
sys.exit(bool(falhas))

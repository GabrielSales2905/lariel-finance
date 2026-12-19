"""Abre o app num Chrome em tamanho de celular, com planilha e leitor de digital simulados.
Uso: python testes/telas.py [pasta das imagens]"""
import functools
import http.server
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
FOTOS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
CODIGO = "#acesso=AKfycbxTESTETESTETESTE123." + "a" * 64
falhas = []


class Quieto(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def ok(nome, valor):
    print("ok   " if valor else "FALHA", nome)
    if not valor:
        falhas.append(nome)


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quieto, directory=str(RAIZ / "docs")))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://localhost:{srv.server_port}/index.html"

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    c = b.new_context(**{**p.devices["Pixel 7"], "viewport": {"width": 360, "height": 740}})
    g = c.new_page()
    g.set_default_timeout(6000)
    erros, pedidos = [], []
    g.on("pageerror", lambda e: erros.append(str(e)))
    g.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    g.on("dialog", lambda d: d.accept())
    foto = lambda n: FOTOS and g.screenshot(path=str(FOTOS / f"{n}.png"))

    # demonstração: abre sem trava
    g.goto(BASE)
    g.wait_for_selector(".heroi")
    ok("demonstração abre sem trava", not g.is_visible("#trava"))
    ok("cinco abas, sem a do robô", g.locator(".abas a").count() == 5)
    ok("quatro cards no início", g.locator(".cartao").count() == 4)
    ok("nada passa da largura", g.evaluate("document.documentElement.scrollWidth") == 360)
    foto("1_inicio")
    bruto = g.evaluate("() => { const d = gerarDemo(new Date().toLocaleDateString('sv')); d.demo = false; return d; }")

    FOTOS and g.screenshot(path=str(FOTOS / "1_inicio_toda.png"), full_page=True)
    # chat
    g.click("#guardiao")
    foto("2_chat")
    g.click(".sugestoes button >> nth=0")
    g.fill("#chat input", "dá pra comprar uma tv de 1.500 reais?")
    g.press("#chat input", "Enter")
    ok("chat responde", g.locator("#chat .balao").count() == 2)
    foto("3_conversa")
    g.click(".nova")
    ok("nova conversa limpa", g.locator("#chat .minha").count() == 0)
    g.go_back()
    g.wait_for_selector("#chat", state="hidden")
    ok("voltar do Android fecha o chat", not g.is_visible("#chat") and g.is_visible(".heroi"))
    for aba in ("contas", "previsao", "metas", "dre"):
        g.click(f'.abas a[href="#{aba}"]')
        g.wait_for_selector(f'.abas a[href="#{aba}"][aria-current]')
        ok(f"tela {aba}", g.is_visible("main h1") and g.evaluate("document.documentElement.scrollWidth") == 360)
        foto("4_" + aba)
        # cada tela abre um detalhe numa folha e fecha pelo "voltar" do Android
        g.locator({"contas": "main .toque", "previsao": ".mesprev .ver", "metas": ".divida .ver", "dre": ".legenda button"}[aba]).first.click()
        g.wait_for_selector("#folha[open] .valor-folha")
        g.wait_for_timeout(500)
        ok(f"detalhe em {aba}", g.evaluate("document.documentElement.scrollWidth") == 360 and g.evaluate("(d => Math.abs(d.getBoundingClientRect().bottom - innerHeight) < 2)(document.querySelector('#folha'))"))
        foto("7_folha_" + aba)
        g.go_back()
        g.wait_for_selector("#folha", state="hidden")
        ok(f"voltar fecha a folha em {aba}", f"#{aba}" in g.url)
        if aba == "previsao":
            ok("três meses na previsão", g.locator(".mesprev").count() == 3)
            FOTOS and g.screenshot(path=str(FOTOS / "4_previsao_toda.png"), full_page=True)

    # trava
    def google(r):
        pedidos.append(json.loads(r.request.post_data)["acao"])
        r.fulfill(json={"ok": True, "dados": bruto}, headers={"Access-Control-Allow-Origin": "*"})
    c.route("https://script.google.com/**", google)
    s = c.new_cdp_session(g)
    s.send("WebAuthn.enable")
    leitor = s.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "transport": "internal", "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})["authenticatorId"]
    dedo = lambda v: s.send("WebAuthn.setUserVerified", {"authenticatorId": leitor, "isUserVerified": v})
    g.goto("about:blank")
    g.goto(BASE + CODIGO)
    g.wait_for_selector("text=Ativar a trava")
    ok("link pede para criar a trava", not pedidos and g.inner_text("main") == "")
    ok("código sai do endereço", "acesso" not in g.url)
    foto("5_ativar")
    g.click("text=Ativar a trava")
    g.wait_for_selector(".heroi")
    ok("depois de ativar, lê a planilha", pedidos == ["dados"])

    dedo(False)
    g.reload()
    g.wait_for_selector("text=Não deu para confirmar")
    ok("digital recusada: nada na tela e nada pedido", g.inner_text("main") == "" and not g.is_visible("#guardiao") and pedidos == ["dados"])
    foto("6_recusada")
    dedo(True)
    g.click("text=Desbloquear")
    g.wait_for_selector(".heroi")
    ok("digital certa abre", not g.is_visible("#trava"))
    g.reload()
    g.wait_for_selector(".heroi")
    ok("reabrir pede a digital sozinho", True)

    # sair e voltar
    sai = """v => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }"""
    g.evaluate(sai, "hidden")
    ok("fora do app, a tela fica coberta", not g.is_visible(".heroi"))
    g.evaluate(sai, "visible")
    ok("volta rápida não pede digital", g.is_visible(".heroi"))
    dedo(False)
    g.evaluate(sai, "hidden")
    g.evaluate("() => { const r = Date.now; Date.now = () => r() + 180000; }")
    g.evaluate(sai, "visible")
    g.wait_for_selector("text=Não deu para confirmar")
    ok("depois de 3 minutos fora, tranca", g.inner_text("main") == "")
    g.click("#trava >> text=Desconectar este celular")
    g.click("#folha .botao >> text=Desconectar")
    g.wait_for_selector(".heroi")
    ok("desconectar apaga tudo", g.evaluate("Object.keys(localStorage).length") == 0 and "fictícios" in g.inner_text("#estado"))

    # celular sem bloqueio de tela
    s.send("WebAuthn.removeVirtualAuthenticator", {"authenticatorId": leitor})
    g.goto("about:blank")
    g.goto(BASE + CODIGO)
    g.wait_for_selector("text=Entrar sem trava")
    ok("celular sem bloqueio avisa", True)
    ok("sem erro no console", not erros)
    print("\n".join(erros))
    b.close()
print("TUDO CERTO" if not falhas else f"{len(falhas)} FALHAS")
sys.exit(bool(falhas))

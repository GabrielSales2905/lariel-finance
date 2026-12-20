"""Envia linhas para a planilha do Lariel Finance. Só biblioteca padrão.

  python ferramentas/enviar.py ler
  python ferramentas/enviar.py copia dados/copia.json
  python ferramentas/enviar.py agenda
  python ferramentas/enviar.py gravar lancamentos dados/arquivo.json [--substituir] [--dados-reais]
         [--periodo 2026-09-01 2026-12-18] [--valer]

Sem --valer, só mostra o que faria. O código de acesso fica em .acesso (fora do Git).
Depois de gravar, a agenda do Gabriel é atualizada junto, se estiver ligada.
Reenviar o mesmo arquivo não duplica: a ponte ignora IDs que já existem.
"""
import argparse
import json
import re
import sys
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


def chamar(corpo: dict) -> dict:
    texto = (RAIZ / ".acesso").read_text(encoding="utf-8").strip()
    achou = re.fullmatch(r"([\w-]{20,})\.([0-9a-f]{64})", texto)
    if not achou:
        sys.exit("O arquivo .acesso não está no formato esperado (implantação.chave).")
    corpo["chave"] = achou[2]
    pedido = urllib.request.Request(
        f"https://script.google.com/macros/s/{achou[1]}/exec",
        data=json.dumps(corpo).encode("utf-8"),
        headers={"Content-Type": "text/plain;charset=utf-8"},
    )
    with urllib.request.urlopen(pedido, timeout=90) as r:
        return json.loads(r.read().decode("utf-8"))


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    a = argparse.ArgumentParser()
    sub = a.add_subparsers(dest="cmd", required=True)
    sub.add_parser("ler")
    sub.add_parser("agenda")
    sub.add_parser("copia").add_argument("arquivo", type=Path)
    g = sub.add_parser("gravar")
    g.add_argument("aba", choices=["lancamentos", "previsoes", "contas", "metas", "dividas", "plano"])
    g.add_argument("arquivo", type=Path)
    g.add_argument("--substituir", action="store_true")
    g.add_argument("--sem-manuais", action="store_true", help="com --substituir, apaga também o que foi lançado pelo app")
    g.add_argument("--dados-reais", action="store_true")
    g.add_argument("--periodo", nargs=2, metavar=("DESDE", "ATE"), help="de quando até quando vão os extratos, AAAA-MM-DD")
    g.add_argument("--valer", action="store_true")
    o = a.parse_args()
    if o.cmd == "ler":
        r = chamar({"acao": "indicadores"})
    elif o.cmd == "agenda":
        r = chamar({"acao": "agenda"})
    elif o.cmd == "copia":
        r = chamar({"acao": "dados"})
        if r.get("ok"):
            o.arquivo.write_text(json.dumps(r["dados"], ensure_ascii=False, indent=1), encoding="utf-8")
            r = {"ok": True, "arquivo": str(o.arquivo)}
    else:
        linhas = json.loads(o.arquivo.read_text(encoding="utf-8"))
        print(f"{len(linhas)} linhas para {o.aba}, modo {'substituir' if o.substituir else 'acrescentar'}")
        if not o.valer:
            print("Simulação: nada foi enviado. Use --valer para gravar.")
            return
        r = chamar({"acao": "gravar", "aba": o.aba, "linhas": linhas, "dadosReais": o.dados_reais,
                    "periodo": dict(zip(("inicio", "ate"), o.periodo)) if o.periodo else None,
                    "modo": "substituir" if o.substituir else "acrescentar", "semManuais": o.sem_manuais})
        if r.get("ok"):
            r["agenda"] = chamar({"acao": "agenda"})
    print(json.dumps(r, ensure_ascii=False, indent=2))
    if not r.get("ok"):
        sys.exit(1)


if __name__ == "__main__":
    main()

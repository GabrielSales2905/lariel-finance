"""Junta o motor de cálculo, a demonstração e a ponte num arquivo só, para colar no Apps Script."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
partes = [RAIZ / "planilha/Codigo.gs", RAIZ / "docs/core.js", RAIZ / "docs/demo.js"]
saida = RAIZ / "planilha/COLAR_NO_APPS_SCRIPT.gs"
saida.write_text("\n".join(p.read_text(encoding="utf-8") for p in partes), encoding="utf-8", newline="\n")
print(f"{saida.name}: {saida.stat().st_size // 1024} KB")

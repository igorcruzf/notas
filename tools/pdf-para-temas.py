"""Converte um PDF de temas (formato: tema, rótulo baixo, rótulo alto, "1", "100")
no formato de importação do Notas: uma linha por tema, "Tema | baixo | alto".

Uso:
    python tools/pdf-para-temas.py caminho/do/arquivo.pdf > meus-temas.txt

Depois, no site: Criar sala > Temas > Importar, e cole o conteúdo do arquivo.
Precisa do PyMuPDF:  pip install pymupdf
"""

import re
import sys

import pymupdf


def blocks(lines):
    """Agrupa as linhas em blocos que terminam no par "1" / "100"."""
    cur = []
    i = 0
    while i < len(lines):
        if lines[i] == "1" and i + 1 < len(lines) and lines[i + 1] == "100":
            yield cur
            cur = []
            i += 2
            continue
        cur.append(lines[i])
        i += 1


def is_noise(line):
    # cabeçalho da página e a fileira de números das cartas ("01  02  03")
    return bool(re.fullmatch(r"(\d{2}\s*)+", line)) or "•" in line


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    doc = pymupdf.open(sys.argv[1])
    text = "\n".join(page.get_text() for page in doc)
    lines = [l.strip() for l in text.splitlines()]
    lines = [l for l in lines if l and not is_noise(l)]
    out = []
    for b in blocks(lines):
        if len(b) >= 3:
            title, lo, hi = " ".join(b[:-2]), b[-2], b[-1]
        elif len(b) == 2:
            title, lo, hi = b[0], b[1], ""
        elif len(b) == 1:
            title, lo, hi = b[0], "", ""
        else:
            continue
        out.append(f"{title} | {lo} | {hi}".rstrip(" |"))
    sys.stdout.reconfigure(encoding="utf-8")
    print("\n".join(out))
    print(f"# {len(out)} temas", file=sys.stderr)


if __name__ == "__main__":
    main()

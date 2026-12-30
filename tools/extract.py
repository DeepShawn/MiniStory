"""Build static reader assets from Knock.pdf. Run at repository root with
python -m pip install PyMuPDF==1.26.6 Pillow==13.0.0 && python tools/extract.py
"""
import json
from pathlib import Path

import pymupdf
from PIL import Image

pdf = pymupdf.open("Knock.pdf")
assets = Path("book")
assets.mkdir(exist_ok=True)
toc = []
for _, label, page in pdf.get_toc():
    title, _, author = label.partition("　")
    toc.append(dict(page=page, title=title, author=author))
stories = [c for c in toc if c["author"]]
assert len(pdf) == 116 and len(stories) == 24

def paragraphs(page, n):
    """Identify body paragraphs from the indents in this edition.

    On story openings the vertical byline occupies a separate left column.
    '+' joins the start of a page to an unfinished paragraph on the last.
    """
    opening = any(c["page"] == n - 1 for c in stories)
    margin = 114.8 if opening else (59.8 if n % 2 else 73.7)
    result = []
    for block in page.get_text("dict", flags=0)["blocks"]:
        for line in block["lines"]:
            x, y = line["bbox"][:2]
            spans = line["spans"]
            text = "".join(s["text"] for s in spans)
            font = spans[0]["font"]
            if y < 60 or (opening and x < 100):
                continue  # front matter heading or vertical title / names
            if n in (112, 113):
                kind = "by" if spans[0]["size"] < 9 else "quote"
            elif y > 525:
                continue  # running footers
            elif font == "MagDisplay":
                kind = "quote"
            elif font == "MagNews":
                kind = "p" if text.startswith("“") else "+"
            else:
                kind = "p" if x > margin + 6 else "+"
            if kind == "+" and result:
                result[-1][1] += text
            else:
                result.append([kind, text])
    return result

def image(pix):
    return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)

def render(page, n):
    target = assets / f"{n}.webp"
    art = bool(page.get_images())
    pix = page.get_pixmap(matrix=pymupdf.Matrix(3.5, 3.5))
    image(pix).save(target, lossless=not art, quality=89, method=4)

body, links = {}, {}
for n, page in enumerate(pdf, 1):
    if n in (6, 7) or 13 <= n <= 113:
        text = paragraphs(page, n)
        if text:
            body[n] = text
    if page.get_links():
        links[n] = []
        for link, item in zip(page.get_links(), page.get_images(), strict=True):
            dest = link["page"] + 1
            rect = link["from"]
            coords = [100 * v / d for v, d in zip(
                (rect.x0, rect.y0, rect.width, rect.height),
                (page.rect.width, page.rect.height) * 2)]
            links[n].append([dest, *[round(v, 3) for v in coords]])
            # The illustrated doors in the printed contents also mark each story.
            pix = pymupdf.Pixmap(pdf, item[0])
            image(pix).resize((96, 212), Image.Resampling.LANCZOS).save(
                assets / f"door-{dest}.webp", quality=88)
    render(page, n)
    print(n, end=" ", flush=True)

assert set(body) == set(range(13, 114)) - {c["page"] for c in stories} - {83, 95, 103} | {6, 7}
assert all(len(body[n]) == 24 for n in (112, 113))
data = dict(total=len(pdf), toc=toc, links=links, body=body)
(assets / "contents.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

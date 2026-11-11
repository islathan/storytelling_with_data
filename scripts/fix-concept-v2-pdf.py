"""Apply formal fixes to the v2 concept PDF (exported from Google Docs).

Usage (tested with pymupdf 2.1, and the Liberation Sans fonts):
    pip install pymupdf
    D=concepts/v2_2026-11-11_game-mode
    python scripts/fix-concept-v2-pdf.py "$D/Orbit_of_History_Storytelling_with_data_Hefel_Sohm.pdf" \
        "$D/Orbit_of_History_Storytelling_with_data_Hefel_Sohm_fixed.pdf"

Positions are hard-coded for the 2026-11-11 export; a new export needs new coordinates.
See concepts/README.md for the list of fixes.
"""
import sys, pymupdf as fitz
src, dst = sys.argv[1], sys.argv[2]
d = fitz.open(src)
FONTS = {"ArialMT": "lsr", "Arial-BoldMT": "lsb"}
FF = {"lsr": "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
      "lsb": "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"}
OBJ = {k: fitz.Font(fontfile=v) for k, v in FF.items()}
_it = fitz.Page.insert_text
def _insert_text(self, pt, txt, fontname, fontsize, **kw):
    return _it(self, pt, txt, fontname=fontname, fontfile=FF[fontname], fontsize=fontsize, **kw)
fitz.Page.insert_text = _insert_text
_ib = fitz.Page.insert_textbox
def _insert_textbox(self, rect, txt, fontname, fontsize, **kw):
    return _ib(self, rect, txt, fontname=fontname, fontfile=FF[fontname], fontsize=fontsize, **kw)
fitz.Page.insert_textbox = _insert_textbox

def spans(p):
    for b in p.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                yield s

def replace(p, pred, new, align_right=False, origin=None, spred=False):
    """Redact every span where pred(text) holds and write `new` at its baseline."""
    todo = [s for s in spans(p) if (pred(s) if spred else pred(s["text"]))]
    assert todo, f"no span on page {p.number+1}"
    for s in todo:
        p.add_redact_annot(fitz.Rect(s["bbox"]), fill=(1, 1, 1))
    p.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE, graphics=fitz.PDF_REDACT_LINE_ART_NONE)
    for s in todo:
        f, size = FONTS[s["font"]], s["size"]
        x, y = origin or s["origin"]
        if align_right:
            x = s["bbox"][2] - OBJ[f].text_length(new, size) - 3  # keep trailing-space gap
        p.insert_text((x, y), new, fontname=f, fontsize=size)
    return todo

# 1. Cover: wrong course
replace(d[0], lambda t: t.startswith("Lecture: Embedded"), "Lecture: Storytelling with Data")

# 2. Contents page: German title and TOC entry
toc = d[1]
replace(toc, lambda t: t.strip() == "Inhaltsverzeichnis", "Contents")
replace(toc, lambda t: t.startswith("Inhaltsverzeichnis​"), "Contents")
# new TOC entry for Sources, one line below "Architecture" (line pitch 15.65 pt)
y = 279.6 - 3.1 + 15.65
toc.insert_text((72.0, y), "Sources", fontname="lsb", fontsize=11)
toc.insert_text((517.2, y), "8", fontname="lsb", fontsize=11)

# 3. Footers: "Seite N" -> "Page N"
for p in d:
    for s in list(spans(p)):
        if s["text"].startswith("Seite "):
            n = s["text"].split()[1]
            replace(p, lambda t, n=n: t.startswith("Seite " + n), f"Page {n}", align_right=True)

# 4. Storyboard table: periods were split mid-number ("1957–196" / "9")
st = d[6]
for start, end in [("1957", "1969"), ("1970", "1989"), ("1990", "2009"), ("2010", "2024")]:
    first = replace(st, lambda t, s0=start: t.startswith(s0 + "–"), start + "–")[0]
    y0 = first["origin"][1]
    # the orphaned last digit sits on the next line (baseline + 13.85)
    replace(st, lambda s, e=end[-1], y0=y0: s["text"].strip() == e and 150 < s["bbox"][0] < 214
            and abs(s["origin"][1] - (y0 + 13.85)) < 1, end, origin=(156.8, y0 + 13.85), spred=True)

# 5. Page 8: stray space before period
replace(d[7], lambda t: t.startswith(" a second web page ."), " a second web page.")

# 6. Sources section on page 8 (free space below the last paragraph)
p8 = d[7]
p8.insert_text((72.0, 405.0), "Sources", fontname="lsr", fontsize=20)
refs = [
    "Kim, Y.-S., Reinecke, K., & Hullman, J. (2017). Explaining the Gap: Visualizing One's "
    "Predictions Improves Recall and Comprehension of Data. Proceedings of the 2017 CHI "
    "Conference on Human Factors in Computing Systems, 1375–1386. ACM. "
    "https://doi.org/10.1145/3025453.3025592",
    "Shneiderman, B. (1996). The Eyes Have It: A Task by Data Type Taxonomy for Information "
    "Visualizations. Proceedings of the IEEE Symposium on Visual Languages, 336–343. "
    "https://doi.org/10.1109/VL.1996.545307",
    "Nefedov, S. Space Missions and 7500 Launches 1957–2024 [Dataset]. Kaggle. "
    "https://www.kaggle.com/datasets/sergionefedov/space-missions-and-7500-launches-1957-2024",
]
y = 425.0
for r in refs:
    rect = fitz.Rect(72.0, y, 523.0, y + 80)
    left = p8.insert_textbox(rect, r, fontname="lsr", fontsize=10.5, lineheight=1.25)
    used = 80 - left  # insert_textbox returns unused height
    y += used + 8

# link the new TOC line to the Sources heading
toc.insert_link({"kind": fitz.LINK_GOTO, "from": fitz.Rect(72.0, 282.6, 523.3, 295.3),
                 "page": 7, "to": fitz.Point(72.0, 380.0)})

d.set_metadata({**d.metadata, "title": "Orbit of History – Spaceflights from 1957–2024",
                "author": "Matthias Hefel, Elias Sohm"})
d.save(dst, garbage=3, deflate=True)

"""Puts the sample's page, code and fonts into one file that opens by itself: ../one-line.html"""
import base64
import pathlib

here = pathlib.Path(__file__).parent
fonts = here.parents[3] / "node_modules" / "@fontsource-variable"
FACES = [
    ("Plus Jakarta Sans Variable", "normal", "plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2"),
    ("Plus Jakarta Sans Variable", "italic", "plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-italic.woff2"),
    ("Fraunces Variable", "italic", "fraunces/files/fraunces-latin-wght-italic.woff2"),
    ("Newsreader Variable", "italic", "newsreader/files/newsreader-latin-wght-italic.woff2"),
]
css = "\n".join(
    f"@font-face{{font-family:'{name}';font-style:{style};font-weight:200 900;"
    f"src:url(data:font/woff2;base64,{base64.b64encode((fonts / file).read_bytes()).decode()}) format('woff2')}}"
    for name, style, file in FACES
)
page = (here / "page.html").read_text(encoding="utf-8")
for mark, text in (
    ("{{FONTS}}", css),
    ("{{PHOTOS}}", (here / "photos.js").read_text(encoding="utf-8")),
    ("{{PLAY}}", (here / "play.js").read_text(encoding="utf-8")),
):
    assert page.count(mark) == 1, mark
    page = page.replace(mark, text)
out = here.parent / "one-line.html"
out.write_text(page, encoding="utf-8", newline="\n")
print(out, f"{len(page) / 1024:.0f} KB")

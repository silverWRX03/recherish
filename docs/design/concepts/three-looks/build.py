"""Puts each sample's page, code and fonts into one file that opens by itself: ../party.html and so on."""
import base64
import json
import pathlib
import sys

here = pathlib.Path(__file__).resolve().parent
root = next((p for p in here.parents if (p / "node_modules" / "@fontsource-variable").is_dir()), None)
if len(sys.argv) < 2 and not root:
    sys.exit("The fonts come from the repo's node_modules: run npm ci first.")
fonts = (pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / "node_modules") / "@fontsource-variable"
out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else here.parent

FRAUNCES = "fraunces/files/fraunces-latin-full-normal.woff2"
FRAUNCES_ITALIC = "fraunces/files/fraunces-latin-full-italic.woff2"
CAVEAT = "caveat/files/caveat-latin-wght-normal.woff2"
JAKARTA = "plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2"
NEWSREADER = "newsreader/files/newsreader-latin-wght-italic.woff2"
LOOKS = {
    "party": {
        "TITLE": "For Zoe",
        "ABOUT": "Party: open houses and birthdays, made to go round on a TV all evening.",
        "FONTNAMES": "Fraunces, Plus Jakarta Sans, Caveat",
        "fonts": [
            ("Soft", "normal", "'SOFT' 100, 'opsz' 144, 'WONK' 1", FRAUNCES),
            ("Jakarta", "normal", "normal", JAKARTA),
            ("Caveat", "normal", "normal", CAVEAT),
        ],
        "files": ["draw.js", "people.js", "photos-party.js", "party.js"],
        "word": "zoe",
        "over": '<div id="light" class="over"></div>',
    },
    "golden-hour": {
        "TITLE": "For Eve and Joe",
        "ABOUT": "Golden Hour: anniversaries, in the last hour of sun.",
        "FONTNAMES": "Fraunces, Caveat",
        "fonts": [
            ("Fine", "italic", "'SOFT' 0, 'opsz' 144, 'WONK' 1", FRAUNCES_ITALIC),
            ("Caveat", "normal", "normal", CAVEAT),
        ],
        "files": ["draw.js", "photos-golden.js", "golden-hour.js"],
        "word": "couple",
        "over": '<div id="light" class="over"></div><div id="flare" class="over"></div><div id="night" class="over"></div>',
    },
    "postcards": {
        "TITLE": "Oregon",
        "ABOUT": "Postcards: family trips, on a road map that has been in the car all summer.",
        "FONTNAMES": "Plus Jakarta Sans, Newsreader, Caveat",
        "fonts": [
            ("Jakarta", "normal", "normal", JAKARTA),
            ("Newsreader", "italic", "normal", NEWSREADER),
            ("Caveat", "normal", "normal", CAVEAT),
        ],
        "files": ["draw.js", "photos-postcards.js", "postcards.js"],
        "word": "oregon",
        "over": '<div id="light" class="over"></div><div id="night" class="over"></div>',
    },
}


def read(name):
    return (here / name).read_text(encoding="utf-8")


words = json.loads(read("names.json"))
for look, o in LOOKS.items():
    if not (here / f"{look}.js").exists():
        continue
    css = "\n".join(
        f"@font-face{{font-family:'{name}';font-style:{style};font-weight:100 900;font-variation-settings:{axes};"
        f"src:url(data:font/woff2;base64,{base64.b64encode((fonts / file).read_bytes()).decode()}) format('woff2')}}"
        for name, style, axes, file in o["fonts"]
    )
    script = "\n".join(["'use strict';", read("kit.js"), f"const NAME = {json.dumps(words[o['word']], ensure_ascii=False)};", *map(read, o["files"])])
    page = read("page.html")
    for mark, text in {
        "TITLE": o["TITLE"], "ABOUT": o["ABOUT"], "FONTNAMES": o["FONTNAMES"], "FONTS": css,
        "STYLE": read(f"{look}.css"), "OVER": o["over"], "SCRIPT": script,
    }.items():
        assert page.count("{{" + mark + "}}") == 1, mark
        page = page.replace("{{" + mark + "}}", text)
    (out / f"{look}.html").write_text(page, encoding="utf-8", newline="\n")
    print(out / f"{look}.html", f"{len(page.encode()) / 1024:.0f} KB")

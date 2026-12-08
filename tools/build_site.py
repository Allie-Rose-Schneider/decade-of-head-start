"""Build the standalone GitHub Pages site from the dashboard page files and the pipeline outputs.
Usage: python build_site.py PAGE_DIR DATA_DIR OUT_DIR
PAGE_DIR: index.html and the six scripts exported from the dashboard
DATA_DIR: a folder holding the dataset files named in src/dash-lite.js (units.json etc.)"""
import re, shutil, sys
from pathlib import Path

page, data, out = map(Path, sys.argv[1:4])
src = Path(__file__).parent / "src"
SCRIPTS = ["core.js", "today.js", "served.js", "story.js", "workforce.js", "explore.js"]
DATA = re.findall(r"'([\w.]+\.(?:json|csv))'", (src / "dash-lite.js").read_text())

if out.exists():
    shutil.rmtree(out)
(out / "js").mkdir(parents=True)
(out / "data").mkdir()

# each script in its own scope: in the viewer they run separately, as plain <script> tags they would share names
for s in SCRIPTS:
    (out / "js" / s).write_text(f"(() => {{\n{(page / s).read_text()}\n}})();\n")
shutil.copy(src / "dash-lite.js", out / "js" / "dash-lite.js")
shutil.copy(src / "d3.min.js", out / "js" / "d3.min.js")   # D3 v7, kept with the site so it does not depend on a CDN
shutil.copy(src / "theme.css", out / "theme.css")

body = (page / "index.html").read_text()
body = re.sub(r'<meta name="dash-[^>]*>\n?', "", body)
for s in SCRIPTS:
    body = body.replace(f'<script src="{s}"></script>', f'<script src="js/{s}"></script>')
html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stretched Thin: A Decade of Head Start</title>
<meta name="description" content="Head Start access, enrollment and staffing, 2016-2026, by county, state and congressional district.">
<link rel="stylesheet" href="theme.css">
<script src="js/d3.min.js"></script>
<script src="js/dash-lite.js"></script>
</head>
<body>
{body}
</body>
</html>
"""
(out / "index.html").write_text(html)
(out / ".nojekyll").write_text("")

missing = []
for f in DATA:
    p = data / f
    if p.exists():
        shutil.copy(p, out / "data" / f)
    else:
        missing.append(f)
print(f"built {out}: {len(DATA) - len(missing)} of {len(DATA)} data files")
if missing:
    print("MISSING (put these in DATA_DIR):", ", ".join(missing))

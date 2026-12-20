"""Combine the atlas into one portable HTML file (no server needed)."""
from pathlib import Path
import re, base64, mimetypes, sys
root=Path(__file__).resolve().parents[1]
html=(root/"index.html").read_text()
def style(m):
    p=root/m.group(1)
    css=p.read_text()
    def url(r):
        loc=r.group(1).strip("\x22\x27")
        file=p.parent/loc
        if not file.is_file():return r.group(0)
        mime=mimetypes.guess_type(str(file))[0] or "application/octet-stream"
        return "url(data:"+mime+";base64,"+base64.b64encode(file.read_bytes()).decode()+")"
    css=re.sub(r"url\(([^)]+)\)",url,css)
    return "<style>\n"+css+"\n</style>"
def script(m):
    p=root/m.group(1)
    s=p.read_text()
    if "</script" in s.lower():
        s=re.sub(r"</script",r"<\\/script",s,flags=re.I)
    return "<script>\n"+s+"\n</script>"
html=re.sub(r'<link rel="stylesheet" href="([^"]+)">',style,html)
html=re.sub(r'<script src="([^"]+)"></script>',script,html)
notice=(root/"assets/vendor/leaflet/LICENSE.txt").read_text().replace("--","—")
html=html.replace("</head>","<!-- Leaflet license:\n"+notice+"\n-->\n</head>",1)
out=Path(sys.argv[1]) if len(sys.argv)>1 else root.parent/"ViaePalaestinae_v0.10_preview.html"
out.write_text(html,encoding="utf-8")
print(out,out.stat().st_size,"bytes")

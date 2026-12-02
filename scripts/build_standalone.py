"""Bundle this small, offline tutorial into one HTML file below 1 MB."""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
html = (root / "index.html").read_text(encoding="utf-8")
for name in ("styles.css", "kv-transfer.css", "tp-transfer.css", "cp-transfer.css"):
    css = (root / name).read_text(encoding="utf-8")
    html = html.replace(f'<link rel="stylesheet" href="{name}">', f"<style>\n{css}\n</style>")
for name in ("sources.js", "app.js", "kv-transfer.js", "tp-transfer.js", "cp-transfer.js"):
    js = (root / name).read_text(encoding="utf-8").replace("</script", "<\\/script")
    html = html.replace(f'<script src="{name}"></script>', f"<script>\n{js}\n</script>")
content = html.encode("utf-8")
if len(content) >= 1_000_000:
    raise ValueError(f"Single-file tutorial exceeds upload limit: {len(content)} bytes")
(root / "standalone.html").write_bytes(content)
print(f"standalone.html: {len(content):,} bytes (limit: 1,000,000)")

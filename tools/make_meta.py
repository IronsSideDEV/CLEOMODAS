"""Gera meta.json (largura, altura, nº de frames) em cada pasta de frames. Rode após adicionar sequências novas."""
import os, glob, json
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "assets")
for kind in ("frames", "mannequins"):
    base = os.path.join(OUT, kind)
    for pid in sorted(os.listdir(base)):
        fs = sorted(glob.glob(os.path.join(base, pid, "*.webp")))
        if not fs: continue
        w, h = Image.open(fs[0]).size
        json.dump({"w": w, "h": h, "count": len(fs)}, open(os.path.join(base, pid, "meta.json"), "w"))
        print(f"{kind}/{pid}: {len(fs)} frames {w}x{h}")

"""Extrai o logo dourado (fundo transparente) e gera os traços da animação de assinatura."""
import sys, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.morphology import skeletonize

src = sys.argv[1]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "assets", "brand")
os.makedirs(out, exist_ok=True)
im = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
lum = im.max(2)
alpha = np.clip((lum - 55) / 110, 0, 1)
alpha[ndi.binary_opening(alpha > 0.3, iterations=1) == 0] *= 0.0
rgb = np.clip(im / np.maximum(alpha[..., None], 0.08), 0, 255)
rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
ys, xs = np.where(alpha > 0.25)
pad = 24
y0, y1, x0, x1 = ys.min()-pad, ys.max()+pad, xs.min()-pad, xs.max()+pad
rgba = rgba[y0:y1, x0:x1]; alpha = alpha[y0:y1, x0:x1]
H, W = alpha.shape
Image.fromarray(rgba, "RGBA").save(os.path.join(out, "logo-dourado.webp"), quality=95, method=6, exact=True)
print("logo", W, "x", H)

# --- traços para a assinatura -------------------------------------------------
mask = alpha > 0.4
dist = ndi.distance_transform_edt(mask)
sk = skeletonize(mask)
# agrupa em componentes e percorre cada um (DFS) gerando polilinhas
lab, n = ndi.label(sk, structure=np.ones((3, 3)))
paths = []
nb = [(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
for i in range(1, n + 1):
    pts = set(zip(*np.where(lab == i)))
    if len(pts) < 6: continue
    deg = {p: sum((p[0]+dy, p[1]+dx) in pts for dy, dx in nb) for p in pts}
    start = min((p for p in pts if deg[p] == 1), key=lambda p: p[1], default=min(pts, key=lambda p: p[1]))
    seen = set(); stack = [start]
    while stack:                       # DFS gerando cadeias contínuas
        cur = stack.pop(); chain = [cur]; seen.add(cur)
        while True:
            nxt = [(cur[0]+dy, cur[1]+dx) for dy, dx in nb if (cur[0]+dy, cur[1]+dx) in pts and (cur[0]+dy, cur[1]+dx) not in seen]
            if not nxt: break
            nxt.sort(key=lambda p: abs(p[0]-cur[0]) + abs(p[1]-cur[1]))
            for extra in nxt[1:]: stack.append(extra)
            cur = nxt[0]; seen.add(cur); chain.append(cur)
        if len(chain) >= 6:
            ds = [dist[p] for p in chain]
            paths.append({"pts": [(int(p[1]), int(p[0])) for p in chain[::3] + [chain[-1]]],
                          "w": round(float(np.percentile(ds, 92)) * 2 + 8, 1),
                          "x": int(min(p[1] for p in chain)), "len": len(chain)})
paths.sort(key=lambda p: p["x"])
# separa o monograma (CM, traços grossos) do nome (script fino)
mono_limit = H * 0.74
for p in paths:
    p["d"] = "M" + " L".join(f"{x},{y}" for x, y in p["pts"])
    p["mono"] = bool(np.mean([y for _, y in p["pts"]]) < mono_limit)
    del p["pts"]
json.dump({"width": W, "height": H, "paths": paths}, open(os.path.join(out, "assinatura.json"), "w"))
print("traços:", len(paths), "monograma:", sum(p["mono"] for p in paths))

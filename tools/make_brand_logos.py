"""Converte as logos das marcas (JPEG com fundo) em WebP com transparência, SEM contorno claro.
Uso:  python3 tools/make_brand_logos.py <pasta_com_as_imagens> <pasta_saida>
Cada logo tem um tratamento (fundo preto, rosa, branco ou foto de perfil redonda)."""
import sys, glob, os
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
FILES = {
    "cativa": "WhatsApp Image 2026-12-10 at 00.05.48.jpeg",
    "mokay": "WhatsApp Image 2026-12-10 at 00.05.47 (2).jpeg",
    "boca-grande": "WhatsApp Image 2026-12-10 at 00.05.47.jpeg",
    "ser-garoto": "WhatsApp Image 2026-12-10 at 00.05.47 (1).jpeg",
    "majula": "WhatsApp Image 2026-12-10 at 00.05.48 (1).jpeg",
    "savana": "WhatsApp Image 2026-12-10 at 00.05.48 (2).jpeg",
}
load = lambda k: np.array(Image.open(os.path.join(SRC, FILES[k])).convert("RGB")).astype(np.float32)

def unmix(rgb, bg, d0):
    """alpha pela distância ao fundo; cor do primeiro plano sem o fundo (nada de halo)"""
    d = np.linalg.norm(rgb - bg, axis=2)
    a = np.clip(d / d0, 0, 1)
    f = np.where(a[..., None] > 0.02, (rgb - bg * (1 - a[..., None])) / np.maximum(a[..., None], 0.02), rgb)
    return np.clip(f, 0, 255), a

def save(name, rgb, a, pad=0.04, maxw=1400, up=1.0):
    ys, xs = np.where(a > 0.03)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    p = int(max(x1 - x0, y1 - y0) * pad)
    y0, x0 = max(0, y0 - p), max(0, x0 - p)
    y1, x1 = min(a.shape[0], y1 + p), min(a.shape[1], x1 + p)
    rgba = np.dstack([rgb, a * 255])[y0:y1, x0:x1].astype(np.uint8)
    im = Image.fromarray(rgba, "RGBA")
    # alfa pré-multiplicado antes de redimensionar (evita franja de cor)
    arr = np.array(im).astype(np.float32); al = arr[..., 3:] / 255
    arr[..., :3] *= al
    im = Image.fromarray(arr.astype(np.uint8), "RGBA") if False else im
    w, h = im.size
    s = min(maxw / w, up) if w * up > maxw else up
    if abs(s - 1) > 1e-3:
        pm = Image.fromarray(np.dstack([arr[..., :3], arr[..., 3:]]).astype(np.uint8), "RGBA")
        pm = pm.resize((round(w * s), round(h * s)), Image.LANCZOS)
        r = np.array(pm).astype(np.float32); al2 = np.maximum(r[..., 3:] / 255, 1e-3)
        r[..., :3] = np.clip(r[..., :3] / al2, 0, 255)
        im = Image.fromarray(r.astype(np.uint8), "RGBA")
    im.save(os.path.join(OUT, name + ".webp"), lossless=True, quality=100, method=6)
    print(name, im.size)

# Cativa: logo cinza-escuro chapado sobre preto -> alfa pela luminância, cor grafite
g = load("cativa").mean(2)
a = np.clip(g / 29.0, 0, 1)
a = np.where(a < 0.06, 0, a)
rgb = np.zeros(a.shape + (3,), np.float32) + np.array([27, 27, 30], np.float32)
save("cativa", rgb, a)

# Mokay: fundo rosa claro -> alfa pela distância ao fundo (texto preto e sol rosa)
im = load("mokay"); bg = np.median(np.concatenate([im[:4].reshape(-1, 3), im[-4:].reshape(-1, 3)]), axis=0)
d = np.linalg.norm(im - bg, axis=2)
a = np.clip((d - 22) / 70.0, 0, 1)           # tira o ruído do JPEG ao redor
a = ndi.gaussian_filter(a, 0.5)
# cor das bordas = cor do miolo mais próximo (nada do fundo rosa vaza para a borda)
core = a > 0.9
idx = ndi.distance_transform_edt(~core, return_distances=False, return_indices=True)
rgb = im[idx[0], idx[1]]
rgb = np.where(core[..., None], im, rgb)
a = np.where(a < 0.08, 0, a)
save("mokay", rgb, a, up=3.0)  # só 225 px: amplia 3x com Lanczos para o vidro não serrilhar

# Boca Grande: fundo preto, vira uma placa preta de cantos arredondados (a arte é um recorte quadrado, o arco termina na borda)
im = load("boca-grande"); H, W = im.shape[:2]
r = int(min(H, W) * 0.07)
yy, xx = np.mgrid[:H, :W]
cx = np.clip(xx, r, W - 1 - r); cy = np.clip(yy, r, H - 1 - r)
a = np.clip(r - np.hypot(xx - cx, yy - cy) + 0.5, 0, 1)
save("boca-grande", im, a, pad=0.0)

# Ser Garoto Ser Garota: fundo branco; só o branco de FORA vira transparente (o miolo branco faz parte da logo)
im = load("ser-garoto")
white = (im.min(2) > 235)
lab, n = ndi.label(white)
outside = np.isin(lab, np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])).tolist()) & white
band = ndi.binary_dilation(outside, iterations=3)  # faixa de borda para o desmistura do branco
rgb, a_u = unmix(im, np.array([255, 255, 255], np.float32), 60)
a = np.where(outside, 0, np.where(band, a_u, 1.0))
rgb = np.where(band[..., None] & ~outside[..., None], rgb, im)
save("ser-garoto", rgb, a)

# Majula / Savana: foto de perfil redonda -> recorte circular (um pouco por dentro, sem a borda borrada)
for k, (cx, cy, r) in {"majula": (367, 798, 241), "savana": (369, 799, 242)}.items():
    im = load(k); H, W = im.shape[:2]
    yy, xx = np.mgrid[:H, :W]
    d = np.hypot(xx - cx, yy - cy)
    rr = r - 6
    a = np.clip(rr - d + 0.5, 0, 1)
    save(k, im, a, pad=0.0)

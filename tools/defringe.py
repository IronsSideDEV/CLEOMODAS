"""Remove o contorno/halo claro ("recorte branco") das bordas dos recortes.
- encolhe o alfa em ~1 px e suaviza;
- troca a cor dos pixels de borda pela cor do interior vizinho (sem a cor do fundo antigo).
Uso:  python3 tools/defringe.py frames   |   python3 tools/defringe.py mannequins
"""
import glob, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "assets")


def defringe(a, erode=1, band=3, solid=None):
    rgb = a[..., :3].astype(float)
    al = a[..., 3].astype(float)
    if solid:  # manequins: alfa sólido no corpo
        lo, hi = solid
        m = np.clip((al - lo) / (hi - lo), 0, 1)
        al = (m * m * (3 - 2 * m)) * 255
    solid_mask = al > 200
    core = ndi.binary_erosion(solid_mask, iterations=erode + 1)
    # cor de preenchimento = média só dos pixels do núcleo (convolução normalizada)
    w = core.astype(float)
    num = np.stack([ndi.gaussian_filter(rgb[..., c] * w, 2.2) for c in range(3)], -1)
    den = ndi.gaussian_filter(w, 2.2)[..., None]
    fill = num / np.maximum(den, 1e-4)
    near_edge = ~ndi.binary_erosion(solid_mask, iterations=band)
    use = near_edge & (den[..., 0] > 0.02)
    rgb = np.where(use[..., None], fill, rgb)
    # alfa: encolhe 1 px e suaviza
    al2 = ndi.minimum_filter(al, size=2 * erode + 1)
    al2 = ndi.gaussian_filter(al2, 0.6)
    al2 = np.where(solid_mask | (al2 > 255), 255, al2) if False else al2
    return np.dstack([np.clip(rgb, 0, 255), np.clip(al2, 0, 255)]).astype(np.uint8)


BEIGE = np.array([238, 226, 206], dtype=float)  # cor do manequim (o original era branco "recortado", transparente)


def prep_mannequin(a):
    """Os frames originais têm o manequim branco TRANSPARENTE (só a sombra/roupa tem alfa), então somem no preto.
    Reconstrói: silhueta sólida + corpo bege (como na referência) + borda sem halo."""
    rgb = a[..., :3].astype(float)
    al = a[..., 3].astype(float)
    a01 = (al / 255.0)[..., None]
    img = np.clip(rgb + (1 - a01) * BEIGE, 0, 255)  # equivale a compor sobre bege
    mask = ndi.binary_opening(al >= 6, iterations=1)
    # tira a sombra no chão (elipse de baixa opacidade sob os pés); o palco do site já tem seu próprio chão
    cut = int(a.shape[0] * 0.9)
    near = ndi.binary_dilation(al >= 48, iterations=9)
    mask[cut:] &= near[cut:]  # no chão só fica o que está colado nos sapatos
    mask = ndi.binary_opening(mask, iterations=1)
    holes = ndi.binary_fill_holes(mask) & ~mask
    lab, n = ndi.label(holes)
    if n:
        sizes = ndi.sum(holes, lab, range(1, n + 1))
        small = np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz < 520])
        mask = mask | small
    # cabeça: fecha reentrâncias (o recorte original deixou um "buraco" no topo da cabeça em alguns ângulos)
    hh = int(a.shape[0] * 0.15)
    closed = ndi.binary_closing(np.pad(mask, 20), structure=np.ones((13, 13)))[20:-20, 20:-20]
    closed = ndi.binary_fill_holes(closed)
    add = closed & ~mask
    add[hh:] = False
    mask = mask | add
    core = ndi.binary_erosion(mask & ~add, iterations=3)
    w = core.astype(float)
    num = np.stack([ndi.gaussian_filter(img[..., c] * w, 2.0) for c in range(3)], -1)
    den = ndi.gaussian_filter(w, 2.0)[..., None]
    fill = num / np.maximum(den, 1e-4)
    band = (mask & ~core) | add
    img = np.where(band[..., None] & (den > 0.02), fill, img)
    # cabeça: manchas pretas (sombra/cabelo do recorte original) viram a cor do manequim
    head = int(a.shape[0] * 0.14)
    lum = img.mean(axis=2)
    dark = (lum < 70) & mask
    dark[head:] = False
    dark = ndi.binary_dilation(dark, iterations=2) & mask
    dark[head:] = False
    if dark.any():
        solid = ndi.binary_erosion(mask & ~dark, iterations=2)
        w2 = solid.astype(float)
        n2 = np.stack([ndi.gaussian_filter(img[..., c] * w2, 4) for c in range(3)], -1)
        d2 = ndi.gaussian_filter(w2, 4)[..., None]
        img = np.where(dark[..., None] & (d2 > 0.02), n2 / np.maximum(d2, 1e-4), img)
    m2 = ndi.gaussian_filter(ndi.binary_erosion(mask, iterations=1).astype(float), 0.8)
    return np.dstack([img, m2 * 255]).clip(0, 255).astype(np.uint8)


def main(kind):
    if kind == "frames":
        files = sorted(glob.glob(os.path.join(ROOT, "frames", "*", "*.webp")))
        kw = {}
    else:
        files = sorted(glob.glob(os.path.join(ROOT, "mannequins", "*", "*.webp")))
        kw = {}
    for f in files:
        a = np.array(Image.open(f).convert("RGBA"))
        out = prep_mannequin(a) if kind == "mannequins" else defringe(a, **kw)
        Image.fromarray(out, "RGBA").save(f, "WEBP", quality=92, method=6)
    print(kind, len(files), "ok")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "frames")

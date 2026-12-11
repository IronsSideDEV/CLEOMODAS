"""
Processa as fotos originais (sheets) e gera os frames WebP do site.
Uso:  python3 tools/process_assets.py <pasta_com_os_zips_extraidos>
Gera: src/assets/frames/<peca>/01.webp ...  e  src/assets/mannequins/<id>/01.webp ...
"""
import sys, os, glob
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

SRC = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/src"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "assets")
A = "WhatsApp_Unknown_2026-12-08_at_17_28_36"   # roupas em cabide
B = "WhatsApp_Unknown_2026-12-08_at_17_28_43"   # manequins

def sheet(folder, name):
    return Image.open(os.path.join(SRC, folder, f"WhatsApp Image 2026-12-08 at {name}.jpeg")).convert("RGB")

# ---------------------------------------------------------------- fundo -> alfa
def fit_bg(arr):
    h, w, _ = arr.shape
    ys, xs = np.mgrid[0:h:3, 0:w:3]
    X = xs.ravel() / w; Y = ys.ravel() / h
    M = np.stack([np.ones_like(X), X, Y, X*Y, X*X, Y*Y], 1)
    S = arr[0:h:3, 0:w:3].reshape(-1, 3)
    keep = np.ones(len(S), bool)
    for _ in range(5):
        coef = np.linalg.lstsq(M[keep], S[keep], rcond=None)[0]
        res = np.abs(M @ coef - S).max(1)
        keep = res < 9
    gx, gy = np.meshgrid(np.arange(w) / w, np.arange(h) / h)
    G = np.stack([np.ones_like(gx), gx, gy, gx*gy, gx*gx, gy*gy], -1)
    return np.clip(G @ coef, 0, 255)

def local_bg(arr, mask):
    """fundo local: média gaussiana normalizada só dos pixels que não são peça"""
    w = (~mask).astype(np.float32)
    num = np.stack([ndi.gaussian_filter(arr[..., c] * w, 18) for c in range(3)], -1)
    den = ndi.gaussian_filter(w, 18)[..., None]
    return num / np.maximum(den, 1e-3)

_SESSION = None
def matte(region_img):
    """Remove o fundo com rembg (isnet) e limpa o halo de cor do fundo."""
    global _SESSION
    from rembg import remove, new_session
    if _SESSION is None: _SESSION = new_session("isnet-general-use")
    arr = np.asarray(region_img).astype(np.float32)
    m = np.asarray(remove(region_img, session=_SESSION, only_mask=True)).astype(np.float32) / 255.0
    solid0 = m > 0.5
    # remove ilhas pequenas
    lab, n = ndi.label(solid0)
    if n:
        sizes = ndi.sum(solid0, lab, range(1, n + 1))
        for i, sz in enumerate(sizes, 1):
            if sz < 600: m[lab == i] = 0
    bg = local_bg(arr, ndi.binary_dilation(m > 0.2, iterations=5))
    # recupera cabides finos que o modelo às vezes descarta (zona logo acima de cada peça)
    res = np.abs(arr - bg).max(2)
    comps, nc = ndi.label(m > 0.5)
    extra = np.zeros(m.shape, bool)
    for sl in ndi.find_objects(comps):
        if sl is None: continue
        ys, xs = sl; h = ys.stop - ys.start
        if h < 120: continue
        y0 = max(0, ys.start - 90); y1 = ys.start + int(0.3 * h)
        x0 = max(0, xs.start - 25); x1 = min(m.shape[1], xs.stop + 25)
        extra[y0:y1, x0:x1] = True
    cand = (res > 26) & extra
    cand = ndi.binary_propagation(ndi.binary_dilation(m > 0.5, iterations=2) & cand, mask=cand)
    m = np.maximum(m, ndi.gaussian_filter(cand.astype(np.float32), 0.6))
    a = ndi.gaussian_filter(m, 0.7)
    a = np.clip((a - 0.12) / 0.76, 0, 1)
    a3 = np.maximum(a, 0.04)[..., None]
    rgb = np.where(a[..., None] < 0.98, (arr - (1 - a[..., None]) * bg) / a3, arr)
    rgb = np.where(a[..., None] < 0.02, 0, np.clip(rgb, 0, 255))
    return np.dstack([rgb, a * 255]).astype(np.uint8), (a > 0.5)

def segments(mask, n_expected):
    occ = ndi.gaussian_filter1d(mask.sum(0).astype(np.float32), 3)
    cols = ndi.binary_dilation(mask.any(0), iterations=4)
    lab, n = ndi.label(cols)
    segs = []
    for i in range(1, n + 1):
        idx = np.where(lab == i)[0]
        if len(idx) > 24: segs.append((idx[0], idx[-1] + 1))
    if len(segs) == n_expected:
        return segs
    # divisão pelos vales de ocupação perto das fronteiras esperadas
    w = mask.shape[1]; step = w / n_expected; cuts = [0]
    for k in range(1, n_expected):
        c = int(k * step); r = int(step * 0.42)
        lo, hi = max(cuts[-1] + 20, c - r), min(w - 20, c + r)
        cuts.append(lo + int(np.argmin(occ[lo:hi])))
    cuts.append(w)
    print("   ~ segmentação por vales de ocupação")
    return [(cuts[i], cuts[i + 1]) for i in range(n_expected)]

def build_piece(pid, region_img, n_expected, outdir):
    rgba, solid = matte(region_img)
    segs = segments(solid, n_expected)
    frames = []
    for x0, x1 in segs:
        sub = rgba[:, x0:x1].copy()
        s = solid[:, x0:x1]
        ys = np.where(s.any(1))[0]
        y0, y1 = ys[0], ys[-1] + 1
        sub = sub[y0:y1]; s = s[y0:y1]
        # remove restos de outras peças dentro da faixa (só o maior componente)
        lab, n = ndi.label(ndi.binary_dilation(s, iterations=3))
        if n > 1:
            sizes = ndi.sum(s, lab, range(1, n + 1))
            big = lab == (1 + int(np.argmax(sizes)))
            sub[..., 3] = np.where(big, sub[..., 3], 0); s = s & big
        top = s[: max(8, int(len(s) * 0.07))]
        tx = np.where(top.any(0))[0]
        hook = tx.mean() if len(tx) else sub.shape[1] / 2
        frames.append((sub, hook))
    W = int(max(max(f.shape[1] - h, h) for f, h in frames) * 2) + 24
    H = max(f.shape[0] for f, _ in frames) + 24
    canvases = []
    for f, hook in frames:
        c = np.zeros((H, W, 4), np.uint8)
        ox = int(W / 2 - hook); oy = 12
        c[oy:oy + f.shape[0], ox:ox + f.shape[1]] = f
        canvases.append(c)
    # recorte comum (preserva o alinhamento entre frames)
    al = np.max([c[..., 3] for c in canvases], 0)
    ys = np.where((al > 10).any(1))[0]; xs = np.where((al > 10).any(0))[0]
    cy0, cy1, cx0, cx1 = max(ys[0]-8, 0), ys[-1]+9, max(xs[0]-8, 0), xs[-1]+9
    os.makedirs(outdir, exist_ok=True)
    for f in glob.glob(outdir + "/*.webp"): os.remove(f)
    for i, c in enumerate(canvases, 1):
        im = Image.fromarray(c[cy0:cy1, cx0:cx1], "RGBA")
        im.save(os.path.join(outdir, f"{i:02d}.webp"), quality=93, method=6, exact=True)
    print(f"  {pid}: {len(canvases)} frames {cx1-cx0}x{cy1-cy0}")

PIECES = [
 # id, folder, arquivo, regiao(x0,y0,x1,y1), n
 ("masculino-calca-jeans-cinza", A, "17.14.05", (0, 0, 852, 512), 4),
 ("masculino-bermuda-cargo-cinza", A, "17.14.05", (852, 0, 1536, 512), 4),
 ("masculino-polo-azul-marinho", A, "17.14.05", (0, 512, 858, 1024), 4),
 ("masculino-regata-branca", A, "17.14.05", (858, 512, 1536, 1024), 3),
 ("feminino-regata-canelada", A, "17.14.07 (1)", (0, 0, 1536, 512), 4),
 ("feminino-calca-jeans-floral", A, "17.14.07 (2)", (0, 0, 1536, 512), 4),
 ("feminino-saia-jeans", A, "17.14.08 (1)", (0, 0, 1536, 1024), 2),
 ("feminino-vestido-verde", A, "17.14.08", (0, 0, 1213, 1297), 2),
 ("infantil-camiseta-estampada-marinho", A, "17.14.05 (1)", (0, 0, 1536, 512), 4),
 ("infantil-camisa-azul-ursinho", A, "17.14.06 (1)", (0, 0, 1536, 512), 4),
 ("infantil-bermuda-caramelo", A, "17.14.06", (0, 512, 1536, 1024), 4),
 ("infantil-camiseta-sweet-treat", A, "17.14.07", (0, 0, 1536, 512), 4),
 ("infantil-regata-creme", A, "17.14.08 (2)", (0, 0, 1536, 512), 4),
 ("infantil-saia-rosa-floral", A, "17.14.08 (2)", (0, 512, 1536, 1024), 4),
]

MANNEQUINS = [("feminino", B, "17.26.14 (1)"), ("masculino", B, "17.26.14"),
              ("menina", B, "17.26.15 (1)"), ("menino", B, "17.26.15")]

def build_mannequin(mid, im, outdir):
    W, H = im.size; cw, ch = W // 6, H // 2
    cells = [im.crop((c*cw, r*ch, (c+1)*cw, (r+1)*ch)) for r in range(2) for c in range(6)]
    boxes = []
    for c in cells:
        a = np.asarray(c).astype(int); m = (a.min(2) < 235)
        ys = np.where(m.any(1))[0]; xs = np.where(m.any(0))[0]
        boxes.append((xs[0], ys[0], xs[-1] + 1, ys[-1] + 1))
    x0 = min(b[0] for b in boxes) - 6; y0 = min(b[1] for b in boxes) - 6
    x1 = max(b[2] for b in boxes) + 6; y1 = max(b[3] for b in boxes) + 6
    os.makedirs(outdir, exist_ok=True)
    for i, c in enumerate(cells, 1):
        a = np.asarray(c.crop((max(0,x0), max(0,y0), min(cw,x1), min(ch,y1)))).astype(np.float32)
        # branco -> transparência (equivale a "multiply" sobre qualquer fundo, sem depender de blend mode)
        mn = a.min(2)
        alpha = np.clip(1 - mn / 255.0, 0, 1)
        alpha[mn >= 247] = 0
        # remove restos do quadro vizinho (fragmentos que não tocam a região central)
        lab, nl = ndi.label(ndi.binary_dilation(alpha > 0.08, iterations=3))
        wcell = alpha.shape[1]
        for li in range(1, nl + 1):
            xs_ = np.where((lab == li).any(0))[0]
            if xs_[-1] < wcell * 0.18 or xs_[0] > wcell * 0.82:
                alpha[lab == li] = 0
        rgb = np.where(alpha[..., None] > 0.01, (a - mn[..., None]) / np.maximum(alpha[..., None], 0.01), 0)
        rgba = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
        Image.fromarray(rgba, "RGBA").save(os.path.join(outdir, f"{i:02d}.webp"), quality=94, method=6, exact=True)
    print(f"  manequim {mid}: 12 frames {x1-x0}x{y1-y0}")

if __name__ == "__main__":
    print("Peças:")
    for pid, folder, name, box, n in PIECES:
        im = sheet(folder, name).crop(box)
        build_piece(pid, im, n, os.path.join(OUT, "frames", pid))
    print("Manequins:")
    for mid, folder, name in MANNEQUINS:
        build_mannequin(mid, sheet(folder, name), os.path.join(OUT, "mannequins", mid))

    import subprocess, sys as _s
    subprocess.run([_s.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "make_meta.py")])

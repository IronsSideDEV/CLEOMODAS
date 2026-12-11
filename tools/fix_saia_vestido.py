"""Refaz saia jeans e vestido (fotos sem cabide): recorta cada vista e desenha um cabide de madeira."""
import sys, os, math, importlib.util
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/src"
sys.argv = ["x", SRC]
spec = importlib.util.spec_from_file_location("pa", os.path.join(HERE, "process_assets.py"))
pa = importlib.util.module_from_spec(spec); spec.loader.exec_module(pa)
OUT = os.path.join(HERE, "..", "src", "assets", "frames")

def hanger(hw, side=False, ss=3):
    """Cabide de madeira + gancho metálico. Devolve (imagem RGBA, x do gancho, y do vértice da barra)."""
    hw = int(hw); W = hw + 40; H = int(hw * 0.62) + 40
    img = Image.new("RGBA", (W * ss, H * ss), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    cx = W / 2 * ss; py = (H - hw * 0.26 - 14) * ss; S = lambda v: v * ss
    t = max(hw * 0.045, 4)
    if side:
        bw = max(hw * 0.07, 6)
        d.rounded_rectangle((cx - S(bw / 2), py, cx + S(bw / 2), py + S(hw * 0.2)), radius=S(bw / 2), fill=(200, 146, 78, 255))
        peak_y = py
    else:
        tip = hw * 0.19
        L = (cx - S(hw / 2) + S(t / 2), py + S(tip)); R = (cx + S(hw / 2) - S(t / 2), py + S(tip)); P = (cx, py)
        for col, w_, dy in (((150, 100, 52, 255), t, 0.35), ((201, 148, 80, 255), t * 0.86, 0), ((232, 188, 120, 255), t * 0.34, -0.22)):
            off = S(t * dy)
            d.line([(L[0], L[1] + off), (P[0], P[1] + off), (R[0], R[1] + off)], fill=col, width=int(S(w_)), joint="curve")
            for q in (L, R): d.ellipse((q[0] - S(w_ / 2), q[1] + off - S(w_ / 2), q[0] + S(w_ / 2), q[1] + off + S(w_ / 2)), fill=col)
        peak_y = py
    # gancho
    r = hw * 0.07; Cx = cx + S(r); Cy = py - S(hw * 0.16 + r)
    gw = int(S(max(hw * 0.016, 2.2))); metal = (150, 152, 156, 255)
    d.line([(cx, py + S(2)), (cx, Cy)], fill=metal, width=gw)
    pts = [(Cx + S(r) * math.cos(math.radians(a)), Cy - S(r) * math.sin(math.radians(a))) for a in range(180, 20, -6)]
    d.line(pts, fill=metal, width=gw, joint="curve")
    img = img.resize((W, H), Image.LANCZOS)
    return img, W / 2, peak_y / ss

def compose(garment, hw, side, top_overlap=0.05):
    """garment: RGBA (já recortado). Põe o cabide atrás, com a barra encostando no topo da peça."""
    ys = np.where((np.asarray(garment)[..., 3] > 30).any(1))[0]; top = ys[0]
    hang, hx, hpy = hanger(hw, side)
    gx = np.where(np.asarray(garment)[top:top + max(6, int(garment.height * .05)), :, 3].max(0) > 30)[0]
    gcx = float(gx.mean()) if len(gx) else garment.width / 2
    pad_top = hang.height + 20
    canvas = Image.new("RGBA", (max(garment.width, hang.width) + 40, garment.height + pad_top), (0, 0, 0, 0))
    ox = int(canvas.width / 2 - gcx)
    # vértice da barra fica acima do topo da peça
    hy = int(top + pad_top - hpy - hw * (0.10 if not side else 0.0) + top_overlap * hw)
    canvas.alpha_composite(hang, (int(canvas.width / 2 - hx), max(hy, 0)))
    canvas.alpha_composite(garment, (ox, pad_top))
    return canvas

def prepare(pid, filename, ranges, scale, side_idx=()):
    im = Image.open(os.path.join(SRC, "WhatsApp_Unknown_2026-12-08_at_17_28_36", filename)).convert("RGB")
    rgba, _ = pa.matte(im)
    frames = []
    for i, (x0, x1) in enumerate(ranges):
        sub = rgba[:, x0:x1]; al = sub[..., 3]
        ys = np.where((al > 20).any(1))[0]; xs = np.where((al > 20).any(0))[0]
        sub = sub[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
        g = Image.fromarray(sub, "RGBA"); g = g.resize((int(g.width * scale), int(g.height * scale)), Image.LANCZOS)
        side = i in side_idx
        frames.append(compose(g, hw=g.width * (0.9 if not side else 0.5), side=side))
    # canvas comum, alinhando o gancho (centro horizontal) e o topo
    W = max(f.width for f in frames); H = max(f.height for f in frames)
    out = os.path.join(OUT, pid); os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith(".webp"): os.remove(os.path.join(out, f))
    for i, f in enumerate(frames, 1):
        c = Image.new("RGBA", (W, H), (0, 0, 0, 0)); c.alpha_composite(f, ((W - f.width) // 2, 0))
        c.save(os.path.join(out, f"{i:02d}.webp"), quality=93, method=6, exact=True)
    print(pid, len(frames), "frames", W, "x", H)

# saia jeans: frente (57-883) e costas (968-1461)
prepare("feminino-saia-jeans", "WhatsApp Image 2026-12-08 at 17.14.08 (1).jpeg", [(40, 900), (950, 1480)], 0.5)
# vestido: frente (130-614) e perfil (819-1137)
prepare("feminino-vestido-verde", "WhatsApp Image 2026-12-08 at 17.14.08.jpeg", [(110, 640), (800, 1160)], 0.46, side_idx=(1,))

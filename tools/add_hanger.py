"""
Adiciona um cabide de madeira com presilhas (e gancho cinza, igual ao das outras fotos) nas peças que vieram sem cabide
(vestido e short saia). Também recentraliza cada frame no eixo do gancho e recorta as sobras de fundo transparente,
para a peça girar sem "pular" de lado.

Uso:  python3 tools/add_hanger.py feminino-saia-jeans feminino-vestido-verde
(Lê e grava em src/assets/frames/<id>/NN.webp. Depois rode:  python3 tools/make_meta.py)
"""
import glob
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "assets", "frames")
SS = 4  # supersampling


def vgrad(w, h, top, bottom):
    t = np.linspace(0, 1, max(h, 1))[:, None, None]
    a = np.array(top, dtype=float)[None, None, :]
    b = np.array(bottom, dtype=float)[None, None, :]
    arr = (a + (b - a) * t) * np.ones((1, max(w, 1), 1))
    return Image.fromarray(arr.astype(np.uint8), "RGBA")


def paste_rrect(img, box, radius, top, bottom):
    x0, y0, x1, y1 = [int(round(v)) for v in box]
    w, h = x1 - x0, y1 - y0
    if w < 2 or h < 2:
        return
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], radius=min(radius, w // 2, h // 2), fill=255)
    img.paste(vgrad(w, h, top, bottom), (x0, y0), m)


def draw_hanger(layer, cx, bar_l, bar_r, bar_y, bt, clips, clip_len, hook_h, hook_r):
    """Desenha o cabide na camada (já em escala SS)."""
    d = ImageDraw.Draw(layer)
    # sombra suave sob a barra
    sh = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([bar_l, bar_y + bt * 0.5, bar_r, bar_y + bt * 1.4], radius=bt, fill=(0, 0, 0, 70))
    layer.alpha_composite(sh.filter(ImageFilter.GaussianBlur(bt * 0.5)))

    # barra de madeira (levemente arqueada: duas metades com altura variando não é necessário; usa gradiente vertical)
    paste_rrect(layer, (bar_l, bar_y, bar_r, bar_y + bt), bt / 2, (222, 184, 130, 255), (176, 132, 82, 255))
    # brilho
    ImageDraw.Draw(layer).line([(bar_l + bt * 0.6, bar_y + bt * 0.28), (bar_r - bt * 0.6, bar_y + bt * 0.28)], fill=(250, 230, 190, 120), width=max(1, int(bt * 0.12)))

    # presilhas (metal escuro + madeira)
    for x in clips:
        cw = bt * 1.5
        paste_rrect(layer, (x - cw / 2, bar_y + bt * 0.6, x + cw / 2, bar_y + bt + clip_len), cw * 0.3, (168, 172, 178, 255), (96, 100, 108, 255))
        ImageDraw.Draw(layer).line([(x - cw / 2 + 2, bar_y + bt * 0.9), (x - cw / 2 + 2, bar_y + bt + clip_len - 4)], fill=(235, 238, 242, 140), width=max(1, int(cw * 0.1)))
        # mola
        ImageDraw.Draw(layer).rounded_rectangle([x - cw * 0.32, bar_y + bt * 0.2, x + cw * 0.32, bar_y + bt * 0.9], radius=cw * 0.2, fill=(74, 78, 86, 255))

    # gancho: haste + curva (traço cinza com gradiente simulado por duas linhas)
    top = bar_y - hook_h
    w = max(3, int(bt * 0.24))
    import math
    path = [(cx, bar_y + bt * 0.2), (cx, top + hook_r * 1.4)]
    for a in np.linspace(0, math.pi * 1.5, 40):
        path.append((cx - hook_r + hook_r * math.cos(a), top + hook_r - hook_r * math.sin(a)))
    dd = ImageDraw.Draw(layer)
    dd.line(path, fill=(96, 100, 108, 255), width=w + 2, joint="curve")
    dd.line(path, fill=(168, 172, 180, 255), width=w, joint="curve")
    dd.line(path, fill=(226, 229, 233, 200), width=max(1, w // 3), joint="curve")


def bbox_alpha(im, thr=40):
    a = np.array(im.getchannel("A"))
    ys, xs = np.where(a > thr)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def process(pid):
    folder = os.path.join(ROOT, pid)
    files = sorted(glob.glob(os.path.join(folder, "*.webp")))
    ims = [Image.open(f).convert("RGBA") for f in files]
    boxes = [bbox_alpha(i) for i in ims]
    crops = [i.crop(b) for i, b in zip(ims, boxes)]
    gw = max(c.width for c in crops)
    ref = gw  # largura de referência (a mais larga) define o tamanho do cabide
    bt = max(10, ref * 0.032)
    hook_h = ref * 0.15
    hook_r = ref * 0.038
    pad = int(ref * 0.05)
    head = int(bt + hook_h + hook_r * 1.6 + 14)  # área acima da barra
    clip_len = ref * 0.07
    W = gw + 2 * pad
    H = max(c.height for c in crops) + head + int(clip_len * 0.3)
    outs = []
    for c in crops:
        canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        gx = (W - c.width) // 2
        gy = head
        # linha do topo: mede largura em ~ 3% de altura abaixo do topo
        row = min(c.height - 1, max(6, int(c.height * 0.03)))
        a = np.array(c.getchannel("A"))[row]
        xs = np.where(a > 128)[0]
        xl, xr = (xs.min(), xs.max()) if len(xs) else (0, c.width - 1)
        width = xr - xl
        # barra: cobre ~92% da largura visível do topo
        bl = gx + xl + width * 0.04
        br = gx + xr - width * 0.04
        # clipes a 17% e 83%
        clips = [gx + xl + width * 0.17, gx + xl + width * 0.83]
        if width < ref * 0.55:  # vista de lado: presilhas coladas
            clips = [gx + xl + width * 0.30, gx + xl + width * 0.70]
        # camada do cabide em SS
        layer = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        bar_y = (gy - bt * 0.85) * SS
        draw_hanger(layer, (W / 2) * SS, bl * SS, br * SS, bar_y, bt * SS, [x * SS for x in clips], clip_len * SS, hook_h * SS, hook_r * SS)
        layer = layer.resize((W, H), Image.LANCZOS)
        # ordem: peça por baixo, cabide (barra e gancho) por cima; presilhas ficam sobre o tecido
        canvas.alpha_composite(c, (gx, gy))
        canvas.alpha_composite(layer)
        outs.append(canvas)
    for f, o in zip(files, outs):
        o.save(f, "WEBP", quality=92, method=6)
    print(f"{pid}: {len(outs)} frames -> {W}x{H}")


if __name__ == "__main__":
    for pid in sys.argv[1:]:
        process(pid)

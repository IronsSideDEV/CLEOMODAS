"""Endireita o banner da Cléo Modas (foto em perspectiva) e monta uma imagem frontal, plana.
Uso: python3 tools/make_banner.py <foto_do_banner.jpg> src/assets/banner/banner.webp
- recorta só a face frontal (painéis dourados + painel preto com o texto) e corrige a perspectiva;
- refaz a barra de cima e a de baixo retas, com os spots acesos, para não parecer visto de baixo para cima."""
import sys
import numpy as np, cv2
from PIL import Image, ImageFilter, ImageDraw

src, out = sys.argv[1], sys.argv[2]
im = cv2.cvtColor(cv2.imread(src), cv2.COLOR_BGR2RGB)
# quadrilátero da face (px da foto): TL, TR, BR, BL — encolhido ~3 px para não pegar o branco do fundo
q = np.float32([[47, 142], [1554, 142], [1591, 407], [13, 407]])
W = 2400
FH = round(W * (267 / 1550) * 1.06)  # altura da face (+6% para compensar a perspectiva)
M = cv2.getPerspectiveTransform(q, np.float32([[0, 0], [W, 0], [W, FH], [0, FH]]))
face = cv2.warpPerspective(im, M, (W, FH), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

TOP, BOT = 118, 66
canvas = np.zeros((TOP + FH + BOT, W, 3), np.float32)
canvas[TOP:TOP + FH] = face
# barras pretas com leve degradê
for y in range(TOP):
    t = y / TOP
    canvas[y] = np.array([30, 31, 34]) * (1 - t) + np.array([17, 18, 20]) * t
for y in range(BOT):
    t = y / BOT
    canvas[TOP + FH + y] = np.array([22, 23, 25]) * (1 - t) + np.array([12, 12, 14]) * t
canvas[TOP - 2:TOP] = [8, 8, 9]  # sombra fina embaixo da barra de cima
canvas[TOP:TOP + 2] = canvas[TOP:TOP + 2] * 0.55
# spots acesos nas duas barras (4 de cada), com brilho suave sobre a face
glow = np.zeros_like(canvas)
yy, xx = np.mgrid[:canvas.shape[0], :W]
for fx in (0.16, 0.385, 0.625, 0.84):
    cx = int(fx * W)
    for cy, down in ((TOP - 26, 1), (TOP + FH + 22, -1)):
        d = np.exp(-(((xx - cx) / 190.0) ** 2 + ((yy - (cy + down * 60)) / 85.0) ** 2))
        glow += d[..., None] * np.array([120, 84, 30]) * 0.55
canvas = np.clip(canvas + glow, 0, 255)
img = Image.fromarray(canvas.astype(np.uint8))
dr = ImageDraw.Draw(img)
for fx in (0.16, 0.385, 0.625, 0.84):
    cx = int(fx * W)
    for cy in (TOP - 26, TOP + FH + 22):
        dr.rounded_rectangle([cx - 58, cy - 11, cx + 58, cy + 11], 4, fill=(36, 30, 20))
        dr.rounded_rectangle([cx - 50, cy - 7, cx + 50, cy + 7], 3, fill=(255, 238, 190))
img.save(out, quality=93, method=6)
print(img.size, "razão altura/largura = %.4f" % (img.size[1] / img.size[0]))

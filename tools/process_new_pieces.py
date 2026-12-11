"""Recorta as folhas novas (frente + lado, fundo branco) e gera os frames WebP das peças.
Uso: python3 tools/process_new_pieces.py   (as imagens estão listadas em NEW abaixo)"""
import os, sys
sys.argv = sys.argv[:1]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import process_assets as pa
from PIL import Image

A = "/mnt/user-data/attachments/4221196c-4689-528f-a5ff-5391420f0eb0/"
NEW = {
    "infantil-blusa-marinho-babado": "df7f97f4",
    "infantil-maio-roxo-macas": "d6b8f857",
    "infantil-bermuda-cargo-marinho": "7b5be4c4",
    "infantil-camiseta-amarela": "be46d7f7",
    "infantil-saia-vermelha-cerejas": "5f2845c7",
    "masculino-camiseta-branca-gangster": "ff559eca",
    "masculino-camiseta-vermelha-gangster": "05cc7968",
    "feminino-short-jeans-laco": "5f8d47f5",
    "masculino-polo-cinza-gangster": "239c7355",
    "feminino-calca-jeans-cintura-alta": "6c563f8e",
}
only = os.environ.get("ONLY")
for pid, h in NEW.items():
    if only and only not in pid: continue
    im = Image.open(A + h + "-image.jpg").convert("RGB")
    pa.build_piece(pid, im, 2, os.path.join(pa.OUT, "frames", pid))

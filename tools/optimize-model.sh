#!/usr/bin/env bash
# Otimiza um manequim 3D (.glb da Tripo etc.) para a web: ~60 mil triângulos, texturas 1024 em WebP, compressão meshopt.
# Um arquivo de ~30 MB vira ~0,5 MB e continua com a mesma aparência.
#
# Uso:   bash tools/optimize-model.sh caminho/do/modelo.glb masculino
#        (o 2º argumento é o nome do manequim: masculino | feminino | menino | menina)
# Resultado: src/assets/models/<nome>.glb  (o site já usa sozinho, não precisa mexer no código)
# Requer Node.js. Se o resultado ficar "quebradiço" aumente RATIO (ex.: RATIO=0.03 bash tools/...).
set -euo pipefail
IN="${1:?informe o arquivo .glb}"
NAME="${2:?informe o nome: masculino | feminino | menino | menina}"
RATIO="${RATIO:-0.012}"
OUT="src/assets/models/${NAME}.glb"
TMP="$(mktemp -d)"
mkdir -p src/assets/models
GT="npx --yes @gltf-transform/cli@4"
$GT simplify "$IN" "$TMP/a.glb" --ratio "$RATIO" --error 0.01
$GT resize "$TMP/a.glb" "$TMP/b.glb" --width 1024 --height 1024
$GT webp "$TMP/b.glb" "$TMP/c.glb" --quality 82
$GT meshopt "$TMP/c.glb" "$OUT" --level high
rm -rf "$TMP"
echo "Pronto: $OUT ($(du -h "$OUT" | cut -f1))"

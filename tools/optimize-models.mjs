#!/usr/bin/env node
/**
 * Otimiza TODOS os manequins 3D (.glb) que estiverem na pasta  modelos-originais/  e coloca o resultado em  src/assets/models/.
 * Um arquivo de ~30 MB vira ~0,5 MB (cerca de 60 mil triângulos, texturas 1024 em WebP, compressão meshopt) com a mesma aparência.
 *
 * Como usar:
 *   1) copie os originais para  modelos-originais/  com estes nomes:  feminino.glb  e  menino.glb  (e masculino.glb / menina.glb se quiser refazer)
 *   2) rode:   bun run models      (ou: npm run models)
 *   3) pronto: o site já usa os arquivos de src/assets/models/ sozinho.
 * Se o modelo ficar "quebradiço", rode com mais triângulos:   RATIO=0.03 bun run models
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import { spawnSync } from "node:child_process";

const SRC = "modelos-originais";
const OUT = "src/assets/models";
const NAMES = ["masculino", "feminino", "menino", "menina"];
const RATIO = process.env.RATIO || "0.012";
const win = process.platform === "win32";
const q = (a) => (win && /\s/.test(a) ? `"${a}"` : a);
const mb = (f) => (statSync(f).size / 1e6).toFixed(1) + " MB";

const gt = (...args) => {
  const r = spawnSync(win ? "npx.cmd" : "npx", ["--yes", "@gltf-transform/cli@4", ...args.map(q)], { stdio: "inherit", shell: win });
  if (r.status !== 0) throw new Error("falha ao rodar: gltf-transform " + args[0]);
};

if (!existsSync(SRC)) {
  mkdirSync(SRC, { recursive: true });
  console.log(`Criei a pasta "${SRC}". Coloque lá os arquivos .glb (feminino.glb, menino.glb...) e rode de novo.`);
  process.exit(0);
}
mkdirSync(OUT, { recursive: true });
const files = readdirSync(SRC).filter((f) => f.toLowerCase().endsWith(".glb"));
if (!files.length) {
  console.log(`Nenhum .glb em "${SRC}". Copie os originais para lá (feminino.glb, menino.glb...).`);
  process.exit(0);
}

for (const f of files) {
  const name = parse(f).name.toLowerCase();
  if (!NAMES.includes(name)) {
    console.warn(`Ignorado "${f}": renomeie para um destes nomes: ${NAMES.join(", ")} (ex.: feminino.glb)`);
    continue;
  }
  const input = join(SRC, f);
  const out = join(OUT, name + ".glb");
  const tmp = mkdtempSync(join(tmpdir(), "cleo-glb-"));
  try {
    console.log(`\n▶ ${name}: ${mb(input)} ...`);
    gt("simplify", input, join(tmp, "a.glb"), "--ratio", RATIO, "--error", "0.01");
    gt("resize", join(tmp, "a.glb"), join(tmp, "b.glb"), "--width", "1024", "--height", "1024");
    gt("webp", join(tmp, "b.glb"), join(tmp, "c.glb"), "--quality", "82");
    gt("meshopt", join(tmp, "c.glb"), out, "--level", "high");
    console.log(`✔ ${out} (${mb(out)})`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
console.log("\nPronto. Rode o site (bun run dev) e confira os manequins.");

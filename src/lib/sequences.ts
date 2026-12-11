/**
 * Descoberta automática das sequências de frames.
 * Qualquer pasta em src/assets/frames/<id>/ com arquivos NN.webp vira uma sequência.
 * A ordem é NUMÉRICA (2 vem antes de 10), nunca alfabética.
 */
export interface SequenceInfo {
  id: string;
  urls: string[];
  w: number;
  h: number;
  count: number;
}

type Kind = "frames" | "mannequins";

const urlModules = import.meta.glob("/src/assets/{frames,mannequins}/*/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const metaModules = import.meta.glob("/src/assets/{frames,mannequins}/*/meta.json", {
  eager: true,
  import: "default",
}) as Record<string, { w: number; h: number; count: number }>;

const numeric = (path: string) => {
  const m = path.match(/(\d+)\.webp$/);
  return m ? parseInt(m[1], 10) : 0;
};

const registry: Record<Kind, Map<string, SequenceInfo>> = {
  frames: new Map(),
  mannequins: new Map(),
};

(() => {
  const groups: Record<string, string[]> = {};
  for (const path of Object.keys(urlModules)) {
    const [, , , kind, id] = path.split("/"); // ["", "src", "assets", kind, id, file]
    (groups[`${kind}/${id}`] ||= []).push(path);
  }
  for (const [key, paths] of Object.entries(groups)) {
    const [kind, id] = key.split("/") as [Kind, string];
    paths.sort((a, b) => numeric(a) - numeric(b));
    const meta = metaModules[`/src/assets/${kind}/${id}/meta.json`];
    registry[kind].set(id, {
      id,
      urls: paths.map((p) => urlModules[p]),
      w: meta?.w ?? 400,
      h: meta?.h ?? 500,
      count: paths.length,
    });
  }
})();

export const getFrameSequence = (id: string) => registry.frames.get(id);
export const getMannequinSequence = (id: string) => registry.mannequins.get(id);
export const listFrameSequenceIds = () => [...registry.frames.keys()];

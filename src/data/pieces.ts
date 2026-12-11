import type { CategoryId } from "./categories";

/**
 * PEÇAS DO SHOWROOM
 * `id` = nome da pasta em src/assets/frames/<id>/ (frames 01.webp, 02.webp, ...).
 * Para adicionar uma roupa: crie a pasta com os frames, rode `bun run assets:meta` e acrescente um item aqui.
 *
 * brand: marca confirmada pela loja. É ela que aparece no site (o site não descreve a roupa, mostra a marca).
 *        null = marca ainda não informada (aparece "Cleo Modas" no lugar).
 * rel:   altura relativa da peça na arara (1 = calça comprida de adulto). Define o tamanho entre as peças.
 *        Use valores menores para peças curtas/infantis. Não depende do tamanho do arquivo de imagem.
 * size:  (opcional) multiplicador extra de tamanho na arara, para qualquer peça que ainda esteja pequena.
 */
export interface PieceMeta {
  id: string;
  category: CategoryId;
  /** nome interno (usado só em SEO/acessibilidade; não é exibido no showroom) */
  name: string;
  audience: string;
  brand: string | null;
  source: string;
  rel: number;
  /** ajuste fino do tamanho na arara (1 = normal). Use 1.15, 1.3... para uma peça que ficou pequena. */
  size?: number;
}

const SRC = "WhatsApp Image 2026-12-08 at";

export const pieces: PieceMeta[] = [
  // ---------------------------------------------------------------- masculino
  { id: "masculino-polo-azul-marinho", category: "masculino", name: "Polo azul-marinho", audience: "Masculino", brand: "Gangster", source: `${SRC} 17.14.05.jpeg`, rel: 0.64 },
  { id: "masculino-bermuda-cargo-cinza", category: "masculino", name: "Bermuda cargo cinza", audience: "Masculino", brand: "Mokai", source: `${SRC} 17.14.05.jpeg`, rel: 0.52 },
  { id: "masculino-regata-branca", category: "masculino", name: "Regata branca", audience: "Masculino", brand: "Cativa", source: `${SRC} 17.14.05.jpeg`, rel: 0.62 },
  { id: "masculino-calca-jeans-cinza", category: "masculino", name: "Calça jeans cinza", audience: "Masculino", brand: "Gangster", source: `${SRC} 17.14.05.jpeg`, rel: 1 },
  { id: "masculino-camiseta-branca-gangster", category: "masculino", name: "Camiseta branca", audience: "Masculino", brand: "Gangster", source: "folhas enviadas em 2026-12-10", rel: 0.64 },
  { id: "masculino-camiseta-vermelha-gangster", category: "masculino", name: "Camiseta vermelha", audience: "Masculino", brand: "Gangster", source: "folhas enviadas em 2026-12-10", rel: 0.64 },
  { id: "masculino-polo-cinza-gangster", category: "masculino", name: "Polo cinza", audience: "Masculino", brand: "Gangster", source: "folhas enviadas em 2026-12-10", rel: 0.64 },
  // ----------------------------------------------------------------- feminino
  { id: "feminino-calca-jeans-floral", category: "feminino", name: "Calça jeans floral", audience: "Feminino", brand: "Ri19", source: `${SRC} 17.14.07 (2).jpeg`, rel: 1 },
  { id: "feminino-vestido-verde", category: "feminino", name: "Vestido verde", audience: "Feminino", brand: "Miss Girls", source: `${SRC} 17.14.08.jpeg`, rel: 0.9 },
  { id: "feminino-regata-canelada", category: "feminino", name: "Regata canelada", audience: "Feminino", brand: null, source: `${SRC} 17.14.07 (1).jpeg`, rel: 0.54 },
  { id: "feminino-saia-jeans", category: "feminino", name: "Short saia jeans", audience: "Feminino", brand: null, source: `${SRC} 17.14.08 (1).jpeg`, rel: 0.4 },
  { id: "feminino-calca-jeans-cintura-alta", category: "feminino", name: "Calça jeans cintura alta", audience: "Feminino", brand: null, source: "folhas enviadas em 2026-12-10", rel: 1 },
  { id: "feminino-short-jeans-laco", category: "feminino", name: "Short jeans com laço", audience: "Feminino", brand: null, source: "folhas enviadas em 2026-12-10", rel: 0.42 },
  // ----------------------------------------------------------------- infantil
  { id: "infantil-camiseta-estampada-marinho", category: "infantil", name: "Camiseta infantil estampada", audience: "Infantil masculino", brand: "Boca Grande", source: `${SRC} 17.14.05 (1).jpeg`, rel: 0.42 },
  { id: "infantil-camisa-azul-ursinho", category: "infantil", name: "Camisa infantil", audience: "Infantil masculino", brand: "LP Kids", source: `${SRC} 17.14.06 (1).jpeg`, rel: 0.42 },
  { id: "infantil-bermuda-caramelo", category: "infantil", name: "Bermuda infantil", audience: "Infantil masculino", brand: "LP Kids", source: `${SRC} 17.14.06.jpeg`, rel: 0.34 },
  { id: "infantil-regata-creme", category: "infantil", name: "Blusinha infantil", audience: "Infantil feminino", brand: "Boca Grande", source: `${SRC} 17.14.08 (2).jpeg`, rel: 0.4 },
  { id: "infantil-saia-rosa-floral", category: "infantil", name: "Saia infantil", audience: "Infantil feminino", brand: "Boca Grande", source: `${SRC} 17.14.08 (2).jpeg`, rel: 0.36 },
  { id: "infantil-camiseta-sweet-treat", category: "infantil", name: "Camiseta infantil feminina", audience: "Infantil feminino", brand: null, source: `${SRC} 17.14.07.jpeg`, rel: 0.42 },
  { id: "infantil-bermuda-cargo-marinho", category: "infantil", name: "Bermuda cargo infantil", audience: "Infantil masculino", brand: null, source: "folhas enviadas em 2026-12-10", rel: 0.36 },
  { id: "infantil-camiseta-amarela", category: "infantil", name: "Camiseta amarela infantil", audience: "Infantil masculino", brand: null, source: "folhas enviadas em 2026-12-10", rel: 0.42 },
  { id: "infantil-blusa-marinho-babado", category: "infantil", name: "Blusa infantil com babado", audience: "Infantil feminino", brand: null, source: "folhas enviadas em 2026-12-10", rel: 0.4 },
  { id: "infantil-maio-roxo-macas", category: "infantil", name: "Maiô infantil", audience: "Infantil feminino", brand: null, source: "folhas enviadas em 2026-12-10", rel: 0.5 },
  { id: "infantil-saia-vermelha-cerejas", category: "infantil", name: "Saia infantil vermelha", audience: "Infantil feminino", brand: null, source: "folhas enviadas em 2026-12-10", rel: 0.36 },
];

/** Intercala masculino → feminino → infantil → masculino… (a ordem que aparece na arara "Tudo"). */
export const interleave = (list: PieceMeta[]): PieceMeta[] => {
  const order: CategoryId[] = ["masculino", "feminino", "infantil"];
  const buckets = order.map((c) => list.filter((p) => p.category === c));
  const out: PieceMeta[] = [];
  for (let i = 0; buckets.some((b) => i < b.length); i++) {
    for (const b of buckets) if (b[i]) out.push(b[i]);
  }
  return out;
};

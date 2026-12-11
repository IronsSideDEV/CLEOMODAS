/**
 * MARCAS DA LOJA (confirmadas pela Cleo Modas)
 * Para cadastrar outra marca: adicione um item no grupo certo e use o MESMO nome em `brand` dentro de src/data/pieces.ts.
 * Se existir src/assets/brands/<nome-em-minusculas-com-hifen>.webp (ex.: boca-grande.webp), a logo aparece no lugar do texto.
 */
export interface Brand {
  name: string;
  note?: string;
}

export interface BrandGroup {
  id: "adulto" | "infantil";
  title: string;
  brands: Brand[];
}

export const brandGroups: BrandGroup[] = [
  {
    id: "adulto",
    title: "Masculino e feminino",
    brands: [
      { name: "Gangster" },
      { name: "Cativa" },
      { name: "Mokai" },
      { name: "Miss Girls" },
      { name: "VB Girls" },
      { name: "K2B" },
      { name: "Majula" },
      { name: "Darlook" },
      { name: "Indy Jeans" },
      { name: "Ri19" },
      { name: "Savana" },
    ],
  },
  {
    id: "infantil",
    title: "Infantil",
    brands: [
      { name: "Boca Grande" },
      { name: "Marlan" },
      { name: "Kaiani" },
      { name: "Cacau Kids" },
      { name: "Le Petit" },
      { name: "Mima Kids" },
      { name: "Serelepe Kids" },
      { name: "Ser Garoto" },
      { name: "LP Kids" },
    ],
  },
];

/** lista simples (usada em SEO e na conferência dos nomes das peças) */
export const brands: Brand[] = brandGroups.flatMap((g) => g.brands);

/** Texto mostrado no lugar da marca quando a peça ainda não tem marca confirmada em pieces.ts. */
export const UNIDENTIFIED_BRAND_LABEL = "Cleo Modas";

/** Mantido por compatibilidade (SEO). */
export const SHOW_UNIDENTIFIED_BRAND = true;

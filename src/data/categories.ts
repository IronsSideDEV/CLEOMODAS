export type CategoryId = "masculino" | "feminino" | "infantil";

export interface Category {
  id: CategoryId;
  label: string;
  /** frase curta exibida sobre o showroom */
  tagline: string;
  /** texto de apoio (também ajuda no SEO) */
  description: string;
  /** mensagem inicial do WhatsApp ao perguntar sobre a categoria */
  whatsappMessage: string;
}

export const categories: Category[] = [
  {
    id: "masculino",
    label: "Masculino",
    tagline: "Moda masculina para o dia a dia",
    description:
      "Moda masculina das marcas Gangster, Mokay e Cativa. Arraste a arara e veja cada peça de lado, de frente e de costas.",
    whatsappMessage: "Olá! Vi a moda masculina no site da Cleo Modas e gostaria de saber mais.",
  },
  {
    id: "feminino",
    label: "Feminino",
    tagline: "Moda feminina casual",
    description:
      "Moda feminina das marcas Ri19 e Miss Girls, entre outras. Arraste a arara para girar cada peça antes de visitar a loja.",
    whatsappMessage: "Olá! Vi a moda feminina no site da Cleo Modas e gostaria de saber mais.",
  },
  {
    id: "infantil",
    label: "Infantil",
    tagline: "Moda infantil para meninos e meninas",
    description:
      "Moda infantil das marcas Boca Grande e LP Kids para meninos e meninas. Arraste a arara e confira as marcas.",
    whatsappMessage: "Olá! Vi a moda infantil no site da Cleo Modas e gostaria de saber mais.",
  },
];

export const categoryById = (id: CategoryId) => categories.find((c) => c.id === id)!;

/**
 * CONFIGURAÇÃO CENTRAL DA CLEO MODAS
 * Tudo que é informação comercial fica aqui. Não espalhe esses dados pelo código.
 */
export const site = {
  name: "Cleo Modas",
  legalDescription: "Loja de roupas masculinas, femininas e infantis na Zona Leste de São Paulo",
  /** Troque pelo domínio real (com https://, sem barra no final). Usado em canonical, sitemap, Open Graph e Schema.org. */
  domain: "https://www.cleomodas.com.br",
  language: "pt-BR",

  /** Telefone exibido no site e usado no WhatsApp (somente números, com DDI 55). */
  phoneDisplay: "(11) 91532-9749",
  phoneE164: "+5511915329749",
  whatsappNumber: "5511915329749",
  whatsappGreeting: "Olá! Vi o site da Cleo Modas e gostaria de mais informações.",

  /** Link do perfil da loja no Google Maps (o "compartilhar" do Google). Se estiver vazio, o botão usa a busca pelo endereço. */
  mapsShareUrl: "https://share.google/LRLNbxlfiDHfjGcDK",

  /** Preencha quando tiver. Deixe vazio ("") para esconder do site. */
  instagramUser: "", // exemplo: "cleomodas" (sem @)
  /** Horário de funcionamento. Deixe lista vazia para exibir "consulte pelo WhatsApp". */
  openingHours: [] as { days: string; opens: string; closes: string; schemaDays: string[] }[],
  // exemplo:
  // { days: "Segunda a sábado", opens: "09:00", closes: "18:00",
  //   schemaDays: ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"] }

  address: {
    street: "Rua Padre Josimo Moraes Tavares, 30",
    neighborhood: "Jardim Alto Alegre",
    city: "São Paulo",
    region: "SP",
    area: "Zona Leste",
    postalCode: "", // preencha o CEP se quiser que apareça no Schema.org
    country: "BR",
  },

  /** Rastreamento: deixe vazio até ter os IDs reais. */
  analytics: {
    ga4MeasurementId: "", // ex.: "G-XXXXXXXXXX"
    searchConsoleVerification: "", // conteúdo da meta google-site-verification
  },

  /** Cores de referência (também em src/styles/tokens.css). */
  themeColor: "#ecebe7",
} as const;

export const fullAddress = () => {
  const a = site.address;
  return `${a.street}, ${a.neighborhood}, ${a.city} - ${a.region}`;
};

export const fullAddressLong = () => {
  const a = site.address;
  return `${a.street}, ${a.neighborhood}, ${a.area}, ${a.city} - ${a.region}, Brasil`;
};

export const mapsUrl = () =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddressLong())}`;

/** Botão "Abrir no Google Maps": usa o link do perfil da loja, ou a busca pelo endereço */
export const placeUrl = () => site.mapsShareUrl || mapsUrl();

/** Rota no Waze até o endereço */
export const wazeUrl = () => `https://waze.com/ul?q=${encodeURIComponent(fullAddressLong())}&navigate=yes`;

export const whatsappUrl = (message: string = site.whatsappGreeting) =>
  `https://wa.me/${site.whatsappNumber}?text=${encodeURIComponent(message)}`;

export const instagramUrl = () => (site.instagramUser ? `https://www.instagram.com/${site.instagramUser}/` : "");

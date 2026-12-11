import type { Plugin, ResolvedConfig } from "vite";
import fs from "node:fs";
import path from "node:path";
import { site, fullAddress, mapsUrl } from "../src/config/site";
import { categories } from "../src/data/categories";
import { pieces } from "../src/data/pieces";
import { brands } from "../src/data/brands";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface Page { path: string; title: string; description: string; h1: string }

const pages: Page[] = [
  {
    path: "/",
    title: "Cleo Modas | Moda masculina, feminina e infantil na Zona Leste de SP",
    description: "Cleo Modas, loja de roupas masculinas, femininas e infantis no Jardim Alto Alegre, Zona Leste de São Paulo. Veja as peças no showroom e fale pelo WhatsApp.",
    h1: "Moda masculina, feminina e infantil na Zona Leste de São Paulo",
  },
  ...categories.map((c) => ({
    path: `/${c.id}/`,
    title: `${c.id === "infantil" ? "Moda infantil" : c.id === "masculino" ? "Moda masculina" : "Moda feminina"} | Cleo Modas, Zona Leste de SP`,
    description: `${c.description} Cleo Modas, Jardim Alto Alegre, São Paulo.`,
    h1: c.tagline,
  })),
  {
    path: "/marcas/",
    title: "Marcas de moda | Cleo Modas, Zona Leste de SP",
    description: "A Cleo Modas trabalha com diferentes marcas de moda masculina, feminina e infantil. Veja as marcas e pergunte pelo WhatsApp.",
    h1: "Marcas de moda na Cleo Modas",
  },
];

const url = (p: string) => `${site.domain}${p}`;

const schema = () => {
  const a = site.address;
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "ClothingStore",
    "@id": `${site.domain}/#loja`,
    name: site.name,
    description: site.legalDescription,
    url: site.domain + "/",
    image: `${site.domain}/og-cleo-modas.jpg`,
    telephone: site.phoneE164,
    address: {
      "@type": "PostalAddress",
      streetAddress: a.street,
      addressLocality: a.city,
      addressRegion: a.region,
      addressCountry: a.country,
      ...(a.postalCode ? { postalCode: a.postalCode } : {}),
    },
    areaServed: `${a.area} de ${a.city}`,
    hasMap: mapsUrl(),
    knowsAbout: ["Moda masculina", "Moda feminina", "Moda infantil"],
  };
  if (site.instagramUser) ld.sameAs = [`https://www.instagram.com/${site.instagramUser}/`];
  if (site.openingHours.length)
    ld.openingHoursSpecification = site.openingHours.map((h) => ({
      "@type": "OpeningHoursSpecification", dayOfWeek: h.schemaDays, opens: h.opens, closes: h.closes,
    }));
  if (brands.length) ld.brand = brands.map((b) => ({ "@type": "Brand", name: b.name }));
  return JSON.stringify(ld);
};

const head = (pg: Page) => `
    <title>${esc(pg.title)}</title>
    <meta name="description" content="${esc(pg.description)}" />
    <link rel="canonical" href="${url(pg.path)}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="pt_BR" />
    <meta property="og:site_name" content="${esc(site.name)}" />
    <meta property="og:title" content="${esc(pg.title)}" />
    <meta property="og:description" content="${esc(pg.description)}" />
    <meta property="og:url" content="${url(pg.path)}" />
    <meta property="og:image" content="${site.domain}/og-cleo-modas.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Logo da ${esc(site.name)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(pg.title)}" />
    <meta name="twitter:description" content="${esc(pg.description)}" />
    <meta name="twitter:image" content="${site.domain}/og-cleo-modas.jpg" />
    ${site.analytics.searchConsoleVerification ? `<meta name="google-site-verification" content="${esc(site.analytics.searchConsoleVerification)}" />` : ""}
    <script type="application/ld+json">${schema()}</script>
    ${site.analytics.ga4MeasurementId ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(site.analytics.ga4MeasurementId)}"></script>
    <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${esc(site.analytics.ga4MeasurementId)}');</script>` : ""}`;

/** Conteúdo essencial em HTML puro (lido por buscadores antes do JavaScript; o React o substitui ao montar). */
const staticBody = (pg: Page) => `
<div class="sr-only" id="seo-static">
  <h1>${esc(pg.h1)}</h1>
  <p>${esc(site.name)}: ${esc(site.legalDescription)}. ${esc(fullAddress())}. WhatsApp ${esc(site.phoneDisplay)}.</p>
  ${categories.map((c) => `<section><h2>${esc(c.label)}</h2><p>${esc(c.description)}</p><ul>${pieces.filter((p) => p.category === c.id).map((p) => `<li>${esc(p.name)}${p.brand ? " — " + esc(p.brand) : ""}</li>`).join("")}</ul></section>`).join("")}
  <section><h2>Marcas</h2><p>A ${esc(site.name)} trabalha com diferentes marcas de moda masculina, feminina e infantil.</p>${brands.length ? `<ul>${brands.map((b) => `<li>${esc(b.name)}</li>`).join("")}</ul>` : ""}</section>
  <section><h2>Localização e contato</h2><address>${esc(fullAddress())}</address><p><a href="${mapsUrl()}">Abrir no Google Maps</a></p></section>
</div>`;

export default function seoPlugin(): Plugin {
  let currentPath = "/";
  let cfg: ResolvedConfig;
  return {
    name: "cleo-seo",
    enforce: "post",
    configResolved(c) { cfg = c; },
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        const pg = pages.find((p) => ctx.path === p.path || ctx.path === p.path + "index.html") ?? pages[0];
        currentPath = pg.path;
        return html.replace("<!--SEO_HEAD-->", head(pg)).replace("<!--SEO_STATIC-->", staticBody(pg));
      },
    },
    generateBundle() {
      const lastmod = new Date().toISOString().slice(0, 10);
      this.emitFile({
        type: "asset", fileName: "sitemap.xml",
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
          .map((p) => `  <url><loc>${url(p.path)}</loc><lastmod>${lastmod}</lastmod><changefreq>monthly</changefreq><priority>${p.path === "/" ? "1.0" : "0.8"}</priority></url>`)
          .join("\n")}\n</urlset>\n`,
      });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: `User-agent: *\nAllow: /\n\nSitemap: ${site.domain}/sitemap.xml\n` });
    },
    closeBundle() {
      if (cfg.command !== "build") return;
      // páginas estáticas por rota (URLs amigáveis): /masculino/, /feminino/, /infantil/, /marcas/
      const out = path.resolve(cfg.root, cfg.build.outDir);
      const indexFile = path.join(out, "index.html");
      if (!fs.existsSync(indexFile)) return;
      const base = fs.readFileSync(indexFile, "utf8");
      for (const pg of pages.slice(1)) {
        const html = base.replace(head(pages[0]), head(pg)).replace(staticBody(pages[0]), staticBody(pg));
        const dir = path.join(out, pg.path);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "index.html"), html);
      }
    },
    configureServer(server) {
      // no dev, /masculino/ etc. também servem o index
      server.middlewares.use((req, _res, next) => {
        if (req.url && /^\/(masculino|feminino|infantil|marcas)\/?$/.test(req.url.split("?")[0])) req.url = "/index.html";
        next();
      });
      void currentPath;
    },
  };
}

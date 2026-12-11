import { brandGroups } from "../data/brands";
import { site, whatsappUrl } from "../config/site";
import { WhatsAppIcon } from "./Icons";

const logoFiles = import.meta.glob("/src/assets/brands/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const slug = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const WIDE = new Set(["Mokay", "Cativa"]); // logos largas: aparecem sozinhas; as redondas/quadradas vêm com o nome
const logoOf = (name: string) => logoFiles[`/src/assets/brands/${slug(name)}.webp`];

export default function Brands() {
  return (
    <section id="marcas" className="brands" aria-labelledby="marcas-title">
      <div className="brands__bg" aria-hidden="true">
        <i className="brands__blob brands__blob--a" />
        <i className="brands__blob brands__blob--b" />
        <i className="brands__blob brands__blob--c" />
      </div>
      <div className="wrap brands__grid">
        <div className="brands__text">
          <p className="eyebrow">Marcas</p>
          <h2 id="marcas-title" className="section-title">As melhores marcas para <em className="gold">toda a família</em></h2>
          <p>
            A {site.name} trabalha com marcas de moda masculina, feminina e infantil, e muitas outras. Procura uma marca específica?
            Pergunte pelo WhatsApp e a gente confirma se está na loja.
          </p>
          <a
            className="btn btn--gold"
            href={whatsappUrl("Olá! Gostaria de saber quais marcas a Cleo Modas tem na loja.")}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsAppIcon /> Perguntar pelas marcas
          </a>
        </div>

        <div className="brands__panel lg" aria-label="Marcas disponíveis na Cleo Modas">
          {brandGroups.map((g) => (
            <div key={g.id} className="brands__group">
              <h3 className="brands__group-title">{g.title}</h3>
              <ul className="brands__list">
                {g.brands.map((b) => {
                  const logo = logoOf(b.name);
                  const wide = !!logo && WIDE.has(b.name);
                  return (
                    <li key={b.name} className={`brands__chip lg-chip${wide ? " has-logo" : logo ? " has-badge" : ""}`}>
                      {logo && <img src={logo} alt={wide ? `Marca ${b.name}` : ""} loading="lazy" />}
                      {!wide && <span>{b.name}</span>}
                    </li>
                  );
                })}
                {g.id === "infantil" && <li className="brands__chip lg-chip brands__chip--more"><span>+ muitas outras</span></li>}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

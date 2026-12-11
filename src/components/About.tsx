import { site, fullAddress } from "../config/site";
import logoUrl from "../assets/brand/logo-dourado.webp";

const facades = import.meta.glob("/src/assets/brand/fachada.*", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const facade = Object.values(facades)[0];

export default function About() {
  return (
    <section id="sobre" className="about" aria-labelledby="sobre-title">
      <div className="wrap about__grid">
        <div className="about__text">
          <p className="eyebrow">Sobre</p>
          <h2 id="sobre-title" className="section-title">A <em className="gold">loja</em></h2>
          <p>
            A {site.name} é uma loja de roupas masculinas, femininas e infantis no {site.address.neighborhood}, na{" "}
            {site.address.area} de {site.address.city}.
          </p>
          <p>
            Aqui você encontra peças para o dia a dia de toda a família. Se preferir, converse com a gente pelo
            WhatsApp antes de vir: é só dizer o que procura e o tamanho.
          </p>
          <p className="about__where">{fullAddress()}</p>
        </div>

        <figure className="about__figure">
          {facade ? (
            <img src={facade} alt={`Fachada da ${site.name}, ${fullAddress()}`} loading="lazy" />
          ) : (
            <div className="about__mark glass" aria-hidden="true">
              <img src={logoUrl} alt="" width="778" height="600" loading="lazy" />
            </div>
          )}
        </figure>
      </div>
    </section>
  );
}

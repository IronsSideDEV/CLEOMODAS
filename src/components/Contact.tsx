import { site, fullAddressLong, mapsUrl, whatsappUrl, instagramUrl } from "../config/site";
import { InstagramIcon, PinIcon, WhatsAppIcon } from "./Icons";

export default function Contact() {
  const ig = instagramUrl();
  return (
    <section id="contato" className="contact" aria-labelledby="contato-title">
      <div className="wrap contact__grid">
        <div>
          <p className="eyebrow">Contato</p>
          <h2 id="contato-title" className="section-title">Localização e <em className="gold">contato</em></h2>
          <p className="contact__lead">
            Venha conhecer as peças de perto ou chame a gente no WhatsApp para tirar dúvidas.
          </p>
          <div className="contact__actions">
            <a className="btn btn--gold" href={whatsappUrl()} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon /> Chamar no WhatsApp
            </a>
            <a className="btn" href={mapsUrl()} target="_blank" rel="noopener noreferrer">
              <PinIcon /> Abrir no Google Maps
            </a>
          </div>
        </div>

        <dl className="contact__list glass">
          <div>
            <dt>Endereço</dt>
            <dd>
              <address>
                {site.address.street}
                <br />
                {site.address.neighborhood}, {site.address.area}
                <br />
                {site.address.city} – {site.address.region}
                {site.address.postalCode ? <> · CEP {site.address.postalCode}</> : null}
              </address>
              <span className="sr-only">{fullAddressLong()}</span>
            </dd>
          </div>
          <div>
            <dt>WhatsApp e telefone</dt>
            <dd>
              <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer">{site.phoneDisplay}</a>
            </dd>
          </div>
          <div>
            <dt>Horário de funcionamento</dt>
            <dd>
              {site.openingHours.length ? (
                <ul>
                  {site.openingHours.map((h) => (
                    <li key={h.days}>{h.days}: {h.opens} às {h.closes}</li>
                  ))}
                </ul>
              ) : (
                "Consulte o horário pelo WhatsApp."
              )}
            </dd>
          </div>
          {ig && (
            <div>
              <dt>Instagram</dt>
              <dd>
                <a href={ig} target="_blank" rel="noopener noreferrer" className="contact__ig">
                  <InstagramIcon /> @{site.instagramUser}
                </a>
              </dd>
            </div>
          )}
        </dl>
      </div>
    </section>
  );
}

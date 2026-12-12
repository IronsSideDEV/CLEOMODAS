import { site, fullAddress } from "../config/site";
import logoUrl from "../assets/brand/logo-dourado.webp";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer__grid">
        <img src={logoUrl} alt={`Logo ${site.name}`} width="778" height="600" loading="lazy" className="footer__logo" />
        <div>
          <p className="footer__name">{site.name}</p>
          <p>{site.legalDescription}.</p>
          <p>{fullAddress()}</p>
        </div>
        <nav aria-label="Rodapé">
          <ul>
            <li><a href="#inicio">Loja</a></li>
            <li><a href="#marcas">Marcas</a></li>
            <li><a href="#sobre">A loja</a></li>
            <li><a href="#contato">Como chegar</a></li>
          </ul>
        </nav>
      </div>
      <p className="wrap footer__copy">© {new Date().getFullYear()} {site.name}. Todos os direitos reservados.</p>
    </footer>
  );
}

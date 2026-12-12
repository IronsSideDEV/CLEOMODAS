import { useEffect, useState } from "react";
import { site, whatsappUrl } from "../config/site";
import { WhatsAppIcon } from "./Icons";
import logoUrl from "../assets/brand/logo-dourado.webp";

const links = [
  { id: "inicio", label: "Loja" },
  { id: "marcas", label: "Marcas" },
  { id: "sobre", label: "Sobre" },
  { id: "contato", label: "Como chegar" },
];

export default function Header({ visible }: { visible: boolean }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("inicio");
  const [scrolled, setScrolled] = useState(false);

  // a barra de vidro só aparece depois que a página rola; no topo o hero fica inteiro
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // seção atual (sublinhado dourado, como na referência)
  useEffect(() => {
    const els = links.map((l) => document.getElementById(l.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setCurrent(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <header className={`header${visible ? " is-visible" : ""}${scrolled || open ? " is-scrolled" : ""}`}>
      <div className="header__bar wrap">
        <a className="header__logo" href="#inicio" aria-label={`${site.name} — início`} onClick={() => setOpen(false)}>
          <img src={logoUrl} alt={`Logo ${site.name}`} width="778" height="600" />
        </a>

        <nav className={`header__nav${open ? " is-open" : ""}`} aria-label="Principal" id="menu-principal">
          <ul>
            {links.map((l) => (
              <li key={l.id}>
                <a href={`#${l.id}`} className={current === l.id ? "is-current" : undefined} aria-current={current === l.id ? "true" : undefined} onClick={() => setOpen(false)}>{l.label}</a>
              </li>
            ))}
          </ul>
          <a className="btn header__cta" href={whatsappUrl()} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon /> WhatsApp
          </a>
        </nav>

        <button
          type="button"
          className="header__toggle"
          aria-expanded={open}
          aria-controls="menu-principal"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">{open ? "Fechar menu" : "Abrir menu"}</span>
          <span aria-hidden="true" className="header__burger" />
        </button>
      </div>
    </header>
  );
}

import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { site, fullAddressLong, placeUrl, wazeUrl, whatsappUrl, instagramUrl } from "../config/site";
import { InstagramIcon, PinIcon, RouteIcon, WhatsAppIcon } from "./Icons";

/** Rota ilustrativa (não é o mapa real): cantos arredondados, da "entrada" do bairro até a loja */
const ROUTE = "M70 450 L70 372 Q70 340 102 340 L258 340 Q290 340 290 308 L290 282 Q290 250 322 250 L398 250 Q430 250 430 218 L430 170";
const H_ST = [70, 170, 250, 340, 430, 490];
const V_ST = [70, 180, 290, 430, 540];

/** quarteirões decorativos entre as ruas (posições fixas, para o desenho não mudar a cada visita) */
const BLOCKS: [number, number, number, number][] = [
  [84, 84, 84, 74], [194, 84, 84, 74], [304, 84, 114, 74], [444, 84, 84, 74],
  [84, 184, 84, 56], [194, 184, 84, 56], [304, 184, 114, 56], [444, 184, 84, 56],
  [84, 264, 84, 64], [194, 264, 84, 64], [304, 264, 114, 64], [444, 264, 84, 64],
  [84, 354, 84, 64], [194, 354, 84, 64], [304, 354, 114, 64], [444, 354, 84, 64],
  [194, 444, 84, 34], [304, 444, 114, 34], [444, 444, 84, 34],
];

export default function Contact() {
  const root = useRef<HTMLElement>(null);
  const ig = instagramUrl();

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      el.classList.add("is-in"); // estado final direto, sem animação
      return;
    }
    const q = <T extends Element>(s: string) => Array.from(el.querySelectorAll<T>(s));
    const routeEls = q<SVGPathElement>(".arrive__route, .arrive__route-glow");
    const len = routeEls[0]?.getTotalLength() ?? 600;
    const streets = q<SVGPathElement>(".arrive__st");
    const pin = el.querySelector(".arrive__pin");
    const chip = el.querySelector(".arrive__chip");
    const you = el.querySelector(".arrive__you");
    const map = el.querySelector(".arrive__map");

    gsap.set(routeEls, { strokeDasharray: len, strokeDashoffset: len });
    streets.forEach((s) => {
      const l = s.getTotalLength();
      gsap.set(s, { strokeDasharray: l, strokeDashoffset: l });
    });
    gsap.set(q(".arrive__reveal"), { autoAlpha: 0, y: 26 });
    gsap.set(map, { autoAlpha: 0, y: 40, scale: 0.97 });
    gsap.set(q(".arrive__block"), { autoAlpha: 0 });
    gsap.set(pin, { autoAlpha: 0, y: -80 });
    gsap.set(chip, { autoAlpha: 0, y: 10, scale: 0.92, transformOrigin: "50% 50%" });
    gsap.set(you, { autoAlpha: 0, scale: 0.4, transformOrigin: "50% 50%" });

    const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
    tl.to(q(".arrive__reveal"), { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.09 }, 0)
      .to(map, { autoAlpha: 1, y: 0, scale: 1, duration: 1.1, ease: "expo.out" }, 0.1)
      .to(q(".arrive__block"), { autoAlpha: 1, duration: 1.1, stagger: { each: 0.03, from: "random" }, ease: "power1.inOut" }, 0.3)
      .to(streets, { strokeDashoffset: 0, duration: 1.5, stagger: 0.06, ease: "power2.inOut" }, 0.25)
      .to(you, { autoAlpha: 1, scale: 1, duration: 0.6, ease: "back.out(2)" }, 0.9)
      .to(routeEls, { strokeDashoffset: 0, duration: 2.3, ease: "power2.inOut" }, 1.15)
      .to(pin, { autoAlpha: 1, y: 0, duration: 0.9, ease: "back.out(1.5)" }, 3.2)
      .add(() => el.classList.add("is-in"), 3.5)
      .to(chip, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, ease: "expo.out" }, 3.55);

    const io = new IntersectionObserver(
      (e) => {
        if (e[0]?.isIntersecting) {
          tl.play();
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      tl.kill();
    };
  }, []);

  return (
    <section ref={root} id="contato" className="arrive" aria-labelledby="contato-title">
      <div className="wrap arrive__grid">
        <div className="arrive__copy">
          <p className="eyebrow arrive__reveal">Como chegar</p>
          <h2 id="contato-title" className="section-title arrive__reveal">Sua próxima visita <em className="gold">começa aqui</em></h2>
          <p className="arrive__lead arrive__reveal">
            Venha conhecer as peças de perto. Estamos na Zona Leste de São Paulo, e a gente também atende pelo WhatsApp.
          </p>

          <div className="arrive__addr arrive__reveal">
            <span className="arrive__addr-ico"><PinIcon /></span>
            <address>
              <strong>{site.address.street}</strong>
              <span>{site.address.neighborhood}, {site.address.area}</span>
              <span>{site.address.city} – {site.address.region}{site.address.postalCode ? <> · CEP {site.address.postalCode}</> : null}</span>
              <span className="sr-only">{fullAddressLong()}</span>
            </address>
          </div>

          <div className="arrive__actions arrive__reveal">
            <a className="btn arrive__primary" href={placeUrl()} target="_blank" rel="noopener noreferrer">
              <PinIcon /> Abrir no Google Maps
            </a>
            <a className="btn" href={wazeUrl()} target="_blank" rel="noopener noreferrer">
              <RouteIcon /> Rota no Waze
            </a>
            <a className="btn" href={whatsappUrl()} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon /> WhatsApp
            </a>
          </div>

          <dl className="arrive__facts arrive__reveal">
            <div>
              <dt>WhatsApp e telefone</dt>
              <dd><a href={whatsappUrl()} target="_blank" rel="noopener noreferrer">{site.phoneDisplay}</a></dd>
            </div>
            <div>
              <dt>Horário</dt>
              <dd>
                {site.openingHours.length
                  ? site.openingHours.map((h) => <span key={h.days}>{h.days}: {h.opens} às {h.closes}</span>)
                  : "Consulte pelo WhatsApp"}
              </dd>
            </div>
            {ig && (
              <div>
                <dt>Instagram</dt>
                <dd><a href={ig} target="_blank" rel="noopener noreferrer" className="arrive__ig"><InstagramIcon /> @{site.instagramUser}</a></dd>
              </div>
            )}
          </dl>
        </div>

        <figure className="arrive__map" aria-hidden="true">
          <svg viewBox="0 0 600 520" preserveAspectRatio="xMidYMid slice" focusable="false">
            <defs>
              <linearGradient id="arrive-route" gradientUnits="userSpaceOnUse" x1="70" y1="450" x2="430" y2="170">
                <stop offset="0" stopColor="#9c7a3b" />
                <stop offset="1" stopColor="#f6e3b4" />
              </linearGradient>
              <linearGradient id="arrive-pin" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#f6e3b4" />
                <stop offset="1" stopColor="#b8934d" />
              </linearGradient>
              <radialGradient id="arrive-spot" cx="0.72" cy="0.33" r="0.6">
                <stop offset="0" stopColor="#e2bc78" stopOpacity="0.2" />
                <stop offset="1" stopColor="#e2bc78" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="600" height="520" fill="url(#arrive-spot)" />
            {BLOCKS.map(([x, y, w, h], i) => <rect key={i} className="arrive__block" x={x} y={y} width={w} height={h} rx="7" />)}
            <path className="arrive__park" d="M452 92 q40 -10 66 12 q16 22 -6 44 q-34 14 -60 -6 q-18 -26 0 -50Z" />
            {H_ST.map((y) => <path key={`h${y}`} className="arrive__st" d={`M0 ${y} H600`} />)}
            {V_ST.map((x) => <path key={`v${x}`} className="arrive__st" d={`M${x} 0 V520`} />)}
            <path className="arrive__st arrive__st--ave" d="M-10 150 L610 410" />

            <path className="arrive__route-glow" d={ROUTE} />
            <path className="arrive__route" d={ROUTE} />

            <g transform="translate(70 450)">
              <g className="arrive__you">
                <circle r="13" className="arrive__you-ring" />
                <circle r="5.5" className="arrive__you-dot" />
                <text x="22" y="4" className="arrive__you-txt">Você</text>
              </g>
            </g>

            <g transform="translate(430 170)">
              <ellipse className="arrive__ring" rx="26" ry="10" />
              <ellipse className="arrive__ring arrive__ring--2" rx="26" ry="10" />
              <ellipse className="arrive__ring arrive__ring--3" rx="26" ry="10" />
              <ellipse className="arrive__base" rx="9" ry="3.4" />
              <g className="arrive__pin">
                <path d="M0 0 C-12 -20 -22 -31 -22 -46 A22 22 0 1 1 22 -46 C22 -31 12 -20 0 0Z" fill="url(#arrive-pin)" />
                <circle cy="-46" r="8.5" fill="#120d08" />
              </g>
              <g transform="translate(0 -92)">
                <g className="arrive__chip">
                  <rect x="-76" y="-19" width="152" height="38" rx="19" />
                  <text y="5" textAnchor="middle">Cleo Modas</text>
                </g>
              </g>
            </g>
          </svg>
          <span className="arrive__shine" />
        </figure>
      </div>
    </section>
  );
}

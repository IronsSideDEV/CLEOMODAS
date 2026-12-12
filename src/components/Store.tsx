import { memo, useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { StoreScene, WALLS, type Mode } from "../store/scene";
import type { PieceMeta } from "../data/pieces";
import { UNIDENTIFIED_BRAND_LABEL } from "../data/brands";
import { whatsappUrl } from "../config/site";
import { prefersReducedMotion } from "../lib/motion";
import { WhatsAppIcon } from "./Icons";
import logoUrl from "../assets/brand/logo-dourado.webp";

interface Props {
  /** índice da parede para abrir já com zoom (páginas /masculino/, /feminino/, /infantil/) */
  initialWall?: number | null;
  onReady?: () => void;
}

interface Focus {
  piece: PieceMeta;
  index: number;
  total: number;
}

const brandOf = (p: PieceMeta) => p.brand ?? UNIDENTIFIED_BRAND_LABEL;

/**
 * Loja virtual 3D: gira 360° arrastando; solte virado para uma arara e a câmera chega perto.
 * O texto da página não descreve roupa: só mostra a marca da peça em foco.
 */
function Store({ initialWall = null, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<StoreScene | null>(null);
  const [mode, setMode] = useState<Mode>("room");
  const [wall, setWall] = useState(initialWall ?? 0);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [guide, setGuide] = useState(false);
  const nav = useRef<HTMLElement>(null);

  /** guia de gesto: aparece só na primeira visita, bem discreto, e some assim que a pessoa arrasta */
  const endGuide = useCallback(() => {
    setGuide(false);
    try { localStorage.setItem("cm-guide", "1"); } catch { /* ignore */ }
  }, []);
  const startGuide = useCallback(() => {
    if (initialWall != null || prefersReducedMotion()) return;
    try { if (localStorage.getItem("cm-guide")) return; } catch { /* ignore */ }
    setGuide(true);
    window.setTimeout(() => setGuide(false), 14000);
  }, [initialWall]);

  useEffect(() => {
    if (!host.current) return;
    try {
      const s = new StoreScene(host.current, {
        initialWall,
        skipIntro: prefersReducedMotion() || initialWall != null,
        onMode: (m, w) => {
          setMode(m);
          setWall(w);
          if (m === "room") setFocus(null);
        },
        onFocus: (_w, index, total, piece) => setFocus(piece ? { piece, index, total } : null),
        onDrag: endGuide,
        onReady: () => {
          setReady(true);
          startGuide();
          onReady?.();
        },
      });
      scene.current = s;
      return () => {
        s.dispose();
        scene.current = null;
      };
    } catch {
      setFailed(true);
      onReady?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // barra de baixo: no celular ela rola para o lado. Bordas esmaecidas mostram que há mais, uma "espiada" única
  // desliza até a Menina, e a parede ativa é sempre trazida para o centro.
  useEffect(() => {
    const n = nav.current;
    if (!n) return;
    const upd = () => {
      n.classList.toggle("can-left", n.scrollLeft > 4);
      n.classList.toggle("can-right", n.scrollLeft + n.clientWidth < n.scrollWidth - 4);
    };
    upd();
    n.addEventListener("scroll", upd, { passive: true });
    const ro = new ResizeObserver(upd);
    ro.observe(n);
    return () => { n.removeEventListener("scroll", upd); ro.disconnect(); };
  }, []);
  useEffect(() => {
    const n = nav.current;
    if (!ready || !n || prefersReducedMotion()) return;
    const max = n.scrollWidth - n.clientWidth;
    if (max < 8) return;
    const t = gsap.to(n, { scrollLeft: Math.min(max, 84), duration: 0.9, ease: "power2.inOut", yoyo: true, repeat: 1, delay: 1.8 });
    return () => { t.kill(); };
  }, [ready]);
  useEffect(() => {
    const n = nav.current;
    const b = n?.querySelector<HTMLElement>(".is-active");
    if (!n || !b || !ready) return;
    n.scrollTo({ left: b.offsetLeft - (n.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
  }, [mode, wall, ready]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); scene.current?.step(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); scene.current?.step(-1); }
    else if (e.key === "Escape") scene.current?.exitRack();
  };

  const w = WALLS[wall];

  return (
    <section id="inicio" className={`store${ready ? " is-ready" : ""}${mode === "rack" ? " is-rack" : ""}`} aria-label="Loja virtual Cleo Modas" onKeyDown={onKey}>
      <h1 className="sr-only">Cleo Modas — moda masculina, feminina e infantil na Zona Leste de São Paulo</h1>
      <div ref={host} className="store__canvas" tabIndex={0} role="application" aria-label="Loja 3D. Arraste para girar 360 graus. Use as setas do teclado para navegar." />
      <div className="store__vignette" aria-hidden="true" />

      {failed && (
        <div className="store__fallback">
          <img src={logoUrl} alt="Cleo Modas" width="200" height="154" />
          <p>Moda masculina, feminina e infantil na Zona Leste de São Paulo.</p>
          <a className="btn" href={whatsappUrl()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon /> Falar no WhatsApp</a>
        </div>
      )}

      {/* carregando */}
      <div className="store__veil" aria-hidden="true">
        <img src={logoUrl} alt="" width="200" height="154" />
        <span>Abrindo a loja</span>
      </div>

      {/* guia de gesto (1ª visita) */}
      <div className={`store__gesture${guide ? " is-on" : ""}`} aria-hidden="true"><i /></div>

      {/* dica de uso */}
      <p className={`store__hint${mode === "room" && ready ? " is-on" : ""}`} aria-hidden="true">
        <span className="store__arrows">‹ ›</span> Arraste para girar 360° e chegar perto das araras
      </p>

      {/* marca da peça em foco (a loja não descreve a roupa: mostra a marca) */}
      <aside className={`store__panel${mode === "rack" && focus ? " is-on" : ""}`} aria-live="polite">
        <div className="store__panel-top">
          <span>{w.title}</span>
          <span className="store__count"><b>{focus ? String(focus.index + 1).padStart(2, "0") : "00"}</b> / {focus ? String(focus.total).padStart(2, "0") : "00"}</span>
        </div>
        <h2 key={focus?.piece.id} className="store__brand">{focus ? brandOf(focus.piece) : ""}</h2>
        <p className="store__hint2">Arraste para virar a peça</p>
        <a className="btn store__cta" href={whatsappUrl()} target="_blank" rel="noopener noreferrer" aria-label="Perguntar no WhatsApp">
          <WhatsAppIcon /> <span className="store__cta-label">Perguntar no WhatsApp</span>
        </a>
      </aside>

      {/* navegação em pílula (como na loja de referência) */}
      <nav ref={nav} className="store__nav" aria-label="Paredes da loja">
        <button type="button" className={mode === "room" ? "is-active" : ""} onClick={() => scene.current?.goRoom()}>Loja</button>
        {WALLS.map((x, i) => (
          <button key={x.id} type="button" className={mode === "rack" && wall === i ? "is-active" : ""} onClick={() => scene.current?.goToWall(i)}>
            {x.title}
          </button>
        ))}
      </nav>
    </section>
  );
}

export default memo(Store);

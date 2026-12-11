import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { FrameSequence } from "../lib/frameSequence";
import { getMannequinSequence } from "../lib/sequences";
import { mannequinPlan } from "../animations/mannequins";
import { prefersReducedMotion } from "../lib/motion";
import { ArrowIcon } from "./Icons";
import logoUrl from "../assets/brand/logo-dourado.webp";
import signature from "../assets/brand/assinatura.json";

gsap.registerPlugin(ScrollTrigger);

interface Props {
  onIntroDone: () => void;
  skipIntro?: boolean;
}

const sig = signature as { width: number; height: number; paths: { d: string; w: number; mono: boolean; len: number }[] };

export default function Hero({ onIntroDone, skipIntro = false }: Props) {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current!;
    const q = gsap.utils.selector(el);
    const reduce = skipIntro || prefersReducedMotion();
    let cancelled = false;
    let finished = false;

    // ---------- sequências de frames dos manequins (12 frames cada), carregadas já na montagem
    const seqs = mannequinPlan.map((m) => {
      const info = getMannequinSequence(m.id);
      return info ? new FrameSequence(info) : null;
    });
    const canvases = q<HTMLCanvasElement>(".mq__canvas");
    const ctxs = canvases.map((c) => c.getContext("2d")!);
    const proxies = mannequinPlan.map((m) => ({ f: m.rest }));
    const dirty = new Set<number>();
    // um único redesenho por quadro de tela, só dos manequins que mudaram
    const flush = () => {
      if (!dirty.size) return;
      dirty.forEach((i) => seqs[i]?.draw(ctxs[i], proxies[i].f, true, true));
      dirty.clear();
    };
    gsap.ticker.add(flush);
    const mark = (i: number) => () => dirty.add(i);

    const ready = Promise.all(seqs.map((s) => s?.loadAll(2)));

    const reveal = () => {
      finished = true;
      gsap.set(q(".mq, .hero__platform, .hero__beam, .hero__glow, .hero__glass, .hero__arc, .hero__copy > :not(.hero__glass), .hero__hint, .hero__scroll"), { clearProps: "willChange" });
      onIntroDone();
    };

    // estado final (ao pular, com movimento reduzido ou se a rolagem interromper)
    const applyFinal = () => {
      gsap.killTweensOf([...q(".hero__intro"), ...q(".mq"), ...q(".hero__copy > :not(.hero__glass)"), ...q(".hero__platform"), ...q(".hero__beam"), ...q(".hero__glow"), ...q(".hero__glass"), ...q(".hero__arc"), ...q(".hero__hint"), ...q(".hero__scroll")]);
      gsap.set(q(".hero__intro"), { autoAlpha: 0 });
      gsap.set(q(".mq, .hero__platform, .hero__beam, .hero__glow, .hero__glass, .hero__arc, .hero__copy > :not(.hero__glass), .hero__hint, .hero__scroll"), { autoAlpha: 1, x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, clearProps: "willChange" });
      gsap.set(q(".hero__skip"), { autoAlpha: 0 });
      proxies.forEach((p, i) => { p.f = mannequinPlan[i].rest; dirty.add(i); });
      flush();
      if (!finished) reveal();
    };

    let master: gsap.core.Timeline | null = null;

    const run = async () => {
      if (reduce) {
        await ready;
        if (!cancelled) applyFinal();
        return;
      }

      // estados iniciais (tudo só com transform/opacity: roda na GPU, sem repintar)
      mannequinPlan.forEach((m, i) => {
        gsap.set(q(".mq")[i], { autoAlpha: 0, x: m.from.x, y: m.from.y, scale: 0.93, transformOrigin: "50% 100%", willChange: "transform, opacity" });
      });
      gsap.set(q(".hero__platform"), { autoAlpha: 0, scaleX: 0.55, scaleY: 0.55, willChange: "transform, opacity" });
      gsap.set(q(".hero__glass"), { autoAlpha: 0, x: -140, willChange: "transform, opacity" });
      gsap.set(q(".hero__beam, .hero__glow, .hero__arc"), { autoAlpha: 0, x: -90, willChange: "transform, opacity" });
      gsap.set(q(".hero__copy > :not(.hero__glass), .hero__hint, .hero__scroll"), { autoAlpha: 0, x: -36, willChange: "transform, opacity" });
      proxies.forEach((_, i) => dirty.add(i));

      // 1) assinatura: cada traço do logo é "escrito" revelando a máscara
      const paths = q<SVGPathElement>(".sig__path");
      const mono = paths.filter((p) => p.dataset.mono === "1");
      const name = paths.filter((p) => p.dataset.mono !== "1");
      gsap.set(paths, { strokeDashoffset: 1 });
      gsap.set(q(".sig__fill"), { opacity: 0 });
      gsap.set(q(".sig"), { autoAlpha: 1 });

      const tl = gsap.timeline({ defaults: { ease: "power1.inOut" } });
      master = tl;
      let t = 0.2;
      mono.forEach((p) => {
        const d = gsap.utils.clamp(0.3, 0.8, Number(p.dataset.len) / 600);
        tl.to(p, { strokeDashoffset: 0, duration: d }, t);
        t += d * 0.55;
      });
      const nameStart = Math.max(t, 0.9);
      let tn = nameStart;
      const nameSpan = 0.95 / Math.max(name.length, 1);
      name.forEach((p) => {
        tl.to(p, { strokeDashoffset: 0, duration: Math.max(nameSpan * 1.8, 0.28) }, tn);
        tn += nameSpan;
      });
      tl.to(q(".sig__fill"), { opacity: 1, duration: 0.4, ease: "power1.out" }, tn + 0.05);

      // 2) espera os frames (normalmente já chegaram) e acende a luz do palco
      tl.addLabel("luz", tn + 0.7);
      tl.call(() => {
        tl.pause();
        const go = () => {
          if (cancelled || finished) return;
          proxies.forEach((_, i) => dirty.add(i)); // frames prontos: desenha a pose de repouso antes de aparecer
          tl.resume();
        };
        ready.then(go);
        window.setTimeout(go, 6000); // nunca trava se a rede estiver lenta
      }, undefined, "luz-=0.01");
      tl.to(q(".sig"), { autoAlpha: 0, scale: 0.96, duration: 0.7, ease: "power2.in" }, "luz");
      tl.to(q(".hero__intro"), { autoAlpha: 0, duration: 1.1, ease: "power2.out" }, "luz+=0.2");

      // 3) entrada cinematográfica
      //    a) cenário e conteúdo entram da esquerda para a direita
      tl.to(q(".hero__glass"), { autoAlpha: 1, x: 0, duration: 1.5, ease: "expo.out" }, "luz+=0.2");
      tl.to(q(".hero__beam, .hero__glow, .hero__arc"), { autoAlpha: 1, x: 0, duration: 1.9, ease: "expo.out", stagger: 0.12 }, "luz+=0.3");
      tl.to(q(".hero__platform"), { autoAlpha: 1, scaleX: 1, scaleY: 1, duration: 1.7, ease: "expo.out" }, "luz+=0.6");
      tl.to(q(".hero__copy > :not(.hero__glass), .hero__hint, .hero__scroll"), { autoAlpha: 1, x: 0, duration: 1.1, stagger: 0.1, ease: "power3.out" }, "luz+=0.5");
      //    b) manequins um a um; cada um começa antes de o anterior terminar (sobreposição), até formar o grupo
      mannequinPlan.forEach((m, i) => {
        tl.to(q(".mq")[i], { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: 1.7, ease: "power3.out" }, `luz+=${1.25 + m.delay}`);
      });
      tl.to(q(".hero__skip"), { autoAlpha: 0, duration: 0.3 }, "luz");
      tl.call(reveal, undefined, "luz+=1.8");
      tl.call(() => { gsap.set(q(".mq"), { clearProps: "willChange" }); }, undefined, `luz+=${1.25 + mannequinPlan[mannequinPlan.length - 1].delay + 1.8}`);
    };
    run();

    // rolar a página durante a abertura acelera até o fim (a abertura nunca trava o site)
    const onScroll = () => {
      if (!finished && window.scrollY > 24) {
        if (master) master.timeScale(6);
        window.removeEventListener("scroll", onScroll);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    (el.querySelector(".hero__skip") as HTMLButtonElement)?.addEventListener("click", () => {
      master?.kill();
      ready.then(() => !cancelled && applyFinal());
    });

    // ---------- giro dos manequins: só arrastar (sem clique). Ao soltar, voltam para a pose de repouso.
    const stage = q<HTMLElement>(".hero__mannequins")[0];
    let down: { x: number; y: number; base: number[]; id: number } | null = null;
    let dragging = false;
    let lastX = 0;
    let lastT = 0;
    let vel = 0;
    let settleTimer = 0;

    const pxPerFrame = () => Math.max(22, stage.clientWidth * 0.04);
    const settle = () => {
      proxies.forEach((p, i) => {
        const n = seqs[i]?.count ?? 12;
        let diff = (((p.f - mannequinPlan[i].rest) % n) + n) % n;
        if (diff > n / 2) diff -= n;
        gsap.to(p, { f: p.f - diff, duration: 1.5, ease: "power3.inOut", onUpdate: mark(i), overwrite: true });
      });
      stage.classList.remove("is-active");
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      down = { x: e.clientX, y: e.clientY, base: proxies.map((p) => p.f), id: e.pointerId };
      dragging = false;
      lastX = e.clientX;
      lastT = performance.now();
      vel = 0;
      window.clearTimeout(settleTimer);
    };
    const onMove = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      if (!dragging) {
        if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          dragging = true;
          proxies.forEach((p) => gsap.killTweensOf(p));
          try { stage.setPointerCapture(e.pointerId); } catch { /* ignore */ }
          stage.classList.add("is-active", "is-dragging");
          el.classList.add("has-dragged");
          // recalcula a base (o giro pode ter sido interrompido no meio)
          down.base = proxies.map((p) => p.f);
          down.x = e.clientX;
          return;
        }
        return;
      }
      const now = performance.now();
      const dt = Math.max(now - lastT, 1);
      vel = vel * 0.6 + ((e.clientX - lastX) / dt) * 0.4;
      lastX = e.clientX;
      lastT = now;
      const frames = (e.clientX - down.x) / pxPerFrame();
      proxies.forEach((p, i) => { p.f = down!.base[i] - frames; dirty.add(i); });
    };
    const onUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const was = dragging;
      down = null;
      dragging = false;
      stage.classList.remove("is-dragging");
      try { stage.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      if (!was) return;
      // inércia curta e depois volta à pose de repouso
      const extra = -vel * 5;
      proxies.forEach((p, i) => gsap.to(p, { f: p.f + extra, duration: 0.8, ease: "power3.out", onUpdate: mark(i), overwrite: true }));
      settleTimer = window.setTimeout(settle, 1700);
    };
    stage?.addEventListener("pointerdown", onDown);
    stage?.addEventListener("pointermove", onMove);
    stage?.addEventListener("pointerup", onUp);
    stage?.addEventListener("pointercancel", onUp);

    // ---------- transição ao rolar: o palco recua e dissolve na próxima seção
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const st = gsap.timeline({
        scrollTrigger: { trigger: el, start: "top top", end: "bottom 25%", scrub: 0.5 },
      });
      st.to(q(".hero__stage"), { scale: 0.92, yPercent: -6, opacity: 0.15, ease: "none", transformOrigin: "50% 100%" }, 0)
        .to(q(".hero__copy"), { yPercent: -14, opacity: 0, ease: "none" }, 0)
        .to(q(".hero__art"), { yPercent: 10, opacity: 0.2, ease: "none" }, 0);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(settleTimer);
      window.removeEventListener("scroll", onScroll);
      gsap.ticker.remove(flush);
      stage?.removeEventListener("pointerdown", onDown);
      stage?.removeEventListener("pointermove", onMove);
      stage?.removeEventListener("pointerup", onUp);
      stage?.removeEventListener("pointercancel", onUp);
      proxies.forEach((p) => gsap.killTweensOf(p));
      master?.kill();
      mm.revert();
      seqs.forEach((s) => s?.release());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section ref={root} id="inicio" className="hero" aria-labelledby="hero-title">
      {/* arte de fundo: monograma dourado gigante + arcos de luz (referência) */}
      <div className="hero__art" aria-hidden="true">
        <i className="hero__glow" />
        <i className="hero__beam" />
        <svg className="hero__arc" viewBox="0 0 1200 800" preserveAspectRatio="xMaxYMin slice">
          <defs>
            <linearGradient id="arc-g" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#d4b57a" stopOpacity="0" />
              <stop offset=".55" stopColor="#f1e2bd" stopOpacity=".9" />
              <stop offset="1" stopColor="#d4b57a" stopOpacity=".25" />
            </linearGradient>
          </defs>
          <path d="M520 780 C 760 700, 980 520, 1210 330" fill="none" stroke="url(#arc-g)" strokeWidth="2" />
          <path d="M600 800 C 820 730, 1020 580, 1210 430" fill="none" stroke="url(#arc-g)" strokeWidth="1" opacity=".5" />
        </svg>
      </div>

      <div className="hero__inner wrap">
        <div className="hero__copy">
          <span className="hero__glass" aria-hidden="true" />
          <p className="eyebrow">Cleo Modas</p>
          <h1 id="hero-title">
            Moda masculina, <em className="gold">feminina e infantil</em> na Zona Leste de São Paulo
          </h1>
          <p className="hero__lead">Estilo, qualidade e as melhores marcas para toda a família.</p>
          <span className="hero__rule" aria-hidden="true" />
          <a className="btn hero__cta" href="#colecao">
            Conheça nossas coleções <ArrowIcon />
          </a>
        </div>

        <div className="hero__stage">
          <div className="hero__platform" aria-hidden="true">
            <span className="hero__ring hero__ring--outer" />
            <span className="hero__ring hero__ring--inner" />
            <span className="hero__floor" />
          </div>

          <div
            className="hero__mannequins"
            role="group"
            aria-label="Quatro manequins vestidos com roupas da loja: homem, mulher, menino e menina. Arraste para girar."
          >
            {mannequinPlan.map((m) => {
              const info = getMannequinSequence(m.id);
              return (
                <div className="mq" key={m.id} style={{ "--h": m.height, "--ov": m.overlap, "--lift": m.lift, "--z": m.z } as React.CSSProperties} data-id={m.id}>
                  <span className="mq__tag glass" aria-hidden="true">{m.brands.join(" · ")}</span>
                  <canvas
                    className="mq__canvas"
                    width={info?.w ?? 200}
                    height={info?.h ?? 500}
                    style={{ aspectRatio: `${info?.w ?? 200} / ${info?.h ?? 500}` }}
                    aria-hidden="true"
                  />
                  <span className="sr-only">{m.label}. Marcas: {m.brands.join(", ")}.</span>
                </div>
              );
            })}
          </div>
          <p className="hero__hint" aria-hidden="true"><span className="hero__hint-arrows">‹ ›</span> Arraste para girar</p>
        </div>
      </div>

      <a className="hero__scroll" href="#colecao" aria-label="Rolar para a coleção">
        <svg viewBox="0 0 24 40" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
          <rect x="4.5" y="2" width="15" height="24" rx="7.5" /><path className="hero__wheel" d="M12 7v5" strokeLinecap="round" /><path d="M7 32l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </a>

      {/* abertura: fundo preto + assinatura dourada sendo escrita */}
      <div className="hero__intro" aria-hidden="true">
        <svg className="sig" viewBox={`0 0 ${sig.width} ${sig.height}`} role="presentation">
          <defs>
            <mask id="sig-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={sig.width} height={sig.height}>
              {sig.paths.map((p, i) => (
                <path
                  key={i}
                  className="sig__path"
                  d={p.d}
                  pathLength={1}
                  data-mono={p.mono ? "1" : "0"}
                  data-len={p.len}
                  fill="none"
                  stroke="#fff"
                  strokeWidth={p.w}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="1 1"
                  strokeDashoffset="1"
                />
              ))}
              <rect className="sig__fill" width={sig.width} height={sig.height} fill="#fff" opacity="0" />
            </mask>
          </defs>
          <g mask="url(#sig-mask)">
            <image href={logoUrl} width={sig.width} height={sig.height} />
          </g>
        </svg>
      </div>
      <button type="button" className="hero__skip">Pular abertura</button>
    </section>
  );
}

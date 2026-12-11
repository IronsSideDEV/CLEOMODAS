import { useEffect, useMemo, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { PieceMeta } from "../data/pieces";
import { UNIDENTIFIED_BRAND_LABEL } from "../data/brands";
import { FrameSequence } from "../lib/frameSequence";
import { getFrameSequence } from "../lib/sequences";
import { clamp, lerp, prefersReducedMotion, isLowEnd } from "../lib/motion";

gsap.registerPlugin(ScrollTrigger);

interface Props {
  pieces: PieceMeta[];
  focus: number;
  onFocus: (i: number) => void;
  label: string;
}

interface Item {
  meta: PieceMeta;
  seq: FrameSequence;
  w: number;
  h: number;
  /** índices dos frames: 3/4, perfil e costas (varia conforme quantos frames a peça tem) */
  tq: number;
  side: number;
  back: number;
}

const ease3 = (t: number) => 1 - Math.pow(1 - t, 3);
const brandOf = (p: PieceMeta) => p.brand ?? UNIDENTIFIED_BRAND_LABEL;

/** Frames: 01 frente · 02 3/4 · 03 perfil · 04 costas. Peças com menos frames usam o que têm. */
const poses = (n: number) =>
  n >= 4 ? { tq: 1, side: 2, back: 3 } : n === 3 ? { tq: 1, side: 1, back: 2 } : { tq: n - 1, side: n - 1, back: n - 1 };

/**
 * Arara de loja (referência: loja virtual de parede clara): uma barra horizontal presa na parede, as peças penduradas
 * nela pelos ganchos, vistas de lado e projetando sombra na parede. A peça em foco fica à frente, em 3/4.
 * Não há clique: só arrastar (ou setas do teclado). Ao arrastar, a peça gira e a marca da vez aparece.
 */
export default function Rack({ pieces, focus, onFocus, label }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const itemEls = useRef<(HTMLDivElement | null)[]>([]);
  const canvasEls = useRef<(HTMLCanvasElement | null)[]>([]);

  const items: Item[] = useMemo(
    () =>
      pieces.flatMap((meta) => {
        const info = getFrameSequence(meta.id);
        if (!info) {
          console.warn(`[showroom] pasta de frames não encontrada para "${meta.id}"`);
          return [];
        }
        return [{ meta, seq: new FrameSequence(info), w: info.w, h: info.h, ...poses(info.count) }];
      }),
    [pieces],
  );

  // estado animado (fora do React para rodar a 60 fps sem re-render)
  const S = useRef({ pos: focus, sway: 0, intro: 0, dirty: true });
  const props = useRef({ focus, onFocus, items });
  props.current = { focus, onFocus, items };
  const dims = useRef({ W: 800, H: 600 });
  const lastFr = useRef<number[]>([]);
  const lastLoaded = useRef<number[]>([]);

  // ------------------------------------------------------------ layout + desenho
  const render = () => {
    const { W, H } = dims.current;
    const { items, focus: fIdx } = props.current;
    const s = S.current;
    const mobile = W < 720;
    const railY = H * (mobile ? 0.14 : 0.19); // barra horizontal presa na parede
    const xF = W * (mobile ? 0.3 : 0.25);
    const g = W * (mobile ? 0.12 : 0.1);
    const q = 0.8;
    const unit = Math.min(H * 0.7, (H - railY - 72) / 1.14); // altura de uma calça comprida (rel = 1)
    const n = items.length;

    const rail = railRef.current;
    if (rail) rail.style.transform = `translate3d(0, ${railY.toFixed(1)}px, 0)`;
    stageRef.current?.style.setProperty("--xf", `${xF.toFixed(0)}px`);

    for (let i = 0; i < n; i++) {
      const el = itemEls.current[i];
      if (!el) continue;
      const it = items[i];
      const d = i - s.pos;
      const ad = Math.abs(d);
      const bh = unit * it.meta.rel;
      const bw = bh * (it.w / it.h);

      // posição ao longo da barra (compressão geométrica) e leve escala de profundidade
      const x = d >= 0 ? xF + (g * (1 - Math.pow(q, d))) / (1 - q) : xF + d * g * 1.7;
      const sc = d >= 0 ? Math.pow(0.955, d) * (1 + 0.14 * Math.max(0, 1 - d)) : 1.14 + 0.1 * Math.min(-d, 2);
      const y = railY - 4 * sc;

      // entrada (cada peça cai na barra com pequeno atraso; as mais próximas primeiro)
      const p = ease3(clamp(s.intro * 2.2 - Math.min(i, 9) * 0.13, 0, 1));
      const depth = lerp(1, 0.72, Math.min(ad / 9, 1));
      const base = d >= 0 ? clamp(1 - (ad - 8) * 0.5, 0, 1) : clamp(1 + d * 1.15, 0, 1);
      const opacity = base * depth * p;
      const z = 200 - Math.round(Math.min(ad, 14) * 10) - (d < 0 ? 4 : 0);

      el.style.transform = `translate3d(${(x - bw / 2).toFixed(1)}px, ${(y + (1 - p) * -60).toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
      el.style.width = `${bw.toFixed(1)}px`;
      el.style.height = `${bh.toFixed(1)}px`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(z);
      el.style.visibility = opacity < 0.01 ? "hidden" : "visible";
      el.dataset.focus = i === fIdx ? "1" : "0";

      const sway = el.firstElementChild as HTMLElement | null;
      if (sway) sway.style.transform = `rotate(${(s.sway * (1 - Math.min(ad, 6) * 0.14)).toFixed(2)}deg)`;

      // marca flutuante sob a peça em foco
      if (i === fIdx && tagRef.current) {
        const ty = Math.min(y + bh * sc + 10, H - 46);
        tagRef.current.style.transform = `translate3d(${xF.toFixed(0)}px, ${ty.toFixed(0)}px, 0) translateX(-50%)`;
      }

      // ---- frame da sequência: 3/4 no foco → perfil ao recuar → costas ao sair
      if (opacity < 0.01) continue;
      const fr = d >= 0 ? lerp(it.tq, it.side, clamp(d, 0, 1)) : lerp(it.tq, it.back, clamp(-d, 0, 1));
      const loaded = [it.tq, it.side, it.back].reduce((a, j) => a + (it.seq.isLoaded(j) ? 1 : 0), 0);
      const cv = canvasEls.current[i];
      if (cv && it.seq.anyLoaded) {
        if (Math.abs((lastFr.current[i] ?? -9) - fr) > 0.01 || lastLoaded.current[i] !== loaded) {
          lastFr.current[i] = fr;
          lastLoaded.current[i] = loaded;
          it.seq.draw(cv.getContext("2d")!, fr, false, true);
        }
        cv.style.opacity = "1";
      } else if (cv) {
        cv.style.opacity = "0";
      }
    }
  };

  // ---------------------------------------------------------------- montagem
  useEffect(() => {
    const stage = stageRef.current!;
    const reduce = prefersReducedMotion();
    const s = S.current;

    const measure = () => {
      const r = stage.getBoundingClientRect();
      dims.current = { W: r.width, H: r.height };
      s.dirty = true;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);

    const tick = () => {
      if (s.dirty) {
        s.dirty = false;
        render();
      }
    };
    gsap.ticker.add(tick);

    // entrada: dispara quando a arara aparece na tela
    if (reduce) s.intro = 1;
    const st = ScrollTrigger.create({
      trigger: stage,
      start: "top 88%",
      once: true,
      onEnter: () => {
        gsap.to(s, { intro: 1, duration: 1.7, ease: "power1.out", onUpdate: () => (s.dirty = true) });
        if (!reduce) gsap.fromTo(s, { sway: 3.5 }, { sway: 0, duration: 2.4, delay: 0.45, ease: "elastic.out(1,0.3)", onUpdate: () => (s.dirty = true) });
      },
    });
    const safety = window.setTimeout(() => {
      if (s.intro === 0) gsap.to(s, { intro: 1, duration: 1, onUpdate: () => (s.dirty = true) });
    }, 4000);

    // ---------------------------------------------------------- gestos (só arrastar)
    let down: { x: number; y: number; pos: number; id: number } | null = null;
    let dragging = false;
    let lastX = 0;
    let lastT = 0;
    let vel = 0; // px/ms
    let touchTimer = 0;

    const gapPx = () => dims.current.W * (dims.current.W < 720 ? 0.3 : 0.17);
    const setActive = (on: boolean) => stage.classList.toggle("is-active", on);

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      down = { x: e.clientX, y: e.clientY, pos: s.pos, id: e.pointerId };
      dragging = false;
      lastX = e.clientX;
      lastT = performance.now();
      vel = 0;
      window.clearTimeout(touchTimer);
      if (e.pointerType !== "mouse") setActive(true);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && !down) setActive(true);
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      if (!dragging) {
        if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          dragging = true;
          gsap.killTweensOf(s, "pos,sway");
          down.pos = s.pos;
          down.x = e.clientX;
          try { stage.setPointerCapture(e.pointerId); } catch { /* ignore */ }
          stage.classList.add("is-dragging", "has-dragged");
          setActive(true);
        } else return;
      }
      const now = performance.now();
      const dt = Math.max(now - lastT, 1);
      vel = lerp(vel, (e.clientX - lastX) / dt, 0.4);
      lastX = e.clientX;
      lastT = now;

      s.pos = clamp(down.pos - (e.clientX - down.x) / gapPx(), -0.3, props.current.items.length - 1 + 0.3);
      s.sway = clamp(-vel * 5, -6, 6);
      const nearest = clamp(Math.round(s.pos), 0, props.current.items.length - 1);
      if (nearest !== props.current.focus) props.current.onFocus(nearest);
      s.dirty = true;
    };

    const finish = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      down = null;
      stage.classList.remove("is-dragging");
      try { stage.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      if (e.pointerType !== "mouse") touchTimer = window.setTimeout(() => setActive(false), 2200);
      if (!dragging) return; // toque/clique sem arrastar não faz nada
      dragging = false;
      const target = clamp(Math.round(s.pos - vel * 0.9), 0, props.current.items.length - 1);
      props.current.onFocus(target);
      gsap.to(s, { pos: target, duration: 0.85, ease: "power3.out", onUpdate: () => (s.dirty = true) });
      gsap.to(s, { sway: 0, duration: 1.8, ease: "elastic.out(1,0.32)", onUpdate: () => (s.dirty = true) });
    };
    const onLeave = (e: PointerEvent) => { if (e.pointerType === "mouse" && !down) setActive(false); };

    // trackpad / roda horizontal
    let wheelAcc = 0;
    let wheelLock = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2 || Math.abs(e.deltaX) < 4) return;
      e.preventDefault();
      setActive(true);
      if (performance.now() < wheelLock) return;
      wheelAcc += e.deltaX;
      if (Math.abs(wheelAcc) > 50) {
        const step = wheelAcc > 0 ? 1 : -1;
        wheelAcc = 0;
        wheelLock = performance.now() + 420;
        const next = clamp(props.current.focus + step, 0, props.current.items.length - 1);
        if (next !== props.current.focus) props.current.onFocus(next);
      }
    };

    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", finish);
    stage.addEventListener("pointercancel", finish);
    stage.addEventListener("pointerleave", onLeave);
    stage.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      window.clearTimeout(safety);
      window.clearTimeout(touchTimer);
      st.kill();
      ro.disconnect();
      gsap.ticker.remove(tick);
      gsap.killTweensOf(s);
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", finish);
      stage.removeEventListener("pointercancel", finish);
      stage.removeEventListener("pointerleave", onLeave);
      stage.removeEventListener("wheel", onWheel);
      props.current.items.forEach((it) => it.seq.release()); // libera a memória dos frames
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // ---- foco mudou (teclado, roda, gesto): anima a posição
  useEffect(() => {
    const s = S.current;
    if (Math.abs(s.pos - focus) > 0.001 && !stageRef.current?.classList.contains("is-dragging")) {
      const kick = focus > s.pos ? -3 : 3;
      gsap.to(s, { pos: focus, duration: 0.9, ease: "power3.inOut", overwrite: "auto", onUpdate: () => (s.dirty = true) });
      gsap.fromTo(s, { sway: kick }, { sway: 0, duration: 1.8, delay: 0.25, ease: "elastic.out(1,0.3)", onUpdate: () => (s.dirty = true) });
    }
    s.dirty = true;
  }, [focus]);

  // ---- pré-carregamento inteligente: foco + vizinhos; libera o que ficou longe
  useEffect(() => {
    const ahead = isLowEnd() ? 3 : 6;
    items.forEach((it, i) => {
      const d = i - focus;
      if (d === 0) it.seq.loadAll(1);
      else if (d > 0 && d <= 2) it.seq.loadAll(2 + d);
      else if (d > 2 && d <= ahead) { it.seq.load(it.side, 6 + d); it.seq.load(it.tq, 6 + d); }
      else if (d < 0 && d >= -1) it.seq.loadAll(4);
      else if (d > ahead + 2 || d < -2) {
        if (it.seq.anyLoaded) {
          it.seq.release();
          lastFr.current[i] = -9;
          lastLoaded.current[i] = -1;
        }
      }
    });
    // redesenha quando os frames chegarem
    const iv = window.setInterval(() => { S.current.dirty = true; }, 400);
    const stop = window.setTimeout(() => window.clearInterval(iv), 5000);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(stop);
    };
  }, [focus, items]);

  useEffect(() => {
    S.current.dirty = true;
  });

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); onFocus(Math.min(focus + 1, items.length - 1)); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); onFocus(Math.max(focus - 1, 0)); }
  };

  const current = items[Math.min(focus, items.length - 1)];

  return (
    <div
      ref={stageRef}
      className="rack"
      role="group"
      aria-roledescription="arara de roupas"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
    >
      <div className="rack__spot" aria-hidden="true" />
      <div className="rack__sign" aria-hidden="true"><small>Loja virtual</small><b>Cleo Modas</b></div>
      <div className="rack__rail" ref={railRef} aria-hidden="true" />
      {items.map((it, i) => (
        <div
          key={it.meta.id}
          className="rk"
          data-i={i}
          ref={(el) => { itemEls.current[i] = el; }}
          style={{ visibility: "hidden", opacity: 0 }}
        >
          <div className="rk__sway">
            <img
              className="rk__thumb"
              src={it.seq.info.urls[it.tq]}
              alt={`Peça da marca ${brandOf(it.meta)}`}
              width={it.w}
              height={it.h}
              loading={i < 3 ? "eager" : "lazy"}
              decoding="async"
              draggable={false}
            />
            <canvas
              className="rk__canvas"
              ref={(el) => { canvasEls.current[i] = el; }}
              width={it.w}
              height={it.h}
              aria-hidden="true"
            />
          </div>
        </div>
      ))}
      {/* marca da peça em foco: aparece ao passar o mouse / arrastar (não é clicável) */}
      <div className="rack__tag glass" ref={tagRef} aria-hidden="true">
        <span key={current?.meta.id} className="rack__tag-text">{current ? brandOf(current.meta) : ""}</span>
      </div>
    </div>
  );
}

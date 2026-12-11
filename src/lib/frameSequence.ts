import type { SequenceInfo } from "./sequences";

/**
 * Fila global de carregamento: no máximo N downloads/decodificações ao mesmo tempo,
 * para não competir com o resto da página (importante em celulares intermediários).
 */
const MAX_PARALLEL = 4;
let running = 0;
const queue: { run: () => Promise<void>; priority: number }[] = [];

const pump = () => {
  while (running < MAX_PARALLEL && queue.length) {
    queue.sort((a, b) => a.priority - b.priority);
    const job = queue.shift()!;
    running++;
    job.run().finally(() => {
      running--;
      pump();
    });
  }
};

const enqueue = <T,>(fn: () => Promise<T>, priority: number) =>
  new Promise<T>((resolve, reject) => {
    queue.push({
      priority,
      run: () => fn().then(resolve, reject),
    });
    pump();
  });

const canBitmap = typeof createImageBitmap === "function";

async function decode(url: string): Promise<CanvasImageSource> {
  if (canBitmap) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`frame ${url}: ${res.status}`);
    return createImageBitmap(await res.blob());
  }
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  return img;
}

export class FrameSequence {
  readonly info: SequenceInfo;
  private frames: (CanvasImageSource | null)[];
  private pending = new Map<number, Promise<void>>();

  constructor(info: SequenceInfo) {
    this.info = info;
    this.frames = new Array(info.count).fill(null);
  }

  get count() {
    return this.info.count;
  }
  get w() {
    return this.info.w;
  }
  get h() {
    return this.info.h;
  }

  isLoaded(i: number) {
    return !!this.frames[i];
  }
  get fullyLoaded() {
    return this.frames.every(Boolean);
  }
  get anyLoaded() {
    return this.frames.some(Boolean);
  }

  /** Carrega um frame (prioridade menor = mais urgente). */
  load(i: number, priority = 5): Promise<void> {
    if (i < 0 || i >= this.count || this.frames[i]) return Promise.resolve();
    let p = this.pending.get(i);
    if (!p) {
      p = enqueue(async () => {
        const src = await decode(this.info.urls[i]);
        this.frames[i] = src;
      }, priority)
        .catch(() => undefined)
        .finally(() => this.pending.delete(i));
      this.pending.set(i, p);
    }
    return p;
  }

  /** Carrega todos os frames, o primeiro com prioridade máxima. */
  async loadAll(priority = 5) {
    await Promise.all(this.info.urls.map((_, i) => this.load(i, priority + (i === 0 ? -1 : 0))));
  }

  /** Libera a memória dos frames (bitmaps) para a peça que saiu de cena. */
  release() {
    for (let i = 0; i < this.frames.length; i++) {
      const f = this.frames[i];
      if (f && "close" in f && typeof (f as ImageBitmap).close === "function") (f as ImageBitmap).close();
      this.frames[i] = null;
    }
  }

  /**
   * Desenha um ponto fracionário da sequência (ex.: 1.4 = 60% do frame 1 + 40% do frame 2).
   * A mistura usa composição "lighter" com alfa pré-multiplicado, que é um cross-fade exato:
   * sem piscar e sem "pulos" quando o frame inteiro muda.
   */
  draw(ctx: CanvasRenderingContext2D, f: number, circular = false, soft = false) {
    const n = this.count;
    const { w, h } = this.info;
    ctx.clearRect(0, 0, w, h);
    if (circular) f = ((f % n) + n) % n;
    else f = Math.min(Math.max(f, 0), n - 1);
    const i = Math.floor(f);
    // janela estreita de cross-fade: cada ângulo fica nítido e só a transição se mistura (evita "dupla imagem")
    const raw = f - i;
    // soft = janela de mistura mais larga (giro contínuo, sem "degraus" entre frames)
    const lo = soft ? 0.1 : 0.3;
    const k = Math.min(Math.max((raw - lo) / (1 - 2 * lo), 0), 1);
    const t = k * k * (3 - 2 * k);
    const j = circular ? (i + 1) % n : Math.min(i + 1, n - 1);
    const a = this.frames[i] ?? this.nearest(i);
    const b = this.frames[j] ?? this.nearest(j);
    ctx.globalCompositeOperation = "lighter";
    if (a && (t < 0.999 || !b)) {
      ctx.globalAlpha = b && t > 0.001 ? 1 - t : 1;
      ctx.drawImage(a, 0, 0, w, h);
    }
    if (b && t > 0.001) {
      ctx.globalAlpha = t;
      ctx.drawImage(b, 0, 0, w, h);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  private nearest(i: number) {
    for (let d = 1; d < this.count; d++) {
      const a = this.frames[i - d] ?? this.frames[i + d];
      if (a) return a;
    }
    return null;
  }
}

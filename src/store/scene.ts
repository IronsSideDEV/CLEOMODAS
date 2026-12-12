import * as THREE from "three";
import { gsap } from "gsap";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FrameSequence } from "../lib/frameSequence";
import { getFrameSequence, getMannequinSequence } from "../lib/sequences";
import { mannequinPlan } from "../animations/mannequins";
import { pieces, type PieceMeta } from "../data/pieces";
import { clamp, lerp } from "../lib/motion";

/**
 * LOJA 3D (referência: loja virtual de parede branca).
 * Uma sala quadrada com uma arara em cada parede (masculino, feminino, menino, menina) e os manequins no centro.
 * A câmera orbita o centro: arrastar gira 360° (os manequins giram junto, usando os 12 frames de cada um).
 * Ao soltar virado para uma parede a câmera dá um zoom até a arara; lá, arrastar passeia pela arara e mostra a marca.
 * Nada é clicável: só arrastar.
 */

export type WallId = "masculino" | "feminino" | "menino" | "menina";
export interface WallInfo {
  id: WallId;
  title: string;
  /** ângulo (rad) da câmera quando esta parede está atrás dos manequins */
  phi: number;
  pieces: PieceMeta[];
}

/**
 * ARARAS: a parede de frente (phi = 0) é a do banner da Cléo Modas, sem arara.
 * Masculino e feminino ficam LADO A LADO na mesma parede (duas araras separadas): é só repetir o mesmo `phi`.
 * Para mudar quem fica em qual parede, troque o `phi` (0, π/2, π ou 3π/2).
 */
export const WALLS: WallInfo[] = [
  { id: "masculino", title: "Masculino", phi: Math.PI / 2, pieces: pieces.filter((p) => p.category === "masculino") },
  { id: "feminino", title: "Feminino", phi: Math.PI / 2, pieces: pieces.filter((p) => p.category === "feminino") },
  { id: "menino", title: "Menino", phi: Math.PI, pieces: pieces.filter((p) => p.audience === "Infantil masculino") },
  { id: "menina", title: "Menina", phi: Math.PI * 1.5, pieces: pieces.filter((p) => p.audience === "Infantil feminino") },
];

/**
 * Logos das marcas na parede (arquivos em src/assets/brands/<id>.webp, gerados por tools/make_brand_logos.py).
 * Para mudar qual marca aparece em qual parede, edite só esta tabela (a ordem é a da esquerda para a direita).
 */
const WALL_LOGOS: Record<WallId, string[]> = {
  masculino: ["mokai", "cativa"],
  feminino: ["majula", "savana"],
  menino: ["boca-grande", "ser-garoto"],
  menina: ["boca-grande", "ser-garoto"],
};
const logoFiles = import.meta.glob("/src/assets/brands/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const LOGO_URL: Record<string, string | undefined> = Object.fromEntries(
  Object.entries(logoFiles).map(([path, url]) => [path.split("/").pop()!.replace(".webp", ""), url]),
);

export type Mode = "room" | "rack";

export interface SceneOptions {
  initialWall: number | null;
  skipIntro: boolean;
  onMode: (mode: Mode, wall: number) => void;
  onFocus: (wall: number, index: number, total: number, piece: PieceMeta | null) => void;
  onReady: () => void;
  /** chamado na primeira vez que a pessoa arrasta para girar (usado para esconder o guia de gesto) */
  onDrag?: () => void;
}

/**
 * Manequins 3D (.glb): coloque em src/assets/models/ com o nome do manequim (masculino.glb, feminino.glb, menino.glb, menina.glb).
 * Cada modelo é escalado automaticamente para a ALTURA do personagem (MQ_LAYOUT.h), então não importa o tamanho em que foi exportado.
 * Sem o arquivo, a loja usa o manequim em imagem.
 */
const modelUrls = import.meta.glob("/src/assets/models/*.glb", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const MODEL_URL: Record<string, string | undefined> = Object.fromEntries(
  Object.entries(modelUrls).map(([path, url]) => [path.split("/").pop()!.replace(".glb", ""), url]),
);
/** giro (rad) para corrigir modelos que saem virados para o lado (os da Tripo saem olhando para +X, então -90°); se algum ficar de lado, ajuste aqui */
const MODEL_FACING: Record<string, number> = { masculino: -Math.PI / 2, feminino: -Math.PI / 2, menino: -Math.PI / 2, menina: -Math.PI / 2 };
/** leve giro de repouso para o grupo "conversar" entre si */
const MODEL_REST_YAW: Record<string, number> = { masculino: 0.14, feminino: -0.08, menino: -0.22, menina: -0.34 };

// ---------------------------------------------------------------- medidas (metros)
const HALF = 6.2; // meia largura da sala
const ROOM_H = 3.6;
const RAIL_Y = 1.95;
const EYE = 1.4;
const SPACING = 1.14;
const HEAD_Y = RAIL_Y + 0.9; // centro do cabeçalho (título + logos)
const NICHE_TOP = 2.42; // topo da parte iluminada da arara (acima fica o cabeçalho preto)
const SHELF_TOP_Y = 2.18; // prateleira de cima (peças dobradas)
const SHELF_LOW_Y = 0.42; // prateleira de baixo

/** ângulo aproximado (graus) de cada um dos 12 frames dos manequins: 0 = frente, 90 = perfil esquerdo, 180 = costas, 270 = perfil direito */
const ANG = [0, 35, 90, 130, 170, 190, 225, 270, 305, 325, 340, 350];
const frameAt = (deg: number) => {
  const a = ((deg % 360) + 360) % 360;
  for (let i = 0; i < 12; i++) {
    const a0 = ANG[i];
    const a1 = i === 11 ? 360 : ANG[i + 1];
    if (a >= a0 && a < a1) return i + (a - a0) / (a1 - a0);
  }
  return 0;
};

/** araras 3D de figuração: altura (m) e distância do centro (x); ficam coladas na parede do banner, uma de cada lado dele */
const DECOR = { h: 2.9, x: 4.8 };
const MQ_LAYOUT: Record<string, { x: number; z: number; h: number }> = {
  masculino: { x: -1.15, z: -0.12, h: 1.82 },
  feminino: { x: -0.4, z: 0.52, h: 1.74 },
  menino: { x: 0.5, z: 0.32, h: 1.2 },
  menina: { x: 0.92, z: 0.2, h: 1.1 },
};

const wrapPi = (a: number) => {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
};
const smooth = (t: number) => t * t * (3 - 2 * t);

const poses = (n: number) => (n >= 4 ? { tq: 1 } : n === 3 ? { tq: 1 } : { tq: Math.max(n - 1, 0) });

// ---------------------------------------------------------------- texturas procedurais
const mkCanvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
const toTex = (c: HTMLCanvasElement, aniso = 8) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
};

/** peça de porcelanato polido (marrom-café com veios finos); o rejunte e o reflexo ficam no shader do piso */
function floorTileCanvas() {
  const N = 512;
  const c = mkCanvas(N, N);
  const g = c.getContext("2d")!;
  const base = g.createLinearGradient(0, 0, N, N);
  base.addColorStop(0, "#3b281a");
  base.addColorStop(0.5, "#2c1e14");
  base.addColorStop(1, "#36251a");
  g.fillStyle = base;
  g.fillRect(0, 0, N, N);
  let seed = 23;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // nuvens suaves, claras e escuras
  for (let i = 0; i < 16; i++) {
    const x = rnd() * N;
    const y = rnd() * N;
    const r = 60 + rnd() * 170;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() > 0.5;
    gr.addColorStop(0, light ? "rgba(150,100,56,.20)" : "rgba(0,0,0,.26)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, N, N);
  }
  // veios
  g.lineCap = "round";
  for (let i = 0; i < 30; i++) {
    let x = rnd() * N;
    let y = rnd() * N;
    let a = 0.5 + rnd() * 0.9;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      a += (rnd() - 0.5) * 0.7;
      x += Math.cos(a) * (30 + rnd() * 50);
      y += Math.sin(a) * (30 + rnd() * 50);
      g.lineTo(x, y);
    }
    g.strokeStyle = rnd() > 0.45 ? `rgba(214,160,96,${0.05 + rnd() * 0.07})` : `rgba(0,0,0,${0.1 + rnd() * 0.12})`;
    g.lineWidth = 0.8 + rnd() * 2.2;
    g.stroke();
  }
  const img = g.getImageData(0, 0, N, N);
  for (let k = 0; k < img.data.length; k += 4) {
    const n = (rnd() - 0.5) * 6;
    img.data[k] += n;
    img.data[k + 1] += n;
    img.data[k + 2] += n;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** fundo âmbar do nicho das araras: iluminado pelos LEDs de cima e de baixo, como na referência */
function nicheCanvas() {
  const W = 512;
  const H = 1024;
  const c = mkCanvas(W, H);
  const g = c.getContext("2d")!;
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, "#e9dcc0");
  v.addColorStop(0.1, "#d3c3a2");
  v.addColorStop(0.32, "#b3a285");
  v.addColorStop(0.58, "#a29177");
  v.addColorStop(0.82, "#b0a086");
  v.addColorStop(0.94, "#d0c0a0");
  v.addColorStop(1, "#e6d8b8");
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // veios verticais suaves (repetem sem emenda)
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W;
    const w = 6 + rnd() * 38;
    const light = rnd() > 0.5;
    for (const dx of [-W, 0, W]) {
      const gr = g.createLinearGradient(x + dx - w, 0, x + dx + w, 0);
      const col = light ? "255,246,226" : "52,42,30";
      gr.addColorStop(0, `rgba(${col},0)`);
      gr.addColorStop(0.5, `rgba(${col},${light ? 0.1 : 0.14})`);
      gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr;
      g.fillRect(x + dx - w, 0, w * 2, H);
    }
  }
  const img = g.getImageData(0, 0, W, H);
  for (let k = 0; k < img.data.length; k += 4) {
    const n = (rnd() - 0.5) * 7;
    img.data[k] += n;
    img.data[k + 1] += n;
    img.data[k + 2] += n;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** faixa de luz (branca, some de cima para baixo e nas pontas): é tingida de âmbar pelo material */
function glowStripCanvas() {
  const W = 256;
  const H = 128;
  const c = mkCanvas(W, H);
  const g = c.getContext("2d")!;
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, "rgba(255,255,255,1)");
  v.addColorStop(0.1, "rgba(255,255,255,.62)");
  v.addColorStop(0.38, "rgba(255,255,255,.2)");
  v.addColorStop(0.7, "rgba(255,255,255,.05)");
  v.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "destination-in";
  const h = g.createLinearGradient(0, 0, W, 0);
  h.addColorStop(0, "rgba(0,0,0,0)");
  h.addColorStop(0.07, "#000");
  h.addColorStop(0.93, "#000");
  h.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = h;
  g.fillRect(0, 0, W, H);
  return c;
}

type Rgb = [number, number, number];
type BoxFaces = Record<"px" | "nx" | "py" | "ny" | "pz" | "nz", Rgb>;
const shade = (hex: number, k: number): Rgb => {
  const col = new THREE.Color(hex).multiplyScalar(k);
  return [col.r, col.g, col.b];
};
/** caixa com cor por face (sombreamento "de mentira" sem luzes) para juntar tudo numa malha só */
function shadedBox(w: number, h: number, d: number, x: number, y: number, z: number, f: BoxFaces) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const cols: number[] = [];
  for (const k of ["px", "nx", "py", "ny", "pz", "nz"] as const) for (let i = 0; i < 4; i++) cols.push(...f[k]);
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  geo.translate(x, y, z);
  return geo;
}
const litBox = (hex: number): BoxFaces => ({
  px: shade(hex, 0.55), nx: shade(hex, 0.55), py: shade(hex, 1.18), ny: shade(hex, 0.3), pz: shade(hex, 0.84), nz: shade(hex, 0.5),
});
const darkBox = (hex: number): BoxFaces => ({
  px: shade(hex, 0.8), nx: shade(hex, 0.8), py: shade(hex, 1.3), ny: shade(hex, 0.3), pz: shade(hex, 1), nz: shade(hex, 0.5),
});

/** piso polido: reflexo real da sala (Reflector) com leve desfoque, mais forte de longe, rejunte fino e mármore escuro */
const FloorShader = {
  name: "PolishedFloor",
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    tMarble: { value: null },
    tiles: { value: 12 },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vTile;
    varying vec3 vWorld;
    void main() {
      vUv = textureMatrix * vec4( position, 1.0 );
      vTile = uv;
      vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }`,
  fragmentShader: `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform sampler2D tMarble;
    uniform float tiles;
    varying vec4 vUv;
    varying vec2 vTile;
    varying vec3 vWorld;
    float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
    void main() {
      vec2 uvp = vUv.xy / vUv.w;
      float dist = length( vWorld.xz - cameraPosition.xz );
      vec2 b = vec2( 0.0018, 0.0048 ) * ( 0.8 + dist * 0.12 );
      vec3 refl = vec3( 0.0 );
      float ws = 0.0;
      for ( int j = -2; j <= 2; j++ ) {
        float wy = 1.0 - abs( float( j ) ) * 0.28;
        for ( int i = -1; i <= 1; i++ ) {
          float w = wy * ( 1.0 - abs( float( i ) ) * 0.3 );
          refl += texture2D( tDiffuse, uvp + vec2( float( i ) * b.x, float( j ) * b.y ) ).rgb * w;
          ws += w;
        }
      }
      refl /= ws;
      vec2 tc = vTile * tiles;
      vec2 id = floor( tc );
      vec2 f = fract( tc );
      float h = hash( id );
      vec2 mu = f;
      if ( h > 0.5 ) mu.x = 1.0 - mu.x;
      if ( fract( h * 7.0 ) > 0.5 ) mu.y = 1.0 - mu.y;
      vec3 base = texture2D( tMarble, mu ).rgb * ( 0.85 + 0.3 * hash( id + 3.1 ) );
      float g = min( min( f.x, 1.0 - f.x ), min( f.y, 1.0 - f.y ) );
      float aa = ( fwidth( tc.x ) + fwidth( tc.y ) ) * 0.7;
      float line = 1.0 - smoothstep( 0.0012, 0.0012 + aa + 0.0008, g );
      vec3 V = normalize( cameraPosition - vWorld );
      float fres = pow( 1.0 - clamp( V.y, 0.0, 1.0 ), 3.0 );
      float k = clamp( 0.2 + 0.3 * fres, 0.0, 0.6 );
      vec3 col = mix( base, refl * color, k );
      col = mix( col, vec3( 0.004, 0.003, 0.002 ), line * 0.7 );
      gl_FragColor = vec4( col, 1.0 );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

function blobCanvas() {
  const c = mkCanvas(256, 128);
  const g = c.getContext("2d")!;
  g.translate(128, 64);
  g.scale(1, 0.5);
  const r = g.createRadialGradient(0, 0, 4, 0, 0, 120);
  r.addColorStop(0, "rgba(50,44,36,.5)");
  r.addColorStop(0.55, "rgba(50,44,36,.2)");
  r.addColorStop(1, "rgba(50,44,36,0)");
  g.fillStyle = r;
  g.fillRect(-128, -128, 256, 256);
  return c;
}

/** brilho suave e quente (lente dos refletores) */
function glowCanvas() {
  const c = mkCanvas(128, 128);
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,248,230,1)");
  r.addColorStop(0.18, "rgba(255,240,205,.75)");
  r.addColorStop(0.5, "rgba(255,230,185,.18)");
  r.addColorStop(1, "rgba(255,225,180,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return c;
}

/** forro: placas de gesso grafite quentes com juntas finas, para o teto ter forma e aparecer */
function ceilingCanvas() {
  const N = 256;
  const c = mkCanvas(N, N);
  const g = c.getContext("2d")!;
  const v = g.createLinearGradient(0, 0, N, N);
  v.addColorStop(0, "#3a3029");
  v.addColorStop(1, "#2f2721");
  g.fillStyle = v;
  g.fillRect(0, 0, N, N);
  g.strokeStyle = "rgba(0,0,0,.55)";
  g.lineWidth = 4;
  g.strokeRect(0, 0, N, N);
  g.strokeStyle = "rgba(255,226,170,.13)";
  g.lineWidth = 1.5;
  g.strokeRect(3.5, 3.5, N - 7, N - 7);
  let seed = 9;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const img = g.getImageData(0, 0, N, N);
  for (let k = 0; k < img.data.length; k += 4) {
    const n = (rnd() - 0.5) * 8;
    img.data[k] += n;
    img.data[k + 1] += n;
    img.data[k + 2] += n;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** posições (x na parede) dos spots embutidos no forro das paredes das araras */
const SPOT_X = [-5.1, -3.4, -1.7, 0, 1.7, 3.4, 5.1];

/** poça de luz no chão, embaixo do grupo de manequins */
function floorPoolCanvas() {
  const c = mkCanvas(256, 256);
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(128, 128, 4, 128, 128, 126);
  r.addColorStop(0, "rgba(255,244,222,.5)");
  r.addColorStop(0.5, "rgba(255,240,215,.2)");
  r.addColorStop(1, "rgba(255,236,205,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  return c;
}

import bannerUrl from "../assets/banner/banner.webp";
const BANNER_W = 6.8; // largura do banner na parede (m)
const BANNER_H = BANNER_W * 0.2592; // altura pela proporção da imagem (tools/make_banner.py)
const BANNER_Y0 = ROOM_H - BANNER_H; // encostado no teto
const BANNER_LIGHTS_X = [-4.4, -2.2, 0, 2.2, 4.4];

/** parede preta/grafite com textura de massa, como na foto de referência */
function darkWallCanvas() {
  const W = 1600;
  const H = 520;
  const c = mkCanvas(W, H);
  const g = c.getContext("2d")!;
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, "#15100c");
  base.addColorStop(0.5, "#1b1511");
  base.addColorStop(1, "#0e0a07");
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 13;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const v = g.createRadialGradient(W / 2, H * 0.45, H * 0.2, W / 2, H * 0.45, W * 0.62);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,.35)");
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  return c;
}

/** luz âmbar dos spots do teto caindo na parede preta */
function amberWashCanvas(xs: number[] = BANNER_LIGHTS_X) {
  const W = 2400;
  const H = 700;
  const c = mkCanvas(W, H);
  const g = c.getContext("2d")!;
  g.globalCompositeOperation = "lighter";
  for (const x of xs) {
    const cx = ((x + HALF) / (HALF * 2)) * W;
    g.save();
    g.translate(cx, 0);
    g.scale(0.5, 1);
    const r = g.createRadialGradient(0, 0, 10, 0, 0, H * 0.95);
    r.addColorStop(0, "rgba(255,184,100,.5)");
    r.addColorStop(0.3, "rgba(255,168,86,.2)");
    r.addColorStop(0.7, "rgba(255,160,80,.05)");
    r.addColorStop(1, "rgba(255,170,90,0)");
    g.fillStyle = r;
    g.fillRect(-H, 0, H * 2, H);
    g.restore();
  }
  return c;
}

function railShadowCanvas() {
  const c = mkCanvas(64, 128);
  const g = c.getContext("2d")!;
  const v = g.createLinearGradient(0, 0, 0, 128);
  v.addColorStop(0, "rgba(50,44,36,.34)");
  v.addColorStop(1, "rgba(50,44,36,0)");
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 128);
  // some nas pontas (sem borda dura)
  g.globalCompositeOperation = "destination-in";
  const h = g.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, "rgba(0,0,0,0)");
  h.addColorStop(0.12, "#000");
  h.addColorStop(0.88, "#000");
  h.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = h;
  g.fillRect(0, 0, 64, 128);
  return c;
}

/** título da arara: dourado champagne com brilho, sobre a faixa preta do cabeçalho */
function signCanvas(title: string) {
  const c = mkCanvas(1024, 256);
  const g = c.getContext("2d")!;
  g.textBaseline = "alphabetic";
  const font = '"Plus Jakarta Sans Variable","Plus Jakarta Sans",system-ui,sans-serif';
  const ls = g as CanvasRenderingContext2D & { letterSpacing?: string };
  g.font = `500 26px ${font}`;
  ls.letterSpacing = "9px";
  g.fillStyle = "rgba(232,200,146,.72)";
  g.fillText("CLEO MODAS · LOJA VIRTUAL", 8, 52);
  g.font = `800 132px ${font}`;
  ls.letterSpacing = "4px";
  const gr = g.createLinearGradient(0, 80, 0, 200);
  gr.addColorStop(0, "#fbe9bb");
  gr.addColorStop(0.5, "#e2b867");
  gr.addColorStop(1, "#b98532");
  g.shadowColor = "rgba(255,176,84,.55)";
  g.shadowBlur = 22;
  g.fillStyle = gr;
  g.fillText(title.toUpperCase(), 4, 188);
  return c;
}

/** sombra suave da peça na parede: silhueta borrada (o truque do deslocamento mantém só a sombra) */
function shadowCanvas(img: CanvasImageSource, w: number, h: number) {
  const pad = Math.round(h * 0.12);
  const W = w + pad * 2;
  const H = h + pad * 2;
  const c = mkCanvas(W, H);
  const g = c.getContext("2d")!;
  g.shadowColor = "rgba(46,40,30,.62)";
  g.shadowBlur = h * 0.04;
  g.shadowOffsetX = W;
  g.drawImage(img, pad - W, pad, w, h);
  return { canvas: c, W, H, pad };
}

// ---------------------------------------------------------------- tipos internos
interface RackItem {
  meta: PieceMeta;
  seq: FrameSequence;
  tq: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh | null;
  shadowTried: boolean;
  x: number;
  hd: number;
  wd: number;
  k: number; // 0 = frente, 1 = 3/4 (foco)
  spin: number;
  scale: number;
  lastFr: number;
  lastLoaded: number;
}

interface WallRuntime {
  info: WallInfo;
  group: THREE.Group;
  items: RackItem[];
  /** deslocamento da arara ao longo da parede (duas araras na mesma parede) */
  ox: number;
}

interface Mq {
  id: string;
  seq: FrameSequence | null;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  mesh: THREE.Mesh;
  blob: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  blobMat: THREE.MeshBasicMaterial;
  rest: number;
  x: number;
  z: number;
  lastF: number;
  lastLoaded: number;
  /** modelo 3D (quando existe o .glb) e seus materiais, para o fade */
  model: THREE.Object3D | null;
  modelMats: THREE.Material[];
}

export class StoreScene {
  private host: HTMLElement;
  private opts: SceneOptions;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
  private walls: WallRuntime[] = [];
  private floor!: Reflector;
  /** araras 3D só de cenário (nos cantos, ao lado do banner): não interativas */
  private decor: { pivot: THREE.Group; mats: THREE.Material[]; glow: THREE.Mesh }[] = [];
  private stripTex!: THREE.Texture;
  private ledMat = new THREE.MeshBasicMaterial({ color: 0xffdfa6 });
  private mqs: Mq[] = [];
  // ---- desempenho adaptativo: só age em aparelho lento; em aparelho bom a qualidade fica 100%
  private frameMs = 16;
  private perfFrames = 0;
  private perfLevel = 0;
  private reflectSkip = false;
  private frameNo = 0;
  /** promessas dos modelos 3D (manequins e araras de cenário): a abertura espera por elas, mas só por pouco tempo */
  private modelLoads: Promise<unknown>[] = [];
  private textures: THREE.Texture[] = [];
  private seqs: FrameSequence[] = [];
  private bannerShadowTex = (() => {
    const c = mkCanvas(256, 128);
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(128, 64, 10, 128, 64, 128);
    r.addColorStop(0, "rgba(0,0,0,.55)");
    r.addColorStop(0.55, "rgba(0,0,0,.28)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 128);
    return toTex(c, 2);
  })();
  private glowTex = (() => {
    const t = toTex(glowCanvas(), 2);
    return t;
  })();

  // estado animado
  private st = { theta: 0, zoom: 0, panX: 0, introFov: 0, shiftX: 0 };
  private wall = 0;
  private mode: Mode = "room";
  private started = false;
  private disposed = false;
  private visible = true;
  private focusIdx = 0;
  private lastEmitted = "";
  private pointer = { x: 0, y: 0, inside: false };
  private W = 800;
  private H = 600;
  private busy = false; // transição em andamento
  private time = 0;

  // gesto
  private drag: { id: number; lastX: number; startX: number; startTheta: number; moved: boolean; vel: number; lastT: number } | null = null;
  private settleTimer = 0;
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  private cleanup: (() => void)[] = [];

  constructor(host: HTMLElement, opts: SceneOptions) {
    this.host = host;
    this.opts = opts;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color(0x0b0907);
    // luz de estúdio quente só para os modelos 3D (a sala é feita de texturas já "iluminadas")
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.72;
    pm.dispose();
    const key = new THREE.DirectionalLight(0xffe6c6, 1.0);
    key.position.set(2.5, 4, 3.5);
    this.scene.add(key);
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = "store__gl";

    this.buildRoom();
    this.buildWalls();
    this.buildMannequins();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.io = new IntersectionObserver((e) => (this.visible = e[0]?.isIntersecting ?? true), { threshold: 0 });
    this.io.observe(host);

    this.bindInput();
    this.scene.updateMatrixWorld();
    this.placeCamera();
    gsap.ticker.add(this.tick);

    // abertura rápida: espera só o essencial (modelos 3D + 1º frame dos manequins que ainda são imagem + fontes).
    // O resto (outros ângulos, roupas das araras) baixa em segundo plano, depois que a loja já abriu.
    const hasModel = (id: string) => !!MODEL_URL[id];
    const essential = Promise.all([
      ...this.modelLoads,
      ...this.mqs.map((m) => m.seq?.load(0, 0)),
    ]);
    const fonts = document.fonts?.ready ?? Promise.resolve();
    Promise.race([Promise.all([essential, fonts]), new Promise((r) => window.setTimeout(r, 3500))]).then(() => {
      if (this.disposed) return;
      this.start();
      // manequins em imagem: todos os ângulos logo em seguida; os que já têm 3D só carregam o fallback, bem depois
      this.mqs.forEach((m) => m.seq?.loadAll(hasModel(m.id) ? 9 : 1));
      this.seqs.forEach((s, i) => s.loadAll(i < 48 ? 3 : 5));
    });
  }

  // ================================================================ construção
  private buildRoom() {
    this.stripTex = toTex(glowStripCanvas(), 4);
    const marble = toTex(floorTileCanvas(), 16);
    this.textures.push(this.stripTex, marble);
    // piso polido com reflexo de verdade (a sala é desenhada de novo, espelhada, a meia resolução)
    const floor = new Reflector(new THREE.PlaneGeometry(HALF * 2, HALF * 2), {
      color: new THREE.Color(0xffe8cc),
      textureWidth: 1024,
      textureHeight: 1024,
      clipBias: 0.003,
      multisample: 0,
      shader: FloorShader,
    });
    floor.rotation.x = -Math.PI / 2;
    const fu = (floor.material as THREE.ShaderMaterial).uniforms;
    fu.tMarble.value = marble;
    fu.tiles.value = (HALF * 2) / 1.0; // peças de 1 m
    this.floor = floor;
    // nível 1 de desempenho: o reflexo (já desfocado) é atualizado em quadros alternados — imperceptível
    const reflect = floor.onBeforeRender.bind(floor);
    floor.onBeforeRender = (r, s, c, g, m, gr) => {
      if (this.reflectSkip && (this.frameNo & 1)) return;
      reflect(r, s, c, g, m, gr);
    };
    this.scene.add(floor);

    const ceilTex = toTex(ceilingCanvas(), 8);
    ceilTex.wrapS = ceilTex.wrapT = THREE.RepeatWrapping;
    ceilTex.repeat.set((HALF * 2) / 1.2, (HALF * 2) / 1.2);
    this.textures.push(ceilTex);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshBasicMaterial({ map: ceilTex }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = ROOM_H;
    this.scene.add(ceil);

    // poça de luz no chão e um refletor de vitrine sobre o grupo de manequins (só afeta os modelos 3D)
    this.textures.push(this.glowTex);
    const poolTex = toTex(floorPoolCanvas(), 2);
    this.textures.push(poolTex);
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffc98a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0.1, 0.004, 0.1);
    this.scene.add(pool);
    const spot = new THREE.SpotLight(0xffdca8, 10, 0, 0.62, 0.8, 1.6);
    spot.position.set(0.5, 3.3, 1.6);
    spot.target.position.set(0.1, 0.9, 0.1);
    this.scene.add(spot, spot.target);
  }

  /** material aditivo âmbar para luz que "vaza" dos LEDs */
  private amberGlow(opacity: number, map: THREE.Texture = this.stripTex) {
    return new THREE.MeshBasicMaterial({ map, color: 0xffe2b4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity });
  }

  /** spots quadrados embutidos no forro, perto da parede, com a luz âmbar caindo na parede */
  private recessedLights(wg: THREE.Group, xs: number[]) {
    const frame = new THREE.MeshBasicMaterial({ color: 0x0b0a09 });
    const warm = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
    for (const x of xs) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.012, 0.42), frame);
      f.position.set(x, ROOM_H - 0.006, -HALF + 0.62);
      wg.add(f);
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), warm);
      l.rotation.x = Math.PI / 2; // virado para baixo
      l.position.set(x, ROOM_H - 0.014, -HALF + 0.62);
      wg.add(l);
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.8, 2.8),
        new THREE.MeshBasicMaterial({ map: this.glowTex, color: 0xffc67a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75 }),
      );
      glow.rotation.x = Math.PI / 2;
      glow.position.set(x, ROOM_H - 0.02, -HALF + 0.62);
      wg.add(glow);
    }
  }

  /** sanca no topo da parede: friso escuro rebaixado com fio de LED e luz escorrendo na parede (separa o forro da parede) */
  private ceilingTrim(wg: THREE.Group) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.15, 0.3), new THREE.MeshBasicMaterial({ color: 0x1b1612 }));
    bar.position.set(0, ROOM_H - 0.075, -HALF + 0.15);
    wg.add(bar);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.016), this.ledMat);
    line.position.set(0, ROOM_H - 0.158, -HALF + 0.3);
    wg.add(line);
    const wash = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.7), this.amberGlow(0.45));
    wash.position.set(0, ROOM_H - 0.15 - 0.35, -HALF + 0.006);
    wash.renderOrder = 1;
    wg.add(wash);
    const up = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.9), this.amberGlow(0.4));
    up.rotation.x = Math.PI / 2; // luz da sanca batendo no forro
    up.position.set(0, ROOM_H - 0.004, -HALF + 0.45);
    wg.add(up);
  }

  /** rodapé preto com um fio de LED e uma faixa de luz no chão ao longo da parede */
  private baseTrim(wg: THREE.Group) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.12, 0.03), new THREE.MeshBasicMaterial({ color: 0x0b0908 }));
    base.position.set(0, 0.06, -HALF + 0.015);
    wg.add(base);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.012), this.ledMat);
    line.position.set(0, 0.114, -HALF + 0.032);
    wg.add(line);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.9), this.amberGlow(0.3));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(0, 0.004, -HALF + 0.45);
    wg.add(fl);
  }

  /** logos das marcas: cada uma numa caixa de luz clara com borda dourada, no cabeçalho preto */
  private addWallLogos(g: THREE.Group, wallId: WallId, regionX0: number, regionW: number) {
    const ids = (WALL_LOGOS[wallId] ?? []).filter((id) => LOGO_URL[id]);
    if (!ids.length) return;
    Promise.all(
      ids.map(
        (id) =>
          new Promise<HTMLImageElement | null>((res) => {
            const im = new Image();
            im.onload = () => res(im);
            im.onerror = () => res(null);
            im.src = LOGO_URL[id]!;
          }),
      ),
    ).then((imgs) => {
      if (this.disposed) return;
      const list = imgs.map((im) => (im ? { im, ar: im.naturalWidth / im.naturalHeight } : null)).filter(Boolean) as { im: HTMLImageElement; ar: number }[];
      if (!list.length) return;
      const PAD = 0.07;
      const GAP = 0.3;
      // altura pelo formato: redondas/quadradas um pouco maiores, longas menores
      let hs: number[] = list.map((l) => (l.ar < 1.4 ? 0.46 : l.ar < 2.6 ? 0.38 : 0.32));
      let ws = list.map((l, i) => hs[i] * l.ar);
      const total = ws.reduce((a, b) => a + b + PAD * 2, 0) + GAP * (list.length - 1);
      const k = Math.min(1, regionW / total);
      hs = hs.map((h) => h * k);
      ws = ws.map((w) => w * k);
      const pad = PAD * k;
      const used = ws.reduce((a, b) => a + b + pad * 2, 0) + GAP * k * (list.length - 1);
      let x = regionX0 + (regionW - used) / 2;
      const roundRect = (w: number, h: number, r: number) => {
        const sh = new THREE.Shape();
        const x0 = -w / 2;
        const y0 = -h / 2;
        sh.moveTo(x0 + r, y0);
        sh.lineTo(x0 + w - r, y0);
        sh.absarc(x0 + w - r, y0 + r, r, -Math.PI / 2, 0, false);
        sh.lineTo(x0 + w, y0 + h - r);
        sh.absarc(x0 + w - r, y0 + h - r, r, 0, Math.PI / 2, false);
        sh.lineTo(x0 + r, y0 + h);
        sh.absarc(x0 + r, y0 + h - r, r, Math.PI / 2, Math.PI, false);
        sh.lineTo(x0, y0 + r);
        sh.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
        return new THREE.ShapeGeometry(sh, 8);
      };
      list.forEach((l, i) => {
        const tex = new THREE.Texture(l.im);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        this.textures.push(tex);
        const pw = ws[i] + pad * 2;
        const ph = hs[i] + pad * 2;
        const cx = x + pw / 2;
        const z = -HALF + 0.022;
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(pw * 1.7, ph * 1.9), this.amberGlow(0.5, this.glowTex));
        halo.position.set(cx, HEAD_Y, z - 0.004);
        g.add(halo);
        const rim = new THREE.Mesh(roundRect(pw + 0.02, ph + 0.02, 0.05), new THREE.MeshBasicMaterial({ color: 0xc9a05a }));
        rim.position.set(cx, HEAD_Y, z);
        g.add(rim);
        const plate = new THREE.Mesh(roundRect(pw, ph, 0.04), new THREE.MeshBasicMaterial({ color: 0xf4ead6 }));
        plate.position.set(cx, HEAD_Y, z + 0.002);
        g.add(plate);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(ws[i], hs[i]), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
        m.position.set(cx, HEAD_Y, z + 0.005);
        g.add(m);
        x += pw + GAP * k;
      });
    });
  }

  private buildWalls() {
    const railShadowTex = toTex(railShadowCanvas());
    const darkTex = toTex(darkWallCanvas(), 4);
    const washTex = toTex(amberWashCanvas(SPOT_X), 4);
    const nicheTex = toTex(nicheCanvas(), 8);
    nicheTex.wrapS = THREE.RepeatWrapping;
    this.textures.push(railShadowTex, darkTex, washTex, nicheTex);
    const out: WallRuntime[] = new Array(WALLS.length);
    const slotOf = (pc: PieceMeta) => {
      const si = getFrameSequence(pc.id);
      const h = (0.4 + 0.72 * pc.rel) * (pc.size ?? 1);
      return Math.max(si ? h * (si.w / si.h) : 0.6, 0.5) + 0.2; // espaçamento pela largura real da peça
    };

    for (const phi of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const wg = new THREE.Group();
      wg.rotation.y = phi;
      this.scene.add(wg);
      const idxs = WALLS.map((w, i) => ({ w, i })).filter(({ w }) => Math.abs(w.phi - phi) < 1e-3);
      if (!idxs.length) {
        this.buildBannerWall(wg, darkTex);
        continue;
      }
      // parede preta quente + luz dos spots embutidos + rodapé com LED
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, ROOM_H), new THREE.MeshBasicMaterial({ map: darkTex }));
      wall.position.set(0, ROOM_H / 2, -HALF);
      wg.add(wall);
      const wash = new THREE.Mesh(
        new THREE.PlaneGeometry(HALF * 2, ROOM_H),
        new THREE.MeshBasicMaterial({ map: washTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }),
      );
      wash.position.set(0, ROOM_H / 2, -HALF + 0.004);
      wg.add(wash);
      this.recessedLights(wg, SPOT_X);
      this.baseTrim(wg);
      this.ceilingTrim(wg);

      // posição de cada arara na parede (duas araras: lado a lado, centralizadas, com as colunas ripadas entre elas)
      const racks = idxs.map(({ w, i }) => {
        const slots = w.pieces.map(slotOf);
        const total = slots.reduce((a, b) => a + b, 0);
        return { info: w, i, slots, total, len: total + 0.5, ox: 0 };
      });
      const GAP = 0.95;
      const span = racks.reduce((a, r) => a + r.len, 0) + GAP * (racks.length - 1);
      let cur = -span / 2;
      for (const r of racks) {
        r.ox = cur + r.len / 2;
        cur += r.len + GAP;
        out[r.i] = this.buildRack(wg, r, railShadowTex, nicheTex);
      }
    }
    this.walls = out;
  }

  /** nicho da arara como na referência: fundo âmbar iluminado, colunas ripadas pretas, prateleiras com peças dobradas e LEDs */
  private buildNiche(g: THREE.Group, len: number, seed0: number, nicheBase: THREE.Texture) {
    const W = len + 0.3;
    const zW = -HALF;
    const ph = NICHE_TOP - 0.12;
    const panelTex = nicheBase.clone();
    panelTex.wrapS = THREE.RepeatWrapping;
    panelTex.repeat.set(W / 2.2, 1);
    panelTex.needsUpdate = true;
    this.textures.push(panelTex);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(W, ph), new THREE.MeshBasicMaterial({ map: panelTex }));
    panel.position.set(0, 0.12 + ph / 2, zW + 0.012);
    g.add(panel);

    const glow = (w: number, h: number, x: number, y: number, z: number, rotZ: number, op: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.amberGlow(op));
      m.position.set(x, y, z);
      m.rotation.z = rotZ;
      m.renderOrder = 1;
      g.add(m);
    };
    const led = (w: number, h: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.ledMat);
      m.position.set(x, y, z);
      g.add(m);
    };

    // luz dos LEDs vazando no fundo âmbar
    glow(W, 0.7, 0, NICHE_TOP - 0.35, zW + 0.014, 0, 0.32); // sob o friso do topo
    glow(len + 0.2, 0.9, 0, SHELF_TOP_Y - 0.03 - 0.45, zW + 0.016, 0, 0.42); // sob a prateleira de cima
    glow(len + 0.2, 0.42, 0, SHELF_LOW_Y - 0.03 - 0.21, zW + 0.016, 0, 0.3); // sob a prateleira de baixo
    glow(W, 0.9, 0, 0.12 + 0.45, zW + 0.014, Math.PI, 0.32); // do rodapé para cima
    for (const side of [-1, 1]) glow(ph, 0.42, side * (W / 2 - 0.21), 0.12 + ph / 2, zW + 0.016, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0.3);
    // luz derramada no piso na frente do nicho
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.5, 1.3), this.amberGlow(0.5));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(0, 0.005, zW + 0.2 + 0.65);
    g.add(fl);

    // fios de LED
    led(W, 0.02, 0, NICHE_TOP - 0.012, zW + 0.03);
    led(len + 0.1, 0.012, 0, SHELF_TOP_Y - 0.052, zW + 0.282);
    led(len + 0.1, 0.012, 0, SHELF_LOW_Y - 0.052, zW + 0.282);
    led(W, 0.014, 0, 0.114, zW + 0.202);
    for (const side of [-1, 1]) led(0.014, ph, side * (W / 2 - 0.007), 0.12 + ph / 2, zW + 0.03);

    // volumes (tudo junto numa malha só): rodapé, friso, prateleiras, peças dobradas e colunas ripadas
    const parts: THREE.BufferGeometry[] = [];
    parts.push(shadedBox(W + 0.04, 0.12, 0.2, 0, 0.06, zW + 0.1, darkBox(0x17120f)));
    parts.push(shadedBox(W + 0.04, 0.05, 0.12, 0, NICHE_TOP + 0.025, zW + 0.06, darkBox(0x17120f)));
    for (const y of [SHELF_TOP_Y, SHELF_LOW_Y]) parts.push(shadedBox(W - 0.02, 0.045, 0.28, 0, y - 0.0225, zW + 0.14, darkBox(0x1b1613)));
    let sd = 1000 + seed0 * 37;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const palette = [0x2b2b2e, 0x161616, 0xece4d6, 0xc9b08a, 0x31496b, 0x4d5133, 0x6e4b3a, 0x8c8a85, 0x1f2a3c];
    for (const sy of [SHELF_TOP_Y, SHELF_LOW_Y]) {
      let x = -len / 2 + 0.2;
      while (x < len / 2 - 0.45) {
        const w = 0.3 + rnd() * 0.08;
        const n = sy === SHELF_TOP_Y ? 3 + Math.floor(rnd() * 2) : 4 + Math.floor(rnd() * 3);
        let col = palette[Math.floor(rnd() * palette.length)];
        let yy = sy;
        for (let k = 0; k < n; k++) {
          const th = 0.032 + rnd() * 0.012;
          if (rnd() < 0.3) col = palette[Math.floor(rnd() * palette.length)];
          parts.push(shadedBox(w + (rnd() - 0.5) * 0.02, th, 0.22, x + w / 2 + (rnd() - 0.5) * 0.02, yy + th / 2, zW + 0.14, litBox(col)));
          yy += th;
        }
        x += w + 0.1 + rnd() * 0.18;
      }
    }
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const x = side * (W / 2 + 0.045 + k * 0.1);
        const lit = shade(0x7a6446, k === 0 ? 1 : 0.5);
        const dk = shade(0x0a0807, 1);
        const f: BoxFaces = { px: side < 0 ? lit : dk, nx: side < 0 ? dk : lit, py: dk, ny: dk, pz: shade(0x1a1410, 1), nz: dk };
        parts.push(shadedBox(0.06, 3.5, 0.1, x, 1.75, zW + 0.05, f));
      }
    }
    const furn = new THREE.Mesh(mergeGeometries(parts, false), new THREE.MeshBasicMaterial({ vertexColors: true }));
    g.add(furn);
  }

  /** uma arara (nicho + barra + suportes + placa + logos + peças) dentro da parede `wg`, deslocada de `ox` */
  private buildRack(
    wg: THREE.Group,
    r: { info: WallInfo; i: number; slots: number[]; total: number; len: number; ox: number },
    railShadowTex: THREE.Texture,
    nicheTex: THREE.Texture,
  ): WallRuntime {
    const { info, len } = r;
    const dark = new THREE.MeshBasicMaterial({ color: 0x161618 });
    const hi = new THREE.MeshBasicMaterial({ color: 0xe0bf82 });
    const g = new THREE.Group();
    g.position.x = r.ox;
    wg.add(g);
    this.buildNiche(g, len, r.i, nicheTex);

    // barra de metal presa na parede + sombra projetada
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, len, 20), dark);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, RAIL_Y, -HALF + 0.14);
    g.add(rail);
    const shine = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, len, 8), hi);
    shine.rotation.z = Math.PI / 2;
    shine.position.set(0, RAIL_Y + 0.009, -HALF + 0.152);
    g.add(shine);
    for (const bx of [-(len / 2 - 0.2), len / 2 - 0.2]) {
      // suporte: haste fina + disco na parede
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.14, 12), dark);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(bx, RAIL_Y, -HALF + 0.07);
      g.add(arm);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.012, 20), dark);
      plate.rotation.x = Math.PI / 2;
      plate.position.set(bx, RAIL_Y, -HALF + 0.026);
      g.add(plate);
    }
    const rs = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.3, 0.24), new THREE.MeshBasicMaterial({ map: railShadowTex, transparent: true, depthWrite: false }));
    rs.position.set(0.05, RAIL_Y - 0.1, -HALF + 0.02);
    g.add(rs);

    // título dourado (à esquerda) + logos das marcas ao lado, no cabeçalho preto
    const signTex = toTex(signCanvas(info.title), 4);
    this.textures.push(signTex);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.525), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, depthWrite: false }));
    sign.position.set(-len / 2 + 1.2, HEAD_Y, -HALF + 0.02);
    g.add(sign);
    this.addWallLogos(g, info.id, -len / 2 + 2.45, Math.max(len - 2.65, 1.6));
    document.fonts?.ready.then(() => {
      const cv = signTex.image as HTMLCanvasElement;
      const cg = cv.getContext("2d")!;
      cg.clearRect(0, 0, cv.width, cv.height);
      cg.drawImage(signCanvas(info.title), 0, 0);
      signTex.needsUpdate = true;
    });

    // peças
    let acc = -r.total / 2;
    const xs = r.slots.map((sl) => {
      const c = acc + sl / 2;
      acc += sl;
      return c;
    });
    const items: RackItem[] = [];
    info.pieces.forEach((meta, i) => {
      const seq0 = getFrameSequence(meta.id);
      if (!seq0) return;
      const seq = new FrameSequence(seq0);
      this.seqs.push(seq);
      const canvas = mkCanvas(seq.w, seq.h);
      const ctx = canvas.getContext("2d")!;
      const tex = toTex(canvas);
      this.textures.push(tex);
      const hd = (0.4 + 0.72 * meta.rel) * (meta.size ?? 1);
      const wd = hd * (seq.w / seq.h);
      const x = xs[i];
      const pivot = new THREE.Group();
      pivot.position.set(x, RAIL_Y + 0.025, -HALF + 0.17 + i * 0.002);
      g.add(pivot);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wd, hd), mat);
      mesh.position.y = -hd / 2;
      mesh.renderOrder = 3;
      pivot.add(mesh);
      items.push({
        meta, seq, tq: poses(seq.count).tq, canvas, ctx, tex, pivot, mesh, shadow: null, shadowTried: false,
        x, hd, wd, k: 0, spin: 0, scale: 1, lastFr: -99, lastLoaded: -1,
      });
    });
    return { info, group: g, items, ox: r.ox };
  }

  /** parede de frente: pintada de preto/grafite, com spots embutidos no teto e o banner da Cléo Modas por cima */
  private buildBannerWall(wg: THREE.Group, darkTex: THREE.Texture) {
    const ambTex = toTex(amberWashCanvas(), 4);
    this.textures.push(ambTex);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, ROOM_H), new THREE.MeshBasicMaterial({ map: darkTex }));
    wall.position.set(0, ROOM_H / 2, -HALF);
    wg.add(wall);
    const wash = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF * 2, ROOM_H),
      new THREE.MeshBasicMaterial({ map: ambTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    wash.position.set(0, ROOM_H / 2, -HALF + 0.004);
    wg.add(wash);
    this.baseTrim(wg);
    this.ceilingTrim(wg);
    this.recessedLights(wg, BANNER_LIGHTS_X);

    // banner: imagem frontal (já endireitada), presa na parede, com sombra suave embaixo
    const bt = new THREE.TextureLoader().load(bannerUrl);
    bt.colorSpace = THREE.SRGBColorSpace;
    bt.anisotropy = 8;
    this.textures.push(bt);
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(BANNER_W * 1.06, BANNER_H * 1.5),
      new THREE.MeshBasicMaterial({ map: this.bannerShadowTex, transparent: true, depthWrite: false }),
    );
    sh.position.set(0, BANNER_Y0 + BANNER_H / 2 - BANNER_H * 0.16, -HALF + 0.012);
    wg.add(sh);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(BANNER_W, BANNER_H), new THREE.MeshBasicMaterial({ map: bt }));
    banner.position.set(0, BANNER_Y0 + BANNER_H / 2, -HALF + 0.03);
    wg.add(banner);
  }

  private buildMannequins() {
    const blobTex = toTex(blobCanvas(), 2);
    this.textures.push(blobTex);
    mannequinPlan.forEach((m) => {
      const lay = MQ_LAYOUT[m.id];
      const info = getMannequinSequence(m.id);
      const seq = info ? new FrameSequence(info) : null;
      if (seq) this.seqs.push(seq);
      const cw = info?.w ?? 200;
      const ch = info?.h ?? 500;
      const canvas = mkCanvas(cw, ch);
      const ctx = canvas.getContext("2d")!;
      const tex = toTex(canvas);
      this.textures.push(tex);
      const h = lay.h;
      const w = h * (cw / ch);
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xf1e3cd, transparent: true, alphaTest: 0.01, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.geometry.translate(0, h / 2, 0);
      mesh.position.set(lay.x, 0, lay.z);
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.9, w * 0.95), blobMat);
      blob.rotation.x = -Math.PI / 2;
      blob.position.set(lay.x, 0.004, lay.z);
      blob.renderOrder = 1;
      this.scene.add(blob);
      this.mqs.push({
        id: m.id, seq, canvas, ctx, tex, mesh, blob, mat, blobMat, rest: ANG[m.rest] ?? 0, x: lay.x, z: lay.z, lastF: -99, lastLoaded: -1, model: null, modelMats: [],
      });
    });
    this.loadModels();
    this.buildDecor();
  }

  /**
   * Duas araras 3D de figuração coladas na parede do banner, de frente, uma em cada brecha ao lado dele.
   * Não têm nenhuma interação e somem só durante o zoom nas araras de verdade (para não tampar).
   * Um único modelo (src/assets/models/arara-cenario.glb) é usado nos dois lados (a da direita é espelhada).
   */
  private buildDecor() {
    const url = MODEL_URL["arara-cenario"];
    if (!url) return;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    this.modelLoads.push(new Promise((done) => loader.load(
      url,
      (gltf) => {
        done(null);
        if (this.disposed) return;
        const base = gltf.scene;
        base.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(base);
        const k = DECOR.h / Math.max(box.max.y - box.min.y, 1e-4);
        const size = box.getSize(new THREE.Vector3()).multiplyScalar(k);
        const c = box.getCenter(new THREE.Vector3());
        // o modelo "olha" para +X e o ripado fica no lado +Z; centraliza e apoia no chão
        const zc = -HALF + size.x / 2 + 0.04; // colada na parede do banner
        const place = (side: -1 | 1) => {
          const root = side < 0 ? base.clone(true) : base; // clone só para a segunda (cada uma com a própria cena)
          root.scale.setScalar(k);
          root.position.set(-c.x * k, -box.min.y * k, -c.z * k);
          const mats: THREE.Material[] = [];
          root.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.renderOrder = 2;
            const mm = (mesh.material as THREE.MeshStandardMaterial).clone();
            if (mm.map) {
              mm.emissive = new THREE.Color(0xffffff); // estante "acesa" por dentro, sem precisar de luz
              mm.emissiveMap = mm.map;
              mm.emissiveIntensity = 0.5;
            }
            mm.envMapIntensity = 1;
            mesh.material = mm;
            mats.push(mm);
          });
          // de frente para quem entra na loja (frente +X -> +Z); a da direita é espelhada, então o ripado fica do lado de fora nas duas
          const turn = new THREE.Group();
          turn.add(root);
          turn.rotation.y = -Math.PI / 2;
          const pivot = new THREE.Group();
          pivot.add(turn);
          if (side > 0) pivot.scale.x = -1;
          pivot.position.set(side * DECOR.x, 0, zc);
          this.scene.add(pivot);
          // luz do LED vazando no piso, na frente da estante
          const glow = new THREE.Mesh(new THREE.PlaneGeometry(size.z + 0.3, 1.3), this.amberGlow(0.55));
          glow.rotation.x = -Math.PI / 2; // lado claro fica junto da estante (parede)
          glow.position.set(side * DECOR.x, 0.005, zc + size.x / 2 + 0.65);
          this.scene.add(glow);
          this.decor.push({ pivot, mats, glow });
        };
        place(-1);
        place(1);
      },
      undefined,
      () => { done(null); console.warn("[loja] não foi possível carregar a arara de cenário"); },
    )));
  }

  private loadModels() {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    for (const m of this.mqs) {
      const url = MODEL_URL[m.id];
      if (!url) continue;
      this.modelLoads.push(new Promise((done) => loader.load(
        url,
        (gltf) => {
          done(null);
          if (this.disposed) return;
          const root = gltf.scene;
          root.rotation.y = MODEL_FACING[m.id] ?? 0;
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const target = MQ_LAYOUT[m.id].h;
          root.scale.setScalar(target / Math.max(box.max.y - box.min.y, 1e-4)); // altura real de cada personagem
          root.updateMatrixWorld(true);
          box.setFromObject(root);
          const c = box.getCenter(new THREE.Vector3());
          root.position.set(-c.x, -box.min.y, -c.z);
          const pivot = new THREE.Group();
          pivot.add(root);
          pivot.position.set(m.x, 0, m.z);
          pivot.rotation.y = MODEL_REST_YAW[m.id] ?? 0;
          const mats: THREE.Material[] = [];
          root.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.renderOrder = 4;
            const mm = mesh.material as THREE.MeshStandardMaterial;
            if (mm && "metalness" in mm) {
              mm.metalness = Math.min(mm.metalness, 0.08); // sem mapa de reflexo, metal ficaria preto
              mm.envMapIntensity = 0.9;
            }
            mats.push(mm);
          });
          this.scene.add(pivot);
          m.model = pivot;
          m.modelMats = mats;
          m.mesh.visible = false;
          m.blob.scale.setScalar(0.8);
        },
        undefined,
        () => { done(null); console.warn(`[loja] não foi possível carregar o modelo 3D de ${m.id}; usando a imagem`); },
      )));
    }
  }

  // ================================================================ entrada / estados
  private start() {
    if (this.started) return;
    this.started = true;
    const { skipIntro, initialWall } = this.opts;
    const reduce = skipIntro;
    if (initialWall != null) {
      this.wall = initialWall;
      this.st.theta = WALLS[initialWall].phi;
      this.st.zoom = 1;
      this.mode = "rack";
      this.st.panX = this.fits() ? 0 : this.walls[initialWall].items[0]?.x ?? 0;
      this.opts.onMode("rack", initialWall);
    } else if (reduce) {
      this.st.theta = 0;
    } else {
      // abertura: uma volta completa pela loja até parar de frente para os manequins
      this.st.theta = Math.PI * 2;
      this.st.introFov = 14;
      this.busy = true;
      gsap.to(this.st, { theta: 0, duration: 5.2, ease: "power2.inOut", onComplete: () => (this.busy = false) });
      gsap.to(this.st, { introFov: 0, duration: 5.2, ease: "power2.inOut" });
    }
    this.opts.onReady();
  }

  private fits() {
    const { viewW } = this.rackView();
    const items = this.walls[this.wall]?.items ?? [];
    const span = items.length ? Math.abs(items[items.length - 1].x - items[0].x) + 1.0 : 1;
    return viewW >= span + 0.7;
  }

  private rackView() {
    const portrait = this.W / this.H < 1;
    const fov = portrait ? 66 : 44;
    const D = portrait ? 2.25 : 3.85;
    const viewH = 2 * D * Math.tan(THREE.MathUtils.degToRad(fov / 2));
    return { fov, D, viewH, viewW: viewH * (this.W / this.H), portrait };
  }

  private nearestWall() {
    let best = 0;
    let bd = 99;
    WALLS.forEach((w, i) => {
      const d = Math.abs(wrapPi(this.st.theta - w.phi));
      if (d < bd - 1e-6) {
        bd = d;
        best = i;
      }
    });
    // duas araras na mesma parede: vai para a do lado para onde a câmera está virada
    const phi = WALLS[best].phi;
    const same = WALLS.map((_w, i) => i).filter((i) => Math.abs(WALLS[i].phi - phi) < 1e-3);
    if (same.length > 1 && this.walls.length) {
      const side = Math.sin(wrapPi(this.st.theta - phi)); // >0: câmera deslocada para o +x da parede
      best = same.reduce((a, b) => (Math.abs(this.walls[b].ox - side * 3) < Math.abs(this.walls[a].ox - side * 3) ? b : a));
    }
    return { index: best, dist: bd };
  }

  private unwrapTo(target: number) {
    return this.st.theta + wrapPi(target - this.st.theta);
  }

  enterRack(i: number) {
    if (this.mode === "rack" && this.wall === i) return;
    gsap.killTweensOf(this.st);
    this.busy = true;
    this.mode = "rack";
    this.wall = i;
    const items = this.walls[i].items;
    this.st.panX = this.fits() ? 0 : items[0]?.x ?? 0;
    this.focusIdx = 0;
    this.lastEmitted = "";
    this.opts.onMode("rack", i);
    const tl = gsap.timeline({ onComplete: () => (this.busy = false) });
    tl.to(this.st, { theta: this.unwrapTo(WALLS[i].phi), duration: 1.0, ease: "power2.inOut" }, 0);
    tl.to(this.st, { zoom: 1, duration: 1.8, ease: "power3.inOut" }, 0);
  }

  exitRack() {
    if (this.mode !== "rack") return;
    gsap.killTweensOf(this.st);
    this.busy = true;
    this.mode = "room";
    this.opts.onMode("room", this.wall);
    this.opts.onFocus(this.wall, -1, 0, null);
    gsap.to(this.st, { zoom: 0, duration: 1.5, ease: "power3.inOut", onComplete: () => (this.busy = false) });
  }

  /** vai de uma arara para a vizinha na MESMA parede, deslizando a câmera */
  private switchRack(i: number) {
    const from = this.walls[this.wall];
    const to = this.walls[i];
    const rv = this.rackView();
    const off = !rv.portrait && this.fits() ? 0.42 : 0;
    const oldCx = from.ox + (this.fits() ? 0 : this.st.panX) + off + this.st.shiftX;
    gsap.killTweensOf(this.st);
    this.wall = i;
    this.focusIdx = 0;
    this.lastEmitted = "";
    const newCx = to.ox + (this.fits() ? 0 : to.items[0]?.x ?? 0) + off;
    this.st.panX = this.fits() ? 0 : to.items[0]?.x ?? 0;
    this.st.shiftX = oldCx - newCx;
    this.busy = true;
    this.opts.onMode("rack", i);
    gsap.to(this.st, { shiftX: 0, duration: 1.3, ease: "power3.inOut", onComplete: () => (this.busy = false) });
  }

  private sameWall(a: number, b: number) {
    return Math.abs(WALLS[a].phi - WALLS[b].phi) < 1e-3;
  }

  goToWall(i: number) {
    if (this.mode === "rack" && this.wall !== i && this.sameWall(this.wall, i)) return this.switchRack(i);
    if (this.mode === "rack") {
      if (this.wall === i) return;
      gsap.killTweensOf(this.st);
      this.busy = true;
      this.mode = "room";
      this.opts.onMode("room", this.wall);
      gsap.to(this.st, { zoom: 0, duration: 0.9, ease: "power2.inOut", onComplete: () => this.enterRack(i) });
    } else {
      this.enterRack(i);
    }
  }

  goRoom() {
    if (this.mode === "rack") return this.exitRack();
    gsap.killTweensOf(this.st);
    this.busy = true;
    gsap.to(this.st, { theta: this.unwrapTo(0), duration: 1.3, ease: "power3.inOut", onComplete: () => (this.busy = false) });
  }

  /** setas do teclado */
  step(dir: 1 | -1) {
    if (this.mode === "rack") {
      const items = this.walls[this.wall].items;
      const raw = this.focusIdx + dir;
      if (raw < 0 || raw > items.length - 1) {
        const nb = WALLS.findIndex((_w, k) => k !== this.wall && this.sameWall(k, this.wall) && (dir > 0 ? this.walls[k].ox > this.walls[this.wall].ox : this.walls[k].ox < this.walls[this.wall].ox));
        if (nb >= 0) return this.switchRack(nb);
      }
      const next = clamp(raw, 0, items.length - 1);
      this.focusIdx = next;
      if (!this.fits()) gsap.to(this.st, { panX: items[next].x, duration: 0.7, ease: "power3.out" });
    } else {
      gsap.killTweensOf(this.st, "theta");
      gsap.to(this.st, { theta: this.st.theta - dir * (Math.PI / 2), duration: 1.0, ease: "power3.inOut", onComplete: () => this.settleRoom(true) });
    }
  }

  // ================================================================ entrada do usuário
  private bindInput() {
    const el = this.renderer.domElement;
    const sens = () => (Math.PI * 2) / Math.max(this.W * 1.5, 560);

    const killIntro = () => {
      if (this.busy && this.mode === "room" && this.st.introFov > 0.001) {
        gsap.killTweensOf(this.st);
        this.st.introFov = 0;
        this.st.theta = ((this.st.theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        this.busy = false;
      }
    };

    const onDown = (e: PointerEvent) => {
      if (!this.started || (e.pointerType === "mouse" && e.button !== 0)) return;
      killIntro();
      if (this.busy) return;
      window.clearTimeout(this.settleTimer);
      gsap.killTweensOf(this.st, "theta,panX");
      this.drag = { id: e.pointerId, lastX: e.clientX, startX: e.clientX, startTheta: this.st.theta, moved: false, vel: 0, lastT: performance.now() };
    };

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      this.pointer.inside = e.pointerType === "mouse";
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      if (!d.moved) {
        if (Math.abs(e.clientX - d.startX) < 6) return;
        d.moved = true;
        try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        el.classList.add("is-dragging");
        this.host.classList.add("has-dragged");
        this.opts.onDrag?.();
        d.lastX = e.clientX;
      }
      const dx = e.clientX - d.lastX;
      d.lastX = e.clientX;
      const now = performance.now();
      const dt = Math.max(now - d.lastT, 1);
      d.lastT = now;
      if (this.mode === "room") {
        const dTheta = -dx * sens();
        this.st.theta += dTheta;
        d.vel = lerp(d.vel, dTheta / dt, 0.4);
      } else {
        const { viewW } = this.rackView();
        const items = this.walls[this.wall].items;
        if (!this.fits()) {
          const lo = items[0]?.x ?? 0;
          const hi = items[items.length - 1]?.x ?? 0;
          this.st.panX = clamp(this.st.panX - (dx * viewW) / this.W, lo, hi);
        }
        const it = items[this.focusIdx];
        if (it) it.spin += dx / 70;
      }
    };

    const onUp = (e: PointerEvent) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      el.classList.remove("is-dragging");
      try { el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      if (!d.moved) return; // toque / clique sem arrastar não faz nada
      if (this.mode === "room") {
        const target = this.st.theta + d.vel * 260;
        gsap.to(this.st, { theta: target, duration: 1.0, ease: "power3.out", onComplete: () => this.settleRoom(Math.abs(this.st.theta - d.startTheta) > 0.6) });
      } else {
        // a peça volta sozinha à posição de repouso
        const it = this.walls[this.wall].items[this.focusIdx];
        this.settleTimer = window.setTimeout(() => {
          this.walls[this.wall].items.forEach((x) => {
            const n = x.seq.count;
            let diff = ((x.spin % n) + n) % n;
            if (diff > n / 2) diff -= n;
            x.spin = diff;
            gsap.to(x, { spin: 0, duration: 1.4, ease: "power3.inOut" });
          });
        }, 1500);
        void it;
      }
    };

    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") this.pointer.inside = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2 || Math.abs(e.deltaX) < 4 || !this.started || this.busy) return;
      e.preventDefault();
      if (this.mode === "room") this.st.theta += e.deltaX * 0.0035;
      else if (!this.fits()) {
        const { viewW } = this.rackView();
        const items = this.walls[this.wall].items;
        this.st.panX = clamp(this.st.panX + (e.deltaX * viewW) / this.W, items[0]?.x ?? 0, items[items.length - 1]?.x ?? 0);
      }
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("wheel", onWheel, { passive: false });
    this.cleanup.push(() => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("wheel", onWheel);
    });
  }

  /** soltou o giro: se parou virado para uma parede (e girou de verdade), chega perto da arara */
  private settleRoom(rotated: boolean) {
    if (this.mode !== "room" || !rotated) return;
    const { index, dist } = this.nearestWall();
    if (dist <= 0.5) this.enterRack(index);
  }

  // ================================================================ quadro a quadro
  /** Mede o tempo dos quadros e, se o aparelho estiver sofrendo (< ~38 fps), reduz o custo em degraus. Nunca volta atrás (evita oscilar). */
  private adaptPerf(deltaMs: number) {
    if (!this.started || this.busy || deltaMs > 400) return; // ignora a abertura e picos (aba em segundo plano, etc.)
    this.frameMs += (deltaMs - this.frameMs) * 0.08;
    if (++this.perfFrames < 90 || this.perfLevel >= 3 || this.frameMs < 26) return;
    this.perfFrames = 0;
    this.perfLevel++;
    if (this.perfLevel === 1) this.reflectSkip = true;
    else if (this.perfLevel === 2) this.renderer.setPixelRatio(Math.min(this.renderer.getPixelRatio(), 1.5));
    else this.renderer.setPixelRatio(Math.min(this.renderer.getPixelRatio(), 1.25));
    if (this.perfLevel >= 2) this.resize();
  }

  private resize() {
    const w = Math.max(this.host.clientWidth, 2);
    const h = Math.max(this.host.clientHeight, 2);
    this.W = w;
    this.H = h;
    this.renderer.setSize(w, h);
    // reflexo do piso em resolução reduzida (o desfoque esconde, e poupa o celular)
    const pr = this.renderer.getPixelRatio();
    const sc = Math.min(1, 1280 / Math.max(w * pr, h * pr)) * (w < 700 ? 0.6 : 0.85);
    this.floor?.getRenderTarget().setSize(Math.max(2, Math.round(w * pr * sc)), Math.max(2, Math.round(h * pr * sc)));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private placeCamera() {
    const { theta, zoom, panX, introFov } = this.st;
    const e = smooth(zoom);
    const portrait = this.W / this.H < 1;
    const R = portrait ? 4.9 : 3.6;
    const roomFov = (portrait ? 66 : 48) + introFov;
    const ox = Math.sin(theta) * R;
    const oz = Math.cos(theta) * R;
    const rv = this.rackView();
    const g = this.walls[this.wall]?.group;
    const off = !rv.portrait && this.fits() ? 0.42 : 0;
    const cx = (this.fits() ? 0 : panX) + off + this.st.shiftX;
    const local = new THREE.Vector3(cx, 1.58, -HALF + rv.D);
    const localLook = new THREE.Vector3(cx, 1.5, -HALF);
    const rp = g ? local.applyMatrix4(g.matrixWorld) : local;
    const rl = g ? localLook.applyMatrix4(g.matrixWorld) : localLook;
    this.camera.position.set(lerp(ox, rp.x, e), lerp(EYE, rp.y, e), lerp(oz, rp.z, e));
    this.camera.lookAt(lerp(0, rl.x, e), lerp(1.02, rl.y, e), lerp(0, rl.z, e));
    const fov = lerp(roomFov, rv.fov, e);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private pointerLocalX() {
    const g = this.walls[this.wall].group;
    const origin = this.camera.position.clone();
    const dir = new THREE.Vector3(this.pointer.x, this.pointer.y, 0.5).unproject(this.camera).sub(origin).normalize();
    const o = g.worldToLocal(origin.clone());
    const p = g.worldToLocal(origin.clone().add(dir));
    const d = p.sub(o);
    if (Math.abs(d.z) < 1e-5) return null;
    const t = (-HALF + 0.17 - o.z) / d.z;
    if (t < 0) return null;
    return o.x + d.x * t;
  }

  private tick = (_time: number, deltaMs: number) => {
    if (this.disposed || !this.visible) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.time += dt;
    this.frameNo++;
    this.adaptPerf(deltaMs);
    this.scene.updateMatrixWorld();
    this.placeCamera();
    this.scene.updateMatrixWorld();

    // ---- araras de cenário: ficam sempre na sala; só somem durante o zoom numa arara de verdade (para não tampar)
    const dfade = 1 - smooth(clamp(this.st.zoom * 2.2, 0, 1));
    for (const d of this.decor) {
      d.pivot.visible = dfade > 0.01;
      d.glow.visible = dfade > 0.01;
      (d.glow.material as THREE.MeshBasicMaterial).opacity = 0.55 * dfade;
      for (const mt of d.mats) {
        const t = dfade < 0.999;
        if (mt.transparent !== t) mt.transparent = t;
        mt.opacity = dfade;
      }
    }

    // ---- manequins: giram conforme a volta da câmera; sempre de frente para ela (billboard)
    const fade = 1 - smooth(clamp(this.st.zoom * 2.2, 0, 1));
    const camDeg = THREE.MathUtils.radToDeg(this.st.theta);
    for (const m of this.mqs) {
      m.mat.opacity = fade;
      m.blobMat.opacity = fade;
      m.blob.visible = fade > 0.01;
      if (m.model) {
        m.model.visible = fade > 0.01;
        for (const mt of m.modelMats) {
          const t = fade < 0.999;
          if (mt.transparent !== t) mt.transparent = t;
          mt.opacity = fade;
        }
        continue;
      }
      m.mesh.visible = fade > 0.01;
      if (!m.mesh.visible) continue;
      m.mesh.rotation.y = Math.atan2(this.camera.position.x - m.x, this.camera.position.z - m.z);
      if (!m.seq?.anyLoaded) continue;
      const f = frameAt(camDeg + m.rest);
      const loaded = m.seq.fullyLoaded ? 12 : 1;
      if (Math.abs(f - m.lastF) > 0.015 || m.lastLoaded !== loaded) {
        m.lastF = f;
        m.lastLoaded = loaded;
        m.seq.draw(m.ctx, f, true, false);
        // pés se dissolvem no chão (a sombra de contato cobre o resto)
        const w = m.canvas.width;
        const h = m.canvas.height;
        m.ctx.globalCompositeOperation = "destination-in";
        const gr = m.ctx.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, "#000");
        gr.addColorStop(0.955, "#000");
        gr.addColorStop(1, "rgba(0,0,0,0)");
        m.ctx.fillStyle = gr;
        m.ctx.fillRect(0, 0, w, h);
        m.ctx.globalCompositeOperation = "source-over";
        m.tex.needsUpdate = true;
      }
    }

    // ---- peças das araras
    let focusPiece: PieceMeta | null = null;
    let focusIndex = -1;
    this.walls.forEach((wr, wi) => {
      const active = this.mode === "rack" && wi === this.wall;
      if (active) {
        const items = wr.items;
        if (this.fits()) {
          if (this.pointer.inside && !this.drag?.moved) {
            const px = this.pointerLocalX();
            if (px != null) {
              let b = 0;
              let bd = 99;
              items.forEach((it, i) => {
                const d = Math.abs(it.x - (px - 0.55 * 0));
                if (d < bd) { bd = d; b = i; }
              });
              if (bd < SPACING * 0.75) this.focusIdx = b;
            }
          }
        } else {
          let b = 0;
          let bd = 99;
          items.forEach((it, i) => {
            const d = Math.abs(it.x - this.st.panX);
            if (d < bd) { bd = d; b = i; }
          });
          this.focusIdx = b;
        }
        focusIndex = this.focusIdx;
        focusPiece = items[this.focusIdx]?.meta ?? null;
      }
      wr.items.forEach((it, i) => {
        const isFocus = active && i === this.focusIdx;
        it.k += ((isFocus ? 1 : 0) - it.k) * Math.min(dt * 7, 1);
        const sc = 1 + 0.07 * it.k;
        it.scale += (sc - it.scale) * Math.min(dt * 8, 1);
        it.pivot.scale.setScalar(it.scale);
        const sway = Math.sin(this.time * 0.9 + i * 1.7 + wi) * 0.012 + (isFocus ? Math.sin(this.time * 1.6) * 0.01 : 0);
        it.pivot.rotation.z = sway;
        if (!it.seq.anyLoaded) return;
        const fr = it.k * it.tq + it.spin;
        const loaded = (it.seq.isLoaded(0) ? 1 : 0) + (it.seq.isLoaded(it.tq) ? 2 : 0) + (it.seq.fullyLoaded ? 4 : 0);
        if (Math.abs(fr - it.lastFr) > 0.01 || it.lastLoaded !== loaded) {
          it.lastFr = fr;
          it.lastLoaded = loaded;
          it.seq.draw(it.ctx, fr, true, true);
          it.tex.needsUpdate = true;
        }
        if (!it.shadowTried && it.seq.isLoaded(0)) {
          it.shadowTried = true;
          const first = (it.seq as unknown as { frames: (CanvasImageSource | null)[] }).frames[0];
          if (first) {
            const s = shadowCanvas(first, it.seq.w, it.seq.h);
            const tex = toTex(s.canvas, 2);
            this.textures.push(tex);
            const k = it.hd / it.seq.h;
            const mesh = new THREE.Mesh(
              new THREE.PlaneGeometry(s.W * k, s.H * k),
              new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 }),
            );
            mesh.renderOrder = 2;
            // a luz vem de cima à esquerda: a sombra cai para a direita e para baixo, bem rente à parede
            mesh.position.set(it.x + 0.1, RAIL_Y + 0.025 - it.hd / 2 - 0.05, -HALF + 0.03 + i * 0.0005);
            wr.group.add(mesh);
            it.shadow = mesh;
          }
        }
        if (it.shadow) it.shadow.rotation.z = sway * 0.8;
      });
    });

    // avisa a interface (só quando muda)
    if (this.mode === "rack") {
      const key = `${this.wall}:${focusIndex}`;
      if (key !== this.lastEmitted && focusIndex >= 0) {
        this.lastEmitted = key;
        this.opts.onFocus(this.wall, focusIndex, this.walls[this.wall].items.length, focusPiece);
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    window.clearTimeout(this.settleTimer);
    gsap.ticker.remove(this.tick);
    gsap.killTweensOf(this.st);
    this.walls.forEach((w) => w.items.forEach((it) => gsap.killTweensOf(it)));
    this.cleanup.forEach((fn) => fn());
    this.ro.disconnect();
    this.io.disconnect();
    this.textures.forEach((t) => t.dispose());
    this.seqs.forEach((s) => s.release());
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    this.floor?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

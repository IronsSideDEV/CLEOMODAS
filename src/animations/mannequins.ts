/**
 * Manequins da abertura. Cada um tem uma sequência de 12 frames de giro:
 * 0 = frente · 5 = costas · 7 = perfil · 11 = 3/4 de frente.
 * `rest` = frame em que o manequim fica parado (a composição da referência).
 * O visitante gira o manequim arrastando; ao soltar ele volta para a pose de repouso.
 * `brands` = marcas confirmadas das peças que ele veste (aparecem ao passar o mouse / arrastar).
 */
export interface MannequinPlan {
  id: "masculino" | "feminino" | "menino" | "menina";
  label: string;
  /** altura relativa (adulto masculino = 1), conforme a imagem de referência */
  height: number;
  rest: number;
  /** atraso da entrada (s): um manequim começa enquanto o anterior ainda termina */
  delay: number;
  /** composição do grupo: sobreposição lateral (% da largura do palco), elevação no piso (% da altura) e camada */
  overlap: number;
  lift: number;
  z: number;
  /** deslocamento inicial da entrada (px) */
  from: { x: number; y: number };
  brands: string[];
}

export const mannequinPlan: MannequinPlan[] = [
  { id: "masculino", label: "Manequim masculino adulto", height: 0.94, rest: 0, delay: 0, overlap: 0, lift: 3.5, z: 1, from: { x: -90, y: 34 }, brands: ["Gangster", "Mokay"] },
  { id: "feminino", label: "Manequim feminino adulto", height: 0.97, rest: 11, delay: 0.62, overlap: -6.5, lift: 0, z: 3, from: { x: 80, y: 40 }, brands: ["Ri19"] },
  { id: "menino", label: "Manequim de menino", height: 0.7, rest: 0, delay: 1.24, overlap: -3.5, lift: -2.5, z: 4, from: { x: 70, y: 36 }, brands: ["Boca Grande"] },
  { id: "menina", label: "Manequim de menina", height: 0.64, rest: 11, delay: 1.86, overlap: -2.5, lift: -1, z: 2, from: { x: 60, y: 32 }, brands: ["Boca Grande"] },
];

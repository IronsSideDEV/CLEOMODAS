import type { CategoryId } from "../data/categories";

export type RouteId = "home" | CategoryId | "marcas";
export type Filter = CategoryId | "todos";

/** Páginas estáticas geradas no build (URLs amigáveis): /, /masculino/, /feminino/, /infantil/, /marcas/ */
export const routeFromPath = (pathname: string): { id: RouteId; category: Filter } => {
  const seg = pathname.replace(/\/+$/, "").split("/").filter(Boolean).pop() ?? "";
  if (seg === "masculino" || seg === "feminino" || seg === "infantil") return { id: seg, category: seg };
  if (seg === "marcas") return { id: "marcas", category: "todos" };
  return { id: "home", category: "todos" };
};

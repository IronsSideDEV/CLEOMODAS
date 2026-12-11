import { useCallback, useMemo, useState } from "react";
import { categories, type CategoryId } from "../data/categories";
import { pieces as allPieces, interleave, type PieceMeta } from "../data/pieces";
import { UNIDENTIFIED_BRAND_LABEL } from "../data/brands";
import { getFrameSequence } from "../lib/sequences";
import type { Filter } from "../lib/routes";
import { whatsappUrl } from "../config/site";
import Rack from "./Rack";
import { WhatsAppIcon } from "./Icons";

const brandOf = (p: PieceMeta) => p.brand ?? UNIDENTIFIED_BRAND_LABEL;
const catLabel = (id: CategoryId) => categories.find((c) => c.id === id)!.label;

const filters: { id: Filter; label: string }[] = [
  { id: "todos", label: "Tudo" },
  ...categories.map((c) => ({ id: c.id as Filter, label: c.label })),
];

export default function Showroom({ initialFilter = "todos" }: { initialFilter?: Filter }) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [focus, setFocus] = useState(0);

  // "Tudo" intercala masculino → feminino → infantil; os filtros mostram só uma categoria
  const list = useMemo(() => {
    const base = allPieces.filter((p) => getFrameSequence(p.id));
    return filter === "todos" ? interleave(base) : base.filter((p) => p.category === filter);
  }, [filter]);

  const idx = Math.min(focus, list.length - 1);
  const piece = list[idx];

  const selectFilter = (id: Filter) => {
    if (id === filter) return;
    setFilter(id);
    setFocus(0);
    try { window.history.replaceState(null, "", id === "todos" ? `/${window.location.hash}` : `/${id}/${window.location.hash}`); } catch { /* ignore */ }
  };

  const go = useCallback((i: number) => setFocus(Math.max(0, Math.min(i, list.length - 1))), [list.length]);

  if (!piece) return null;
  const brand = brandOf(piece);
  const message = `Olá! Vi no site da Cleo Modas a marca ${brand} (${catLabel(piece.category).toLowerCase()}). Vocês têm na loja?`;
  const pct = list.length > 1 ? (idx / (list.length - 1)) * 100 : 100;
  const activeCategory = filter === "todos" ? null : categories.find((c) => c.id === filter)!;

  return (
    <section id="colecao" className="showroom" aria-labelledby="colecao-title">
      <div className="wrap showroom__head">
        <div>
          <p className="eyebrow">Coleção</p>
          <h2 id="colecao-title" className="section-title">
            Arraste e descubra as <em className="gold">marcas</em> da loja
          </h2>
          <p className="showroom__lead">
            {activeCategory
              ? activeCategory.description
              : "Masculino, feminino e infantil na mesma arara. Arraste para o lado: a peça gira e a marca aparece."}
          </p>
        </div>

        <div className="chips glass" role="tablist" aria-label="Categorias">
          {filters.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={f.id === filter}
              className={`chips__btn${f.id === filter ? " is-active" : ""}`}
              onClick={() => selectFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="wrap">
        <div className="showroom__stage glass" id="showroom-stage">
          <Rack
            key={filter}
            pieces={list}
            focus={idx}
            onFocus={go}
            label="Arara de roupas com as marcas da loja. Arraste para os lados ou use as setas do teclado para trocar de peça."
          />

          {/* painel de vidro com a marca da peça em foco (estilo ficha da referência) */}
          <aside className="panel" aria-live="polite">
            <div className="panel__top">
              <span className="panel__label">Marca</span>
              <span className="panel__count" aria-label={`Peça ${idx + 1} de ${list.length}`}>
                <b>{String(idx + 1).padStart(2, "0")}</b> / {String(list.length).padStart(2, "0")}
              </span>
            </div>
            <h3 key={piece.id} className="panel__brand gold">{brand}</h3>
            <p className="panel__cat">{catLabel(piece.category)}</p>
            <div className="panel__bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
            <p className="panel__hint"><span aria-hidden="true">‹ ›</span> Arraste a arara para ver a próxima marca</p>
            <a className="btn btn--gold panel__cta" href={whatsappUrl(message)} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon /> Perguntar no WhatsApp
            </a>
          </aside>
        </div>
      </div>

      {/* índice em HTML real (indexação + leitores de tela). Não é clicável; destaca a marca em foco. */}
      <div className="wrap index">
        {categories
          .filter((c) => filter === "todos" || c.id === filter)
          .map((c) => {
            const names = [...new Set(list.filter((p) => p.category === c.id).map(brandOf))];
            return (
              <div className="index__col glass" key={c.id}>
                <h3>{c.label}</h3>
                <ul aria-label={`Marcas de moda ${c.label.toLowerCase()}`}>
                  {names.map((n) => (
                    <li key={n} className={n === brand && c.id === piece.category ? "is-active" : undefined}>{n}</li>
                  ))}
                </ul>
              </div>
            );
          })}
      </div>
    </section>
  );
}

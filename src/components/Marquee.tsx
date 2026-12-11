import { brands } from "../data/brands";

/** Faixa de vidro com as marcas rolando (preenche o espaço entre o hero e a coleção). */
export default function Marquee() {
  const row = [...brands, ...brands];
  return (
    <div className="marquee glass" aria-label="Marcas da loja">
      <div className="marquee__track" aria-hidden="true">
        {[0, 1].map((k) => (
          <ul key={k} className="marquee__row">
            {row.map((b, i) => (
              <li key={`${k}-${i}`}>{b.name}<span>✦</span></li>
            ))}
          </ul>
        ))}
      </div>
      <p className="sr-only">Marcas: {brands.map((b) => b.name).join(", ")}.</p>
    </div>
  );
}

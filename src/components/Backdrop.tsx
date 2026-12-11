import logoUrl from "../assets/brand/logo-dourado.webp";

/** Fundo fixo do site: grafite quente com luz dourada e o monograma CM apagado. O vidro dos cartões desfoca isto. */
export default function Backdrop() {
  return (
    <div className="bg" aria-hidden="true">
      <i className="bg__orb bg__orb--a" />
      <i className="bg__orb bg__orb--b" />
      <i className="bg__orb bg__orb--c" />
      <div className="bg__cm bg__cm--a"><img src={logoUrl} alt="" width="778" height="600" decoding="async" /></div>
      <div className="bg__cm bg__cm--b"><img src={logoUrl} alt="" width="778" height="600" decoding="async" /></div>
      <i className="bg__grain" />
    </div>
  );
}

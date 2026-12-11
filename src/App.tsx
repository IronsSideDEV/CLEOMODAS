import { useCallback, useEffect, useState } from "react";
import Header from "./components/Header";
import Store from "./components/Store";
import Brands from "./components/Brands";
import About from "./components/About";
import Contact from "./components/Contact";
import Footer from "./components/Footer";
import { routeFromPath } from "./lib/routes";

export default function App() {
  const route = routeFromPath(window.location.pathname);
  // quem chega direto numa página de categoria (ex.: vindo do Google) já abre com zoom na arara certa
  const initialWall = route.id === "masculino" ? 0 : route.id === "feminino" ? 1 : route.id === "infantil" ? 2 : null;
  const [headerVisible, setHeaderVisible] = useState(false);
  const onReady = useCallback(() => setHeaderVisible(true), []);

  useEffect(() => {
    if (route.id === "marcas") requestAnimationFrame(() => document.getElementById("marcas")?.scrollIntoView());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <a className="skip-link sr-only" href="#marcas">Ir para as marcas</a>
      <Header visible={headerVisible} />
      <main>
        <Store initialWall={initialWall} onReady={onReady} />
        <Brands />
        <About />
        <Contact />
      </main>
      <Footer />
    </>
  );
}

/** Impede o zoom da página (pinça, Ctrl + roda, Ctrl +/-, duplo toque). O zoom da câmera 3D continua funcionando. */
export function blockPageZoom() {
  const stop = (e: Event) => e.preventDefault();
  // Safari/iOS: pinça
  for (const t of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(t, stop, { passive: false });
  // pinça em tela de toque (2+ dedos)
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // duplo toque rápido (iOS)
  let last = 0;
  document.addEventListener("touchend", (e) => {
    const now = Date.now();
    if (now - last < 300) e.preventDefault();
    last = now;
  }, { passive: false });
  // Ctrl/Cmd + roda do mouse ou touchpad
  window.addEventListener("wheel", (e) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });
  // Ctrl/Cmd + (+, -, 0)
  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && ["+", "=", "-", "_", "0"].includes(e.key)) e.preventDefault();
  });
}

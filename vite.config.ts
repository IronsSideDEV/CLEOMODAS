import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import seoPlugin from "./seo/plugin";

export default defineConfig({
  plugins: [react(), seoPlugin()],
  build: {
    target: "es2020",
    assetsInlineLimit: 0, // frames .webp sempre como arquivos separados (cache e carregamento sob demanda)
    chunkSizeWarningLimit: 700,
  },
  server: { port: 5173 },
});

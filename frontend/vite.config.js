import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Yig'ilgan sayt Java loyihasining ichiga tushadi
  build: { outDir: "../src/main/resources/static", emptyOutDir: true },
  // "npm run dev" paytida /api so'rovlari Java serveriga ketadi
  server: { proxy: { "/api": "http://127.0.0.1:8080" } },
});

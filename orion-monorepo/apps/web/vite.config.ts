import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const API_TARGET = process.env.NEXUS_API_TARGET ?? "http://localhost:3001";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    // expõe na rede local para testar no celular (http://<ip-do-pc>:5173)
    host: true,
    proxy: {
      // usado quando a página é aberta por IP (ver resolveBaseUrl em lib/api.ts)
      "/v1": {
        target: API_TARGET,
        changeOrigin: true,
        configure: (proxy) => {
          // chamada mesma-origem via proxy: tira o Origin para o CORS da API não barrar
          proxy.on("proxyReq", (proxyReq) => proxyReq.removeHeader("origin"));
        },
      },
    },
  },
  build: {
    target: "es2022",
    sourcemap: true,
  },
});

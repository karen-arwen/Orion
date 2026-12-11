import React from "react";
import ReactDOM from "react-dom/client";
import { ClerkProvider } from "@clerk/clerk-react";
import { ptBR } from "@clerk/localizations";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App.js";
import { ClerkTokenBridge } from "./lib/clerk-token-bridge.js";
import "./index.css";
import "./styles/nexus.css";
import { applyPalette, useThemeStore } from "./stores/theme.store.js";

applyPalette(useThemeStore.getState().palette);

const CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
if (!CLERK_KEY) {
  console.warn("⚠ VITE_CLERK_PUBLISHABLE_KEY ausente — auth não funcionará");
}

/** pt-BR + nome NEXUS nos textos do Clerk (o painel ainda chama o app de O.R.I.O.N). */
const clerkLocalization = {
  ...ptBR,
  signIn: {
    ...ptBR.signIn,
    start: { ...ptBR.signIn?.start, title: "Entrar no NEXUS", subtitle: "Que bom te ver de novo" },
  },
  signUp: {
    ...ptBR.signUp,
    start: { ...ptBR.signUp?.start, title: "Criar sua conta NEXUS", subtitle: "Comece sua jornada no Rank E" },
  },
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Root element não encontrado");

ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <ClerkProvider publishableKey={CLERK_KEY ?? "pk_test_placeholder"} afterSignOutUrl="/" localization={clerkLocalization}>
      <ClerkTokenBridge />
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ClerkProvider>
  </React.StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("[pwa] service worker registration failed", err);
    });
  });
}

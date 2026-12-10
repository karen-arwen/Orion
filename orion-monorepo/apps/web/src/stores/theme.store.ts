import { create } from "zustand";
import { persist } from "zustand/middleware";

/* NEXUS · paleta ativa. Aplica `data-palette` no <html>; os tokens
   ficam em styles/nexus.css. */

export type Palette = "espresso" | "bordeaux" | "mocha";

export const PALETTES: ReadonlyArray<{ id: Palette; name: string; swatch: [string, string, string] }> = [
  { id: "espresso", name: "Espresso Elegance", swatch: ["#1B1310", "#3A2A22", "#D4AF6A"] },
  { id: "bordeaux", name: "Bordeaux", swatch: ["#1A0E12", "#5E1F2E", "#D9B26F"] },
  { id: "mocha", name: "Mocha Noite", swatch: ["#100E0F", "#2B2326", "#C9A46A"] },
];

/** Cor da barra do navegador/PWA por paleta. */
const THEME_COLOR: Record<Palette, string> = {
  espresso: "#1B1310",
  bordeaux: "#1A0E12",
  mocha: "#100E0F",
};

export function applyPalette(p: Palette): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.palette = p;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[p]);
}

interface ThemeStore {
  palette: Palette;
  setPalette: (p: Palette) => void;
}

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      palette: "espresso",
      setPalette: (palette) => {
        applyPalette(palette);
        set({ palette });
      },
    }),
    {
      name: "nexus-theme",
      onRehydrateStorage: () => (state) => applyPalette(state?.palette ?? "espresso"),
    },
  ),
);

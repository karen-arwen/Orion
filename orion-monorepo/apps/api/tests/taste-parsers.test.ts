import { describe, expect, it } from "vitest";
import { buildTasteThemes, fixMojibake, parseTasteFiles, tasteSummary } from "@orion/types";

const j = (v: unknown) => JSON.stringify(v);

describe("parseTasteFiles", () => {
  it("Spotify: soma minutos por artista e ignora pulos < 30s", () => {
    const r = parseTasteFiles("spotify", [{
      name: "Spotify Account Data/StreamingHistory_music_0.json",
      text: j([
        { artistName: "Anavitória", trackName: "Trevo", msPlayed: 240000 },
        { artistName: "Anavitória", trackName: "Ai, Amor", msPlayed: 180000 },
        { artistName: "Djavan", trackName: "Oceano", msPlayed: 120000 },
        { artistName: "Skip", trackName: "x", msPlayed: 5000 },
      ]),
    }]);
    const artists = r.items.filter((i) => i.kind === "artist");
    expect(artists.map((a) => a.label)).toEqual(["Anavitória", "Djavan"]);
    expect(artists[0].weight).toBe(7);
    expect(r.recognized).toHaveLength(1);
  });

  it("Spotify: aceita histórico estendido", () => {
    const r = parseTasteFiles("spotify", [{
      name: "Streaming_History_Audio_2024.json",
      text: j([{ master_metadata_album_artist_name: "Linkin Park", master_metadata_track_name: "Numb", ms_played: 90000 }]),
    }]);
    expect(r.items[0]).toMatchObject({ kind: "artist", label: "Linkin Park" });
  });

  it("YouTube: canais do histórico + inscrições, pulando anúncios", () => {
    const r = parseTasteFiles("youtube", [
      { name: "watch-history.json", text: j([
        { header: "YouTube", title: "Assistiu a Receita de bolo de cenoura", subtitles: [{ name: "Ana Maria Brogui" }] },
        { header: "YouTube", title: "Watched Minecraft speedrun", subtitles: [{ name: "Dream" }] },
        { header: "YouTube", title: "Watched Ad", details: [{ name: "From Google Ads" }], subtitles: [{ name: "Anunciante" }] },
      ]) },
      { name: "inscrições.csv", text: "ID do canal,URL do canal,Título do canal\nUC1,http://x,Manual do Mundo\n" },
    ]);
    const ch = r.items.filter((i) => i.kind === "channel").map((i) => i.label);
    expect(ch[0]).toBe("Manual do Mundo");
    expect(ch).toContain("Dream");
    expect(ch).not.toContain("Anunciante");
    expect(r.items.some((i) => i.kind === "topic" && i.label === "receita")).toBe(true);
  });

  it("Google: guarda só palavras-chave das buscas, nunca links visitados", () => {
    const r = parseTasteFiles("google", [{ name: "MinhaAtividade.json", text: j([
      { header: "Pesquisa", title: "Pesquisou por treino de pernas em casa" },
      { header: "Pesquisa", title: "Searched for treino hiit" },
      { header: "Pesquisa", title: "Visitou https://banco.com/extrato" },
    ]) }]);
    const labels = r.items.map((i) => i.label);
    expect(labels[0]).toBe("treino");
    expect(labels.join(" ")).not.toContain("banco");
    expect(r.items.every((i) => i.kind === "topic")).toBe(true);
  });

  it("Instagram: seguindo, curtidas, salvos e tópicos (corrige acentos)", () => {
    const r = parseTasteFiles("instagram", [
      { name: "connections/followers_and_following/following.json", text: j({ relationships_following: [{ title: "nasa", string_list_data: [{ href: "https://www.instagram.com/nasa" }] }] }) },
      { name: "liked_posts.json", text: j({ likes_media_likes: [{ title: "nasa" }, { title: "tastemade" }] }) },
      { name: "your_topics.json", text: j({ topics_your_topics: [{ string_map_data: { Name: { value: "CiÃªncia" } } }] }) },
      { name: "random.json", text: "{}" },
    ]);
    expect(r.items[0]).toMatchObject({ kind: "account", label: "nasa", weight: 3 });
    expect(r.items.some((i) => i.kind === "topic" && i.label === "Ciência")).toBe(true);
    expect(r.ignored).toEqual(["random.json"]);
  });

  it("fixMojibake não estraga texto normal", () => {
    expect(fixMojibake("São Paulo")).toBe("São Paulo");
    expect(fixMojibake("SÃ£o Paulo")).toBe("São Paulo");
  });
});

describe("buildTasteThemes", () => {
  it("cruza fontes com peso igual por fonte e gera resumo", () => {
    const themes = buildTasteThemes({
      spotify: [{ kind: "artist", label: "Djavan", weight: 9000 }],
      youtube: [
        { kind: "topic", label: "receita", weight: 5 },
        { kind: "topic", label: "minecraft", weight: 5 },
      ],
    });
    expect(themes[0]).toMatchObject({ id: "musica", score: 100 });
    expect(themes.map((t) => t.id)).toEqual(expect.arrayContaining(["culinaria", "games"]));
    const s = tasteSummary(themes, { spotify: [{ kind: "artist", label: "Djavan", weight: 1 }] });
    expect(s).toContain("ouve Djavan");
  });

  it("sem dados → sem temas e resumo vazio", () => {
    expect(buildTasteThemes({})).toEqual([]);
    expect(tasteSummary([], {})).toBe("");
  });
});

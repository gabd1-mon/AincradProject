import { describe, expect, it } from "vitest";
import { montarPost, publicarNoBuffer, urlPublica, API_BUFFER } from "../src/uploads/buffer.ts";

const CANAL = "6b073f4f8541f09ecba2f0b8";
const VIDEO = "https://exemplo.com/videos/cafe.mp4";

describe("conector Buffer", () => {
  it("aceita só endereço público para o vídeo", () => {
    expect(urlPublica(VIDEO)).toBe(VIDEO);
    for (const ruim of ["C:\\videos\\cafe.mp4", "http://localhost:4777/x.mp4", "http://127.0.0.1/x.mp4", "http://192.168.0.5/x.mp4", "file:///C:/x.mp4", "não é link"]) {
      expect(() => urlPublica(ruim)).toThrow();
    }
  });

  it("monta o post de YouTube como Short (vertical) e como vídeo longo (horizontal)", () => {
    const curto = montarPost({ canal: CANAL, servico: "youtube", videoUrl: VIDEO, texto: "Descrição", titulo: "Título" });
    expect(curto.metadata).toEqual({ youtube: { type: "short", title: "Título", categoryId: "22" } });
    expect(curto.assets).toEqual([{ video: { url: VIDEO } }]);
    expect(curto.schedulingType).toBe("automatic");
    expect(curto.mode).toBe("addToQueue");
    const longo = montarPost({ canal: CANAL, servico: "youtube", videoUrl: VIDEO, texto: "x", formato: "horizontal" });
    expect((longo.metadata as any).youtube.type).toBe("regularVideo");
  });

  it("monta Reels no Instagram e vídeo no TikTok", () => {
    const ig = montarPost({ canal: CANAL, servico: "instagram", videoUrl: VIDEO, texto: "legenda" });
    expect(ig.metadata).toEqual({ instagram: { type: "reel", shouldShareToFeed: true } });
    const tt = montarPost({ canal: CANAL, servico: "tiktok", videoUrl: VIDEO, texto: "legenda", titulo: "t" });
    expect(tt.metadata).toEqual({ tiktok: { title: "t" } });
  });

  it("recusa id de canal inválido e agendamento sem data", () => {
    expect(() => montarPost({ canal: "123", servico: "tiktok", videoUrl: VIDEO, texto: "x" })).toThrow(/canal/);
    expect(() => montarPost({ canal: CANAL, servico: "tiktok", videoUrl: VIDEO, texto: "x", modo: "customScheduled" })).toThrow(/data/);
  });

  it("envia o createPost com o token e devolve o id do post", async () => {
    let chamada: { url: string; init: RequestInit } | null = null;
    const falso = (async (url: string, init: RequestInit) => {
      chamada = { url, init };
      return new Response(JSON.stringify({ data: { createPost: { post: { id: "p1", status: "buffer" } } } }), { status: 200 });
    }) as typeof fetch;
    const r = await publicarNoBuffer({ canal: CANAL, servico: "tiktok", videoUrl: VIDEO, texto: "x" }, "TOKEN_TESTE", falso);
    expect(r).toEqual({ id: "p1", status: "buffer" });
    expect(chamada!.url).toBe(API_BUFFER);
    expect((chamada!.init.headers as Record<string, string>).authorization).toBe("Bearer TOKEN_TESTE");
  });

  it("mostra a mensagem de erro do Buffer", async () => {
    const falso = (async () => new Response(JSON.stringify({ data: { createPost: { message: "limite de posts atingido" } } }), { status: 200 })) as typeof fetch;
    await expect(publicarNoBuffer({ canal: CANAL, servico: "tiktok", videoUrl: VIDEO, texto: "x" }, "T", falso)).rejects.toThrow("limite de posts atingido");
  });

  it("não envia nada sem token", async () => {
    await expect(publicarNoBuffer({ canal: CANAL, servico: "tiktok", videoUrl: VIDEO, texto: "x" }, null)).rejects.toThrow(/token/);
  });
});

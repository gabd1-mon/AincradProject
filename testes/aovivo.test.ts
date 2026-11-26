import { describe, expect, it } from "vitest";
import { filtrarMomentos, frases } from "../src/aovivo/agente.ts";
import { horarios } from "../src/cortes/postar.ts";
import { pronto } from "../src/uploads/rotas.ts";

describe("agente ao vivo", () => {
  it("só vira corte o momento forte, completo, sem repetir trecho, e cada um mantém o próprio título", () => {
    const ms = [
      { de: 10, ate: 28, forca: 5, titulo: "fraco" },
      { de: 30, ate: 99, forca: 6, titulo: "placa" },
      { de: 150, ate: 180, forca: 8, titulo: "fã" },
      { de: 160, ate: 190, forca: 7, titulo: "repetido" },
      { de: 290, ate: 330, forca: 9, titulo: "ainda falando" },
    ];
    const r = filtrarMomentos(ms, [], { forca: 6, ateOnde: 300 });
    expect(r.map((x) => x.titulo)).toEqual(["placa", "fã"]);
  });
  it("duração automática: um momento de 9 s também vale", () => {
    expect(filtrarMomentos([{ de: 10, ate: 19, forca: 7 }], [], { forca: 6, ateOnde: 100 })).toHaveLength(1);
  });
  it("não repete o que já virou corte", () => {
    expect(filtrarMomentos([{ de: 30, ate: 60, forca: 9 }], [{ de: 28, ate: 58 }], { forca: 6, ateOnde: 100 })).toHaveLength(0);
  });
  it("frases quebram na pausa", () => {
    const ps = ["oi", "chat", "beleza", "vamos"].map((palavra, i) => ({ palavra, inicio: i < 2 ? i : i + 3, fim: (i < 2 ? i : i + 3) + 0.4, confianca: 1 }));
    expect(frases(ps).map((f) => f.texto)).toEqual(["oi chat", "beleza vamos"]);
  });
});

describe("postar no YouTube", () => {
  const agora = new Date(2026, 10, 18, 9, 0);
  it("espalha os vídeos pelo dia e pula os horários ocupados", () => {
    const h = horarios(4, 3, "10:00", "22:00", [+new Date(2026, 10, 18, 16, 0)], agora);
    expect(h.map((d) => `${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`)).toEqual(["18 10:00", "18 22:00", "19 10:00", "19 16:00"]);
  });
  it("nunca agenda em cima da hora", () => {
    expect(+horarios(1, 1, "09:05", "09:05", [], agora)[0]).toBeGreaterThan(+agora + 86400_000 - 3600_000);
  });
  it("agendado no YouTube só sobe na véspera (não estoura a cota diária)", () => {
    const i = (h: number) => ({ estado: "esperando", naRede: true, quando: new Date(Date.now() + h * 3600_000).toISOString() } as any);
    expect(pronto(i(10))).toBe(true);
    expect(pronto(i(30))).toBe(false);
  });
});

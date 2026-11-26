import { describe, expect, it } from "vitest";
import { legendaInstagram } from "../src/cortes/postar.ts";

describe("legenda do Instagram a partir do texto do Short", () => {
  it("título na primeira linha, sem #shorts, com hashtags de reels", () => {
    const l = legendaInstagram({ titulo: "Parecia um filme… até a gangue chegar #shorts", descricao: "Ele elogiou os gráficos e a gangue apareceu.\nSe inscreve no canal!\n#shorts #gta6 #vicecity", tags: ["gta 6"] });
    expect(l.split("\n")[0]).toBe("Parecia um filme… até a gangue chegar");
    expect(l).toContain("#reels #gta6 #vicecity");
    expect(l).not.toMatch(/#shorts/i);
    expect(l).toContain("segue no canal");
  });
  it("completa até 3 hashtags com as tags, sem acento nem espaço", () => {
    const l = legendaInstagram({ titulo: "T", descricao: "Contexto. #reels", tags: ["Ação GTA", "vice city", "outra"] });
    expect(l).toBe("T\n\nContexto. #reels #acaogta #vicecity");
  });
  it("cabe no limite do Instagram", () => {
    expect(legendaInstagram({ titulo: "t", descricao: "x".repeat(5000), tags: [] }).length).toBeLessThanOrEqual(2200);
  });
});

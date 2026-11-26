// Transcrição de verdade, com texto conhecido: a voz "Maria" (que já vem no Windows em português) lê um texto
// e o Whisper tem que devolver o mesmo texto. Só roda no Windows com a voz instalada e o ajudante Python pronto.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { palavrasDe, taxaDeErro, transcrever } from "../src/fala/transcrever.ts";
import { PASTA } from "./videos.ts";

const TEXTO =
  "Em 2022, o Japão chocou o mundo. Venceu a Alemanha e a Espanha na mesma Copa. Mas ninguém viu o plano que estava por trás disso. Um plano de 50 anos, escrito em 1992. E o objetivo é um só: ganhar a Copa do Mundo até 2050.";

const temVoz =
  process.platform === "win32" &&
  existsSync(join(import.meta.dirname, "..", "ajudantes-py", ".venv")) &&
  spawnSync("powershell.exe", ["-NoProfile", "-Command", "Add-Type -A System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices().VoiceInfo.Culture.Name -contains 'pt-BR'"], { encoding: "utf8" })
    .stdout?.trim() === "True";

describe.skipIf(!temVoz)("transcrição (Whisper local)", () => {
  it("devolve o texto lido com no máximo 10% de erro e o tempo de cada palavra em ordem", async () => {
    const wav = join(PASTA, "narracao_maria.wav");
    if (!existsSync(wav)) {
      const ps = `Add-Type -A System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice(($s.GetInstalledVoices().VoiceInfo | ? { $_.Culture.Name -eq 'pt-BR' } | select -First 1).Name); $s.SetOutputToWaveFile('${wav}'); $s.Speak('${TEXTO}'); $s.Dispose()`;
      spawnSync("powershell.exe", ["-NoProfile", "-Command", ps]);
    }
    const t = await transcrever(wav, join(PASTA, "narracao_maria.json"));
    const texto = t.segmentos.map((s) => s.texto).join(" ");
    expect(taxaDeErro(TEXTO, texto)).toBeLessThanOrEqual(0.1);
    const ps = palavrasDe(t);
    for (let i = 1; i < ps.length; i++) expect(ps[i].inicio).toBeGreaterThanOrEqual(ps[i - 1].inicio);
    expect(ps[ps.length - 1].fim).toBeLessThanOrEqual(t.duracao_s + 0.1);
    // de novo o mesmo arquivo: usa a transcrição guardada
    const inicio = Date.now();
    await transcrever(wav, join(PASTA, "narracao_maria.json"));
    expect(Date.now() - inicio).toBeLessThan(2000);
  }, 600_000);
});

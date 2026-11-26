"""Acha a fala em inglês dentro de um áudio (ex.: o jogo falando em inglês no meio da live em português).

Separa os trechos com voz (VAD), pergunta ao Whisper o idioma de cada um e transcreve em inglês só os que são inglês.
Saída (JSON): {"trechos": [{"inicio": s, "fim": s, "texto": "..."}]}
"""
import argparse
import json
import sys

from faster_whisper import WhisperModel
from faster_whisper.vad import VadOptions, get_speech_timestamps

from transcrever import ler_audio  # lê pelo ffmpeg (o leitor do faster-whisper quebra entre versões)

TAXA = 16000


def main():
    p = argparse.ArgumentParser()
    p.add_argument("arquivo")
    p.add_argument("saida")
    p.add_argument("--modelo", default="large-v3-turbo")
    p.add_argument("--dispositivo", default="auto", choices=["auto", "cuda", "cpu"])
    a = p.parse_args()

    audio = ler_audio(a.arquivo)
    # trechos com voz, juntando os que têm pausa curta (uma fala do personagem fica inteira)
    vozes = get_speech_timestamps(audio, VadOptions(min_silence_duration_ms=600, speech_pad_ms=200))
    juntos = []
    for v in vozes:
        if juntos and v["start"] - juntos[-1]["end"] < 0.8 * TAXA and v["end"] - juntos[-1]["start"] < 20 * TAXA:
            juntos[-1]["end"] = v["end"]
        else:
            juntos.append(dict(v))
    juntos = [v for v in juntos if v["end"] - v["start"] >= 1.0 * TAXA]

    tentativas = [("cuda", "int8_float16"), ("cpu", "int8")] if a.dispositivo == "auto" else (
        [("cuda", "int8_float16")] if a.dispositivo == "cuda" else [("cpu", "int8")]
    )
    ultimo = None
    for dispositivo, tipo in tentativas:
        try:
            modelo = WhisperModel(a.modelo, device=dispositivo, compute_type=tipo)
            trechos = []
            for v in juntos:
                pedaco = audio[v["start"]:v["end"]]
                idioma, prob, _ = modelo.detect_language(pedaco)
                if idioma != "en" or prob < 0.6:
                    continue
                segs, _ = modelo.transcribe(pedaco, language="en", vad_filter=False, beam_size=5, condition_on_previous_text=False)
                for s in segs:
                    t = s.text.strip()
                    if t and s.no_speech_prob < 0.6:
                        trechos.append({"inicio": round(v["start"] / TAXA + s.start, 2), "fim": round(v["start"] / TAXA + s.end, 2), "texto": t})
            with open(a.saida, "w", encoding="utf-8") as f:
                json.dump({"trechos": trechos, "dispositivo": dispositivo}, f, ensure_ascii=False)
            return
        except Exception as e:  # sem placa de vídeo: tenta no processador
            ultimo = e
    print(f"não consegui achar a fala em inglês: {ultimo}", file=sys.stderr)
    sys.exit(1)


if __name__ == "__main__":
    main()

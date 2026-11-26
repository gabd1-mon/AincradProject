"""Transcreve um áudio (ou vídeo) com faster-whisper e grava JSON com o tempo de cada palavra.

uso: uv run --directory ajudantes-py python transcrever.py <arquivo> <saida.json>
        [--modelo large-v3-turbo] [--idioma pt] [--dispositivo auto|cuda|cpu] [--prompt "nomes, marcas"]

Tenta a placa de vídeo (CUDA) e, se não der, usa o processador. Os modelos ficam em HF_HOME.
"""

import argparse
import importlib.util
import json
import os
import sys
import time


def preparar_cuda() -> None:
    """Mostra ao Windows onde estão as DLLs do CUDA que vieram pelo pip (nvidia-cublas, nvidia-cudnn)."""
    for pacote in ("nvidia.cublas", "nvidia.cudnn"):
        try:
            spec = importlib.util.find_spec(pacote)
        except ModuleNotFoundError:
            continue
        for local in (spec.submodule_search_locations or []) if spec else []:
            pasta = os.path.join(local, "bin")
            if os.path.isdir(pasta):
                if hasattr(os, "add_dll_directory"):
                    os.add_dll_directory(pasta)
                os.environ["PATH"] = pasta + os.pathsep + os.environ.get("PATH", "")


def ler_audio(arquivo: str):
    """Áudio em 16 kHz mono float32, lido pelo ffmpeg (o leitor do próprio faster-whisper, PyAV, quebra
    entre versões). FFMPEG no ambiente diz qual ffmpeg usar."""
    import subprocess

    import numpy as np

    ffmpeg = os.environ.get("FFMPEG", "ffmpeg")
    r = subprocess.run(
        [ffmpeg, "-v", "error", "-nostdin", "-i", arquivo, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(r.stdout, dtype=np.float32)


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("arquivo")
    p.add_argument("saida")
    p.add_argument("--modelo", default="large-v3-turbo")
    p.add_argument("--idioma", default="pt")
    p.add_argument("--dispositivo", default="auto", choices=["auto", "cuda", "cpu"])
    p.add_argument("--prompt", default=None)
    a = p.parse_args()

    preparar_cuda()
    from faster_whisper import WhisperModel

    tentativas = [("cuda", "int8_float16"), ("cpu", "int8")] if a.dispositivo == "auto" else (
        [("cuda", "int8_float16")] if a.dispositivo == "cuda" else [("cpu", "int8")]
    )
    inicio = time.time()
    audio = ler_audio(a.arquivo)
    ultimo_erro = None
    for dispositivo, tipo in tentativas:
        try:
            modelo = WhisperModel(a.modelo, device=dispositivo, compute_type=tipo)
            trechos, info = modelo.transcribe(
                audio,
                language=a.idioma,
                word_timestamps=True,
                vad_filter=True,
                beam_size=5,
                initial_prompt=a.prompt,
            )
            segmentos = []
            for s in trechos:  # a transcrição só acontece aqui (gerador)
                segmentos.append({
                    "inicio": round(s.start, 3),
                    "fim": round(s.end, 3),
                    "texto": s.text.strip(),
                    "palavras": [
                        {"palavra": w.word.strip(), "inicio": round(w.start, 3), "fim": round(w.end, 3), "confianca": round(w.probability, 3)}
                        for w in (s.words or [])
                    ],
                })
            break
        except Exception as e:  # sem CUDA, sem cuDNN, sem memória na placa: tenta o próximo
            ultimo_erro = e
            print(f"[transcrever] {dispositivo} não deu: {e}", file=sys.stderr)
    else:
        raise SystemExit(f"não consegui transcrever: {ultimo_erro}")

    resultado = {
        "modelo": a.modelo,
        "dispositivo": dispositivo,
        "idioma": info.language,
        "duracao_s": round(info.duration, 3),
        "segundos_gastos": round(time.time() - inicio, 1),
        "segmentos": segmentos,
    }
    with open(a.saida, "w", encoding="utf-8") as f:
        json.dump(resultado, f, ensure_ascii=False, indent=1)
    print(json.dumps({"dispositivo": dispositivo, "segundos_gastos": resultado["segundos_gastos"], "palavras": sum(len(s["palavras"]) for s in segmentos)}))


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Génère les pistes audio du mode détente avec une voix de synthèse neuronale (Kokoro, voix française
« ff_siwis »), hors ligne, une fois pour toutes. Les fichiers Ogg/Opus (mono, 24 kbit/s) sont commités
dans assets/meditation/ ; l'appli les joue à la place de la voix du téléphone.

Prérequis (une fois) :
  python3 -m venv /tmp/pv && /tmp/pv/bin/pip install kokoro-onnx soundfile
  modèle : https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
           (kokoro-v1.0.onnx et voices-v1.0.bin)
Usage :
  node --experimental-strip-types --import ./scripts/ts-resolve.mjs scripts/meditation-phrases.ts > /tmp/phrases.json
  /tmp/pv/bin/python scripts/generate-meditation-audio.py /tmp/phrases.json /chemin/kokoro-v1.0.onnx /chemin/voices-v1.0.bin
Seules les phrases nouvelles sont synthétisées ; les fichiers qui ne servent plus sont supprimés.
"""
import hashlib, json, os, subprocess, sys, tempfile

VOICE = "ff_siwis"
SPEED = 0.76  # débit posé de guide de méditation (~13 caractères/s)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "meditation")
INDEX = os.path.join(ROOT, "src", "meditation", "audioIndex.ts")
FILES = os.path.join(ROOT, "src", "meditation", "audioFiles.ts")


def key(text: str) -> str:
    return hashlib.sha1(f"{VOICE}|{SPEED}|{text}".encode()).hexdigest()[:12]


def main():
    phrases_path, model, voices = sys.argv[1:4]
    phrases = json.load(open(phrases_path, encoding="utf-8"))
    os.makedirs(OUT, exist_ok=True)
    import soundfile as sf
    from kokoro_onnx import Kokoro

    k = Kokoro(model, voices)
    index = {}
    for i, text in enumerate(phrases):
        name = key(text)
        path = os.path.join(OUT, name + ".ogg")
        if not os.path.exists(path):
            samples, sr = k.create(text, voice=VOICE, speed=SPEED, lang="fr-fr")
            with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
                sf.write(tmp.name, samples, sr)
                subprocess.run(
                    ["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name,
                     # léger fondu pour éviter les clics, puis Opus voix 24 kbit/s
                     "-af", "afade=t=in:d=0.02,areverse,afade=t=in:d=0.05,areverse",
                     "-ac", "1", "-c:a", "libopus", "-b:a", "24k", "-application", "voip", path],
                    check=True,
                )
            print(f"[{i + 1}/{len(phrases)}] {text}", flush=True)
        dur = float(subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
            capture_output=True, text=True, check=True).stdout.strip())
        index[text] = {"file": name, "seconds": round(dur, 2)}
    # Ménage : fichiers qui ne correspondent plus à aucune phrase.
    keep = {v["file"] + ".ogg" for v in index.values()}
    for f in os.listdir(OUT):
        if f.endswith(".ogg") and f not in keep:
            os.remove(os.path.join(OUT, f))
    with open(INDEX, "w", encoding="utf-8") as fh:
        fh.write("// Généré par scripts/generate-meditation-audio.py : ne pas modifier à la main.\n")
        fh.write("/** Phrase → piste audio pré-enregistrée (voix neuronale) et sa durée réelle en secondes. */\n")
        fh.write("export const AUDIO_INDEX: Record<string, { file: string; seconds: number }> = {\n")
        for text, v in sorted(index.items()):
            fh.write(f"  {json.dumps(text, ensure_ascii=False)}: {{ file: '{v['file']}', seconds: {v['seconds']} }},\n")
        fh.write("};\n")
    names = sorted(keep)
    with open(FILES, "w", encoding="utf-8") as fh:
        fh.write("// Généré par scripts/generate-meditation-audio.py : ne pas modifier à la main.\n")
        fh.write("/* eslint-disable */\n")
        fh.write("export const AUDIO_FILES: Record<string, number> = {\n")
        for f in names:
            fh.write(f"  '{f[:-4]}': require('../../assets/meditation/{f}'),\n")
        fh.write("};\n")
    total = sum(v["seconds"] for v in index.values())
    size = sum(os.path.getsize(os.path.join(OUT, f)) for f in names)
    print(f"{len(names)} pistes, {total / 60:.1f} min, {size / 1e6:.2f} Mo")


if __name__ == "__main__":
    main()

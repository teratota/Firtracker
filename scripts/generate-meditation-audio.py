#!/usr/bin/env python3
"""
Génère les pistes audio du mode détente, une fois pour toutes, hors ligne.

Voix : VoxCPM2 (OpenBMB, licence Apache-2.0). Le timbre est une voix de synthèse originale, créée
à partir d'une simple description (homme mûr, voix grave et chaude) : scripts/meditation-voice-ref.flac.
Ce n'est la voix de personne. La même référence sert à toutes les phrases pour garder une voix unique.
Chaque piste est vérifiée par transcription (faster-whisper) et par sa hauteur et son débit : en cas d'écart, on
régénère avec une autre graine et on garde la meilleure prise.
Sortie : Ogg/Opus mono 32 kbit/s dans assets/meditation/.

Prérequis (une fois) :
  python3 -m venv /tmp/vx
  /tmp/vx/bin/pip install --index-url https://download.pytorch.org/whl/cpu torch==2.9.1 torchaudio==2.9.1
  /tmp/vx/bin/pip install voxcpm soundfile librosa faster-whisper
Usage :
  node --experimental-strip-types --import ./scripts/ts-resolve.mjs scripts/meditation-phrases.ts > /tmp/phrases.json
  /tmp/vx/bin/python scripts/generate-meditation-audio.py /tmp/phrases.json [--max-seconds 540]
Seules les phrases nouvelles sont générées (compter 20 à 30 s par phrase sur processeur). Avec
--max-seconds, le script s'arrête proprement ; le relancer reprend où il en était. L'index n'est écrit
et les anciennes pistes ne sont supprimées qu'une fois toutes les phrases prêtes.
"""
import argparse, difflib, hashlib, json, os, re, subprocess, tempfile, time, unicodedata

ENGINE = "voxcpm2-homme-grave-1"
STYLE = "slow, calm, soft, soothing"
SEEDS = [1, 2, 3, 4]
MIN_MATCH = 0.88
MAX_RATE = 16.0  # caractères par seconde : au-delà, le ton paraît pressé (phrases de plus de 15 caractères)
PITCH_RANGE = (62, 118)  # Hz : hauteur médiane attendue pour cette voix
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(ROOT, "scripts", "meditation-voice-ref.flac")
OUT = os.path.join(ROOT, "assets", "meditation")
INDEX = os.path.join(ROOT, "src", "meditation", "audioIndex.ts")
FILES = os.path.join(ROOT, "src", "meditation", "audioFiles.ts")
SPEECH_DB = -20.0  # niveau de la voix (RMS des passages parlés), identique pour toutes les pistes
PEAK = 0.8


def key(text: str) -> str:
    return hashlib.sha1(f"{ENGINE}|{STYLE}|{text}".encode()).hexdigest()[:12]


def track(text: str) -> str:
    return os.path.join(OUT, key(text) + ".ogg")


def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def master(wav, sr: int):
    """Coupe les silences de début et de fin, égalise le volume et ajoute des fondus contre les clics."""
    import numpy as np

    x = np.asarray(wav, dtype=np.float64)
    hop = int(sr * 0.02)
    rms = np.sqrt(np.mean(x[: len(x) // hop * hop].reshape(-1, hop) ** 2, axis=1))
    loud = np.flatnonzero(rms > max(rms.max() * 0.01, 10 ** (-55 / 20)))
    x = x[max(0, loud[0] * hop - int(sr * 0.05)) : (loud[-1] + 1) * hop + int(sr * 0.2)]
    speech = np.sqrt(np.mean(rms[rms > rms.max() * 0.1] ** 2))
    x = x * min(10 ** (SPEECH_DB / 20) / speech, PEAK / np.abs(x).max())
    fade_in, fade_out = int(sr * 0.02), int(sr * 0.08)
    x[:fade_in] *= np.linspace(0, 1, fade_in)
    x[-fade_out:] *= np.linspace(1, 0, fade_out)
    return x


def generate(todo: list[str], deadline: float) -> None:
    import librosa, numpy as np, soundfile as sf, torch
    from faster_whisper import WhisperModel
    from voxcpm import VoxCPM

    tts = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False, optimize=False)
    sr = tts.tts_model.sample_rate
    asr = WhisperModel("small", device="cpu", compute_type="int8")

    def score(wav, text: str) -> tuple[float, str]:
        a = librosa.resample(np.asarray(wav, dtype=np.float32), orig_sr=sr, target_sr=16000)
        segs, _ = asr.transcribe(a, language="fr", beam_size=5)
        heard = " ".join(s.text for s in segs)
        value = difflib.SequenceMatcher(None, norm(text), norm(heard)).ratio()
        f0, _, _ = librosa.pyin(a, fmin=50, fmax=350, sr=16000)
        pitch = float(np.nanmedian(f0)) if np.any(~np.isnan(f0)) else 0.0
        if not PITCH_RANGE[0] <= pitch <= PITCH_RANGE[1]:
            value -= 0.3
        if len(a) / 16000 > 3 + len(text) / 6:  # trop long : souffle ou répétition parasite
            value -= 0.3
        rate = len(text) / (len(master(wav, sr)) / sr)
        if len(text) > 15 and rate > MAX_RATE:
            value -= 0.13 + (rate - MAX_RATE) * 0.02
        return value, f"{rate:.0f} car./s, {pitch:.0f} Hz, entendu : {heard.strip()}"

    for i, text in enumerate(todo):
        if time.time() > deadline:
            return
        best = (-9.0, None, "")
        for seed in SEEDS:
            torch.manual_seed(seed)
            wav = tts.generate(text=f"({STYLE}){text}", reference_wav_path=REF, cfg_value=2.0, inference_timesteps=10)
            value, note = score(wav, text)
            if value > best[0]:
                best = (value, wav, note)
            if value >= MIN_MATCH:
                break
        with tempfile.TemporaryDirectory() as tmp:
            src, part = os.path.join(tmp, "a.wav"), os.path.join(tmp, "a.ogg")
            sf.write(src, master(best[1], sr), sr)
            subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", src, "-ar", "48000",
                            "-ac", "1", "-c:a", "libopus", "-b:a", "32k", part], check=True, timeout=60)
            with open(part, "rb") as a, open(track(text), "wb") as b:
                b.write(a.read())
        flag = "ok" if best[0] >= MIN_MATCH else "À VÉRIFIER"
        print(f"[{i + 1}/{len(todo)}] {flag} {best[0]:.2f} {text} ({best[2]})", flush=True)


def write_index(phrases: list[str]) -> None:
    index = {}
    for text in phrases:
        dur = float(subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", track(text)],
            capture_output=True, text=True, check=True).stdout.strip())
        index[text] = {"file": key(text), "seconds": round(dur, 2)}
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("phrases")
    ap.add_argument("--max-seconds", type=float, default=float("inf"))
    args = ap.parse_args()
    deadline = time.time() + args.max_seconds
    with open(args.phrases, encoding="utf-8") as fh:
        phrases = json.load(fh)
    os.makedirs(OUT, exist_ok=True)
    todo = [t for t in phrases if not os.path.exists(track(t))]
    if todo:
        generate(todo, deadline)
    left = sum(not os.path.exists(track(t)) for t in phrases)
    if left:
        print(f"Il reste {left} phrase(s) : relancer le script.")
    else:
        write_index(phrases)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Ambiances sonores du mode détente, synthétisées (aucun enregistrement tiers) : vagues, pluie douce et
nappe. Boucles de 60 s sans raccord audible (fondu enchaîné fin → début), Ogg/Opus mono 32 kbit/s
dans assets/meditation/ambience/. Usage : python3 scripts/generate-ambiences.py (numpy + ffmpeg).
"""
import os, subprocess, tempfile, wave
import numpy as np

SR = 48000
LEN = 60.0
XF = 4.0  # fondu de bouclage
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "meditation", "ambience")
rng = np.random.default_rng(7)


def lp(x, fc):
    # filtre passe-bas par FFT (rapide), pente douce
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (f / fc) ** 4)
    return np.fft.irfft(X, len(x))


def hp(x, fc):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** 4)
    return np.fft.irfft(X, len(x))


def pink(n):
    X = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    X /= np.sqrt(np.maximum(f, 20))
    return np.fft.irfft(X, n)


def loop(x):
    n, k = int(LEN * SR), int(XF * SR)
    x = x[: n + k]
    ramp = np.linspace(0, 1, k)
    out = x[:n].copy()
    out[:k] = out[:k] * ramp + x[n:n + k] * (1 - ramp)
    return out


def norm(x, peak=0.6):
    return x / np.max(np.abs(x)) * peak


def waves():
    n = int((LEN + XF) * SR)
    t = np.arange(n) / SR
    env = np.zeros(n)
    start = 0.0
    while start < LEN + XF:
        period = rng.uniform(7, 11)
        # houle : montée lente, ressac plus rapide
        k = (t - start) / period
        m = (k >= 0) & (k < 1)
        env[m] += np.sin(np.pi * k[m] ** 0.6) ** 2 * rng.uniform(0.6, 1.0)
        start += period * rng.uniform(0.75, 0.95)
    body = lp(pink(n), 900) * (0.25 + env)
    foam = hp(lp(rng.standard_normal(n), 5000), 1500) * env ** 2 * 0.15
    return norm(lp(body + foam, 4000))


def rain():
    n = int((LEN + XF) * SR)
    bed = hp(lp(pink(n), 6000), 400) * 0.6
    drops = np.zeros(n)
    for _ in range(int(LEN * 25)):
        i = rng.integers(0, n - 2000)
        L = rng.integers(200, 1200)
        d = rng.standard_normal(L) * np.exp(-np.linspace(0, 8, L)) * rng.uniform(0.05, 0.3)
        drops[i:i + L] += d
    drops = hp(lp(drops, 7000), 1200)
    return norm(bed + drops * 2)


def pad():
    n = int((LEN + XF) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    # ré majeur ouvert : ré, la, ré, fa#, la (douces, légèrement désaccordées)
    for f0, amp in [(73.42, 1.0), (110.0, 0.7), (146.83, 0.6), (185.0, 0.35), (220.0, 0.3)]:
        for det in (-0.12, 0.0, 0.13):
            lfo = 0.5 + 0.5 * np.sin(2 * np.pi * rng.uniform(0.03, 0.08) * t + rng.uniform(0, 6.28))
            ph = 2 * np.pi * (f0 + det) * t
            out += amp * lfo * (np.sin(ph) + 0.25 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph))
    air = lp(pink(n), 2500) * 0.08
    return norm(lp(out, 1800) + air)


def save(name, x):
    os.makedirs(OUT, exist_ok=True)
    x = loop(x)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        with wave.open(tmp.name, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name, "-af", "loudnorm=I=-24:TP=-3",
                        "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", os.path.join(OUT, name + ".ogg")], check=True)
        os.remove(tmp.name)
    print(name, os.path.getsize(os.path.join(OUT, name + ".ogg")) // 1024, "Ko")


if __name__ == "__main__":
    save("vagues", waves())
    save("pluie", rain())
    save("nappe", pad())

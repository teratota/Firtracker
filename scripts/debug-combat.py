#!/usr/bin/env python3
"""Diagnostic temporaire : ouvre le combat réel sur l'émulateur et enregistre logcat + captures."""
import os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

APK, OUT = sys.argv[1], sys.argv[2]
PKG = 'com.fittracker.app'
os.makedirs(OUT, exist_ok=True)


def adb(*a, check=False):
    return subprocess.run(['adb', *a], capture_output=True, text=True, errors='replace', timeout=120).stdout


def nodes():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    x = adb('shell', 'cat', '/sdcard/ui.xml')
    try:
        root = ET.fromstring(x[x.index('<?xml'):])
    except Exception:
        return []
    out = []
    for n in root.iter('node'):
        lab = ((n.get('text') or '') + ' ' + (n.get('content-desc') or '')).strip()
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds', ''))
        if m and lab:
            x1, y1, x2, y2 = map(int, m.groups())
            out.append((lab, (x1 + x2) // 2, (y1 + y2) // 2))
    return out


def dismiss():
    for _ in range(3):
        ns = nodes()
        w = [n for n in ns if re.match(r'^(Wait|Attendre|OK|Allow|Autoriser|While using the app)', n[0])]
        if not w:
            return
        adb('shell', 'input', 'tap', str(w[0][1]), str(w[0][2]))
        time.sleep(2)


def tap(pat, scroll=6):
    rx = re.compile(pat, re.I)
    for i in range(scroll + 1):
        dismiss()
        hits = [n for n in nodes() if rx.search(n[0])]
        if hits:
            adb('shell', 'input', 'tap', str(hits[0][1]), str(hits[0][2]))
            time.sleep(2)
            return True
        adb('shell', 'input', 'swipe', '540', '1800', '540', '900', '400')
        time.sleep(1)
    print('introuvable', pat, [n[0] for n in nodes()][:40], flush=True)
    return False


def shot(name):
    data = subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=60).stdout
    open(os.path.join(OUT, name + '.png'), 'wb').write(data)


pkg = adb('shell', 'pm', 'list', 'packages')
adb('install', '-r', '-g', APK)
pkgs = [l for l in adb('shell', 'pm', 'list', 'packages').splitlines() if 'fit' in l.lower()]
print('paquets', pkgs, flush=True)
if pkgs:
    PKG = pkgs[0].split(':', 1)[1].strip()
adb('logcat', '-c')
adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1')
time.sleep(40)
dismiss()
shot('01-demarrage')
tap(r'^Séances(\s|,|$)', scroll=0)
time.sleep(2)
tap('Coach sac de frappe|Sac de frappe', scroll=8)
time.sleep(3)
shot('02-sac')
tap('Combat réel en 3D', scroll=8)
for i in range(4):
    time.sleep(5)
    if i == 1:
        dismiss()
    shot(f'03-combat-{i}')
    print('pid', i, adb('shell', 'pidof', PKG).strip(), flush=True)
pid = adb('shell', 'pidof', PKG).strip()
print('pid après ouverture :', pid or '(appli fermée)', flush=True)
log = adb('logcat', '-d', '-v', 'threadtime')
open(os.path.join(OUT, 'logcat-complet.txt'), 'w').write(log)
keep = [l for l in log.splitlines() if re.search(r'FATAL|AndroidRuntime|ReactNativeJS|ReactNative|libc|DEBUG|crash|EXGL|ExpoGL|PoseCamera|mlkit|MLKit|three|Exception|Error|SIGSEGV|SIGABRT|Abort', l)]
open(os.path.join(OUT, 'logcat-filtre.txt'), 'w').write('\n'.join(keep))
print('\n'.join(keep[-150:]))

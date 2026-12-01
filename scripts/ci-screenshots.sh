#!/usr/bin/env bash
# Installe l'APK sur l'émulateur Android de GitHub Actions et capture les écrans principaux.
# Usage : bash scripts/ci-screenshots.sh <apk> <dossier_sortie>
set -uo pipefail
APK="$1"
OUT="$2"
PKG="com.fittracker.app"
mkdir -p "$OUT"

adb wait-for-device
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb install -r -g "$APK"

shot() {
  sleep "${2:-3}"
  adb exec-out screencap -p > "$OUT/$1.png"
  echo "capture: $1 ($(stat -c%s "$OUT/$1.png") octets)"
}

# Tape sur le premier élément dont le texte (ou la description) contient $1.
tap_text() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  python3 - "$1" <<'PY'
import re, sys, subprocess, xml.etree.ElementTree as ET
needle = sys.argv[1].lower()
root = ET.parse('/tmp/ui.xml').getroot()
for n in root.iter('node'):
    t = (n.get('text') or '') + ' ' + (n.get('content-desc') or '')
    if needle in t.lower():
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
        subprocess.run(['adb', 'shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)])
        print('tap', needle, (x1 + x2) // 2, (y1 + y2) // 2)
        sys.exit(0)
print('introuvable:', needle)
sys.exit(1)
PY
}

# Fait défiler jusqu'à trouver le texte puis tape dessus.
scroll_tap() {
  for _ in 1 2 3 4 5 6 7 8; do
    tap_text "$1" && return 0
    adb shell input swipe 540 1700 540 700 400
    sleep 1
  done
  return 1
}

tap_tab() { tap_text "$1, tab" || tap_text "$1"; }

scroll_down() { adb shell input swipe 540 1700 540 600 400; sleep 1; }

adb shell am start -n "$PKG/.MainActivity"
sleep 20
adb shell dumpsys window | grep -q "$PKG" || echo "ATTENTION : l'appli ne semble pas au premier plan"
adb logcat -d | grep -E "FATAL EXCEPTION|ReactNativeJS.*Error" | head -20 > "$OUT/crash-log.txt" || true

shot 01-accueil 2
scroll_down; shot 02-accueil-suite 1

tap_tab "Entraînement" && shot 03-entrainement 3
scroll_tap "Bibliothèque" && shot 04-bibliotheque-exercices 3
tap_text "Jambes" && shot 05-exercices-jambes 2
adb shell input keyevent KEYCODE_BACK; sleep 2
scroll_down; scroll_down; shot 06-entrainement-suite 1

tap_tab "Nutrition" && shot 07-nutrition 3
tap_text "Base d'aliments" && sleep 3 && adb shell input text "poulet" && shot 08-recherche-aliments 3
tap_text "Poulet, filet" || tap_text "Poulet"
adb shell input keyevent KEYCODE_BACK; sleep 1
scroll_down; shot 09-detail-nutriments 2
adb shell input keyevent KEYCODE_BACK; sleep 2

tap_tab "Réglages" && shot 10-reglages 3
scroll_down; shot 11-reglages-suite 1

adb logcat -d | grep -E "FATAL EXCEPTION|ReactNativeJS.*Error" | head -40 > "$OUT/crash-log.txt" || true
ls -la "$OUT"
exit 0

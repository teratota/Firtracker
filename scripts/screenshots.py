#!/usr/bin/env python3
"""
Captures d'écran automatiques de FitTracker dans un émulateur Android (GitHub Actions).
Usage : python3 scripts/screenshots.py <app-release.apk> <dossier_sortie>
Navigue entre les écrans via adb + uiautomator et enregistre un PNG par étape.
"""
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APK, OUT = sys.argv[1], sys.argv[2]
TEST_PHOTO = sys.argv[3] if len(sys.argv) > 3 else None
TEST_LABELS = [p for p in (sys.argv[4].split(',') if len(sys.argv) > 4 else []) if p]
TEST_LABEL = TEST_LABELS[0] if TEST_LABELS else None
PKG = 'com.fittracker.app'
os.makedirs(OUT, exist_ok=True)
LOG = []


def adb(*args, check=True, capture=False):
    r = subprocess.run(['adb', *args], capture_output=True, text=not capture, timeout=120)
    if check and r.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)} -> {r.stderr}")
    return r.stdout


def nodes():
    for attempt in range(6):  # uiautomator échoue parfois (animation, ANR du lanceur)
        out = _nodes()
        if out:
            return out
        if attempt == 2:
            # Service d'accessibilité bloqué : on le relance.
            adb('shell', 'pkill', '-f', 'uiautomator', check=False)
        adb('shell', 'input', 'keyevent', '0', check=False)
        time.sleep(3)
    return []


def _nodes():
    adb('shell', 'rm', '-f', '/sdcard/ui.xml', check=False)
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml', check=False)
    xml = adb('shell', 'cat', '/sdcard/ui.xml', check=False)
    try:
        root = ET.fromstring(xml[xml.index('<?xml'):] if '<?xml' in xml else xml)
    except Exception:
        return []
    out = []
    for n in root.iter('node'):
        label = (n.get('text') or '') + ' ' + (n.get('content-desc') or '')
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds', ''))
        if m and label.strip():
            x1, y1, x2, y2 = map(int, m.groups())
            out.append((label.strip(), (x1 + x2) // 2, (y1 + y2) // 2))
    return out


GALLERY_N = [0]


def set_gallery(path):
    """Vide la galerie de l'émulateur puis n'y met que `path`, sous un nom unique (évite le cache du MediaStore)."""
    GALLERY_N[0] += 1
    name = f'test-{GALLERY_N[0]}-{int(time.time())}.jpg'
    adb('shell', 'rm', '-f', '/sdcard/Pictures/*.jpg', check=False)
    adb('shell', 'content', 'delete', '--uri', 'content://media/external/images/media', check=False)
    adb('push', path, f'/sdcard/Pictures/{name}')
    adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE',
        '-d', f'file:///sdcard/Pictures/{name}', check=False)
    adb('shell', 'content', 'call', '--method', 'scan_volume', '--uri', 'content://media',
        '--arg', 'external_primary', check=False)
    time.sleep(4)


def find_all(pattern):
    rx = re.compile(pattern, re.I)
    hits = [n for n in nodes() if rx.search(n[0])]
    return sorted(hits, key=lambda n: (n[2] // 50, n[1]))


def pick_photo():
    """Touche la (seule) vignette du sélecteur de photos Android."""
    thumbs = find_all(r'^(Photo|Image)\b')
    LOG.append(f'vignettes : {len(thumbs)}')
    if not thumbs:
        raise RuntimeError('aucune photo dans le sélecteur')
    adb('shell', 'input', 'tap', str(thumbs[0][1]), str(thumbs[0][2]))
    time.sleep(4)


def validate_crop():
    for label in (r'^(Crop|Recadrer|Done|OK|Terminé|Valider)$', r'crop|recadr'):
        n = find(label, 'last')
        if n:
            adb('shell', 'input', 'tap', str(n[1]), str(n[2]))
            return
    raise RuntimeError('bouton de recadrage introuvable')


def dismiss_system_dialogs():
    """Ferme les alertes de l'émulateur (« … isn't responding ») qui masquent l'appli."""
    for _ in range(3):
        ns = nodes()
        if not any(re.search(r"isn.t responding|ne répond pas", n[0], re.I) for n in ns):
            return
        wait = [n for n in ns if re.match(r'^(Wait|Attendre)$', n[0], re.I)]
        if wait:
            adb('shell', 'input', 'tap', str(wait[0][1]), str(wait[0][2]))
        else:
            adb('shell', 'input', 'keyevent', '4')
        time.sleep(2)


def find(pattern, pick='first'):
    rx = re.compile(pattern, re.I)
    hits = [n for n in nodes() if rx.search(n[0])]
    if not hits:
        return None
    hits.sort(key=lambda n: n[2])
    return hits[-1] if pick == 'last' else hits[0]


def tap(pattern, pick='first', scroll=0, wait=1.5):
    dismiss_system_dialogs()
    # Les écrans sont longs : si l'élément n'apparaît pas en descendant, on repart du haut.
    for rnd in range(2 if scroll else 1):
        if rnd:
            swipe_top()
        for i in range(scroll + 1):
            n = find(pattern, pick)
            if n:
                adb('shell', 'input', 'tap', str(n[1]), str(n[2]))
                time.sleep(wait)
                return True
            if i < scroll:
                swipe_up()
    raise RuntimeError(f'introuvable : {pattern}')


def size():
    m = re.search(r'(\d+)x(\d+)', adb('shell', 'wm', 'size'))
    return int(m.group(1)), int(m.group(2))


def swipe_up(fraction=0.5):
    w, h = size()
    adb('shell', 'input', 'swipe', str(w // 2), str(int(h * 0.75)), str(w // 2), str(int(h * (0.75 - fraction))), '400')
    time.sleep(1)


def swipe_top():
    w, h = size()
    for _ in range(8):
        adb('shell', 'input', 'swipe', str(w // 2), str(int(h * 0.3)), str(w // 2), str(int(h * 0.85)), '250')
    time.sleep(1)


def swipe_left_at(y):
    w, _ = size()
    adb('shell', 'input', 'swipe', str(int(w * 0.85)), str(y), str(int(w * 0.15)), str(y), '300')
    time.sleep(1)


def relaunch():
    """L'appli n'est plus au premier plan (dialogue système, lanceur figé) : on la relance."""
    dismiss_system_dialogs()
    adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1', check=False)
    time.sleep(10)
    dismiss_system_dialogs()


def reset():
    """Ferme une éventuelle fenêtre (modale, clavier) jusqu'à retrouver la barre d'onglets."""
    for attempt in range(2):
        for _ in range(3):
            if find(r'^Réglages(\s|,|$)', 'last'):
                return
            adb('shell', 'input', 'keyevent', '4')
            time.sleep(1.5)
        relaunch()


def type_text(t):
    adb('shell', 'input', 'text', t.replace(' ', '%s'))
    time.sleep(1.5)


def keyboard_shown():
    return 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method', check=False)


def hide_keyboard():
    # BACK ferme d'abord le clavier ; on ne l'envoie que si le clavier est affiché (sinon il fermerait la fenêtre).
    if keyboard_shown():
        adb('shell', 'input', 'keyevent', '4')
    time.sleep(1)


def search(text):
    """Tape une recherche dans le champ « Ajouter un aliment »."""
    n = find('Rechercher') or find('riz cuit, poulet')
    if n:
        adb('shell', 'input', 'tap', str(n[1]), str(n[2]))
        time.sleep(1)
    else:
        # Champ sans texte d'aide visible : on vise la zone située sous son libellé.
        lab = find('Ajouter un aliment')
        if not lab:
            raise RuntimeError('champ de recherche introuvable')
        adb('shell', 'input', 'tap', str(lab[1]), str(lab[2] + 90))
        time.sleep(1)
    type_text(text)
    hide_keyboard()


def shot(name):
    dismiss_system_dialogs()
    data = subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=60).stdout
    with open(os.path.join(OUT, f'{name}.png'), 'wb') as f:
        f.write(data)
    LOG.append(f'OK  {name}')
    print('capture', name, len(data), 'octets', flush=True)


def step(name, fn):
    try:
        fn()
    except Exception as e:  # une étape ratée n'empêche pas les suivantes
        LOG.append(f'ERR {name}: {e}')
        print('ERREUR', name, e, flush=True)


def tab(label):
    tap(rf'^{label}(\s|,|$)', pick='last', wait=2.5)


# --- Installation & lancement ----------------------------------------------
adb('install', '-r', '-g', APK)
adb('shell', 'settings', 'put', 'global', 'window_animation_scale', '0')
adb('shell', 'settings', 'put', 'global', 'transition_animation_scale', '0')
adb('shell', 'settings', 'put', 'global', 'animator_duration_scale', '0')
time.sleep(5)
try:
    dismiss_system_dialogs()
except Exception:
    pass
adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1')
# Animation de démarrage (mascotte) : deux images pendant les ~3 premières secondes.
# Capture brute (sans uiautomator, qui attend la fin des animations).
def raw_shot(name):
    data = subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=60).stdout
    with open(os.path.join(OUT, f'{name}.png'), 'wb') as f:
        f.write(data)
    LOG.append(f'OK  {name}')


time.sleep(1.2)
try:
    raw_shot('00-demarrage-a')
    time.sleep(0.4)
    raw_shot('00-demarrage-b')
except Exception as e:
    LOG.append(f'(démarrage non capturé : {e})')
time.sleep(12)


def s_accueil():
    shot('01-accueil')
    swipe_up(0.55)
    shot('02-accueil-suite')
    try:
        swipe_top()
        tap('Jour précédent', wait=2)
        shot('02b-hier')
        swipe_up(0.6)
        shot('02c-hier-suite')
        swipe_top()
        tap("Revenir à aujourd'hui", wait=1.5)
    except Exception as e:
        LOG.append(f'(jour précédent : {e})')


def s_entrainement():
    tab('Séances')
    shot('03-entrainement')
    try:
        tap('^Coach IA$', wait=2)
        shot('03a-coach-cle')
        adb('shell', 'input', 'keyevent', '4')
        time.sleep(1.5)
    except Exception as e:
        LOG.append(f'(coach : {e})')
    try:
        tap('Créer ma séance automatiquement', wait=2)
        tap('^Pecs, épaules, triceps$', wait=1)
        shot('03b-generateur')
        swipe_up(0.8)
        swipe_up(0.8)
        shot('03b2-generateur-muscles')
        tap('^Utiliser cette séance$', wait=2)
        swipe_up(0.45)
        shot('03c-seance-generee')
        tap('^Tuto ', wait=2)
        shot('03d-tuto-exercice')
        swipe_up(0.7)
        shot('03e-tuto-suite')
        adb('shell', 'input', 'keyevent', '4')
        time.sleep(1.5)
        swipe_top()
        tap('Démarrer la séance guidée', scroll=4, wait=2.5)
        raw_shot('03f-guidee-serie')
        tap('Série terminée', wait=1.5)
        raw_shot('03g-guidee-repos')
        time.sleep(1)
        adb('shell', 'input', 'keyevent', '4')
        time.sleep(1.5)
        tap('^Quitter$', wait=1.5)
        swipe_top()
    except Exception as e:
        LOG.append(f'(générateur : {e})')
    tap('Circuit Full Body', wait=2)
    swipe_up(0.5)
    shot('04-seance-calories')
    tap('Ajouter un exercice', scroll=14, wait=2.5)
    shot('05-bibliotheque-exercices')
    chip = find(r'^Tous')
    if chip:
        swipe_left_at(chip[2])
    tap('Jambes', wait=1.5)
    shot('06-bibliotheque-jambes')
    adb('shell', 'input', 'keyevent', '4')
    time.sleep(1.5)
    swipe_up(0.6)
    swipe_up(0.6)
    shot('07-activites-historique')


def s_nutrition():
    reset()
    swipe_top()
    tab('Nutrition')
    shot('08-nutrition')
    tap("Base d'aliments", wait=2.5)
    search('poulet filet')
    shot('09-recherche-aliments')
    tap(r'^Poulet, filet sans peau grill', wait=1.5)
    search('riz basmati')
    tap(r'^Riz basmati', wait=1.5)
    try:
        search('brocoli vapeur')
        tap(r'^Brocoli, cuit', scroll=3, wait=1.5)
    except Exception as e:
        LOG.append(f'(brocoli non ajouté : {e})')
    swipe_up(0.5)
    shot('10-plat-composition')
    swipe_up(0.5)
    shot('11-plat-nutriments')
    tap('minéraux', wait=1.5)
    swipe_up(0.4)
    shot('12-plat-micronutriments')
    adb('shell', 'input', 'keyevent', '4')
    time.sleep(1.5)


def s_photo():
    if not TEST_PHOTO:
        return
    set_gallery(TEST_PHOTO)
    reset()
    swipe_top()
    tab('Nutrition')
    tap("Base d'aliments", wait=2.5)
    tap('Depuis la galerie', wait=4)
    for label in (r'^(Allow|Autoriser)( all| tout)?', r'Allow access to all|Autoriser l.acc'):
        n = find(label)
        if n:
            adb('shell', 'input', 'tap', str(n[1]), str(n[2]))
            time.sleep(3)
    shot('15-galerie')
    # La photo du plat est la 2e vignette si l'étiquette de test a été ajoutée après elle.
    pick_photo()
    validate_crop()
    time.sleep(12)  # chargement du modèle + analyse
    shot('16-analyse-photo')
    swipe_up(0.5)
    shot('17-analyse-suggestions')
    if find('Analyse impossible'):
        LOG.append('ERREUR : la fenêtre « Analyse impossible » est apparue')
    adb('shell', 'input', 'keyevent', '4')
    time.sleep(1.5)


def dump_ocr(name):
    """Récupère la lecture OCR brute écrite par l'appli dans logcat (pour régler l'analyseur)."""
    log = subprocess.run(['adb', 'logcat', '-d', '-s', 'ReactNativeJS:V'], capture_output=True, text=True,
                         errors='replace').stdout
    chunks = {}
    for m in re.finditer(r'\[OCR (\d+)/(\d+)\] (.*)', log):
        chunks[int(m.group(1))] = m.group(3)
    if chunks:
        with open(os.path.join(OUT, f'{name}.json'), 'w') as f:
            f.write(''.join(chunks[k] for k in sorted(chunks)))
        LOG.append(f'OK  {name}.json ({len(chunks)} morceaux)')
    else:
        LOG.append(f'(pas de trace OCR pour {name})')


def scan_label(path, prefix):
    set_gallery(path)
    adb('logcat', '-c', check=False)
    reset()
    swipe_top()
    tab('Nutrition')
    tap('^Étiquette', wait=2.5)
    tap('Depuis la galerie', wait=4)
    pick_photo()
    validate_crop()
    time.sleep(8)
    shot(f'{prefix}-valeurs')
    swipe_up(0.5)
    shot(f'{prefix}-valeurs-suite')
    swipe_up(0.6)
    shot(f'{prefix}-quantite')
    try:
        tap('Voir le texte lu', scroll=2, wait=1.5)
        swipe_up(0.6)
        shot(f'{prefix}-texte-lu')
    except Exception as e:
        LOG.append(f'(texte lu non affiché : {e})')
    dump_ocr(f'{prefix}-ocr')
    if find('Lecture impossible'):
        LOG.append('ERREUR : la fenêtre « Lecture impossible » est apparue')
    adb('shell', 'input', 'keyevent', '4')
    time.sleep(1.5)


def s_label():
    for n, path in enumerate(TEST_LABELS, start=1):
        try:
            scan_label(path, f'{18 + n}-etiquette{n}')
        except Exception as e:
            LOG.append(f'ERR etiquette {n}: {e}')


def enter_barcode(code):
    n = find('3017624010701') or find('Cherche par nom ou code')
    if not n:
        raise RuntimeError('champ code-barres introuvable')
    dy = 0 if '3017' in n[0] else 90
    adb('shell', 'input', 'tap', str(n[1]), str(n[2] + dy))
    time.sleep(1)
    type_text(code)
    hide_keyboard()
    tap('^Chercher$', wait=7)


def s_codebarre():
    reset()
    swipe_top()
    tab('Nutrition')
    tap('Scanner un code-barres', wait=3)
    shot('35-scan-camera')
    try:
        enter_barcode('skyr')  # recherche par nom
        shot('35b-recherche-nom')
        tap('^Mieux notés$', wait=1)
        shot('35c-recherche-mieux-notes')
        tap('^Résultat ', wait=3)
        shot('35d-recherche-fiche')
        tap('Retour aux résultats', wait=1.5)
        tap('Scanner un autre produit', wait=1.5)
    except Exception as e:
        LOG.append(f'(recherche par nom : {e})')
        reset()
        tab('Nutrition')
        tap('Scanner un code-barres', wait=3)
    enter_barcode('3017624010701')  # Nutella
    raw_shot('36a-reaction-nutella')
    time.sleep(8)  # recherche des alternatives
    shot('36-produit-nutella')
    swipe_up(0.6)
    shot('37-produit-details')
    swipe_up(0.8)
    shot('38-produit-actions')
    tap('^Ajouter au journal$', pick='last', wait=2)
    tap('Scanner un autre produit', wait=2)
    enter_barcode('3274080005003')  # eau Cristaline
    raw_shot('39a-reaction-eau')
    time.sleep(1)
    shot('39-produit-eau')
    tap('Scanner un autre produit', wait=2)
    enter_barcode('5449000000996')  # soda
    time.sleep(8)
    shot('40-produit-3')
    try:
        tap('^Alternative ', wait=8)
        shot('40c-alternative-ouverte')
    except Exception as e:
        LOG.append(f'(alternative non ouverte : {e})')
    reset()
    swipe_top()
    swipe_up(0.35)
    shot('41-historique-scans')


def s_planning():
    reset()
    swipe_top()
    tab('Repas')
    shot('23-planning-vide')
    for meal in ('Skyr flocons avoine', 'Poulet riz brocoli', 'Saumon patate douce'):
        tap('^Ajouter$', wait=1.5)
        tap('Repas libre', wait=0.8)
        type_text(meal)
        adb('shell', 'input', 'keyevent', '66')
        time.sleep(1.5)
    hide_keyboard()
    shot('24-planning-semaine')
    tap('Partager la semaine', wait=3)
    shot('25-planning-partage')
    adb('shell', 'input', 'keyevent', '4')
    time.sleep(1.5)


def s_courses():
    reset()
    swipe_top()
    tab('Repas')
    tap('^Courses$', wait=1.5)
    shot('26-courses-vide')
    for item, qty in (('bananes', '6'), ('skyr', '2 pots'), ('riz basmati', '1 kg'), ('steak hache', '500 g'),
                      ('brocoli', '')):
        tap('^Article', wait=0.8)
        type_text(item)
        if qty:
            tap('^Qté', wait=0.5)
            type_text(qty)
        adb('shell', 'input', 'keyevent', '66')  # Entrée : ajoute l'article
        time.sleep(1.5)
    hide_keyboard()
    shot('27-courses-liste')
    tap('^Skyr', wait=1)
    shot('28-courses-coche')


def s_reglages():
    reset()
    swipe_top()
    tab('Réglages')
    shot('13-reglages')
    swipe_up(0.6)
    shot('14-reglages-suite')


def s_mascottes():
    reset()
    swipe_top()
    tab('Réglages')
    time.sleep(4)
    shot('29-mascottes-choix')
    for name, delays in (('Lapin', (0.25,)), ('Panda roux', (0.6,)), ('Grenouille', (1.3,)), ('Shiba', (0.3,))):
        tap(f'Mascotte {name}', wait=0.01)
        for i, d in enumerate(delays):
            time.sleep(d)
            raw_shot(f"29-mascotte-{name.lower().replace(' ', '-')}")
        time.sleep(4)


def s_theme():
    """Passe en thème Clair + Émeraude, vérifie le redémarrage et le rendu."""
    reset()
    swipe_top()
    tab('Réglages')
    time.sleep(4)  # fin de l'animation de l'aperçu
    tap('^Clair$', wait=1)
    tap('Émeraude', wait=1)
    shot('30-theme-apercu')
    tap('Appliquer le thème', scroll=3, wait=1.4)
    raw_shot('31-theme-demarrage')
    time.sleep(10)
    shot('32-theme-clair-accueil')
    tab('Repas')
    shot('33-theme-clair-repas')
    tab('Nutrition')
    shot('34-theme-clair-nutrition')


def s_sorties():
    """Planificateur de sortie : carte, tracé de 3 points, boucle, enregistrement."""
    reset()
    tab('Séances')
    swipe_top()
    tap('^Planifier une sortie$', scroll=6, wait=10)
    raw_shot('03h-sortie-carte')
    w, h = size()
    for fx, fy in ((0.35, 0.24), (0.65, 0.30), (0.55, 0.42)):
        adb('shell', 'input', 'tap', str(int(w * fx)), str(int(h * fy)))
        time.sleep(3.5)
    time.sleep(3)
    raw_shot('03i-sortie-trace')
    tap('Boucler vers le départ', wait=5)
    raw_shot('03j-sortie-boucle')
    tap('🚴 Vélo', wait=6)
    raw_shot('03k-sortie-velo')
    tap('Enregistrer la sortie', scroll=2, wait=3)
    time.sleep(2)
    raw_shot('03l-sorties-liste')


def s_sommeil():
    """Suivi du sommeil : tuile d'accueil, écran détaillé, saisie manuelle de 2 nuits, journal, rappel."""
    reset()
    tab('Accueil')
    tap('Ouvrir le suivi du sommeil', scroll=4, wait=3)
    shot('60-sommeil-vide')
    for chip in (None, 'Nuit d’avant'):
        swipe_top()
        tap('Ajouter une nuit à la main', scroll=14, wait=1.5)
        if chip:
            tap(chip, wait=1)
            tap('Coucher moins', wait=0.5)
            tap('Coucher moins', wait=0.5)
        tap('Enregistrer la nuit', scroll=2, wait=2.5)
    swipe_top()
    time.sleep(1)
    shot('61-sommeil-nuit')
    swipe_up(0.6)
    shot('62-sommeil-historique')
    try:
        tap('Rappel du coucher', pick='last', scroll=3, wait=2)
        dismiss_system_dialogs()
        time.sleep(1)
    except Exception as e:
        print('(rappel :', e, ')')
    shot('63-sommeil-objectif')
    try:
        tap('Café après 16 h', scroll=3, wait=1)
        tap('Écrans au lit', wait=1)
    except Exception as e:
        print('(journal :', e, ')')
    shot('64-sommeil-journal')
    swipe_up(0.7)
    shot('65-sommeil-bas')
    swipe_top()
    tap("Retour à l'accueil", wait=3)
    swipe_up(0.35)
    shot('66-accueil-sommeil')


def s_nouveautes():
    """Eau, motivation, poids, records, mobilité, GPS, jeûne, recettes, sauvegarde."""
    reset()
    tab('Accueil')
    for _ in range(2):
        tap("Ajouter un verre d'eau", scroll=4, wait=1.5)
    shot('70-accueil-eau-motivation')
    tap('Ouvrir la motivation', scroll=3, wait=3)
    shot('71-motivation')
    swipe_up(0.6)
    shot('72-badges')
    tab('Accueil')
    tap('Ouvrir poids et silhouette', scroll=8, wait=3)
    tap('Poids du jour', wait=1)
    type_text('78.4')
    hide_keyboard()
    tap('^Enregistrer$', wait=3)
    shot('73-poids')
    tab('Séances')
    swipe_top()
    tap('^Records$', scroll=3, wait=3)
    shot('74-records')
    tab('Séances')
    swipe_top()
    tap('^Échauffement$', scroll=3, wait=2)
    shot('75-mobilite')
    tap('Routine Échauffement complet', wait=4)
    raw_shot('76-mobilite-lecture')
    try:
        tap('Arrêter la routine', scroll=2, wait=2)
    except Exception:
        pass
    tab('Séances')
    swipe_top()
    tap('^Sortie GPS$', scroll=3, wait=3)
    shot('77-sortie-gps')
    tab('Séances')
    swipe_top()
    try:
        tap('^Matériel$', scroll=3, wait=2)
        for item in ('^Haltères', '^Banc plat', '^Barre de traction', '^Élastiques'):
            tap(item, scroll=4, wait=0.8)
        swipe_top()
        shot('77b-materiel')
    except Exception as e:
        LOG.append(f'(matériel : {e})')
    tab('Nutrition')
    swipe_top()
    tap('^Jeûne$', scroll=3, wait=2)
    tap('Démarrer un jeûne', scroll=2, wait=3)
    dismiss_system_dialogs()
    shot('78-jeune')
    tab('Nutrition')
    swipe_top()
    tap('^Recettes IA$', scroll=3, wait=3)
    shot('79-recettes-ia')
    tab('Accueil')
    tap('Réglages', pick='first', wait=3)
    for _ in range(8):
        if find('Restaurer une sauvegarde'):
            break
        swipe_up(0.5)
    shot('80-sauvegarde')


def s_flip():
    """Simule l'écran externe du Z Flip (≈ 948 × 1048 px, densité 2,4)."""
    reset()
    swipe_top()
    try:
        adb('shell', 'wm', 'size', '948x1048')
        adb('shell', 'wm', 'density', '384')
        time.sleep(6)
        tab('Accueil')
        time.sleep(3)
        raw_shot('50-flip-accueil')
        tab('Séances')
        time.sleep(2)
        raw_shot('51-flip-seances')
        tab('Nutrition')
        time.sleep(2)
        raw_shot('52-flip-nutrition')
        tab('Repas')
        time.sleep(2)
        raw_shot('53-flip-repas')
    finally:
        adb('shell', 'wm', 'size', 'reset')
        adb('shell', 'wm', 'density', 'reset')
        time.sleep(6)


step('accueil', s_accueil)
step('entrainement', s_entrainement)
step('sorties', s_sorties)
step('sommeil', s_sommeil)
step('nouveautes', s_nouveautes)
step('nutrition', s_nutrition)
step('photo', s_photo)
step('etiquette', s_label)
step('codebarre', s_codebarre)
step('planning', s_planning)
step('courses', s_courses)
step('reglages', s_reglages)
step('mascottes', s_mascottes)
step('flip', s_flip)
step('theme', s_theme)

# Erreurs éventuelles de l'appli (plantage natif ou JS).
crash = subprocess.run(['adb', 'logcat', '-d'], capture_output=True, text=True, errors='replace').stdout
errors = [l for l in crash.splitlines() if re.search(r'FATAL EXCEPTION|E AndroidRuntime|ReactNativeJS.*(Error|Exception)', l)]
with open(os.path.join(OUT, 'crash-log.txt'), 'w') as f:
    f.write('\n'.join(errors[:80]) + '\n')
if errors:
    LOG.append(f'ATTENTION : {len(errors)} lignes d\'erreur dans logcat (voir crash-log.txt)')

with open(os.path.join(OUT, 'log.txt'), 'w') as f:
    f.write('\n'.join(LOG) + '\n')
print('\n'.join(LOG))

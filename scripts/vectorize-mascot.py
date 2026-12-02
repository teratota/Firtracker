"""Vectorise une mascotte PNG (style autocollant, aplats) en SVG par quantification de couleurs + contours.

Usage : python3 -I vectorize.py entree.png sortie.svg [K]
Couches empilées de la plus grande à la plus petite ; chaque couche couvre aussi les suivantes
(pas de liseré entre deux zones de couleur).
"""
import sys

import cv2
import numpy as np

SIZE = 512


def main(src, dst, k=30):
    im = cv2.imread(src, cv2.IMREAD_UNCHANGED)
    if im.shape[2] == 3:
        im = cv2.cvtColor(im, cv2.COLOR_BGR2BGRA)
    im = cv2.resize(im, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
    alpha = im[:, :, 3] > 110
    alpha = cv2.morphologyEx(alpha.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(bool)
    bgr = cv2.pyrMeanShiftFiltering(np.ascontiguousarray(im[:, :, :3]), 5, 22)
    bgr = cv2.bilateralFilter(bgr, 5, 30, 5)
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    pts = lab[alpha.reshape(-1)]
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.5)
    _, lbl, centers = cv2.kmeans(pts, k, None, crit, 3, cv2.KMEANS_PP_CENTERS)
    labels = np.full(SIZE * SIZE, 255, np.uint8)
    labels[alpha.reshape(-1)] = lbl.ravel()
    labels = labels.reshape(SIZE, SIZE)
    # Lissage du plan d'étiquettes (supprime le bruit d'antialiasing).
    labels = cv2.medianBlur(cv2.medianBlur(labels, 3), 3)
    labels[~alpha] = 255

    cols = cv2.cvtColor(centers.reshape(-1, 1, 3).astype(np.uint8), cv2.COLOR_LAB2BGR).reshape(-1, 3)
    areas = [(int((labels == i).sum()), i) for i in range(k)]
    order = [i for a, i in sorted(areas, reverse=True) if a > 0]
    rank = {c: r for r, c in enumerate(order)}
    rank_map = np.full_like(labels, 255)
    for c, r in rank.items():
        rank_map[labels == c] = r

    paths = []
    for r, c in enumerate(order):
        mask = ((rank_map >= r) & (rank_map != 255)).astype(np.uint8) * 255
        if r > 0:
            mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        contours, _ = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        d = []
        for cnt in contours:
            if abs(cv2.contourArea(cnt)) < 5:
                continue
            pc = cnt.reshape(-1, 2).astype(np.float32)
            if len(pc) >= 7:  # lissage circulaire du contour (supprime l'escalier des pixels)
                pad = np.concatenate([pc[-3:], pc, pc[:3]])
                ker = np.array([1, 2, 3, 4, 3, 2, 1], np.float32) / 16
                pc = np.stack([np.convolve(pad[:, 0], ker, 'valid'), np.convolve(pad[:, 1], ker, 'valid')], 1)
            ap = cv2.approxPolyDP(pc.reshape(-1, 1, 2), 0.6, True).reshape(-1, 2)
            if len(ap) < 3:
                continue
            q = np.round(ap).astype(int)
            rel = np.diff(q, axis=0)
            rel = rel[(rel != 0).any(1)]
            if len(rel) < 2:  # contour dégénéré (« l » vide = SVG invalide)
                continue
            d.append(f'M{q[0][0]} {q[0][1]}l' + ' '.join(f'{x} {y}' for x, y in rel) + 'z')
        if not d:
            continue
        b, g, rr = (int(v) for v in cols[c])
        paths.append(f'<path fill="#{rr:02x}{g:02x}{b:02x}" d="{"".join(d)}"/>')
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SIZE} {SIZE}">' + ''.join(paths) + '</svg>'
    open(dst, 'w').write(svg)
    print(dst, len(paths), 'couches', len(svg) // 1024, 'Ko')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 30)

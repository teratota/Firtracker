"""Convertit la table Ciqual 2025 (Anses, open data) en JSON compact pour FitTracker."""
import csv, sys, json, re

src, dst = sys.argv[1], sys.argv[2]
rows = list(csv.reader(open(src, encoding='utf-8'), delimiter='\t'))
hdr = [re.sub(r'\s+', ' ', h).strip() for h in rows[0]]

def col(prefix):
    for i, h in enumerate(hdr):
        if h.startswith(prefix):
            return i
    raise KeyError(prefix)

# (clé, [colonnes par ordre de préférence], décimales)
FIELDS = [
    ('kcal', [col('Energie, Règlement UE N° 1169 2011 (kcal'), col('Energie, N x facteur Jones, avec fibres (kcal')], 0),
    ('prot', [col('Protéines, N x facteur de Jones'), col('Protéines, N x 6.25')], 1),
    ('gluc', [col('Glucides')], 1),
    ('sucres', [col('Sucres')], 1),
    ('lip', [col('Lipides')], 1),
    ('ags', [col('AG saturés')], 1),
    ('fibres', [col('Fibres alimentaires')], 1),
    ('sel', [col('Sel chlorure de sodium')], 2),
    ('chol', [col('Cholestérol')], 0),
    ('calcium', [col('Calcium')], 0),
    ('fer', [col('Fer')], 1),
    ('magnesium', [col('Magnésium')], 0),
    ('potassium', [col('Potassium')], 0),
    ('vitC', [col('Vitamine C')], 1),
    ('vitD', [col('Vitamine D (')], 1),
    ('vitB12', [col('Vitamine B12')], 1),
]

def parse(v):
    v = (v or '').strip()
    if v in ('', '-'):
        return None
    if v.lower() == 'traces':
        return 0.0
    v = v.replace(',', '.')
    if v.startswith('<'):
        try:
            return float(v[1:].strip()) / 2  # valeur sous le seuil : moitié du seuil
        except ValueError:
            return None
    try:
        return float(v)
    except ValueError:
        return None

i_code, i_name = col('alim_code'), col('alim_nom_fr')
i_grp, i_ssgrp = col('alim_grp_nom_fr'), col('alim_ssgrp_nom_fr')
groups, gidx, foods = [], {}, []
for r in rows[1:]:
    name = r[i_name].strip()
    if not name:
        continue
    g = (r[i_ssgrp].strip() or r[i_grp].strip() or 'divers')
    if g not in gidx:
        gidx[g] = len(groups); groups.append(g)
    vals = []
    for key, cols, dec in FIELDS:
        val = None
        for c in cols:
            val = parse(r[c])
            if val is not None:
                break
        vals.append(None if val is None else (round(val, dec) if dec else int(round(val))))
    if vals[0] is None:
        # énergie manquante : calcul 4/4/9 (+ fibres 2) si possible
        p, gl, l, f = vals[1], vals[2], vals[4], vals[6]
        if None not in (p, gl, l):
            vals[0] = int(round(p * 4 + gl * 4 + l * 9 + (f or 0) * 2))
    foods.append([int(r[i_code]), name, gidx[g]] + vals)

out = {
    'source': 'Anses. 2025. Table de composition nutritionnelle des aliments Ciqual. https://ciqual.anses.fr/',
    'fields': [f[0] for f in FIELDS],
    'groups': groups,
    'foods': foods,
}
json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(foods), 'aliments,', len(groups), 'sous-groupes')
print('sans kcal:', sum(1 for f in foods if f[3] is None))

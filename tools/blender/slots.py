"""
Machines à sous du Royale Casino (10 modèles Blender distincts).

Chaque machine est un GLB complet : socle, armoire laquée, porte, cadre de
rouleaux, masques, niche, bandeau, couronne, pupitre, boutons, levier, néons
et ornements propres à son thème. Les rouleaux, l'écran de crédits et les
lignes de paiement restent animés par le jeu (Three.js) et sont ajoutés
par-dessus le modèle aux mêmes coordonnées.

Repères : X = largeur, -Y = avant (devient +Z dans Three.js), Z = hauteur.
Ouverture des rouleaux : centre (0, 1.6, 0.36) dans Three.js.
"""

from __future__ import annotations

import math

import common as c

# (id, accent, accentEmissive, body, panel, glow, motif)
THEMES = [
    ("ancient-egypt", "#c9881a", "#ffd45e", "#1a1208", "#1a1409", "#ffd45e", "egypt"),
    ("classic-slots", "#c8102e", "#ff2a44", "#14090c", "#1a0a0e", "#ff4d5e", "classic"),
    ("cosmic-jackpot", "#6a4df0", "#9f8aff", "#0a0a1c", "#0c0c22", "#a99bff", "cosmic"),
    ("dragon-treasure", "#c8102e", "#ff5a2a", "#1a0d08", "#1c0d09", "#ff7a3a", "dragon"),
    ("golden-fortune", "#1f8a4c", "#2ee07a", "#0b1410", "#0a1510", "#45e08c", "fortune"),
    ("lucky-seven", "#7a3cf0", "#b07bff", "#100c1c", "#130e24", "#c49bff", "sevens"),
    ("mythic-legends", "#2a8a6a", "#6fe8b0", "#0a1410", "#0b1712", "#9ff0c8", "mythic"),
    ("neon-nights", "#e0248a", "#ff4dd2", "#0c0a18", "#100c20", "#ff5ad9", "neon"),
    ("pirate-gold", "#c8102e", "#ff3a44", "#0a101c", "#0b1220", "#ffd45e", "pirate"),
    ("royal-diamonds", "#3aa8e0", "#8fe6ff", "#0a1220", "#0b1424", "#9fdcff", "diamond"),
    # Phase bonus 8 : trois machines exclusives (mêmes gabarits, thèmes distincts).
    ("las-vegas-retro", "#e0248a", "#ff4dd2", "#160a12", "#1c0d18", "#ff6ad9", "neon"),
    ("wild-west", "#c96a1a", "#ffb45e", "#1a0f08", "#1f120a", "#ffc27a", "fortune"),
    ("atlantis", "#1a8ab0", "#6ae6ff", "#06121e", "#081826", "#7aeaff", "diamond"),
]


def _materials(t):
    mid, accent, em, body, panel, glow, _motif = t
    p = f"s{mid}_"
    c.material(p + "body", body, metallic=0.35, roughness=0.2, coat=1.0)
    c.material(p + "panel", panel, metallic=0.3, roughness=0.35, coat=0.6)
    c.material(p + "accent", accent, metallic=0.55, roughness=0.28, emission=em, strength=1.2)
    c.material(p + "glow", em, metallic=0.0, roughness=0.3, emission=em, strength=3.2)
    c.material(p + "gold", "#e7b64a", metallic=1.0, roughness=0.2)
    c.material(p + "chrome", "#d8dde6", metallic=1.0, roughness=0.08)
    c.material(p + "dark", "#0b0b0e", metallic=0.4, roughness=0.55)
    c.material(p + "mask", "#040406", metallic=0.1, roughness=0.9)
    c.material(p + "bulb", "#fff0c8", emission="#ffe2a0", strength=5.0, roughness=0.25)
    c.material(p + "emblem", glow, metallic=0.7, roughness=0.18, emission=glow, strength=1.6)
    c.material(p + "glass", "#bfe6ff", metallic=0.0, roughness=0.04, alpha=0.24)
    c.material(p + "brass", "#c99a3a", metallic=1.0, roughness=0.28)
    return {k: p + k for k in ("body", "panel", "accent", "glow", "gold", "chrome", "dark", "mask", "bulb", "emblem", "glass", "brass")}


def _bulbs_row(M, root, y, z, count, span, r=0.026):
    for i in range(count):
        x = -span / 2 + (i / (count - 1)) * span
        c.sphere(f"ampoule_{z:.2f}_{i}", r, M["bulb"], loc=(x, y, z), parent=root, segments=10, rings=6)


def _emblem(M, root, motif):
    """Ornement de couronne propre à chaque thème."""
    E = M["emblem"]
    G = M["gold"]
    if motif == "egypt":
        # Disque solaire ailé, croix d'ankh et pyramidion doré.
        c.cylinder("soleil", 0.17, 0.17, 0.05, E, loc=(0, -0.1, 2.86), rot=(math.pi / 2, 0, 0), parent=root, segments=24)
        c.torus("soleil_anneau", 0.2, 0.025, G, loc=(0, -0.1, 2.86), rot=(math.pi / 2, 0, 0), parent=root, major_segments=28)
        for sx in (-1, 1):
            for k in range(3):
                c.box(f"aile_{sx}_{k}", (0.22 - k * 0.04, 0.03, 0.055), E, loc=(sx * (0.33 + k * 0.09), -0.1, 2.9 - k * 0.07), rot=(0, sx * (0.25 + k * 0.18), 0), parent=root, bevel=0.012)
        c.prism("pyramidion", [(-0.36, 0), (0.36, 0), (0, 2)], 0.06, G, loc=(0, -0.1, 2.56), rot=(math.radians(90), 0, 0), parent=root, bevel=0.02)
    elif motif == "classic":
        # Fanion de casino : éventail doré, étoile rouge et perles.
        c.cylinder("eventail", 0.3, 0.3, 0.035, G, loc=(0, -0.1, 2.74), rot=(math.pi / 2, 0, 0), parent=root, segments=28)
        c.sphere("etoile", 0.17, E, loc=(0, -0.13, 2.74), parent=root, segments=16, rings=10, scale=(1, 0.5, 1))
        for i in range(7):
            a = -math.pi / 2 + (i - 3) * 0.22
            c.box(f"rayon_{i}", (0.035, 0.035, 0.2), E, loc=(math.cos(a) * 0.44, -0.1, 2.62 + math.sin(a) * 0.2), rot=(0, math.pi / 2 - a, 0), parent=root, bevel=0.01)
    elif motif == "cosmic":
        # Planète entourée de deux anneaux orbitaux et d'étoiles.
        c.sphere("planete", 0.21, E, loc=(0, -0.1, 2.84), parent=root, segments=22, rings=14)
        for k, tilt in enumerate((0.25, -0.45)):
            c.torus(f"orbite_{k}", 0.34 + k * 0.05, 0.022, G, loc=(0, -0.1, 2.84), rot=(math.pi / 2 + tilt, 0, k * 0.5), parent=root, major_segments=32)
        for k in range(5):
            a = k * 1.3
            c.sphere(f"etoile_{k}", 0.035, M["bulb"], loc=(math.cos(a) * 0.55, -0.1, 2.7 + (k % 3) * 0.14), parent=root, segments=8, rings=6)
    elif motif == "dragon":
        # Cornes de dragon, crête dorsale et braises.
        for sx in (-1, 1):
            pts = [(sx * 0.18, -0.1, 2.58), (sx * 0.3, -0.1, 2.82), (sx * 0.44, -0.1, 3.0)]
            c.tube(f"corne_{sx}", pts, 0.045, G, parent=root, segments=10)
            c.sphere("pointe", 0.055, E, loc=pts[-1], parent=root, segments=10, rings=6)
        for k in range(4):
            c.prism(f"crete_{k}", [(-0.06, 0), (0.06, 0), (0, 0.16)], 0.035, E, loc=(0, -0.1, 2.6 + k * 0.02), rot=(math.radians(90), 0, 0), parent=root)
        c.sphere("braise", 0.14, E, loc=(0, -0.16, 2.8), parent=root, segments=16, rings=10, scale=(1, 0.6, 1))
    elif motif == "fortune":
        # Pile de pièces d'or et lingots.
        for k in range(4):
            c.cylinder(f"piece_{k}", 0.13 - k * 0.012, 0.13 - k * 0.012, 0.035, G if k % 2 else E, loc=(0.0, -0.1, 2.6 + k * 0.04), parent=root, segments=20)
        c.sphere("treffe", 0.15, E, loc=(0, -0.1, 2.92), parent=root, segments=16, rings=10, scale=(1, 0.7, 0.9))
        for sx in (-1, 1):
            c.box("lingot", (0.24, 0.12, 0.09), G, loc=(sx * 0.34, -0.1, 2.66), rot=(0, sx * 0.35, 0), parent=root, bevel=0.025)
    elif motif == "sevens":
        # Trois sept dorés et éclairs violets.
        for k, x in enumerate((-0.26, 0.0, 0.26)):
            c.box(f"sept_barre_{k}", (0.16, 0.04, 0.06), E, loc=(x, -0.1, 2.84), parent=root, bevel=0.012)
            c.box(f"sept_jambe_{k}", (0.06, 0.04, 0.26), E, loc=(x + 0.05, -0.1, 2.72), rot=(0, 0.35, 0), parent=root, bevel=0.012)
        for sx in (-1, 1):
            c.prism("eclair", [(-0.06, -0.2), (0.06, -0.2), (-0.02, 0.0), (0.1, 0.0), (-0.06, 0.24), (0.0, 0.04), (-0.1, 0.04)], 0.035, M["glow"], loc=(sx * 0.46, -0.1, 2.78), rot=(math.radians(90), 0, 0), parent=root)
    elif motif == "mythic":
        # Couronne de laurier et bouclier émeraude.
        c.cylinder("bouclier", 0.24, 0.24, 0.05, G, loc=(0, -0.1, 2.8), rot=(math.pi / 2, 0, 0), parent=root, segments=24)
        c.sphere("gemme", 0.15, E, loc=(0, -0.14, 2.8), parent=root, segments=16, rings=10, scale=(1, 0.5, 1.1))
        for sx in (-1, 1):
            c.torus("laurier", 0.34, 0.03, E, loc=(0, -0.1, 2.78), rot=(0, sx * 0.25, sx * 0.4), parent=root, major_segments=20)
        for k in range(6):
            a = k * 1.05
            c.sphere("feuille", 0.05, E, loc=(math.cos(a) * 0.46, -0.1, 2.62 + (k % 2) * 0.34), parent=root, segments=8, rings=6)
    elif motif == "neon":
        # Anneaux néon empilés et barres verticales lumineuses.
        for k in range(3):
            c.torus(f"neon_{k}", 0.3 - k * 0.07, 0.03, M["glow"], loc=(0, -0.1, 2.62 + k * 0.13), rot=(math.pi / 2, 0, 0), parent=root, major_segments=32)
        for sx in (-1, 1):
            c.cylinder("tube_neon", 0.03, 0.03, 0.62, M["glow"], loc=(sx * 0.56, -0.3, 1.55), parent=root, segments=12)
            c.sphere("boule_neon", 0.07, M["glow"], loc=(sx * 0.56, -0.3, 1.9), parent=root, segments=12, rings=8)
    elif motif == "pirate":
        # Roue de navire, crâne doré et pièces.
        c.torus("roue", 0.3, 0.04, G, loc=(0, -0.1, 2.82), rot=(math.pi / 2, 0, 0), parent=root, major_segments=28)
        for k in range(8):
            a = k * math.pi / 4
            c.box("rayon_roue", (0.04, 0.04, 0.5), G, loc=(0, -0.1, 2.82), rot=(0, a, 0), parent=root, bevel=0.01)
        c.sphere("crane", 0.17, E, loc=(0, -0.16, 2.82), parent=root, segments=18, rings=12, scale=(1, 0.75, 1.05))
        for sx in (-1, 1):
            c.torus("canon", 0.09, 0.04, M["dark"], loc=(sx * 0.46, -0.28, 2.08), rot=(0, math.pi / 2, 0), parent=root, major_segments=18)
    elif motif == "diamond":
        # Diamant taillé à facettes et petits éclats bleus.
        c.prism("diamant", [(-0.3, 0.1), (0.3, 0.1), (0.2, 0.22), (0, 0.52), (-0.2, 0.22)], 0.07, E, loc=(0, -0.1, 2.6), rot=(math.radians(90), 0, 0), parent=root, bevel=0.025)
        c.prism("diamant_facette", [(-0.18, 0.22), (0.18, 0.22), (0, 0.42)], 0.08, M["bulb"], loc=(0, -0.1, 2.6), rot=(math.radians(90), 0, 0), parent=root)
        for sx in (-1, 1):
            c.prism("eclat", [(0, 0.16), (0.09, 0), (-0.09, 0)], 0.04, E, loc=(sx * 0.44, -0.1, 2.74), rot=(math.radians(90), 0, 0), parent=root)


def _door_relief(M, root, motif, colors):
    """Relief décoratif sur la porte inférieure et les flancs (identité visuelle)."""
    P = M["panel"]
    G = M["gold"]
    E = M["emblem"]
    # Cadre doré de la porte.
    for z in (0.27, 0.85):
        c.box("cadre_porte_h", (0.72, 0.03, 0.028), G, loc=(0, -0.42, z), parent=root, bevel=0.008)
    for sx in (-1, 1):
        c.box("cadre_porte_v", (0.028, 0.03, 0.58), G, loc=(sx * 0.36, -0.42, 0.56), parent=root, bevel=0.008)
    # Bandeau de laque sombre au centre de la porte.
    c.box("panneau_porte", (0.66, 0.035, 0.5), P, loc=(0, -0.41, 0.56), parent=root, bevel=0.015)
    if motif in ("classic", "sevens", "neon", "fortune"):
        for k in range(3):
            c.cylinder(f"medaillon_{k}", 0.07, 0.07, 0.03, E if k == 1 else G, loc=(-0.17 + k * 0.17, -0.44, 0.56), rot=(math.pi / 2, 0, 0), parent=root, segments=20)
    elif motif in ("egypt", "dragon", "pirate", "mythic"):
        c.prism("logo_porte", [(-0.2, -0.14), (0.2, -0.14), (0.26, 0.0), (0.2, 0.14), (-0.2, 0.14), (-0.26, 0.0)], 0.035, G, loc=(0, -0.43, 0.56), rot=(math.radians(90), 0, 0), parent=root, bevel=0.02)
        c.sphere("logo_gemme", 0.1, E, loc=(0, -0.46, 0.56), parent=root, segments=16, rings=10, scale=(1.2, 0.45, 1))
    else:
        c.torus("logo_anneau", 0.17, 0.03, E, loc=(0, -0.44, 0.56), rot=(math.pi / 2, 0, 0), parent=root, major_segments=28)
        c.prism("logo_diamant", [(-0.1, -0.02), (0, -0.14), (0.1, -0.02), (0, 0.14)], 0.03, G, loc=(0, -0.45, 0.56), rot=(math.radians(90), 0, 0), parent=root)


def build(theme) -> None:
    mid, accent, em, body, panel, glow, motif = theme
    c.reset()
    root = c.root(f"SlotMachine_{mid}")
    M = _materials(theme)

    # ---- Socle doré et plinthe.
    c.box("socle", (1.06, 0.88, 0.12), M["gold"], loc=(0, 0, 0.06), parent=root, bevel=0.035, bevel_segments=3)
    c.box("plinthe", (0.96, 0.8, 0.06), M["dark"], loc=(0, 0, 0.14), parent=root, bevel=0.015)
    c.box("plinthe_neon", (0.86, 0.03, 0.03), M["glow"], loc=(0, -0.43, 0.06), parent=root, bevel=0.008)

    # ---- Armoire laquée au corps bombé : flancs galbés, pilastres tournés, moulures.
    c.box("armoire", (0.98, 0.78, 1.0), M["body"], loc=(0, 0, 0.64), parent=root, bevel=0.075, bevel_segments=4, subsurf=0, smooth=True)
    for sx in (-1, 1):
        # Flanc renflé (demi-coque bombée) pour casser la ligne droite de la caisse.
        c.sphere(f"flanc_bombe_{sx}", 0.5, M["body"], loc=(sx * 0.47, 0.02, 0.66), parent=root, segments=18, rings=10, scale=(0.22, 0.82, 1.08))
        # Pilastres tournés aux angles avant, chapiteaux et bases dorés.
        c.lathe(f"pilastre_{sx}", [(0.0, 0.0), (0.06, 0.0), (0.075, 0.05), (0.055, 0.12), (0.065, 0.35), (0.05, 0.5), (0.065, 0.62), (0.055, 0.78), (0.08, 0.84), (0.07, 0.88), (0.0, 0.9)], M["panel"], loc=(sx * 0.42, -0.4, 0.17), parent=root, segments=12)
        c.torus(f"pilastre_bague_{sx}", 0.075, 0.018, M["gold"], loc=(sx * 0.42, -0.4, 0.42), parent=root, major_segments=14, minor_segments=4)
        c.torus(f"pilastre_bague2_{sx}", 0.075, 0.018, M["gold"], loc=(sx * 0.42, -0.4, 0.82), parent=root, major_segments=14, minor_segments=4)
        c.sphere(f"pilastre_chapiteau_{sx}", 0.07, M["gold"], loc=(sx * 0.42, -0.4, 1.09), parent=root, segments=10, rings=6, scale=(1.1, 1.1, 0.7))
        # Grille d'aération chromée sur le flanc (lamelles).
        for k in range(4):
            c.box(f"grille_flanc_{sx}_{k}", (0.03, 0.34, 0.024), M["chrome"], loc=(sx * 0.585, 0.02, 0.36 + k * 0.05), parent=root, bevel=0.008)
        # Petite vitre de flanc encadrée d'or.
        c.box(f"vitre_flanc_{sx}", (0.02, 0.3, 0.22), M["glass"], loc=(sx * 0.595, 0.02, 0.78), parent=root, bevel=0.03, bevel_segments=2)
        for sy in (-1, 1):
            c.box(f"vitre_flanc_montant_{sx}_{sy}", (0.03, 0.03, 0.26), M["gold"], loc=(sx * 0.6, 0.02 + sy * 0.165, 0.78), parent=root, bevel=0.008)
        for dz in (-0.13, 0.13):
            c.box(f"vitre_flanc_traverse_{sx}_{dz}", (0.03, 0.36, 0.03), M["gold"], loc=(sx * 0.6, 0.02, 0.78 + dz), parent=root, bevel=0.008)
    c.box("porte", (0.82, 0.06, 0.64), M["body"], loc=(0, -0.385, 0.56), parent=root, bevel=0.025, bevel_segments=3, smooth=True)
    # Moulure basse ceinturant l'armoire.
    c.box("moulure_basse", (1.14, 0.92, 0.06), M["panel"], loc=(0, 0, 0.2), parent=root, bevel=0.035, bevel_segments=3, smooth=True)
    c.box("moulure_basse_or", (1.16, 0.94, 0.022), M["gold"], loc=(0, 0, 0.235), parent=root, bevel=0.01)
    # Bandes latérales lumineuses et néons de flanc.
    for sx in (-1, 1):
        c.box("bande_laterale", (0.026, 0.86, 1.02), M["accent"], loc=(sx * 0.495, 0, 0.64), parent=root, bevel=0.01)
        c.box("neon_flanc", (0.018, 0.05, 0.9), M["glow"], loc=(sx * 0.512, -0.32, 1.32), parent=root, bevel=0.006)
        c.box("neon_bandeau", (0.018, 0.04, 0.34), M["glow"], loc=(sx * 0.548, -0.01, 2.26), parent=root, bevel=0.006)
        # Ailette décorative sur le haut du flanc.
        c.prism("ailette", [(0, 0), (0.16, 0), (0.16, 0.06), (0.05, 0.2), (0, 0.2)], 0.05, M["gold"], loc=(sx * 0.5, -0.36, 1.5), rot=(0, sx * math.radians(90), 0), parent=root, bevel=0.012)

    # ---- Cadre des rouleaux (ouverture 0.86 × 0.54, centre Z 1.6, Y -0.36).
    c.box("cadre_haut", (1.02, 0.12, 0.14), M["body"], loc=(0, -0.36, 1.94), parent=root, bevel=0.035, bevel_segments=3, smooth=True)
    c.box("cadre_bas", (1.02, 0.12, 0.14), M["body"], loc=(0, -0.36, 1.26), parent=root, bevel=0.035, bevel_segments=3, smooth=True)
    for sx in (-1, 1):
        c.box("cadre_montant", (0.08, 0.12, 0.54), M["body"], loc=(sx * 0.47, -0.36, 1.6), parent=root, bevel=0.025, bevel_segments=3, smooth=True)
    # Liserés dorés autour de la fenêtre.
    for z in (1.872, 1.328):
        c.box("liseré_h", (1.05, 0.03, 0.032), M["gold"], loc=(0, -0.425, z), parent=root, bevel=0.009)
    for sx in (-1, 1):
        c.box("liseré_v", (0.032, 0.03, 0.575), M["gold"], loc=(sx * 0.445, -0.425, 1.6), parent=root, bevel=0.009)
    # Coffre sombre derrière les rouleaux.
    c.box("coffre", (0.92, 0.06, 0.62), M["dark"], loc=(0, 0.24, 1.6), parent=root, bevel=0.01)
    # Masques noirs autour de l'ouverture.
    for z in (1.6 + 0.37, 1.6 - 0.37):
        c.box("masque_h", (1.0, 0.014, 0.2), M["mask"], loc=(0, -0.338, z), parent=root)
    for sx in (-1, 1):
        c.box("masque_v", (0.14, 0.014, 0.54), M["mask"], loc=(sx * 0.57, -0.338, 1.6), parent=root)
    # Toit de la niche.
    c.box("toit_niche", (1.04, 0.58, 0.16), M["body"], loc=(0, -0.06, 2.07), parent=root, bevel=0.045, bevel_segments=3, smooth=True)
    for sx in (-1, 1):
        c.box("flanc_niche", (0.06, 0.46, 0.72), M["body"], loc=(sx * 0.5, -0.14, 1.62), parent=root, bevel=0.02, bevel_segments=2, smooth=True)
    # Ampoules LED autour de la fenêtre (deux rangées + colonnes latérales).
    _bulbs_row(M, root, -0.44, 1.99, 9, 0.94)
    _bulbs_row(M, root, -0.44, 1.21, 9, 0.94)
    for sx in (-1, 1):
        for k in range(7):
            c.sphere(f"ampoule_col_{sx}_{k}", 0.022, M["bulb"], loc=(sx * 0.475, -0.435, 1.32 + k * 0.095), parent=root, segments=8, rings=6)
    # Barillets chromés (grille de haut-parleur) au-dessus du bandeau.
    for k in range(5):
        c.box(f"grille_bandeau_{k}", (0.5, 0.025, 0.018), M["chrome"], loc=(0, -0.385, 2.09 + k * 0.022), parent=root, bevel=0.006)

    # ---- Bandeau supérieur bombé, couronne étagée et emblème.
    c.box("bandeau", (1.06, 0.52, 0.5), M["body"], loc=(0, -0.1, 2.26), parent=root, bevel=0.08, bevel_segments=5, smooth=True, subsurf=1)
    c.box("bandeau_plaque", (0.96, 0.03, 0.38), M["panel"], loc=(0, -0.362, 2.26), parent=root, bevel=0.012)
    for z in (2.47, 2.05):
        c.box("bandeau_liseré", (1.0, 0.025, 0.026), M["gold"], loc=(0, -0.375, z), parent=root, bevel=0.008)
    for sx in (-1, 1):
        c.box(f"bandeau_vitre_{sx}", (0.014, 0.014, 0.3), M["glass"], loc=(sx * 0.3, -0.37, 2.26), parent=root)
        c.torus(f"bandeau_vitre_or_{sx}", 0.12, 0.014, M["gold"], loc=(sx * 0.3, -0.385, 2.26), rot=(math.pi / 2, 0, 0), parent=root, major_segments=16, minor_segments=4)
    # Couronne en trois gradins : laque, or, laque, avec fronton en doucine.
    c.box("couronne", (1.12, 0.56, 0.07), M["gold"], loc=(0, -0.1, 2.52), parent=root, bevel=0.032, bevel_segments=3)
    c.box("couronne_2", (0.98, 0.48, 0.06), M["panel"], loc=(0, -0.1, 2.58), parent=root, bevel=0.03, bevel_segments=3, smooth=True)
    c.box("couronne_3", (0.82, 0.4, 0.05), M["gold"], loc=(0, -0.1, 2.63), parent=root, bevel=0.028, bevel_segments=3)
    c.prism("fronton", [(-0.36, 0.0), (0.36, 0.0), (0.28, 0.09), (0.0, 0.17), (-0.28, 0.09)], 0.36, M["body"], loc=(0, -0.1, 2.67), rot=(math.radians(90), 0, 0), parent=root, bevel=0.03, bevel_segments=3, smooth=True)
    for sx in (-1, 1):
        c.sphere("boulet", 0.06, M["gold"], loc=(sx * 0.52, -0.1, 2.6), parent=root, segments=14, rings=8)
        c.sphere("boulet_neon", 0.03, M["bulb"], loc=(sx * 0.52, -0.16, 2.6), parent=root, segments=8, rings=6)
        c.lathe(f"finial_{sx}", [(0.0, 2.63), (0.035, 2.66), (0.05, 2.74), (0.025, 2.82), (0.0, 2.86)], M["gold_bright" if "gold_bright" in M else "gold"], loc=(sx * 0.34, -0.1, 0), parent=root, segments=10)
    _emblem(M, root, motif)

    # ---- Pupitre de commandes.
    c.box("pupitre", (1.06, 0.3, 0.09), M["body"], loc=(0, -0.46, 1.2), parent=root, bevel=0.03, bevel_segments=3, smooth=True)
    c.box("pupitre_liseré", (1.07, 0.03, 0.024), M["gold"], loc=(0, -0.605, 1.245), parent=root, bevel=0.008)
    # Bouton SPIN et trois boutons dorés.
    c.cylinder("bouton_spin", 0.085, 0.075, 0.05, M["accent"], loc=(0.34, -0.47, 1.27), parent=root, segments=24, bevel=0.012)
    c.sphere("bouton_spin_dome", 0.07, M["accent"], loc=(0.34, -0.47, 1.29), parent=root, segments=20, rings=10, scale=(1, 1, 0.5))
    for i in range(3):
        c.cylinder(f"bouton_{i}", 0.036, 0.032, 0.04, M["gold"], loc=(-0.34 + i * 0.1, -0.47, 1.27), parent=root, segments=16, bevel=0.01)
        c.sphere(f"bouton_gemme_{i}", 0.022, M["glow"], loc=(-0.34 + i * 0.1, -0.47, 1.295), parent=root, segments=10, rings=6)
    # Fente à pièces, trappe et bac de sortie.
    c.box("bac", (0.5, 0.07, 0.09), M["gold"], loc=(0, -0.42, 0.92), parent=root, bevel=0.025, bevel_segments=3)
    c.box("bac_creux", (0.4, 0.05, 0.045), M["dark"], loc=(0, -0.45, 0.935), parent=root, bevel=0.01)
    c.box("bac_rebord", (0.44, 0.02, 0.018), M["chrome"], loc=(0, -0.475, 0.962), parent=root, bevel=0.007)
    c.box("fente_plaque", (0.18, 0.03, 0.11), M["brass"], loc=(0.3, -0.43, 1.1), parent=root, bevel=0.02, bevel_segments=2)
    c.box("fente", (0.095, 0.03, 0.018), M["mask"], loc=(0.3, -0.45, 1.11), parent=root, bevel=0.006)
    c.torus("fente_anneau", 0.07, 0.012, M["gold"], loc=(0.3, -0.44, 1.1), rot=(math.pi / 2, 0, 0), parent=root, major_segments=16, minor_segments=4)
    # Rondelles dorées autour des boutons du pupitre.
    for i in range(3):
        c.torus(f"bouton_bague_{i}", 0.048, 0.012, M["brass"], loc=(-0.34 + i * 0.1, -0.47, 1.265), parent=root, major_segments=14, minor_segments=4)
    c.torus("bouton_spin_bague", 0.098, 0.016, M["gold"], loc=(0.34, -0.47, 1.26), parent=root, major_segments=20, minor_segments=5)
    for sx in (-1, 1):
        # Haut-parleurs latéraux du pupitre (grille à lamelles).
        for k in range(3):
            c.box(f"pupitre_grille_{sx}_{k}", (0.12, 0.02, 0.016), M["chrome"], loc=(sx * 0.48, -0.6, 1.2 + k * 0.026), parent=root, bevel=0.005)
        c.sphere(f"pupitre_vis_{sx}", 0.018, M["gold"], loc=(sx * 0.5, -0.605, 1.235), parent=root, segments=8, rings=6)

    # ---- Levier.
    c.cylinder("levier_base", 0.07, 0.08, 0.09, M["gold"], loc=(0.55, -0.1, 1.42), rot=(math.pi / 2, 0, 0), parent=root, segments=20, bevel=0.015)
    c.cylinder("levier_tige", 0.024, 0.028, 0.58, M["chrome"], loc=(0.63, -0.1, 1.67), rot=(0, 0.22, 0), parent=root, segments=14)
    c.sphere("levier_boule", 0.075, M["accent"], loc=(0.70, -0.1, 1.96), parent=root, segments=20, rings=14)

    # ---- Reliefs de la porte (identité du thème).
    _door_relief(M, root, motif, (accent, glow))

    # ---- Arête lumineuse de séparation armoire / pupitre.
    c.box("liseré_pupitre", (0.98, 0.03, 0.025), M["glow"], loc=(0, -0.39, 1.1), parent=root, bevel=0.008)

    c.export(f"slot_{mid}", "public/models", uv=False)


def build_all(out_dir_unused=None) -> None:
    for theme in THEMES:
        build(theme)

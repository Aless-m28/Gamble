"""
Modèles Blender de la Phase bonus 8 : machine de poker vidéo, machine à
boules de bingo et roue de la fortune quotidienne. Exportés dans
public/models. Le jeu garde un rendu procédural de secours si un GLB manque.

Repères : X = largeur, -Y = avant (devient +Z dans Three.js), Z = hauteur.
Phase 17 : formes bombées (lathe, biseaux), grilles en tubes, ampoules,
plusieurs matériaux par objet (un maillage = un matériau pour la fusion).
"""

from __future__ import annotations

import math

import common as c


def _mats():
    c.material("bp_body", "#14101f", metallic=0.35, roughness=0.22, coat=1.0)
    c.material("bp_panel", "#1c1430", metallic=0.3, roughness=0.35, coat=0.6)
    c.material("bp_gold", "#e7b64a", metallic=1.0, roughness=0.2)
    c.material("bp_chrome", "#d8dde6", metallic=1.0, roughness=0.08)
    c.material("bp_red", "#c8102e", metallic=0.4, roughness=0.3, emission="#ff2a44", strength=1.2)
    c.material("bp_blue", "#1f5a9a", metallic=0.4, roughness=0.3, emission="#5ab4ff", strength=1.4)
    c.material("bp_green", "#1f8a4c", metallic=0.4, roughness=0.3, emission="#2ee07a", strength=1.4)
    c.material("bp_glow", "#ffe2a0", roughness=0.25, emission="#ffd45e", strength=3.4)
    c.material("bp_glass", "#cfe6ff", roughness=0.05, metallic=0.0, emission="#5aa0ff", strength=0.6)
    c.material("bp_dark", "#08080c", metallic=0.3, roughness=0.6)
    c.material("bp_ivory", "#f4efe2", metallic=0.0, roughness=0.45)


def _bulbs_row(parent, xs, y, z, r=0.028, mat="bp_glow"):
    for i, x in enumerate(xs):
        c.sphere(f"ampoule_{i}", r, mat, loc=(x, y, z), parent=parent, segments=8, rings=5)


def build_video_poker() -> None:
    """Borne de poker vidéo : socle mouluré, colonne bombée, écran incliné à capot, pupitre, néons."""
    c.reset()
    root = c.root("video_poker")
    _mats()
    # Socle tourné et plinthe.
    c.lathe("socle", [(0.0, 0.0), (0.62, 0.0), (0.68, 0.03), (0.68, 0.1), (0.62, 0.14), (0.0, 0.16)], "bp_dark", loc=(0, 0, 0.0), parent=root, segments=24, scale=(1.0, 0.7, 1.0))
    c.torus("socle_or", 0.64, 0.022, "bp_gold", loc=(0, 0, 0.13), parent=root, major_segments=24, minor_segments=5)
    # Colonne bombée (profil lathe) et panneau de façade.
    c.lathe(
        "colonne",
        [(0.0, 0.0), (0.56, 0.0), (0.6, 0.06), (0.56, 0.22), (0.52, 0.6), (0.5, 0.9), (0.46, 1.0), (0.0, 1.02)],
        "bp_body",
        loc=(0, 0.06, 0.14),
        parent=root,
        segments=20,
        scale=(1.0, 0.75, 1.0),
    )
    c.box("facade", (0.78, 0.05, 0.72), "bp_panel", loc=(0, -0.32, 0.68), parent=root, bevel=0.03, smooth=True)
    for sx in (-1, 1):
        c.box(f"facade_liseré_{sx}", (0.03, 0.025, 0.66), "bp_gold", loc=(sx * 0.36, -0.35, 0.68), parent=root, bevel=0.008)
    c.box("facade_bas", (0.6, 0.04, 0.06), "bp_dark", loc=(0, -0.35, 0.36), parent=root, bevel=0.015)
    c.box("retour_monnaie", (0.34, 0.06, 0.12), "bp_chrome", loc=(-0.14, -0.36, 0.48), parent=root, bevel=0.025)
    c.box("fente_monnaie", (0.16, 0.02, 0.025), "bp_dark", loc=(0.22, -0.37, 0.62), parent=root, bevel=0.005)
    # Écran incliné : cadre bombé, vitre, cartes lumineuses, capot supérieur.
    tilt = math.radians(-12)
    c.box("ecran_cadre", (1.06, 0.14, 0.8), "bp_gold", loc=(0, -0.24, 1.5), rot=(tilt, 0, 0), parent=root, bevel=0.06, smooth=True)
    c.box("ecran_cadre_in", (0.98, 0.06, 0.72), "bp_body", loc=(0, -0.31, 1.5), rot=(tilt, 0, 0), parent=root, bevel=0.04, smooth=True)
    c.box("ecran", (0.9, 0.03, 0.64), "bp_glass", loc=(0, -0.35, 1.5), rot=(tilt, 0, 0), parent=root, bevel=0.02)
    for i in range(5):
        x = -0.34 + i * 0.17
        c.box(f"carte_{i}", (0.14, 0.025, 0.2), "bp_glow", loc=(x, -0.37, 1.48), rot=(tilt, 0, 0), parent=root, bevel=0.02, smooth=True)
        c.box(f"carte_lisere_{i}", (0.15, 0.02, 0.015), "bp_ivory", loc=(x, -0.385, 1.58), rot=(tilt, 0, 0), parent=root, bevel=0.004)
    # Capot supérieur cintré et bandeau de titre.
    c.lathe("capot", [(0.0, 0.0), (0.56, 0.0), (0.56, 0.08), (0.48, 0.16), (0.3, 0.22), (0.0, 0.24)], "bp_red", loc=(0, 0.14, 1.98), parent=root, rot=(math.radians(-8), 0, 0), segments=20, scale=(1.0, 0.55, 1.0))
    c.torus("capot_or", 0.5, 0.03, "bp_gold", loc=(0, 0.02, 2.12), parent=root, major_segments=24, minor_segments=5)
    c.box("bandeau", (1.1, 0.14, 0.22), "bp_panel", loc=(0, -0.22, 1.98), parent=root, bevel=0.05, smooth=True)
    c.box("bandeau_or", (1.14, 0.05, 0.045), "bp_gold", loc=(0, -0.3, 1.88), parent=root, bevel=0.015)
    c.sphere("enseigne", 0.11, "bp_glow", loc=(0, -0.33, 1.99), parent=root, segments=14, rings=8)
    c.torus("enseigne_anneau", 0.15, 0.025, "bp_red", loc=(0, -0.3, 1.99), rot=(math.pi / 2, 0, 0), parent=root, major_segments=20, minor_segments=4)
    _bulbs_row(root, (-0.44, -0.3, 0.3, 0.44), -0.31, 2.0, 0.032)
    # Pupitre incliné : boutons tournés avec collerette, gros bouton rouge.
    c.box("pupitre", (1.12, 0.52, 0.14), "bp_panel", loc=(0, -0.55, 1.06), rot=(math.radians(18), 0, 0), parent=root, bevel=0.05, smooth=True)
    c.box("pupitre_or", (1.16, 0.54, 0.025), "bp_gold", loc=(0, -0.55, 1.0), rot=(math.radians(18), 0, 0), parent=root, bevel=0.012)
    for i, mat in enumerate(("bp_gold", "bp_red", "bp_blue", "bp_green")):
        x = -0.36 + i * 0.24
        c.lathe(f"bouton_{i}", [(0.0, 0.0), (0.065, 0.0), (0.065, 0.016), (0.05, 0.03), (0.035, 0.05), (0.0, 0.055)], mat, loc=(x, -0.6, 1.12), rot=(math.radians(18), 0, 0), parent=root, segments=16)
        c.torus(f"bouton_bague_{i}", 0.066, 0.012, "bp_chrome", loc=(x, -0.6, 1.13), rot=(math.radians(18), 0, 0), parent=root, major_segments=16, minor_segments=4)
    c.lathe("retour", [(0.0, 0.0), (0.16, 0.0), (0.2, 0.04), (0.18, 0.1), (0.12, 0.12), (0.0, 0.12)], "bp_gold", loc=(0.42, -0.55, 1.1), rot=(math.radians(18), 0, 0), parent=root, segments=18)
    c.sphere("retour_joyau", 0.08, "bp_red", loc=(0.42, -0.56, 1.22), parent=root, segments=10, rings=6)
    # Néons latéraux et grille d'aération.
    for sx in (-1, 1):
        c.box(f"neon_{sx}", (0.05, 0.06, 0.86), "bp_red", loc=(sx * 0.56, -0.22, 1.5), parent=root, bevel=0.02, smooth=True)
        c.sphere(f"neon_bout_{sx}", 0.045, "bp_glow", loc=(sx * 0.56, -0.24, 1.92), parent=root, segments=8, rings=5)
        c.sphere(f"neon_bas_{sx}", 0.045, "bp_glow", loc=(sx * 0.56, -0.24, 1.08), parent=root, segments=8, rings=5)
    for j in range(5):
        c.cylinder(f"grille_{j}", 0.012, 0.012, 0.5, "bp_chrome", loc=(0.06 * 0 - 0.02 + j * 0.045, -0.345, 0.82), rot=(0, math.pi / 2, 0), parent=root, segments=6)
    c.export("video_poker", "public/models", uv=True)


def build_bingo_machine() -> None:
    """Machine à boules de bingo : cage sphérique à grille en tubes, socle mouluré, goulotte, ampoules."""
    c.reset()
    root = c.root("bingo_machine")
    _mats()
    # Socle mouluré et façade lumineuse.
    c.lathe("socle", [(0.0, 0.0), (0.6, 0.0), (0.66, 0.04), (0.66, 0.14), (0.6, 0.2), (0.5, 0.26), (0.0, 0.28)], "bp_dark", loc=(0, 0, 0.0), parent=root, segments=24, scale=(1.0, 0.85, 1.0))
    c.torus("socle_or", 0.62, 0.03, "bp_gold", loc=(0, 0, 0.2), parent=root, major_segments=24, minor_segments=5)
    c.box("socle_avant", (0.9, 0.07, 0.16), "bp_blue", loc=(0, -0.52, 0.14), parent=root, bevel=0.03, smooth=True)
    c.box("socle_grille", (0.48, 0.03, 0.09), "bp_dark", loc=(0, -0.56, 0.14), parent=root, bevel=0.015)
    for j in range(5):
        c.cylinder(f"grille_barre_{j}", 0.009, 0.009, 0.46, "bp_chrome", loc=(0, -0.58, 0.11 + j * 0.015), rot=(0, math.pi / 2, 0), parent=root, segments=5)
    # Piédestal tourné : fut bulbé, collerettes, bases dorées.
    c.lathe(
        "pedestal",
        [(0.0, 0.0), (0.42, 0.0), (0.44, 0.04), (0.34, 0.1), (0.26, 0.16), (0.24, 0.26), (0.3, 0.32), (0.24, 0.38), (0.2, 0.42), (0.0, 0.42)],
        "bp_gold",
        loc=(0, 0, 0.24),
        parent=root,
        segments=24,
    )
    c.torus("pedestal_bague", 0.27, 0.03, "bp_red", loc=(0, 0, 0.56), parent=root, major_segments=24, minor_segments=5)
    # Support de la cage (cuvette tournée).
    c.lathe("cuvette", [(0.0, 0.0), (0.3, 0.0), (0.42, 0.05), (0.46, 0.12), (0.4, 0.13), (0.3, 0.06), (0.0, 0.05)], "bp_gold", loc=(0, 0, 0.62), parent=root, segments=24)
    # Cage : sphère de verre + armature (tore + grille en tubes méridiens et parallèles).
    cz = 1.24
    c.sphere("cage", 0.52, "bp_glass", loc=(0, 0, cz), parent=root, segments=24, rings=14)
    c.torus("cerclage_h", 0.54, 0.035, "bp_gold", loc=(0, 0, cz), rot=(math.pi / 2, 0, 0), parent=root, major_segments=28, minor_segments=6)
    c.torus("cerclage_v", 0.54, 0.03, "bp_gold", loc=(0, 0, cz), rot=(0, 0, 0), parent=root, major_segments=28, minor_segments=5)
    c.torus("cerclage_v2", 0.54, 0.03, "bp_gold", loc=(0, 0, cz), rot=(0, math.pi / 2, 0), parent=root, major_segments=28, minor_segments=5)
    # Grille : 6 cercles parallèles en tubes fins (lathe non fermé -> tores inclinés).
    for k in range(-2, 3):
        zz = cz + k * 0.15
        rr = math.sqrt(max(0.01, 0.53 * 0.53 - (k * 0.15) ** 2))
        c.torus(f"grille_h_{k}", rr, 0.016, "bp_gold", loc=(0, 0, zz), rot=(math.pi / 2, 0, 0), parent=root, major_segments=24, minor_segments=4)
    for i in range(6):
        a = (i / 6) * math.pi
        c.torus(f"grille_m_{i}", 0.53, 0.015, "bp_chrome", loc=(0, 0, cz), rot=(0, a, 0), parent=root, major_segments=24, minor_segments=4)
    # Axe, manivelle et poignée tournée.
    c.cylinder("axe", 0.05, 0.05, 1.04, "bp_chrome", loc=(0, 0, cz), rot=(math.radians(90), 0, 0), parent=root, segments=12)
    c.cylinder("manivelle", 0.03, 0.03, 0.3, "bp_gold", loc=(0, 0.62, cz), rot=(math.radians(90), 0, 0), parent=root, segments=10)
    c.lathe("poignee", [(0.0, 0.0), (0.06, 0.0), (0.08, 0.03), (0.07, 0.1), (0.04, 0.14), (0.0, 0.15)], "bp_red", loc=(0, 0.74, cz), rot=(math.radians(90), 0, 0), parent=root, segments=14)
    c.sphere("poignee_bout", 0.05, "bp_gold", loc=(0, 0.9, cz), parent=root, segments=10, rings=6)
    # Boules colorées à l'intérieur (avec reflet ivoire pour lire les boules).
    balls = [(-0.2, -0.12, 1.04, "bp_red"), (0.18, -0.1, 1.08, "bp_blue"), (-0.05, 0.14, 1.02, "bp_green"), (0.22, 0.16, 1.26, "bp_glow"), (-0.24, 0.12, 1.32, "bp_red"), (0.02, -0.2, 1.38, "bp_blue"), (-0.12, -0.08, 1.5, "bp_green"), (0.16, 0.02, 1.48, "bp_gold")]
    for i, (x, y, z, mat) in enumerate(balls):
        c.sphere(f"boule_{i}", 0.085, mat, loc=(x, y, z), parent=root, segments=12, rings=8)
        c.sphere(f"boule_reflet_{i}", 0.02, "bp_ivory", loc=(x + 0.03, y - 0.065, z + 0.04), parent=root, segments=6, rings=4)
    # Fronton lumineux, lettres lumineuses, goulotte de sortie et couronne d'ampoules.
    c.box("fronton", (0.92, 0.14, 0.36), "bp_panel", loc=(0, -0.5, 0.58), parent=root, bevel=0.06, smooth=True)
    c.box("fronton_or", (0.96, 0.05, 0.04), "bp_gold", loc=(0, -0.56, 0.77), parent=root, bevel=0.012)
    for i in range(5):
        x = -0.32 + i * 0.16
        c.lathe(f"letter_{i}", [(0.0, 0.0), (0.06, 0.0), (0.055, 0.03), (0.03, 0.05), (0.0, 0.055)], "bp_glow", loc=(x, -0.58, 0.52), rot=(math.pi / 2, 0, 0), parent=root, segments=10)
    c.lathe("tuyau", [(0.0, 0.0), (0.07, 0.0), (0.07, 0.2), (0.09, 0.32), (0.11, 0.36), (0.09, 0.38), (0.0, 0.38)], "bp_chrome", loc=(0.36, -0.2, 0.72), rot=(math.radians(35), 0, 0), parent=root, segments=12)
    c.box("bac_sortie", (0.26, 0.2, 0.05), "bp_gold", loc=(0.4, -0.33, 0.78), rot=(math.radians(35), 0, 0), parent=root, bevel=0.02)
    for i in range(5):
        a = -math.pi * 0.5 + (i - 2) * 0.42
        c.sphere(f"couronne_ampoule_{i}", 0.04, "bp_glow", loc=(math.cos(a) * 0.56, 0.0, 0.62 + abs(math.sin(a)) * 0.12), parent=root, segments=8, rings=5)
    # Bandeau "BINGO" supérieur.
    c.box("bandeau", (0.8, 0.1, 0.16), "bp_red", loc=(0, 0.0, 1.86), parent=root, bevel=0.04, smooth=True)
    c.torus("bandeau_or", 0.1, 0.02, "bp_gold", loc=(0, -0.06, 1.86), rot=(math.pi / 2, 0, 0), parent=root, major_segments=14, minor_segments=4)
    c.export("bingo_machine", "public/models", uv=True)


def build_daily_wheel() -> None:
    """Roue de la fortune quotidienne : roue à rayons et ampoules, pied mouluré, pointeur doré."""
    c.reset()
    root = c.root("daily_wheel")
    _mats()
    # Base moulurée à patins et colonne tournée.
    c.lathe("base", [(0.0, 0.0), (0.46, 0.0), (0.54, 0.03), (0.54, 0.1), (0.48, 0.14), (0.34, 0.16), (0.0, 0.16)], "bp_dark", loc=(0, 0, 0.0), parent=root, segments=24, scale=(1.0, 0.72, 1.0))
    c.torus("base_or", 0.5, 0.025, "bp_gold", loc=(0, 0, 0.12), parent=root, major_segments=24, minor_segments=5)
    for sx in (-1, 1):
        c.sphere(f"pied_{sx}", 0.07, "bp_gold", loc=(sx * 0.42, 0, 0.03), parent=root, scale=(1, 1.2, 0.6), segments=8, rings=5)
    c.lathe(
        "pied",
        [(0.0, 0.0), (0.3, 0.0), (0.26, 0.05), (0.16, 0.12), (0.12, 0.24), (0.18, 0.36), (0.12, 0.5), (0.08, 0.66), (0.14, 0.78), (0.2, 0.86), (0.0, 0.9)],
        "bp_gold",
        loc=(0, 0, 0.16),
        parent=root,
        segments=20,
    )
    for z, r in ((0.36, 0.17), (0.56, 0.14), (0.82, 0.13), (1.0, 0.19)):
        c.torus(f"pied_bague_{int(z * 100)}", r, 0.022, "bp_red" if z in (0.56, 1.0) else "bp_chrome", loc=(0, 0, z), parent=root, major_segments=18, minor_segments=4)
    c.cylinder("colonne", 0.075, 0.075, 0.36, "bp_chrome", loc=(0, 0, 1.2), parent=root, segments=12)
    # Roue inclinée : jante tournée, secteurs en parts, rayons et ampoules.
    tilt = math.radians(-12)
    wz = 1.86
    c.lathe("jante", [(0.74, -0.06), (0.86, -0.05), (0.92, 0.0), (0.86, 0.05), (0.74, 0.06)], "bp_gold", loc=(0, -0.05, wz), rot=(math.pi / 2 + tilt, 0, 0), parent=root, segments=32, closed=False)
    c.lathe("jante_fond", [(0.0, 0.0), (0.74, 0.0), (0.74, 0.04), (0.0, 0.04)], "bp_dark", loc=(0, -0.02, wz), rot=(math.pi / 2 + tilt, 0, 0), parent=root, segments=24)
    colors = ("bp_red", "bp_blue", "bp_green", "bp_gold", "bp_red", "bp_blue", "bp_green", "bp_gold")
    for i, mat in enumerate(colors):
        a0 = (i / 8) * math.tau
        a1 = ((i + 1) / 8) * math.tau
        pts = [(math.cos(a0) * 0.18, math.sin(a0) * 0.18), (math.cos(a0) * 0.72, math.sin(a0) * 0.72), (math.cos((a0 + a1) / 2) * 0.72, math.sin((a0 + a1) / 2) * 0.72), (math.cos(a1) * 0.72, math.sin(a1) * 0.72), (math.cos(a1) * 0.18, math.sin(a1) * 0.18)]
        c.prism(f"secteur_{i}", pts, 0.04, "bp_ivory", loc=(0, -0.05, wz), rot=(math.pi / 2 + tilt, 0, 0), parent=root, bevel=0.006)
        c.box(f"secteur_face_{i}", (0.34, 0.05, 0.014), mat, loc=(math.cos((a0 + a1) / 2) * 0.44, -0.085 - math.sin((a0 + a1) / 2) * 0.05, wz + math.sin((a0 + a1) / 2) * 0.44), rot=(tilt, -(a0 + a1) / 2 + math.pi / 2, 0), parent=root, bevel=0.01)
    for i in range(8):
        a = (i / 8) * math.tau + math.pi / 8
        c.cylinder(f"rayon_{i}", 0.012, 0.012, 0.56, "bp_gold", loc=(math.cos(a) * 0.37, -0.01, wz + math.sin(a) * 0.37), rot=(tilt, math.pi / 2 - a, 0), parent=root, segments=6)
    for i in range(10):
        a = (i / 10) * math.tau
        c.sphere(f"ampoule_{i}", 0.04, "bp_glow", loc=(math.cos(a) * 0.85, -0.09, wz + math.sin(a) * 0.85), parent=root, segments=8, rings=5)
    # Moyeu tourné et joyau central.
    c.lathe("moyeu", [(0.0, 0.0), (0.2, 0.0), (0.18, 0.03), (0.13, 0.07), (0.15, 0.11), (0.09, 0.13), (0.0, 0.13)], "bp_gold", loc=(0, -0.1, wz), rot=(math.pi / 2 + tilt, 0, 0), parent=root, segments=20)
    c.sphere("joyau", 0.09, "bp_red", loc=(0, -0.2, wz), parent=root, segments=12, rings=8)
    c.torus("joyau_anneau", 0.11, 0.016, "bp_chrome", loc=(0, -0.16, wz), rot=(math.pi / 2, 0, 0), parent=root, major_segments=16, minor_segments=4)
    # Pointeur à volute, sommet en fleuron et deux ampoules.
    c.prism("pointeur", [(-0.09, 0), (0.09, 0), (0, 0.24)], 0.055, "bp_gold", loc=(0, -0.12, 2.68), rot=(tilt, 0, 0), parent=root, bevel=0.015)
    c.sphere("pointeur_bout", 0.05, "bp_glow", loc=(0, -0.14, 2.93), parent=root, segments=8, rings=5)
    c.tube("pointeur_volute", [(-0.12, -0.08, 2.68), (-0.24, -0.08, 2.76), (-0.22, -0.08, 2.9), (-0.08, -0.08, 2.9)], 0.025, "bp_gold", parent=root, segments=6)
    for sx in (-1, 1):
        c.sphere(f"ampoule_cote_{sx}", 0.05, "bp_glow", loc=(sx * 0.62, -0.1, 2.5), parent=root, segments=8, rings=5)
        c.sphere(f"fleuron_{sx}", 0.04, "bp_gold", loc=(sx * 0.8, -0.06, 2.42), parent=root, segments=8, rings=5)
    c.sphere("fleuron_sommet", 0.06, "bp_gold", loc=(0, -0.06, 3.0), parent=root, segments=8, rings=5)
    c.export("daily_wheel", "public/models", uv=True)


def build_all() -> None:
    build_video_poker()
    build_bingo_machine()
    build_daily_wheel()

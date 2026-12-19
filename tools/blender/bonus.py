"""
Modèles Blender de la Phase bonus 8 : machine de poker vidéo, machine à
boules de bingo et roue de la fortune quotidienne. Exportés dans
public/models. Le jeu garde un rendu procédural de secours si un GLB manque.

Repères : X = largeur, -Y = avant (devient +Z dans Three.js), Z = hauteur.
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


def build_video_poker() -> None:
    """Borne de poker vidéo : écran incliné, pupitre, cinq cartes, néons rouges."""
    c.reset()
    root = c.root("video_poker")
    _mats()
    # Socle et colonne.
    c.box("socle", (1.3, 0.9, 0.16), "bp_dark", loc=(0, 0, 0.08), parent=root, bevel=0.04)
    c.box("colonne", (0.95, 0.7, 1.0), "bp_body", loc=(0, 0.05, 0.66), parent=root, bevel=0.05)
    c.box("facade", (0.8, 0.05, 0.75), "bp_panel", loc=(0, -0.32, 0.68), parent=root, bevel=0.02)
    # Écran de jeu incurvé vers le joueur.
    c.box("ecran_cadre", (1.04, 0.12, 0.78), "bp_gold", loc=(0, -0.26, 1.5), rot=(math.radians(-12), 0, 0), parent=root, bevel=0.04)
    c.box("ecran", (0.92, 0.04, 0.66), "bp_glass", loc=(0, -0.33, 1.5), rot=(math.radians(-12), 0, 0), parent=root, bevel=0.02)
    # Cinq emplacements de cartes lumineux sur l'écran.
    for i in range(5):
        x = -0.34 + i * 0.17
        c.box(f"carte_{i}", (0.14, 0.03, 0.2), "bp_glow", loc=(x, -0.36, 1.5 - (x * math.tan(math.radians(-12))) * 0.0 - 0.02), rot=(math.radians(-12), 0, 0), parent=root, bevel=0.012)
    # Bandeau de titre bombé.
    c.box("bandeau", (1.1, 0.16, 0.26), "bp_red", loc=(0, -0.22, 2.04), parent=root, bevel=0.05)
    c.box("bandeau_or", (1.14, 0.05, 0.05), "bp_gold", loc=(0, -0.31, 1.94), parent=root, bevel=0.015)
    c.sphere("enseigne", 0.1, "bp_glow", loc=(0, -0.32, 2.06), parent=root, segments=16, rings=10)
    # Pupitre avec boutons.
    c.box("pupitre", (1.1, 0.5, 0.14), "bp_panel", loc=(0, -0.55, 1.06), rot=(math.radians(18), 0, 0), parent=root, bevel=0.035)
    for i, mat in enumerate(("bp_gold", "bp_red", "bp_blue", "bp_green")):
        x = -0.36 + i * 0.24
        c.cylinder(f"bouton_{i}", 0.055, 0.055, 0.05, mat, loc=(x, -0.6, 1.14), rot=(math.radians(18), 0, 0), parent=root, segments=18)
    c.cylinder("retour", 0.15, 0.2, 0.1, "bp_gold", loc=(0.42, -0.55, 1.14), rot=(math.radians(18), 0, 0), parent=root, segments=20)
    # Néons latéraux.
    for sx in (-1, 1):
        c.box(f"neon_{sx}", (0.05, 0.05, 0.9), "bp_red", loc=(sx * 0.56, -0.24, 1.5), parent=root, bevel=0.015)
    c.export("video_poker", "public/models", uv=True)


def build_bingo_machine() -> None:
    """Machine à boules de bingo : cage sphérique cerclée d'or, socle à néons."""
    c.reset()
    root = c.root("bingo_machine")
    _mats()
    c.box("socle", (1.2, 1.0, 0.26), "bp_dark", loc=(0, 0, 0.13), parent=root, bevel=0.05)
    c.box("socle_avant", (0.9, 0.06, 0.18), "bp_blue", loc=(0, -0.51, 0.14), parent=root, bevel=0.03)
    c.cylinder("pedestal", 0.3, 0.4, 0.34, "bp_gold", loc=(0, 0, 0.42), parent=root, segments=28)
    # Cage : sphère de verre + armature (tore + cercles méridiens).
    c.sphere("cage", 0.52, "bp_glass", loc=(0, 0, 1.22), parent=root, segments=28, rings=18)
    c.torus("cerclage_h", 0.54, 0.035, "bp_gold", loc=(0, 0, 1.22), rot=(math.pi / 2, 0, 0), parent=root, major_segments=36)
    c.torus("cerclage_v", 0.54, 0.03, "bp_gold", loc=(0, 0, 1.22), rot=(0, 0, 0), parent=root, major_segments=36)
    c.torus("cerclage_v2", 0.54, 0.03, "bp_gold", loc=(0, 0, 1.22), rot=(0, math.pi / 2, 0), parent=root, major_segments=36)
    c.cylinder("axe", 0.05, 0.05, 1.0, "bp_chrome", loc=(0, 0, 1.22), rot=(math.radians(90), 0, 0), parent=root, segments=14)
    c.cylinder("manivelle", 0.03, 0.03, 0.3, "bp_gold", loc=(0, 0.62, 1.22), rot=(math.radians(90), 0, 0), parent=root, segments=12)
    c.sphere("poignee", 0.08, "bp_red", loc=(0, 0.78, 1.22), parent=root, segments=14, rings=10)
    # Boules colorées à l'intérieur.
    balls = [(-0.2, -0.12, 1.02, "bp_red"), (0.18, -0.1, 1.06, "bp_blue"), (-0.05, 0.14, 1.0, "bp_green"), (0.22, 0.16, 1.24, "bp_glow"), (-0.24, 0.12, 1.3, "bp_red"), (0.02, -0.2, 1.36, "bp_blue")]
    for i, (x, y, z, mat) in enumerate(balls):
        c.sphere(f"boule_{i}", 0.095, mat, loc=(x, y, z), parent=root, segments=16, rings=10)
    # Fronton lumineux et support d'affichage.
    c.box("fronton", (0.9, 0.12, 0.34), "bp_panel", loc=(0, -0.52, 0.56), parent=root, bevel=0.04)
    for i in range(5):
        x = -0.32 + i * 0.16
        c.sphere(f"letter_{i}", 0.06, "bp_glow", loc=(x, -0.59, 0.56), parent=root, segments=12, rings=8)
    c.cylinder("tuyau", 0.06, 0.06, 0.36, "bp_chrome", loc=(0.36, -0.2, 0.72), rot=(math.radians(35), 0, 0), parent=root, segments=12)
    c.export("bingo_machine", "public/models", uv=True)


def build_daily_wheel() -> None:
    """Roue de la fortune quotidienne : roue à secteurs, pointeur et pied doré."""
    c.reset()
    root = c.root("daily_wheel")
    _mats()
    c.box("base", (1.0, 0.7, 0.14), "bp_dark", loc=(0, 0, 0.07), parent=root, bevel=0.04)
    c.cylinder("pied", 0.14, 0.24, 1.0, "bp_gold", loc=(0, 0, 0.62), parent=root, segments=24)
    c.cylinder("colonne", 0.08, 0.08, 0.7, "bp_chrome", loc=(0, 0, 1.42), parent=root, segments=16)
    # Roue inclinée vers le joueur.
    tilt = math.radians(-12)
    c.torus("jante", 0.78, 0.06, "bp_gold", loc=(0, -0.05, 1.86), rot=(math.pi / 2 + tilt, 0, 0), parent=root, major_segments=40)
    colors = ("bp_red", "bp_blue", "bp_green", "bp_gold", "bp_red", "bp_blue", "bp_green", "bp_gold")
    for i, mat in enumerate(colors):
        a = (i / 8) * math.tau
        r = 0.42
        x = math.cos(a) * r
        z = 1.86 + math.sin(a) * r
        c.box(f"secteur_{i}", (0.46, 0.05, 0.34), mat, loc=(x, -0.05 + (i % 2) * 0.004, z), rot=(tilt, -a, 0), parent=root, bevel=0.03)
    c.cylinder("moyeu", 0.16, 0.16, 0.14, "bp_gold", loc=(0, -0.1, 1.86), rot=(math.pi / 2 + tilt, 0, 0), parent=root, segments=24)
    c.sphere("joyau", 0.09, "bp_red", loc=(0, -0.18, 1.86), parent=root, segments=16, rings=10)
    # Pointeur en haut de la roue.
    c.prism("pointeur", [(-0.09, 0), (0.09, 0), (0, 0.24)], 0.06, "bp_gold", loc=(0, -0.12, 2.68), rot=(tilt, 0, 0), parent=root, bevel=0.015)
    for sx in (-1, 1):
        c.sphere(f"ampoule_{sx}", 0.06, "bp_glow", loc=(sx * 0.62, -0.1, 2.5), parent=root, segments=12, rings=8)
    c.export("daily_wheel", "public/models", uv=True)


def build_all() -> None:
    build_video_poker()
    build_bingo_machine()
    build_daily_wheel()

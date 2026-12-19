"""
Modèles Blender de la Phase bonus 12/13 : Salon Astral et Taverne du Pirate.
Exportés dans public/models par build_all.py (CI) :
  astral_holo_table, astral_pod, astral_lamp, astral_cascade_slot, astral_bonus_wheel,
  pirate_table, pirate_barrel, pirate_cannon.
Repères : X = largeur, -Y = avant (devient +Z dans Three.js), Z = hauteur.
"""

from __future__ import annotations

import math

import common as c


def _mats() -> None:
    c.material("p12_astral_body", "#1a1440", metallic=0.5, roughness=0.25, coat=0.8)
    c.material("p12_astral_panel", "#2a1f66", metallic=0.4, roughness=0.3, coat=0.6)
    c.material("p12_astral_cyan", "#5ad8ff", metallic=0.3, roughness=0.2, emission="#3ab8ff", strength=2.4)
    c.material("p12_astral_violet", "#8f7bff", metallic=0.4, roughness=0.22, emission="#8f7bff", strength=2.8)
    c.material("p12_gold", "#e7b64a", metallic=1.0, roughness=0.2)
    c.material("p12_chrome", "#d8dde6", metallic=1.0, roughness=0.1)
    c.material("p12_glass", "#cfe6ff", roughness=0.05, emission="#5aa0ff", strength=0.7)
    c.material("p12_wood", "#5a3418", metallic=0.0, roughness=0.7)
    c.material("p12_wood_dark", "#2e180c", metallic=0.0, roughness=0.8)
    c.material("p12_iron", "#22262e", metallic=0.85, roughness=0.35)
    c.material("p12_rope", "#b89b6a", roughness=0.85)
    c.material("p12_candle", "#ffe2a0", emission="#ffcf6a", strength=2.6)
    c.material("p12_felt_purple", "#3a1d6e", roughness=0.8)
    c.material("p12_felt_red", "#5a1820", roughness=0.8)


def build_astral_holo_table() -> None:
    """Table holographique du Salon Astral : plateau néon, pied central, anneaux lumineux."""
    c.reset()
    root = c.root("astral_holo_table")
    _mats()
    c.cylinder("socle", 0.72, 0.82, 0.12, "p12_astral_body", loc=(0, 0, 0.06), parent=root, segments=28)
    c.cylinder("pied", 0.2, 0.26, 0.72, "p12_astral_panel", loc=(0, 0, 0.48), parent=root, segments=20)
    c.cylinder("plateau", 0.95, 0.95, 0.1, "p12_astral_body", loc=(0, 0, 0.92), parent=root, segments=32)
    c.cylinder("feutre", 0.86, 0.86, 0.03, "p12_felt_purple", loc=(0, 0, 0.985), parent=root, segments=32)
    c.torus("anneau_or", 0.92, 0.03, "p12_gold", loc=(0, 0, 0.92), parent=root, major_segments=36)
    c.torus("halo", 0.78, 0.025, "p12_astral_cyan", loc=(0, 0, 1.02), parent=root, major_segments=36)
    for i in range(3):
        a = i * 2.094
        c.box(f"borne_{i}", (0.14, 0.1, 0.28), "p12_astral_panel", loc=(math.cos(a) * 0.96, math.sin(a) * 0.96, 1.02), rot=(0, 0, a), parent=root, bevel=0.03)
        c.box(f"borne_led_{i}", (0.1, 0.03, 0.05), "p12_astral_violet", loc=(math.cos(a) * 1.0, math.sin(a) * 1.0, 1.12), rot=(0, 0, a), parent=root, bevel=0.01)
    c.export("astral_holo_table", "public/models", uv=True)


def build_astral_pod() -> None:
    """Module de siège orbital avec verrière bleue."""
    c.reset()
    root = c.root("astral_pod")
    _mats()
    c.cylinder("base", 0.46, 0.52, 0.18, "p12_astral_body", loc=(0, 0, 0.09), parent=root, segments=24)
    c.cylinder("assise", 0.4, 0.42, 0.2, "p12_felt_purple", loc=(0, 0, 0.36), parent=root, segments=24)
    c.sphere("dome", 0.48, "p12_glass", loc=(0, 0.08, 0.95), parent=root, segments=24, rings=14)
    c.torus("cerclage", 0.46, 0.035, "p12_astral_cyan", loc=(0, 0.08, 0.72), parent=root, major_segments=28)
    for sx in (-1, 1):
        c.box(f"accoudoir_{sx}", (0.1, 0.42, 0.08), "p12_astral_panel", loc=(sx * 0.46, 0, 0.56), parent=root, bevel=0.02)
        c.box(f"led_{sx}", (0.04, 0.3, 0.03), "p12_astral_violet", loc=(sx * 0.52, 0, 0.58), parent=root, bevel=0.01)
    c.cylinder("reacteur", 0.16, 0.2, 0.1, "p12_chrome", loc=(0, 0, 0.02), parent=root, segments=18)
    c.export("astral_pod", "public/models", uv=True)


def build_astral_lamp() -> None:
    """Lampadaire astral : mât, anneaux gravitationnels et sphère lumineuse."""
    c.reset()
    root = c.root("astral_lamp")
    _mats()
    c.cylinder("socle", 0.26, 0.32, 0.08, "p12_astral_body", loc=(0, 0, 0.04), parent=root, segments=20)
    c.cylinder("mat", 0.05, 0.06, 1.9, "p12_chrome", loc=(0, 0, 1.0), parent=root, segments=14)
    for i, z in enumerate((1.2, 1.55, 1.9)):
        c.torus(f"anneau_{i}", 0.2 + i * 0.06, 0.018, "p12_astral_violet" if i % 2 else "p12_astral_cyan", loc=(0, 0, z), rot=(math.radians(18 * (i - 1)), 0, 0), parent=root, major_segments=24)
    c.sphere("sphere", 0.16, "p12_astral_cyan", loc=(0, 0, 2.12), parent=root, segments=20, rings=12)
    c.torus("couronne", 0.26, 0.02, "p12_gold", loc=(0, 0, 2.12), rot=(math.radians(90), 0, 0), parent=root, major_segments=24)
    c.export("astral_lamp", "public/models", uv=True)


def build_astral_cascade_slot() -> None:
    """Machine à sous thématique « Cascade 243 » : borne 5 colonnes, néons cyan/violet."""
    c.reset()
    root = c.root("astral_cascade_slot")
    _mats()
    c.box("socle", (1.3, 0.85, 0.16), "p12_astral_body", loc=(0, 0, 0.08), parent=root, bevel=0.04)
    c.box("colonne", (1.0, 0.7, 1.15), "p12_astral_panel", loc=(0, 0.05, 0.72), parent=root, bevel=0.05)
    c.box("ecran_cadre", (1.12, 0.14, 0.84), "p12_gold", loc=(0, -0.22, 1.55), rot=(math.radians(-8), 0, 0), parent=root, bevel=0.04)
    c.box("ecran", (1.0, 0.04, 0.72), "p12_glass", loc=(0, -0.3, 1.55), rot=(math.radians(-8), 0, 0), parent=root, bevel=0.02)
    for col in range(5):
        x = -0.36 + col * 0.18
        for row in range(3):
            z = 1.32 + row * 0.22
            c.box(f"symbole_{col}_{row}", (0.13, 0.03, 0.16), "p12_astral_violet" if (col + row) % 2 else "p12_astral_cyan", loc=(x, -0.33, z), rot=(math.radians(-8), 0, 0), parent=root, bevel=0.012)
    c.box("bandeau", (1.14, 0.16, 0.24), "p12_astral_violet", loc=(0, -0.18, 2.08), parent=root, bevel=0.05)
    c.box("pupitre", (1.1, 0.5, 0.14), "p12_astral_panel", loc=(0, -0.52, 1.06), rot=(math.radians(16), 0, 0), parent=root, bevel=0.035)
    for i, mat in enumerate(("p12_gold", "p12_astral_cyan", "p12_astral_violet")):
        c.cylinder(f"bouton_{i}", 0.06, 0.06, 0.05, mat, loc=(-0.3 + i * 0.3, -0.56, 1.14), rot=(math.radians(16), 0, 0), parent=root, segments=18)
    for sx in (-1, 1):
        c.box(f"neon_{sx}", (0.05, 0.05, 1.0), "p12_astral_cyan", loc=(sx * 0.56, -0.2, 1.5), parent=root, bevel=0.015)
    c.export("astral_cascade_slot", "public/models", uv=True)


def build_astral_bonus_wheel() -> None:
    """Roue de bonus astrale « Tour de bonus Astral » : roue verticale sur pied, cases lumineuses."""
    c.reset()
    root = c.root("astral_bonus_wheel")
    _mats()
    c.box("socle", (1.2, 0.8, 0.16), "p12_astral_body", loc=(0, 0, 0.08), parent=root, bevel=0.04)
    for sx in (-1, 1):
        c.box(f"montant_{sx}", (0.12, 0.24, 2.0), "p12_astral_panel", loc=(sx * 0.62, 0, 1.1), parent=root, bevel=0.03)
    c.torus("jante", 0.82, 0.07, "p12_gold", loc=(0, 0, 1.7), rot=(math.radians(90), 0, 0), parent=root, major_segments=36)
    c.cylinder("moyeu", 0.14, 0.16, 0.16, "p12_chrome", loc=(0, 0, 1.7), rot=(math.radians(90), 0, 0), parent=root, segments=20)
    for i in range(12):
        a = i * math.pi / 6
        mat = "p12_astral_cyan" if i % 3 == 0 else "p12_astral_violet" if i % 3 == 1 else "p12_gold"
        c.box(f"case_{i}", (0.2, 0.08, 0.34), mat, loc=(math.cos(a) * 0.5, 0, 1.7 + math.sin(a) * 0.5), rot=(0, -a, 0), parent=root, bevel=0.025)
    c.box("pointeur", (0.08, 0.1, 0.22), "p12_gold", loc=(0, -0.1, 2.56), parent=root, bevel=0.02)
    c.box("bandeau", (1.3, 0.14, 0.24), "p12_astral_violet", loc=(0, 0, 2.86), parent=root, bevel=0.05)
    c.export("astral_bonus_wheel", "public/models", uv=True)


def build_pirate_table() -> None:
    """Table de taverne en bois massif, feutre rouge sombre et ferrures."""
    c.reset()
    root = c.root("pirate_table")
    _mats()
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.box(f"pied_{sx}_{sy}", (0.16, 0.16, 0.78), "p12_wood_dark", loc=(sx * 0.62, sy * 0.36, 0.39), parent=root, bevel=0.03)
    c.box("plateau", (1.6, 0.96, 0.12), "p12_wood", loc=(0, 0, 0.84), parent=root, bevel=0.05)
    c.box("feutre", (1.42, 0.8, 0.03), "p12_felt_red", loc=(0, 0, 0.915), parent=root, bevel=0.02)
    for sx in (-1, 1):
        c.box(f"ferrure_{sx}", (0.06, 0.92, 0.1), "p12_iron", loc=(sx * 0.76, 0, 0.84), parent=root, bevel=0.02)
    c.cylinder("chandelier", 0.16, 0.12, 0.08, "p12_iron", loc=(0, 0, 0.97), parent=root, segments=18)
    for i in range(3):
        a = i * 2.094
        c.cylinder(f"bougie_{i}", 0.035, 0.04, 0.16, "p12_rope", loc=(math.cos(a) * 0.13, math.sin(a) * 0.13, 1.08), parent=root, segments=10)
        c.sphere(f"flamme_{i}", 0.045, "p12_candle", loc=(math.cos(a) * 0.13, math.sin(a) * 0.13, 1.2), parent=root, segments=10, rings=8)
    c.export("pirate_table", "public/models", uv=True)


def build_pirate_barrel() -> None:
    """Tonneau de rhum cerclé de fer."""
    c.reset()
    root = c.root("pirate_barrel")
    _mats()
    c.cylinder("fut", 0.44, 0.44, 1.05, "p12_wood", loc=(0, 0, 0.56), parent=root, segments=24)
    c.cylinder("ventre", 0.5, 0.5, 0.36, "p12_wood", loc=(0, 0, 0.56), parent=root, segments=24)
    for z in (0.2, 0.56, 0.92):
        c.torus(f"cerclage_{z}", 0.47 if z != 0.56 else 0.52, 0.035, "p12_iron", loc=(0, 0, z), parent=root, major_segments=28)
    c.cylinder("couvercle", 0.4, 0.4, 0.05, "p12_wood_dark", loc=(0, 0, 1.1), parent=root, segments=24)
    c.cylinder("bonde", 0.06, 0.06, 0.08, "p12_iron", loc=(0.22, 0, 1.12), parent=root, segments=12)
    c.export("pirate_barrel", "public/models", uv=True)


def build_pirate_cannon() -> None:
    """Canon de pirate sur affût, prêt à tirer vers l'avant (-Y)."""
    c.reset()
    root = c.root("pirate_cannon")
    _mats()
    c.box("affut", (0.62, 0.9, 0.3), "p12_wood_dark", loc=(0, 0.1, 0.22), parent=root, bevel=0.05)
    for sx in (-1, 1):
        c.cylinder(f"roue_{sx}", 0.28, 0.28, 0.1, "p12_wood", loc=(sx * 0.38, 0.1, 0.28), parent=root, rot=(math.radians(90), 0, 0), segments=20)
        c.cylinder(f"moyeu_{sx}", 0.08, 0.08, 0.14, "p12_iron", loc=(sx * 0.4, 0.1, 0.28), parent=root, rot=(math.radians(90), 0, 0), segments=12)
    c.cylinder("canon", 0.16, 0.22, 1.25, "p12_iron", loc=(0, -0.15, 0.58), rot=(math.radians(78), 0, 0), parent=root, segments=24)
    c.torus("bouche", 0.2, 0.045, "p12_iron", loc=(0, -0.78, 0.76), rot=(math.radians(12), 0, 0), parent=root, major_segments=24)
    c.sphere("boulet", 0.16, "p12_iron", loc=(0, -0.95, 0.82), parent=root, segments=18, rings=10)
    c.cylinder("lumiere", 0.03, 0.03, 0.16, "p12_rope", loc=(0, 0.32, 0.58), rot=(math.radians(78), 0, 0), parent=root, segments=10)
    c.export("pirate_cannon", "public/models", uv=True)


def build_all() -> None:
    build_astral_holo_table()
    build_astral_pod()
    build_astral_lamp()
    build_astral_cascade_slot()
    build_astral_bonus_wheel()
    build_pirate_table()
    build_pirate_barrel()
    build_pirate_cannon()

"""
Petits objets de jeu du Royale Casino (modèles Blender) :
jetons (5 valeurs), carte à jouer, palet de craps et roue de la fortune.
"""

from __future__ import annotations

import math

import common as c

CHIPS = [
    ("red", "#c8102e"),
    ("blue", "#1d4ed8"),
    ("green", "#0f8a3c"),
    ("black", "#111114"),
    ("gold", "#d4a53a"),
]


def build_chips():
    """Une pile de 5 jetons par valeur, avec liserés ivoire et reflet laqué."""
    for key, color in CHIPS:
        c.reset()
        root = c.root(f"chips_{key}")
        c.material("chip_body", color, metallic=0.15, roughness=0.35, coat=0.7)
        c.material("chip_edge", "#f4efe2", metallic=0.0, roughness=0.4)
        c.material("chip_ring", "#ffd77a", metallic=0.9, roughness=0.25)
        for k in range(5):
            z = 0.011 + k * 0.024
            dx = 0.004 * math.sin(k * 1.7)
            dy = 0.004 * math.cos(k * 2.3)
            c.cylinder(f"jeton_{k}", 0.0555, 0.0555, 0.06, "chip_body", loc=(dx, dy, z+0.019), parent=root, segments=18, bevel=0.004, bevel_segments=1)
            c.torus(f"jeton_anneau_{k}", 0.043, 0.004, "chip_ring", loc=(dx, dy, z + 0.05), parent=root, major_segments=16, minor_segments=4)
            for s in range(6):
                a = (s / 6) * math.tau + k * 0.3
                c.box(
                    f"jeton_stripe_{k}_{s}",
                    (0.012, 0.006, 0.018),
                    "chip_edge",
                    loc=(dx + math.cos(a) * 0.056, dy + math.sin(a) * 0.056, z),
                    rot=(0, 0, a + math.pi / 2),
                    parent=root,
                )
        c.export(f"chips_{key}", "public/models", uv=False)


def build_card():
    """Carte à jouer posée à plat : ivoire, dos doré à motif, tranche sombre."""
    c.reset()
    root = c.root("card")
    c.material("card_face", "#f7f2e4", metallic=0.0, roughness=0.55)
    c.material("card_back", "#8a1024", metallic=0.05, roughness=0.45)
    c.material("card_gold", "#e7b64a", metallic=1.0, roughness=0.25)
    c.box("carte", (0.12, 0.17, 0.006), "card_face", loc=(0, 0, 0.003), parent=root, bevel=0.003, bevel_segments=2)
    # Dos décoré (face inférieure) : cadre, losange central et coins dorés.
    c.box("dos", (0.112, 0.162, 0.002), "card_back", loc=(0, 0, -0.0005), parent=root, bevel=0.001)
    for sx in (-1, 1):
        c.box("dos_liseré_v", (0.006, 0.15, 0.0015), "card_gold", loc=(sx * 0.047, 0, -0.002), parent=root)
        c.box("dos_liseré_h", (0.1, 0.006, 0.0015), "card_gold", loc=(0, sx * 0.073, -0.002), parent=root)
    c.prism("dos_losange", [(-0.03, 0), (0, -0.05), (0.03, 0), (0, 0.05)], 0.0015, "card_gold", loc=(0, 0, -0.002), parent=root)
    c.cylinder("dos_bouton", 0.02, 0.02, 0.002, "card_back", loc=(0, 0, -0.0023), parent=root, segments=14)
    c.export("card", "public/models", uv=False)


def build_puck():
    """Palet de craps « ON / OFF » : disque rouge, médaillon ivoire, anneau doré."""
    c.reset()
    root = c.root("craps_puck")
    c.material("puck_red", "#a8141f", metallic=0.1, roughness=0.35, coat=0.5)
    c.material("puck_ivory", "#f4efe2", metallic=0.0, roughness=0.4)
    c.material("puck_gold", "#e7b64a", metallic=1.0, roughness=0.22)
    c.cylinder("palet", 0.075, 0.075, 0.022, "puck_red", parent=root, segments=28, bevel=0.007, bevel_segments=3)
    c.cylinder("palet_medaillon", 0.05, 0.05, 0.004, "puck_ivory", loc=(0, 0, 0.012), parent=root, segments=24)
    c.torus("palet_anneau", 0.062, 0.006, "puck_gold", loc=(0, 0, 0.012), parent=root, major_segments=28, minor_segments=6)
    c.export("craps_puck", "public/models", uv=False)


def build_prize_wheel():
    """Borne « roue de la fortune » : socle en bois, mât, roue à 12 secteurs, aiguille."""
    c.reset()
    root = c.root("prize_wheel")
    c.material("wood", "#6b3f22", metallic=0.0, roughness=0.45, tex="wood")
    c.material("dark", "#1b1b21", metallic=0.7, roughness=0.4)
    c.material("gold", "#e7b64a", metallic=1.0, roughness=0.2)
    c.material("gold_bright", "#ffd772", metallic=1.0, roughness=0.12)
    c.material("w_red", "#d42a2a", metallic=0.2, roughness=0.35, emission="#d42a2a", strength=0.35)
    c.material("w_black", "#1c1c22", metallic=0.3, roughness=0.35)
    c.material("w_gold", "#e0b23a", metallic=0.6, roughness=0.3, emission="#e0b23a", strength=0.35)
    c.material("w_blue", "#2f7fe0", metallic=0.3, roughness=0.35, emission="#2f7fe0", strength=0.35)
    c.material("wheel_bulb", "#fff0c8", emission="#ffe2a0", strength=5.0, roughness=0.25)

    c.box("socle", (2.0, 0.8, 0.24), "wood", loc=(0, 0, 0.12), parent=root, bevel=0.05, bevel_segments=3)
    c.box("socle_or", (2.08, 0.84, 0.05), "gold", loc=(0, 0, 0.245), parent=root, bevel=0.015)
    c.box("mat", (0.34, 0.34, 1.0), "dark", loc=(0, 0.02, 0.72), parent=root, bevel=0.04, bevel_segments=3)
    c.box("mat_or", (0.38, 0.38, 0.06), "gold", loc=(0, 0.02, 1.24), parent=root, bevel=0.02)

    # Roue dans le plan XZ (face avant vers -Y), centre (0, 0, 2.0).
    zc = 2.0
    c.torus("jante", 0.92, 0.1, "gold", loc=(0, 0, zc), rot=(math.pi / 2, 0, 0), parent=root, major_segments=48, minor_segments=12)
    c.torus("jante_lumiere", 0.92, 0.035, "wheel_bulb", loc=(0, -0.08, zc), rot=(math.pi / 2, 0, 0), parent=root, major_segments=48, minor_segments=8)
    mats = ["w_red", "w_black", "w_gold", "w_blue"]
    for i in range(12):
        a = (i / 12) * math.tau
        mat = mats[i % 4]
        r = 0.46
        c.box(
            f"secteur_{i}",
            (0.34, 0.05, 0.75),
            mat,
            loc=(math.sin(a) * r, -0.02, zc + math.cos(a) * r),
            rot=(0, -a, 0),
            parent=root,
            bevel=0.015,
        )
    c.cylinder("moyeu", 0.17, 0.17, 0.14, "gold", loc=(0, -0.04, zc), rot=(math.pi / 2, 0, 0), parent=root, segments=24, bevel=0.03)
    c.sphere("moyeu_boule", 0.12, "gold_bright", loc=(0, -0.12, zc), parent=root, segments=20, rings=12)
    c.prism("aiguille", [(-0.06, 0), (0.06, 0), (0, -0.3)], 0.05, "gold_bright", loc=(0, -0.1, zc + 1.08), rot=(math.radians(90), 0, 0), parent=root, bevel=0.012)
    c.sphere("aiguille_bout", 0.05, "wheel_bulb", loc=(0, -0.12, zc + 1.14), parent=root, segments=12, rings=8)
    c.export("prize_wheel", "public/models", uv=True)


def build_all():
    build_chips()
    build_card()
    build_puck()
    build_prize_wheel()

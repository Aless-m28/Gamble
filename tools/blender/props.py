"""
Petits objets de jeu du Royale Casino (modèles Blender) :
jetons (5 valeurs), carte à jouer, palet de craps et roues de la fortune
(deux variantes). Détails : bords chanfreinés, surfaces tournées, tubes,
plusieurs matériaux par objet (un maillage = un matériau pour rester
fusionnable côté Three.js).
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
    """Une pile de 5 jetons par valeur : disques tournés, liserés, stries et reflet laqué."""
    for key, color in CHIPS:
        c.reset()
        root = c.root(f"chips_{key}")
        c.material("chip_body", color, metallic=0.15, roughness=0.35, coat=0.7)
        c.material("chip_edge", "#f4efe2", metallic=0.0, roughness=0.4)
        c.material("chip_ring", "#ffd77a", metallic=0.9, roughness=0.25)
        c.material("chip_inset", "#1b1b21", metallic=0.1, roughness=0.45)
        for k in range(5):
            z = k * 0.024
            dx = 0.006 * math.sin(k * 1.7)
            dy = 0.006 * math.cos(k * 2.3)
            # Disque tourné (profil chanfreiné) au lieu d'un cylindre nu.
            c.lathe(
                f"jeton_{k}",
                [(0.0, 0.0), (0.049, 0.0), (0.055, 0.006), (0.055, 0.018), (0.049, 0.024), (0.0, 0.024)],
                "chip_body",
                loc=(dx, dy, z),
                parent=root,
                segments=12,
            )
            # Couronne extérieure : 6 stries ivoire prises dans la tranche.
            for s in range(6):
                a = (s / 6) * math.tau + k * 0.3
                c.box(
                    f"jeton_stripe_{k}_{s}",
                    (0.012, 0.007, 0.017),
                    "chip_edge",
                    loc=(dx + math.cos(a) * 0.055, dy + math.sin(a) * 0.055, z + 0.012),
                    rot=(0, 0, a + math.pi / 2),
                    parent=root,
                )
            # Filet doré en creux sur le dessus + pastille centrale sombre.
            c.torus(f"jeton_anneau_{k}", 0.041, 0.0035, "chip_ring", loc=(dx, dy, z + 0.0225), parent=root, major_segments=12, minor_segments=3)
            c.lathe(
                f"jeton_pastille_{k}",
                [(0.0, 0.0), (0.027, 0.0), (0.03, 0.003), (0.024, 0.006), (0.0, 0.007)],
                "chip_inset",
                loc=(dx, dy, z + 0.0235),
                parent=root,
                segments=10,
            )
        c.export(f"chips_{key}", "public/models", uv=False)


def build_card():
    """Carte à jouer posée à plat : ivoire chanfreiné, dos doré à motif, tranche sombre."""
    c.reset()
    root = c.root("card")
    c.material("card_face", "#f7f2e4", metallic=0.0, roughness=0.55)
    c.material("card_back", "#8a1024", metallic=0.05, roughness=0.45)
    c.material("card_gold", "#e7b64a", metallic=1.0, roughness=0.25)
    c.material("card_red", "#c8102e", metallic=0.0, roughness=0.5)
    # Carte : fines tranches superposées pour un vrai chant biseauté.
    c.box("carte", (0.12, 0.17, 0.006), "card_face", loc=(0, 0, 0.003), parent=root, bevel=0.004, smooth=True)
    c.box("carte_tranche", (0.119, 0.169, 0.002), "card_back", loc=(0, 0, 0.0002), parent=root, bevel=0.002)
    # Dos décoré (face inférieure) : cadre, losange central, coins et rosace.
    c.box("dos", (0.112, 0.162, 0.002), "card_back", loc=(0, 0, -0.0012), parent=root, bevel=0.001)
    for sx in (-1, 1):
        c.box("dos_liseré_v", (0.005, 0.15, 0.0015), "card_gold", loc=(sx * 0.047, 0, -0.002), parent=root)
        c.box("dos_liseré_h", (0.1, 0.005, 0.0015), "card_gold", loc=(0, sx * 0.073, -0.002), parent=root)
    c.prism("dos_losange", [(-0.03, 0), (0, -0.05), (0.03, 0), (0, 0.05)], 0.0015, "card_gold", loc=(0, 0, -0.002), parent=root)
    c.cylinder("dos_bouton", 0.02, 0.02, 0.002, "card_back", loc=(0, 0, -0.0024), parent=root, segments=14)
    c.torus("dos_rosace", 0.012, 0.002, "card_gold", loc=(0, 0, -0.0028), parent=root, major_segments=12, minor_segments=3)
    # Face : fin liseré doré et coin rouge (as de cœur stylisé en prisme).
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.box("face_liseré_v", (0.0025, 0.15, 0.001), "card_gold", loc=(sx * 0.054, 0, 0.0062), parent=root)
            c.box("face_liseré_h", (0.102, 0.0025, 0.001), "card_gold", loc=(0, sy * 0.08, 0.0062), parent=root)
    c.prism("face_coeur", [(0, 0.012), (-0.011, 0.001), (0, -0.01), (0.011, 0.001)], 0.0012, "card_red", loc=(0, 0, 0.0066), parent=root)
    c.export("card", "public/models", uv=False)


def build_puck():
    """Palet de craps « ON / OFF » : disque tourné, bord moleté, médaillon, anneaux dorés."""
    c.reset()
    root = c.root("craps_puck")
    c.material("puck_red", "#a8141f", metallic=0.1, roughness=0.35, coat=0.5)
    c.material("puck_ivory", "#f4efe2", metallic=0.0, roughness=0.4)
    c.material("puck_gold", "#e7b64a", metallic=1.0, roughness=0.22)
    c.material("puck_dark", "#2a1c10", metallic=0.2, roughness=0.5)
    c.lathe(
        "palet",
        [(0.0, 0.0), (0.066, 0.0), (0.075, 0.006), (0.077, 0.013), (0.075, 0.02), (0.066, 0.025), (0.0, 0.025)],
        "puck_red",
        parent=root,
        segments=24,
    )
    # Bord moleté : 16 petits grains dorés autour du disque.
    for i in range(16):
        a = (i / 16) * math.tau
        c.box(
            f"molette_{i}",
            (0.007, 0.007, 0.014),
            "puck_red",
            loc=(math.cos(a) * 0.074, math.sin(a) * 0.074, 0.0125),
            rot=(0, 0, a),
            parent=root,
            bevel=0.002,
        )
    # Médaillon ivoire bombé, anneaux, étoile centrale.
    c.lathe("palet_medaillon", [(0.0, 0.0), (0.046, 0.0), (0.05, 0.004), (0.044, 0.009), (0.0, 0.011)], "puck_ivory", loc=(0, 0, 0.023), parent=root, segments=20)
    c.torus("palet_anneau", 0.062, 0.005, "puck_gold", loc=(0, 0, 0.023), parent=root, major_segments=24, minor_segments=5)
    c.torus("palet_anneau_int", 0.034, 0.003, "puck_gold", loc=(0, 0, 0.0345), parent=root, major_segments=16, minor_segments=4)
    c.sphere("palet_bouton", 0.014, "puck_dark", loc=(0, 0, 0.036), parent=root, scale=(1, 1, 0.45), segments=10, rings=6)
    c.export("craps_puck", "public/models", uv=False)


def _wheel_body(root, mats, zc, variant=0):
    """Roue de loterie détaillée : jante tournée, secteurs chanfreinés, rayons, ampoules."""
    gold = "gold" if variant == 0 else "gold_bright"
    rim = "w_red" if variant == 0 else "w_blue"
    # Jante tournée (profil en U) et contre-jante.
    c.lathe("jante", [(0.84, -0.09), (0.94, -0.07), (0.99, -0.02), (0.99, 0.02), (0.94, 0.07), (0.84, 0.09)], gold, loc=(0, 0, zc), rot=(math.pi / 2, 0, 0), parent=root, segments=32, closed=False)
    c.lathe("jante_fond", [(0.0, 0.0), (0.84, 0.0), (0.84, 0.05), (0.0, 0.05)], "dark", loc=(0, 0.045, zc), rot=(math.pi / 2, 0, 0), parent=root, segments=24)
    c.torus("jante_lumiere", 0.93, 0.025, "wheel_bulb", loc=(0, -0.075, zc), rot=(math.pi / 2, 0, 0), parent=root, major_segments=32, minor_segments=5)
    # 12 secteurs en parts de camembert (prismes) avec liseré doré.
    sector_mats = ["w_red", "w_black", "w_gold", "w_blue"] if variant == 0 else ["w_blue", "w_red", "w_black", "w_gold"]
    for i in range(12):
        a0 = (i / 12) * math.tau
        a1 = ((i + 1) / 12) * math.tau
        pts = [(math.cos(a0) * 0.2, math.sin(a0) * 0.2), (math.cos(a0) * 0.82, math.sin(a0) * 0.82), (math.cos((a0 + a1) / 2) * 0.82, math.sin((a0 + a1) / 2) * 0.82), (math.cos(a1) * 0.82, math.sin(a1) * 0.82), (math.cos(a1) * 0.2, math.sin(a1) * 0.2)]
        c.prism(f"secteur_{i}", pts, 0.045, sector_mats[i % 4], loc=(0, -0.03, zc), rot=(math.pi / 2, 0, 0), parent=root, bevel=0.008)
        # Petit plot doré entre secteurs.
        am = a1
        c.sphere(f"secteur_plot_{i}", 0.02, gold, loc=(math.cos(am) * 0.8, -0.06, zc + math.sin(am) * 0.8), parent=root, segments=6, rings=4)
    # 8 ampoules réparties sur le tour de la jante.
    for i in range(8):
        a = (i / 8) * math.tau + math.pi / 8
        c.sphere(f"ampoule_{i}", 0.035, "wheel_bulb", loc=(math.cos(a) * 0.97, -0.085, zc + math.sin(a) * 0.97), parent=root, segments=8, rings=5)
    # Rayons (tubes) et moyeu tourné.
    for i in range(6):
        a = (i / 6) * math.tau
        c.cylinder(f"rayon_{i}", 0.014, 0.014, 0.62, gold, loc=(math.cos(a) * 0.41, 0.005, zc + math.sin(a) * 0.41), rot=(0, math.pi / 2 - a, 0), parent=root, segments=6)
    c.lathe("moyeu", [(0.0, 0.0), (0.2, 0.0), (0.18, 0.03), (0.13, 0.07), (0.15, 0.11), (0.09, 0.13), (0.0, 0.13)], gold, loc=(0, -0.06, zc), rot=(math.pi / 2, 0, 0), parent=root, segments=20)
    c.sphere("moyeu_boule", 0.1 if variant == 0 else 0.12, "gold_bright", loc=(0, -0.17, zc), parent=root, segments=12, rings=8)
    # Aiguille dorée et son contrepoids.
    c.prism("aiguille", [(-0.055, 0), (0.055, 0), (0, -0.3)], 0.045, "gold_bright", loc=(0, -0.13, zc + 1.08), rot=(math.radians(90), 0, 0), parent=root, bevel=0.01)
    c.sphere("aiguille_bout", 0.045, "wheel_bulb", loc=(0, -0.15, zc + 1.13), parent=root, segments=8, rings=5)
    c.sphere("aiguille_pivot", 0.06, gold, loc=(0, -0.14, zc + 0.74), parent=root, segments=10, rings=6)
    return rim


def _prize_wheel(name, variant=0):
    c.reset()
    root = c.root(name)
    c.material("wood", "#6b3f22", metallic=0.0, roughness=0.45, tex="wood")
    c.material("wood_dark", "#3c2112", metallic=0.0, roughness=0.5, tex="wood")
    c.material("dark", "#1b1b21", metallic=0.7, roughness=0.4)
    c.material("gold", "#e7b64a", metallic=1.0, roughness=0.2)
    c.material("gold_bright", "#ffd772", metallic=1.0, roughness=0.12)
    c.material("w_red", "#d42a2a", metallic=0.2, roughness=0.35, emission="#d42a2a", strength=0.35)
    c.material("w_black", "#1c1c22", metallic=0.3, roughness=0.35)
    c.material("w_gold", "#e0b23a", metallic=0.6, roughness=0.3, emission="#e0b23a", strength=0.35)
    c.material("w_blue", "#2f7fe0", metallic=0.3, roughness=0.35, emission="#2f7fe0", strength=0.35)
    c.material("wheel_bulb", "#fff0c8", emission="#ffe2a0", strength=5.0, roughness=0.25)

    zc = 2.0
    if variant == 0:
        # Socle mouluré : plinthe, corps bombé, corniche dorée, pieds à sabot.
        c.lathe("socle", [(0.0, 0.0), (0.9, 0.0), (1.0, 0.03), (1.0, 0.13), (0.94, 0.2), (0.86, 0.22), (0.0, 0.22)], "wood", loc=(0, 0, 0.0), parent=root, segments=24, scale=(1.0, 0.42, 1.0))
        c.torus("socle_or", 0.93, 0.035, "gold", loc=(0, 0, 0.22), parent=root, major_segments=24, minor_segments=5, rot=(0, 0, 0))
        for sx in (-1, 1):
            c.sphere(f"pied_{sx}", 0.09, "gold", loc=(sx * 0.82, 0, 0.04), parent=root, scale=(1, 1.2, 0.6), segments=8, rings=5)
        # Mât à panneaux moulurés et console.
        c.box("mat_socle", (0.46, 0.36, 0.14), "dark", loc=(0, 0.02, 0.3), parent=root, bevel=0.04, smooth=True)
        c.box("mat", (0.34, 0.28, 0.86), "dark", loc=(0, 0.02, 0.78), parent=root, bevel=0.05, smooth=True)
        c.box("mat_panneau", (0.24, 0.05, 0.6), "wood_dark", loc=(0, -0.13, 0.78), parent=root, bevel=0.03)
        c.box("mat_panneau_or", (0.18, 0.04, 0.06), "gold", loc=(0, -0.16, 1.0), parent=root, bevel=0.015)
        c.box("mat_or", (0.38, 0.32, 0.06), "gold", loc=(0, 0.02, 1.24), parent=root, bevel=0.02)
        c.tube("mat_volute", [(-0.18, 0.05, 1.1), (-0.32, 0.05, 1.02), (-0.34, 0.05, 0.88), (-0.24, 0.05, 0.82)], 0.03, "gold", parent=root, segments=6)
        c.tube("mat_volute2", [(0.18, 0.05, 1.1), (0.32, 0.05, 1.02), (0.34, 0.05, 0.88), (0.24, 0.05, 0.82)], 0.03, "gold", parent=root, segments=6)
    else:
        # Variante 1 : pied en colonne tournée sur base octogonale en marbre noir.
        c.lathe("socle_b", [(0.0, 0.0), (0.72, 0.0), (0.82, 0.04), (0.82, 0.12), (0.72, 0.16), (0.5, 0.22), (0.34, 0.28), (0.0, 0.28)], "wood_dark", loc=(0, 0, 0.0), parent=root, segments=8, scale=(1.0, 0.55, 1.0))
        c.torus("socle_b_or", 0.78, 0.03, "gold", loc=(0, 0, 0.14), parent=root, major_segments=8, minor_segments=5)
        c.lathe("fut_b", [(0.0, 0.0), (0.3, 0.0), (0.26, 0.05), (0.18, 0.12), (0.12, 0.22), (0.1, 0.5), (0.14, 0.62), (0.1, 0.74), (0.16, 0.82), (0.22, 0.86), (0.0, 0.9)], "gold", loc=(0, 0.02, 0.26), parent=root, segments=20)
        for z in (0.42, 0.62, 0.84, 1.02):
            c.torus(f"fut_b_bague_{int(z * 100)}", 0.13 + (0.02 if z > 0.6 else 0.0), 0.022, "gold_bright", loc=(0, 0.02, z), parent=root, major_segments=18, minor_segments=4)
        c.box("mat_b", (0.5, 0.34, 0.12), "dark", loc=(0, 0.02, 1.18), parent=root, bevel=0.04)
        c.box("mat_b_or", (0.54, 0.36, 0.04), "gold", loc=(0, 0.02, 1.24), parent=root, bevel=0.015)
        for sx in (-1, 1):
            c.tube(f"volute_b_{sx}", [(sx * 0.25, 0.02, 1.16), (sx * 0.42, 0.02, 1.2), (sx * 0.46, 0.02, 1.08), (sx * 0.36, 0.02, 1.02)], 0.032, "gold_bright", parent=root, segments=6)
    _wheel_body(root, None, zc, variant)
    # Enseigne / bandeau supérieur.
    c.box("enseigne", (1.3, 0.12, 0.2), "wood_dark", loc=(0, -0.02, zc + 1.18), parent=root, bevel=0.05, smooth=True)
    c.box("enseigne_or", (1.36, 0.14, 0.05), "gold", loc=(0, -0.02, zc + 1.3), parent=root, bevel=0.02)
    c.sphere("enseigne_joyau", 0.09, "wheel_bulb", loc=(0, -0.06, zc + 1.3), parent=root, scale=(1.6, 0.7, 1), segments=10, rings=6)
    for sx in (-1, 1):
        c.sphere(f"enseigne_boule_{sx}", 0.055, "gold_bright", loc=(sx * 0.62, -0.04, zc + 1.19), parent=root, segments=8, rings=5)
    c.export(name, "public/models", uv=True)


def build_prize_wheel():
    _prize_wheel("prize_wheel", 0)


def build_prize_wheel_b():
    _prize_wheel("prize_wheel_b", 1)


def build_all():
    build_chips()
    build_card()
    build_puck()
    build_prize_wheel()
    build_prize_wheel_b()

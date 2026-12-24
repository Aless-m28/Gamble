"""
Tables de jeu et comptoir de bar du Royale Casino (modèles Blender).

- roulette_table.glb (et variante _b) : caisse moulurée, roue tournée, cases et
  cloisons alignées sur le moteur (ROULETTE_WHEEL_ORDER), nœuds animés
  Wheel / Rotor / Ball
- blackjack_table.glb, poker_table.glb, baccarat_table.glb (+ variantes _b) :
  piètement sculpté, feutre, bordure rembourrée, chaises détaillées (2 styles)
- craps_table.glb (+ variante _b) : table en feutre, rails rembourrés, chaises
- bar_counter.glb : comptoir mouluré, façade à panneaux, repose-pieds, tireuses,
  contre-bar à miroir, étagères, bouteilles et verres
- bar_stool.glb, bottle.glb, glass.glb (+ variantes _b) : mobilier réutilisable

Le feutre texturé (tapis de mise) et les cartes/jetons animés restent ajoutés
par le jeu par-dessus le modèle, aux mêmes coordonnées.
"""

from __future__ import annotations

import math

import common as c

# Ordre réel des 37 cases sur la roue européenne (identique à src/games/roulette.ts).
ROULETTE_ORDER = [
    0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5,
    24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
]
ROULETTE_REDS = {1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36}


def _mats():
    c.material("gold", "#e7b64a", metallic=1.0, roughness=0.2)
    c.material("gold_bright", "#ffd772", metallic=1.0, roughness=0.12)
    c.material("brass", "#b8873a", metallic=0.9, roughness=0.28)
    c.material("wood", "#6b3f22", metallic=0.0, roughness=0.45, tex="wood")
    c.material("wood_oak", "#9a6535", metallic=0.0, roughness=0.42, tex="wood")
    c.material("wood_dark", "#3c2112", metallic=0.0, roughness=0.5, tex="wood")
    c.material("wood_ebony", "#23150e", metallic=0.0, roughness=0.38, tex="wood")
    # Variantes sans texture embarquée (poids GLB réduit).
    c.material("wood_plain", "#8a5630", metallic=0.0, roughness=0.45)
    c.material("wood_plain_dark", "#2e1b10", metallic=0.0, roughness=0.42)
    c.material("leather_plain", "#7a1018", metallic=0.0, roughness=0.55)
    c.material("leather_plain_black", "#1d1718", metallic=0.0, roughness=0.5)
    c.material("leather_plain_blue", "#102a55", metallic=0.0, roughness=0.55)
    c.material("marble_plain", "#e9e4da", metallic=0.0, roughness=0.25)
    c.material("marble_plain_dark", "#15151a", metallic=0.0, roughness=0.18)
    c.material("leather", "#7a1018", metallic=0.0, roughness=0.55, tex="leather")
    c.material("leather_black", "#1d1718", metallic=0.0, roughness=0.5, tex="leather")
    c.material("leather_green", "#0b3d2a", metallic=0.0, roughness=0.6)
    c.material("leather_blue", "#102a55", metallic=0.0, roughness=0.55, tex="leather")
    c.material("marble", "#e9e4da", metallic=0.0, roughness=0.25, tex="marble_white")
    c.material("marble_black", "#111116", metallic=0.0, roughness=0.18, tex="marble_black")
    c.material("dark_metal", "#1b1b21", metallic=0.85, roughness=0.4)
    c.material("chrome", "#d8dde6", metallic=1.0, roughness=0.1)
    c.material("felt_green", "#0b5c38", metallic=0.0, roughness=0.95)
    c.material("felt_blue", "#123f7a", metallic=0.0, roughness=0.95)
    c.material("felt_red", "#6d1020", metallic=0.0, roughness=0.95)
    c.material("felt_burgundy", "#4a1224", metallic=0.0, roughness=0.95)
    c.material("felt_ruby", "#7a1226", metallic=0.0, roughness=0.95)
    c.material("ivory", "#f2ead6", metallic=0.0, roughness=0.35)
    c.material("glow_amber", "#ffb066", emission="#ffa24a", strength=1.4, roughness=0.35)
    c.material("glow_red", "#ff4a5a", emission="#ff2a44", strength=1.8, roughness=0.35)
    c.material("mirror", "#a9c0d4", metallic=1.0, roughness=0.04)
    c.material("bottle_green", "#1f7a3a", metallic=0.1, roughness=0.15)
    c.material("bottle_amber", "#c9821a", metallic=0.1, roughness=0.15)
    c.material("bottle_blue", "#2f6fb0", metallic=0.1, roughness=0.15)
    c.material("bottle_clear", "#cfe6e0", metallic=0.0, roughness=0.05, alpha=0.45)
    c.material("bottle_ruby", "#8a1a2a", metallic=0.1, roughness=0.15)
    c.material("glass_clear", "#dff0f5", metallic=0.0, roughness=0.03, alpha=0.28)
    c.material("glass_tumbler", "#b9d6de", metallic=0.0, roughness=0.06, alpha=0.38)
    # Cases de la roulette.
    c.material("wheel_red", "#a3141c", metallic=0.05, roughness=0.35, coat=0.4)
    c.material("wheel_black", "#141418", metallic=0.1, roughness=0.35, coat=0.4)
    c.material("wheel_green", "#0f7a3c", metallic=0.05, roughness=0.35, coat=0.4)
    c.material("wheel_ball", "#fff8e8", metallic=0.0, roughness=0.12, coat=0.8, emission="#fff2d0", strength=0.25)


def _studs(parent, count, radius, z, mat="gold", size=0.014, start=0.0, prefix="stud"):
    """Couronne de petits clous décoratifs (fusionnés ensuite par matériau)."""
    for i in range(count):
        a = start + (i / count) * math.tau
        c.sphere(f"{prefix}_{i}", size, mat, loc=(math.cos(a) * radius, math.sin(a) * radius, z), parent=parent, segments=5, rings=3)


def _chair(parent, x, y, z=0.0, rot=0.0, tall=False, fabric="leather", style=0, wood="wood_dark"):
    """Chaise de casino détaillée : assise galbée, dossier rembourré, piètement travaillé."""
    g = c.root(f"chair_tmp_{x:.2f}_{y:.2f}_{style}")
    g.parent = parent
    g.location = (x, y, z)
    g.rotation_euler = (0, 0, rot)
    back_h = 0.86 if tall else 0.58
    # Assise : cadre en bois mouluré + coussin bombé.
    c.box("assise_cadre", (0.52, 0.52, 0.055), wood, loc=(0, 0, 0.44), parent=g, bevel=0.03, bevel_segments=2)
    c.box("assise", (0.46, 0.46, 0.09), fabric, loc=(0, 0.005, 0.5), parent=g, bevel=0.045, bevel_segments=2)
    c.torus("assise_passepoil", 0.23, 0.012, "gold", loc=(0, 0, 0.462), parent=g, major_segments=12, minor_segments=3)
    _studs(g, 5, 0.225, 0.47, "brass", 0.012, prefix="clou_assise")
    # Dossier : deux styles de dossier (ovale capitonné / cadre ajouré).
    if style == 0:
        # Dossier ovale capitonné, cerclé d'or.
        c.sphere("dossier_galbe", 0.27, fabric, loc=(0, -0.22, 0.52 + back_h / 2), parent=g, scale=(0.82, 0.26, back_h / 0.54 * 0.82), segments=10, rings=6)
        c.torus("dossier_cercle", 0.2, 0.014, "gold", loc=(0, -0.295, 0.52 + back_h / 2), rot=(math.pi / 2, 0, 0), parent=g, major_segments=12, minor_segments=3)
        for i in range(3):
            c.sphere(f"bouton_{i}", 0.02, "brass", loc=(-0.09 + i * 0.09, -0.305, 0.52 + back_h / 2), parent=g, segments=5, rings=3)
    else:
        # Dossier à cadre doré et panneau capitonné en losange.
        for sx in (-1, 1):
            c.cylinder(f"montant_{sx}", 0.022, 0.026, back_h + 0.06, "gold", loc=(sx * 0.21, -0.22, 0.5 + back_h / 2), parent=g, segments=6)
            c.sphere(f"montant_bout_{sx}", 0.034, "gold_bright", loc=(sx * 0.21, -0.22, 0.54 + back_h), parent=g, segments=6, rings=4)
        c.box("dossier_panneau", (0.38, 0.07, back_h - 0.06), fabric, loc=(0, -0.22, 0.51 + back_h / 2), parent=g, bevel=0.035, bevel_segments=2)
        pts = []
        arch = 4
        for k in range(arch + 1):
            a = math.pi * k / arch
            pts.append((math.cos(a) * 0.21, -0.22, 0.52 + back_h + math.sin(a) * 0.11))
        c.tube("dossier_arche", pts, 0.022, "gold", parent=g, segments=4)
        c.sphere("dossier_crete", 0.045, "gold_bright", loc=(0, -0.22, 0.56 + back_h + 0.11), parent=g, scale=(1.4, 0.7, 1.0), segments=6, rings=4)
        for i in range(2):
            c.sphere(f"bouton_{i}", 0.019, "brass", loc=(-0.09 + i * 0.18, -0.26, 0.52 + back_h / 2), parent=g, segments=5, rings=3)
    # Piètement : 2 styles (pieds tournés / pieds galbés à sabot doré).
    if style == 0:
        for sx in (-1, 1):
            for sy, hh in ((0.2, 0.42), (-0.19, back_h * 0.35)):
                c.lathe(
                    f"pied_{sx}_{sy}",
                    [(0.0, 0.0), (0.034, 0.0), (0.045, 0.03), (0.03, 0.07), (0.042, 0.12), (0.032, 0.2), (0.04, hh * 0.72), (0.028, hh), (0.0, hh)],
                    "gold" if sy > 0 else wood,
                    loc=(sx * 0.2, sy, 0.0),
                    parent=g,
                    segments=6,
                )
                c.sphere(f"sabot_{sx}_{sy}", 0.028, "gold_bright", loc=(sx * 0.2, sy, 0.02), parent=g, scale=(1, 1, 0.6), segments=5, rings=3)
        c.torus("entretoise", 0.2, 0.012, "brass", loc=(0, 0.2, 0.18), rot=(0, 0, 0), parent=g, major_segments=10, minor_segments=3)
        c.sphere("entretoise_boule", 0.036, "gold", loc=(0, 0.2, 0.18), parent=g, segments=6, rings=4)
    else:
        for sx in (-1, 1):
            for sy in (0.21, -0.2):
                pts = [(sx * 0.2, sy, 0.42), (sx * 0.3, sy, 0.26), (sx * 0.33, sy, 0.1), (sx * 0.3, sy, 0.0)]
                c.tube(f"pied_galbe_{sx}_{sy}", pts, 0.032, wood, parent=g, segments=4)
                c.sphere(f"sabot_{sx}_{sy}", 0.045, "gold", loc=(sx * 0.3, sy, 0.025), parent=g, scale=(1, 1, 0.7), segments=6, rings=4)
        c.cylinder("traverse", 0.022, 0.022, 0.46, "gold", loc=(0, 0.2, 0.16), rot=(0, math.pi / 2, 0), parent=g, segments=6)
        c.sphere("traverse_boule", 0.04, "gold_bright", loc=(0, 0.2, 0.16), parent=g, segments=6, rings=4)
    return g


def _chair_ring(parent, radius, count, tall=False, fabric="leather", styles=(0, 1), wood="wood_dark"):
    """Dispose des chaises autour d'une table ronde, côté joueur exclu au sud."""
    for i in range(count):
        a = -math.pi * 0.72 + (i / (count - 1)) * math.pi * 1.44
        cx = math.cos(a) * (radius + 0.62)
        cy = math.sin(a) * (radius + 0.62)  # avant = -Y : le joueur est à +Y
        _chair(parent, cx, cy + 0.1, 0.0, math.atan2(-cx, -(cy + 0.1)), tall, fabric, styles[i % len(styles)], wood)


def _cup_and_ashtray(parent, x, y, z, mat_tray="wood_dark"):
    """Cendrier tourné et porte-verre en laiton (petits maillages fusionnés)."""
    c.lathe(
        "cendrier",
        [(0.0, 0.0), (0.075, 0.0), (0.082, 0.012), (0.07, 0.028), (0.05, 0.032), (0.045, 0.02), (0.0, 0.018)],
        mat_tray,
        loc=(x, y, z),
        parent=parent,
        segments=10,
        bevel=0.0,
    )
    c.torus("cendrier_or", 0.078, 0.006, "gold", loc=(x, y, z + 0.014), parent=parent, major_segments=10, minor_segments=3)
    for k, (dx, dy) in enumerate(((0.16, 0.03), (-0.14, -0.04))):
        c.lathe(
            f"porte_verre_{k}",
            [(0.0, 0.0), (0.036, 0.0), (0.04, 0.008), (0.032, 0.012), (0.0, 0.01)],
            "gold",
            loc=(x + dx, y + dy, z),
            parent=parent,
            segments=6,
        )
        c.cylinder(f"verre_{k}", 0.024, 0.028, 0.075, "glass_tumbler", loc=(x + dx, y + dy, z + 0.045), parent=parent, segments=6, smooth=True)


def _felts(kind: str, suffix: str = "", palette: str = "classic") -> None:
    c.reset()
    root = c.root(f"{kind}_table{suffix}")
    _mats()
    radius, felt, fabric, tall = {
        "blackjack": (1.3, "felt_green", "leather_green", False),
        "poker": (1.5, "felt_blue", "leather", False),
        "baccarat": (1.45, "felt_red", "leather", True),
    }[kind]
    wood = "wood_dark"
    if palette == "royal":
        wood = "wood_plain_dark"
        felt = {"blackjack": "felt_burgundy", "poker": "felt_green", "baccarat": "felt_blue"}[kind]
        fabric = {"blackjack": "leather_plain_black", "poker": "leather_plain_blue", "baccarat": "leather_plain"}[kind]

    # ---- Piètement sculpté : embase tournée, 4 pieds à enroulement, colonne à bagues.
    c.lathe(
        "embase",
        [(0.0, 0.0), (0.58, 0.0), (0.66, 0.025), (0.7, 0.07), (0.64, 0.1), (0.5, 0.11), (0.42, 0.13), (0.0, 0.13)],
        wood,
        segments=16,
    )
    c.lathe("embase_or", [(0.5, 0.105), (0.56, 0.11), (0.56, 0.13), (0.5, 0.135)], "gold", segments=16)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        pts = []
        for k in range(4):
            t = k / 3
            rr = 0.56 + 0.16 * math.sin(t * math.pi)
            pts.append((math.cos(a) * rr, math.sin(a) * rr, 0.015 + 0.09 * (1 - t) ** 2))
        c.tube(f"pied_sculpte_{i}", pts, 0.045, wood, segments=4)
        c.sphere(f"pied_griffe_{i}", 0.06, "gold", loc=(math.cos(a) * 0.74, math.sin(a) * 0.74, 0.035), scale=(1.1, 0.9, 0.7), segments=6, rings=4)
    # Colonne cannelée : silhouette tournée avec plusieurs bagues.
    c.lathe(
        "colonne",
        [(0.0, 0.12), (0.34, 0.12), (0.3, 0.16), (0.25, 0.2), (0.23, 0.34), (0.27, 0.4), (0.22, 0.46), (0.2, 0.6), (0.24, 0.66), (0.2, 0.7), (0.0, 0.72)],
        wood,
        segments=14,
    )
    for z, r in ((0.18, 0.31), (0.33, 0.255), (0.42, 0.28), (0.58, 0.225), (0.66, 0.27)):
        c.torus(f"bague_{z:.2f}", r, 0.022, "gold", loc=(0, 0, z), major_segments=12, minor_segments=4)
    # Flûtes dorées sur la colonne (8 petits tubes verticaux galbés).
    for i in range(8):
        a = (i / 8) * math.tau
        pts = [(math.cos(a) * (0.26 - 0.03 * math.sin(t * math.pi)), math.sin(a) * (0.26 - 0.03 * math.sin(t * math.pi)), 0.24 + 0.3 * t) for t in (0.0, 0.5, 1.0)]
        c.tube(f"flute_{i}", pts, 0.016, "gold", segments=3)
    # Support tourné sous le plateau.
    c.lathe(
        "support",
        [(0.24, 0.7), (0.34, 0.72), (0.5, 0.76), (0.58, 0.8), (0.54, 0.845), (0.0, 0.86)],
        "gold",
        segments=16,
    )
    c.torus("support_moulure", 0.56, 0.03, "wood_dark" if palette == "classic" else "wood_plain", loc=(0, 0, 0.8), major_segments=16, minor_segments=4)

    # ---- Plateau : bois mouluré, feutre, bordure rembourrée à passepoil et clous.
    c.cylinder("plateau_bord", radius + 0.09, radius + 0.07, 0.075, wood, loc=(0, 0, 0.85), segments=24)
    c.cylinder("feutre", radius, radius, 0.09, felt, loc=(0, 0, 0.875), segments=24)
    c.torus("bordure", radius - 0.02, 0.098, fabric, loc=(0, 0, 0.9), parent=root, major_segments=24, minor_segments=6)
    c.torus("liseré_or", radius + 0.055, 0.026, "gold", loc=(0, 0, 0.85), parent=root, major_segments=24, minor_segments=4)
    c.torus("liseré_haut", radius - 0.105, 0.016, "gold", loc=(0, 0, 0.978), parent=root, major_segments=24, minor_segments=4)
    c.torus("feutre_lisere", radius - 0.17, 0.008, "gold", loc=(0, 0, 0.921), parent=root, major_segments=24, minor_segments=3)
    _studs(root, 16, radius + 0.082, 0.94, "brass", 0.015, prefix="clou_rail")
    # Étape 10 : pas de médaillon central au poker — le tableau reste libre et
    # le pot (jetons + étiquette) est posé derrière, sans jamais toucher les cartes.
    if kind != "poker":
        c.lathe("medaillon", [(0.0, 0.0), (0.3, 0.0), (0.31, 0.006), (0.28, 0.012), (0.0, 0.012)], wood if palette == "classic" else "gold", loc=(0, 0, 0.921), parent=root, segments=16)
        c.torus("medaillon_or", 0.3, 0.012, "gold", loc=(0, 0, 0.932), parent=root, major_segments=16, minor_segments=3)
        c.prism("medaillon_losange", [(-0.16, 0), (0, -0.11), (0.16, 0), (0, 0.11)], 0.008, "gold_bright" if palette == "classic" else "ivory", loc=(0, 0, 0.938), parent=root, bevel=0.003)

    # ---- Accessoires de table : cendriers, porte-verres, pupitre du croupier.
    _cup_and_ashtray(root, -0.55, -radius + 0.3, 0.921)
    _cup_and_ashtray(root, 0.55, -radius + 0.3, 0.921)
    # Lot 12 : pupitre et sabot reculés de 6 cm vers le croupier pour ne plus
    # toucher le bas des deux cartes du joueur en vue au siège.
    c.box("pupitre", (0.55, 0.3, 0.09), wood, loc=(0, -radius + 0.06, 0.96), rot=(0.14, 0, 0), parent=root, bevel=0.028, bevel_segments=2)
    c.box("pupitre_or", (0.58, 0.3, 0.022), "gold", loc=(0, -radius + 0.06, 1.012), rot=(0.14, 0, 0), parent=root, bevel=0.01)
    c.box("pupitre_sabot", (0.3, 0.14, 0.07), "wood_dark", loc=(0.0, -radius + 0.09, 1.058), rot=(0.2, 0, 0), parent=root, bevel=0.022, bevel_segments=2)
    c.box("pupitre_sabot_or", (0.33, 0.03, 0.025), "gold", loc=(0.0, -radius + 0.01, 1.092), rot=(0.2, 0, 0), parent=root, bevel=0.008)

    # ---- Chaises autour de la table (deux styles alternés).
    _chair_ring(root, radius, 7 if kind == "poker" else 5, tall, fabric, (0, 1) if palette == "classic" else (1, 0), wood)
    # Petite chaise de croupier (tabouret haut) au nord.
    c.lathe("tabouret_croupier", [(0.0, 0.0), (0.18, 0.0), (0.2, 0.02), (0.05, 0.05), (0.04, 0.52), (0.22, 0.56), (0.23, 0.62), (0.0, 0.64)], "gold", loc=(0.85, -radius - 0.1, 0.0), parent=root, segments=12)

    c.export(f"{kind}_table{suffix}", "public/models", uv=True)


def build_blackjack():
    _felts("blackjack")


def build_poker():
    _felts("poker")


def build_baccarat():
    _felts("baccarat")


def build_blackjack_b():
    _felts("blackjack", "_b", "royal")


def build_poker_b():
    _felts("poker", "_b", "royal")


def build_baccarat_b():
    _felts("baccarat", "_b", "royal")


def _roulette_wheel(wheel, R):
    """Roue complète : cuvette tournée, rotor à 37 cases, tourelle et bille.

    Contrat d'animation (Three.js) : la case d'index i (ROULETTE_ORDER) est à
    l'angle local Three φ_i = -π/2 + (i + 0.5) * 2π/37, soit en Blender
    a_i = π/2 - (i + 0.5) * 2π/37 (Three z = -Blender y), rayon R * 0.78.
    """
    step = math.tau / len(ROULETTE_ORDER)
    # Cuvette tournée en bois : paroi épaisse et rebord.
    c.lathe(
        "cuvette",
        [
            (0.0, 0.0), (R * 0.9, 0.0), (R * 1.04, 0.04), (R * 1.09, 0.13), (R * 1.09, 0.18),
            (R * 1.05, 0.2), (R * 1.0, 0.185), (R * 0.97, 0.13), (R * 0.94, 0.05), (R * 0.9, 0.035), (0.0, 0.035),
        ],
        "wood_dark",
        parent=wheel,
        segments=24,
    )
    c.torus("cuvette_or", R * 1.045, 0.05, "gold", loc=(0, 0, 0.178), parent=wheel, major_segments=24, minor_segments=5)
    c.torus("cuvette_filet", R * 0.985, 0.014, "brass", loc=(0, 0, 0.165), parent=wheel, major_segments=18, minor_segments=3)
    # Poignées décoratives sur le rebord (8 blocs de laiton).
    for i in range(8):
        a = (i / 8) * math.tau + math.pi / 8
        c.box(f"cuvette_poignee_{i}", (0.055, 0.032, 0.03), "gold", loc=(math.cos(a) * R * 1.085, math.sin(a) * R * 1.085, 0.185), rot=(0, 0, a + math.pi / 2), parent=wheel, bevel=0.01)

    # Rotor : disque tourné + 37 cases + cloisons + bordure.
    rotor = c.root("Rotor")
    rotor.parent = wheel
    rotor.location = (0, 0, 0.19)
    ROTOR = R * 0.9
    c.lathe(
        "rotor_disque",
        [(0.0, 0.0), (ROTOR * 0.55, 0.0), (ROTOR * 0.78, 0.012), (ROTOR * 0.95, 0.022), (ROTOR, 0.0), (ROTOR, -0.02), (0.0, -0.02)],
        "wood",
        parent=rotor,
        segments=16,
        smooth=True,
    )
    c.torus("rotor_bord", R * 0.88, 0.024, "gold", loc=(0, 0, 0.022), parent=rotor, major_segments=16, minor_segments=4)
    c.torus("rotor_bord_int", R * 0.6, 0.016, "gold", loc=(0, 0, 0.012), parent=rotor, major_segments=16, minor_segments=3)
    for i, number in enumerate(ROULETTE_ORDER):
        a = math.pi / 2 - (i + 0.5) * step
        rr = R * 0.78
        mat = "wheel_green" if number == 0 else ("wheel_red" if number in ROULETTE_REDS else "wheel_black")
        # Case : cuvette circulaire évidée (bague + fond) pour lire la couleur.
        c.cylinder(f"case_{i}", 0.037, 0.037, 0.03, mat, loc=(math.cos(a) * rr, math.sin(a) * rr, -0.011), parent=rotor, segments=8)
        c.torus(f"case_liseré_{i}", 0.038, 0.005, "gold", loc=(math.cos(a) * rr, math.sin(a) * rr, 0.004), parent=rotor, major_segments=8, minor_segments=3)
        # Cloison radiale en laiton entre deux cases.
        am = a + step / 2
        c.box(
            f"cloison_{i}",
            (0.078, 0.014, 0.042),
            "gold",
            loc=(math.cos(am) * rr, math.sin(am) * rr, 0.014),
            rot=(0, 0, am),
            parent=rotor,
            bevel=0.006,
            bevel_segments=1,
        )
        # Petit frein en laiton sur la bordure extérieure (un sur deux).
        if i % 2 == 0:
            c.sphere(f"frein_{i}", 0.018, "gold_bright", loc=(math.cos(am) * R * 0.87, math.sin(am) * R * 0.87, 0.03), parent=rotor, segments=5, rings=3)
    # Moyeu tourné du rotor.
    c.lathe("rotor_moyeu", [(0.0, 0.0), (R * 0.34, 0.0), (R * 0.32, 0.02), (R * 0.22, 0.045), (R * 0.16, 0.05), (0.0, 0.05)], "gold", parent=rotor, segments=14)

    # Tourelle fixe : tige tournée, bagues, plateau en étoile et sphère terminale.
    c.lathe(
        "tourelle",
        [
            (0.0, 0.04), (0.13, 0.04), (0.1, 0.07), (0.07, 0.1), (0.075, 0.2), (0.095, 0.28), (0.06, 0.32),
            (0.055, 0.4), (0.075, 0.44), (0.05, 0.46), (0.0, 0.46),
        ],
        "gold",
        parent=wheel,
        segments=16,
    )
    c.torus("tourelle_anneau", 0.15, 0.02, "gold_bright", loc=(0, 0, 0.42), parent=wheel, major_segments=12, minor_segments=3)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        c.box(f"tourelle_bras_{i}", (0.18, 0.028, 0.022), "gold", loc=(math.cos(a) * 0.19, math.sin(a) * 0.19, 0.4), rot=(0, 0, a), parent=wheel, bevel=0.008)
        c.sphere(f"tourelle_bout_{i}", 0.03, "gold_bright", loc=(math.cos(a) * 0.29, math.sin(a) * 0.29, 0.4), parent=wheel, segments=5, rings=3)
    c.sphere("tourelle_boule", 0.062, "gold_bright", loc=(0, 0, 0.51), parent=wheel, segments=8, rings=5)

    # Bille en ivoire (nœud animé, centrée sur l'origine de Ball).
    ball = c.root("Ball")
    ball.parent = wheel
    a0 = math.pi / 2 - 0.5 * step
    ball.location = (math.cos(a0) * R * 0.78, math.sin(a0) * R * 0.78, 0.236)
    c.sphere("bille", 0.042, "wheel_ball", loc=(0, 0, 0), parent=ball, segments=12, rings=8)

    # Un maillage par nœud animé : RotorBody, BallBody, WheelBody (le reste du décor de la roue).
    c.join_children(rotor, "RotorBody")
    c.join_children(ball, "BallBody")
    c.join_children(wheel, "WheelBody")
    return rotor, ball, wheel


def _roulette(suffix: str = "", palette: str = "classic") -> None:
    c.reset()
    root = c.root(f"roulette_table{suffix}")
    _mats()
    w, d = 3.5, 2.2
    wood = "wood" if palette == "classic" else "wood_plain_dark"
    wood2 = "wood_dark" if palette == "classic" else "wood_plain"
    leather = "leather" if palette == "classic" else "leather_plain_black"
    felt = "felt_green" if palette == "classic" else "felt_burgundy"

    # ---- Caisse : plinthe, pieds tournés, caisson à panneaux moulurés, ceinture dorée.
    c.box("plinthe", (w * 0.84, d * 0.64, 0.08), "wood_dark", loc=(0, 0, 0.05), parent=root, bevel=0.03, bevel_segments=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.lathe(
                f"pied_{sx}_{sy}",
                [(0.0, 0.0), (0.085, 0.0), (0.1, 0.025), (0.075, 0.06), (0.095, 0.11), (0.07, 0.15), (0.0, 0.16)],
                wood2,
                loc=(sx * w * 0.38, sy * d * 0.27, 0.0),
                parent=root,
                segments=18,
            )
            c.torus(f"pied_bague_{sx}_{sy}", 0.086, 0.016, "gold", loc=(sx * w * 0.38, sy * d * 0.27, 0.085), parent=root, major_segments=20, minor_segments=6)
    c.box("caisse", (w * 0.86, d * 0.66, 0.62), wood, loc=(0, 0, 0.42), parent=root, bevel=0.07, bevel_segments=2, smooth=True)
    # Panneaux latéraux moulurés + rosaces dorées.
    for sx in (-1, 1):
        c.box("panneau_lateral", (0.05, d * 0.5, 0.42), wood2, loc=(sx * w * 0.43, 0, 0.42), parent=root, bevel=0.028, bevel_segments=2)
        c.box("panneau_lateral_centre", (0.06, d * 0.36, 0.28), wood, loc=(sx * w * 0.438, 0, 0.42), parent=root, bevel=0.03, bevel_segments=2)
        for sy in (-1, 1):
            c.box("panneau_or", (0.03, 0.025, 0.34), "gold", loc=(sx * w * 0.445, sy * d * 0.21, 0.42), parent=root, bevel=0.008)
        c.lathe("rosace", [(0.0, 0.0), (0.085, 0.0), (0.085, 0.022), (0.055, 0.035), (0.0, 0.04)], "gold", loc=(sx * w * 0.45, 0, 0.42), rot=(0, sx * math.pi / 2, 0), parent=root, segments=20, bevel=0.008)
        c.sphere("rosace_bouton", 0.035, "gold_bright", loc=(sx * w * 0.475, 0, 0.42), parent=root, segments=12, rings=8)
        # Console sous le plateau : enroulement doré.
        pts = [(sx * w * 0.4, 0.0, 0.74), (sx * w * 0.46, 0.0, 0.68), (sx * w * 0.47, 0.0, 0.6), (sx * w * 0.44, 0.0, 0.56)]
        c.tube(f"console_{sx}", pts, 0.034, "gold", parent=root, segments=10)
    # Façade joueur (+Y) : trois panneaux à cadre doré.
    for k in (-1, 0, 1):
        px = k * w * 0.26
        c.box(f"facade_panneau_{k}", (w * 0.2, 0.04, 0.36), wood2, loc=(px, d * 0.33, 0.42), parent=root, bevel=0.03, bevel_segments=2)
        c.box(f"facade_panneau_in_{k}", (w * 0.15, 0.05, 0.26), wood, loc=(px, d * 0.335, 0.42), parent=root, bevel=0.03, bevel_segments=2)
        for sxx in (-1, 1):
            c.box(f"facade_or_v_{k}_{sxx}", (0.022, 0.028, 0.3), "gold", loc=(px + sxx * w * 0.085, d * 0.35, 0.42), parent=root, bevel=0.007)
        for szz in (-1, 1):
            c.box(f"facade_or_h_{k}_{szz}", (w * 0.2, 0.028, 0.022), "gold", loc=(px, d * 0.35, 0.42 + szz * 0.16), parent=root, bevel=0.007)
    c.box("caisse_bandeau", (w * 0.9, d * 0.7, 0.085), "gold", loc=(0, 0, 0.755), parent=root, bevel=0.032, bevel_segments=2)
    c.box("caisse_bandeau_bois", (w * 0.88, d * 0.68, 0.04), wood2, loc=(0, 0, 0.79), parent=root, bevel=0.018, bevel_segments=2)

    # ---- Plateau incliné vers le joueur, tapis, bordure rembourrée à passepoil et clous.
    c.box("plateau", (w, d, 0.085), wood, loc=(0, 0, 0.845), parent=root, bevel=0.04, bevel_segments=2)
    c.box("plateau_feutre", (w * 0.92, d * 0.86, 0.012), felt, loc=(-0.12, 0, 0.892), parent=root)
    c.box("plateau_liseré", (w * 0.9, d * 0.84, 0.008), "gold", loc=(-0.12, 0, 0.893), parent=root, bevel=0.004)
    c.box("plateau_feutre_in", (w * 0.885, d * 0.82, 0.012), felt, loc=(-0.12, 0, 0.897), parent=root)
    for sy in (-1, 1):
        c.box("bordure", (w + 0.08, 0.13, 0.1), leather, loc=(0, sy * (d / 2 - 0.02), 0.935), parent=root, bevel=0.04, bevel_segments=2, smooth=True)
        c.box("passepoil", (w + 0.1, 0.035, 0.022), "gold", loc=(0, sy * (d / 2 - 0.02), 0.99), parent=root, bevel=0.01)
        for k in range(14):
            px = -w / 2 + 0.12 + k * (w - 0.24) / 13
            c.sphere(f"clou_{sy}_{k}", 0.015, "brass", loc=(px, sy * (d / 2 + 0.055), 0.925), parent=root, segments=8, rings=6)
    for sx in (-1, 1):
        c.box("bordure", (0.13, d + 0.04, 0.1), leather, loc=(sx * (w / 2 - 0.02), 0, 0.935), parent=root, bevel=0.04, bevel_segments=2, smooth=True)
        c.box("passepoil", (0.035, d + 0.06, 0.022), "gold", loc=(sx * (w / 2 - 0.02), 0, 0.99), parent=root, bevel=0.01)
        for k in range(8):
            py = -d / 2 + 0.14 + k * (d - 0.28) / 7
            c.sphere(f"clou_{sx}_{k}", 0.015, "brass", loc=(sx * (w / 2 + 0.052), py, 0.925), parent=root, segments=8, rings=6)

    # Accessoires : cendrier, porte-verres, bouteille et deux verres près du croupier.
    _cup_and_ashtray(root, -1.25, d / 2 - 0.22, 0.903)
    c.lathe("bouteille_table", [(0.0, 0.0), (0.035, 0.0), (0.04, 0.02), (0.04, 0.14), (0.028, 0.19), (0.014, 0.22), (0.014, 0.27), (0.0, 0.27)], "bottle_green", loc=(1.35, d / 2 - 0.24, 0.903), parent=root, segments=14)
    c.cylinder("bouteille_etiquette", 0.041, 0.041, 0.07, "ivory", loc=(1.35, d / 2 - 0.24, 0.99), parent=root, segments=14)
    c.lathe("verre_table", [(0.0, 0.0), (0.026, 0.0), (0.03, 0.03), (0.032, 0.09), (0.028, 0.09), (0.026, 0.03), (0.0, 0.02)], "glass_tumbler", loc=(1.18, d / 2 - 0.3, 0.903), parent=root, segments=14)
    c.cylinder("verre_boisson", 0.024, 0.025, 0.035, "bottle_amber", loc=(1.18, d / 2 - 0.3, 0.94), parent=root, segments=14)
    # Râtelier à jetons côté joueur.
    c.box("ratelier", (0.62, 0.11, 0.055), "wood_dark", loc=(-0.3, d / 2 + 0.02, 0.99), parent=root, bevel=0.02, bevel_segments=2)
    for k, mat in enumerate(("wheel_red", "wheel_black", "wheel_green", "wheel_red", "wheel_black")):
        c.cylinder(f"ratelier_jeton_{k}", 0.035, 0.035, 0.022, mat, loc=(-0.56 + k * 0.13, d / 2 + 0.02, 1.028), parent=root, segments=14, bevel=0.004)

    # ---- Roue : nœuds animés Wheel > Rotor, Ball (voir _roulette_wheel).
    wx = w / 2 - 0.72
    wheel = c.root("Wheel")
    wheel.parent = root
    wheel.location = (wx, 0, 0.92)
    R = 0.56
    _roulette_wheel(wheel, R)
    # Repère doré fixe (loi du jeu) sur le rebord de la cuvette, côté joueur (+Y local).
    c.prism(
        "repere_roue",
        [(-0.04, 0.0), (0.0, -0.1), (0.04, 0.0), (0.0, 0.035)],
        0.03,
        "gold_bright",
        loc=(wx, -R * 1.12, 0.92 + 0.185),
        rot=(math.pi / 2, 0, 0),
        parent=root,
        bevel=0.008,
    )
    c.torus("repere_anneau", 0.085, 0.014, "gold", loc=(wx, -R * 1.15, 0.92 + 0.2), rot=(math.pi / 2, 0, 0), parent=root, major_segments=16, minor_segments=6)

    # ---- Chaises côté joueur (+Y), tournées vers la table (deux styles).
    _chair(root, -0.5, d / 2 + 0.38, 0.0, math.pi, False, leather, 0, wood2)
    _chair(root, 0.7, d / 2 + 0.38, 0.0, math.pi, False, leather, 1, wood2)

    c.export(f"roulette_table{suffix}", "public/models", uv=True)


def build_roulette():
    _roulette()


def build_roulette_b():
    _roulette("_b", "royal")


def _craps(suffix: str = "", palette: str = "classic") -> None:
    """Table de craps : longue table en feutre, rails rembourrés, chaises (dés animés par le jeu)."""
    c.reset()
    root = c.root(f"craps_table{suffix}")
    _mats()
    w, d = 4.4, 2.0
    wood = "wood" if palette == "classic" else "wood_plain_dark"
    wood2 = "wood_dark" if palette == "classic" else "wood_plain"
    leather = "leather" if palette == "classic" else "leather_plain_black"
    felt = "felt_green" if palette == "classic" else "felt_blue"

    # Plinthe et pieds tournés.
    c.box("plinthe", (w * 0.8, d * 0.58, 0.08), "wood_dark", loc=(0, 0, 0.05), parent=root, bevel=0.03, bevel_segments=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.lathe(f"pied_{sx}_{sy}", [(0.0, 0.0), (0.08, 0.0), (0.095, 0.025), (0.07, 0.06), (0.085, 0.11), (0.065, 0.15), (0.0, 0.16)], wood2, loc=(sx * w * 0.36, sy * d * 0.24, 0.0), parent=root, segments=18)
            c.torus(f"pied_bague_{sx}_{sy}", 0.082, 0.015, "gold", loc=(sx * w * 0.36, sy * d * 0.24, 0.085), parent=root, major_segments=18, minor_segments=6)
    # Caisson et panneaux.
    c.box("caisse", (w * 0.82, d * 0.6, 0.62), wood, loc=(0, 0, 0.42), parent=root, bevel=0.07, bevel_segments=2, smooth=True)
    for k in (-1, 0, 1):
        px = k * w * 0.25
        c.box(f"panneau_{k}", (w * 0.19, 0.04, 0.4), wood2, loc=(px, d * 0.3, 0.42), parent=root, bevel=0.03, bevel_segments=2)
        c.box(f"panneau_in_{k}", (w * 0.14, 0.05, 0.28), wood, loc=(px, d * 0.305, 0.42), parent=root, bevel=0.03, bevel_segments=2)
        for sxx in (-1, 1):
            c.box(f"panneau_or_v_{k}_{sxx}", (0.022, 0.028, 0.32), "gold", loc=(px + sxx * w * 0.08, d * 0.32, 0.42), parent=root, bevel=0.007)
        for szz in (-1, 1):
            c.box(f"panneau_or_h_{k}_{szz}", (w * 0.19, 0.028, 0.022), "gold", loc=(px, d * 0.32, 0.42 + szz * 0.17), parent=root, bevel=0.007)
    c.box("caisse_or", (w * 0.9, d * 0.7, 0.08), "gold", loc=(0, 0, 0.74), parent=root, bevel=0.03, bevel_segments=2)
    c.box("plateau", (w, d, 0.14), wood, loc=(0, 0, 0.83), parent=root, bevel=0.045, bevel_segments=2)
    # Tapis de feutre (le jeu pose sa texture à y = 0.917) et liseré.
    c.box("tapis_base", (w * 0.9, d * 0.78, 0.014), felt, loc=(0, 0, 0.906), parent=root)
    c.box("tapis_lisere", (w * 0.86, d * 0.74, 0.006), "gold", loc=(0, 0, 0.912), parent=root, bevel=0.002)
    c.box("tapis_base_in", (w * 0.845, d * 0.725, 0.014), felt, loc=(0, 0, 0.911), parent=root)
    # Rails rembourrés à passepoil et clous.
    for sy in (-1, 1):
        c.box("rail", (w + 0.1, 0.18, 0.15), wood, loc=(0, sy * (d / 2 - 0.02), 0.96), parent=root, bevel=0.055, bevel_segments=2, smooth=True)
        c.box("rail_or", (w + 0.1, 0.05, 0.026), "gold", loc=(0, sy * (d / 2 - 0.02), 1.045), parent=root, bevel=0.012)
        c.cylinder("rail_rembourre", 0.072, 0.072, w - 0.06, leather, loc=(0, sy * (d / 2 + 0.06), 0.955), rot=(0, math.pi / 2, 0), parent=root, segments=20, smooth=True)
        for k in range(16):
            px = -w / 2 + 0.18 + k * (w - 0.36) / 15
            c.sphere(f"rail_clou_{sy}_{k}", 0.016, "brass", loc=(px, sy * (d / 2 + 0.125), 0.955), parent=root, segments=8, rings=6)
    for sx in (-1, 1):
        c.box("rail_cote", (0.18, d, 0.15), wood, loc=(sx * (w / 2 - 0.02), 0, 0.96), parent=root, bevel=0.055, bevel_segments=2, smooth=True)
        c.box("rail_cote_or", (0.05, d, 0.026), "dark_metal", loc=(sx * (w / 2 - 0.02), 0, 1.045), parent=root, bevel=0.012)
        # Poteaux d'angle en laiton.
        for sy in (-1, 1):
            c.lathe(f"poteau_{sx}_{sy}", [(0.0, 0.0), (0.07, 0.0), (0.075, 0.03), (0.05, 0.07), (0.06, 0.13), (0.045, 0.17), (0.0, 0.17)], "gold", loc=(sx * (w / 2 - 0.02), sy * (d / 2 - 0.02), 1.0), parent=root, segments=18)
            c.sphere(f"poteau_boule_{sx}_{sy}", 0.05, "gold_bright", loc=(sx * (w / 2 - 0.02), sy * (d / 2 - 0.02), 1.2), parent=root, segments=14, rings=8)
    # Râtelier à jetons, cendriers, bâton du croupier.
    c.box("ratelier", (0.72, 0.12, 0.06), "wood_dark", loc=(-1.2, d / 2 + 0.05, 0.99), parent=root, bevel=0.022, bevel_segments=2)
    for k, mat in enumerate(("wheel_red", "wheel_black", "wheel_green", "wheel_red", "wheel_black")):
        c.cylinder(f"ratelier_jeton_{k}", 0.036, 0.036, 0.022, mat, loc=(-1.46 + k * 0.13, d / 2 + 0.05, 1.03), parent=root, segments=14, bevel=0.004)
    _cup_and_ashtray(root, -1.65, -d / 2 + 0.22, 0.923)
    _cup_and_ashtray(root, 1.65, -d / 2 + 0.22, 0.923)
    c.cylinder("baton", 0.022, 0.027, 0.9, "wood_dark", loc=(-0.7, 0.45, 0.97), rot=(math.pi / 2, 0, 0.6), parent=root, segments=12, bevel=0.008)
    c.cylinder("baton_poignee", 0.03, 0.027, 0.16, "gold", loc=(-1.08, 0.74, 0.97), rot=(math.pi / 2, 0, 0.6), parent=root, segments=12, bevel=0.008)
    c.sphere("baton_bout", 0.042, "gold_bright", loc=(-0.95, 0.82, 0.97), parent=root, segments=14, rings=8)
    # Chaises côté joueur (+Y), tournées vers la table, deux styles alternés.
    for i, x in enumerate((-1.5, -0.5, 0.5, 1.5)):
        _chair(root, x, d / 2 + 0.38, 0.0, math.pi, False, leather, i % 2, wood2)
    c.export(f"craps_table{suffix}", "public/models", uv=True)


def build_craps():
    _craps()


def build_craps_b():
    _craps("_b", "royal")


def build_bar_counter():
    """Comptoir du Bar Le Royale et son contre-bar (centré sur le comptoir, longueur 10 m)."""
    c.reset()
    root = c.root("bar_counter")
    _mats()
    L = 10.0
    # ---- Comptoir (côté joueur : x négatif).
    c.box("plinthe", (1.42, L, 0.13), "wood_ebony", loc=(0, 0, 0.065), parent=root, bevel=0.025, bevel_segments=2)
    c.box("comptoir", (1.4, L, 0.92), "wood", loc=(0, 0, 0.59), parent=root, bevel=0.05, bevel_segments=2, smooth=True)
    c.box("comptoir_socle", (1.48, L + 0.06, 0.1), "wood_dark", loc=(0, 0, 0.17), parent=root, bevel=0.035, bevel_segments=2)
    # Façade : 10 travées à panneau mouluré, fond lumineux ambré et cadres dorés.
    bay = (L - 0.5) / 10
    for k in range(10):
        y = -L / 2 + 0.25 + (k + 0.5) * bay
        c.box(f"fond_lumineux_{k}", (0.04, bay - 0.14, 0.68), "glow_amber", loc=(-0.7, y, 0.6), parent=root, bevel=0.012)
        c.box(f"panneau_{k}", (0.055, bay - 0.26, 0.5), "wood_dark", loc=(-0.725, y, 0.6), parent=root, bevel=0.035, bevel_segments=2)
        c.box(f"panneau_in_{k}", (0.065, bay - 0.38, 0.36), "wood", loc=(-0.735, y, 0.6), parent=root, bevel=0.04, bevel_segments=2, subsurf=0)
        for sz in (-1, 1):
            c.box(f"panneau_or_h_{k}_{sz}", (0.028, bay - 0.3, 0.022), "gold", loc=(-0.77, y, 0.6 + sz * 0.215), parent=root, bevel=0.007)
        for sy in (-1, 1):
            c.box(f"panneau_or_v_{k}_{sy}", (0.028, 0.022, 0.45), "gold", loc=(-0.77, y + sy * (bay / 2 - 0.15), 0.6), parent=root, bevel=0.007)
        # Console d'applique sous le plateau.
        c.sphere(f"applique_{k}", 0.035, "gold_bright", loc=(-0.74, y, 0.92), parent=root, segments=10, rings=6)
    for z in (0.16, 1.0):
        c.box("moulure_or", (0.075, L, 0.055), "gold", loc=(-0.735, 0, z), parent=root, bevel=0.018, bevel_segments=2)
    for k in range(11):
        y = -L / 2 + 0.25 + k * bay
        c.box("montant", (0.09, 0.085, 0.86), "wood_dark", loc=(-0.745, y, 0.59), parent=root, bevel=0.024, bevel_segments=2)
        c.box("montant_base", (0.11, 0.11, 0.09), "gold", loc=(-0.75, y, 0.245), parent=root, bevel=0.02)
        c.box("montant_chapiteau", (0.11, 0.11, 0.07), "gold", loc=(-0.75, y, 0.985), parent=root, bevel=0.02)
    # Plateau en marbre blanc à nez arrondi et sous-comptoir doré.
    c.box("plateau_marbre", (1.72, L + 0.4, 0.1), "marble", loc=(0, 0, 1.13), parent=root, bevel=0.04, bevel_segments=2, smooth=True)
    c.cylinder("plateau_nez", 0.055, 0.055, L + 0.4, "marble", loc=(-0.855, 0, 1.13), rot=(math.pi / 2, 0, 0), parent=root, segments=20, bevel=0.02, bevel_segments=2)
    c.box("sous_plateau", (1.56, L + 0.16, 0.05), "gold", loc=(0, 0, 1.07), parent=root, bevel=0.018)
    c.cylinder("sous_plateau_baguette", 0.03, 0.03, L + 0.16, "gold_bright", loc=(-0.79, 0, 1.075), rot=(math.pi / 2, 0, 0), parent=root, segments=12)
    # Repose-pieds en laiton, supports moulurés.
    c.cylinder("repose_pieds", 0.036, 0.036, L, "gold_bright", loc=(-0.94, 0, 0.24), rot=(math.pi / 2, 0, 0), parent=root, segments=16, bevel=0.008)
    for k in range(5):
        y = -L / 2 + 0.6 + k * ((L - 1.2) / 4)
        c.cylinder("support_pied", 0.024, 0.024, 0.26, "gold", loc=(-0.81, y, 0.24), rot=(0, math.pi / 2, 0), parent=root, segments=12)
        c.sphere("support_pied_boule", 0.042, "gold_bright", loc=(-0.82, y, 0.24), parent=root, segments=12, rings=8)
        c.sphere("support_pied_fixe", 0.055, "brass", loc=(-0.72, y, 0.25), parent=root, scale=(0.6, 1, 1), segments=12, rings=8)
    # Tireuses à bière : tour, col de cygne, poignée tournée, grille égouttoir.
    for y in (-1.2, 0.0):
        c.lathe("tireuse_base", [(0.0, 0.0), (0.1, 0.0), (0.09, 0.03), (0.06, 0.06), (0.07, 0.1), (0.05, 0.14), (0.0, 0.14)], "brass", loc=(0, y, 1.18), parent=root, segments=18)
        pts = [(0, y, 1.3), (0, y, 1.42), (-0.03, y, 1.48), (-0.09, y, 1.5), (-0.15, y, 1.47)]
        c.tube("tireuse_col", pts, 0.028, "gold", parent=root, segments=10)
        c.sphere("tireuse_buse", 0.032, "gold_bright", loc=(-0.16, y, 1.46), parent=root, segments=10, rings=6)
        c.lathe("tireuse_manche", [(0.0, 0.0), (0.035, 0.0), (0.05, 0.05), (0.035, 0.16), (0.055, 0.22), (0.0, 0.24)], "wood_dark", loc=(0, y, 1.48), parent=root, segments=16)
        c.sphere("tireuse_bout", 0.045, "gold_bright", loc=(0, y, 1.73), parent=root, segments=12, rings=8)
        c.box("tireuse_panneau", (0.025, 0.2, 0.14), "marble_black", loc=(-0.22, y, 1.3), rot=(0, 0.35, 0), parent=root, bevel=0.015)
        c.box("tireuse_egouttoir", (0.34, 0.3, 0.025), "marble_black", loc=(-0.35, y, 1.186), parent=root, bevel=0.012)
        for j in range(4):
            c.box(f"tireuse_grille_{y}_{j}", (0.3, 0.018, 0.014), "gold", loc=(-0.35, y - 0.09 + j * 0.06, 1.2), parent=root, bevel=0.0)

    # ---- Contre-bar (côté barman).
    bx = 4.9
    c.box("contrebar_socle", (0.84, L, 0.1), "wood_ebony", loc=(bx, 0, 0.05), parent=root, bevel=0.02)
    c.box("contrebar", (0.8, L, 0.84), "wood_dark", loc=(bx, 0, 0.52), parent=root, bevel=0.04, bevel_segments=2, smooth=True)
    c.box("contrebar_plateau", (0.9, L + 0.24, 0.06), "marble_black", loc=(bx, 0, 0.985), parent=root, bevel=0.025, bevel_segments=2, smooth=True)
    c.box("contrebar_sous_plateau", (0.86, L + 0.1, 0.04), "gold", loc=(bx, 0, 0.94), parent=root, bevel=0.012)
    for k in range(6):
        y = -L / 2 + 0.9 + k * ((L - 1.8) / 5)
        c.box("tiroir", (0.04, 1.1, 0.22), "wood", loc=(bx - 0.41, y, 0.72), parent=root, bevel=0.025, bevel_segments=2)
        c.box("tiroir_in", (0.05, 0.95, 0.15), "wood_dark", loc=(bx - 0.42, y, 0.72), parent=root, bevel=0.02, bevel_segments=2)
        for sy in (-0.3, 0.3):
            c.sphere("poignee_pied", 0.018, "gold", loc=(bx - 0.45, y + sy, 0.72), parent=root, segments=10, rings=6)
        c.tube("poignee", [(bx - 0.47, y - 0.26, 0.72), (bx - 0.5, y - 0.2, 0.72), (bx - 0.5, y + 0.2, 0.72), (bx - 0.47, y + 0.26, 0.72)], 0.016, "gold_bright", parent=root, segments=8)
        # Porte-monnaie / niche sous le tiroir.
        c.box("niche", (0.035, 0.8, 0.26), "glow_amber", loc=(bx - 0.405, y, 0.42), parent=root, bevel=0.012)
    # Miroir et cadre doré à rosaces, fronton et crédence lumineuse.
    c.box("miroir_fond", (0.06, L - 0.36, 1.78), "wood_ebony", loc=(bx + 0.29, 0, 2.16), parent=root, bevel=0.018)
    c.box("miroir", (0.05, L - 0.56, 1.6), "mirror", loc=(bx + 0.26, 0, 2.16), parent=root, bevel=0.01)
    for zz in (1.2, 3.1):
        c.box("miroir_cadre_h", (0.1, L - 0.24, 0.085), "gold", loc=(bx + 0.25, 0, zz), parent=root, bevel=0.022, bevel_segments=2)
        c.cylinder("miroir_cadre_baguette", 0.026, 0.026, L - 0.26, "gold_bright", loc=(bx + 0.2, 0, zz), rot=(math.pi / 2, 0, 0), parent=root, segments=10)
    for sy in (-1, 1):
        c.box("miroir_cadre_v", (0.1, 0.085, 1.88), "gold", loc=(bx + 0.25, sy * (L / 2 - 0.16), 2.16), parent=root, bevel=0.022, bevel_segments=2)
        c.sphere("miroir_rosace", 0.075, "gold_bright", loc=(bx + 0.2, sy * (L / 2 - 0.16), 3.1), parent=root, segments=10, rings=6)
        c.sphere("miroir_rosace_b", 0.075, "gold_bright", loc=(bx + 0.2, sy * (L / 2 - 0.16), 1.2), parent=root, segments=10, rings=6)
    # Motif central du fronton : écusson et couronne.
    c.sphere("fronton_ecusson", 0.22, "gold", loc=(bx + 0.22, 0, 3.12), parent=root, scale=(0.35, 1.6, 1.0), segments=10, rings=6)
    c.sphere("fronton_joyau", 0.09, "glow_amber", loc=(bx + 0.12, 0, 3.12), parent=root, scale=(0.4, 1, 1), segments=14, rings=8)
    c.box("fronton_bandeau", (0.16, L + 0.1, 0.12), "gold", loc=(bx + 0.2, 0, 3.28), parent=root, bevel=0.035, bevel_segments=2)
    for k in range(9):
        y = -L / 2 + 0.7 + k * ((L - 1.4) / 8)
        c.box("credence", (0.05, 0.5, 0.2), "wood", loc=(bx - 0.44, y, 1.28), parent=root, bevel=0.02)
    # Étagères, bouteilles tournées et verres.
    bottle_mats = ["bottle_green", "bottle_amber", "bottle_blue", "bottle_clear", "bottle_ruby"]
    for si, z in enumerate((1.38, 1.98, 2.58)):
        c.box("etagere", (0.52, L, 0.06), "dark_metal", loc=(bx + 0.1, 0, z), parent=root, bevel=0.018)
        c.box("etagere_or", (0.52, L, 0.026), "gold", loc=(bx + 0.1, 0, z - 0.043), parent=root, bevel=0.008)
        c.box("etagere_lumiere", (0.03, L - 0.4, 0.02), "glow_amber", loc=(bx + 0.33, 0, z - 0.075), parent=root)
        for k in range(8):
            y = -L / 2 + 0.5 + k * ((L - 1.0) / 7)
            c.box("etagere_support", (0.4, 0.04, 0.18), "gold", loc=(bx + 0.1, y, z - 0.13), parent=root, bevel=0.014)
        for i in range(10):
            y = -L / 2 + 1.2 + i * 0.84 - 4.1
            mat = bottle_mats[(i + si * 2) % len(bottle_mats)]
            s = 1 + ((i * 7 + si) % 3) * 0.08
            if i % 4 == 3:
                # Verre à pied / tumbler entre deux bouteilles.
                for j in range(2):
                    c.lathe(
                        f"verre_etagere_{si}_{i}_{j}",
                        [(0.0, 0.0), (0.04 * s, 0.0), (0.045 * s, 0.0), (0.05 * s, 0.12 * s), (0.044 * s, 0.12 * s), (0.039 * s, 0.012), (0.0, 0.012)],
                        "glass_clear",
                        loc=(bx + 0.02 + j * 0.0, y + 0.12 + j * 0.13, z + 0.03),
                        parent=root,
                        segments=8,
                    )
                continue
            c.lathe(
                f"bouteille_{si}_{i}",
                [
                    (0.0, 0.0), (0.045 * s, 0.0), (0.055 * s, 0.008), (0.058 * s, 0.03), (0.058 * s, 0.2 * s),
                    (0.05 * s, 0.25 * s), (0.028 * s, 0.29 * s), (0.019 * s, 0.32 * s), (0.019 * s, 0.4 * s), (0.0, 0.4 * s),
                ],
                mat,
                loc=(bx + 0.02, y, z + 0.03),
                parent=root,
                segments=7,
            )
            c.cylinder(f"etiquette_{si}_{i}", 0.059 * s, 0.059 * s, 0.1 * s, "ivory" if (i + si) % 2 else "marble_black", loc=(bx + 0.02, y, z + 0.03 + 0.11 * s), parent=root, segments=8)
            c.cylinder(f"bouchon_{si}_{i}", 0.021 * s, 0.021 * s, 0.03, "gold", loc=(bx + 0.02, y, z + 0.03 + 0.42 * s), parent=root, segments=6)

    c.export("bar_counter", "public/models", uv=True)


def _stool(suffix: str = "", variant: int = 0) -> None:
    c.reset()
    root = c.root(f"bar_stool{suffix}")
    _mats()
    if variant == 0:
        seat = "leather"
        metal = "gold"
        c.material("stool_piping", "#ffd772", metallic=1.0, roughness=0.12)
        # Assise ronde bombée : anneau de bois tourné, galette capitonnée, clous.
        c.lathe("assise_bord", [(0.0, 0.0), (0.2, 0.0), (0.235, 0.02), (0.24, 0.055), (0.225, 0.07), (0.0, 0.07)], "wood_dark", loc=(0, 0, 0.745), parent=root, segments=28)
        c.lathe("assise", [(0.0, 0.0), (0.2, 0.0), (0.225, 0.03), (0.205, 0.085), (0.11, 0.115), (0.0, 0.12)], seat, loc=(0, 0, 0.79), parent=root, segments=28)
        c.torus("assise_or", 0.232, 0.02, "stool_piping", loc=(0, 0, 0.79), parent=root, major_segments=20, minor_segments=8)
        _studs(root, 18, 0.236, 0.795, "brass", 0.014, prefix="clou_stool")
        c.sphere("assise_bouton", 0.035, "brass", loc=(0, 0, 0.905), parent=root, scale=(1, 1, 0.5), segments=12, rings=8)
        # Fût tourné : anneaux, renflement, bague.
        c.lathe(
            "fut",
            [(0.0, 0.0), (0.11, 0.0), (0.1, 0.025), (0.05, 0.07), (0.045, 0.2), (0.07, 0.25), (0.055, 0.3), (0.04, 0.36), (0.04, 0.6), (0.06, 0.66), (0.045, 0.7), (0.0, 0.72)],
            metal,
            loc=(0, 0, 0.06),
            parent=root,
            segments=22,
        )
        c.torus("fut_bague_1", 0.058, 0.016, "brass", loc=(0, 0, 0.37), parent=root, major_segments=14, minor_segments=4)
        c.torus("fut_bague_2", 0.06, 0.016, "brass", loc=(0, 0, 0.68), parent=root, major_segments=14, minor_segments=4)
        # Socle large mouluré avec patins.
        c.lathe("socle", [(0.0, 0.0), (0.23, 0.0), (0.26, 0.02), (0.25, 0.05), (0.1, 0.075), (0.0, 0.08)], "wood_dark", loc=(0, 0, 0.0), parent=root, segments=28)
        c.torus("socle_or", 0.245, 0.018, metal, loc=(0, 0, 0.045), parent=root, major_segments=20, minor_segments=8)
        # Repose-pieds : anneau et quatre rayons recourbés.
        c.torus("repose_pieds", 0.17, 0.02, "stool_piping", loc=(0, 0, 0.3), parent=root, major_segments=18, minor_segments=5)
        for i in range(4):
            a = i * math.pi / 2 + math.pi / 4
            c.cylinder(f"rayon_{i}", 0.014, 0.014, 0.16, metal, loc=(math.cos(a) * 0.08, math.sin(a) * 0.08, 0.3), rot=(0, math.pi / 2, a), parent=root, segments=8)
    else:
        # Variante 1 : assise carrée capitonnée en cuir noir, piètement bronze et repose-pieds losange.
        seat = "leather_black"
        metal = "brass"
        c.box("assise_cadre", (0.48, 0.48, 0.055), "wood_ebony", loc=(0, 0, 0.765), parent=root, bevel=0.035, bevel_segments=2)
        c.box("assise", (0.43, 0.43, 0.1), seat, loc=(0, 0, 0.82), parent=root, bevel=0.05, bevel_segments=2)
        for sx in (-1, 1):
            for sy in (-1, 1):
                c.sphere(f"bouton_{sx}_{sy}", 0.022, "gold", loc=(sx * 0.1, sy * 0.1, 0.872), parent=root, segments=8, rings=6)
        c.box("assise_liseré", (0.47, 0.47, 0.018), "gold", loc=(0, 0, 0.777), parent=root, bevel=0.012)
        _studs(root, 16, 0.235, 0.79, "gold_bright", 0.014, prefix="clou_stool_b")
        c.lathe(
            "fut",
            [(0.0, 0.0), (0.16, 0.0), (0.14, 0.03), (0.06, 0.06), (0.05, 0.18), (0.075, 0.25), (0.05, 0.32), (0.045, 0.58), (0.07, 0.65), (0.05, 0.72), (0.0, 0.74)],
            metal,
            loc=(0, 0, 0.04),
            parent=root,
            segments=22,
        )
        c.lathe("socle", [(0.0, 0.0), (0.24, 0.0), (0.27, 0.025), (0.26, 0.055), (0.12, 0.075), (0.0, 0.08)], "wood_ebony", loc=(0, 0, 0.0), parent=root, segments=28)
        c.torus("socle_or", 0.255, 0.02, "gold", loc=(0, 0, 0.05), parent=root, major_segments=20, minor_segments=8)
        c.torus("repose_pieds", 0.17, 0.02, "gold_bright", loc=(0, 0, 0.29), parent=root, major_segments=18, minor_segments=5)
        for i in range(4):
            a = i * math.pi / 2
            c.box(f"rayon_{i}", (0.26, 0.026, 0.026), "gold", loc=(math.cos(a) * 0.075, math.sin(a) * 0.075, 0.29), rot=(0, 0, a), parent=root, bevel=0.01)
    c.export(f"bar_stool{suffix}", "public/models", uv=True)


def build_bar_stool():
    _stool()


def build_bar_stool_b():
    _stool("_b", 1)


def _bottle(suffix: str = "", variant: int = 0) -> None:
    """Bouteille décorative tournée : épaule, col bagué, bouchon, étiquette et liseré."""
    c.reset()
    root = c.root(f"bottle{suffix}")
    _mats()
    if variant == 0:
        body, cap, label = "bottle_green", "gold", "ivory"
        profile = [
            (0.0, 0.0), (0.045, 0.0), (0.058, 0.006), (0.062, 0.02), (0.062, 0.21), (0.05, 0.255),
            (0.03, 0.29), (0.021, 0.32), (0.021, 0.4), (0.026, 0.405), (0.0, 0.41),
        ]
    else:
        body, cap, label = "bottle_amber", "gold_bright", "marble_black"
        profile = [
            (0.0, 0.0), (0.05, 0.0), (0.07, 0.012), (0.075, 0.035), (0.075, 0.19), (0.06, 0.24),
            (0.032, 0.275), (0.022, 0.305), (0.022, 0.4), (0.03, 0.41), (0.03, 0.42), (0.0, 0.425),
        ]
    c.lathe("corps", profile, body, segments=14, parent=root)
    c.torus("col_bague", 0.023, 0.008, "gold", loc=(0, 0, 0.33), parent=root, major_segments=18, minor_segments=6)
    c.lathe("bouchon", [(0.0, 0.0), (0.024, 0.0), (0.026, 0.012), (0.022, 0.03), (0.0, 0.034)], cap, loc=(0, 0, 0.4), parent=root, segments=16)
    c.cylinder("etiquette", 0.0625 if variant == 0 else 0.076, 0.0625 if variant == 0 else 0.076, 0.115, label, loc=(0, 0, 0.125), parent=root, segments=20, bevel=0.004)
    for z in (0.072, 0.178):
        c.torus(f"etiquette_or_{z}", 0.063 if variant == 0 else 0.077, 0.0045, "gold", loc=(0, 0, z), parent=root, major_segments=20, minor_segments=4)
    c.prism("etiquette_ecusson", [(-0.018, 0), (0, -0.026), (0.018, 0), (0, 0.026)], 0.004, "gold", loc=(0, -0.066, 0.125), rot=(math.pi / 2, 0, 0), parent=root, bevel=0.002)
    c.export(f"bottle{suffix}", "public/models", uv=True)


def build_bottle():
    _bottle()


def build_bottle_b():
    _bottle("_b", 1)


def _glass(suffix: str = "", variant: int = 0) -> None:
    c.reset()
    root = c.root(f"glass{suffix}")
    _mats()
    if variant == 0:
        # Coupe à cocktail : pied tourné, tige à bague, calice transparent, boisson ambrée.
        c.lathe("pied", [(0.0, 0.0), (0.048, 0.0), (0.05, 0.004), (0.03, 0.01), (0.011, 0.018), (0.009, 0.03), (0.0, 0.03)], "glass_clear", segments=14, parent=root)
        c.lathe("tige", [(0.009, 0.025), (0.007, 0.06), (0.012, 0.075), (0.007, 0.09), (0.007, 0.1), (0.0, 0.1)], "glass_clear", segments=14, parent=root)
        c.torus("tige_bague", 0.011, 0.0035, "gold", loc=(0, 0, 0.07), parent=root, major_segments=14, minor_segments=4)
        c.lathe(
            "calice",
            [(0.007, 0.1), (0.03, 0.11), (0.055, 0.14), (0.072, 0.175), (0.078, 0.205), (0.071, 0.205), (0.063, 0.175), (0.048, 0.145), (0.02, 0.125), (0.0, 0.122)],
            "glass_clear",
            segments=24,
            parent=root,
            subsurf=0,
        )
        c.lathe("boisson", [(0.0, 0.124), (0.045, 0.137), (0.064, 0.172), (0.0, 0.172)], "glow_amber", segments=20, parent=root)
        c.cylinder("zeste", 0.018, 0.018, 0.006, "gold", loc=(0.062, 0, 0.2), rot=(0, math.pi / 2, 0), parent=root, segments=14)
        c.export(f"glass{suffix}", "public/models", uv=False)
    else:
        # Tumbler à facettes : verre épais à pans, whisky ambré, glaçons.
        c.lathe(
            "tumbler",
            [(0.0, 0.0), (0.04, 0.0), (0.046, 0.004), (0.052, 0.012), (0.056, 0.095), (0.05, 0.096), (0.046, 0.02), (0.04, 0.012), (0.0, 0.012)],
            "glass_tumbler",
            segments=10,
            parent=root,
            smooth=False,
        )
        c.lathe("whisky", [(0.0, 0.014), (0.039, 0.02), (0.043, 0.052), (0.0, 0.052)], "bottle_amber", segments=10, parent=root, smooth=False)
        for k, (x, y, r) in enumerate(((0.012, 0.008, 0.3), (-0.014, -0.006, -0.5), (0.002, -0.015, 0.8))):
            c.box(f"glacon_{k}", (0.024, 0.024, 0.024), "glass_clear", loc=(x, y, 0.058), rot=(r, r * 0.5, r), parent=root, bevel=0.006, bevel_segments=2)
        c.torus("tumbler_or", 0.0535, 0.0035, "gold", loc=(0, 0, 0.088), parent=root, major_segments=20, minor_segments=4)
        c.export(f"glass{suffix}", "public/models", uv=False)


def build_glass():
    _glass()


def build_glass_b():
    _glass("_b", 1)


def build_all():
    build_roulette()
    build_roulette_b()
    build_blackjack()
    build_blackjack_b()
    build_poker()
    build_poker_b()
    build_baccarat()
    build_baccarat_b()
    build_craps()
    build_craps_b()
    build_bar_counter()
    build_bar_stool()
    build_bar_stool_b()
    build_bottle()
    build_bottle_b()
    build_glass()
    build_glass_b()

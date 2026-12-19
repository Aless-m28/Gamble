"""
Tables de jeu et comptoir de bar du Royale Casino (modèles Blender).

- roulette_table.glb  : caisse, plateau, roue (nœuds Wheel / Rotor / Ball animés par le jeu)
- blackjack_table.glb, poker_table.glb, baccarat_table.glb : pied, feutre, bordure, chaises
- craps_table.glb     : table en feutre, rail, chaises
- bar_counter.glb     : comptoir, façade lumineuse, repose-pieds, contre-bar, miroir, étagères, bouteilles
- bar_stool.glb, bottle.glb, glass.glb : mobilier et accessoires réutilisables

Le feutre texturé (tapis de mise) et les cartes/jetons animés restent ajoutés
par le jeu par-dessus le modèle, aux mêmes coordonnées.
"""

from __future__ import annotations

import math

import common as c


def _mats():
    c.material("gold", "#e7b64a", metallic=1.0, roughness=0.2)
    c.material("gold_bright", "#ffd772", metallic=1.0, roughness=0.12)
    c.material("wood", "#6b3f22", metallic=0.0, roughness=0.45, tex="wood")
    c.material("wood_dark", "#3c2112", metallic=0.0, roughness=0.5, tex="wood")
    c.material("leather", "#7a1018", metallic=0.0, roughness=0.55, tex="leather")
    c.material("leather_green", "#0b3d2a", metallic=0.0, roughness=0.6)
    c.material("marble", "#e9e4da", metallic=0.0, roughness=0.25, tex="marble_white")
    c.material("marble_black", "#111116", metallic=0.0, roughness=0.18, tex="marble_black")
    c.material("dark_metal", "#1b1b21", metallic=0.85, roughness=0.4)
    c.material("chrome", "#d8dde6", metallic=1.0, roughness=0.1)
    c.material("felt_green", "#0b5c38", metallic=0.0, roughness=0.95)
    c.material("felt_blue", "#123f7a", metallic=0.0, roughness=0.95)
    c.material("felt_red", "#6d1020", metallic=0.0, roughness=0.95)
    c.material("ivory", "#f2ead6", metallic=0.0, roughness=0.35)
    c.material("glow_amber", "#ffb066", emission="#ffa24a", strength=1.4, roughness=0.35)
    c.material("mirror", "#a9c0d4", metallic=1.0, roughness=0.04)
    c.material("bottle_green", "#1f7a3a", metallic=0.1, roughness=0.15)
    c.material("bottle_amber", "#c9821a", metallic=0.1, roughness=0.15)
    c.material("bottle_blue", "#2f6fb0", metallic=0.1, roughness=0.15)
    c.material("bottle_clear", "#cfe6e0", metallic=0.0, roughness=0.05, alpha=0.45)
    c.material("glass_clear", "#dff0f5", metallic=0.0, roughness=0.03, alpha=0.28)


def _chair(parent, x, y, z=0.0, rot=0.0, tall=False, fabric="leather"):
    """Chaise de casino : assise et dossier rembourrés, piètement doré."""
    g = c.root(f"chair_tmp_{x:.2f}_{y:.2f}")
    g.parent = parent
    g.location = (x, y, z)
    g.rotation_euler = (0, 0, rot)
    # Assise galbée.
    c.box("assise", (0.46, 0.46, 0.09), fabric, loc=(0, 0, 0.47), parent=g, bevel=0.04, bevel_segments=3)
    back_h = 0.78 if tall else 0.52
    c.box("dossier", (0.46, 0.08, back_h), fabric, loc=(0, -0.22, 0.48 + back_h / 2 + 0.03), parent=g, bevel=0.04, bevel_segments=3)
    c.box("dossier_cadre", (0.4, 0.05, back_h * 0.72), "gold", loc=(0, -0.265, 0.52 + back_h / 2), parent=g, bevel=0.022)
    c.cylinder("pied", 0.045, 0.055, 0.42, "gold", loc=(0, 0, 0.22), parent=g, segments=12)
    c.cylinder("socle", 0.21, 0.23, 0.04, "gold", loc=(0, 0, 0.02), parent=g, segments=18, bevel=0.012)
    c.torus("anneau_pied", 0.12, 0.018, "gold", loc=(0, 0, 0.3), parent=g, major_segments=18, minor_segments=8)
    return g


def _chair_ring(parent, radius, count, tall=False, fabric="leather"):
    """Dispose des chaises autour d'une table ronde, côté joueur exclu au sud."""
    for i in range(count):
        a = -math.pi * 0.72 + (i / (count - 1)) * math.pi * 1.44
        cx = math.cos(a) * (radius + 0.62)
        cy = math.sin(a) * (radius + 0.62)  # avant = -Y : le joueur est à +Y
        # La chaise regarde le centre de la table (son avant local est +Y).
        _chair(parent, cx, cy + 0.1, 0.0, math.atan2(-cx, -(cy + 0.1)), tall, fabric)


def _felts(kind: str) -> None:
    c.reset()
    root = c.root(f"{kind}_table")
    _mats()
    radius, felt, fabric, tall = {
        "blackjack": (1.3, "felt_green", "leather_green", False),
        "poker": (1.5, "felt_blue", "leather", False),
        "baccarat": (1.45, "felt_red", "leather", True),
    }[kind]

    # Pied : large embase en bois, colonne cannelée, bague dorée.
    c.cylinder("embase", 0.62, 0.72, 0.1, "wood", loc=(0, 0, 0.05), segments=28, bevel=0.03)
    c.cylinder("embase_or", 0.56, 0.62, 0.05, "gold", loc=(0, 0, 0.125), segments=28, bevel=0.015)
    c.cylinder("colonne", 0.2, 0.28, 0.62, "dark_metal", loc=(0, 0, 0.44), segments=22, bevel=0.02)
    c.cylinder("colonne_or", 0.22, 0.22, 0.06, "gold", loc=(0, 0, 0.6), segments=22, bevel=0.015)
    c.cylinder("colonne_bague", 0.29, 0.29, 0.06, "gold", loc=(0, 0, 0.2), segments=22, bevel=0.015)
    c.lathe("support", [(0.3, 0.72), (0.54, 0.78), (0.5, 0.84), (0.0, 0.86)], "gold", segments=28, subsurf=0, bevel=0.0)

    # Plateau de feutre (bordure garnie et liserés).
    c.cylinder("feutre", radius, radius, 0.1, felt, loc=(0, 0, 0.87), segments=48)
    c.torus("bordure", radius - 0.02, 0.095, fabric, loc=(0, 0, 0.9), parent=root, major_segments=48, minor_segments=12)
    c.torus("liseré_or", radius + 0.05, 0.024, "gold", loc=(0, 0, 0.855), parent=root, major_segments=48, minor_segments=8)
    c.torus("liseré_haut", radius - 0.1, 0.016, "gold", loc=(0, 0, 0.965), parent=root, major_segments=48, minor_segments=8)

    # Chaises autour de la table.
    _chair_ring(root, radius, 7 if kind == "poker" else 5, tall, fabric)

    # Enseigne de table : petit pupitre de croupier (sabot / plaque dorée).
    c.box("pupitre", (0.55, 0.3, 0.09), "wood_dark", loc=(0, -radius + 0.12, 0.96), rot=(0.12, 0, 0), bevel=0.025)
    c.box("pupitre_or", (0.58, 0.3, 0.025), "gold", loc=(0, -radius + 0.12, 1.01), rot=(0.12, 0, 0), bevel=0.01)

    c.export(f"{kind}_table", "public/models", uv=True)


def build_blackjack():
    _felts("blackjack")


def build_poker():
    _felts("poker")


def build_baccarat():
    _felts("baccarat")


def build_roulette():
    """Table de roulette européenne. Nœuds animés : Wheel > Rotor, Ball."""
    c.reset()
    root = c.root("roulette_table")
    _mats()
    w, d = 3.5, 2.2
    # Caisse en bois moulurée, socle et ceinture dorée.
    c.box("caisse", (w * 0.86, d * 0.66, 0.72), "wood", loc=(0, 0, 0.36), parent=root, bevel=0.06, bevel_segments=3, smooth=True)
    c.box("caisse_bandeau", (w * 0.88, d * 0.68, 0.1), "gold", loc=(0, 0, 0.72), parent=root, bevel=0.03, bevel_segments=3)
    for sx in (-1, 1):
        c.box("panneau_lateral", (0.06, d * 0.5, 0.44), "wood_dark", loc=(sx * w * 0.43, 0, 0.4), parent=root, bevel=0.03, bevel_segments=3)
        c.sphere("bouton_lateral", 0.06, "gold", loc=(sx * w * 0.445, 0, 0.4), parent=root, segments=14, rings=8, scale=(0.6, 1, 1))
    # Plateau incliné vers le joueur (+Y) et tapis (le feutre texturé est ajouté par le jeu).
    c.box("plateau", (w, d, 0.1), "wood", loc=(0, 0, 0.84), parent=root, bevel=0.035, bevel_segments=3)
    c.box("plateau_feutre", (w * 0.92, d * 0.86, 0.012), "felt_green", loc=(-0.12, 0, 0.898), parent=root)
    # Bordure rembourrée en cuir rouge et passepoil doré.
    for sy in (-1, 1):
        c.box("bordure", (w + 0.06, 0.12, 0.1), "leather", loc=(0, sy * (d / 2 - 0.02), 0.93), parent=root, bevel=0.035, bevel_segments=3)
        c.box("passepoil", (w + 0.08, 0.035, 0.025), "gold", loc=(0, sy * (d / 2 - 0.02), 0.985), parent=root, bevel=0.01)
    for sx in (-1, 1):
        c.box("bordure", (0.12, d, 0.1), "leather", loc=(sx * (w / 2 - 0.02), 0, 0.93), parent=root, bevel=0.035, bevel_segments=3)
        c.box("passepoil", (0.035, d + 0.02, 0.025), "gold", loc=(sx * (w / 2 - 0.02), 0, 0.985), parent=root, bevel=0.01)

    # ---- Roue (centre : x = w/2 - 0.72, hauteur 0.92).
    wx = w / 2 - 0.72
    wheel = c.root("Wheel")
    wheel.parent = root
    wheel.location = (wx, 0, 0.92)
    R = 0.56
    # Cuvette en bois tourné.
    c.lathe(
        "cuvette",
        [(0.0, 0.0), (R * 0.9, 0.0), (R * 1.06, 0.05), (R * 1.08, 0.17), (R * 1.02, 0.19), (R * 0.98, 0.16), (R * 0.94, 0.06), (0.0, 0.06)],
        "wood_dark",
        loc=(wx, 0, 0.92),
        parent=root,
        segments=40,
        bevel=0.0,
    )
    c.torus("cuvette_or", R * 1.04, 0.048, "gold", loc=(0, 0, 0.175), parent=wheel, major_segments=40, minor_segments=10)
    # Rotor : disque et 37 cases séparées par des cloisons dorées.
    rotor = c.root("Rotor")
    rotor.parent = wheel
    rotor.location = (0, 0, 0.19)
    c.cylinder("rotor_disque", R * 0.93, R * 0.93, 0.025, "wood", loc=(0, 0, 0.0), parent=rotor, segments=40, bevel=0.008)
    c.torus("rotor_bord", R * 0.93, 0.022, "gold", loc=(0, 0, 0.012), parent=rotor, major_segments=40, minor_segments=8)
    for i in range(37):
        a = (i / 37) * math.tau
        red = i % 2 == 1
        mat = "felt_red" if red else "dark_metal"
        c.cylinder(f"case_{i}", 0.022, 0.022, 0.012, mat, loc=(math.cos(a) * R * 0.78, math.sin(a) * R * 0.78, 0.018), parent=rotor, segments=8)
        ang = a + math.pi / 37
        c.box(f"cloison_{i}", (0.05, 0.012, 0.035), "gold", loc=(math.cos(ang) * R * 0.7, math.sin(ang) * R * 0.7, 0.025), rot=(0, 0, ang), parent=rotor, bevel=0.004)
    c.sphere("moyeu", 0.1, "gold", loc=(0, 0, 0.06), parent=rotor, segments=20, rings=12, scale=(1, 1, 0.8))
    # Tourelle fixe au centre de la cuvette.
    c.cylinder("tourelle", 0.075, 0.12, 0.32, "gold", loc=(0, 0, 0.3), parent=wheel, segments=22, bevel=0.015)
    c.sphere("tourelle_boule", 0.085, "gold_bright", loc=(0, 0, 0.5), parent=wheel, segments=20, rings=12)
    c.torus("tourelle_anneau", 0.16, 0.022, "gold", loc=(0, 0, 0.44), parent=wheel, major_segments=24)
    # Bille (position locale dans Wheel ; le jeu l'anime).
    ball = c.root("Ball")
    ball.parent = wheel
    ball.location = (R * 0.7, 0, 0.225)
    c.sphere("bille", 0.034, "ivory", loc=(0, 0, 0), parent=ball, segments=16, rings=10)

    # Un maillage par nœud animé : Rotor, Ball et corps fixe de la roue.
    c.join_children(rotor, "RotorBody")
    c.join_children(ball, "BallBody")
    c.join_children(wheel, "WheelBody")

    # Deux chaises côté joueur (+Y), tournées vers la table.
    _chair(root, -0.5, d / 2 + 0.35, 0.0, math.pi)
    _chair(root, 0.7, d / 2 + 0.35, 0.0, math.pi)

    c.export("roulette_table", "public/models", uv=True)


def build_craps():
    """Table de craps : longue table en feutre, rails rembourrés, chaises (dés animés par le jeu)."""
    c.reset()
    root = c.root("craps_table")
    _mats()
    w, d = 4.4, 2.0
    c.box("caisse", (w * 0.82, d * 0.6, 0.72), "wood", loc=(0, 0, 0.36), parent=root, bevel=0.06, bevel_segments=3, smooth=True)
    c.box("caisse_or", (w * 0.9, d * 0.7, 0.08), "gold", loc=(0, 0, 0.74), parent=root, bevel=0.03, bevel_segments=3)
    c.box("plateau", (w, d, 0.14), "wood", loc=(0, 0, 0.83), parent=root, bevel=0.04, bevel_segments=3)
    c.box("tapis_base", (w * 0.9, d * 0.78, 0.014), "felt_green", loc=(0, 0, 0.906), parent=root)
    # Rails rembourrés en bois et liserés dorés.
    for sy in (-1, 1):
        c.box("rail", (w + 0.1, 0.18, 0.16), "wood", loc=(0, sy * (d / 2 - 0.02), 0.96), parent=root, bevel=0.05, bevel_segments=3, smooth=True)
        c.box("rail_or", (w + 0.1, 0.05, 0.03), "gold", loc=(0, sy * (d / 2 - 0.02), 1.045), parent=root, bevel=0.012)
        c.cylinder("rail_rembourre", 0.07, 0.07, w, "leather", loc=(0, sy * (d / 2 + 0.06), 0.955), rot=(0, math.pi / 2, 0), parent=root, segments=16)
    for sx in (-1, 1):
        c.box("rail_cote", (0.18, d, 0.16), "wood", loc=(sx * (w / 2 - 0.02), 0, 0.96), parent=root, bevel=0.05, bevel_segments=3, smooth=True)
        c.box("rail_cote_or", (0.05, d, 0.03), "dark_metal", loc=(sx * (w / 2 - 0.02), 0, 1.045), parent=root, bevel=0.012)
    # Bâton du croupier.
    c.cylinder("baton", 0.022, 0.026, 0.9, "gold", loc=(-0.7, 0.45, 0.97), rot=(math.pi / 2, 0, 0.6), parent=root, segments=10)
    c.sphere("baton_bout", 0.04, "gold_bright", loc=(-0.95, 0.82, 0.97), parent=root, segments=12, rings=8)
    # Chaises côté joueur (+Y), tournées vers la table.
    for x in (-1.3, -0.3, 0.7, 1.7):
        _chair(root, x, d / 2 + 0.35, 0.0, math.pi)
    c.export("craps_table", "public/models", uv=True)


def build_bar_counter():
    """Comptoir du Bar Le Royale et son contre-bar (centré sur le comptoir, longueur 10 m)."""
    c.reset()
    root = c.root("bar_counter")
    _mats()
    L = 10.0
    # ---- Comptoir (côté joueur : x négatif).
    c.box("comptoir", (1.4, L, 1.08), "wood", loc=(0, 0, 0.54), parent=root, bevel=0.04, bevel_segments=3)
    c.box("comptoir_socle", (1.46, L, 0.14), "wood_dark", loc=(0, 0, 0.07), parent=root, bevel=0.03, bevel_segments=2)
    # Façade lumineuse ambrée, moulures dorées et panneaux rythmés.
    c.box("facade_lumineuse", (0.05, L - 0.5, 0.82), "glow_amber", loc=(-0.72, 0, 0.58), parent=root, bevel=0.012)
    for z in (0.16, 1.0):
        c.box("moulure_or", (0.07, L, 0.05), "gold", loc=(-0.735, 0, z), parent=root, bevel=0.015)
    for k in range(11):
        y = -L / 2 + 0.25 + k * ((L - 0.5) / 10)
        c.box("montant", (0.085, 0.08, 0.9), "wood_dark", loc=(-0.745, y, 0.58), parent=root, bevel=0.02)
    # Plateau en marbre blanc et sous-comptoir doré.
    c.box("plateau_marbre", (1.72, L + 0.4, 0.1), "marble", loc=(0, 0, 1.13), parent=root, bevel=0.035, bevel_segments=3, smooth=True)
    c.box("sous_plateau", (1.56, L + 0.16, 0.05), "gold", loc=(0, 0, 1.07), parent=root, bevel=0.015)
    # Repose-pieds en laiton et ses supports.
    c.cylinder("repose_pieds", 0.035, 0.035, L, "gold_bright", loc=(-0.9, 0, 0.24), rot=(math.pi / 2, 0, 0), parent=root, segments=14)
    for k in range(5):
        y = -L / 2 + 0.6 + k * ((L - 1.2) / 4)
        c.cylinder("support_pied", 0.022, 0.022, 0.26, "gold", loc=(-0.78, y, 0.24), rot=(0, math.pi / 2, 0), parent=root, segments=10)
    # Tireuses à bière.
    for y in (-1.2, -0.6, 0.0):
        c.cylinder("tireuse", 0.05, 0.07, 0.28, "gold", loc=(0, y, 1.33), parent=root, segments=14, bevel=0.012)
        c.box("tireuse_manche", (0.06, 0.24, 0.07), "wood_dark", loc=(0, y, 1.52), rot=(0.35, 0, 0), parent=root, bevel=0.02)
        c.sphere("tireuse_bout", 0.035, "gold_bright", loc=(0, y - 0.1, 1.6), parent=root, segments=10, rings=8)
        c.box("tireuse_panneau", (0.02, 0.2, 0.16), "marble_black", loc=(-0.1, y, 1.36), rot=(0, 0.3, 0), parent=root, bevel=0.015)

    # ---- Contre-bar (côté barman : x local ≈ +4.9).
    bx = 4.9
    c.box("contrebar", (0.8, L, 0.95), "wood_dark", loc=(bx, 0, 0.475), parent=root, bevel=0.03, bevel_segments=3)
    c.box("contrebar_plateau", (0.86, L + 0.2, 0.06), "marble_black", loc=(bx - 0.02, 0, 0.98), parent=root, bevel=0.02, bevel_segments=3, smooth=True)
    for k in range(6):
        y = -L / 2 + 0.9 + k * ((L - 1.8) / 5)
        c.box("tiroir", (0.03, 1.1, 0.22), "wood", loc=(bx - 0.41, y, 0.72), parent=root, bevel=0.02)
        c.sphere("poignee", 0.03, "gold", loc=(bx - 0.44, y, 0.72), parent=root, segments=10, rings=6)
    # Miroir et crédence.
    c.box("miroir", (0.05, L - 0.4, 1.85), "mirror", loc=(bx + 0.27, 0, 2.15), parent=root, bevel=0.01)
    c.box("miroir_cadre_h", (0.09, L - 0.3, 0.08), "gold", loc=(bx + 0.26, 0, 3.1), parent=root, bevel=0.02)
    c.box("miroir_cadre_b", (0.09, L - 0.3, 0.08), "gold", loc=(bx + 0.26, 0, 1.2), parent=root, bevel=0.02)
    for sy in (-1, 1):
        c.box("miroir_cadre_v", (0.09, 0.08, 1.95), "gold", loc=(bx + 0.26, sy * (L / 2 - 0.16), 2.15), parent=root, bevel=0.02)
    # Étagères et bouteilles (3 niveaux, 22 bouteilles par niveau).
    bottle_mats = ["bottle_green", "bottle_amber", "bottle_blue", "bottle_clear"]
    for si, z in enumerate((1.35, 1.95, 2.55)):
        c.box("etagere", (0.5, L, 0.06), "dark_metal", loc=(bx + 0.1, 0, z), parent=root, bevel=0.015)
        c.box("etagere_or", (0.5, L, 0.028), "gold", loc=(bx + 0.1, 0, z - 0.045), parent=root, bevel=0.008)
        for i in range(22):
            y = -L / 2 + 1.25 + i * 0.45 - 4.0
            mat = bottle_mats[(i + si * 2) % len(bottle_mats)]
            s = 1 + ((i * 7 + si) % 3) * 0.07
            bz = z + 0.03 + 0.16 * s
            c.cylinder(f"bouteille_{si}_{i}", 0.05 * s, 0.058 * s, 0.3 * s, mat, loc=(bx + 0.02, y, bz), parent=root, segments=12)
            c.cylinder(f"bouteille_col_{si}_{i}", 0.018 * s, 0.045 * s, 0.1 * s, mat, loc=(bx + 0.02, y, bz + 0.2 * s), parent=root, segments=10)
            c.cylinder(f"bouteille_bouchon_{si}_{i}", 0.021 * s, 0.021 * s, 0.025, "gold", loc=(bx + 0.02, y, bz + 0.26 * s), parent=root, segments=8)
            if (i + si) % 3 == 0:
                c.cylinder(f"etiquette_{si}_{i}", 0.052 * s, 0.052 * s, 0.1 * s, "ivory", loc=(bx + 0.02, y, bz - 0.01), parent=root, segments=12)

    c.export("bar_counter", "public/models", uv=True)


def build_bar_stool():
    """Tabouret de bar : assise rembourrée, fût doré, repose-pieds en anneau."""
    c.reset()
    root = c.root("bar_stool")
    _mats()
    c.material("stool_seat", "#8a1220", roughness=0.55, tex="leather")
    c.cylinder("assise", 0.23, 0.21, 0.11, "stool_seat", loc=(0, 0, 0.8), parent=root, segments=24, bevel=0.04, bevel_segments=3, smooth=True)
    c.torus("assise_or", 0.22, 0.018, "gold", loc=(0, 0, 0.75), parent=root, major_segments=24, minor_segments=8)
    c.cylinder("fut", 0.04, 0.045, 0.74, "gold", loc=(0, 0, 0.39), parent=root, segments=16)
    c.cylinder("socle", 0.22, 0.25, 0.04, "gold", loc=(0, 0, 0.02), parent=root, segments=24, bevel=0.015, bevel_segments=2)
    c.torus("repose_pieds", 0.16, 0.018, "gold_bright", loc=(0, 0, 0.32), parent=root, major_segments=24, minor_segments=8)
    c.export("bar_stool", "public/models", uv=True)


def build_bottle():
    """Bouteille décorative (verte, étiquette ivoire, bouchon doré)."""
    c.reset()
    root = c.root("bottle")
    _mats()
    c.lathe(
        "corps",
        [(0.0, 0.0), (0.055, 0.0), (0.06, 0.02), (0.06, 0.22), (0.045, 0.28), (0.02, 0.33), (0.02, 0.39), (0.0, 0.39)],
        "bottle_green",
        segments=18,
        parent=root,
        subsurf=1,
    )
    c.cylinder("etiquette", 0.061, 0.061, 0.11, "ivory", loc=(0, 0, 0.12), parent=root, segments=18)
    c.cylinder("bouchon", 0.022, 0.022, 0.03, "gold", loc=(0, 0, 0.405), parent=root, segments=12)
    c.export("bottle", "public/models", uv=True)


def build_glass():
    """Verre à cocktail : pied, tige, calice transparent."""
    c.reset()
    root = c.root("glass")
    _mats()
    c.lathe(
        "calice",
        [(0.0, 0.0), (0.045, 0.0), (0.012, 0.012), (0.01, 0.09), (0.055, 0.135), (0.07, 0.19), (0.066, 0.19), (0.05, 0.14), (0.0, 0.13)],
        "glass_clear",
        segments=18,
        parent=root,
    )
    c.lathe("boisson", [(0.0, 0.125), (0.047, 0.135), (0.062, 0.175), (0.0, 0.175)], "glow_amber", segments=18, parent=root)
    c.export("glass", "public/models", uv=False)


def build_all():
    build_roulette()
    build_blackjack()
    build_poker()
    build_baccarat()
    build_craps()
    build_bar_counter()
    build_bar_stool()
    build_bottle()
    build_glass()

"""
Décor du Royale Casino fabriqué avec Blender : lustres, statuaire, fontaine,
vitrines, jardinières, colonnes, arche d'entrée, salons et lampes.
"""

from __future__ import annotations

import math

import common as c


def _mats():
    c.material("gold", "#e7b64a", metallic=1.0, roughness=0.2)
    c.material("gold_bright", "#ffd772", metallic=1.0, roughness=0.12)
    c.material("marble_white", "#ece7dd", metallic=0.0, roughness=0.22, tex="marble_white")
    c.material("marble_black", "#111116", metallic=0.0, roughness=0.16, tex="marble_black")
    c.material("velvet", "#7a0f1e", metallic=0.0, roughness=0.75)
    c.material("velvet_dark", "#4a0a14", metallic=0.0, roughness=0.8)
    c.material("wood", "#6b3f22", metallic=0.0, roughness=0.45, tex="wood")
    c.material("wood_dark", "#3c2112", metallic=0.0, roughness=0.5, tex="wood")
    c.material("dark_metal", "#1b1b21", metallic=0.85, roughness=0.4)
    c.material("ivory", "#f4efe2", metallic=0.0, roughness=0.45)
    c.material("warm_glow", "#ffe9c0", emission="#ffdc96", strength=2.2, roughness=0.3)
    c.material("crystal", "#e8f4ff", metallic=0.0, roughness=0.02, alpha=0.55)
    c.material("glass", "#dff0f5", metallic=0.0, roughness=0.03, alpha=0.22)
    c.material("water", "#1d6fa8", metallic=0.1, roughness=0.08, alpha=0.78, coat=1.0, emission="#1b4f7a", strength=0.35)
    c.material("jet", "#cdeeff", metallic=0.0, roughness=0.2, alpha=0.55, emission="#7fd0ff", strength=1.4)
    c.material("foliage", "#1f6b3a", metallic=0.0, roughness=0.7)
    c.material("foliage_dark", "#134a28", metallic=0.0, roughness=0.75)
    c.material("soil", "#2a1a12", metallic=0.0, roughness=0.95)
    c.material("stone", "#b9b2a4", metallic=0.0, roughness=0.55)
    c.material("shade", "#b5651d", metallic=0.25, roughness=0.5)
    c.material("lamp_glow", "#ffe6b0", emission="#ffcf80", strength=3.5, roughness=0.35)
    c.material("gold_glow", "#ffd77a", emission="#ffcf66", strength=2.6, roughness=0.3)


def build_chandelier():
    """Lustre monumental à trois couronnes (rayon de référence 1.7 m, échelle 1)."""
    c.reset()
    root = c.root("chandelier")
    _mats()
    # Tige, chapiteau et pointe inférieure.
    c.cylinder("tige", 0.04, 0.04, 2.2, "gold", loc=(0, 0, 1.1), parent=root, segments=14)
    c.lathe("chapiteau", [(0.0, 2.16), (0.42, 2.18), (0.44, 2.24), (0.3, 2.3), (0.0, 2.32)], "gold", parent=root, segments=24)
    for k in range(5):
        c.torus(f"chaine_{k}", 0.055, 0.014, "gold", loc=(0, 0, 2.35 + k * 0.001), parent=root, rot=(math.pi / 2 if k % 2 else 0, 0, 0), major_segments=14, minor_segments=6)
    c.lathe("pointe", [(0.0, -0.62), (0.12, -0.5), (0.2, -0.36), (0.16, -0.28), (0.0, -0.26)], "gold_bright", parent=root, segments=18, subsurf=1)
    c.sphere("pendentif", 0.09, "crystal", loc=(0, 0, -0.7), parent=root, segments=12, rings=8, scale=(1, 1, 1.5))

    tiers = [(1.7, 0.0), (1.19, -0.62), (0.83, -1.24)]
    for t, (radius, z) in enumerate(tiers):
        c.torus(f"couronne_{t}", radius, 0.045, "gold", loc=(0, 0, z), parent=root, major_segments=40, minor_segments=8)
        
        # Rayons entre la tige et la couronne.
        for s in range(8):
            a = (s / 8) * math.tau + t * 0.35
            c.cylinder(
                f"rayon_{t}_{s}",
                0.02,
                0.02,
                radius,
                "gold",
                loc=(math.cos(a) * radius * 0.5, math.sin(a) * radius * 0.5, z + 0.18),
                rot=(0, math.pi / 2, a),
                parent=root,
                segments=8,
            )
            c.box(f"contrevent_{t}_{s}", (0.018, 0.018, radius * 0.36), "gold", loc=(math.cos(a) * radius * 0.12, math.sin(a) * radius * 0.12, z + 0.16), rot=(0, 0.65, a), parent=root)
        # Bougies, bougies lumineuses et gouttes de cristal.
        candles = max(8, round(radius * 9))
        for b in range(candles):
            a = (b / candles) * math.tau
            cx, cy = math.cos(a) * radius, math.sin(a) * radius
            c.cylinder(f"bougie_{t}_{b}", 0.035, 0.04, 0.2, "ivory", loc=(cx, cy, z + 0.15), parent=root, segments=10)
            c.cylinder(f"bobèche_{t}_{b}", 0.07, 0.045, 0.035, "gold", loc=(cx, cy, z + 0.03), parent=root, segments=12, bevel=0.01)
            c.sphere(f"flamme_{t}_{b}", 0.062, "warm_glow", loc=(cx, cy, z + 0.3), parent=root, segments=8, rings=6, scale=(1, 1, 1.35))
            if b % 2 == 0:
                c.sphere(f"goutte_{t}_{b}", 0.045, "crystal", loc=(cx, cy, z - 0.14), parent=root, segments=6, rings=4, scale=(0.8, 0.8, 1.9))
    # Coupelle de cristal sous la dernière couronne.
    c.sphere("coupelle", 0.22, "crystal", loc=(0, 0, -1.42), parent=root, segments=18, rings=12, scale=(1, 1, 0.8))
    c.export("chandelier", "public/models", uv=False)


def build_statue():
    """Statue dorée « La Fortune » sur socle de marbre noir, bras levés et couronne."""
    c.reset()
    root = c.root("statue")
    _mats()
    # Socle mouluré.
    c.box("socle_bas", (1.0, 1.0, 0.14), "marble_black", loc=(0, 0, 0.07), parent=root, bevel=0.03, bevel_segments=3)
    c.box("socle", (0.86, 0.86, 0.62), "marble_black", loc=(0, 0, 0.45), parent=root, bevel=0.04, bevel_segments=3)
    c.box("socle_haut", (0.96, 0.96, 0.07), "gold", loc=(0, 0, 0.795), parent=root, bevel=0.025, bevel_segments=3)
    c.box("plaque", (0.5, 0.03, 0.2), "gold", loc=(0, 0.44, 0.45), parent=root, bevel=0.02)
    c.box("plaque_texte", (0.4, 0.012, 0.1), "marble_black", loc=(0, 0.458, 0.45), parent=root, bevel=0.008)
    # Robe drapée (silhouette tournée + plis).
    c.lathe(
        "robe",
        [(0.0, 0.83), (0.36, 0.83), (0.34, 0.95), (0.27, 1.25), (0.2, 1.55), (0.16, 1.72), (0.0, 1.72)],
        "gold_bright",
        parent=root,
        segments=26,
        subsurf=1,
    )
    for k in range(9):
        a = (k / 9) * math.tau
        c.tube(
            f"pli_{k}",
            [(math.cos(a) * 0.33, math.sin(a) * 0.33, 0.86), (math.cos(a + 0.15) * 0.24, math.sin(a + 0.15) * 0.24, 1.25), (math.cos(a + 0.3) * 0.17, math.sin(a + 0.3) * 0.17, 1.62)],
            0.028,
            "gold_bright",
            parent=root,
            segments=8,
        )
    # Torse, épaules, poitrine et taille.
    c.sphere("buste", 0.21, "gold_bright", loc=(0, 0, 1.8), parent=root, segments=22, rings=14, scale=(1.15, 0.8, 1.05))
    c.sphere("taille", 0.17, "gold_bright", loc=(0, 0, 1.64), parent=root, segments=20, rings=12, scale=(1.0, 0.8, 0.6))
    c.torus("ceinture", 0.185, 0.03, "gold_bright", loc=(0, 0, 1.66), parent=root, major_segments=24, minor_segments=8)
    c.cylinder("cou", 0.055, 0.07, 0.12, "gold_bright", loc=(0, 0, 1.98), parent=root, segments=14)
    # Tête et chevelure.
    c.sphere("tete", 0.145, "gold_bright", loc=(0, 0, 2.16), parent=root, segments=22, rings=14, scale=(0.95, 1.0, 1.12))
    c.sphere("cheveux", 0.155, "gold_bright", loc=(0, -0.03, 2.2), parent=root, segments=18, rings=12, scale=(1.0, 0.95, 0.95))
    c.sphere("chignon", 0.07, "gold_bright", loc=(0, -0.15, 2.14), parent=root, segments=14, rings=10)
    # Couronne à sept pointes.
    for k in range(7):
        a = (k / 7) * math.tau
        c.cylinder(
            f"pointe_{k}",
            0.006,
            0.03,
            0.17 + (0.04 if k % 2 == 0 else 0.0),
            "gold_bright",
            loc=(math.cos(a) * 0.1, math.sin(a) * 0.1, 2.33),
            rot=(math.sin(a) * 0.25, -math.cos(a) * 0.25, 0),
            parent=root,
            segments=8,
        )
    c.torus("couronne", 0.11, 0.02, "gold_bright", loc=(0, 0, 2.29), parent=root, major_segments=22, minor_segments=8)
    # Bras levés : un tient une sphère dorée, l'autre un rameau.
    for sx in (-1, 1):
        c.sphere(f"epaule_{sx}", 0.085, "gold_bright", loc=(sx * 0.22, 0, 1.9), parent=root, segments=16, rings=10)
        if sx == -1:
            pts = [(-0.22, 0, 1.9), (-0.36, -0.02, 2.08), (-0.34, -0.06, 2.34)]
            hand = (-0.32, -0.08, 2.44)
        else:
            pts = [(0.22, 0, 1.9), (0.4, -0.02, 1.86), (0.52, -0.1, 1.72)]
            hand = (0.56, -0.14, 1.66)
        c.tube(f"bras_{sx}", pts, 0.05, "gold_bright", parent=root, segments=12)
        c.sphere(f"main_{sx}", 0.06, "gold_bright", loc=hand, parent=root, segments=14, rings=10)
    c.sphere("orbe", 0.13, "gold_bright", loc=(-0.31, -0.08, 2.6), parent=root, segments=22, rings=14)
    c.torus("orbe_anneau", 0.17, 0.016, "gold", loc=(-0.31, -0.08, 2.6), rot=(0.5, 0.3, 0), parent=root, major_segments=26, minor_segments=8)
    for k in range(5):
        a = -0.5 + k * 0.4
        c.sphere(f"feuille_{k}", 0.055, "gold_bright", loc=(0.6 + math.cos(a) * 0.1, -0.14 + math.sin(a) * 0.04, 1.7 + k * 0.07), parent=root, segments=10, rings=8, scale=(1.6, 0.6, 0.7))
    c.export("statue", "public/models", uv=False)


def build_fountain():
    """Fontaine octogonale en marbre blanc : bassin, vasques, eau et jet (nœuds Water, Jet)."""
    c.reset()
    root = c.root("fountain")
    _mats()
    # Bassin octogonal et margelle dorée.
    c.lathe(
        "bassin",
        [(0.0, 0.0), (2.4, 0.0), (2.42, 0.1), (2.36, 0.5), (2.28, 0.62), (2.2, 0.62), (2.18, 0.56), (2.12, 0.2), (0.0, 0.2)],
        "marble_white",
        parent=root,
        segments=8,
        smooth=False,
        bevel=0.03,
    )
    c.torus("margelle", 2.34, 0.085, "gold", loc=(0, 0, 0.62), parent=root, rot=(0, 0, math.pi / 8), major_segments=8, minor_segments=8, smooth=False)
    # Vasque centrale à deux étages.
    c.lathe(
        "pied",
        [(0.0, 0.2), (0.48, 0.2), (0.42, 0.5), (0.3, 0.85), (0.26, 1.05), (0.0, 1.05)],
        "marble_white",
        parent=root,
        segments=20,
        subsurf=1,
    )
    c.lathe("vasque1", [(0.0, 1.0), (0.28, 1.05), (0.72, 1.44), (0.95, 1.58), (0.98, 1.66), (0.86, 1.66), (0.72, 1.54), (0.0, 1.5)], "marble_white", parent=root, segments=24, subsurf=1)
    c.torus("vasque1_or", 0.96, 0.035, "gold", loc=(0, 0, 1.66), parent=root, major_segments=36, minor_segments=8)
    c.lathe("colonnette", [(0.0, 1.66), (0.2, 1.66), (0.14, 1.9), (0.16, 1.98), (0.0, 1.98)], "gold", parent=root, segments=18)
    c.lathe("vasque2", [(0.0, 1.92), (0.18, 1.96), (0.4, 2.2), (0.52, 2.28), (0.54, 2.34), (0.46, 2.34), (0.38, 2.26), (0.0, 2.24)], "marble_white", parent=root, segments=22, subsurf=1)
    c.torus("vasque2_or", 0.52, 0.025, "gold", loc=(0, 0, 2.34), parent=root, major_segments=30, minor_segments=8)
    c.lathe("fleuron", [(0.0, 2.32), (0.1, 2.36), (0.13, 2.46), (0.07, 2.52), (0.0, 2.52)], "gold_bright", parent=root, segments=16, subsurf=1)
    c.sphere("boule", 0.13, "gold_bright", loc=(0, 0, 2.62), parent=root, segments=18, rings=12)

    # Eau du bassin (nœud animé : la hauteur ondule).
    water = c.root("Water")
    water.parent = root
    water.location = (0, 0, 0.58)
    c.cylinder("eau", 2.06, 2.06, 0.04, "water", loc=(0, 0, 0), parent=water, segments=8, smooth=False)
    # Eau des vasques (statique).
    c.cylinder("eau_vasque1", 0.82, 0.82, 0.03, "water", loc=(0, 0, 1.6), parent=root, segments=24, smooth=False)
    c.cylinder("eau_vasque2", 0.44, 0.44, 0.025, "water", loc=(0, 0, 2.29), parent=root, segments=20, smooth=False)

    # Jet d'eau (nœud animé : l'échelle pulse).
    jet = c.root("Jet")
    jet.parent = root
    jet.location = (0, 0, 3.0)
    c.lathe("jet_eau", [(0.02, 0.58), (0.08, 0.3), (0.16, -0.55), (0.0, -0.55)], "jet", parent=jet, segments=16, closed=True)
    c.sphere("jet_couronne", 0.1, "jet", loc=(0, 0, 0.56), parent=jet, segments=12, rings=8, scale=(1, 1, 0.8))
    for k in range(6):
        a = (k / 6) * math.tau
        c.sphere(f"goutte_{k}", 0.06, "jet", loc=(math.cos(a) * 0.3, math.sin(a) * 0.3, 0.36), parent=jet, segments=10, rings=8, scale=(1.3, 1.3, 1.6))
    c.join_children(water, "WaterBody")
    c.join_children(jet, "JetBody")
    c.export("fountain", "public/models", uv=True)


def build_vitrine():
    """Vitrine en verre et laiton avec trophée doré."""
    c.reset()
    root = c.root("vitrine")
    _mats()
    c.box("socle", (1.6, 0.8, 0.9), "marble_black", loc=(0, 0, 0.45), parent=root, bevel=0.04, bevel_segments=3)
    c.box("socle_or", (1.68, 0.86, 0.06), "gold", loc=(0, 0, 0.93), parent=root, bevel=0.02, bevel_segments=2)
    c.box("plaque", (0.7, 0.03, 0.2), "gold", loc=(0, -0.41, 0.45), parent=root, bevel=0.015)
    c.box("plaque_fond", (0.6, 0.012, 0.11), "marble_black", loc=(0, -0.428, 0.45), parent=root, bevel=0.008)
    # Caisse vitrée : montants en laiton, vitres en verre, toit et plafond lumineux.
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.box("montant", (0.045, 0.045, 1.15), "gold", loc=(sx * 0.72, sy * 0.31, 1.55), parent=root, bevel=0.012)
    c.box("toit", (1.62, 0.78, 0.08), "gold", loc=(0, 0, 2.18), parent=root, bevel=0.025, bevel_segments=3)
    c.box("plafond_lum", (1.42, 0.6, 0.035), "gold_glow", loc=(0, 0, 2.12), parent=root, bevel=0.01)
    for sy in (-1, 1):
        c.box("vitre", (1.42, 0.014, 1.13), "glass", loc=(0, sy * 0.32, 1.55), parent=root)
    for sx in (-1, 1):
        c.box("vitre", (0.014, 0.62, 1.13), "glass", loc=(sx * 0.74, 0, 1.55), parent=root)
    # Trophée : coupe, tige, socle, anses et étoile.
    c.cylinder("trophee_socle", 0.2, 0.24, 0.1, "marble_black", loc=(0, 0, 1.03), parent=root, segments=22, bevel=0.025)
    c.cylinder("trophee_pied", 0.045, 0.06, 0.26, "gold", loc=(0, 0, 1.21), parent=root, segments=16)
    c.lathe("coupe", [(0.0, 1.3), (0.06, 1.31), (0.1, 1.38), (0.24, 1.52), (0.28, 1.72), (0.27, 1.74), (0.24, 1.73), (0.2, 1.55), (0.0, 1.42)], "gold_bright", parent=root, segments=26, subsurf=1)
    c.torus("coupe_bord", 0.275, 0.018, "gold", loc=(0, 0, 1.735), parent=root, major_segments=28, minor_segments=8)
    for sx in (-1, 1):
        c.torus("anse", 0.11, 0.024, "gold", loc=(sx * 0.3, 0, 1.62), rot=(0, math.pi / 2, 0), parent=root, major_segments=22, minor_segments=8)
    c.sphere("etoile", 0.075, "gold", loc=(0, 0, 1.93), parent=root, segments=10, rings=8, scale=(1, 0.6, 1))
    c.export("vitrine", "public/models", uv=True)


def build_planter():
    """Jardinière : bac en marbre noir, cuve dorée, palmier stylisé à 9 palmes."""
    c.reset()
    root = c.root("planter")
    _mats()
    c.box("bac", (0.9, 0.9, 0.7), "marble_black", loc=(0, 0, 0.35), parent=root, bevel=0.07, bevel_segments=4, smooth=True)
    c.box("bac_or", (1.02, 1.02, 0.07), "gold", loc=(0, 0, 0.71), parent=root, bevel=0.02, bevel_segments=3)
    c.box("terre", (0.8, 0.8, 0.04), "soil", loc=(0, 0, 0.735), parent=root)
    # Tronc élancé et anneaux.
    c.lathe("tronc", [(0.0, 0.72), (0.11, 0.74), (0.09, 1.2), (0.07, 1.7), (0.075, 2.15), (0.0, 2.2)], "wood_dark", parent=root, segments=14, subsurf=0)
    for k in range(5):
        c.torus(f"anneau_{k}", 0.1 - k * 0.006, 0.018, "wood", loc=(0, 0, 0.95 + k * 0.27), parent=root, major_segments=16, minor_segments=6)
    # Palmes : feuilles courbées rayonnant autour du sommet.
    for k in range(7):
        a = (k / 7) * math.tau + 0.35
        droop = 0.5 + (k % 3) * 0.14
        pts = []
        for s in range(4):
            t = s / 3
            r = 0.06 + t * 1.05
            z = 2.18 + math.sin(t * 1.5) * 0.55 - t * t * droop
            pts.append((math.cos(a) * r, math.sin(a) * r, z))
        mat = "foliage" if k % 2 == 0 else "foliage_dark"
        c.tube(f"palme_{k}", pts, 0.07, mat, parent=root, segments=6)
        for s in (1, 2, 3):
            t = s / 3
            r = 0.06 + t * 1.05
            z = 2.18 + math.sin(t * 1.5) * 0.55 - t * t * droop
            for side in (-1, 1):
                c.box(
                    f"foliole_{k}_{s}_{side}",
                    (0.42 * (1 - t * 0.4), 0.02, 0.09),
                    mat,
                    loc=(math.cos(a) * r - math.sin(a) * side * 0.2, math.sin(a) * r + math.cos(a) * side * 0.2, z - 0.02),
                    rot=(0, side * 0.5, a + side * 1.15),
                    parent=root,
                )
    c.sphere("coeur", 0.14, "foliage_dark", loc=(0, 0, 2.2), parent=root, segments=12, rings=8)
    c.export("planter", "public/models", uv=True)


def build_column():
    """Colonne cannelée en marbre noir, base et chapiteau dorés (hauteur 5 m, échelle libre)."""
    c.reset()
    root = c.root("column")
    _mats()
    c.box("base", (1.0, 1.0, 0.24), "marble_black", loc=(0, 0, 0.12), parent=root, bevel=0.05, bevel_segments=3)
    c.lathe("base_moulure", [(0.36, 0.24), (0.52, 0.28), (0.56, 0.42), (0.46, 0.48), (0.42, 0.52)], "gold", parent=root, segments=28, bevel=0.015)
    c.cylinder("fut", 0.37, 0.41, 4.0, "marble_black", loc=(0, 0, 2.52), parent=root, segments=28)
    # Cannelures : baguettes dorées verticales.
    for k in range(16):
        a = (k / 16) * math.tau
        c.cylinder(f"cannelure_{k}", 0.022, 0.022, 3.86, "gold", loc=(math.cos(a) * 0.388, math.sin(a) * 0.388, 2.52), parent=root, segments=8)
    for z in (0.66, 4.38):
        c.torus("bague", 0.42, 0.04, "gold", loc=(0, 0, z), parent=root, major_segments=28, minor_segments=8)
    c.lathe("chapiteau", [(0.42, 4.52), (0.5, 4.62), (0.62, 4.76), (0.68, 4.88), (0.68, 4.96)], "gold", parent=root, segments=28, bevel=0.02, subsurf=1)
    c.box("abaque", (1.0, 1.0, 0.12), "gold", loc=(0, 0, 4.92), parent=root, bevel=0.03, bevel_segments=3)
    c.export("column", "public/models", uv=False)


def build_entrance_arch():
    """Arche d'entrée du hall : deux piliers, arcature dorée, enseigne circulaire et néons."""
    c.reset()
    root = c.root("entrance_arch")
    _mats()
    span = 2.4
    for sx in (-1, 1):
        c.box("pilier", (0.62, 0.7, 4.4), "marble_black", loc=(sx * span, 0, 2.2), parent=root, bevel=0.06, bevel_segments=3, smooth=True)
        c.box("pilier_base", (0.8, 0.88, 0.3), "gold", loc=(sx * span, 0, 0.15), parent=root, bevel=0.05, bevel_segments=3)
        c.box("pilier_chapiteau", (0.8, 0.88, 0.3), "gold", loc=(sx * span, 0, 4.32), parent=root, bevel=0.05, bevel_segments=3)
        c.box("pilier_neon", (0.05, 0.05, 3.6), "gold_glow", loc=(sx * (span - 0.33), -0.36, 2.2), parent=root, bevel=0.015)
        c.box("pilier_gaine", (0.5, 0.72, 0.9), "velvet", loc=(sx * span, -0.02, 1.25), parent=root, bevel=0.03, bevel_segments=3)
        c.torus("pilier_or", 0.35, 0.03, "gold", loc=(sx * span, 0, 0.9), parent=root, rot=(math.pi / 2, 0, 0), major_segments=26, minor_segments=8)
    # Arcature : demi-anneau doré dans le plan XZ.
    c.torus("arc", span, 0.16, "gold", loc=(0, 0, 4.4), rot=(math.pi / 2, 0, 0), parent=root, major_segments=48, minor_segments=12)
    c.torus("arc_neon", span - 0.14, 0.05, "gold_glow", loc=(0, -0.1, 4.4), rot=(math.pi / 2, 0, 0), parent=root, major_segments=48, minor_segments=8)
    c.torus("arc_interieur", span - 0.34, 0.07, "gold_bright", loc=(0, 0, 4.4), rot=(math.pi / 2, 0, 0), parent=root, major_segments=48, minor_segments=8)
    # Clé de voûte : médaillon, étoile et rayons.
    c.cylinder("medaillon", 0.42, 0.42, 0.14, "gold", loc=(0, 0, 4.4 + span), rot=(math.pi / 2, 0, 0), parent=root, segments=32, bevel=0.03)
    c.cylinder("medaillon_fond", 0.34, 0.34, 0.16, "marble_black", loc=(0, 0, 4.4 + span), rot=(math.pi / 2, 0, 0), parent=root, segments=32)
    c.sphere("medaillon_etoile", 0.2, "gold_glow", loc=(0, -0.09, 4.4 + span), parent=root, segments=12, rings=10, scale=(1, 0.45, 1))
    for k in range(8):
        a = k * math.pi / 4
        c.box("medaillon_rayon", (0.06, 0.04, 0.2), "gold_bright", loc=(math.cos(a) * 0.46, -0.02, 4.4 + span + math.sin(a) * 0.46), rot=(0, math.pi / 2 - a, 0), parent=root, bevel=0.015)
    c.export("entrance_arch", "public/models", uv=False)


def build_sofa():
    """Banquette de velours 2,4 m : assise, dossier capitonné, accoudoirs, pieds dorés, coussin."""
    c.reset()
    root = c.root("sofa")
    _mats()
    c.box("assise", (2.4, 0.95, 0.42), "velvet", loc=(0, 0, 0.42), parent=root, bevel=0.1, bevel_segments=4, subsurf=1, smooth=True)
    c.box("dossier", (2.4, 0.3, 0.75), "velvet", loc=(0, 0.35, 0.9), parent=root, bevel=0.1, bevel_segments=4, subsurf=1, smooth=True)
    # Capitonnage : boutons dorés et plis sur le dossier.
    for i in range(5):
        for j in range(2):
            c.sphere(f"bouton_{i}_{j}", 0.035, "gold", loc=(-0.8 + i * 0.4, 0.185, 0.76 + j * 0.26), parent=root, segments=10, rings=8, scale=(1, 0.6, 1))
    for i in range(4):
        c.box(f"plis_{i}", (0.03, 0.04, 0.62), "velvet_dark", loc=(-0.6 + i * 0.4, 0.2, 0.9), parent=root, bevel=0.01)
    for sx in (-1, 1):
        c.box("accoudoir", (0.26, 0.95, 0.5), "velvet", loc=(sx * 1.2, 0, 0.66), parent=root, bevel=0.09, bevel_segments=4, subsurf=1, smooth=True)
        for sy in (-1, 1):
            c.lathe("pied", [(0.0, 0.0), (0.03, 0.0), (0.035, 0.1), (0.025, 0.2), (0.0, 0.22)], "gold", loc=(sx * 1.05, sy * 0.35, 0), parent=root, segments=12)
        c.torus("galon", 0.07, 0.015, "gold", loc=(sx * 1.22, -0.18, 0.7), rot=(math.pi / 2, 0, 0), parent=root, major_segments=16, minor_segments=6)
    c.box("coussin", (0.5, 0.16, 0.42), "gold", loc=(-0.6, 0.1, 0.74), rot=(-0.3, 0, 0.1), parent=root, bevel=0.07, bevel_segments=4, subsurf=1, smooth=True)
    c.box("coussin_dos", (0.48, 0.14, 0.4), "velvet_dark", loc=(0.62, 0.12, 0.72), rot=(-0.25, 0, -0.08), parent=root, bevel=0.07, bevel_segments=4, subsurf=1, smooth=True)
    c.export("sofa", "public/models", uv=True)


def build_armchair():
    """Fauteuil de salon : velours, dossier haut, accoudoirs galonnés, pieds dorés."""
    c.reset()
    root = c.root("armchair")
    _mats()
    c.box("assise", (0.72, 0.7, 0.22), "velvet", loc=(0, 0, 0.44), parent=root, bevel=0.09, bevel_segments=4, subsurf=1, smooth=True)
    c.box("dossier", (0.74, 0.2, 0.85), "velvet", loc=(0, 0.3, 0.86), parent=root, bevel=0.09, bevel_segments=4, subsurf=1, smooth=True)
    for sx in (-1, 1):
        c.box("accoudoir", (0.16, 0.7, 0.42), "velvet_dark", loc=(sx * 0.36, 0, 0.64), parent=root, bevel=0.07, bevel_segments=4, subsurf=1, smooth=True)
        c.torus("galon", 0.055, 0.014, "gold", loc=(sx * 0.44, 0.3, 0.86), rot=(math.pi / 2, 0, 0), parent=root, major_segments=14, minor_segments=6)
        for sy in (-1, 1):
            c.lathe("pied", [(0.0, 0.0), (0.028, 0.0), (0.032, 0.1), (0.022, 0.2), (0.0, 0.22)], "gold", loc=(sx * 0.3, sy * 0.26, 0), parent=root, segments=12)
    for k in range(3):
        c.sphere(f"bouton_{k}", 0.03, "gold", loc=(-0.16 + k * 0.16, 0.185, 0.86), parent=root, segments=10, rings=8, scale=(1, 0.6, 1))
    c.export("armchair", "public/models", uv=True)


def build_pendant_lamp():
    """Suspension de table : abat-jour conique (matériau « shade » teintable), ampoule, tige."""
    c.reset()
    root = c.root("pendant_lamp")
    _mats()
    c.material("shade_lamp", "#b5651d", metallic=0.25, roughness=0.5)
    c.lathe("abat_jour", [(0.12, 0.17), (0.14, 0.15), (0.42, -0.15), (0.44, -0.17), (0.4, -0.17), (0.12, 0.13)], "shade_lamp", parent=root, segments=28, bevel=0.01)
    c.torus("abat_jour_or", 0.42, 0.022, "gold", loc=(0, 0, -0.16), parent=root, major_segments=28, minor_segments=8)
    c.sphere("ampoule", 0.11, "lamp_glow", loc=(0, 0, -0.14), parent=root, segments=16, rings=10, scale=(1, 1, 1.15))
    c.cylinder("tige", 0.012, 0.012, 3.25, "dark_metal", loc=(0, 0, 0.17 + 1.625), parent=root, segments=8)
    c.cylinder("douille", 0.05, 0.06, 0.1, "gold", loc=(0, 0, 0.19), parent=root, segments=14)
    c.export("pendant_lamp", "public/models", uv=False)


def build_reception_desk():
    """Comptoir d'accueil : marbre noir, façade à panneaux dorés, plateau de marbre blanc."""
    c.reset()
    root = c.root("reception_desk")
    _mats()
    c.box("corps", (5.2, 1.1, 1.05), "marble_black", loc=(0, 0, 0.525), parent=root, bevel=0.05, bevel_segments=3)
    c.box("socle", (5.3, 1.16, 0.14), "gold", loc=(0, 0, 0.07), parent=root, bevel=0.03, bevel_segments=3)
    c.box("plateau", (5.6, 1.4, 0.1), "marble_white", loc=(0, 0, 1.1), parent=root, bevel=0.04, bevel_segments=3, smooth=True)
    c.box("ceinture", (5.3, 1.18, 0.05), "gold", loc=(0, 0, 1.04), parent=root, bevel=0.015)
    # Façade joueur (côté -Y) : trois panneaux dorés, liserés et bandeau lumineux.
    for k in range(3):
        x = -1.65 + k * 1.65
        c.box(f"panneau_{k}", (1.42, 0.04, 0.72), "wood_dark", loc=(x, -0.565, 0.6), parent=root, bevel=0.025, bevel_segments=3)
        c.box(f"panneau_or_{k}", (1.3, 0.03, 0.06), "gold", loc=(x, -0.59, 0.9), parent=root, bevel=0.015)
        c.box(f"panneau_or_bas_{k}", (1.3, 0.03, 0.06), "gold", loc=(x, -0.59, 0.3), parent=root, bevel=0.015)
        c.sphere(f"panneau_medaillon_{k}", 0.13, "gold_bright", loc=(x, -0.6, 0.6), parent=root, segments=18, rings=12, scale=(1, 0.35, 1))
    c.box("bandeau_lum", (5.0, 0.04, 0.035), "gold_glow", loc=(0, -0.58, 1.0), parent=root, bevel=0.01)
    c.export("reception_desk", "public/models", uv=True)


def build_all():
    build_chandelier()
    build_statue()
    build_fountain()
    build_vitrine()
    build_planter()
    build_column()
    build_entrance_arch()
    build_sofa()
    build_armchair()
    build_pendant_lamp()
    build_reception_desk()

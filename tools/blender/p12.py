"""
Modèles Blender de la Phase bonus 12/13 : Salon Astral et Taverne du Pirate.
Exportés dans public/models par build_all.py (CI) :
  astral_holo_table, astral_pod, astral_lamp, astral_cascade_slot, astral_bonus_wheel,
  pirate_table, pirate_barrel, pirate_cannon (+ variantes _b).
Repères : X = largeur, -Y = avant (devient +Z dans Three.js), Z = hauteur.
Chaque maillage porte un seul matériau (la fusion statique Three.js regroupe
ensuite par matériau) ; les détails fins sont donc des petits maillages séparés.
"""

from __future__ import annotations

import math

import common as c


def _mats() -> None:
    c.material("p12_astral_body", "#1a1440", metallic=0.5, roughness=0.25, coat=0.8)
    c.material("p12_astral_panel", "#2a1f66", metallic=0.4, roughness=0.3, coat=0.6)
    c.material("p12_astral_white", "#d9d4ff", metallic=0.25, roughness=0.22, coat=0.7)
    c.material("p12_astral_deep", "#0e0a28", metallic=0.55, roughness=0.35, coat=0.5)
    c.material("p12_astral_cyan", "#5ad8ff", metallic=0.3, roughness=0.2, emission="#3ab8ff", strength=2.4)
    c.material("p12_astral_violet", "#8f7bff", metallic=0.4, roughness=0.22, emission="#8f7bff", strength=2.8)
    c.material("p12_astral_star", "#fff2c8", emission="#ffe2a0", strength=3.4, roughness=0.3)
    c.material("p12_gold", "#e7b64a", metallic=1.0, roughness=0.2)
    c.material("p12_gold_bright", "#ffd772", metallic=1.0, roughness=0.12)
    c.material("p12_chrome", "#d8dde6", metallic=1.0, roughness=0.1)
    c.material("p12_bronze", "#9a6a34", metallic=0.95, roughness=0.32)
    c.material("p12_glass", "#8fd0ff", roughness=0.05, alpha=0.34)
    c.material("p12_glass_clear", "#dff0ff", roughness=0.03, alpha=0.22)
    c.material("p12_wood", "#5a3418", metallic=0.0, roughness=0.7, tex="wood")
    c.material("p12_wood_dark", "#2e180c", metallic=0.0, roughness=0.8, tex="wood")
    c.material("p12_wood_light", "#8a5a2e", metallic=0.0, roughness=0.66, tex="wood")
    c.material("p12_iron", "#22262e", metallic=0.85, roughness=0.35)
    c.material("p12_iron_rust", "#5a3a28", metallic=0.7, roughness=0.55)
    c.material("p12_rope", "#b89b6a", roughness=0.85)
    c.material("p12_candle", "#ffe2a0", emission="#ffcf6a", strength=2.6)
    c.material("p12_felt_purple", "#3a1d6e", roughness=0.8)
    c.material("p12_felt_blue", "#173a5e", roughness=0.8)
    c.material("p12_felt_red", "#5a1820", roughness=0.8)
    c.material("p12_bottle_green", "#1f6a3a", metallic=0.1, roughness=0.12, coat=0.8)
    c.material("p12_bottle_amber", "#a8661a", metallic=0.1, roughness=0.12, coat=0.8)
    c.material("p12_steel", "#8f98a6", metallic=0.9, roughness=0.28)


def _studs(parent, count, radius, z, mat, r=0.022, y=0.0, phase=0.0):
    """Rivets répartis sur un cercle (petites sphères peu segmentées)."""
    for i in range(count):
        a = (i / count) * math.tau + phase
        c.sphere(
            f"{parent.name}_rivet_{i}",
            r,
            mat,
            loc=(math.cos(a) * radius, y + math.sin(a) * radius, z),
            parent=parent,
            segments=6,
            rings=4,
        )


def _bulbs_circle(parent, count, radius, z, mat, r=0.045, plane="xy", cx=0.0, cy=0.0):
    for i in range(count):
        a = (i / count) * math.tau
        if plane == "xz":
            loc = (cx + math.cos(a) * radius, cy, z + math.sin(a) * radius)
        else:
            loc = (cx + math.cos(a) * radius, cy + math.sin(a) * radius, z)
        c.sphere(f"{parent.name}_amp_{i}", r, mat, loc=loc, parent=parent, segments=8, rings=6)


# ============================================================ SALON ASTRAL

def _astral_holo_table(suffix: str = "", variant: int = 0) -> None:
    """Table holographique : piédestal tourné, anneaux gravitationnels, consoles à hublots."""
    c.reset()
    root = c.root(f"astral_holo_table{suffix}")
    _mats()
    body = "p12_astral_body" if variant == 0 else "p12_astral_white"
    panel = "p12_astral_panel" if variant == 0 else "p12_astral_deep"
    halo = "p12_astral_cyan" if variant == 0 else "p12_astral_violet"
    felt = "p12_felt_purple" if variant == 0 else "p12_felt_blue"
    # Embase à trois pieds galbés et socle tourné.
    c.lathe("socle", [(0.0, 0.0), (0.78, 0.0), (0.84, 0.05), (0.8, 0.12), (0.62, 0.16), (0.46, 0.15), (0.42, 0.1), (0.0, 0.1)], body, parent=root, segments=28, bevel=0.015)
    c.torus("socle_or", 0.8, 0.03, "p12_gold", loc=(0, 0, 0.1), parent=root, major_segments=32, minor_segments=6)
    for i in range(3):
        a = i * math.tau / 3 + 0.5
        c.box(f"pied_{i}", (0.34, 0.14, 0.1), panel, loc=(math.cos(a) * 0.82, math.sin(a) * 0.82, 0.09), rot=(0, 0, a), parent=root, bevel=0.035, bevel_segments=2, smooth=True)
        c.sphere(f"pied_boule_{i}", 0.055, "p12_gold", loc=(math.cos(a) * 1.0, math.sin(a) * 1.0, 0.05), parent=root, segments=10, rings=6)
    # Colonne cannelée : mât + 6 nervures + bagues.
    c.lathe("pied", [(0.0, 0.14), (0.34, 0.16), (0.28, 0.3), (0.2, 0.42), (0.22, 0.55), (0.16, 0.66), (0.18, 0.8), (0.0, 0.8)], panel, parent=root, segments=20)
    for i in range(6):
        a = i * math.tau / 6
        c.tube(f"nervure_{i}", [(math.cos(a) * 0.25, math.sin(a) * 0.25, 0.2), (math.cos(a) * 0.2, math.sin(a) * 0.2, 0.45), (math.cos(a) * 0.17, math.sin(a) * 0.17, 0.78)], 0.022, halo, parent=root, segments=6)
    for z, r in ((0.32, 0.29), (0.52, 0.25)):
        c.torus(f"bague_{z}", r, 0.02, "p12_gold", loc=(0, 0, z), parent=root, major_segments=22, minor_segments=5)
    # Plateau tourné : cuvette + rebord mouluré + feutre + liserés.
    c.lathe("plateau", [(0.0, 0.82), (0.9, 0.82), (0.99, 0.86), (1.0, 0.93), (0.95, 0.96), (0.9, 0.95), (0.86, 0.99), (0.0, 0.99)], body, parent=root, segments=36)
    c.cylinder("feutre", 0.86, 0.86, 0.025, felt, loc=(0, 0, 1.0), parent=root, segments=36)
    c.torus("anneau_or", 0.97, 0.032, "p12_gold", loc=(0, 0, 0.94), parent=root, major_segments=36, minor_segments=7)
    c.torus("halo", 0.8, 0.022, halo, loc=(0, 0, 1.02), parent=root, major_segments=36, minor_segments=5)
    c.torus("halo_int", 0.52, 0.014, "p12_astral_violet" if variant == 0 else "p12_astral_cyan", loc=(0, 0, 1.03), parent=root, major_segments=28, minor_segments=4)
    # Trois (ou quatre) consoles de joueurs : pied mouluré, pupitre incliné, hublot lumineux.
    cons = 3 if variant == 0 else 4
    for i in range(cons):
        a = i * math.tau / cons + 0.2
        cx, cy = math.cos(a) * 0.93, math.sin(a) * 0.93
        c.lathe(f"borne_pied_{i}", [(0.0, 0.0), (0.11, 0.0), (0.08, 0.12), (0.11, 0.2), (0.13, 0.24), (0.0, 0.26)], panel, loc=(cx, cy, 0.72), parent=root, segments=14)
        c.box(f"borne_{i}", (0.26, 0.2, 0.16), panel, loc=(cx, cy, 1.02), rot=(0.35, 0, a), parent=root, bevel=0.035, bevel_segments=3, smooth=True)
        c.box(f"borne_ecran_{i}", (0.18, 0.025, 0.09), "p12_glass", loc=(cx - math.cos(a) * 0.06, cy - math.sin(a) * 0.06, 1.07), rot=(0.35, 0, a), parent=root, bevel=0.012)
        c.torus(f"borne_or_{i}", 0.085, 0.014, "p12_gold", loc=(cx, cy, 1.025), rot=(0, 0, a), parent=root, major_segments=16, minor_segments=5)
        c.box(f"borne_led_{i}", (0.07, 0.03, 0.02), "p12_astral_star", loc=(cx + math.cos(a) * 0.04, cy + math.sin(a) * 0.04, 0.955), rot=(0, 0, a), parent=root, bevel=0.008)
    # Boussole astrale centrale (rosace + aiguille).
    c.torus("rosace", 0.22, 0.018, "p12_gold", loc=(0, 0, 1.02), parent=root, major_segments=28, minor_segments=5)
    for i in range(4):
        a = i * math.pi / 4
        c.box(f"aiguille_{i}", (0.32, 0.025, 0.016), "p12_gold_bright", loc=(0, 0, 1.025), rot=(0, 0, a), parent=root)
    c.sphere("etoile_centre", 0.05, "p12_astral_star", loc=(0, 0, 1.045), parent=root, segments=10, rings=6, scale=(1, 1, 0.6))
    c.export(f"astral_holo_table{suffix}", "public/models", uv=True)


def _astral_pod(suffix: str = "", variant: int = 0) -> None:
    """Module de siège orbital : embase réacteur, capsule bombée, verrière, accoudoirs."""
    c.reset()
    root = c.root(f"astral_pod{suffix}")
    _mats()
    shell = "p12_astral_body" if variant == 0 else "p12_astral_white"
    shell2 = "p12_astral_panel" if variant == 0 else "p12_astral_deep"
    trim = "p12_astral_cyan" if variant == 0 else "p12_astral_violet"
    fabric = "p12_felt_purple" if variant == 0 else "p12_felt_blue"
    # Embase circulaire, réacteur et 4 ailettes.
    c.lathe("base", [(0.0, 0.0), (0.46, 0.0), (0.54, 0.04), (0.52, 0.13), (0.44, 0.17), (0.0, 0.17)], shell, parent=root, segments=26)
    c.cylinder("reacteur", 0.16, 0.2, 0.08, "p12_chrome", loc=(0, 0, 0.03), parent=root, segments=18)
    c.torus("reacteur_anneau", 0.24, 0.03, trim, loc=(0, 0, 0.14), parent=root, major_segments=24, minor_segments=5)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        c.box(f"ailette_{i}", (0.22, 0.05, 0.09), shell2, loc=(math.cos(a) * 0.5, math.sin(a) * 0.5, 0.1), rot=(0, 0, a), parent=root, bevel=0.02)
    # Colonne rotative.
    c.lathe("colonne", [(0.0, 0.16), (0.24, 0.18), (0.18, 0.26), (0.14, 0.3), (0.17, 0.36), (0.0, 0.36)], shell2, parent=root, segments=18)
    # Coque d'assise : lathe évasé + dossier incliné (bombé).
    c.lathe("coque", [(0.0, 0.32), (0.36, 0.34), (0.48, 0.43), (0.49, 0.5), (0.45, 0.52), (0.4, 0.46), (0.0, 0.44)], shell, parent=root, segments=24, subsurf=1)
    c.cylinder("assise", 0.4, 0.42, 0.13, fabric, loc=(0, 0.02, 0.5), parent=root, segments=24, bevel=0.04, bevel_segments=3)
    c.lathe("dossier", [(0.0, 0.5), (0.38, 0.5), (0.42, 0.62), (0.46, 0.78), (0.44, 0.9), (0.36, 0.96), (0.3, 0.94), (0.34, 0.8), (0.32, 0.62), (0.0, 0.56)], shell, loc=(0, 0.28, 0), rot=(0.12, 0, 0), parent=root, segments=22)
    c.box("appui_tete", (0.34, 0.12, 0.2), fabric, loc=(0, 0.32, 0.98), rot=(0.12, 0, 0), parent=root, bevel=0.06, bevel_segments=3)
    # Verrière (dôme translucide) + cerclage.
    c.sphere("dome", 0.42, "p12_glass_clear", loc=(0, 0.02, 0.66), parent=root, segments=22, rings=12, scale=(1.0, 1.0, 0.92))
    c.torus("cerclage", 0.44, 0.03, trim, loc=(0, 0.02, 0.68), parent=root, major_segments=28, minor_segments=6)
    c.torus("cerclage_or", 0.4, 0.02, "p12_gold", loc=(0, 0.02, 0.56), parent=root, major_segments=24, minor_segments=5)
    # Accoudoirs galbés, tubes et leds.
    for sx in (-1, 1):
        c.tube(f"accoudoir_{sx}", [(sx * 0.38, -0.1, 0.55), (sx * 0.52, 0.0, 0.62), (sx * 0.5, 0.14, 0.63)], 0.055, shell2, parent=root, segments=8)
        c.box(f"led_{sx}", (0.035, 0.28, 0.025), "p12_astral_star" if variant == 0 else trim, loc=(sx * 0.515, 0.02, 0.585), parent=root, bevel=0.01)
        c.box(f"commande_{sx}", (0.16, 0.09, 0.045), shell, loc=(sx * 0.52, 0.02, 0.65), rot=(0, sx * 0.15, 0), parent=root, bevel=0.02)
        c.sphere(f"commande_bouton_{sx}", 0.025, trim, loc=(sx * 0.52, 0.03, 0.675), parent=root, segments=8, rings=6)
    # Petits luminaires arrière.
    for sx in (-1, 1):
        c.sphere(f"feu_{sx}", 0.045, "p12_astral_star", loc=(sx * 0.22, 0.44, 0.82), parent=root, segments=8, rings=6)
    c.export(f"astral_pod{suffix}", "public/models", uv=True)


def _astral_lamp(suffix: str = "", variant: int = 0) -> None:
    """Lampadaire astral : base à trois branches, mât tourné, anneaux orbitaux, sphère lumineuse."""
    c.reset()
    root = c.root(f"astral_lamp{suffix}")
    _mats()
    body = "p12_astral_body" if variant == 0 else "p12_astral_white"
    panel = "p12_astral_panel" if variant == 0 else "p12_astral_deep"
    l1 = "p12_astral_cyan" if variant == 0 else "p12_astral_violet"
    l2 = "p12_astral_violet" if variant == 0 else "p12_astral_cyan"
    # Socle tourné et trois pieds griffés.
    c.lathe("socle", [(0.0, 0.0), (0.26, 0.0), (0.32, 0.05), (0.28, 0.12), (0.16, 0.16), (0.1, 0.16), (0.0, 0.16)], body, parent=root, segments=22, bevel=0.012)
    c.torus("socle_or", 0.27, 0.022, "p12_gold", loc=(0, 0, 0.1), parent=root, major_segments=24, minor_segments=5)
    for i in range(3):
        a = i * math.tau / 3 + 0.4
        c.tube(f"griffe_{i}", [(math.cos(a) * 0.08, math.sin(a) * 0.08, 0.14), (math.cos(a) * 0.24, math.sin(a) * 0.24, 0.09), (math.cos(a) * 0.34, math.sin(a) * 0.34, 0.0)], 0.035, "p12_gold", parent=root, segments=7)
    # Mât tourné en trois tronçons.
    c.lathe("mat", [(0.0, 0.14), (0.09, 0.16), (0.05, 0.3), (0.045, 0.9), (0.07, 1.02), (0.04, 1.14), (0.04, 1.95), (0.075, 2.04), (0.05, 2.1), (0.0, 2.1)], "p12_chrome" if variant == 0 else "p12_bronze", parent=root, segments=16)
    for z, r in ((0.32, 0.075), (1.0, 0.09), (1.12, 0.07), (1.93, 0.09)):
        c.torus(f"bague_{z}", r, 0.016, "p12_gold", loc=(0, 0, z), parent=root, major_segments=18, minor_segments=5)
    # Anneaux gravitationnels inclinés.
    for i, z in enumerate((1.25, 1.55, 1.85)):
        c.torus(f"anneau_{i}", 0.2 + i * 0.06, 0.016, l1 if i % 2 else l2, loc=(0, 0, z), rot=(math.radians(18 * (i - 1)), 0, i * 0.5), parent=root, major_segments=26, minor_segments=5)
        c.sphere(f"satellite_{i}", 0.028, "p12_astral_star", loc=(math.cos(i * 1.7) * (0.2 + i * 0.06), math.sin(i * 1.7) * (0.2 + i * 0.06), z), parent=root, segments=8, rings=6)
    # Cage lumineuse : 4 arcs en laiton + sphère + couronne.
    c.sphere("sphere", 0.17, l1, loc=(0, 0, 2.15), parent=root, segments=18, rings=12)
    c.sphere("coeur", 0.1, "p12_astral_star", loc=(0, 0, 2.15), parent=root, segments=12, rings=8)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        c.tube(f"arc_{i}", [(math.cos(a) * 0.1, math.sin(a) * 0.1, 2.0), (math.cos(a) * 0.28, math.sin(a) * 0.28, 2.15), (math.cos(a) * 0.1, math.sin(a) * 0.1, 2.3)], 0.02, "p12_gold", parent=root, segments=6)
    c.torus("couronne", 0.27, 0.022, "p12_gold", loc=(0, 0, 2.15), rot=(math.radians(90), 0, 0) if variant else (0, 0, 0), parent=root, major_segments=26, minor_segments=5)
    c.lathe("fleuron", [(0.0, 2.3), (0.06, 2.34), (0.1, 2.42), (0.04, 2.5), (0.0, 2.52)], "p12_gold_bright", parent=root, segments=14)
    if variant:
        # Variante : deuxième globe plus petit en couronne.
        c.sphere("sphere_bis", 0.09, l2, loc=(0, 0.32, 1.9), parent=root, segments=12, rings=8)
        c.tube("bras_bis", [(0, 0, 1.85), (0, 0.18, 1.95), (0, 0.32, 1.9)], 0.018, "p12_gold", parent=root, segments=6)
    c.export(f"astral_lamp{suffix}", "public/models", uv=True)


def _astral_cascade_slot(suffix: str = "", variant: int = 0) -> None:
    """Borne « Cascade 243 » : armoire bombée, vitrine inclinée, 5×3 symboles, boutons, néons."""
    c.reset()
    root = c.root(f"astral_cascade_slot{suffix}")
    _mats()
    body = "p12_astral_body" if variant == 0 else "p12_astral_white"
    panel = "p12_astral_panel" if variant == 0 else "p12_astral_deep"
    neon1 = "p12_astral_cyan" if variant == 0 else "p12_astral_violet"
    neon2 = "p12_astral_violet" if variant == 0 else "p12_astral_cyan"
    # Socle mouluré et plinthe lumineuse.
    c.lathe("socle", [(0.0, 0.0), (0.74, 0.0), (0.8, 0.04), (0.78, 0.12), (0.62, 0.18), (0.0, 0.18)], body, parent=root, segments=8, smooth=False, rot=(0, 0, math.pi / 8))
    c.box("plinthe", (1.3, 0.85, 0.14), panel, loc=(0, 0, 0.1), parent=root, bevel=0.04, bevel_segments=3)
    c.box("plinthe_neon", (1.12, 0.03, 0.035), neon1, loc=(0, -0.44, 0.07), parent=root, bevel=0.01)
    # Pieds / ailettes latérales bombées.
    for sx in (-1, 1):
        c.box(f"flanc_{sx}", (0.14, 0.66, 1.0), body, loc=(sx * 0.56, 0.06, 0.68), parent=root, bevel=0.06, bevel_segments=3, smooth=True, subsurf=1)
        c.box(f"ailette_{sx}", (0.06, 0.5, 0.3), panel, loc=(sx * 0.66, 0.06, 1.02), parent=root, bevel=0.04, bevel_segments=2, smooth=True)
        c.tube(f"neon_lateral_{sx}", [(sx * 0.66, -0.18, 0.3), (sx * 0.66, -0.18, 1.0), (sx * 0.62, -0.2, 1.55)], 0.026, neon2, parent=root, segments=7)
        c.box(f"flanc_hublot_{sx}", (0.03, 0.14, 0.14), "p12_glass", loc=(sx * 0.635, 0.02, 0.62), parent=root, bevel=0.02, bevel_segments=2)
        c.torus(f"flanc_hublot_or_{sx}", 0.085, 0.012, "p12_gold", loc=(sx * 0.65, 0.02, 0.62), rot=(0, math.pi / 2, 0), parent=root, major_segments=16, minor_segments=5)
    # Colonne centrale : bas + corps galbé + arcades.
    c.lathe("colonne", [(0.0, 0.16), (0.42, 0.2), (0.48, 0.34), (0.46, 0.8), (0.38, 1.0), (0.42, 1.12), (0.0, 1.12)], body, loc=(0, 0.08, 0), parent=root, segments=22, scale=(1.15, 0.82, 1.0), subsurf=1)
    c.box("porte", (0.82, 0.08, 0.5), panel, loc=(0, -0.34, 0.52), parent=root, bevel=0.035, bevel_segments=3)
    c.box("porte_liseré", (0.7, 0.02, 0.04), "p12_gold", loc=(0, -0.385, 0.72), parent=root, bevel=0.01)
    c.box("porte_liseré_bas", (0.7, 0.02, 0.04), "p12_gold", loc=(0, -0.385, 0.34), parent=root, bevel=0.01)
    c.sphere("porte_etoile", 0.11, "p12_astral_star", loc=(0, -0.4, 0.54), parent=root, segments=8, rings=5, scale=(1, 0.35, 1))
    c.torus("porte_anneau", 0.16, 0.018, "p12_gold", loc=(0, -0.39, 0.54), rot=(math.pi / 2, 0, 0), parent=root, major_segments=22, minor_segments=5)
    # Cadre d'écran incliné, vitre, symboles.
    tilt = math.radians(-8)
    c.box("ecran_cadre", (1.14, 0.16, 0.88), "p12_gold", loc=(0, -0.24, 1.56), rot=(tilt, 0, 0), parent=root, bevel=0.045, bevel_segments=3)
    c.box("ecran_cadre_int", (1.06, 0.17, 0.8), panel, loc=(0, -0.26, 1.56), rot=(tilt, 0, 0), parent=root, bevel=0.02)
    c.box("ecran", (1.0, 0.05, 0.74), "p12_glass", loc=(0, -0.335, 1.56), rot=(tilt, 0, 0), parent=root, bevel=0.02)
    for col in range(5):
        x = -0.36 + col * 0.18
        for row in range(3):
            z = 1.32 + row * 0.23
            c.box(f"symbole_{col}_{row}", (0.13, 0.035, 0.17), neon2 if (col + row) % 2 else neon1, loc=(x, -0.365, z), rot=(tilt, 0, 0), parent=root, bevel=0.015, bevel_segments=2)
    # Bandeau supérieur et couronne décorée.
    c.box("bandeau", (1.16, 0.18, 0.26), panel, loc=(0, -0.18, 2.12), parent=root, bevel=0.055, bevel_segments=3, smooth=True)
    c.box("bandeau_or", (1.06, 0.02, 0.04), "p12_gold", loc=(0, -0.28, 2.23), parent=root, bevel=0.01)
    c.sphere("bandeau_astre", 0.12, "p12_astral_star", loc=(0, -0.29, 2.1), parent=root, segments=12, rings=8, scale=(1, 0.5, 1))
    for i in range(7):
        x = -0.5 + i * (1.0 / 6)
        c.sphere(f"bandeau_amp_{i}", 0.032, "p12_astral_star", loc=(x, -0.28, 2.02), parent=root, segments=8, rings=6)
    for sx in (-1, 1):
        c.torus(f"couronne_boucle_{sx}", 0.11, 0.022, "p12_gold_bright", loc=(sx * 0.5, -0.14, 2.3), rot=(0, math.pi / 2, 0), parent=root, major_segments=18, minor_segments=5)
        c.sphere(f"couronne_pointe_{sx}", 0.05, neon1, loc=(sx * 0.5, -0.14, 2.44), parent=root, segments=10, rings=6)
    # Pupitre incliné et boutons (dômes tournés).
    c.box("pupitre", (1.12, 0.54, 0.14), panel, loc=(0, -0.54, 1.06), rot=(math.radians(16), 0, 0), parent=root, bevel=0.04, bevel_segments=3, smooth=True)
    c.box("pupitre_or", (1.1, 0.03, 0.025), "p12_gold", loc=(0, -0.79, 1.1), rot=(math.radians(16), 0, 0), parent=root, bevel=0.01)
    for i, mat in enumerate(("p12_gold_bright", neon1, neon2)):
        x = -0.32 + i * 0.32
        c.lathe(f"bouton_{i}", [(0.0, 0.0), (0.075, 0.0), (0.07, 0.03), (0.05, 0.05), (0.0, 0.055)], mat, loc=(x, -0.58, 1.13), rot=(math.radians(16), 0, 0), parent=root, segments=16)
        c.torus(f"bouton_bague_{i}", 0.075, 0.012, "p12_chrome", loc=(x, -0.58, 1.12), rot=(math.radians(16), 0, 0), parent=root, major_segments=18, minor_segments=5)
    c.box("bac", (0.44, 0.1, 0.08), "p12_gold", loc=(0, -0.42, 0.9), parent=root, bevel=0.025, bevel_segments=3)
    c.box("bac_creux", (0.34, 0.08, 0.04), "p12_astral_deep", loc=(0, -0.45, 0.915), parent=root, bevel=0.012)
    c.export(f"astral_cascade_slot{suffix}", "public/models", uv=True)


def _astral_bonus_wheel(suffix: str = "", variant: int = 0) -> None:
    """Roue de bonus astrale verticale : pied mouluré, jante à ampoules, rayons courbes, 12 cases."""
    c.reset()
    root = c.root(f"astral_bonus_wheel{suffix}")
    _mats()
    body = "p12_astral_body" if variant == 0 else "p12_astral_white"
    panel = "p12_astral_panel" if variant == 0 else "p12_astral_deep"
    c1 = "p12_astral_cyan" if variant == 0 else "p12_astral_violet"
    c2 = "p12_astral_violet" if variant == 0 else "p12_astral_cyan"
    # Socle en deux étages + contremarches.
    c.lathe("socle", [(0.0, 0.0), (0.78, 0.0), (0.86, 0.06), (0.82, 0.14), (0.62, 0.2), (0.5, 0.2), (0.44, 0.3), (0.0, 0.3)], body, parent=root, segments=10, smooth=False, bevel=0.015)
    c.lathe("socle_haut", [(0.0, 0.28), (0.46, 0.28), (0.4, 0.4), (0.26, 0.48), (0.0, 0.48)], panel, parent=root, segments=22)
    c.torus("socle_or", 0.84, 0.03, "p12_gold", loc=(0, 0, 0.12), parent=root, major_segments=28, minor_segments=6)
    for i in range(6):
        a = i * math.tau / 6 + 0.3
        c.sphere(f"socle_boule_{i}", 0.045, "p12_astral_star", loc=(math.cos(a) * 0.72, math.sin(a) * 0.72, 0.22), parent=root, segments=8, rings=6)
    # Deux montants cintrés + traverses + consoles en volute.
    for sx in (-1, 1):
        c.tube(f"montant_{sx}", [(sx * 0.5, 0, 0.4), (sx * 0.6, 0, 0.9), (sx * 0.62, 0, 1.5), (sx * 0.5, 0, 2.15), (sx * 0.28, 0, 2.5)], 0.075, body, parent=root, segments=10)
        c.tube(f"montant_or_{sx}", [(sx * 0.53, -0.06, 0.45), (sx * 0.64, -0.06, 0.95), (sx * 0.66, -0.06, 1.5)], 0.022, "p12_gold", parent=root, segments=6)
        c.torus(f"volute_{sx}", 0.16, 0.035, "p12_gold", loc=(sx * 0.46, 0, 0.62), rot=(0, math.pi / 2, 0), parent=root, major_segments=22, minor_segments=6)
        c.sphere(f"volute_boule_{sx}", 0.06, c1, loc=(sx * 0.46, -0.02, 0.62), parent=root, segments=10, rings=6)
        c.sphere(f"montant_pointe_{sx}", 0.075, "p12_gold_bright", loc=(sx * 0.28, 0, 2.54), parent=root, segments=12, rings=8)
    c.cylinder("traverse", 0.05, 0.05, 1.26, "p12_gold", loc=(0, 0, 1.7), rot=(0, math.pi / 2, 0), parent=root, segments=12)
    # Roue : jante extérieure dorée + jante intérieure + 12 cases + ampoules.
    c.torus("jante", 0.84, 0.07, "p12_gold", loc=(0, 0, 1.7), rot=(math.pi / 2, 0, 0), parent=root, major_segments=36, minor_segments=8)
    c.torus("jante_int", 0.8, 0.035, c2, loc=(0, 0, 1.7), rot=(math.pi / 2, 0, 0), parent=root, major_segments=32, minor_segments=6)
    c.torus("jante_arriere", 0.78, 0.05, panel, loc=(0, 0.08, 1.7), rot=(math.pi / 2, 0, 0), parent=root, major_segments=32, minor_segments=6)
    for i in range(12):
        a = i * math.pi / 6
        mat = c1 if i % 3 == 0 else c2 if i % 3 == 1 else "p12_gold"
        c.box(f"case_{i}", (0.22, 0.08, 0.34), mat, loc=(math.cos(a) * 0.52, 0, 1.7 + math.sin(a) * 0.52), rot=(0, -a, 0), parent=root, bevel=0.03, bevel_segments=2)
        c.torus(f"case_anneau_{i}", 0.14, 0.015, "p12_gold_bright", loc=(math.cos(a) * 0.52, -0.055, 1.7 + math.sin(a) * 0.52), rot=(math.pi / 2, 0, 0), parent=root, major_segments=16, minor_segments=5)
        ang = a + math.pi / 12
        c.sphere(f"jante_amp_{i}", 0.045, "p12_astral_star", loc=(math.cos(ang) * 0.84, -0.045, 1.7 + math.sin(ang) * 0.84), parent=root, segments=8, rings=6)
        # Rayons courbés entre le moyeu et la jante.
        c.tube(f"rayon_{i}", [(math.cos(a) * 0.18, 0.02, 1.7 + math.sin(a) * 0.18), (math.cos(a + 0.08) * 0.5, 0.02, 1.7 + math.sin(a + 0.08) * 0.5), (math.cos(a) * 0.78, 0.02, 1.7 + math.sin(a) * 0.78)], 0.026, "p12_gold", parent=root, segments=6)
    # Moyeu tourné + chapeau + pointeur en losange.
    c.lathe("moyeu", [(0.0, -0.12), (0.24, -0.1), (0.27, -0.03), (0.2, 0.04), (0.14, 0.08), (0.1, 0.14), (0.0, 0.16)], "p12_chrome" if variant == 0 else "p12_gold", loc=(0, 0, 1.7), rot=(math.pi / 2, 0, 0), parent=root, segments=22)
    c.sphere("moyeu_astre", 0.1, "p12_astral_star", loc=(0, -0.14, 1.7), parent=root, segments=12, rings=8, scale=(1, 0.5, 1))
    c.prism("pointeur", [(-0.11, 0.0), (0.0, 0.26), (0.11, 0.0), (0.0, -0.08)], 0.07, "p12_gold_bright", loc=(0, -0.12, 2.6), rot=(math.radians(90), 0, 0), parent=root, bevel=0.02)
    c.sphere("pointeur_perle", 0.055, "p12_astral_star", loc=(0, -0.16, 2.56), parent=root, segments=10, rings=6)
    # Bandeau au-dessus.
    c.box("bandeau", (1.34, 0.18, 0.26), panel, loc=(0, 0.04, 2.92), parent=root, bevel=0.055, bevel_segments=3, smooth=True)
    c.box("bandeau_or", (1.24, 0.02, 0.035), "p12_gold", loc=(0, -0.06, 3.03), parent=root, bevel=0.01)
    c.sphere("bandeau_etoile", 0.12, "p12_astral_star", loc=(0, -0.07, 2.92), parent=root, segments=10, rings=6, scale=(1, 0.45, 1))
    for i in range(7):
        c.sphere(f"bandeau_amp_{i}", 0.03, "p12_astral_star", loc=(-0.48 + i * 0.16, -0.07, 2.82), parent=root, segments=8, rings=6)
    c.export(f"astral_bonus_wheel{suffix}", "public/models", uv=True)


# ============================================================ TAVERNE DU PIRATE

def _pirate_table(suffix: str = "", variant: int = 0) -> None:
    """Table de taverne : plateau en planches, ferrures cloutées, pieds tournés, chandelier, chopes."""
    c.reset()
    root = c.root(f"pirate_table{suffix}")
    _mats()
    wood = "p12_wood" if variant == 0 else "p12_wood_light"
    wood2 = "p12_wood_dark" if variant == 0 else "p12_wood"
    felt = "p12_felt_red" if variant == 0 else "p12_felt_blue"
    # Plateau : 6 planches chanfreinées avec joints creux.
    for k in range(6):
        y = -0.4 + k * 0.16
        c.box(f"planche_{k}", (1.62, 0.15, 0.1 + (k % 2) * 0.006), wood, loc=(0, y, 0.85), parent=root, bevel=0.022, bevel_segments=3, smooth=True)
        c.box(f"joint_{k}", (1.58, 0.012, 0.02), wood2, loc=(0, y + 0.08, 0.9), parent=root)
    # Cadre / ceinture sous le plateau, clous en fer.
    c.box("ceinture", (1.5, 0.82, 0.1), wood2, loc=(0, 0, 0.77), parent=root, bevel=0.025, bevel_segments=2)
    for sy in (-1, 1):
        for sx in (-1, 1):
            c.box(f"ferrure_{sx}_{sy}", (0.09, 0.93, 0.12), "p12_iron", loc=(sx * 0.69, 0, 0.85), parent=root, bevel=0.025, bevel_segments=2)
            for k in range(3):
                c.sphere(f"clou_{sx}_{sy}_{k}", 0.022, "p12_steel", loc=(sx * 0.735, -0.3 + k * 0.3, 0.85), parent=root, segments=6, rings=4)
    # Quatre pieds tournés (lathe) avec bague et sabots en fer.
    for sx in (-1, 1):
        for sy in (-1, 1):
            px, py = sx * 0.62, sy * 0.33
            c.lathe(f"pied_{sx}_{sy}", [(0.0, 0.0), (0.095, 0.0), (0.11, 0.05), (0.075, 0.12), (0.1, 0.2), (0.07, 0.34), (0.085, 0.5), (0.07, 0.64), (0.12, 0.7), (0.13, 0.76), (0.0, 0.78)], wood2, loc=(px, py, 0), parent=root, segments=14)
            c.torus(f"pied_bague_{sx}_{sy}", 0.092, 0.018, "p12_iron", loc=(px, py, 0.42), parent=root, major_segments=14, minor_segments=5)
            c.torus(f"pied_bague2_{sx}_{sy}", 0.105, 0.016, "p12_iron", loc=(px, py, 0.16), parent=root, major_segments=14, minor_segments=5)
    # Entretoise en H.
    for sy in (-1, 1):
        c.box(f"entretoise_{sy}", (1.24, 0.07, 0.08), wood2, loc=(0, sy * 0.33, 0.26), parent=root, bevel=0.02)
    c.box("entretoise_centre", (0.08, 0.66, 0.07), wood2, loc=(0, 0, 0.26), parent=root, bevel=0.02)
    # Feutre encadré de baguettes.
    c.box("feutre", (1.34, 0.7, 0.022), felt, loc=(0, 0, 0.91), parent=root, bevel=0.015, bevel_segments=2)
    for sy in (-1, 1):
        c.box(f"baguette_{sy}", (1.42, 0.035, 0.03), "p12_gold", loc=(0, sy * 0.37, 0.91), parent=root, bevel=0.012)
    for sx in (-1, 1):
        c.box(f"baguette_v_{sx}", (0.035, 0.74, 0.03), "p12_gold", loc=(sx * 0.7, 0, 0.91), parent=root, bevel=0.012)
    # Chandelier en fer forgé : coupelle, 3 branches courbées, bougies.
    c.lathe("chandelier", [(0.0, 0.92), (0.17, 0.93), (0.19, 0.96), (0.12, 1.0), (0.05, 1.02), (0.05, 1.1), (0.0, 1.12)], "p12_iron", parent=root, segments=18)
    c.torus("chandelier_bague", 0.18, 0.018, "p12_bronze", loc=(0, 0, 0.97), parent=root, major_segments=20, minor_segments=5)
    for i in range(3):
        a = i * math.tau / 3 + 0.3
        ex, ey = math.cos(a) * 0.2, math.sin(a) * 0.2
        c.tube(f"branche_{i}", [(0, 0, 1.08), (ex * 0.6, ey * 0.6, 1.02), (ex, ey, 1.06)], 0.016, "p12_iron", parent=root, segments=6)
        c.lathe(f"coupelle_{i}", [(0.0, 0.0), (0.07, 0.0), (0.085, 0.025), (0.03, 0.045), (0.0, 0.05)], "p12_bronze", loc=(ex, ey, 1.06), parent=root, segments=12)
        c.cylinder(f"bougie_{i}", 0.028, 0.034, 0.15, "p12_rope", loc=(ex, ey, 1.17), parent=root, segments=10, bevel=0.006)
        c.sphere(f"flamme_{i}", 0.038, "p12_candle", loc=(ex, ey, 1.28), parent=root, segments=8, rings=6, scale=(1, 1, 1.4))
    # Accessoires : chope en étain, bouteille de rhum, pièces.
    if variant == 0:
        c.lathe("chope", [(0.0, 0.91), (0.065, 0.91), (0.075, 0.96), (0.07, 1.06), (0.06, 1.08), (0.0, 1.08)], "p12_steel", loc=(0.42, -0.12, 0), parent=root, segments=14)
        c.torus("chope_anse", 0.055, 0.014, "p12_steel", loc=(0.51, -0.12, 1.0), rot=(math.pi / 2, 0, 0), parent=root, major_segments=14, minor_segments=5)
        c.torus("chope_cerclage", 0.076, 0.01, "p12_iron", loc=(0.42, -0.12, 0.96), parent=root, major_segments=16, minor_segments=4)
    else:
        c.lathe("bouteille", [(0.0, 0.91), (0.06, 0.91), (0.065, 1.0), (0.03, 1.1), (0.026, 1.22), (0.035, 1.24), (0.0, 1.24)], "p12_bottle_amber", loc=(0.42, -0.12, 0), parent=root, segments=14)
        c.cylinder("bouteille_bouchon", 0.028, 0.03, 0.04, "p12_rope", loc=(0.42, -0.12, 1.26), parent=root, segments=10)
    for k in range(4):
        c.cylinder(f"piece_{k}", 0.035, 0.035, 0.012, "p12_gold", loc=(-0.42 - (k % 2) * 0.045, 0.1 + (k // 2) * 0.045, 0.928 + (k // 2) * 0.013), parent=root, segments=12)
    c.cylinder("boule_jeu", 0.055, 0.055, 0.11, "p12_wood_light", loc=(-0.48, -0.16, 0.97), parent=root, segments=12, bevel=0.012)
    c.export(f"pirate_table{suffix}", "public/models", uv=True)


def _pirate_barrel(suffix: str = "", variant: int = 0) -> None:
    """Tonneau de rhum : douves bombées (lathe), cerclages en fer, rivets, couvercle à planches."""
    c.reset()
    root = c.root(f"pirate_barrel{suffix}")
    _mats()
    wood = "p12_wood" if variant == 0 else "p12_wood_light"
    wood2 = "p12_wood_dark" if variant == 0 else "p12_wood"
    iron = "p12_iron" if variant == 0 else "p12_iron_rust"
    # Profil bombé du fût (lathe).
    c.lathe(
        "fut",
        [(0.0, 0.02), (0.38, 0.02), (0.42, 0.1), (0.47, 0.3), (0.5, 0.56), (0.47, 0.82), (0.42, 1.02), (0.38, 1.1), (0.0, 1.1)],
        wood,
        parent=root,
        segments=26,
        subsurf=1,
        smooth=True,
    )
    # Douves : baguettes verticales légèrement saillantes.
    for i in range(16):
        a = i * math.tau / 16
        c.tube(f"douve_{i}", [(math.cos(a) * 0.4, math.sin(a) * 0.4, 0.06), (math.cos(a) * 0.5, math.sin(a) * 0.5, 0.56), (math.cos(a) * 0.4, math.sin(a) * 0.4, 1.06)], 0.022, wood2, parent=root, segments=6)
    # Cerclages en fer + rivets.
    for k, (z, r) in enumerate(((0.16, 0.435), (0.36, 0.487), (0.76, 0.487), (0.98, 0.425))):
        c.torus(f"cerclage_{k}", r, 0.034, iron, loc=(0, 0, z), parent=root, major_segments=28, minor_segments=6)
        _studs(root, 10, r + 0.035, z, "p12_steel" if variant == 0 else iron, r=0.02, phase=k * 0.2)
        c.box(f"cerclage_plaque_{k}", (0.16, 0.05, 0.085), iron, loc=(0, -r - 0.02, z), parent=root, bevel=0.018, bevel_segments=2)
    # Couvercle : planches, cerclage, poignée.
    for k in range(4):
        x = -0.24 + k * 0.16
        half = math.sqrt(max(0.0, 0.38 ** 2 - x ** 2)) if abs(x) < 0.38 else 0.05
        c.box(f"couvercle_{k}", (0.15, half * 2, 0.045), wood2, loc=(x, 0, 1.115), parent=root, bevel=0.012, bevel_segments=2)
    c.torus("couvercle_cerclage", 0.36, 0.028, iron, loc=(0, 0, 1.12), parent=root, major_segments=26, minor_segments=5)
    c.tube("poignee", [(-0.1, 0, 1.14), (-0.07, 0, 1.2), (0.07, 0, 1.2), (0.1, 0, 1.14)], 0.022, "p12_rope", parent=root, segments=7)
    # Bonde latérale (cochonnet en bois + robinet en laiton) sur le côté avant.
    c.cylinder("bonde", 0.065, 0.07, 0.12, "p12_bronze", loc=(0.0, -0.52, 0.3), rot=(math.pi / 2, 0, 0), parent=root, segments=14, bevel=0.012)
    c.cylinder("bonde_axe", 0.025, 0.025, 0.16, "p12_bronze", loc=(0.0, -0.58, 0.22), parent=root, segments=10)
    c.torus("bonde_poignee", 0.06, 0.016, "p12_bronze", loc=(0.0, -0.58, 0.15), rot=(math.pi / 2, 0, 0), parent=root, major_segments=16, minor_segments=5)
    # Tasse d'étain et corde enroulée sur le dessus (variante et base).
    if variant == 0:
        c.lathe("tasse", [(0.0, 1.14), (0.075, 1.14), (0.085, 1.18), (0.08, 1.28), (0.07, 1.3), (0.0, 1.3)], "p12_steel", loc=(0.16, 0.06, 0), parent=root, segments=14)
        c.torus("tasse_anse", 0.06, 0.015, "p12_steel", loc=(0.255, 0.06, 1.22), rot=(math.pi / 2, 0, 0), parent=root, major_segments=14, minor_segments=5)
    else:
        for k in range(3):
            c.torus(f"corde_{k}", 0.31 - k * 0.01, 0.032, "p12_rope", loc=(0, 0, 1.15 + k * 0.05), parent=root, major_segments=24, minor_segments=6)
        c.sphere("bouchon", 0.055, "p12_wood_dark", loc=(0.16, 0.08, 1.14), parent=root, segments=10, rings=6)
    c.export(f"pirate_barrel{suffix}", "public/models", uv=True)


def _pirate_cannon(suffix: str = "", variant: int = 0) -> None:
    """Canon de pirate sur affût : fût tourné renforcé, tourillons, roues à rayons, boulets, corde."""
    c.reset()
    root = c.root(f"pirate_cannon{suffix}")
    _mats()
    wood = "p12_wood_dark" if variant == 0 else "p12_wood"
    wood2 = "p12_wood" if variant == 0 else "p12_wood_light"
    metal = "p12_iron" if variant == 0 else "p12_bronze"
    # Affût : deux flasques galbés, traverses, coins de cale.
    for sx in (-1, 1):
        c.prism(f"flasque_{sx}", [(-0.42, 0.12), (0.38, 0.12), (0.42, 0.26), (0.26, 0.44), (-0.2, 0.46), (-0.42, 0.34)], 0.1, wood, loc=(sx * 0.29, 0.08, 0), rot=(math.radians(90), 0, 0), parent=root, bevel=0.025, bevel_segments=2)
        for k, (px, pz) in enumerate(((-0.28, 0.22), (0.3, 0.22), (-0.12, 0.4), (0.2, 0.36))):
            c.sphere(f"flasque_clou_{sx}_{k}", 0.025, "p12_steel", loc=(sx * 0.345, 0.08 + px * 0.0, pz), parent=root, segments=6, rings=4)
    for py, pz in ((0.08 + 0.32, 0.16), (0.08 - 0.32, 0.16), (0.08, 0.42)):
        c.box("traverse", (0.62, 0.1, 0.08), wood2, loc=(0, py, pz), parent=root, bevel=0.02, bevel_segments=2)
    # Quatre roues à rayons (2 par flasque), jantes en fer, essieux.
    for sx in (-1, 1):
        for sy in (-1, 1):
            wx, wy, wz = sx * 0.4, 0.08 + sy * 0.27, 0.25
            c.cylinder(f"roue_{sx}_{sy}", 0.25, 0.25, 0.085, wood2, loc=(wx, wy, wz), rot=(0, math.pi / 2, 0), parent=root, segments=22, bevel=0.02, bevel_segments=2)
            c.torus(f"roue_jante_{sx}_{sy}", 0.245, 0.032, metal, loc=(wx, wy, wz), rot=(0, math.pi / 2, 0), parent=root, major_segments=26, minor_segments=6)
            c.cylinder(f"roue_moyeu_{sx}_{sy}", 0.065, 0.075, 0.13, metal, loc=(wx + sx * 0.02, wy, wz), rot=(0, math.pi / 2, 0), parent=root, segments=14, bevel=0.012)
            for k in range(8):
                a = k * math.pi / 4
                c.tube(f"roue_rayon_{sx}_{sy}_{k}", [(wx, wy + math.cos(a) * 0.06, wz + math.sin(a) * 0.06), (wx, wy + math.cos(a) * 0.225, wz + math.sin(a) * 0.225)], 0.018, wood, parent=root, segments=6)
        c.cylinder(f"essieu_{sx}", 0.03, 0.03, 0.72, metal, loc=(sx * 0.36, 0.08, 0.25), rot=(math.pi / 2, 0, 0), parent=root, segments=10)
    # Fût du canon : profil tourné (culasse renflée, col, bouche évasée), anneaux de renfort.
    tilt = math.radians(78)
    base = (0, -0.15, 0.58)
    c.lathe(
        "canon",
        [(0.0, -0.62), (0.07, -0.6), (0.12, -0.55), (0.2, -0.48), (0.22, -0.36), (0.2, -0.2), (0.185, 0.05), (0.175, 0.35), (0.16, 0.55), (0.185, 0.62), (0.21, 0.66), (0.185, 0.68), (0.13, 0.66), (0.1, 0.58), (0.0, 0.55)],
        metal,
        loc=base,
        rot=(tilt, 0, 0),
        parent=root,
        segments=24,
        subsurf=1,
    )
    # Anneaux de renfort et bouche.
    for k, t in enumerate((-0.38, -0.1, 0.18, 0.46, 0.6)):
        z = base[2] + math.cos(tilt) * t
        y = base[1] + math.sin(tilt) * t
        c.torus(f"canon_anneau_{k}", 0.215 - abs(t) * 0.03, 0.028, "p12_gold" if variant else "p12_steel", loc=(0, y, z), rot=(tilt, 0, 0), parent=root, major_segments=24, minor_segments=6)
    c.torus("bouche", 0.205, 0.04, metal, loc=(0, base[1] + math.sin(tilt) * 0.67, base[2] + math.cos(tilt) * 0.67), rot=(tilt, 0, 0), parent=root, major_segments=24, minor_segments=6)
    c.cylinder("lumiere", 0.03, 0.03, 0.2, "p12_rope", loc=(0, 0.34, 0.56), rot=(tilt, 0, 0), parent=root, segments=8)
    # Tourillons.
    for sx in (-1, 1):
        c.sphere(f"tourillon_{sx}", 0.085, metal, loc=(sx * 0.3, 0.08, 0.56), parent=root, segments=12, rings=8)
    # Boulets empilés, corde enroulée, seau.
    c.sphere("boulet_1", 0.16, metal, loc=(0, 0.8, 0.16), parent=root, segments=16, rings=10)
    c.sphere("boulet_2", 0.16, metal, loc=(0.3, 0.84, 0.16), parent=root, segments=16, rings=10)
    c.sphere("boulet_3", 0.14, metal, loc=(0.15, 0.82, 0.42), parent=root, segments=14, rings=8)
    if variant == 0:
        for k in range(2):
            c.torus(f"corde_{k}", 0.2 + k * 0.03, 0.04, "p12_rope", loc=(-0.32, -0.36, 0.12 + k * 0.03), rot=(math.radians(78), 0.3, 0), parent=root, major_segments=20, minor_segments=6)
    else:
        c.cylinder("seau", 0.13, 0.16, 0.2, "p12_wood", loc=(-0.34, -0.34, 0.12), parent=root, segments=14, bevel=0.015, bevel_segments=2)
        c.torus("seau_fer", 0.155, 0.016, "p12_iron", loc=(-0.34, -0.34, 0.16), parent=root, major_segments=18, minor_segments=5)
    c.export(f"pirate_cannon{suffix}", "public/models", uv=True)


def build_all() -> None:
    build_astral_holo_table()
    build_astral_holo_table_b()
    build_astral_pod()
    build_astral_pod_b()
    build_astral_lamp()
    build_astral_lamp_b()
    build_astral_cascade_slot()
    build_astral_cascade_slot_b()
    build_astral_bonus_wheel()
    build_astral_bonus_wheel_b()
    build_pirate_table()
    build_pirate_table_b()
    build_pirate_barrel()
    build_pirate_barrel_b()
    build_pirate_cannon()
    build_pirate_cannon_b()


def build_astral_holo_table() -> None:
    _astral_holo_table()


def build_astral_holo_table_b() -> None:
    _astral_holo_table("_b", 1)


def build_astral_pod() -> None:
    _astral_pod()


def build_astral_pod_b() -> None:
    _astral_pod("_b", 1)


def build_astral_lamp() -> None:
    _astral_lamp()


def build_astral_lamp_b() -> None:
    _astral_lamp("_b", 1)


def build_astral_cascade_slot() -> None:
    _astral_cascade_slot()


def build_astral_cascade_slot_b() -> None:
    _astral_cascade_slot("_b", 1)


def build_astral_bonus_wheel() -> None:
    _astral_bonus_wheel()


def build_astral_bonus_wheel_b() -> None:
    _astral_bonus_wheel("_b", 1)


def build_pirate_table() -> None:
    _pirate_table()


def build_pirate_table_b() -> None:
    _pirate_table("_b", 1)


def build_pirate_barrel() -> None:
    _pirate_barrel()


def build_pirate_barrel_b() -> None:
    _pirate_barrel("_b", 1)


def build_pirate_cannon() -> None:
    _pirate_cannon()


def build_pirate_cannon_b() -> None:
    _pirate_cannon("_b", 1)

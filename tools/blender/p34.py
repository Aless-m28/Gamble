"""
Phase 34 — Le Studio : plateau télévisé 3D (gradins, projecteurs, caméras, grand écran, pupitre).

  p34_gradins.glb    — gradins 3 rangs, 12 sièges velours, marches et rambardes courbes.
  p34_projecteur.glb — projecteur de studio : pied, étrier, boîtier à ailettes, lentille et volets.
  p34_camera.glb     — caméra de télévision : trépied à jambes courbes, corps, objectif, viseur, tally.
  p34_ecran.glb      — grand écran de plateau : cadre mouluré, dalle émissive, structure et consoles.
  p34_pupitre.glb    — pupitre du Grand Quiz : façade galbée, néon rose, pupitre incliné et buzzer.

Exportés dans public/models par build_all.py (CI). La scène 3D prend ces GLB
quand ils existent, avec un repli procédural détaillé sinon. Un seul matériau
par maillage pour rester dans le budget de draw calls.
"""

from __future__ import annotations

import math

import common as c


def _mats() -> None:
    c.material("P34Steel", "#2a2d36", metallic=0.9, roughness=0.34)
    c.material("P34Black", "#121218", metallic=0.35, roughness=0.42)
    c.material("P34Gold", "#e8c35e", metallic=1.0, roughness=0.24)
    c.material("P34Brass", "#b98a3a", metallic=1.0, roughness=0.32)
    c.material("P34Velvet", "#b01b46", roughness=0.92)
    c.material("P34VelvetDark", "#5e1424", roughness=0.9)
    c.material("P34Neon", "#ff4d8d", emission="#ff4d8d", strength=3.2, roughness=0.3)
    c.material("P34Screen", "#15305a", emission="#2f7bff", strength=1.5, roughness=0.2)
    c.material("P34Lens", "#fff0c4", emission="#ffd68a", strength=4.0, roughness=0.12)
    c.material("P34Red", "#ff2f45", emission="#ff2f45", strength=3.5, roughness=0.3)
    c.material("P34Wood", "#4b2f1c", roughness=0.62)
    c.material("P34Cream", "#e9e1d2", roughness=0.55)
    c.material("P34Cyan", "#5ad8ff", emission="#5ad8ff", strength=2.4, roughness=0.3)


def build_gradins() -> None:
    """Gradins 3 rangs : structure en escalier, 12 sièges velours, marches et rambardes."""
    c.reset()
    root = c.root("p34_gradins")
    _mats()
    # Structure en escalier : 3 rangs de 0,34 m, largeur 4,4 m, profondeur 3,2 m.
    for row in range(3):
        y = -1.0 + row * 1.0
        z_top = 0.34 + row * 0.34
        c.box(f"marche_{row}", (4.4, 1.0, z_top), "P34Black", loc=(0, y, z_top / 2), parent=root, bevel=0.04)
        c.box(f"nez_marche_{row}", (4.44, 0.08, 0.07), "P34Gold", loc=(0, y - 0.46, z_top - 0.02), parent=root, bevel=0.015)
        # Contremarche néon rose sous chaque rang.
        c.box(f"neon_{row}", (4.1, 0.03, 0.035), "P34Neon", loc=(0, y - 0.52, z_top - 0.16), parent=root)
        for seat in range(4):
            x = -1.62 + seat * 1.08
            # Assise et dossier galbés en velours, piètement doré.
            c.box(f"assise_{row}_{seat}", (0.82, 0.62, 0.13), "P34Velvet", loc=(x, y + 0.05, z_top + 0.3), parent=root, bevel=0.06, bevel_segments=2)
            c.box(f"dossier_{row}_{seat}", (0.82, 0.16, 0.56), "P34Velvet", loc=(x, y + 0.36, z_top + 0.62), parent=root, bevel=0.07, bevel_segments=2)
            c.torus(f"dossier_arc_{row}_{seat}", 0.34, 0.045, "P34Gold", loc=(x, y + 0.4, z_top + 0.86), rot=(math.radians(90), 0, 0), parent=root, major_segments=20, minor_segments=6)
            for sx in (-1, 1):
                c.cylinder(f"acc_{row}_{seat}_{sx}", 0.045, 0.055, 0.56, "P34VelvetDark", loc=(x + sx * 0.45, y + 0.08, z_top + 0.46), rot=(0, math.radians(90), 0), parent=root, segments=10)
                c.sphere(f"bout_acc_{row}_{seat}_{sx}", 0.065, "P34Gold", loc=(x + sx * 0.74, y + 0.08, z_top + 0.46), parent=root, segments=10, rings=6)
            c.sphere(f"clou_{row}_{seat}", 0.03, "P34Gold", loc=(x, y + 0.45, z_top + 0.76), parent=root, segments=8, rings=6)
        # Pourtour doré de l'estrade.
        c.box(f"liseré_{row}", (4.44, 0.05, 0.05), "P34Gold", loc=(0, y + 0.5, z_top - 0.05), parent=root)
    # Marches latérales à gauche et rambardes courbes (tubes de Bézier échantillonnés).
    for side in (-1, 1):
        sx = side * 2.55
        for step in range(5):
            c.box(f"escalier_{side}_{step}", (0.55, 0.42, 0.16 + step * 0.24), "P34Black", loc=(sx, -1.3 + step * 0.45, (0.16 + step * 0.24) / 2), parent=root, bevel=0.03)
        pts = []
        for k in range(11):
            t = k / 10
            pts.append((side * 2.86, -1.55 + t * 2.55, 0.95 + 0.62 * t + 0.28 * math.sin(t * math.pi)))
        c.tube(f"rambarde_{side}", pts, 0.035, "P34Gold", parent=root, segments=8)
        for k in (0, 5, 10):
            t = k / 10
            c.cylinder(f"poteau_{side}_{k}", 0.028, 0.032, 1.0 + 0.62 * t, "P34Steel", loc=(side * 2.86, -1.55 + t * 2.55, (1.0 + 0.62 * t) / 2), parent=root, segments=8)
    # Bandeau avant « PUBLIC » suggéré : trois losanges dorés et une barre néon.
    c.box("bandeau", (4.2, 0.08, 0.24), "P34Black", loc=(0, -1.56, 0.18), parent=root, bevel=0.02)
    c.box("bandeau_neon", (3.6, 0.035, 0.05), "P34Neon", loc=(0, -1.61, 0.18), parent=root)
    c.export("p34_gradins", "public/models", uv=False)


def build_projecteur() -> None:
    """Projecteur de studio : pied lesté, mât, étrier orientable, boîtier à ailettes, lentille, volets."""
    c.reset()
    root = c.root("p34_projecteur")
    _mats()
    # Pied circulaire lesté et mât télescopique.
    c.lathe("pied", [(0.0, 0.0), (0.42, 0.0), (0.44, 0.05), (0.3, 0.12), (0.16, 0.2), (0.08, 0.26), (0.0, 0.26)], "P34Steel", parent=root, segments=24)
    c.lathe("pied_or", [(0.44, 0.04), (0.46, 0.08), (0.4, 0.11)], "P34Gold", parent=root, segments=24)
    c.cylinder("mat_bas", 0.065, 0.075, 1.45, "P34Steel", loc=(0, 0, 0.98), parent=root, segments=14)
    c.cylinder("manchon", 0.09, 0.1, 0.2, "P34Brass", loc=(0, 0, 1.42), parent=root, segments=14)
    c.cylinder("mat_haut", 0.045, 0.055, 0.78, "P34Steel", loc=(0, 0, 2.12), parent=root, segments=12)
    c.sphere("poignee", 0.075, "P34Black", loc=(0, 0, 2.54), parent=root, segments=12, rings=8)
    # Étrier en U (tube courbe) et axe de bascule.
    yoke = []
    for k in range(15):
        a = math.pi * k / 14
        yoke.append((math.cos(a) * 0.34, 0, 2.28 + math.sin(a) * 0.3 - 0.3))
    c.tube("etrier", [(p[0], 0, 2.3 + (p[2] - 1.98)) for p in [((0.34 - 0.68 * k / 14), 0, 2.24 + 0.34 * math.sin(math.pi * k / 14)) for k in range(15)]], 0.032, "P34Brass", parent=root, segments=8)
    c.cylinder("axe", 0.04, 0.04, 0.86, "P34Gold", loc=(0, 0, 2.42), rot=(0, math.radians(90), 0), parent=root, segments=14)
    # Boîtier cylindrique incliné vers le bas, ailettes de refroidissement.
    tilt = math.radians(58)
    c.cylinder("boitier", 0.3, 0.34, 0.72, "P34Black", loc=(0, 0.16, 2.5), rot=(tilt, 0, 0), parent=root, segments=24)
    c.cylinder("bague_avant", 0.36, 0.38, 0.12, "P34Steel", loc=(0, 0.17 + 0.42 * math.sin(tilt), 2.5 + 0.42 * math.cos(tilt)), rot=(tilt, 0, 0), parent=root, segments=24)
    c.cylinder("bague_or", 0.4, 0.4, 0.045, "P34Gold", loc=(0, 0.17 + 0.49 * math.sin(tilt), 2.5 + 0.49 * math.cos(tilt)), rot=(tilt, 0, 0), parent=root, segments=24)
    c.sphere("lentille", 0.31, "P34Lens", loc=(0, 0.17 + 0.5 * math.sin(tilt), 2.5 + 0.5 * math.cos(tilt)), parent=root, segments=20, rings=12, scale=(1, 1, 0.45))
    for i in range(10):
        a = i * math.tau / 10
        c.box(f"ailette_{i}", (0.035, 0.34, 0.3), "P34Steel", loc=(math.cos(a) * 0.35, 0.16 + math.sin(a) * 0.35 * math.sin(tilt), 2.5 + math.sin(a) * 0.35 * math.cos(tilt)), parent=root, bevel=0.008)
    # Quatre volets (barn doors) autour de la lentille.
    for i in range(4):
        a = i * math.tau / 4 + math.pi / 4
        c.box(f"volet_{i}", (0.44, 0.03, 0.34), "P34Black", loc=(math.cos(a) * 0.48, 0.17 + 0.5 * math.sin(tilt) + math.sin(a) * 0.18, 2.5 + 0.5 * math.cos(tilt) + math.cos(a) * 0.18), rot=(tilt + math.cos(a) * 0.5, 0, math.sin(a) * 0.5), parent=root, bevel=0.01)
    # Câble souple en spirale et poignée arrière.
    c.tube("cable", [(0.12 * math.sin(t * 7), 0.12 * math.cos(t * 7) - 0.22, 0.3 + t * 1.9) for t in [k / 24 for k in range(25)]], 0.022, "P34Steel", parent=root, segments=6)
    c.tube("poignee_ar", [(-0.16, -0.22, 2.36), (-0.2, -0.46, 2.4), (0, -0.54, 2.46), (0.2, -0.46, 2.4), (0.16, -0.22, 2.36)], 0.03, "P34Black", parent=root, segments=8)
    c.sphere("temoin", 0.035, "P34Red", loc=(0, -0.18, 2.72), parent=root, segments=10, rings=6)
    c.export("p34_projecteur", "public/models", uv=False)


def build_camera() -> None:
    """Caméra de télévision : trépied à jambes courbes, colonne, corps, objectif, viseur et tally rouge."""
    c.reset()
    root = c.root("p34_camera")
    _mats()
    # Trépied : 3 jambes galbées (tubes) et chaussures antidérapantes.
    for i in range(3):
        a = i * math.tau / 3 + math.pi / 6
        pts = []
        for k in range(8):
            t = k / 7
            r = 0.86 * (1 - t) + 0.1 * t + 0.12 * math.sin(t * math.pi)
            pts.append((math.cos(a) * r, math.sin(a) * r, 1.0 - t * 0.94))
        c.tube(f"jambe_{i}", pts, 0.04, "P34Steel", parent=root, segments=8)
        c.cylinder(f"pied_{i}", 0.075, 0.085, 0.08, "P34Black", loc=(math.cos(a) * 0.86, math.sin(a) * 0.86, 0.04), parent=root, segments=12)
        c.sphere(f"rotule_{i}", 0.055, "P34Gold", loc=(math.cos(a) * 0.16, math.sin(a) * 0.16, 0.98), parent=root, segments=10, rings=6)
    c.cylinder("colonne", 0.06, 0.075, 0.9, "P34Steel", loc=(0, 0, 1.46), parent=root, segments=14)
    c.cylinder("colonne_or", 0.1, 0.1, 0.06, "P34Gold", loc=(0, 0, 1.1), parent=root, segments=16)
    # Tête orientable : plateau, corps bevelé, batterie, poignée.
    c.box("plateau", (0.72, 0.56, 0.12), "P34Black", loc=(0, 0, 1.96), parent=root, bevel=0.03)
    c.box("corps", (0.62, 0.46, 0.46), "P34Steel", loc=(0, 0.02, 2.24), parent=root, bevel=0.055, bevel_segments=2)
    c.box("bandeau_or", (0.64, 0.48, 0.05), "P34Gold", loc=(0, 0.02, 2.02), parent=root, bevel=0.015)
    c.box("batterie", (0.3, 0.2, 0.42), "P34Black", loc=(-0.38, -0.2, 2.2), parent=root, bevel=0.035)
    c.cylinder("poignee", 0.035, 0.035, 0.46, "P34Black", loc=(0, -0.08, 2.56), rot=(0, math.radians(90), 0), parent=root, segments=10)
    # Objectif : fût, bague dorée, pare-soleil, lentille émissive.
    c.cylinder("fut", 0.16, 0.19, 0.42, "P34Black", loc=(0, 0.48, 2.26), rot=(math.radians(90), 0, 0), parent=root, segments=20)
    c.cylinder("bague_fut", 0.2, 0.2, 0.05, "P34Gold", loc=(0, 0.66, 2.26), rot=(math.radians(90), 0, 0), parent=root, segments=20)
    c.cylinder("pare_soleil", 0.24, 0.28, 0.18, "P34Steel", loc=(0, 0.82, 2.26), rot=(math.radians(90), 0, 0), parent=root, segments=20)
    c.sphere("lentille", 0.17, "P34Lens", loc=(0, 0.9, 2.26), parent=root, segments=16, rings=10, scale=(1, 0.35, 1))
    # Viseur incliné et œilleton, tally rouge, retour vidéo.
    c.box("viseur", (0.26, 0.3, 0.2), "P34Black", loc=(0, -0.3, 2.5), rot=(math.radians(-18), 0, 0), parent=root, bevel=0.025)
    c.cylinder("oeilleton", 0.075, 0.09, 0.16, "P34Steel", loc=(0, -0.46, 2.6), rot=(math.radians(72), 0, 0), parent=root, segments=14)
    c.box("ecran_retour", (0.24, 0.03, 0.16), "P34Screen", loc=(0.3, -0.22, 2.3), rot=(0, 0, math.radians(-35)), parent=root, bevel=0.01)
    c.sphere("tally", 0.045, "P34Red", loc=(0, 0.25, 2.5), parent=root, segments=10, rings=6)
    # Bras de panoramique courbe avec poignée.
    c.tube("bras_pano", [(0.32, -0.12, 2.02), (0.6, -0.34, 2.05), (0.82, -0.58, 1.78), (0.86, -0.72, 1.5)], 0.032, "P34Steel", parent=root, segments=8)
    c.cylinder("poignee_pano", 0.05, 0.055, 0.3, "P34Black", loc=(0.87, -0.76, 1.36), rot=(math.radians(18), 0, 0), parent=root, segments=12)
    # Câble vidéo en boucle.
    c.tube("cable_video", [(0.25 * math.sin(t * 5) - 0.32, -0.25, 0.12 + t * 1.8) for t in [k / 20 for k in range(21)]], 0.022, "P34Black", parent=root, segments=6)
    c.export("p34_camera", "public/models", uv=False)


def build_ecran() -> None:
    """Grand écran de plateau : cadre mouluré or/noir, dalle émissive, structure et consoles lumineuses."""
    c.reset()
    root = c.root("p34_ecran")
    _mats()
    # Cadre extérieur mouluré (4 barres + passe-partout).
    c.box("cadre_haut", (7.4, 0.26, 0.26), "P34Black", loc=(0, 0, 2.12), parent=root, bevel=0.04)
    c.box("cadre_bas", (7.4, 0.3, 0.28), "P34Black", loc=(0, 0, -2.12), parent=root, bevel=0.04)
    c.box("cadre_gauche", (0.28, 0.26, 4.0), "P34Black", loc=(-3.56, 0, 0), parent=root, bevel=0.04)
    c.box("cadre_droit", (0.28, 0.26, 4.0), "P34Black", loc=(3.56, 0, 0), parent=root, bevel=0.04)
    c.box("liseré_or_haut", (7.44, 0.06, 0.06), "P34Gold", loc=(0, -0.14, 2.27), parent=root)
    c.box("liseré_or_bas", (7.44, 0.06, 0.06), "P34Gold", loc=(0, -0.14, -2.27), parent=root)
    c.box("liseré_or_g", (0.06, 0.06, 4.1), "P34Gold", loc=(-3.72, -0.14, 0), parent=root)
    c.box("liseré_or_d", (0.06, 0.06, 4.1), "P34Gold", loc=(3.72, -0.14, 0), parent=root)
    # Dalle émissive en léger relief avec bandes graphiques.
    c.box("dalle", (6.8, 0.08, 3.72), "P34Screen", loc=(0, -0.08, 0), parent=root, bevel=0.02)
    c.box("dalle_haut", (6.5, 0.025, 0.08), "P34Cyan", loc=(0, -0.14, 1.3), parent=root)
    c.box("dalle_bas", (6.5, 0.025, 0.08), "P34Neon", loc=(0, -0.14, -1.3), parent=root)
    for i in range(12):
        x = -2.75 + i * 0.5
        h = 0.24 + 0.38 * abs(math.sin(i * 1.3))
        c.box(f"barre_{i}", (0.22, 0.025, h), "P34Cyan" if i % 3 else "P34Neon", loc=(x, -0.15, -1.06 + h / 2), parent=root)
    # Console lumineuse sous l'écran et projecteurs de sol.
    c.box("console", (6.2, 0.4, 0.34), "P34Black", loc=(0, -0.3, -2.5), parent=root, bevel=0.05)
    c.box("console_or", (6.24, 0.42, 0.05), "P34Gold", loc=(0, -0.3, -2.34), parent=root)
    for i in range(14):
        x = -2.73 + i * 0.42
        c.sphere(f"led_{i}", 0.045, "P34Neon" if i % 2 else "P34Gold", loc=(x, -0.52, -2.5), parent=root, segments=8, rings=6)
    # Structure en treillis au-dessus et supports latéraux.
    for k in range(7):
        x = -3.0 + k
        c.tube(f"treillis_{k}", [(x, 0.12, 2.5), (x + 0.3, 0.12, 2.9), (x, 0.12, 3.3)], 0.035, "P34Steel", parent=root, segments=6)
    c.box("poutre", (7.0, 0.2, 0.2), "P34Steel", loc=(0, 0.12, 3.32), parent=root, bevel=0.03)
    for side in (-1, 1):
        c.box(f"support_{side}", (0.22, 0.3, 5.6), "P34Steel", loc=(side * 3.86, 0.1, -0.6), parent=root, bevel=0.04)
        c.sphere(f"feu_{side}", 0.11, "P34Red", loc=(side * 3.86, -0.1, 2.2), parent=root, segments=10, rings=6)
    c.export("p34_ecran", "public/models", uv=False)


def build_pupitre() -> None:
    """Pupitre du Grand Quiz : façade galbée, néon rose, pupitre incliné, buzzer, écran candidat et pieds dorés."""
    c.reset()
    root = c.root("p34_pupitre")
    _mats()
    # Socle et pieds dorés.
    c.box("socle", (2.9, 0.86, 0.12), "P34Black", loc=(0, 0, 0.06), parent=root, bevel=0.04)
    c.box("socle_or", (2.94, 0.9, 0.035), "P34Gold", loc=(0, 0, 0.14), parent=root)
    for sx in (-1, 1):
        c.lathe(f"pied_{sx}", [(0.0, 0.0), (0.08, 0.02), (0.12, 0.12), (0.08, 0.24), (0.14, 0.3), (0.0, 0.32)], "P34Gold", loc=(sx * 1.3, 0, 0), parent=root, segments=12)
    # Façade galbée : panneau central + ailes courbes (tubes et panneaux inclinés).
    c.box("façade", (2.5, 0.16, 0.82), "P34Black", loc=(0, -0.34, 0.62), parent=root, bevel=0.06, bevel_segments=2)
    c.box("façade_bois", (2.2, 0.06, 0.56), "P34Wood", loc=(0, -0.43, 0.62), parent=root, bevel=0.03)
    c.box("neon_bas", (2.56, 0.04, 0.045), "P34Neon", loc=(0, -0.36, 0.24), parent=root)
    c.box("neon_haut", (2.46, 0.04, 0.045), "P34Neon", loc=(0, -0.36, 1.02), parent=root)
    for side in (-1, 1):
        c.tube(f"aile_{side}", [(side * 1.25, -0.3, 0.24), (side * 1.46, -0.16, 0.56), (side * 1.46, -0.02, 0.9), (side * 1.25, 0.05, 1.04)], 0.07, "P34Black", parent=root, segments=10)
        c.tube(f"aile_or_{side}", [(side * 1.3, -0.36, 0.3), (side * 1.5, -0.2, 0.6), (side * 1.5, -0.04, 0.9)], 0.022, "P34Gold", parent=root, segments=8)
        c.box(f"losange_{side}", (0.3, 0.03, 0.3), "P34Gold", loc=(side * 0.82, -0.46, 0.64), rot=(0, math.radians(45), 0), parent=root, bevel=0.02)
    # Plan de travail incliné vers le candidat, liseré néon et pupitre.
    c.box("plan", (2.7, 0.72, 0.12), "P34Black", loc=(0, 0.02, 1.14), rot=(math.radians(-14), 0, 0), parent=root, bevel=0.04)
    c.box("plan_or", (2.74, 0.06, 0.05), "P34Gold", loc=(0, -0.36, 1.24), rot=(math.radians(-14), 0, 0), parent=root)
    c.box("plan_neon", (2.5, 0.035, 0.035), "P34Neon", loc=(0, -0.34, 1.2), rot=(math.radians(-14), 0, 0), parent=root)
    # Pupitre incliné, écran candidat, buzzer et cartes.
    c.box("pupitre", (0.82, 0.5, 0.1), "P34Wood", loc=(0, 0.06, 1.3), rot=(math.radians(-26), 0, 0), parent=root, bevel=0.035)
    c.box("pupitre_or", (0.86, 0.1, 0.06), "P34Gold", loc=(0, -0.14, 1.19), rot=(math.radians(-26), 0, 0), parent=root)
    c.box("ecran_candidat", (0.62, 0.03, 0.32), "P34Screen", loc=(0, 0.14, 1.46), rot=(math.radians(-58), 0, 0), parent=root, bevel=0.015)
    c.box("buzzer_base", (0.24, 0.24, 0.06), "P34Black", loc=(0, -0.1, 1.22), parent=root, bevel=0.02)
    c.cylinder("buzzer", 0.085, 0.075, 0.07, "P34Red", loc=(0, -0.1, 1.28), parent=root, segments=16)
    c.cylinder("buzzer_or", 0.1, 0.1, 0.025, "P34Gold", loc=(0, -0.1, 1.24), parent=root, segments=16)
    # Deux gobelets et trois cartes-réponses posées sur le plan.
    for sx in (-1, 1):
        c.lathe(f"gobelet_{sx}", [(0.0, 0.0), (0.055, 0.0), (0.07, 0.16), (0.06, 0.17), (0.045, 0.03), (0.0, 0.03)], "P34Cyan", loc=(sx * 0.86, 0.22, 1.21), rot=(math.radians(-14), 0, 0), parent=root, segments=14)
        c.box(f"carte_{sx}", (0.28, 0.02, 0.2), "P34Cream", loc=(sx * 0.86, -0.06, 1.19), rot=(math.radians(-14), 0, math.radians(sx * 14)), parent=root, bevel=0.01)
    c.box("carte_centre", (0.3, 0.02, 0.22), "P34Gold", loc=(0.48, -0.12, 1.17), rot=(math.radians(-14), 0, math.radians(-9)), parent=root, bevel=0.01)
    # Câble en spirale derrière le pupitre.
    c.tube("cable", [(0.14 * math.sin(t * 6), 0.45 + 0.08 * math.cos(t * 6), 0.14 + t * 0.9) for t in [k / 18 for k in range(19)]], 0.025, "P34Steel", parent=root, segments=6)
    c.export("p34_pupitre", "public/models", uv=False)


def build_all() -> None:
    build_gradins()
    build_projecteur()
    build_camera()
    build_ecran()
    build_pupitre()


if __name__ == "__main__":
    build_all()

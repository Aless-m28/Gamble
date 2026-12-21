"""
Phase 33 — Fin de la refonte graphique : pièces d'ornement pour toutes les salles.

  p33_lustre.glb    — lustre à trois étages : chaîne, couronnes galbées, bras
                      recourbés, bougies et gouttes de cristal.
  p33_colonne.glb   — colonne de marbre à fût cannelé, base moulurée et
                      chapiteau à feuilles de laiton.
  p33_fauteuil.glb  — fauteuil crapaud en velours, dossier galbé, accoudoirs
                      roulés et pieds Louis dorés.
  p33_banquette.glb — banquette de velours à dossier cannelé et pieds dorés.
  p33_chaise.glb    — chaise de table ronde : assise velours, dossier ovale
                      ajouré et piètement laiton.
  p33_applique.glb  — applique murale Art déco : platine, bras recourbé, tulipe
                      de verre chaude et pampille de cristal.
  p33_cadre.glb     — cadre doré mouluré à fronton, passe-partout et toile.
  p33_palmier.glb   — palmier en bac de marbre : tronc annelé courbé et palmes
                      arquées retombantes.
  p33_lanterne.glb  — lanterne suspendue en fer forgé : cage à volutes, verre
                      chaud et chaîne.

Exportés dans public/models par build_all.py (CI). La scène 3D prend ces GLB
quand ils existent, avec un repli procédural détaillé sinon. Un seul matériau
par maillage pour rester dans le budget de draw calls.
"""

from __future__ import annotations

import math

import common as c


def _mats() -> None:
    c.material("P33Gold", "#e8c35e", metallic=1.0, roughness=0.24)
    c.material("P33GoldBright", "#ffe39a", metallic=1.0, roughness=0.14)
    c.material("P33Marble", "#1a1720", metallic=0.18, roughness=0.24)
    c.material("P33MarbleLight", "#d8d1c4", metallic=0.05, roughness=0.28)
    c.material("P33Velvet", "#5e1424", roughness=0.92)
    c.material("P33VelvetGold", "#7a4416", roughness=0.86)
    c.material("P33Crystal", "#e8f2ff", roughness=0.05, metallic=0.1, alpha=0.72)
    c.material("P33Warm", "#ffe6b0", emission="#ffcc7a", strength=2.4, roughness=0.35)
    c.material("P33Iron", "#242830", metallic=0.85, roughness=0.36)
    c.material("P33Leaf", "#1f7a4a", roughness=0.74)
    c.material("P33LeafDark", "#155a3a", roughness=0.8)
    c.material("P33Canvas", "#5b3550", roughness=0.62, metallic=0.05)
    c.material("P33Wood", "#5a3418", roughness=0.68)


def _ring(parent: str, count: int, radius: float, z: float, mat: str, r: float = 0.05, phase: float = 0.0):
    """Petites sphères régulières autour d'un cercle (cristaux, perles)."""
    for i in range(count):
        a = (i / count) * math.tau + phase
        c.sphere(f"{parent}_perle_{i}", r, mat, loc=(math.cos(a) * radius, math.sin(a) * radius, z), parent=None, segments=8, rings=6)


def _scallop_arms(parent: str, count: int, r_in: float, r_out: float, z: float, mat: str, rise: float = 0.32, up: bool = True):
    """Bras recourbés (courbe de Bézier échantillonnée) d'une couronne vers l'extérieur."""
    for i in range(count):
        a = (i / count) * math.tau
        points = []
        for k in range(9):
            t = k / 8
            r = r_in + (r_out - r_in) * t
            zz = z + (rise * math.sin(t * math.pi) + (rise * 0.45 * t if up else -rise * 0.35 * t))
            points.append((math.cos(a) * r, math.sin(a) * r, zz))
        c.tube(f"{parent}_bras_{i}", points, 0.032, mat, segments=8)


def build_lustre() -> None:
    """Lustre trois étages : 3 couronnes, 18 bras, 18 bougies, 42 cristaux."""
    c.reset()
    root = c.root("p33_lustre")
    _mats()
    # Chaîne et plafonnier.
    c.lathe("chaine", [(0.0, 2.62), (0.16, 2.58), (0.12, 2.46), (0.07, 2.36), (0.07, 2.2), (0.16, 2.12), (0.16, 2.06), (0.06, 1.98), (0.0, 1.96)], "P33Gold", parent=root, segments=16)
    c.lathe("fleur", [(0.0, -0.08), (0.12, -0.06), (0.2, 0.0), (0.14, 0.08), (0.3, 0.14), (0.2, 0.2), (0.0, 0.2)], "P33GoldBright", parent=root, segments=20)
    # Étage 1 (haut) : petite couronne.
    for idx, (rad, zc, n, arm_count, arm_rise) in enumerate(((0.42, 1.86, 6, 6, 0.24), (0.78, 1.5, 6, 6, 0.3), (1.08, 1.1, 10, 10, 0.34))):
        c.torus(f"couronne_{idx}", rad, 0.045, "P33Gold", loc=(0, 0, zc), parent=root, major_segments=40, minor_segments=8)
        c.torus(f"couronne_bas_{idx}", rad * 0.94, 0.028, "P33GoldBright", loc=(0, 0, zc - 0.14), parent=root, major_segments=36, minor_segments=6)
        _scallop_arms(f"etage_{idx}", arm_count, rad * 0.2, rad, zc - 0.05, "P33Gold", rise=arm_rise)
        _ring(f"couronne_{idx}", arm_count * 2, rad * 0.97, zc - 0.22, "P33Crystal", r=0.045, phase=0.2)
        for i in range(n):
            a = (i / n) * math.tau + idx * 0.3
            x, y = math.cos(a) * rad, math.sin(a) * rad
            c.cylinder(f"bougie_{idx}_{i}", 0.034, 0.044, 0.2, "P33Warm", loc=(x, y, zc + 0.16), parent=root, segments=10)
            c.cylinder(f"manchon_{idx}_{i}", 0.06, 0.075, 0.06, "P33GoldBright", loc=(x, y, zc + 0.05), parent=root, segments=10)
            c.sphere(f"flamme_{idx}_{i}", 0.06, "P33Warm", loc=(x, y, zc + 0.32), parent=root, segments=10, rings=6, scale=(0.8, 0.8, 1.5))
            drop = c.sphere(f"goutte_{idx}_{i}", 0.07, "P33Crystal", loc=(x * 1.03, y * 1.03, zc - 0.36), parent=root, segments=8, rings=6, scale=(0.7, 0.7, 2.0))
            drop.rotation_euler = (0, 0, 0)
    # Axes verticaux galbés entre les étages et pointe basse.
    for k in range(3):
        a = k * math.tau / 3
        c.cylinder(f"tige_{k}", 0.03, 0.035, 0.82, "P33Gold", loc=(math.cos(a) * 0.3, math.sin(a) * 0.3, 1.5), parent=root, segments=8)
    c.lathe("pointe", [(0.0, 0.58), (0.1, 0.66), (0.16, 0.8), (0.1, 0.94), (0.0, 1.0)], "P33GoldBright", parent=root, segments=18)
    c.sphere("boule_basse", 0.12, "P33Crystal", loc=(0, 0, 0.5), parent=root, segments=12, rings=8, scale=(1, 1, 1.5))
    c.export("p33_lustre", "public/models", uv=False)


def build_colonne() -> None:
    """Colonne cannelée de 4,9 m : plinthe, tore, fût à 16 cannelures, chapiteau à feuilles."""
    c.reset()
    root = c.root("p33_colonne")
    _mats()
    c.box("plinthe", (1.02, 1.02, 0.22), "P33Marble", loc=(0, 0, 0.11), parent=root, bevel=0.03)
    c.box("plinthe_or", (1.06, 1.06, 0.045), "P33Gold", loc=(0, 0, 0.245), parent=root, bevel=0.015)
    c.lathe("base", [(0.54, 0.27), (0.6, 0.33), (0.56, 0.4), (0.48, 0.44), (0.5, 0.5), (0.44, 0.53)], "P33Gold", parent=root, segments=28)
    # Fût : profil légèrement galbé (entasis) et 16 cannelures dorées en relief.
    c.lathe("fut", [(0.42, 0.52), (0.43, 1.4), (0.4, 3.2), (0.35, 4.26), (0.32, 4.42)], "P33Marble", parent=root, segments=32)
    for i in range(16):
        a = (i / 16) * math.tau
        c.cylinder(f"cannelure_{i}", 0.024, 0.03, 3.7, "P33Gold", loc=(math.cos(a) * 0.405, math.sin(a) * 0.405, 2.42), parent=root, segments=6)
    c.torus("anneau_haut", 0.36, 0.04, "P33Gold", loc=(0, 0, 4.32), parent=root, major_segments=32, minor_segments=8)
    c.torus("anneau_bas", 0.46, 0.035, "P33Gold", loc=(0, 0, 0.58), parent=root, major_segments=32, minor_segments=8)
    # Chapiteau : corbeille, feuilles d'acanthe stylisées et tailloir.
    c.lathe("corbeille", [(0.32, 4.42), (0.46, 4.56), (0.62, 4.76), (0.68, 4.84)], "P33Gold", parent=root, segments=28)
    for i in range(8):
        a = (i / 8) * math.tau
        x, y = math.cos(a) * 0.48, math.sin(a) * 0.48
        leaf = c.sphere(f"feuille_{i}", 0.12, "P33GoldBright", loc=(math.cos(a) * 0.55, math.sin(a) * 0.55, 4.66), parent=root, segments=10, rings=6, scale=(0.55, 1.5, 0.9))
        leaf.rotation_euler = (0.25 * math.sin(a), 0.25 * math.cos(a), a + math.pi / 2)
        c.torus(f"volute_{i}", 0.07, 0.022, "P33GoldBright", loc=(x * 1.15, y * 1.15, 4.86), parent=root, major_segments=14, minor_segments=6)
    c.box("abaque", (1.16, 1.16, 0.14), "P33Gold", loc=(0, 0, 4.94), parent=root, bevel=0.03)
    c.box("abaque_fin", (1.24, 1.24, 0.04), "P33GoldBright", loc=(0, 0, 5.02), parent=root, bevel=0.012)
    c.export("p33_colonne", "public/models", uv=False)


def build_fauteuil() -> None:
    """Fauteuil crapaud : coque velours galbée, dossier mouluré, pieds Louis dorés."""
    c.reset()
    root = c.root("p33_fauteuil")
    _mats()
    # Assise galbée, dossier rond et accoudoirs enveloppants.
    c.box("assise", (0.86, 0.78, 0.2), "P33Velvet", loc=(0, 0, 0.44), parent=root, bevel=0.09, bevel_segments=2)
    c.sphere("coussin", 0.36, "P33Velvet", loc=(0, 0.02, 0.52), parent=root, segments=16, rings=8, scale=(1.18, 1.02, 0.34))
    c.box("dossier", (0.84, 0.18, 0.74), "P33Velvet", loc=(0, 0.34, 0.86), parent=root, bevel=0.085, bevel_segments=2)
    c.torus("dossier_galbe", 0.38, 0.055, "P33Velvet", loc=(0, 0.34, 0.95), rot=(math.radians(90), 0, 0), parent=root, major_segments=28, minor_segments=8)
    for sx in (-1, 1):
        c.cylinder(f"accoudoir_{sx}", 0.085, 0.1, 0.66, "P33Velvet", loc=(sx * 0.48, 0.02, 0.66), rot=(0, math.radians(90), 0), parent=root, segments=14)
        c.sphere(f"bout_{sx}", 0.11, "P33Gold", loc=(sx * 0.8, 0.02, 0.66), parent=root, segments=12, rings=8)
        # Pieds Louis cambrés (deux segments + bague).
        for sy in (-1, 1):
            c.lathe(f"pied_{sx}_{sy}", [(0.0, 0.0), (0.035, 0.02), (0.05, 0.12), (0.035, 0.26), (0.06, 0.34), (0.0, 0.36)], "P33Gold", loc=(sx * 0.36, sy * 0.3, 0), parent=root, segments=12)
        c.sphere(f"clou_{sx}_haut", 0.035, "P33GoldBright", loc=(sx * 0.44, 0.42, 1.06), parent=root, segments=8, rings=6)
    for i in range(7):
        x = -0.27 + i * 0.09
        c.sphere(f"clou_dossier_{i}", 0.025, "P33GoldBright", loc=(x, 0.44, 0.98 + abs(x) * 0.05), parent=root, segments=8, rings=6)
    c.export("p33_fauteuil", "public/models", uv=False)


def build_banquette() -> None:
    """Banquette 2,5 m : assise velours, dossier cannelé, accoudoirs et pieds dorés."""
    c.reset()
    root = c.root("p33_banquette")
    _mats()
    c.box("socle", (2.42, 0.86, 0.26), "P33Velvet", loc=(0, 0, 0.4), parent=root, bevel=0.08, bevel_segments=2)
    c.box("assise", (2.26, 0.72, 0.16), "P33Velvet", loc=(0, -0.02, 0.58), parent=root, bevel=0.07, bevel_segments=2)
    c.box("dossier", (2.42, 0.2, 0.74), "P33Velvet", loc=(0, 0.36, 0.86), parent=root, bevel=0.08, bevel_segments=2)
    c.torus("dossier_haut", 0.16, 0.05, "P33Gold", loc=(0, 0.36, 1.24), rot=(0, math.radians(90), 0), parent=root, major_segments=20, minor_segments=8, scale=None) if False else None
    # Dossier cannelé : 7 boudins verticaux.
    for i in range(7):
        x = -0.96 + i * 0.32
        c.cylinder(f"boudin_{i}", 0.12, 0.12, 0.68, "P33Velvet", loc=(x, 0.45, 0.9), parent=root, segments=12)
        c.sphere(f"bouton_{i}", 0.028, "P33GoldBright", loc=(x, 0.54, 1.1), parent=root, segments=8, rings=6)
    for sx in (-1, 1):
        c.cylinder(f"accoudoir_{sx}", 0.1, 0.11, 0.84, "P33Velvet", loc=(sx * 1.26, 0.02, 0.62), rot=(math.radians(90), 0, 0), parent=root, segments=14)
        c.sphere(f"bout_acc_{sx}", 0.115, "P33Gold", loc=(sx * 1.26, -0.42, 0.62), parent=root, segments=12, rings=8)
        for sy in (-1, 1):
            c.lathe(f"pied_{sx}_{sy}", [(0.0, 0.0), (0.04, 0.02), (0.055, 0.12), (0.04, 0.24), (0.065, 0.3), (0.0, 0.32)], "P33Gold", loc=(sx * 1.02, sy * 0.32, 0), parent=root, segments=12)
    # Liseré doré sous l'assise.
    c.box("liseré", (2.46, 0.9, 0.035), "P33Gold", loc=(0, 0, 0.27), parent=root, bevel=0.012)
    c.export("p33_banquette", "public/models", uv=False)


def build_chaise() -> None:
    """Chaise de table ronde : assise velours ronde, dossier ovale ajouré, piètement laiton."""
    c.reset()
    root = c.root("p33_chaise")
    _mats()
    c.lathe("assise", [(0.0, 0.46), (0.27, 0.46), (0.29, 0.5), (0.27, 0.56), (0.24, 0.59), (0.0, 0.6)], "P33Velvet", parent=root, segments=24)
    c.torus("ceinture", 0.3, 0.03, "P33Gold", loc=(0, 0, 0.48), parent=root, major_segments=28, minor_segments=8)
    c.torus("dossier_cadre", 0.3, 0.042, "P33Gold", loc=(0, 0.29, 0.96), rot=(math.radians(78), 0, 0), parent=root, major_segments=28, minor_segments=8)
    c.sphere("dossier_pad", 0.27, "P33Velvet", loc=(0, 0.3, 0.96), rot=(math.radians(78), 0, 0), parent=root, segments=16, rings=8, scale=(0.92, 0.92, 0.28))
    for sx in (-1, 1):
        c.cylinder(f"montant_{sx}", 0.025, 0.03, 0.36, "P33Gold", loc=(sx * 0.22, 0.27, 0.71), parent=root, segments=10)
        c.tube(f"pied_avant_{sx}", [(sx * 0.2, -0.18, 0.46), (sx * 0.22, -0.2, 0.24), (sx * 0.25, -0.22, 0.02)], 0.026, "P33Gold", segments=8)
        c.tube(f"pied_arriere_{sx}", [(sx * 0.2, 0.2, 0.46), (sx * 0.22, 0.24, 0.24), (sx * 0.26, 0.3, 0.02)], 0.026, "P33Gold", segments=8)
    c.torus("anneau_pieds", 0.25, 0.02, "P33GoldBright", loc=(0, 0.03, 0.18), parent=root, major_segments=24, minor_segments=6)
    c.export("p33_chaise", "public/models", uv=False)


def build_applique() -> None:
    """Applique murale : platine ovale, bras en col de cygne, tulipe chaude et pampille."""
    c.reset()
    root = c.root("p33_applique")
    _mats()
    c.box("platine", (0.2, 0.05, 0.46), "P33Gold", loc=(0, 0.025, 0), parent=root, bevel=0.035)
    c.sphere("cabochon_haut", 0.055, "P33GoldBright", loc=(0, 0.05, 0.18), parent=root, segments=10, rings=6)
    c.sphere("cabochon_bas", 0.045, "P33GoldBright", loc=(0, 0.05, -0.18), parent=root, segments=10, rings=6)
    c.tube("bras", [(0, 0.05, -0.08), (0, 0.18, -0.16), (0, 0.28, -0.04), (0, 0.3, 0.1)], 0.022, "P33Gold", segments=10)
    c.lathe("calice", [(0.0, 0.08), (0.06, 0.1), (0.11, 0.16), (0.075, 0.2), (0.0, 0.2)], "P33GoldBright", loc=(0, 0.3, 0), parent=root, segments=16)
    c.lathe("tulipe", [(0.0, 0.2), (0.08, 0.22), (0.16, 0.34), (0.19, 0.48), (0.16, 0.52), (0.0, 0.5)], "P33Warm", loc=(0, 0.3, 0), parent=root, segments=18)
    for i in range(5):
        a = (i / 5) * math.tau
        c.sphere(f"pampille_{i}", 0.032, "P33Crystal", loc=(math.cos(a) * 0.16, 0.3 + math.sin(a) * 0.16, 0.14), parent=root, segments=8, rings=6, scale=(0.8, 0.8, 1.8))
    c.sphere("pampille_centre", 0.04, "P33Crystal", loc=(0, 0.3, 0.05), parent=root, segments=8, rings=6, scale=(0.8, 0.8, 2.0))
    c.export("p33_applique", "public/models", uv=False)


def build_cadre() -> None:
    """Cadre doré mouluré 1,6 x 2,0 m : quatre moulures, fronton, toile et cartouche."""
    c.reset()
    root = c.root("p33_cadre")
    _mats()
    w, h = 1.6, 2.0
    # Toile au fond (côté mur, +Y), passe-partout clair, moulures extérieures et intérieures.
    c.box("toile", (w - 0.2, 0.04, h - 0.2), "P33Canvas", loc=(0, -0.02, 0), parent=root)
    for (cw, ch, cx, cz) in ((w, 0.15, 0, h / 2), (w, 0.15, 0, -h / 2), (0.15, h, -w / 2, 0), (0.15, h, w / 2, 0)):
        c.box(f"moulure_{cx}_{cz}", (cw, 0.12, ch), "P33Gold", loc=(cx, -0.07, cz), parent=root, bevel=0.025)
    for (cw, ch, cx, cz) in ((w - 0.28, 0.035, 0, h / 2 - 0.16), (w - 0.28, 0.035, 0, -h / 2 + 0.16), (0.035, h - 0.28, -w / 2 + 0.16, 0), (0.035, h - 0.28, w / 2 - 0.16, 0)):
        c.box(f"filet_{cx}_{cz}", (cw, 0.05, ch), "P33GoldBright", loc=(cx, -0.135, cz), parent=root, bevel=0.008)
    # Coins à rosace.
    for sx in (-1, 1):
        for sz in (-1, 1):
            c.sphere(f"rosace_{sx}_{sz}", 0.075, "P33GoldBright", loc=(sx * w / 2, -0.14, sz * h / 2), parent=root, segments=10, rings=6, scale=(1, 0.5, 1))
    # Fronton galbé et cartouche.
    c.lathe("cartouche", [(0.0, 0.0), (0.16, 0.02), (0.22, 0.08), (0.12, 0.14), (0.0, 0.16)], "P33GoldBright", loc=(0, -0.12, h / 2 + 0.06), rot=(math.radians(90), 0, 0), parent=root, segments=16)
    c.export("p33_cadre", "public/models", uv=False)


def build_palmier() -> None:
    """Palmier en bac de marbre : tronc annelé courbé, 8 palmes arquées, noix de coco."""
    c.reset()
    root = c.root("p33_palmier")
    _mats()
    c.lathe("bac", [(0.0, 0.0), (0.34, 0.0), (0.4, 0.06), (0.44, 0.46), (0.5, 0.52), (0.44, 0.58), (0.34, 0.56), (0.34, 0.46)], "P33MarbleLight", parent=root, segments=24)
    c.torus("bac_or", 0.45, 0.035, "P33Gold", loc=(0, 0, 0.54), parent=root, major_segments=28, minor_segments=8)
    c.cylinder("terre", 0.36, 0.36, 0.06, "P33Wood", loc=(0, 0, 0.5), parent=root, segments=20)
    # Tronc courbé : 14 anneaux qui montent en s'inclinant.
    for i in range(14):
        t = i / 13
        x = 0.34 * math.sin(t * 1.15)
        z = 0.52 + t * 2.7
        rad = 0.17 - t * 0.065
        c.cylinder(f"tronc_{i}", rad * 0.92, rad * 1.12, 0.24, "P33Wood" if i % 2 == 0 else "P33Gold" if i > 0 and i % 7 == 0 else "P33LeafDark", loc=(x, 0, z), parent=root, segments=12)
    top = (0.34 * math.sin(1.15), 0, 3.22)
    # 9 palmes arquées en tube aplati + folioles.
    for k in range(9):
        a = (k / 9) * math.tau + 0.2
        lean = 1.5 + (k % 2) * 0.35
        pts = []
        for s in range(8):
            t = s / 7
            r = 0.1 + t * lean
            zz = top[2] - 0.1 + math.sin(t * math.pi * 0.72) * 0.78 - t * t * 0.95
            pts.append((top[0] + math.cos(a) * r, math.sin(a) * r, zz))
        c.tube(f"palme_{k}", pts, 0.038, "P33Leaf" if k % 2 == 0 else "P33LeafDark", segments=8)
        # Folioles : petites lames trapézoïdales le long de la nervure, retombantes.
        for j, (px, py, pz) in enumerate(pts[1:]):
            for side in (-1, 1):
                ox = -math.sin(a) * side * 0.2
                oy = math.cos(a) * side * 0.2
                c.box(f"foliole_{k}_{j}_{side}", (0.52 - j * 0.035, 0.07, 0.025), "P33Leaf" if (j + side) % 2 == 0 else "P33LeafDark", loc=(px + ox * 0.8, py + oy * 0.8, pz - 0.07), rot=(0.35 * side, a + side * 0.5, -0.5 * side), parent=root, bevel=0.008)
    c.sphere("cocos_1", 0.1, "P33Wood", loc=(top[0] + 0.1, -0.08, top[2] - 0.08), parent=root, segments=10, rings=6)
    c.sphere("cocos_2", 0.09, "P33Wood", loc=(top[0] - 0.06, 0.1, top[2] - 0.1), parent=root, segments=10, rings=6)
    c.export("p33_palmier", "public/models", uv=False)


def build_lanterne() -> None:
    """Lanterne suspendue en fer forgé : cage à volutes, verre chaud, toit et chaîne."""
    c.reset()
    root = c.root("p33_lanterne")
    _mats()
    c.cylinder("chaine", 0.016, 0.016, 1.25, "P33Iron", loc=(0, 0, 1.25), parent=root, segments=8)
    for i in range(5):
        c.torus(f"maillon_{i}", 0.045, 0.012, "P33Iron", loc=(0, 0, 0.7 + i * 0.14), rot=(math.radians(90), i * 0.4, 0), parent=root, major_segments=12, minor_segments=5)
    c.lathe("toit", [(0.0, 0.62), (0.05, 0.6), (0.12, 0.52), (0.24, 0.36), (0.3, 0.3), (0.31, 0.26)], "P33Iron", parent=root, segments=8)
    c.lathe("couronne_toit", [(0.26, 0.27), (0.32, 0.26), (0.33, 0.22), (0.26, 0.24)], "P33Gold", parent=root, segments=16)
    c.lathe("verre", [(0.0, -0.26), (0.2, -0.24), (0.26, -0.06), (0.26, 0.14), (0.19, 0.24), (0.0, 0.26)], "P33Warm", loc=(0, 0, 0), parent=root, segments=10)
    # Cage : 6 montants et 2 cercles.
    for i in range(6):
        a = (i / 6) * math.tau
        pts = [(math.cos(a) * 0.27, math.sin(a) * 0.27, 0.22), (math.cos(a) * 0.31, math.sin(a) * 0.31, 0.0), (math.cos(a) * 0.27, math.sin(a) * 0.27, -0.2), (math.cos(a) * 0.15, math.sin(a) * 0.15, -0.32)]
        c.tube(f"montant_{i}", pts, 0.02, "P33Iron", segments=6)
    c.torus("cercle_haut", 0.3, 0.022, "P33Iron", loc=(0, 0, 0.15), parent=root, major_segments=18, minor_segments=6)
    c.torus("cercle_bas", 0.26, 0.022, "P33Iron", loc=(0, 0, -0.16), parent=root, major_segments=18, minor_segments=6)
    c.lathe("socle", [(0.0, -0.42), (0.05, -0.4), (0.12, -0.34), (0.2, -0.3), (0.22, -0.26)], "P33Iron", parent=root, segments=12)
    c.sphere("pointe", 0.05, "P33GoldBright", loc=(0, 0, -0.44), parent=root, segments=10, rings=6)
    for i in range(6):
        a = (i / 6) * math.tau + 0.5
        c.sphere(f"goutte_{i}", 0.03, "P33Crystal", loc=(math.cos(a) * 0.28, math.sin(a) * 0.28, -0.26), parent=root, segments=8, rings=6, scale=(0.8, 0.8, 1.8))
    c.export("p33_lanterne", "public/models", uv=False)


def build_all() -> None:
    build_lustre()
    build_colonne()
    build_fauteuil()
    build_banquette()
    build_chaise()
    build_applique()
    build_cadre()
    build_palmier()
    build_lanterne()


if __name__ == "__main__":
    build_all()

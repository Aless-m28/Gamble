"""
Phase 35 — Les Enchères : salle de vente aux enchères 3D.

  p35_estrade.glb  — estrade de commissaire-priseur galbée à 3 marches, tapis
                     velours cramoisi, rambardes courbes, pupitre incliné,
                     micro sur pied courbe et moulures dorées.
  p35_marteau.glb  — marteau de commissaire-priseur : manche en bois tourné à
                     bague dorée, tête cylindrique à cerclages or, bloc de son.
  p35_ecran.glb    — grand écran des lots : cadre mouluré noir/or, dalle
                     émissive bleu nuit/or, vignettes de lots en relief, bandeau
                     néon, console lumineuse, treillis et supports.
  p35_pupitre.glb  — pupitre d'enchérisseur : fauteuil velours sur socle doré,
                     tablette inclinée à petit écran, palette numérotée en
                     losange sur tige, accoudoirs et pieds courbes.
  p35_vitrine.glb  — vitrine de lot : socle en marbre noir mouluré, cloche de
                     verre, coussin velours, projecteur led et cerclage doré.

Exportés dans public/models par build_all.py (CI). La scène 3D prend ces GLB
quand ils existent, avec un repli procédural détaillé sinon. Un seul matériau
par maillage pour rester dans le budget de draw calls.
"""

from __future__ import annotations

import math

import common as c


def _mats() -> None:
    c.material("P35Gold", "#e8c35e", metallic=1.0, roughness=0.24)
    c.material("P35GoldBright", "#ffe39a", metallic=1.0, roughness=0.14)
    c.material("P35Brass", "#b98a3a", metallic=1.0, roughness=0.32)
    c.material("P35Black", "#141016", metallic=0.35, roughness=0.42)
    c.material("P35Wood", "#4b2a16", roughness=0.6)
    c.material("P35WoodDark", "#2e180d", roughness=0.68)
    c.material("P35Marble", "#1a1720", metallic=0.16, roughness=0.24)
    c.material("P35Velvet", "#8e1424", roughness=0.92)
    c.material("P35VelvetDark", "#5e0d1a", roughness=0.9)
    c.material("P35Cream", "#e9e1d2", roughness=0.55)
    c.material("P35Neon", "#ffb347", emission="#ffb347", strength=3.0, roughness=0.3)
    c.material("P35Screen", "#14213d", emission="#2a4c8f", strength=1.5, roughness=0.2)
    c.material("P35Lens", "#fff0c4", emission="#ffd68a", strength=4.0, roughness=0.12)
    c.material("P35Glass", "#cfe4ff", metallic=0.05, roughness=0.06, alpha=0.34, transmission=0.72)
    c.material("P35Red", "#ff3b4d", emission="#ff3b4d", strength=3.2, roughness=0.3)


def build_estrade() -> None:
    """Estrade de commissaire-priseur : 3 marches, tapis velours, rambardes courbes, pupitre et micro."""
    c.reset()
    root = c.root("p35_estrade")
    _mats()
    # Estrade en 3 degrés : 0,25 m chacun, largeur 5,2 m, profondeur 3,4 m.
    c.box("plateau", (4.8, 2.2, 0.25), "P35Black", loc=(0, 0.55, 0.625), parent=root, bevel=0.035)
    for i in range(3):
        top = 0.25 * (i + 1)
        depth = 0.42
        yy = -1.35 - i * 0.36 + 0.18
        c.box(f"marche_{i}", (5.2 - i * 0.12, depth, top), "P35Black", loc=(0, yy, top / 2), parent=root, bevel=0.03)
        c.box(f"nez_marche_{i}", (5.24 - i * 0.12, 0.07, 0.06), "P35Gold", loc=(0, yy - depth / 2 - 0.02, top - 0.02), parent=root, bevel=0.012)
        c.box(f"contremarche_{i}", (5.1 - i * 0.12, 0.03, 0.05), "P35Velvet", loc=(0, yy - depth / 2 - 0.012, top - 0.14), parent=root)
    # Tapis velours cramoisi sur le plateau, liseré d'or et franges.
    c.box("tapis", (3.7, 1.75, 0.03), "P35Velvet", loc=(0, 0.6, 0.765), parent=root, bevel=0.01)
    c.box("tapis_lisere_av", (3.76, 0.06, 0.035), "P35Gold", loc=(0, -0.3, 0.77), parent=root)
    c.box("tapis_lisere_ar", (3.76, 0.06, 0.035), "P35Gold", loc=(0, 1.5, 0.77), parent=root)
    for sx in (-1, 1):
        c.box(f"tapis_lisere_{sx}", (0.06, 1.8, 0.035), "P35Gold", loc=(sx * 1.86, 0.6, 0.77), parent=root)
        # Rampe latérale : montants et main courante en courbe (tube).
        for zz, xx in ((1.0, 2.46), (0.62, 2.46), (0.3, 2.46)):
            c.cylinder(f"rambarde_poteau_{sx}_{zz}", 0.035, 0.04, 0.95, "P35Brass", loc=(sx * xx, -0.75 + (zz - 0.3) * 1.2, zz + 0.35), parent=root, segments=10)
        pts = []
        for k in range(13):
            t = k / 12
            pts.append((sx * 2.46, -0.95 + t * 2.9, 1.34 + 0.16 * math.sin(t * math.pi)))
        c.tube(f"rambarde_main_{sx}", pts, 0.045, "P35Gold", parent=root, segments=10)
        c.sphere(f"rambarde_boule_{sx}", 0.08, "P35GoldBright", loc=(sx * 2.46, -0.95, 1.36), parent=root, segments=12, rings=8)
        # Colonne d'angle moulurée.
        c.lathe(f"colonne_{sx}", [(0.0, 0.0), (0.2, 0.0), (0.2, 0.08), (0.14, 0.14), (0.13, 0.7), (0.18, 0.76), (0.18, 0.84), (0.0, 0.84)], "P35Black", loc=(sx * 2.32, 1.42, 0.75), parent=root, segments=20)
        c.torus(f"colonne_anneau_{sx}", 0.17, 0.035, "P35Gold", loc=(sx * 2.32, 1.42, 1.05), parent=root, major_segments=24, minor_segments=8)
    # Pupitre de lecture incliné du commissaire-priseur.
    c.box("pupitre_socle", (1.3, 0.62, 0.62), "P35Wood", loc=(0, 0.72, 1.06), parent=root, bevel=0.04)
    c.box("pupitre_façade", (1.1, 0.06, 0.42), "P35VelvetDark", loc=(0, 0.42, 1.06), parent=root, bevel=0.025)
    c.box("pupitre_or", (1.36, 0.66, 0.05), "P35Gold", loc=(0, 0.72, 1.38), parent=root, bevel=0.015)
    c.box("pupitre_plan", (1.5, 0.78, 0.09), "P35WoodDark", loc=(0, 0.66, 1.5), rot=(math.radians(16), 0, 0), parent=root, bevel=0.035)
    c.box("pupitre_neon", (1.3, 0.04, 0.03), "P35Neon", loc=(0, 0.28, 1.42), parent=root)
    c.box("pupitre_bloc", (0.5, 0.34, 0.05), "P35Cream", loc=(-0.38, 0.6, 1.57), rot=(math.radians(16), 0, 0), parent=root, bevel=0.012)
    c.sphere("pupitre_tampon", 0.065, "P35Brass", loc=(0.42, 0.62, 1.58), parent=root, segments=12, rings=8)
    # Micro sur pied courbe.
    c.lathe("micro_socle", [(0.0, 0.0), (0.14, 0.0), (0.14, 0.04), (0.05, 0.09), (0.03, 0.14), (0.0, 0.14)], "P35Black", loc=(0.86, 0.86, 1.5), parent=root, segments=18)
    c.tube("micro_tige", [(0.86, 0.86, 1.6), (0.86, 0.84, 1.86), (0.82, 0.76, 2.02), (0.74, 0.68, 2.08)], 0.022, "P35Brass", parent=root, segments=8)
    c.cylinder("micro_tete", 0.055, 0.065, 0.16, "P35Black", loc=(0.72, 0.66, 2.11), rot=(math.radians(70), 0, math.radians(-25)), parent=root, segments=14)
    c.torus("micro_anneau", 0.062, 0.014, "P35Gold", loc=(0.745, 0.685, 2.045), rot=(math.radians(70), 0, math.radians(-25)), parent=root, major_segments=18, minor_segments=6)
    # Bandeau avant « VENTE » suggéré : trois losanges dorés et une barre néon.
    for i, x in enumerate((-0.9, -0.6, 0.6)):
        c.box(f"losange_{i}", (0.12, 0.03, 0.12), "P35Gold", loc=(x, -1.53, 0.19), rot=(0, 0, math.radians(45)), parent=root, bevel=0.012)
    c.box("bandeau", (3.2, 0.05, 0.14), "P35Black", loc=(0, -1.55, 0.12), parent=root, bevel=0.02)
    c.box("bandeau_neon", (2.8, 0.03, 0.04), "P35Neon", loc=(0, -1.585, 0.12), parent=root)
    c.export("p35_estrade", "public/models", uv=False)


def build_marteau() -> None:
    """Marteau de commissaire-priseur : manche en bois tourné, bague dorée, tête à cerclages, bloc de son."""
    c.reset()
    root = c.root("p35_marteau")
    _mats()
    # Manche tourné (lathe) : 0,46 m de haut, profil galbé, pommeau et bague.
    c.lathe(
        "manche",
        [(0.0, 0.0), (0.045, 0.0), (0.06, 0.02), (0.048, 0.045), (0.034, 0.08), (0.038, 0.2), (0.034, 0.34), (0.042, 0.42), (0.036, 0.46), (0.0, 0.46)],
        "P35Wood",
        parent=root,
        segments=20,
    )
    c.lathe("bague", [(0.036, 0.0), (0.05, 0.01), (0.05, 0.05), (0.036, 0.06)], "P35Gold", loc=(0, 0, 0.385), parent=root, segments=20)
    c.lathe("anneau_bas", [(0.05, 0.0), (0.064, 0.012), (0.064, 0.04), (0.05, 0.052)], "P35GoldBright", loc=(0, 0, 0.012), parent=root, segments=20)
    # Tête cylindrique couchée (axe X) avec cerclages or et faces bois.
    c.cylinder("tete", 0.085, 0.085, 0.3, "P35WoodDark", loc=(0, 0, 0.5), rot=(0, math.radians(90), 0), parent=root, segments=24, bevel=0.012)
    for sx in (-1, 1):
        c.cylinder(f"face_{sx}", 0.092, 0.07, 0.035, "P35Cream", loc=(sx * 0.15, 0, 0.5), rot=(0, math.radians(90 * sx), 0), parent=root, segments=20)
        c.torus(f"cerclage_{sx}", 0.088, 0.02, "P35Gold", loc=(sx * 0.105, 0, 0.5), rot=(0, math.radians(90), 0), parent=root, major_segments=24, minor_segments=8)
    c.torus("cerclage_centre", 0.09, 0.014, "P35Brass", loc=(0, 0, 0.5), rot=(0, math.radians(90), 0), parent=root, major_segments=22, minor_segments=6)
    c.sphere("clou", 0.028, "P35GoldBright", loc=(0, -0.086, 0.5), parent=root, segments=10, rings=6)
    # Bloc de son séparé, posé à côté (disque de bois à cerclage doré).
    c.lathe(
        "sound_block",
        [(0.0, 0.0), (0.17, 0.0), (0.18, 0.015), (0.17, 0.03), (0.15, 0.05), (0.13, 0.06), (0.0, 0.06)],
        "P35WoodDark",
        loc=(0.34, 0.06, 0.0),
        parent=root,
        segments=24,
    )
    c.torus("sound_block_or", 0.155, 0.018, "P35Gold", loc=(0.34, 0.06, 0.06), parent=root, major_segments=26, minor_segments=8)
    c.cylinder("sound_block_tige", 0.035, 0.04, 0.022, "P35Velvet", loc=(0.34, 0.06, 0.07), parent=root, segments=16)
    c.export("p35_marteau", "public/models", uv=False)


def build_ecran() -> None:
    """Grand écran des lots : cadre mouluré noir/or, dalle émissive, vignettes en relief, console et treillis."""
    c.reset()
    root = c.root("p35_ecran")
    _mats()
    # Cadre extérieur mouluré (6,8 m de large, 3,8 m de haut).
    c.box("cadre_haut", (7.0, 0.26, 0.26), "P35Black", loc=(0, 0, 2.0), parent=root, bevel=0.04)
    c.box("cadre_bas", (7.0, 0.3, 0.28), "P35Black", loc=(0, 0, -2.0), parent=root, bevel=0.04)
    c.box("cadre_gauche", (0.28, 0.26, 3.76), "P35Black", loc=(-3.36, 0, 0), parent=root, bevel=0.04)
    c.box("cadre_droit", (0.28, 0.26, 3.76), "P35Black", loc=(3.36, 0, 0), parent=root, bevel=0.04)
    for nm, loc, size in (
        ("liseré_or_haut", (0, -0.14, 2.14), (7.05, 0.06, 0.06)),
        ("liseré_or_bas", (0, -0.14, -2.14), (7.05, 0.06, 0.06)),
        ("liseré_or_g", (-3.5, -0.14, 0), (0.06, 0.06, 3.86)),
        ("liseré_or_d", (3.5, -0.14, 0), (0.06, 0.06, 3.86)),
    ):
        c.box(nm, size, "P35Gold", loc=loc, parent=root)
    # Dalle émissive bleu nuit et bandeaux or/néon.
    c.box("dalle", (6.4, 0.08, 3.5), "P35Screen", loc=(0, -0.08, 0), parent=root, bevel=0.02)
    c.box("dalle_haut", (6.1, 0.025, 0.07), "P35GoldBright", loc=(0, -0.14, 1.22), parent=root)
    c.box("dalle_bas", (6.1, 0.025, 0.07), "P35Neon", loc=(0, -0.14, -1.22), parent=root)
    # Trois vignettes de lots en relief (cadre or + cartouche clair).
    for i in range(3):
        x = -2.0 + i * 2.0
        c.box(f"vignette_cadre_{i}", (1.5, 0.045, 1.3), "P35Gold", loc=(x, -0.14, 0.12), parent=root, bevel=0.02)
        c.box(f"vignette_{i}", (1.34, 0.04, 1.14), "P35Cream", loc=(x, -0.165, 0.12), parent=root, bevel=0.015)
        c.box(f"vignette_pied_{i}", (0.9, 0.05, 0.16), "P35Black", loc=(x, -0.17, -0.28), parent=root, bevel=0.012)
        c.box(f"vignette_or_{i}", (0.9, 0.045, 0.05), "P35Neon", loc=(x, -0.19, -0.65), parent=root)
    # Bandeau néon supérieur en petites barres rythmées.
    for i in range(11):
        x = -2.6 + i * 0.52
        h = 0.16 + 0.14 * abs(math.sin(i * 1.1))
        c.box(f"barre_{i}", (0.22, 0.03, h), "P35Neon" if i % 2 else "P35GoldBright", loc=(x, -0.15, 1.42), parent=root)
    # Console lumineuse sous l'écran et projecteurs de sol.
    c.box("console", (6.0, 0.4, 0.34), "P35Black", loc=(0, -0.3, -2.34), parent=root, bevel=0.05)
    c.box("console_or", (6.04, 0.42, 0.05), "P35Gold", loc=(0, -0.3, -2.18), parent=root)
    for i in range(14):
        x = -2.63 + i * 0.405
        c.sphere(f"led_{i}", 0.042, "P35Neon" if i % 2 else "P35Gold", loc=(x, -0.5, -2.34), parent=root, segments=8, rings=6)
    # Structure en treillis au-dessus et supports latéraux.
    for k in range(7):
        x = -2.85 + k * 0.95
        c.tube(f"treillis_{k}", [(x, 0.12, 2.36), (x + 0.28, 0.12, 2.72), (x, 0.12, 3.08)], 0.035, "P35Brass", parent=root, segments=6)
    c.box("poutre", (6.6, 0.2, 0.2), "P35Brass", loc=(0, 0.12, 3.1), parent=root, bevel=0.03)
    for side in (-1, 1):
        c.box(f"support_{side}", (0.22, 0.3, 5.2), "P35Black", loc=(side * 3.62, 0.1, -0.5), parent=root, bevel=0.04)
        c.sphere(f"feu_{side}", 0.1, "P35Red", loc=(side * 3.62, -0.1, 2.06), parent=root, segments=10, rings=6)
    c.export("p35_ecran", "public/models", uv=False)


def build_pupitre() -> None:
    """Pupitre d'enchérisseur : fauteuil velours sur socle doré, tablette à écran, palette losange sur tige."""
    c.reset()
    root = c.root("p35_pupitre")
    _mats()
    # Socle et pieds courbes dorés.
    c.box("socle", (1.1, 0.9, 0.1), "P35Marble", loc=(0, 0, 0.05), parent=root, bevel=0.03)
    c.box("socle_or", (1.14, 0.94, 0.035), "P35Gold", loc=(0, 0, 0.125), parent=root)
    for sx in (-1, 1):
        c.tube(f"pied_{sx}", [(sx * 0.42, -0.32, 0.1), (sx * 0.5, -0.28, 0.4), (sx * 0.44, -0.18, 0.68), (sx * 0.38, -0.12, 0.78)], 0.04, "P35Gold", parent=root, segments=8)
        c.tube(f"accoudoir_{sx}", [(sx * 0.44, -0.2, 0.74), (sx * 0.62, -0.12, 0.86), (sx * 0.64, 0.18, 0.9), (sx * 0.5, 0.36, 0.82)], 0.045, "P35Wood", parent=root, segments=8)
        c.sphere(f"accoudoir_bout_{sx}", 0.07, "P35Gold", loc=(sx * 0.44, -0.2, 0.76), parent=root, segments=10, rings=6)
        c.tube(f"dossier_arc_{sx}", [(sx * 0.38, 0.34, 0.72), (sx * 0.42, 0.46, 1.02), (sx * 0.28, 0.52, 1.28), (sx * 0.04, 0.54, 1.36)], 0.05, "P35Gold", parent=root, segments=8)
    # Assise et dossier galbés en velours.
    c.box("assise", (0.82, 0.76, 0.16), "P35Velvet", loc=(0, 0.02, 0.74), parent=root, bevel=0.06, bevel_segments=2)
    c.box("dossier", (0.86, 0.16, 0.76), "P35Velvet", loc=(0, 0.44, 1.08), rot=(math.radians(-8), 0, 0), parent=root, bevel=0.07, bevel_segments=2)
    c.torus("dossier_galon", 0.34, 0.028, "P35Gold", loc=(0, 0.5, 1.32), rot=(math.radians(80), 0, 0), parent=root, major_segments=22, minor_segments=6)
    c.sphere("bouton_dossier", 0.04, "P35GoldBright", loc=(0, 0.36, 1.12), parent=root, segments=10, rings=6)
    # Tablette inclinée devant le siège avec petit écran émissif.
    c.box("tablette_socle", (0.5, 0.3, 0.5), "P35WoodDark", loc=(0, -0.34, 0.42), parent=root, bevel=0.03)
    c.box("tablette", (0.95, 0.5, 0.08), "P35Wood", loc=(0, -0.36, 0.78), rot=(math.radians(22), 0, 0), parent=root, bevel=0.03)
    c.box("tablette_or", (0.98, 0.06, 0.05), "P35Gold", loc=(0, -0.58, 0.7), rot=(math.radians(22), 0, 0), parent=root)
    c.box("tablette_ecran_cadre", (0.52, 0.38, 0.04), "P35Black", loc=(0, -0.34, 0.86), rot=(math.radians(22), 0, 0), parent=root, bevel=0.015)
    c.box("tablette_ecran", (0.44, 0.3, 0.03), "P35Screen", loc=(0, -0.36, 0.875), rot=(math.radians(22), 0, 0), parent=root)
    c.box("tablette_bouton", (0.14, 0.1, 0.035), "P35Red", loc=(0.33, -0.5, 0.74), rot=(math.radians(22), 0, 0), parent=root, bevel=0.01)
    # Palette numérotée : losange clair sur tige dorée, posée contre l'accoudoir.
    c.cylinder("palette_tige", 0.02, 0.022, 0.72, "P35Brass", loc=(0.64, 0.28, 0.95), rot=(math.radians(-12), 0, 0), parent=root, segments=10)
    c.box("palette", (0.34, 0.05, 0.34), "P35Cream", loc=(0.66, 0.34, 1.36), rot=(0, 0, math.radians(45)), parent=root, bevel=0.025, bevel_segments=2)
    c.box("palette_or", (0.4, 0.035, 0.4), "P35Gold", loc=(0.66, 0.36, 1.36), rot=(0, 0, math.radians(45)), parent=root, bevel=0.02)
    c.box("palette_chiffre", (0.2, 0.03, 0.06), "P35Black", loc=(0.66, 0.31, 1.36), rot=(0, 0, math.radians(45)), parent=root)
    c.export("p35_pupitre", "public/models", uv=False)


def build_vitrine() -> None:
    """Vitrine de lot : socle marbre noir mouluré, cloche de verre, coussin velours, projecteur led et cerclage or."""
    c.reset()
    root = c.root("p35_vitrine")
    _mats()
    # Socle en marbre noir mouluré (1,5 × 1,5 m, hauteur 1,1 m).
    c.lathe("socle_bas", [(0.0, 0.0), (0.82, 0.0), (0.86, 0.04), (0.86, 0.1), (0.76, 0.16), (0.72, 0.2), (0.0, 0.2)], "P35Marble", parent=root, segments=4)
    c.box("socle", (1.24, 1.24, 0.72), "P35Marble", loc=(0, 0, 0.56), parent=root, bevel=0.03)
    c.box("socle_panneau_av", (0.86, 0.04, 0.4), "P35VelvetDark", loc=(0, -0.62, 0.56), parent=root, bevel=0.02)
    c.box("socle_panneau_or", (0.9, 0.035, 0.06), "P35Gold", loc=(0, -0.64, 0.68), parent=root)
    c.box("socle_cadre_or_bas", (1.3, 1.3, 0.06), "P35Gold", loc=(0, 0, 0.24), parent=root, bevel=0.015)
    c.box("plateau", (1.46, 1.46, 0.14), "P35Black", loc=(0, 0, 1.0), parent=root, bevel=0.035)
    c.box("plateau_or", (1.5, 1.5, 0.045), "P35Gold", loc=(0, 0, 1.085), parent=root)
    for sx in (-1, 1):
        c.torus(f"coin_{sx}", 0.06, 0.018, "P35GoldBright", loc=(sx * 0.7, -0.72, 1.1), parent=root, major_segments=18, minor_segments=6)
    # Coussin de velours et petit lot présenté dessus.
    c.box("coussin", (0.82, 0.82, 0.12), "P35Velvet", loc=(0, 0, 1.17), parent=root, bevel=0.06, bevel_segments=2)
    c.torus("coussin_galon", 0.36, 0.025, "P35Gold", loc=(0, 0, 1.24), parent=root, major_segments=26, minor_segments=6)
    c.lathe("lot", [(0.0, 0.0), (0.16, 0.0), (0.2, 0.06), (0.14, 0.14), (0.06, 0.18), (0.08, 0.24), (0.0, 0.28)], "P35GoldBright", loc=(0, 0, 1.25), parent=root, segments=20)
    c.sphere("lot_gemme", 0.08, "P35Cream", loc=(0, 0, 1.55), parent=root, segments=14, rings=10)
    # Cloche de verre (cylindre évasé) et armature dorée.
    c.lathe(
        "cloche",
        [(0.0, 0.0), (0.62, 0.0), (0.62, 0.72), (0.56, 0.94), (0.4, 1.08), (0.16, 1.14), (0.0, 1.15)],
        "P35Glass",
        loc=(0, 0, 1.04),
        parent=root,
        segments=28,
        smooth=True,
    )
    c.torus("cloche_bas", 0.62, 0.035, "P35Gold", loc=(0, 0, 1.06), parent=root, major_segments=30, minor_segments=8)
    c.torus("cloche_haut", 0.4, 0.028, "P35Gold", loc=(0, 0, 2.06), parent=root, major_segments=26, minor_segments=6)
    c.lathe("cloche_bouton", [(0.0, 0.0), (0.06, 0.0), (0.1, 0.05), (0.07, 0.12), (0.0, 0.14)], "P35GoldBright", loc=(0, 0, 2.19), parent=root, segments=16)
    # Arceaux verticaux dorés autour de la cloche.
    for i in range(4):
        a = i * math.tau / 4 + math.pi / 4
        pts = []
        for k in range(11):
            t = k / 10
            r = 0.64 - 0.24 * t * t
            pts.append((math.cos(a) * r, math.sin(a) * r, 1.07 + t * 1.02))
        c.tube(f"arceau_{i}", pts, 0.018, "P35Brass", parent=root, segments=6)
    # Petit projecteur led sur bras courbe au-dessus de la vitrine.
    c.tube("bras_led", [(0, 0.62, 1.08), (0, 0.78, 1.7), (0, 0.62, 2.18), (0, 0.3, 2.26)], 0.028, "P35Brass", parent=root, segments=8)
    c.cylinder("projecteur_led", 0.1, 0.13, 0.2, "P35Black", loc=(0, 0.18, 2.26), rot=(math.radians(62), 0, 0), parent=root, segments=16)
    c.torus("projecteur_bague", 0.12, 0.022, "P35Gold", loc=(0, 0.13, 2.2), rot=(math.radians(62), 0, 0), parent=root, major_segments=18, minor_segments=6)
    c.sphere("projecteur_lentille", 0.085, "P35Lens", loc=(0, 0.11, 2.17), parent=root, segments=14, rings=8, scale=(1, 0.4, 1))
    c.export("p35_vitrine", "public/models", uv=False)


def build_all() -> None:
    build_estrade()
    build_marteau()
    build_ecran()
    build_pupitre()
    build_vitrine()


if __name__ == "__main__":
    build_all()

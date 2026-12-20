"""
Phase 31 — La Banque Royale du hall : comptoir et banquier créés avec Blender.

  banque_comptoir.glb — guichet en marbre noir et laiton doré (3,4 m de large,
                        0,95 m de haut) avec vitre, grille dorée, plateau,
                        caisse enregistreuse lumineuse et enseigne « BANQUE ».
  banquier.glb        — banquier stylisé (costume vert impérial, gilet et
                        nœud papillon dorés, lunettes rondes), debout derrière
                        le comptoir.

Exportés dans public/models par build_all.py (CI). La scène 3D utilise ces GLB
quand ils existent, avec un repli procédural sinon. Un seul matériau par
maillage pour rester léger (budget draw calls).
"""

from __future__ import annotations

import math

import common as c


def _mats() -> None:
    c.material("BankMarble", "#141018", roughness=0.28, metallic=0.15)
    c.material("BankGold", "#e6c15c", roughness=0.25, metallic=0.95)
    c.material("BankGlow", "#ffd98a", emission="#ffcf6a", strength=2.2, roughness=0.35)
    c.material("BankWood", "#3a2116", roughness=0.55, metallic=0.05)
    c.material("BankGlass", "#bfe3d8", roughness=0.08, metallic=0.0, alpha=0.24)
    c.material("BankScreen", "#123f3a", emission="#3ddc97", strength=0.9, roughness=0.4)


def build_counter() -> None:
    c.reset()
    root = c.root("banque_comptoir")
    _mats()
    # Socle en marbre (un seul pavé) et plateau en bois verni.
    c.box("socle", (3.4, 0.9, 0.92), "BankMarble", loc=(0, 0, 0.46), parent=root, bevel=0.03)
    c.box("plateau", (3.6, 1.04, 0.1), "BankWood", loc=(0, 0, 0.99), parent=root, bevel=0.025)
    c.box("liseré", (3.62, 1.06, 0.035), "BankGold", loc=(0, 0, 0.93), parent=root, bevel=0.01)
    # Lignes dorées verticales sur la façade avant (côté joueurs, -Y en Blender).
    for i in range(5):
        x = -1.3 + i * 0.65
        c.box(f"facade_{i}", (0.05, 0.03, 0.74), "BankGold", loc=(x, -0.465, 0.5), parent=root, bevel=0.008)
    # Vitre de guichet et grille dorée au-dessus du plateau.
    for sx in (-1, 1):
        c.cylinder(f"montant_{sx}", 0.04, 0.04, 1.15, "BankGold", loc=(sx * 1.55, -0.34, 1.56), parent=root, segments=12)
    c.box("vitre", (3.0, 0.03, 0.86), "BankGlass", loc=(0, -0.34, 1.5), parent=root)
    for i in range(7):
        x = -1.2 + i * 0.4
        c.box(f"barreau_{i}", (0.025, 0.025, 0.86), "BankGold", loc=(x, -0.36, 1.5), parent=root)
    c.box("traverse", (3.1, 0.04, 0.05), "BankGold", loc=(0, -0.36, 1.94), parent=root, bevel=0.01)
    # Enseigne néon « BANQUE » et bandeau lumineux.
    c.text_mesh("enseigne", "BANQUE", "BankGold", 0.3, loc=(0, -0.385, 2.18), rot=(math.radians(90), 0, 0), parent=root, extrude=0.02)
    c.box("bandeau", (3.2, 0.08, 0.1), "BankGlow", loc=(0, -0.36, 2.42), parent=root, bevel=0.02)
    # Caisse enregistreuse : écran incliné + clavier + tiroir.
    c.box("caisse", (0.62, 0.46, 0.18), "BankMarble", loc=(0.95, 0.05, 1.13), parent=root, bevel=0.02)
    c.box("ecran", (0.5, 0.05, 0.34), "BankScreen", loc=(0.95, 0.02, 1.46), rot=(-0.25, 0, 0), parent=root, bevel=0.01)
    for r in range(2):
        for k in range(4):
            c.box(f"touche_{r}_{k}", (0.07, 0.05, 0.025), "BankGold", loc=(0.72 + k * 0.12, -0.12, 1.24 + r * 0.06), parent=root, bevel=0.006)
    # Piles de jetons dorés et plaque de marque sur le plateau.
    for i, x in enumerate((-1.1, -0.82, -0.54)):
        c.cylinder(f"jetons_{i}", 0.09, 0.09, 0.16 + i * 0.04, "BankGold", loc=(x, 0.05, 1.16 + i * 0.02), parent=root, segments=14)
    c.box("plaque", (0.7, 0.04, 0.28), "BankGold", loc=(0, -0.5, 0.62), parent=root, bevel=0.015)
    c.box("plaque_fond", (0.6, 0.05, 0.2), "BankMarble", loc=(0, -0.52, 0.62), parent=root, bevel=0.008)
    c.export("banque_comptoir", "public/models", uv=False)


def _figure() -> None:
    c.material("Suit", "#103a2e", metallic=0.08, roughness=0.6)
    c.material("Vest", "#d4a53a", metallic=0.35, roughness=0.4)
    c.material("Skin", "#e7b891", roughness=0.65)
    c.material("Hair", "#2a211a", roughness=0.8)
    c.material("Shirt", "#f7f2e6", roughness=0.55)
    c.material("Shoe", "#0d0c0e", metallic=0.2, roughness=0.35)
    c.material("Gold", "#e7b64a", metallic=1.0, roughness=0.22)
    c.material("Tie", "#0d2a22", roughness=0.5)


def build_banker() -> None:
    c.reset()
    root = c.root("banquier")
    _figure()
    # Jambes et chaussures.
    for sx in (-1, 1):
        c.lathe(f"jambe_{sx}", [(0.0, 0.0), (0.085, 0.0), (0.09, 0.5), (0.1, 0.9), (0.0, 0.9)], "Suit", loc=(sx * 0.11, 0, 0), parent=root, segments=12)
        c.sphere(f"chaussure_{sx}", 0.09, "Shoe", loc=(sx * 0.11, -0.05, 0.05), parent=root, segments=12, rings=8, scale=(0.85, 1.7, 0.6))
    # Veste, gilet doré et chemise.
    c.lathe("veste", [(0.0, 0.9), (0.21, 0.9), (0.24, 1.15), (0.26, 1.38), (0.16, 1.46), (0.0, 1.44)], "Suit", parent=root, segments=18)
    c.lathe("gilet", [(0.0, 0.94), (0.17, 0.95), (0.18, 1.28), (0.13, 1.4), (0.0, 1.4)], "Vest", parent=root, segments=16, scale=(1.0, 0.62, 1.0))
    c.prism("chemise", [(-0.07, 0.0), (0.07, 0.0), (0.0, 0.2)], 0.02, "Shirt", loc=(0, -0.15, 1.25), rot=(math.pi / 2, 0, 0), parent=root)
    for sx in (-1, 1):
        c.sphere(f"noeud_{sx}", 0.035, "Tie", loc=(sx * 0.045, -0.17, 1.43), parent=root, segments=10, rings=6, scale=(1.2, 0.5, 0.7))
        c.cylinder(f"bras_{sx}", 0.07, 0.06, 0.68, "Suit", loc=(sx * 0.3, 0, 1.12), rot=(0.25, 0, sx * -0.22), parent=root, segments=12)
        c.sphere(f"main_{sx}", 0.06, "Skin", loc=(sx * 0.36, -0.09, 0.79), parent=root, segments=10, rings=8)
    # Tête : visage, yeux, nez, cheveux, lunettes rondes dorées, moustache.
    c.cylinder("cou", 0.055, 0.06, 0.12, "Skin", loc=(0, 0, 1.48), parent=root, segments=12)
    c.sphere("tete", 0.12, "Skin", loc=(0, 0, 1.64), parent=root, segments=18, rings=12, scale=(0.92, 1.0, 1.08))
    c.sphere("cheveux", 0.126, "Hair", loc=(0, 0.02, 1.68), parent=root, segments=16, rings=10, scale=(0.98, 1.0, 0.9))
    c.sphere("nez", 0.024, "Skin", loc=(0, -0.115, 1.63), parent=root, segments=10, rings=6, scale=(0.8, 1.1, 1.2))
    c.box("moustache", (0.08, 0.02, 0.018), "Hair", loc=(0, -0.108, 1.585), parent=root, bevel=0.008)
    for sx in (-1, 1):
        c.sphere(f"oeil_{sx}", 0.014, "Tie", loc=(sx * 0.045, -0.108, 1.66), parent=root, segments=8, rings=6)
        c.torus(f"lunette_{sx}", 0.038, 0.007, "Gold", loc=(sx * 0.048, -0.112, 1.66), rot=(math.pi / 2, 0, 0), parent=root, major_segments=14, minor_segments=4)
    c.box("pont_lunettes", (0.03, 0.012, 0.01), "Gold", loc=(0, -0.116, 1.66), parent=root)
    c.export("banquier", "public/models", uv=False)


def build_all() -> None:
    build_counter()
    build_banker()


if __name__ == "__main__":
    build_all()

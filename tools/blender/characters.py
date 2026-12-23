"""
Personnages du Royale Casino fabriqués avec Blender : clients (patron.glb) et
croupiers (croupier.glb). Modèles stylisés mais soignés (mains, visage, veste,
gilet, chemise, cravate ou nœud papillon, chapeau), animés par parties :

  Torso, Head, ArmL, ArmR, LegL, LegR

Chaque partie est un nœud dont l'origine est l'articulation (épaule, hanche,
cou) : le jeu les fait pivoter pour marcher, saluer ou s'asseoir. Les
matériaux portent des noms fixes (Suit, Vest, Skin, Hair, Shirt, Shoe, Gold,
Hat, Tie) que le jeu teinte selon la palette du personnage.
"""

from __future__ import annotations

import math

import common as c


def _mats():
    # Étape 4 : matériaux PBR réalistes (grain de peau, trame de smoking, cheveux,
    # vernis des chaussures et laiton brossé) avec cartes de normales générées par textures.py.
    c.material("Suit", "#1c2333", metallic=0.04, roughness=0.82, tex_normal="fabric_normal", normal_strength=0.9)
    c.material("Vest", "#b3141f", metallic=0.06, roughness=0.62, coat=0.15, tex_normal="fabric_normal", normal_strength=0.8)
    c.material("Skin", "#e7b891", metallic=0.0, roughness=0.52, coat=0.12, tex_normal="skin_normal", normal_strength=0.55)
    c.material("Hair", "#241a14", metallic=0.0, roughness=0.62, tex_normal="hair_normal", normal_strength=1.1)
    c.material("Shirt", "#f4f1ea", metallic=0.0, roughness=0.7, tex_normal="fabric_normal", normal_strength=0.6)
    c.material("Shoe", "#0d0c0e", metallic=0.15, roughness=0.22, coat=0.85, tex_normal="fabric_normal", normal_strength=0.25)
    c.material("Gold", "#e7b64a", metallic=1.0, roughness=0.18)
    c.material("Hat", "#15121a", metallic=0.04, roughness=0.7, tex_normal="fabric_normal", normal_strength=0.7)
    c.material("Tie", "#7a0f1e", metallic=0.05, roughness=0.55, tex_normal="fabric_normal", normal_strength=0.7)


def _leg(root, side: int, name: str):
    hip = c.root(name)
    hip.parent = root
    hip.location = (side * 0.11, 0.0, 0.92)
    # Jambe de pantalon fuselée avec pli et revers.
    c.lathe(
        f"pantalon_{name}",
        [(0.0, -0.84), (0.07, -0.84), (0.075, -0.82), (0.082, -0.45), (0.092, -0.1), (0.09, 0.02), (0.0, 0.02)],
        "Suit",
        parent=hip,
        segments=18,
        subsurf=1,
    )
    c.box(f"pli_{name}", (0.012, 0.02, 0.7), "Vest", loc=(0, 0.082, -0.42), parent=hip, bevel=0.006)
    c.torus(f"revers_{name}", 0.074, 0.014, "Vest", loc=(0, 0, -0.8), parent=hip, major_segments=16, minor_segments=6)
    # Chaussure vernie : dessus bombé, semelle et talon.
    c.sphere(f"chaussure_{name}", 0.085, "Shoe", loc=(0, -0.05, -0.86), parent=hip, segments=18, rings=10, scale=(0.85, 1.7, 0.62))
    c.box(f"semelle_{name}", (0.13, 0.3, 0.035), "Shoe", loc=(0, -0.05, -0.905), parent=hip, bevel=0.012)
    c.box(f"talon_{name}", (0.11, 0.08, 0.04), "Shoe", loc=(0, 0.07, -0.91), parent=hip, bevel=0.01)
    return hip


def _arm(root, side: int, name: str):
    shoulder = c.root(name)
    shoulder.parent = root
    shoulder.location = (side * 0.255, 0.0, 1.4)
    # Manche, épaule rembourrée, poignet de chemise et main.
    c.sphere(f"epaule_{name}", 0.1, "Suit", loc=(side * -0.01, 0, -0.02), parent=shoulder, segments=16, rings=10)
    c.lathe(
        f"manche_{name}",
        [(0.0, -0.56), (0.055, -0.56), (0.058, -0.52), (0.068, -0.3), (0.085, -0.08), (0.07, 0.04), (0.0, 0.04)],
        "Suit",
        parent=shoulder,
        segments=16,
        subsurf=1,
    )
    c.cylinder(f"poignet_{name}", 0.052, 0.056, 0.045, "Shirt", loc=(0, 0, -0.575), parent=shoulder, segments=14)
    c.sphere(f"paume_{name}", 0.05, "Skin", loc=(0, 0.005, -0.65), parent=shoulder, segments=14, rings=10, scale=(0.85, 1.05, 1.25))
    for k in range(4):
        a = (k - 1.5) * 0.24
        c.cylinder(f"doigt_{name}_{k}", 0.014, 0.012, 0.085, "Skin", loc=(math.sin(a) * 0.045, 0.01, -0.71 - abs(k - 1.5) * -0.006), rot=(0.12, a * 0.6, 0), parent=shoulder, segments=8)
    c.cylinder(f"pouce_{name}", 0.016, 0.014, 0.07, "Skin", loc=(-side * 0.055, 0.03, -0.65), rot=(0.5, side * 0.7, 0), parent=shoulder, segments=8)
    return shoulder


def _head(root, dealer: bool):
    head = c.root("Head")
    head.parent = root
    head.location = (0.0, 0.0, 1.47)
    # Cou et col de chemise.
    c.cylinder("cou", 0.052, 0.06, 0.12, "Skin", loc=(0, 0, 0.04), parent=head, segments=16)
    c.torus("col", 0.06, 0.022, "Shirt", loc=(0, 0, 0.02), parent=head, major_segments=18, minor_segments=8)
    # Crâne, mâchoire, pommettes et oreilles.
    c.sphere("crane", 0.118, "Skin", loc=(0, 0.0, 0.18), parent=head, segments=24, rings=16, scale=(0.92, 1.0, 1.08))
    c.sphere("visage", 0.1, "Skin", loc=(0, -0.02, 0.155), parent=head, segments=20, rings=14, scale=(0.86, 0.95, 1.0))
    c.sphere("menton", 0.05, "Skin", loc=(0, -0.03, 0.105), parent=head, segments=14, rings=10, scale=(1.1, 0.9, 0.8))
    for sx in (-1, 1):
        c.sphere("oreille", 0.028, "Skin", loc=(sx * 0.108, 0.0, 0.17), parent=head, segments=10, rings=8, scale=(0.5, 0.8, 1.2))
        c.sphere("oeil_blanc", 0.019, "Shirt", loc=(sx * 0.042, -0.098, 0.192), parent=head, segments=12, rings=8, scale=(1.1, 0.6, 0.9))
        c.sphere("iris", 0.011, "Hair", loc=(sx * 0.042, -0.112, 0.192), parent=head, segments=10, rings=8, scale=(1, 0.5, 1))
        c.box("sourcil", (0.04, 0.012, 0.008), "Hair", loc=(sx * 0.044, -0.106, 0.215), rot=(0, 0, -sx * 0.18), parent=head, bevel=0.004)
    c.sphere("nez", 0.022, "Skin", loc=(0, -0.112, 0.168), parent=head, segments=12, rings=10, scale=(0.8, 1.1, 1.25))
    c.box("bouche", (0.05, 0.012, 0.01), "Tie", loc=(0, -0.106, 0.122), parent=head, bevel=0.004)
    # Chevelure : calotte, mèches et pattes.
    c.sphere("chevelure", 0.128, "Hair", loc=(0, 0.018, 0.205), parent=head, segments=22, rings=14, scale=(0.98, 1.0, 0.98))
    c.sphere("meche", 0.05, "Hair", loc=(0.04, -0.09, 0.27), parent=head, segments=14, rings=10, scale=(1.3, 0.7, 0.6), rot=(0, 0, 0.4))
    for sx in (-1, 1):
        c.box("patte", (0.02, 0.05, 0.07), "Hair", loc=(sx * 0.11, -0.01, 0.16), parent=head, bevel=0.008)
    if dealer:
        # Visière de croupier en cellule dorée.
        c.lathe("visiere", [(0.125, 0.0), (0.135, -0.012), (0.13, -0.03), (0.0, 0.0)], "Gold", loc=(0, -0.03, 0.2), rot=(-0.35, 0, 0), parent=head, segments=22)
    else:
        # Fedora de gentleman : bord large, calotte creusée, ruban contrasté.
        c.cylinder("chapeau_bord", 0.23, 0.24, 0.022, "Hat", loc=(0, 0.0, 0.272), parent=head, segments=32, bevel=0.008, bevel_segments=2)
        c.lathe("chapeau_calotte", [(0.145, 0.28), (0.15, 0.32), (0.13, 0.37), (0.07, 0.39), (0.0, 0.36)], "Hat", loc=(0, 0.01, 0), parent=head, segments=24, subsurf=1)
        c.torus("chapeau_ruban", 0.146, 0.02, "Vest", loc=(0, 0.01, 0.3), parent=head, major_segments=26, minor_segments=8)
    return head


def build(dealer: bool) -> None:
    c.reset()
    name = "croupier" if dealer else "patron"
    root = c.root(name)
    _mats()

    # ---- Jambes.
    for side, label in ((-1, "LegL"), (1, "LegR")):
        _leg(root, side, label)

    # ---- Torse : bassin, veste cintrée, gilet, chemise, cravate ou nœud papillon.
    torso = c.root("Torso")
    torso.parent = root
    torso.location = (0.0, 0.0, 0.92)
    c.sphere("bassin", 0.18, "Suit", loc=(0, 0, 0.02), parent=torso, segments=22, rings=12, scale=(1.1, 0.72, 0.72))
    c.lathe(
        "veste",
        [(0.0, 0.04), (0.18, 0.04), (0.185, 0.14), (0.205, 0.3), (0.235, 0.46), (0.245, 0.52), (0.14, 0.56), (0.0, 0.54)],
        "Suit",
        parent=torso,
        segments=24,
        subsurf=1,
    )
    # Gilet coloré / plastron.
    c.lathe(
        "gilet",
        [(0.0, 0.05), (0.155, 0.06), (0.16, 0.16), (0.172, 0.32), (0.175, 0.46), (0.13, 0.5), (0.0, 0.5)],
        "Vest",
        parent=torso,
        segments=22,
        subsurf=1,
        scale=(1.0, 0.62, 1.0),
    )
    # Chemise en V (devant) et revers de veste.
    c.prism("chemise", [(-0.075, 0.3), (0.075, 0.3), (0.0, 0.55)], 0.02, "Shirt", loc=(0, -0.148, 0), rot=(math.pi / 2, 0, 0), parent=torso, bevel=0.004)
    for sx in (-1, 1):
        c.box("revers", (0.07, 0.03, 0.3), "Suit", loc=(sx * 0.1, -0.165, 0.4), rot=(-0.05, sx * -0.22, sx * 0.32), parent=torso, bevel=0.012)
        c.box("revers_or", (0.014, 0.02, 0.26), "Gold", loc=(sx * 0.13, -0.176, 0.39), rot=(-0.05, sx * -0.22, sx * 0.32), parent=torso, bevel=0.005)
        c.sphere("bouton_veste", 0.018, "Gold", loc=(sx * 0.055, -0.178, 0.2), parent=torso, segments=10, rings=8)
    # Cravate ou nœud papillon.
    if dealer:
        for sx in (-1, 1):
            c.sphere("noeud", 0.034, "Tie", loc=(sx * 0.042, -0.165, 0.505), parent=torso, segments=12, rings=8, scale=(1.2, 0.5, 0.7))
        c.sphere("noeud_centre", 0.02, "Tie", loc=(0, -0.17, 0.505), parent=torso, segments=10, rings=8)
        # Badge doré de croupier.
        c.cylinder("badge", 0.03, 0.03, 0.012, "Gold", loc=(-0.11, -0.166, 0.36), rot=(math.pi / 2, 0, 0), parent=torso, segments=16, bevel=0.004)
    else:
        c.prism("cravate", [(-0.03, 0.0), (0.03, 0.0), (0.042, -0.3), (0.0, -0.36), (-0.042, -0.3)], 0.018, "Tie", loc=(0, -0.168, 0.46), rot=(math.pi / 2, 0, 0), parent=torso, bevel=0.005)
        c.box("noeud", (0.07, 0.03, 0.055), "Tie", loc=(0, -0.168, 0.505), parent=torso, bevel=0.015)
        # Mouchoir de poche doré.
        c.box("mouchoir", (0.07, 0.02, 0.035), "Vest", loc=(0.15, -0.16, 0.44), parent=torso, bevel=0.008)
    # Épaules.
    for sx in (-1, 1):
        c.sphere("epaulette", 0.095, "Suit", loc=(sx * 0.24, -0.0, 0.48), parent=torso, segments=16, rings=10, scale=(1.0, 0.9, 0.8))

    # ---- Bras et tête.
    for side, label in ((-1, "ArmL"), (1, "ArmR")):
        _arm(root, side, label)
    _head(root, dealer)

    # Un maillage par partie animée (moins de nœuds et de draw calls dans le jeu).
    for part in root.children:
        if part.type == "EMPTY":
            c.join_children(part, f"{part.name}_mesh")

    c.export(name, "public/models", uv=True)


def build_all():
    build(False)
    build(True)

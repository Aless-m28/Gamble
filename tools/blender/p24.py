"""
Phase 24 — Les gens du casino : six visiteurs stylisés mais crédibles.

Chaque visiteur est un personnage complet (silhouette, vêtements en plusieurs
pièces, mains avec doigts, tête avec visage simple : yeux, sourcils, nez,
bouche, oreilles, coiffure) exporté en GLB :

  visiteur_1.glb … visiteur_6.glb

Variantes de tenue et de couleurs :
  1. Gentilhomme en costume bleu nuit et fedora doré.
  2. Femme en robe bordeaux et châle clair, chignon.
  3. Visiteur décontracté, veste verte et casquette.
  4. Femme en tailleur ivoire et jupe, cheveux longs.
  5. Homme en gilet pourpre, chemise et nœud papillon, casquette plate.
  6. Femme en tenue de soirée noire et étole dorée, chignon haut.

Comme les autres personnages (characters.py), les parties animées sont des
nœuds dont l'origine est l'articulation : Torso, Head, ArmL, ArmR, LegL, LegR.
Les matériaux portent les noms fixes Suit, Vest, Skin, Hair, Shirt, Shoe, Gold,
Hat, Tie pour être teintés par le jeu selon la palette.
"""

from __future__ import annotations

import inspect
import math

import common as c


# ============================================================ BASSE DENSITE
_POLY_CAPS = {
    "box": {"bevel_segments": 1},
    "cylinder": {"segments": 10, "bevel_segments": 1},
    "sphere": {"segments": 8, "rings": 6},
    "torus": {"major_segments": 14, "minor_segments": 4},
    "lathe": {"segments": 12},
    "tube": {"segments": 4},
    "prism": {"bevel_segments": 1},
}


def _capped(name: str):
    orig = getattr(c, name)
    sig = inspect.signature(orig)

    def wrapped(*args, **kwargs):
        bound = sig.bind_partial(*args, **kwargs)
        for key, cap in _POLY_CAPS[name].items():
            if key not in sig.parameters:
                continue
            if key not in bound.arguments:
                default = sig.parameters[key].default
                if isinstance(default, int) and default > cap:
                    bound.arguments[key] = cap
            elif bound.arguments[key] is not None and bound.arguments[key] > cap:
                bound.arguments[key] = cap
        return orig(*bound.args, **bound.kwargs)

    return wrapped


class _LowPoly:
    def __enter__(self):
        self.saved = {name: getattr(c, name) for name in _POLY_CAPS}
        for name in _POLY_CAPS:
            setattr(c, name, _capped(name))
        return self

    def __exit__(self, *exc):
        for name, fn in self.saved.items():
            setattr(c, name, fn)
        return False


VARIANTS = [
    {
        "name": "visiteur_1",
        "suit": "#1c2a4a",
        "vest": "#c9a13a",
        "shirt": "#f2eee2",
        "hair": "#2a1c14",
        "skin": "#e7b891",
        "shoe": "#101014",
        "tie": "#8a1f2b",
        "hat": "#1b2030",
        "outfit": "suit",
        "hat_style": "fedora",
        "hair_style": "short",
    },
    {
        "name": "visiteur_2",
        "suit": "#5a1626",
        "vest": "#e9d8b8",
        "shirt": "#f6efe2",
        "hair": "#2c1810",
        "skin": "#d8a47c",
        "shoe": "#1a1012",
        "tie": "#d4a53a",
        "hat": "#e9d8b8",
        "outfit": "dress",
        "hat_style": "none",
        "hair_style": "bun",
    },
    {
        "name": "visiteur_3",
        "suit": "#1f4a3a",
        "vest": "#e8dcc0",
        "shirt": "#d9dde2",
        "hair": "#1b1410",
        "skin": "#8d5a3b",
        "shoe": "#e8e4da",
        "tie": "#b8862b",
        "hat": "#22352c",
        "outfit": "casual",
        "hat_style": "cap",
        "hair_style": "short",
    },
    {
        "name": "visiteur_4",
        "suit": "#ddd3be",
        "vest": "#7a2b3a",
        "shirt": "#fffaf0",
        "hair": "#8a5a2c",
        "skin": "#f0c9a4",
        "shoe": "#3a2218",
        "tie": "#7a2b3a",
        "hat": "#7a2b3a",
        "outfit": "tailored",
        "hat_style": "none",
        "hair_style": "long",
    },
    {
        "name": "visiteur_5",
        "suit": "#3a2440",
        "vest": "#7a2f4a",
        "shirt": "#f4f1ea",
        "hair": "#6a6660",
        "skin": "#e0b28e",
        "shoe": "#161214",
        "tie": "#c9a13a",
        "hat": "#3a2440",
        "outfit": "suit",
        "hat_style": "flatcap",
        "hair_style": "short",
    },
    {
        "name": "visiteur_6",
        "suit": "#14141c",
        "vest": "#d4a53a",
        "shirt": "#f4efe4",
        "hair": "#120e0c",
        "skin": "#9a6244",
        "shoe": "#0d0c0e",
        "tie": "#d4a53a",
        "hat": "#d4a53a",
        "outfit": "evening",
        "hat_style": "none",
        "hair_style": "bun",
    },
]


def _mats(v: dict) -> None:
    c.material("Suit", v["suit"], metallic=0.06, roughness=0.68)
    c.material("Vest", v["vest"], metallic=0.12, roughness=0.5)
    c.material("Skin", v["skin"], metallic=0.0, roughness=0.65)
    c.material("Hair", v["hair"], metallic=0.0, roughness=0.8)
    c.material("Shirt", v["shirt"], metallic=0.0, roughness=0.6)
    c.material("Shoe", v["shoe"], metallic=0.2, roughness=0.35, coat=0.5)
    c.material("Gold", "#e7b64a", metallic=1.0, roughness=0.22)
    c.material("Hat", v["hat"], metallic=0.05, roughness=0.6)
    c.material("Tie", v["tie"], metallic=0.08, roughness=0.48)


def _leg(root, side: int, name: str, v: dict) -> None:
    hip = c.root(name)
    hip.parent = root
    hip.location = (side * 0.105, 0.0, 0.92)
    skirt = v["outfit"] in ("dress", "tailored", "evening")
    mat = "Skin" if skirt and v["outfit"] in ("dress", "evening") else "Suit"
    c.lathe(
        f"jambe_{name}",
        [(0.0, -0.84), (0.062, -0.84), (0.068, -0.8), (0.078, -0.45), (0.088, -0.1), (0.085, 0.02), (0.0, 0.02)],
        mat,
        parent=hip,
        segments=12,
    )
    c.sphere(f"chaussure_{name}", 0.078, "Shoe", loc=(0, -0.05, -0.85), parent=hip, segments=12, rings=8, scale=(0.82, 1.65, 0.6))
    c.box(f"semelle_{name}", (0.12, 0.28, 0.032), "Shoe", loc=(0, -0.05, -0.895), parent=hip, bevel=0.01)


def _arm(root, side: int, name: str, v: dict) -> None:
    shoulder = c.root(name)
    shoulder.parent = root
    shoulder.location = (side * 0.245, 0.0, 1.38)
    # Manche / bras nu selon la tenue.
    bare = v["outfit"] in ("dress", "evening")
    sleeve_mat = "Skin" if bare else "Suit"
    c.sphere(f"epaule_{name}", 0.092, sleeve_mat, loc=(side * -0.01, 0, -0.02), parent=shoulder, segments=12, rings=8)
    if bare:
        # Bras nu avec un court col couvrant l'épaule.
        c.sphere(f"manchette_{name}", 0.096, "Suit", loc=(side * -0.005, 0, 0.0), parent=shoulder, segments=12, rings=8, scale=(1.0, 0.7, 0.65))
    c.lathe(
        f"manche_{name}",
        [(0.0, -0.54), (0.05, -0.54), (0.052, -0.5), (0.062, -0.3), (0.078, -0.08), (0.065, 0.04), (0.0, 0.04)],
        sleeve_mat,
        parent=shoulder,
        segments=12,
    )
    if not bare:
        c.cylinder(f"poignet_{name}", 0.048, 0.052, 0.04, "Shirt", loc=(0, 0, -0.555), parent=shoulder, segments=10)
    # Main : paume, quatre doigts et pouce.
    c.sphere(f"paume_{name}", 0.047, "Skin", loc=(0, 0.005, -0.63), parent=shoulder, segments=10, rings=8, scale=(0.85, 1.05, 1.22))
    for k in range(4):
        a = (k - 1.5) * 0.22
        c.cylinder(
            f"doigt_{name}_{k}",
            0.013,
            0.011,
            0.075,
            "Skin",
            loc=(math.sin(a) * 0.04, 0.012, -0.685 + abs(k - 1.5) * 0.004),
            rot=(0.14, a * 0.55, 0),
            parent=shoulder,
            segments=8,
        )
    c.cylinder(f"pouce_{name}", 0.015, 0.013, 0.062, "Skin", loc=(-side * 0.05, 0.03, -0.63), rot=(0.5, side * 0.7, 0), parent=shoulder, segments=8)


def _head(root, v: dict) -> None:
    head = c.root("Head")
    head.parent = root
    head.location = (0.0, 0.0, 1.46)
    c.cylinder("cou", 0.048, 0.055, 0.11, "Skin", loc=(0, 0, 0.04), parent=head, segments=10)
    c.torus("col", 0.055, 0.02, "Shirt", loc=(0, 0, 0.02), parent=head, major_segments=14, minor_segments=4)
    # Crâne, visage, mâchoire, oreilles.
    c.sphere("crane", 0.114, "Skin", loc=(0, 0.0, 0.18), parent=head, segments=16, rings=10, scale=(0.92, 1.0, 1.06))
    c.sphere("visage", 0.096, "Skin", loc=(0, -0.02, 0.152), parent=head, segments=14, rings=10, scale=(0.86, 0.95, 1.0))
    c.sphere("menton", 0.046, "Skin", loc=(0, -0.03, 0.102), parent=head, segments=10, rings=8, scale=(1.08, 0.9, 0.8))
    for sx in (-1, 1):
        c.sphere("oreille", 0.026, "Skin", loc=(sx * 0.104, 0.0, 0.168), parent=head, segments=8, rings=6, scale=(0.5, 0.8, 1.2))
        c.sphere("oeil_blanc", 0.018, "Shirt", loc=(sx * 0.04, -0.096, 0.19), parent=head, segments=8, rings=6, scale=(1.1, 0.6, 0.9))
        c.sphere("iris", 0.0105, "Hair", loc=(sx * 0.04, -0.109, 0.19), parent=head, segments=8, rings=6, scale=(1, 0.5, 1))
        c.box("sourcil", (0.038, 0.011, 0.008), "Hair", loc=(sx * 0.042, -0.104, 0.212), rot=(0, 0, -sx * 0.18), parent=head, bevel=0.003)
    c.sphere("nez", 0.021, "Skin", loc=(0, -0.11, 0.166), parent=head, segments=8, rings=6, scale=(0.8, 1.1, 1.22))
    c.box("bouche", (0.048, 0.011, 0.010), "Tie", loc=(0, -0.104, 0.12), parent=head, bevel=0.003)

    style = v["hair_style"]
    if style == "short":
        c.sphere("chevelure", 0.122, "Hair", loc=(0, 0.018, 0.202), parent=head, segments=14, rings=8, scale=(0.98, 1.0, 0.96))
        c.sphere("meche", 0.046, "Hair", loc=(0.035, -0.086, 0.262), parent=head, segments=10, rings=6, scale=(1.25, 0.68, 0.55), rot=(0, 0, 0.4))
    elif style == "long":
        c.sphere("chevelure", 0.124, "Hair", loc=(0, 0.02, 0.202), parent=head, segments=14, rings=8, scale=(1.0, 1.0, 0.98))
        c.lathe(
            "chevelure_longue",
            [(0.0, -0.34), (0.115, -0.32), (0.13, -0.18), (0.135, 0.0), (0.126, 0.08), (0.0, 0.08)],
            "Hair",
            loc=(0, 0.075, 0.18),
            parent=head,
            segments=12,
        )
        for sx in (-1, 1):
            c.lathe(
                "meche_longue",
                [(0.0, -0.28), (0.038, -0.26), (0.045, 0.0), (0.0, 0.06)],
                "Hair",
                loc=(sx * 0.1, -0.045, 0.17),
                parent=head,
                segments=8,
            )
    else:  # bun / chignon
        c.sphere("chevelure", 0.124, "Hair", loc=(0, 0.018, 0.204), parent=head, segments=14, rings=8, scale=(0.98, 1.0, 0.98))
        c.sphere("chignon", 0.072, "Hair", loc=(0, 0.12, 0.255), parent=head, segments=12, rings=8, scale=(1.0, 0.9, 0.9))
        c.sphere("meche", 0.045, "Hair", loc=(-0.04, -0.086, 0.258), parent=head, segments=10, rings=6, scale=(1.2, 0.65, 0.55), rot=(0, 0, -0.4))

    hat = v["hat_style"]
    if hat == "fedora":
        c.cylinder("chapeau_bord", 0.215, 0.225, 0.02, "Hat", loc=(0, 0.0, 0.272), parent=head, segments=18, bevel=0.007)
        c.lathe("chapeau_calotte", [(0.135, 0.28), (0.14, 0.318), (0.12, 0.36), (0.06, 0.378), (0.0, 0.35)], "Hat", loc=(0, 0.01, 0), parent=head, segments=14)
        c.torus("chapeau_ruban", 0.136, 0.018, "Gold", loc=(0, 0.01, 0.3), parent=head, major_segments=16, minor_segments=4)
    elif hat == "cap":
        c.sphere("casquette", 0.125, "Hat", loc=(0, 0.012, 0.238), parent=head, segments=14, rings=8, scale=(1.02, 1.08, 0.72))
        c.box("visiere_casquette", (0.17, 0.1, 0.022), "Hat", loc=(0, -0.095, 0.245), rot=(0.12, 0, 0), parent=head, bevel=0.008)
        c.sphere("bouton_casquette", 0.018, "Gold", loc=(0, 0.0, 0.325), parent=head, segments=8, rings=6)
    elif hat == "flatcap":
        c.sphere("casquette_plate", 0.135, "Hat", loc=(0, 0.01, 0.25), parent=head, segments=14, rings=8, scale=(1.08, 1.15, 0.55))
        c.box("visiere_plate", (0.15, 0.085, 0.02), "Hat", loc=(0, -0.098, 0.245), rot=(0.08, 0, 0), parent=head, bevel=0.007)
    elif v["outfit"] == "evening":
        # Diadème doré.
        c.torus("diademe", 0.118, 0.014, "Gold", loc=(0, 0.0, 0.26), rot=(0.22, 0, 0), parent=head, major_segments=18, minor_segments=4)
        c.sphere("diademe_perle", 0.02, "Shirt", loc=(0, -0.112, 0.265), parent=head, segments=8, rings=6)


def _torso(root, v: dict) -> None:
    torso = c.root("Torso")
    torso.parent = root
    torso.location = (0.0, 0.0, 0.92)
    outfit = v["outfit"]
    c.sphere("bassin", 0.17, "Suit", loc=(0, 0, 0.02), parent=torso, segments=14, rings=8, scale=(1.08, 0.7, 0.7))
    c.lathe(
        "corps",
        [(0.0, 0.04), (0.165, 0.04), (0.17, 0.14), (0.19, 0.3), (0.215, 0.45), (0.225, 0.515), (0.13, 0.555), (0.0, 0.535)],
        "Suit",
        parent=torso,
        segments=14,
    )
    if outfit == "dress":
        # Robe à jupe évasée et châle clair sur les épaules.
        c.lathe(
            "jupe",
            [(0.0, -0.48), (0.34, -0.46), (0.31, -0.24), (0.22, 0.0), (0.17, 0.08), (0.0, 0.08)],
            "Suit",
            loc=(0, 0, 0.0),
            parent=torso,
            segments=14,
        )
        c.torus("ourlet_robe", 0.335, 0.016, "Vest", loc=(0, 0, -0.455), parent=torso, major_segments=16, minor_segments=4)
        # Châle / étole sur les épaules.
        c.lathe("chale", [(0.0, 0.50), (0.14, 0.49), (0.25, 0.44), (0.26, 0.37), (0.22, 0.34), (0.0, 0.36)], "Vest", parent=torso, segments=14)
        for sx in (-1, 1):
            c.tube("pan_chale", [(sx * 0.16, -0.16, 0.46), (sx * 0.12, -0.19, 0.22), (sx * 0.1, -0.17, 0.04)], 0.03, "Vest", parent=torso, segments=5)
    elif outfit == "evening":
        c.lathe(
            "robe_soir",
            [(0.0, -0.5), (0.29, -0.48), (0.25, -0.22), (0.19, 0.0), (0.16, 0.08), (0.0, 0.08)],
            "Suit",
            loc=(0, 0, 0.0),
            parent=torso,
            segments=14,
        )
        c.torus("ceinture_or", 0.185, 0.022, "Gold", loc=(0, 0, 0.12), parent=torso, major_segments=16, minor_segments=4)
        c.torus("collier", 0.075, 0.014, "Gold", loc=(0, -0.05, 0.5), rot=(0.8, 0, 0), parent=torso, major_segments=14, minor_segments=4)
        c.sphere("pendentif", 0.026, "Gold", loc=(0, -0.145, 0.44), parent=torso, segments=8, rings=6)
        for sx in (-1, 1):
            c.box("etole", (0.05, 0.025, 0.42), "Vest", loc=(sx * 0.18, -0.145, 0.34), rot=(0, sx * -0.18, sx * 0.1), parent=torso, bevel=0.01)
    elif outfit == "tailored":
        # Tailleur ivoire, jupe assortie, chemise et foulard bordeaux.
        c.lathe(
            "jupe_tailleur",
            [(0.0, -0.34), (0.24, -0.32), (0.215, -0.12), (0.18, 0.04), (0.0, 0.06)],
            "Vest",
            loc=(0, 0, 0.0),
            parent=torso,
            segments=14,
        )
        c.prism("chemise", [(-0.07, 0.3), (0.07, 0.3), (0.0, 0.52)], 0.018, "Shirt", loc=(0, -0.14, 0), rot=(math.pi / 2, 0, 0), parent=torso, bevel=0.003)
        for sx in (-1, 1):
            c.box("revers", (0.062, 0.025, 0.28), "Suit", loc=(sx * 0.09, -0.157, 0.38), rot=(-0.05, sx * -0.2, sx * 0.3), parent=torso, bevel=0.01)
        c.torus("foulard", 0.055, 0.018, "Tie", loc=(0, -0.145, 0.49), parent=torso, major_segments=14, minor_segments=4)
        c.prism("pan_foulard", [(-0.035, 0.0), (0.035, 0.0), (0.05, -0.24), (0.0, -0.3), (-0.05, -0.24)], 0.014, "Tie", loc=(0, -0.16, 0.47), rot=(math.pi / 2, 0, 0), parent=torso, bevel=0.004)
    elif outfit == "casual":
        # Veste ouverte sur un t-shirt clair, poche poitrine.
        c.prism("tshirt", [(-0.095, 0.25), (0.095, 0.25), (0.075, 0.5), (-0.075, 0.5)], 0.02, "Shirt", loc=(0, -0.148, 0), rot=(math.pi / 2, 0, 0), parent=torso, bevel=0.004)
        for sx in (-1, 1):
            c.box("veste_ouverte", (0.075, 0.03, 0.34), "Suit", loc=(sx * 0.125, -0.16, 0.37), rot=(-0.03, sx * -0.25, sx * 0.25), parent=torso, bevel=0.012)
            c.sphere("bouton", 0.016, "Gold", loc=(sx * 0.04, -0.171, 0.2), parent=torso, segments=8, rings=6)
        c.box("poche", (0.08, 0.02, 0.07), "Vest", loc=(0.13, -0.155, 0.36), parent=torso, bevel=0.006)
    else:
        # Costume : gilet coloré, chemise en V, revers, cravate ou nœud papillon.
        c.lathe(
            "gilet",
            [(0.0, 0.05), (0.148, 0.06), (0.152, 0.16), (0.164, 0.32), (0.168, 0.45), (0.12, 0.49), (0.0, 0.49)],
            "Vest",
            parent=torso,
            segments=14,
            scale=(1.0, 0.62, 1.0),
        )
        c.prism("chemise", [(-0.07, 0.3), (0.07, 0.3), (0.0, 0.54)], 0.018, "Shirt", loc=(0, -0.146, 0), rot=(math.pi / 2, 0, 0), parent=torso, bevel=0.003)
        for sx in (-1, 1):
            c.box("revers", (0.065, 0.028, 0.29), "Suit", loc=(sx * 0.095, -0.162, 0.395), rot=(-0.05, sx * -0.22, sx * 0.32), parent=torso, bevel=0.012)
            c.box("revers_or", (0.013, 0.018, 0.25), "Gold", loc=(sx * 0.123, -0.172, 0.385), rot=(-0.05, sx * -0.22, sx * 0.32), parent=torso, bevel=0.004)
            c.sphere("bouton_veste", 0.017, "Gold", loc=(sx * 0.05, -0.173, 0.2), parent=torso, segments=8, rings=6)
        if v["name"] == "visiteur_5":
            # Nœud papillon.
            for sx in (-1, 1):
                c.sphere("noeud", 0.032, "Tie", loc=(sx * 0.04, -0.16, 0.5), parent=torso, segments=10, rings=6, scale=(1.2, 0.5, 0.7))
            c.sphere("noeud_centre", 0.019, "Tie", loc=(0, -0.166, 0.5), parent=torso, segments=8, rings=6)
            c.box("mouchoir", (0.065, 0.018, 0.032), "Vest", loc=(0.14, -0.155, 0.43), parent=torso, bevel=0.006)
        else:
            c.prism("cravate", [(-0.028, 0.0), (0.028, 0.0), (0.04, -0.29), (0.0, -0.35), (-0.04, -0.29)], 0.016, "Tie", loc=(0, -0.163, 0.45), rot=(math.pi / 2, 0, 0), parent=torso, bevel=0.004)
            c.box("noeud_cravate", (0.064, 0.028, 0.05), "Tie", loc=(0, -0.163, 0.495), parent=torso, bevel=0.012)
            c.box("mouchoir", (0.065, 0.018, 0.032), "Vest", loc=(0.14, -0.155, 0.43), parent=torso, bevel=0.006)
        if v["name"] == "visiteur_1":
            # Chaîne de montre dorée.
            c.torus("chaine_montre", 0.05, 0.008, "Gold", loc=(0.04, -0.172, 0.13), rot=(0, 0, 0.2), parent=torso, major_segments=12, minor_segments=3)

    for sx in (-1, 1):
        c.sphere("epaulette", 0.088, "Suit", loc=(sx * 0.225, 0.0, 0.47), parent=torso, segments=12, rings=8, scale=(1.0, 0.9, 0.8))


def build(variant: dict) -> None:
    c.reset()
    root = c.root(variant["name"])
    _mats(variant)
    for side, label in ((-1, "LegL"), (1, "LegR")):
        _leg(root, side, label, variant)
    _torso(root, variant)
    for side, label in ((-1, "ArmL"), (1, "ArmR")):
        _arm(root, side, label, variant)
    _head(root, variant)
    # Un seul maillage par partie animée (moins de nœuds et de draw calls).
    for part in root.children:
        if part.type == "EMPTY":
            c.join_children(part, f"{part.name}_mesh")
    c.export(variant["name"], "public/models", uv=False)


def build_all() -> None:
    with _LowPoly():
        for variant in VARIANTS:
            build(variant)

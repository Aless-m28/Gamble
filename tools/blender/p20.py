"""
Modèles Blender de la Phase 20 — Salle Prestige.
Exportés dans public/models par build_all.py (CI) :
  prestige_roulette_table, prestige_blackjack_table, prestige_poker_table,
  prestige_chandelier, prestige_column, prestige_lounge, prestige_carpet,
  prestige_wall_ornament.

Ambiance : marbre noir, ébène, or, velours pourpre et cristal. Chaque maillage
porte un seul matériau ; la fusion statique Three.js regroupe ensuite les
modèles par matériau pour rester sous 70 draw calls dans la salle.
"""

from __future__ import annotations

import inspect
import math

import common as c
import tables as t



# ============================================================ BASSE DENSITE (budget GLB < 9 Mo)
_POLY_CAPS = {
    "box": {"bevel_segments": 1},
    "cylinder": {"segments": 10, "bevel_segments": 1},
    "sphere": {"segments": 8, "rings": 5},
    "torus": {"major_segments": 16, "minor_segments": 4},
    "lathe": {"segments": 14},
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


def _chair_low(parent, x, y, z=0.0, rot=0.0, tall=False, fabric="leather", style=0, wood="wood_dark"):
    """Chaise Prestige simplifiée (assise, dossier, quatre pieds) pour limiter le poids GLB."""
    g = c.root(f"chair_p20_{x:.2f}_{y:.2f}_{style}")
    g.parent = parent
    g.location = (x, y, z)
    g.rotation_euler = (0, 0, rot)
    back_h = 0.64 if tall else 0.52
    c.box("assise_cadre", (0.5, 0.5, 0.045), wood, loc=(0, 0, 0.41), parent=g, bevel=0.02, bevel_segments=1)
    c.box("assise", (0.46, 0.46, 0.09), fabric, loc=(0, 0.005, 0.47), parent=g, bevel=0.035, bevel_segments=1, smooth=True)
    c.box("dossier_cadre", (0.5, 0.055, back_h + 0.06), wood, loc=(0, -0.25, 0.55 + back_h / 2), parent=g, bevel=0.02, bevel_segments=1)
    c.box("dossier", (0.44, 0.08, back_h), fabric, loc=(0, -0.21, 0.55 + back_h / 2), parent=g, bevel=0.035, bevel_segments=1, smooth=True)
    c.box("dossier_or", (0.5, 0.03, 0.04), "gold", loc=(0, -0.285, 0.56 + back_h), parent=g, bevel=0.01, bevel_segments=1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.cylinder(
                f"pied_{sx}_{sy}",
                0.028,
                0.02,
                0.4,
                "gold" if sy > 0 else wood,
                loc=(sx * 0.19, sy * 0.18, 0.2),
                parent=g,
                segments=6,
                smooth=False,
            )
    return g


def _chair_ring_low(parent, radius, count, tall=False, fabric="p20_velvet", wood="wood_ebony"):
    for i in range(count):
        a = -math.pi * 0.72 + (i / max(1, count - 1)) * math.pi * 1.44
        cx = math.cos(a) * (radius + 0.62)
        cy = math.sin(a) * (radius + 0.62)
        _chair_low(parent, cx, cy + 0.1, 0.0, math.atan2(-cx, -(cy + 0.1)), tall, fabric, i % 2, wood)


def _wheel_low(wheel, R):
    """Roue européenne allégée avec le même contrat animé : Wheel > RotorBody, BallBody."""
    step = math.tau / 37
    c.lathe(
        "cuvette",
        [(0.0, 0.0), (R * 0.9, 0.0), (R * 1.05, 0.04), (R * 1.08, 0.15), (R * 1.04, 0.2), (R * 0.96, 0.16), (R * 0.92, 0.05), (0.0, 0.035)],
        "wood_dark",
        parent=wheel,
        segments=18,
    )
    rotor = c.root("Rotor")
    rotor.parent = wheel
    rotor.location = (0, 0, 0.02)
    c.lathe("rotor_plateau", [(0.0, 0.0), (R * 0.9, 0.0), (R * 0.88, 0.02), (R * 0.4, 0.025), (0.0, 0.03)], "wood_dark", parent=rotor, segments=18)
    c.torus("rotor_bord", R * 0.88, 0.016, "gold", parent=rotor, major_segments=18, minor_segments=3)
    rr = R * 0.78
    for i in range(37):
        number = t.ROULETTE_ORDER[i]
        a = math.pi / 2 - (i + 0.5) * step
        mat = "wheel_green" if number == 0 else ("wheel_red" if number in t.ROULETTE_REDS else "wheel_black")
        c.box(f"case_{i}", (0.07, 0.04, 0.022), mat, loc=(math.cos(a) * rr, math.sin(a) * rr, 0.036), rot=(0, 0, a), parent=rotor)
    c.lathe("rotor_moyeu", [(0.0, 0.0), (R * 0.36, 0.0), (R * 0.28, 0.03), (R * 0.15, 0.05), (0.0, 0.06)], "gold", parent=rotor, segments=12)
    c.lathe(
        "tourelle",
        [(0.0, 0.04), (0.13, 0.04), (0.07, 0.1), (0.075, 0.22), (0.095, 0.3), (0.05, 0.36), (0.07, 0.44), (0.045, 0.48), (0.0, 0.48)],
        "gold",
        parent=wheel,
        segments=12,
    )
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        c.box(f"tourelle_bras_{i}", (0.2, 0.03, 0.024), "gold_bright", loc=(math.cos(a) * 0.2, math.sin(a) * 0.2, 0.44), rot=(0, 0, a), parent=wheel)
    c.sphere("tourelle_boule", 0.065, "gold_bright", loc=(0, 0, 0.53), parent=wheel, segments=8, rings=5)
    ball = c.root("Ball")
    ball.parent = wheel
    a0 = math.pi / 2 - 0.5 * step
    ball.location = (math.cos(a0) * rr, math.sin(a0) * rr, 0.236)
    c.sphere("bille", 0.042, "wheel_ball", loc=(0, 0, 0), parent=ball, segments=8, rings=5)
    c.join_children(rotor, "RotorBody")
    c.join_children(ball, "BallBody")
    c.join_children(wheel, "WheelBody")
    return rotor, ball, wheel


def _mats() -> None:
    # Réutilise les matériaux des tables (or, ébène, marbre noir, laiton…)
    # pour que la fusion statique les regroupe avec les tables de la salle.
    t._mats()
    c.material("p20_velvet", "#3a1024", roughness=0.88)
    c.material("p20_velvet_red", "#5a1220", roughness=0.86)
    c.material("p20_velvet_green", "#0b3d2a", roughness=0.88)
    c.material("p20_felt_crimson", "#5a1220", roughness=0.92)
    c.material("p20_felt_green", "#0c4a34", roughness=0.92)
    c.material("p20_crystal", "#e8f0ff", roughness=0.05, alpha=0.38)
    c.material("p20_glow", "#ffd98a", emission="#ffcf6a", strength=2.4, roughness=0.3)
    c.material("p20_cushion", "#2a1c30", roughness=0.82)


# ============================================================ TABLES DE JEU

def build_prestige_roulette_table() -> None:
    """Roulette à hautes limites : caisse en ébène, marbre noir, or et velours pourpre.

    Contrat d'animation identique à roulette_table : nœuds animés Wheel > Rotor, Ball.
    """
    c.reset()
    root = c.root("prestige_roulette_table")
    _mats()
    w, d = 4.0, 2.5
    c.box("plinthe", (w * 0.84, d * 0.64, 0.09), "wood_ebony", loc=(0, 0, 0.05), parent=root, bevel=0.03, bevel_segments=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.lathe(
                f"pied_{sx}_{sy}",
                [(0.0, 0.0), (0.09, 0.0), (0.105, 0.025), (0.08, 0.06), (0.1, 0.12), (0.075, 0.16), (0.0, 0.17)],
                "wood_ebony",
                loc=(sx * w * 0.34, sy * d * 0.25, 0.0),
                parent=root,
                segments=14,
            )
            c.torus(f"pied_or_{sx}_{sy}", 0.088, 0.016, "gold", loc=(sx * w * 0.34, sy * d * 0.25, 0.09), parent=root, major_segments=14, minor_segments=4)
    # Caisson à panneaux de marbre noir et encadrements dorés.
    c.box("caisse", (w * 0.86, d * 0.66, 0.52), "marble_black", loc=(0, 0, 0.42), parent=root, bevel=0.05, bevel_segments=2)
    for k in (-1, 0, 1):
        px = k * w * 0.25
        c.box(f"panneau_{k}", (w * 0.2, 0.035, 0.34), "wood_ebony", loc=(px, d * 0.33, 0.42), parent=root, bevel=0.025, bevel_segments=2)
        for sxx in (-1, 1):
            c.box(f"panneau_or_v_{k}_{sxx}", (0.022, 0.025, 0.38), "gold", loc=(px + sxx * w * 0.085, d * 0.345, 0.42), parent=root, bevel=0.007)
        c.box(f"panneau_or_h_{k}", (w * 0.17, 0.025, 0.022), "gold", loc=(px, d * 0.345, 0.6), parent=root, bevel=0.007)
        c.box(f"panneau_or_b_{k}", (w * 0.17, 0.025, 0.022), "gold", loc=(px, d * 0.345, 0.24), parent=root, bevel=0.007)
    c.box("ceinture_or", (w * 0.9, d * 0.7, 0.055), "gold", loc=(0, 0, 0.75), parent=root, bevel=0.02, bevel_segments=2)
    c.box("ceinture_ebene", (w * 0.91, d * 0.71, 0.035), "wood_ebony", loc=(0, 0, 0.71), parent=root, bevel=0.02, bevel_segments=2)

    # Plateau, tapis pourpre, bordure capitonnée et clous.
    c.box("plateau", (w, d, 0.09), "wood_ebony", loc=(0, 0, 0.845), parent=root, bevel=0.04, bevel_segments=2)
    c.box("plateau_feutre", (w * 0.92, d * 0.86, 0.014), "p20_felt_crimson", loc=(-0.12, 0, 0.892), parent=root)
    c.box("plateau_lisere", (w * 0.9, d * 0.84, 0.008), "gold", loc=(-0.12, 0, 0.894), parent=root, bevel=0.004)
    c.box("plateau_feutre_in", (w * 0.885, d * 0.82, 0.012), "p20_felt_crimson", loc=(-0.12, 0, 0.898), parent=root)
    for sy in (-1, 1):
        c.box("bordure", (w + 0.08, 0.13, 0.1), "p20_velvet_red", loc=(0, sy * (d / 2 - 0.02), 0.935), parent=root, bevel=0.04, bevel_segments=2, smooth=True)
        c.box("passepoil", (w + 0.1, 0.035, 0.022), "gold", loc=(0, sy * (d / 2 - 0.02), 0.99), parent=root, bevel=0.01)
        for k in range(16):
            px = -w / 2 + 0.12 + k * (w - 0.24) / 15
            c.sphere(f"clou_{sy}_{k}", 0.015, "gold_bright", loc=(px, sy * (d / 2 + 0.055), 0.925), parent=root, segments=8, rings=6)
    for sx in (-1, 1):
        c.box("bordure", (0.13, d + 0.04, 0.1), "p20_velvet_red", loc=(sx * (w / 2 - 0.02), 0, 0.935), parent=root, bevel=0.04, bevel_segments=2, smooth=True)
        c.box("passepoil", (0.035, d + 0.06, 0.022), "gold", loc=(sx * (w / 2 - 0.02), 0, 0.99), parent=root, bevel=0.01)
        for k in range(9):
            py = -d / 2 + 0.14 + k * (d - 0.28) / 8
            c.sphere(f"clou_{sx}_{k}", 0.015, "gold_bright", loc=(sx * (w / 2 + 0.052), py, 0.925), parent=root, segments=8, rings=6)

    # Accessoires de luxe : seau à champagne, bouteille, verres et râtelier à jetons.
    c.lathe("seau", [(0.0, 0.0), (0.11, 0.0), (0.13, 0.03), (0.15, 0.24), (0.13, 0.24), (0.11, 0.04), (0.0, 0.04)], "gold", loc=(-1.45, d / 2 - 0.25, 0.903), parent=root, segments=16)
    c.lathe("bouteille", [(0.0, 0.0), (0.04, 0.0), (0.045, 0.02), (0.045, 0.15), (0.03, 0.2), (0.015, 0.23), (0.015, 0.28), (0.0, 0.28)], "bottle_green", loc=(1.55, d / 2 - 0.26, 0.905), parent=root, segments=14)
    c.cylinder("bouteille_etiquette", 0.046, 0.046, 0.07, "ivory", loc=(1.55, d / 2 - 0.26, 0.995), parent=root, segments=14)
    for k, dx in enumerate((-0.22, 0.24)):
        c.lathe(f"coupe_{k}", [(0.0, 0.0), (0.03, 0.0), (0.035, 0.02), (0.02, 0.03), (0.025, 0.09), (0.06, 0.14), (0.065, 0.2), (0.055, 0.2), (0.04, 0.14), (0.01, 0.06), (0.0, 0.05)], "glass_tumbler", loc=(1.55 + dx, d / 2 - 0.38, 0.905), parent=root, segments=14)
        c.cylinder(f"coupe_vin_{k}", 0.045, 0.05, 0.06, "bottle_amber", loc=(1.55 + dx, d / 2 - 0.38, 1.01), parent=root, segments=12)
    c.box("ratelier", (0.72, 0.12, 0.055), "wood_ebony", loc=(0.0, d / 2 + 0.03, 0.99), parent=root, bevel=0.02, bevel_segments=2)
    for k, mat in enumerate(("wheel_red", "wheel_black", "wheel_green", "wheel_red", "wheel_black", "gold")):
        c.cylinder(f"ratelier_jeton_{k}", 0.035, 0.035, 0.022, mat, loc=(-0.29 + k * 0.115, d / 2 + 0.03, 1.028), parent=root, segments=14, bevel=0.004)

    # Roue : nœuds animés Wheel > Rotor, Ball (mêmes repères que le moteur).
    wx = w / 2 - 0.72
    wheel = c.root("Wheel")
    wheel.parent = root
    wheel.location = (wx, 0, 0.92)
    R = 0.56
    _wheel_low(wheel, R)
    c.prism("repere_roue", [(-0.04, 0.0), (0.0, -0.1), (0.04, 0.0), (0.0, 0.035)], 0.03, "gold_bright", loc=(wx, -R * 1.12, 0.92 + 0.185), rot=(math.pi / 2, 0, 0), parent=root, bevel=0.008)
    c.torus("repere_anneau", 0.085, 0.014, "gold", loc=(wx, -R * 1.15, 0.92 + 0.2), rot=(math.pi / 2, 0, 0), parent=root, major_segments=16, minor_segments=6)

    # Deux chaises de prestige côté joueur.
    _chair_low(root, -0.6, d / 2 + 0.42, 0.0, math.pi, False, "p20_velvet", 0, "wood_ebony")
    _chair_low(root, 0.75, d / 2 + 0.42, 0.0, math.pi, False, "p20_velvet", 1, "wood_ebony")
    c.export("prestige_roulette_table", "public/models", uv=False)


def _prestige_felt(kind: str) -> None:
    c.reset()
    root = c.root(f"prestige_{kind}_table")
    _mats()
    radius, felt, fabric = {
        "blackjack": (1.3, "p20_felt_green", "p20_velvet_green"),
        "poker": (1.5, "p20_felt_crimson", "p20_velvet"),
    }[kind]

    # Piètement en marbre noir et ébène, bagues et griffes dorées.
    c.lathe("embase", [(0.0, 0.0), (0.62, 0.0), (0.7, 0.025), (0.74, 0.075), (0.67, 0.11), (0.52, 0.12), (0.44, 0.14), (0.0, 0.14)], "marble_black", segments=22)
    c.lathe("embase_or", [(0.52, 0.11), (0.59, 0.115), (0.59, 0.14), (0.52, 0.145)], "gold", segments=22)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        pts = []
        for k in range(4):
            u = k / 3
            rr = 0.58 + 0.17 * math.sin(u * math.pi)
            pts.append((math.cos(a) * rr, math.sin(a) * rr, 0.02 + 0.1 * (1 - u) ** 2))
        c.tube(f"pied_sculpte_{i}", pts, 0.048, "wood_ebony", segments=5)
        c.sphere(f"pied_griffe_{i}", 0.065, "gold", loc=(math.cos(a) * 0.78, math.sin(a) * 0.78, 0.04), scale=(1.1, 0.9, 0.7), segments=8, rings=5)
    c.lathe("colonne", [(0.0, 0.13), (0.36, 0.13), (0.31, 0.17), (0.26, 0.21), (0.24, 0.35), (0.29, 0.41), (0.23, 0.47), (0.21, 0.61), (0.25, 0.67), (0.21, 0.71), (0.0, 0.73)], "wood_ebony", segments=20)
    for z, r in ((0.19, 0.33), (0.34, 0.27), (0.43, 0.3), (0.59, 0.235), (0.67, 0.285)):
        c.torus(f"bague_{z:.2f}", r, 0.024, "gold", loc=(0, 0, z), major_segments=18, minor_segments=5)
    for i in range(10):
        a = (i / 10) * math.tau
        pts = [(math.cos(a) * (0.275 - 0.03 * math.sin(u * math.pi)), math.sin(a) * (0.275 - 0.03 * math.sin(u * math.pi)), 0.25 + 0.31 * u) for u in (0.0, 0.5, 1.0)]
        c.tube(f"flute_{i}", pts, 0.017, "gold", segments=3)
    c.lathe("support", [(0.25, 0.71), (0.36, 0.73), (0.52, 0.77), (0.6, 0.81), (0.56, 0.85), (0.0, 0.865)], "gold", segments=22)
    c.torus("support_moulure", 0.58, 0.032, "wood_ebony", loc=(0, 0, 0.81), major_segments=22, minor_segments=5)

    # Plateau : marbre noir, feutre, bordure velours, passepoil doré et clous.
    c.cylinder("plateau_bord", radius + 0.1, radius + 0.08, 0.08, "marble_black", loc=(0, 0, 0.85), segments=30)
    c.cylinder("feutre", radius, radius, 0.09, felt, loc=(0, 0, 0.875), segments=30)
    c.torus("bordure", radius - 0.02, 0.1, fabric, loc=(0, 0, 0.9), parent=root, major_segments=30, minor_segments=7)
    c.torus("lisere_or", radius + 0.06, 0.03, "gold", loc=(0, 0, 0.85), parent=root, major_segments=30, minor_segments=5)
    c.torus("lisere_haut", radius - 0.105, 0.017, "gold_bright", loc=(0, 0, 0.98), parent=root, major_segments=30, minor_segments=4)
    c.torus("feutre_lisere", radius - 0.18, 0.009, "gold", loc=(0, 0, 0.922), parent=root, major_segments=30, minor_segments=3)
    for i in range(20):
        a = (i / 20) * math.tau
        c.sphere(f"clou_rail_{i}", 0.016, "gold_bright", loc=(math.cos(a) * (radius + 0.085), math.sin(a) * (radius + 0.085), 0.94), parent=root, segments=8, rings=5)
    c.lathe("medaillon", [(0.0, 0.0), (0.32, 0.0), (0.33, 0.006), (0.3, 0.014), (0.0, 0.014)], "gold", loc=(0, 0, 0.922), parent=root, segments=22)
    c.torus("medaillon_or", 0.32, 0.013, "gold_bright", loc=(0, 0, 0.936), parent=root, major_segments=22, minor_segments=4)
    c.prism("medaillon_losange", [(-0.17, 0), (0, -0.12), (0.17, 0), (0, 0.12)], 0.009, "ivory", loc=(0, 0, 0.944), parent=root, bevel=0.003)

    # Pupitre de croupier et accessoires.
    c.box("pupitre", (0.6, 0.32, 0.095), "wood_ebony", loc=(0, -radius + 0.13, 0.965), rot=(0.14, 0, 0), parent=root, bevel=0.028, bevel_segments=2)
    c.box("pupitre_or", (0.63, 0.32, 0.024), "gold", loc=(0, -radius + 0.13, 1.018), rot=(0.14, 0, 0), parent=root, bevel=0.01)
    c.box("pupitre_sabot", (0.32, 0.15, 0.075), "marble_black", loc=(0.0, -radius + 0.16, 1.064), rot=(0.2, 0, 0), parent=root, bevel=0.022, bevel_segments=2)
    t._cup_and_ashtray(root, -0.55, -radius + 0.3, 0.923, "marble_black")
    t._cup_and_ashtray(root, 0.55, -radius + 0.3, 0.923, "marble_black")

    # Chaises de prestige autour de la table + tabouret du croupier.
    _chair_ring_low(root, radius, 5 if kind == "poker" else 4, False, fabric, "wood_ebony")
    c.lathe("tabouret_croupier", [(0.0, 0.0), (0.2, 0.0), (0.22, 0.02), (0.055, 0.055), (0.045, 0.56), (0.24, 0.6), (0.25, 0.66), (0.0, 0.68)], "gold", loc=(0.9, -radius - 0.12, 0.0), parent=root, segments=16)
    c.export(f"prestige_{kind}_table", "public/models", uv=False)


def build_prestige_blackjack_table() -> None:
    _prestige_felt("blackjack")


def build_prestige_poker_table() -> None:
    _prestige_felt("poker")


# ============================================================ DECOR

def build_prestige_chandelier() -> None:
    """Lustre à trois couronnes de cristal (or, bougies chaudes, pendants)."""
    c.reset()
    root = c.root("prestige_chandelier")
    _mats()
    c.cylinder("tige", 0.045, 0.045, 2.4, "gold", loc=(0, 0, 1.2), parent=root, segments=14)
    c.lathe("chapiteau", [(0.0, 2.3), (0.46, 2.32), (0.48, 2.38), (0.32, 2.44), (0.0, 2.46)], "gold", parent=root, segments=24)
    for k in range(4):
        c.torus(f"chaine_{k}", 0.06, 0.015, "gold", loc=(0, 0, 2.48 + k * 0.002), parent=root, rot=(math.pi / 2 if k % 2 else 0, 0, 0), major_segments=14, minor_segments=6)
    c.lathe("pointe", [(0.0, -0.66), (0.12, -0.54), (0.21, -0.4), (0.17, -0.3), (0.0, -0.28)], "gold_bright", parent=root, segments=20, subsurf=1)
    c.sphere("pendentif", 0.1, "p20_crystal", loc=(0, 0, -0.76), parent=root, segments=12, rings=8, scale=(1, 1, 1.6))
    tiers = [(1.3, 0.0), (0.92, -0.56), (0.56, -1.08)]
    for ti, (radius, z) in enumerate(tiers):
        c.torus(f"couronne_{ti}", radius, 0.042, "gold", loc=(0, 0, z), parent=root, major_segments=36, minor_segments=8)
        for s in range(8):
            a = (s / 8) * math.tau + ti * 0.35
            c.cylinder(f"rayon_{ti}_{s}", 0.018, 0.018, radius, "gold", loc=(math.cos(a) * radius * 0.5, math.sin(a) * radius * 0.5, z + 0.16), rot=(0, math.pi / 2, a), parent=root, segments=8)
        candles = max(8, round(radius * 10))
        for b in range(candles):
            a = (b / candles) * math.tau
            cx, cy = math.cos(a) * radius, math.sin(a) * radius
            c.cylinder(f"bougie_{ti}_{b}", 0.032, 0.038, 0.18, "ivory", loc=(cx, cy, z + 0.14), parent=root, segments=10)
            c.cylinder(f"bobeche_{ti}_{b}", 0.068, 0.044, 0.034, "gold", loc=(cx, cy, z + 0.028), parent=root, segments=12, bevel=0.01)
            c.sphere(f"flamme_{ti}_{b}", 0.058, "p20_glow", loc=(cx, cy, z + 0.28), parent=root, segments=8, rings=6, scale=(1, 1, 1.35))
            c.sphere(f"goutte_{ti}_{b}", 0.045, "p20_crystal", loc=(cx, cy, z - 0.15), parent=root, segments=6, rings=4, scale=(0.8, 0.8, 1.9))
        # Festons de cristal entre les bougies.
        for b in range(candles):
            a0 = (b / candles) * math.tau
            a1 = ((b + 0.5) / candles) * math.tau
            c.sphere(f"feston_{ti}_{b}", 0.035, "p20_crystal", loc=(math.cos(a1) * radius, math.sin(a1) * radius, z - 0.22), parent=root, segments=6, rings=4, scale=(0.85, 0.85, 1.5))
    c.sphere("coupelle", 0.22, "p20_crystal", loc=(0, 0, -1.25), parent=root, segments=18, rings=12, scale=(1, 1, 0.8))
    c.export("prestige_chandelier", "public/models", uv=False)


def build_prestige_column() -> None:
    """Colonne de marbre noir à chapiteau et bagues dorées (hauteur ~4,9 m)."""
    c.reset()
    root = c.root("prestige_column")
    _mats()
    c.box("socle", (0.86, 0.86, 0.36), "marble_black", loc=(0, 0, 0.18), parent=root, bevel=0.04, bevel_segments=2)
    c.box("socle_or", (0.92, 0.92, 0.08), "gold", loc=(0, 0, 0.4), parent=root, bevel=0.02, bevel_segments=2)
    c.lathe("fut", [(0.0, 0.42), (0.35, 0.42), (0.34, 0.6), (0.29, 1.1), (0.27, 3.4), (0.29, 4.0), (0.35, 4.35), (0.38, 4.5), (0.0, 4.5)], "marble_black", loc=(0, 0, 0), parent=root, segments=24)
    for z, r in ((0.62, 0.36), (1.35, 0.3), (2.3, 0.285), (3.25, 0.29), (4.15, 0.34)):
        c.torus(f"bague_{z}", r, 0.03, "gold", loc=(0, 0, z), parent=root, major_segments=24, minor_segments=5)
    for i in range(8):
        a = (i / 8) * math.tau
        c.tube(f"nervure_{i}", [(math.cos(a) * 0.355, math.sin(a) * 0.355, 0.5), (math.cos(a) * 0.3, math.sin(a) * 0.3, 1.2), (math.cos(a) * 0.29, math.sin(a) * 0.29, 3.9), (math.cos(a) * 0.355, math.sin(a) * 0.355, 4.4)], 0.016, "gold", parent=root, segments=4)
    c.box("chapiteau", (0.98, 0.98, 0.26), "wood_ebony", loc=(0, 0, 4.63), parent=root, bevel=0.04, bevel_segments=2)
    c.box("chapiteau_or", (1.06, 1.06, 0.07), "gold", loc=(0, 0, 4.79), parent=root, bevel=0.02, bevel_segments=2)
    c.lathe("fleuron", [(0.0, 4.82), (0.26, 4.86), (0.18, 4.98), (0.1, 5.06), (0.0, 5.12)], "gold_bright", loc=(0, 0, 0), parent=root, segments=16)
    c.export("prestige_column", "public/models", uv=False)


def build_prestige_lounge() -> None:
    """Banquette de velours pourpre à accoudoirs dorés et coussins."""
    c.reset()
    root = c.root("prestige_lounge")
    _mats()
    # Base et pieds dorés.
    c.box("base", (2.3, 0.86, 0.28), "wood_ebony", loc=(0, 0, 0.28), parent=root, bevel=0.05, bevel_segments=2)
    c.box("base_or", (2.36, 0.9, 0.06), "gold", loc=(0, 0, 0.44), parent=root, bevel=0.02, bevel_segments=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            c.lathe(f"pied_{sx}_{sy}", [(0.0, 0.0), (0.05, 0.0), (0.065, 0.03), (0.04, 0.09), (0.055, 0.16), (0.0, 0.16)], "gold", loc=(sx * 1.0, sy * 0.34, 0.0), parent=root, segments=12)
    # Assises galbées (trois coussins) et dossier capitonné.
    for i in (-1, 0, 1):
        c.box(f"assise_{i}", (0.7, 0.7, 0.18), "p20_velvet_red", loc=(i * 0.72, 0.02, 0.57), parent=root, bevel=0.06, bevel_segments=3, smooth=True)
        for k in (-1, 0, 1):
            c.sphere(f"bouton_{i}_{k}", 0.022, "gold", loc=(i * 0.72 + k * 0.2, 0.02, 0.67), parent=root, segments=6, rings=4)
    c.box("dossier", (2.22, 0.22, 0.85), "p20_velvet", loc=(0, -0.4, 0.92), parent=root, bevel=0.08, bevel_segments=3, smooth=True)
    c.box("dossier_cadre", (2.32, 0.08, 0.94), "wood_ebony", loc=(0, -0.5, 0.92), parent=root, bevel=0.04, bevel_segments=2)
    c.box("dossier_or", (2.38, 0.05, 0.06), "gold", loc=(0, -0.54, 1.4), parent=root, bevel=0.015, bevel_segments=2)
    for i in (-1, 0, 1):
        c.sphere(f"capiton_{i}", 0.06, "gold_bright", loc=(i * 0.68, -0.51, 1.02), parent=root, segments=10, rings=6, scale=(1, 0.4, 1))
    # Accoudoirs dorés à volute et coussins décoratifs.
    for sx in (-1, 1):
        c.box("accoudoir", (0.2, 0.84, 0.2), "wood_ebony", loc=(sx * 1.14, 0, 0.72), parent=root, bevel=0.06, bevel_segments=3, smooth=True)
        c.lathe("volute", [(0.0, 0.0), (0.14, 0.0), (0.16, 0.05), (0.11, 0.12), (0.05, 0.13), (0.0, 0.12)], "gold", loc=(sx * 1.14, 0.36, 0.82), rot=(math.pi / 2, 0, 0), parent=root, segments=14)
        c.sphere("coussin", 0.28, "p20_cushion", loc=(sx * 0.74, -0.28, 0.86), parent=root, segments=12, rings=8, scale=(1, 0.45, 1))
        c.torus("coussin_or", 0.29, 0.013, "gold", loc=(sx * 0.74, -0.28, 0.86), rot=(math.pi / 2, 0, 0), parent=root, major_segments=18, minor_segments=4)
    c.export("prestige_lounge", "public/models", uv=False)


def build_prestige_carpet() -> None:
    """Tapis de velours pourpre à liserés et rosaces dorées (3,6 × 14,6 m)."""
    c.reset()
    root = c.root("prestige_carpet")
    _mats()
    w, l = 3.6, 14.6
    c.box("tapis", (w, l, 0.024), "p20_velvet_red", loc=(0, 0, 0.012), parent=root, bevel=0.008, bevel_segments=1)
    for sx in (-1, 1):
        c.box("liseré", (0.1, l - 0.1, 0.03), "gold", loc=(sx * (w / 2 - 0.18), 0, 0.017), parent=root)
        c.box("filet", (0.025, l - 0.6, 0.032), "gold_bright", loc=(sx * (w / 2 - 0.36), 0, 0.018), parent=root)
    for sy in (-1, 1):
        c.box("liseré_bout", (w - 0.1, 0.1, 0.03), "gold", loc=(0, sy * (l / 2 - 0.18), 0.017), parent=root)
        c.box("filet_bout", (w - 0.6, 0.025, 0.032), "gold_bright", loc=(0, sy * (l / 2 - 0.36), 0.018), parent=root)
    # Rosaces dorées le long du tapis.
    for k in range(5):
        z = -l / 2 + 1.9 + k * ((l - 3.8) / 4)
        c.torus(f"rosace_{k}", 0.3, 0.014, "gold", loc=(0, z, 0.027), parent=root, major_segments=20, minor_segments=4)
        c.prism(f"losange_{k}", [(-0.17, 0), (0, -0.17), (0.17, 0), (0, 0.17)], 0.01, "gold", loc=(0, z, 0.026), parent=root)
        for sx in (-1, 1):
            c.sphere(f"rosace_bout_{k}_{sx}", 0.05, "gold_bright", loc=(sx * 0.86, z, 0.03), parent=root, segments=8, rings=5)
    c.export("prestige_carpet", "public/models", uv=False)


def build_prestige_wall_ornament() -> None:
    """Écu mural Prestige : médaillon doré, velours et cristaux (mur arrière)."""
    c.reset()
    root = c.root("prestige_wall_ornament")
    _mats()
    # Écu de velours pourpre cerclé d'or.
    c.box("ecu", (1.15, 0.12, 1.3), "p20_velvet", loc=(0, 0.02, 0), parent=root, bevel=0.06, bevel_segments=3, smooth=True)
    c.torus("ecu_or", 0.68, 0.055, "gold", loc=(0, -0.06, 0.05), rot=(math.pi / 2, 0, 0), parent=root, major_segments=30, minor_segments=7)
    c.torus("ecu_or_in", 0.52, 0.022, "gold_bright", loc=(0, -0.07, 0.05), rot=(math.pi / 2, 0, 0), parent=root, major_segments=28, minor_segments=5)
    # Couronne et fleuron.
    c.torus("couronne", 0.36, 0.05, "gold", loc=(0, -0.06, 0.86), rot=(math.pi / 2, 0, 0), parent=root, major_segments=24, minor_segments=6)
    for i in range(5):
        a = -math.pi / 2 + (i - 2) * 0.5
        c.lathe(f"fleuron_{i}", [(0.0, 0.0), (0.075, 0.0), (0.05, 0.1), (0.02, 0.2), (0.0, 0.24)], "gold_bright", loc=(math.cos(a) * 0.44, -0.05, 0.88 + math.sin(a) * 0.34 + 0.1), rot=(0, math.pi / 2 - 0.2, 0), parent=root, segments=10)
    # Monogramme « R » stylisé en tubes dorés dans le médaillon.
    c.box("r_tige", (0.09, 0.07, 0.56), "gold", loc=(-0.16, -0.09, 0.02), parent=root, bevel=0.02, bevel_segments=2)
    c.box("r_barre", (0.34, 0.07, 0.09), "gold", loc=(0.02, -0.09, 0.25), parent=root, bevel=0.02, bevel_segments=2)
    c.box("r_barre_b", (0.34, 0.07, 0.09), "gold", loc=(0.02, -0.09, 0.03), parent=root, bevel=0.02, bevel_segments=2)
    c.box("r_jambe", (0.1, 0.07, 0.38), "gold", loc=(0.18, -0.09, -0.16), rot=(0, 0.5, 0), parent=root, bevel=0.02, bevel_segments=2)
    # Pendants de cristal sous l'écu.
    for i in range(5):
        x = (i - 2) * 0.22
        c.sphere(f"cristal_{i}", 0.065, "p20_crystal", loc=(x, -0.06, -0.76 - (2 - abs(i - 2)) * 0.07), parent=root, segments=8, rings=6, scale=(0.8, 0.8, 1.8))
    # Appliques lumineuses de part et d'autre.
    for sx in (-1, 1):
        c.sphere(f"lumiere_{sx}", 0.09, "p20_glow", loc=(sx * 0.78, -0.08, 0.28), parent=root, segments=10, rings=6)
        c.torus(f"lumiere_or_{sx}", 0.13, 0.025, "gold", loc=(sx * 0.78, -0.06, 0.28), rot=(math.pi / 2, 0, 0), parent=root, major_segments=16, minor_segments=5)
    c.export("prestige_wall_ornament", "public/models", uv=False)


def build_all() -> None:
    with _LowPoly():
        build_prestige_roulette_table()
        build_prestige_blackjack_table()
        build_prestige_poker_table()
        build_prestige_chandelier()
        build_prestige_column()
        build_prestige_lounge()
        build_prestige_carpet()
        build_prestige_wall_ornament()

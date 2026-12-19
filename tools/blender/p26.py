"""
Phase 26 — Le Belvédère : moquette et tapis créés avec Blender.

  belvedere_carpet.glb — grande moquette bleu nuit à liseré or (8,4 m × 12 m).
  belvedere_rug.glb    — tapis de la baie vitrée, bleu clair et or (3,2 m × 4 m).

Exportés dans public/models par build_all.py (CI). La scène 3D utilise ces
GLB quand ils existent, avec un repli procédural sinon. Un seul matériau par
maillage pour rester léger (budget draw calls).
"""

from __future__ import annotations

import p24
import common as c


def _mats() -> None:
    c.material("p26_carpet", "#1c335c", roughness=0.96)
    c.material("p26_carpet_light", "#2d4f80", roughness=0.94)
    c.material("p26_gold", "#e6c15c", roughness=0.3, metalness=0.9)
    c.material("p26_glow", "#ffd98a", emission="#ffcf6a", strength=1.8, roughness=0.4)


def build_carpet() -> None:
    c.reset()
    root = c.root("belvedere_carpet")
    _mats()
    # Grand tapis bleu nuit (un seul maillage) + deux liserés or (même matériau).
    w, d = 8.4, 12.0
    c.box("moquette", (w, d, 0.024), "p26_carpet", loc=(0, 0, 0.012), parent=root)
    for sx in (-1, 1):
        c.box(f"liseré_{sx}", (0.14, d - 0.5, 0.03), "p26_gold", loc=(sx * (w / 2 - 0.3), 0, 0.017), parent=root)
    for sy in (-1, 1):
        c.box(f"liseré_{sy}", (w - 0.5, 0.14, 0.03), "p26_gold", loc=(0, sy * (d / 2 - 0.3), 0.017), parent=root)
    c.export("belvedere_carpet", "public/models", uv=False)


def build_rug() -> None:
    c.reset()
    root = c.root("belvedere_rug")
    _mats()
    w, d = 3.4, 4.2
    c.box("tapis", (w, d, 0.03), "p26_carpet_light", loc=(0, 0, 0.015), parent=root)
    for sx in (-1, 1):
        c.box(f"bord_{sx}", (0.1, d - 0.3, 0.036), "p26_glow", loc=(sx * (w / 2 - 0.18), 0, 0.02), parent=root)
    # Motif central : losange doré.
    c.box("losange", (1.3, 1.3, 0.036), "p26_gold", loc=(0, 0, 0.022), parent=root)
    c.export("belvedere_rug", "public/models", uv=False)


def build_all() -> None:
    # Réutilise les garde-fous de densité de p24 pour rester léger.
    with p24._LowPoly():
        build_carpet()
        build_rug()


if __name__ == "__main__":
    build_all()

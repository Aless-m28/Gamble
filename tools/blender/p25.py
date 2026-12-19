"""
Phase 25 — Les deux danseuses du Cabaret d'Or.

Deux danseuses stylisées, bâties avec les mêmes pièces que les visiteurs de la
Phase 24 (silhouette, visage simple, mains avec doigts, coiffure), mais avec
des tenues de scène dédiées :

  danseuse_1.glb — robe de soirée rouge cramoisi, étole et bijoux dorés, chignon.
  danseuse_2.glb — robe à jupe évasée or et émeraude, châle clair, cheveux longs.

Les parties animées gardent les noms fixes ArmL, ArmR, Head, LegL, LegR et les
matériaux Suit, Vest, Skin, Hair, Shirt, Shoe, Gold, Hat, Tie pour être teintés
et animés par la scène 3D (cabaretDecor.ts).
"""

from __future__ import annotations

import p24

DANCERS = [
    {
        "name": "danseuse_1",
        "suit": "#a0152f",
        "vest": "#f2c14e",
        "shirt": "#fff3d6",
        "hair": "#1b120e",
        "skin": "#e7b891",
        "shoe": "#f2c14e",
        "tie": "#f6c453",
        "hat": "#f2c14e",
        "outfit": "evening",
        "hat_style": "none",
        "hair_style": "bun",
    },
    {
        "name": "danseuse_2",
        "suit": "#0f4a3c",
        "vest": "#e9c565",
        "shirt": "#fff7e6",
        "hair": "#4a2c16",
        "skin": "#c99268",
        "shoe": "#e9c565",
        "tie": "#f6c453",
        "hat": "#e9c565",
        "outfit": "dress",
        "hat_style": "none",
        "hair_style": "long",
    },
]


def build(variant: dict) -> None:
    p24.build(variant)


def build_all() -> None:
    # Réutilise les garde-fous de densité de p24 pour rester léger (budget draw calls).
    with p24._LowPoly():
        for variant in DANCERS:
            build(variant)


if __name__ == "__main__":
    build_all()

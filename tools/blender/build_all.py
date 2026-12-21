"""
Régénère tous les modèles GLB du Royale Casino avec Blender (bpy).

Prérequis : Blender 5.0 en module Python (bpy==5.0.1 sur Python 3.11) ou le
binaire `blender` (lancer alors : blender -b -P tools/blender/build_all.py).

Usage (depuis la racine du projet, pour écrire dans public/models) :
    python tools/blender/build_all.py                 # tout
    python tools/blender/build_all.py slots decor     # une partie seulement
    python tools/blender/build_all.py slots:classic-slots

Parties : textures, slots, tables, props, decor, characters, bonus, p12, p20, p24, p25, p26, p31, p33, p34, p35.
"""

from __future__ import annotations

import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Le projet est la racine (dossier qui contient public/) : on s'y place pour
# que les exports tombent dans public/models.
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
os.chdir(ROOT)

import common as c  # noqa: E402
import textures  # noqa: E402


def run(parts: list[str]) -> None:
    start = time.time()
    textures.make_all()
    for part in parts:
        name, _, arg = part.partition(":")
        t0 = time.time()
        if name == "slots":
            import slots

            themes = [t for t in slots.THEMES if not arg or t[0] == arg]
            for theme in themes:
                slots.build(theme)
        elif name == "tables":
            import tables

            tables.build_all()
        elif name == "props":
            import props

            props.build_all()
        elif name == "decor":
            import decor

            decor.build_all()
        elif name == "bonus":
            import bonus

            bonus.build_all()
        elif name == "characters":
            import characters

            characters.build_all()
        elif name == "p12":
            import p12

            p12.build_all()
        elif name == "p20":
            import p20

            p20.build_all()
        elif name == "p24":
            import p24

            p24.build_all()
        elif name == "p25":
            import p25

            p25.build_all()
        elif name == "p26":
            import p26

            p26.build_all()
        elif name == "p31":
            import p31

            p31.build_all()
        elif name == "p33":
            import p33

            p33.build_all()
        elif name == "p34":
            import p34

            p34.build_all()
        elif name == "p35":
            import p35

            p35.build_all()
        elif name == "textures":
            pass
        else:
            raise SystemExit(f"Partie inconnue : {name}")
        print(f"== {part} terminé en {time.time() - t0:.1f} s")
    print(f"== Terminé en {time.time() - start:.1f} s — modèles dans public/models")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("-") and a != os.path.basename(__file__)]
    run(args or ["slots", "tables", "props", "decor", "characters", "bonus", "p12", "p20", "p24", "p25", "p26", "p31", "p33", "p34", "p35"])

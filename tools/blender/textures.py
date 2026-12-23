"""
Textures procédurales PBR du Royale Casino, générées avec NumPy puis
enregistrées en PNG et intégrées dans les fichiers GLB par Blender.

Chaque texture est une image carrée (256 ou 512 px) sans couture :
marbre blanc, marbre noir, bois, cuir, tapis de velours.
"""

from __future__ import annotations

import os

import bpy
import numpy as np

import common

TEX_DIR = f"/tmp/royale_blender_tex_{os.getuid()}"


def _fbm(size: int, seed: int, octaves: int = 5, base: int = 4) -> np.ndarray:
    """Bruit fractal sans couture (interpolation douce d'une grille aléatoire)."""
    rng = np.random.default_rng(seed)
    total = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for o in range(octaves):
        n = base * (2**o)
        grid = rng.random((n, n), dtype=np.float32)
        ys = np.linspace(0, n, size, endpoint=False)
        xs = np.linspace(0, n, size, endpoint=False)
        yi = ys.astype(int)
        xi = xs.astype(int)
        yf = (ys - yi)[:, None]
        xf = (xs - xi)[None, :]
        yf = yf * yf * (3 - 2 * yf)
        xf = xf * xf * (3 - 2 * xf)
        y0 = yi % n
        y1 = (yi + 1) % n
        x0 = xi % n
        x1 = (xi + 1) % n
        a = grid[np.ix_(y0, x0)]
        b = grid[np.ix_(y0, x1)]
        c = grid[np.ix_(y1, x0)]
        d = grid[np.ix_(y1, x1)]
        total += amp * ((a * (1 - xf) + b * xf) * (1 - yf) + (c * (1 - xf) + d * xf) * yf)
        norm += amp
        amp *= 0.5
    return total / norm


def _save(name: str, arr: np.ndarray) -> str:
    """Enregistre un tableau (h, w, 3) sRGB 0..1 en PNG via Blender."""
    os.makedirs(TEX_DIR, exist_ok=True)
    path = os.path.join(TEX_DIR, f"{name}.jpg")
    h, w, _ = arr.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(arr, 0.0, 1.0)
    # Blender attend les pixels en linéaire : on convertit depuis le sRGB.
    lin = np.where(rgba[:, :, :3] <= 0.04045, rgba[:, :, :3] / 12.92, ((rgba[:, :, :3] + 0.055) / 1.055) ** 2.4)
    rgba[:, :, :3] = lin
    img = bpy.data.images.new(name, width=w, height=h, alpha=False)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = "JPEG"
    try:
        bpy.context.scene.render.image_settings.file_format = "JPEG"
        bpy.context.scene.render.image_settings.quality = 88
    except Exception:
        pass
    img.save()
    bpy.data.images.remove(img)
    common.IMAGES[name] = path
    return path


def _veins(size: int, seed: int, sharp: float = 9.0) -> np.ndarray:
    """Réseau de veines sinueux (0..1) pour le marbre."""
    n = _fbm(size, seed, octaves=5, base=3)
    n2 = _fbm(size, seed + 17, octaves=4, base=6)
    v = np.abs(np.sin((n * 4.0 + n2 * 2.5) * np.pi))
    return np.clip((v**sharp) * 1.6, 0.0, 1.0)


def make_all() -> None:
    size = 256

    # ---- Marbre blanc : fond ivoire, veines grises et filets dorés.
    base = np.ones((size, size, 3), dtype=np.float32)
    noise = _fbm(size, 11, 4, 5)
    base[:, :, 0] = 0.90 + noise * 0.08
    base[:, :, 1] = 0.88 + noise * 0.08
    base[:, :, 2] = 0.84 + noise * 0.08
    veins = _veins(size, 23, 7.0)[:, :, None]
    grey = np.array([0.48, 0.46, 0.44], dtype=np.float32)
    base = base * (1 - veins * 0.55) + grey * veins * 0.55
    gold_v = _veins(size, 71, 16.0)[:, :, None]
    gold = np.array([0.82, 0.66, 0.34], dtype=np.float32)
    base = base * (1 - gold_v * 0.5) + gold * gold_v * 0.5
    _save("marble_white", base)

    # ---- Marbre noir : fond anthracite, veines claires et dorées.
    base = np.zeros((size, size, 3), dtype=np.float32)
    noise = _fbm(size, 31, 4, 5)
    v = 0.035 + noise * 0.05
    base[:, :, 0] = v
    base[:, :, 1] = v
    base[:, :, 2] = v * 1.15
    veins = _veins(size, 53, 8.0)[:, :, None]
    light = np.array([0.62, 0.58, 0.52], dtype=np.float32)
    base = base * (1 - veins * 0.65) + light * veins * 0.65
    gold_v = _veins(size, 97, 18.0)[:, :, None]
    base = base * (1 - gold_v * 0.7) + gold * gold_v * 0.7
    _save("marble_black", base)

    # ---- Bois : veines étirées, brun ambré.
    rng = np.random.default_rng(7)
    x = np.linspace(0, 1, size, endpoint=False)[None, :]
    y = np.linspace(0, 1, size, endpoint=False)[:, None]
    grain = _fbm(size, 5, 4, 8)
    stretch = np.sin((x * 9.0 + grain * 2.2) * (2 * np.pi) + np.sin(y * (2 * np.pi) * 2) * 0.5)
    streak = _fbm(size, 13, 3, 24)
    dark = np.array([0.23, 0.12, 0.05], dtype=np.float32)
    light = np.array([0.52, 0.32, 0.16], dtype=np.float32)
    t = np.clip((stretch * 0.5 + 0.5) * 0.6 + streak * 0.5, 0, 1)[:, :, None]
    wood = dark * (1 - t) + light * t
    _save("wood", wood)

    # ---- Cuir : grain fin, rouge sombre.
    n1 = _fbm(size, 3, 5, 16)
    n2 = _fbm(size, 41, 3, 32)
    t = np.clip(n1 * 0.65 + n2 * 0.35, 0, 1)[:, :, None]
    dark = np.array([0.24, 0.035, 0.04], dtype=np.float32)
    light = np.array([0.48, 0.09, 0.08], dtype=np.float32)
    leather = dark * (1 - t) + light * t
    _save("leather", leather)

    # ---- Tapis : velours bordeaux à médaillons dorés.
    cell = 32
    gx = (np.arange(size) % cell) / cell - 0.5
    gy = (np.arange(size) // cell) / cell - 0.5
    X, Y = np.meshgrid(gx, gy)
    d = np.sqrt(X * X + Y * Y)
    motif = np.clip(1.0 - np.abs(d - 0.28) * 9.0, 0, 1) + np.clip(0.7 - d, 0, 1) * 1.2
    motif = np.clip(motif, 0, 1)[:, :, None]
    red = np.array([0.36, 0.03, 0.06], dtype=np.float32)
    gold = np.array([0.72, 0.52, 0.2], dtype=np.float32)
    carpet = red * (1 - motif * 0.75) + gold * motif * 0.75
    _save("carpet", carpet)

    # ---- Étape 4 : cartes de normales PBR (grain de peau, trame des tissus, cheveux).
    # Données linéaires, sans couture, encodées en PNG Non-Color pour glTF.
    def save_normal(name: str, height: np.ndarray, strength: float) -> None:
        gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength * size * 0.05
        gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength * size * 0.05
        nx = -gx
        ny = -gy
        nz = np.ones_like(height)
        ln = np.sqrt(nx * nx + ny * ny + nz * nz)
        rgb = np.stack([(nx / ln) * 0.5 + 0.5, (ny / ln) * 0.5 + 0.5, (nz / ln) * 0.5 + 0.5], axis=-1)
        rgb = np.clip(rgb, 0.0, 1.0)
        path = os.path.join(TEX_DIR, f"{name}.png")
        os.makedirs(TEX_DIR, exist_ok=True)
        rgba = np.ones((size, size, 4), dtype=np.float32)
        # Les normales sont déjà linéaires : on écrit les pixels tels quels.
        rgba[:, :, :3] = rgb
        img = bpy.data.images.new(name, width=size, height=size, alpha=False)
        img.colorspace_settings.name = "Non-Color"
        img.pixels.foreach_set(rgba.ravel())
        img.filepath_raw = path
        img.file_format = "PNG"
        img.save()
        bpy.data.images.remove(img)
        common.IMAGES[name] = path

    rngn = np.random.default_rng(404)
    yy, xx = np.meshgrid(np.linspace(0, 1, size, endpoint=False), np.linspace(0, 1, size, endpoint=False), indexing="ij")
    # Peau : pores fins + micro-relief doux.
    skin_h = _fbm(size, 91, 3, 24) * 0.6 + rngn.random((size, size)).astype(np.float32) * 0.4
    save_normal("skin_normal", skin_h, 1.6)
    # Tissu / smoking : trame croisée de grain fin.
    fabric_h = (np.sin(xx * np.pi * 2 * 40) * 0.35 + np.sin(yy * np.pi * 2 * 40) * 0.35
                + np.sin((xx + yy) * np.pi * 2 * 64) * 0.12 + _fbm(size, 117, 3, 12) * 0.5)
    save_normal("fabric_normal", fabric_h, 1.9)
    # Cheveux : stries allongées et ondulées.
    hair_h = np.sin((yy * 7.0 + _fbm(size, 131, 3, 6) * 2.2) * np.pi * 2) * 0.55 + _fbm(size, 137, 3, 28) * 0.45
    save_normal("hair_normal", hair_h, 2.2)

# Phase 54 — Visibilité des machines à sous

Correctif : les 12 machines de la Salle des Machines à Sous restent visibles en qualité faible et élevée.

- `HallScene.setQuality` n'en masque plus 8 en qualité faible ; chaque machine bascule via `setLowQuality`.
- Qualité faible : proxy fusionné par machine (panneau-enseigne, cagnotte, rouleaux, 1 appel de rendu).
- Qualité élevée : panneau-enseigne agrandi, jackpot progressif de Cosmic Jackpot affiché, ornements et accents par machine.

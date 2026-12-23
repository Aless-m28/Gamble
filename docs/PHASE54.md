# Phase 54 — Visibilité des machines à sous

Correctif : les 12 machines de la Salle des Machines à Sous restent visibles en qualité faible et élevée.

## Cause

- `HallScene.setQuality` masquait 8 machines sur 12 en qualité faible (`group.visible = !low || mi >= 8`).
- Le panneau-enseigne et la cagnotte progressive étaient trop petits pour être lus de loin.

## Correctif

- `HallScene.setQuality` n'en masque plus aucune : chaque machine bascule via `setLowQuality(low)`.
- Qualité faible : proxy fusionné par machine (corps, or, accent, panneau-enseigne, cagnotte à jour, rouleaux fixes) en 1 maillage / 1 appel ; la machine active repasse en détaillé pour les rouleaux animés.
- Qualité élevée : panneau-enseigne agrandi (nom en gros, « JACKPOT PROGRESSIF » + montant, clignotants en chenillard), accent et ornement de sommet propres à chaque machine fusionnés sans appel supplémentaire.
- Jackpot progressif : montant lu dans `useWallet` (clé `ROOM_JACKPOT_KEY` pour la machine à jackpot commun), redessiné toutes les 0,18 s.

## Vérification sur le site déployé

Site : https://aless-m28.github.io/Gamble/ (workflow Pages réussi sur `ae5c373`).

- Qualité faible, entrée de la salle : **41 draw calls, 14 914 triangles** ; les 12 machines sont visibles.
- Qualité faible, près de Cosmic Jackpot : panneau « COSMIC JACKPOT / JACKPOT PROGRESSIF / 300 RC » lisible, prompt « E Play “Cosmic Jackpot” ».
- Overlay ouvert et tour joué en faible : solde 10 000 → 10 190 RC, jackpot Cosmic 300 → 301 RC, rouleaux arrêtés, résultat affiché.
- Qualité élevée, entrée : **142 draw calls, 107 413 triangles** (budgets ≤ 150 / ≤ 150 000) ; les 12 machines sont visibles.
- Qualité élevée, près de Cosmic Jackpot : 301 RC affiché, identités et enseignes lisibles (Cosmic Jackpot, Royal Five, Double Bonus, Neon Nights, Classic Slots, Lucky Seven, etc.).

Captures : `shots/deploy-slots-low-entrance-clean.png`, `shots/deploy-slots-low-inside.png`, `shots/deploy-slots-low-approach.png`, `shots/deploy-slots-low-overlay-open2.png`, `shots/deploy-slots-low-overlay-spun.png`, `shots/deploy-slots-high-entrance-clean.png`, `shots/deploy-slots-high-entrance.png` (panneau perf), `shots/deploy-slots-high-inside.png`, `shots/deploy-slots-high-close3.png`.

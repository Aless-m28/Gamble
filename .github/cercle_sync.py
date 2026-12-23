#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Synchro ciblée de l'étape 3 du Cercle (catalogue, moteur de succès, serveur, tests)."""
import io
import sys


def read(root, rel):
    return io.open(root + '/' + rel, encoding='utf-8').read()


def write(root, rel, text):
    io.open(root + '/' + rel, 'w', encoding='utf-8', newline='\n').write(text)


def patch(root, rel, pairs):
    s = read(root, rel)
    for old, new in pairs:
        n = s.count(old)
        if n != 1:
            raise SystemExit('%s : motif trouve %d fois : %r' % (rel, n, old[:60]))
        s = s.replace(old, new, 1)
    write(root, rel, s)


root = sys.argv[1] if len(sys.argv) > 1 else '.'

# 1. Catalogue : contexte de succès.
patch(root, 'src/progression/catalog.ts', [(
    "  turfForecastWins?: number;\n}",
    "  turfForecastWins?: number;\n  /** \u00c9tape 3 \u2014 Le Cercle : mains jou\u00e9es, royale et relances gagnantes au Caribbean Stud, s\u00e9rie au Casino War. */\n"
    "  cercleHandsPlayed?: number;\n  cercleCaribbeanRoyals?: number;\n  cercleCaribbeanQualifiedWins?: number;\n  cercleWarBestStreak?: number;\n}",
)])

# 2. Moteur de progression : import, type du contexte, valeurs lues dans l'instantané carrière.
patch(root, 'src/progression/engine.ts', [
    ("import './turfAchievements';", "import './turfAchievements';\nimport './cercleAchievements';"),
    (
        "  const ctx: AchievementContext & { studRoyalFlushes?: number; studLowPairWins?: number; turfWins?: number; turfForecastWins?: number } = {",
        "  const ctx: AchievementContext & {\n"
        "    studRoyalFlushes?: number; studLowPairWins?: number; turfWins?: number; turfForecastWins?: number;\n"
        "    cercleHandsPlayed?: number; cercleCaribbeanRoyals?: number; cercleCaribbeanQualifiedWins?: number; cercleWarBestStreak?: number;\n"
        "  } = {",
    ),
    (
        "    turfWins: getCareerSnapshot().turfWins,\n    turfForecastWins: getCareerSnapshot().turfForecastWins,\n  };",
        "    turfWins: getCareerSnapshot().turfWins,\n    turfForecastWins: getCareerSnapshot().turfForecastWins,\n"
        "    cercleHandsPlayed: getCareerSnapshot().cercleHandsPlayed,\n"
        "    cercleCaribbeanRoyals: getCareerSnapshot().cercleCaribbeanRoyals,\n"
        "    cercleCaribbeanQualifiedWins: getCareerSnapshot().cercleCaribbeanQualifiedWins,\n"
        "    cercleWarBestStreak: getCareerSnapshot().cercleWarBestStreak,\n  };",
    ),
])

# 3. Instantané carrière.
patch(root, 'src/games/phase20/careerSnapshot.ts', [
    (
        "  turfWins: number;\n  turfForecastWins: number;\n}",
        "  turfWins: number;\n  turfForecastWins: number;\n"
        "  // \u00c9tape 3 \u2014 Le Cercle : mains jou\u00e9es, royale et relances gagnantes au Caribbean Stud, s\u00e9rie au Casino War.\n"
        "  cercleHandsPlayed: number;\n  cercleCaribbeanRoyals: number;\n  cercleCaribbeanQualifiedWins: number;\n  cercleWarBestStreak: number;\n}",
    ),
    (
        "  turfWins: 0,\n  turfForecastWins: 0,\n};",
        "  turfWins: 0,\n  turfForecastWins: 0,\n"
        "  cercleHandsPlayed: 0,\n  cercleCaribbeanRoyals: 0,\n  cercleCaribbeanQualifiedWins: 0,\n  cercleWarBestStreak: 0,\n};",
    ),
])

# 4. Store des tables : appel de recordCercleHand à chaque main terminée.
patch(root, 'src/games/cercle/cercleTableStore.ts', [
    ("} from '../casinoWar';\n", "} from '../casinoWar';\nimport { recordCercleHand } from './cercleCareer';\n"),
    (
        "            : '',\n    }));\n  },\n\n  raise: () => {",
        "            : '',\n    }));\n    if (st.stage !== 'tie' && settlement) {\n"
        "      recordCercleHand({ game: 'casinowar', warWin: settlement.result === 'win' });\n    }\n  },\n\n  raise: () => {",
    ),
    (
        "      dealerRevealed: 5,\n      stage: 'result',\n      notice: csNotice(settled, st.playerCards, st.dealerCards),\n    });\n  },\n\n  fold: () => {",
        "      dealerRevealed: 5,\n      stage: 'result',\n      notice: csNotice(settled, st.playerCards, st.dealerCards),\n    });\n"
        "    recordCercleHand({\n      game: 'caribbeanstud',\n      royalFlush: evaluateFive(st.playerCards).category === 9,\n"
        "      qualifiedWin: settled.action === 'raise' && settled.qualified && settled.result === 'win',\n    });\n  },\n\n  fold: () => {",
    ),
    (
        "      dealerRevealed: 5,\n      stage: 'result',\n      notice: csNotice(settled, st.playerCards, st.dealerCards),\n    });\n  },\n\n  surrender: () => {",
        "      dealerRevealed: 5,\n      stage: 'result',\n      notice: csNotice(settled, st.playerCards, st.dealerCards),\n    });\n"
        "    recordCercleHand({ game: 'caribbeanstud', royalFlush: evaluateFive(st.playerCards).category === 9 });\n  },\n\n  surrender: () => {",
    ),
    (
        "      stage: 'result',\n      notice: warNotice(settled, st.playerCards, st.dealerCards),\n    });\n  },\n\n  goToWar: () => {",
        "      stage: 'result',\n      notice: warNotice(settled, st.playerCards, st.dealerCards),\n    });\n"
        "    recordCercleHand({ game: 'casinowar', warWin: false });\n  },\n\n  goToWar: () => {",
    ),
    (
        "      dealerRevealed: st.dealerCards.length,\n      stage: 'result',\n      notice: warNotice(settled, st.playerCards, st.dealerCards),\n    });\n  },\n\n  nextHand: () => {",
        "      dealerRevealed: st.dealerCards.length,\n      stage: 'result',\n      notice: warNotice(settled, st.playerCards, st.dealerCards),\n    });\n"
        "    recordCercleHand({ game: 'casinowar', warWin: settled.result === 'win' });\n  },\n\n  nextHand: () => {",
    ),
])

# 5. Tests du Cercle : imports, succès pré-acquis isolés, cinq nouveaux tests.
TEST_APPEND = """
describe('\u00c9tape 3 \u2014 Le Cercle : quatre succ\u00e8s et compteurs carri\u00e8re', () => {
  beforeEach(() => {
    useProfile.getState().resetProfile();
    resetCercleCounters();
  });

  it('les quatre succ\u00e8s du Cercle sont dans le catalogue avec un nom, une ic\u00f4ne, une XP et une r\u00e9compense', () => {
    const ids = [
      'ach-p51-cercle-member',
      'ach-p51-cercle-war-streak',
      'ach-p51-cercle-caribbean-qualified-loss',
      'ach-p51-cercle-caribbean-royal',
    ];
    for (const id of ids) {
      const def = achievementDef(id);
      expect(def, id).toBeDefined();
      expect(def!.progress).toBeTypeOf('function');
      expect(def!.name.length).toBeGreaterThan(3);
      expect(def!.icon.length).toBeGreaterThan(0);
      expect(def!.xp).toBeGreaterThan(0);
      expect(def!.reward).toBeGreaterThan(0);
    }
    expect(achievementDef('ach-p51-cercle-war-streak')!.progress({} as never).target).toBe(3);
  });

  it('une premi\u00e8re main d\u00e9bloque Membre du Cercle seulement', () => {
    recordCercleHand({ game: 'caribbeanstud' });
    const profile = useProfile.getState().profile;
    expect(getCercleCounters().handsPlayed).toBe(1);
    expect(profile.achievements['ach-p51-cercle-member']).toBeDefined();
    expect(profile.achievements['ach-p51-cercle-war-streak']).toBeUndefined();
    expect(profile.achievements['ach-p51-cercle-caribbean-qualified-loss']).toBeUndefined();
    expect(profile.achievements['ach-p51-cercle-caribbean-royal']).toBeUndefined();
    expect(useProfile.getState().toasts.some((t) => t.kind === 'achievement' && t.text.includes('Membre du Cercle'))).toBe(true);
  });

  it('trois batailles gagn\u00e9es d\u2019affil\u00e9e au Casino War d\u00e9bloquent la s\u00e9rie ; une perte la remet \u00e0 z\u00e9ro', () => {
    recordCercleHand({ game: 'casinowar', warWin: true });
    recordCercleHand({ game: 'casinowar', warWin: true });
    expect(getCercleCounters().warStreak).toBe(2);
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-war-streak']).toBeUndefined();
    recordCercleHand({ game: 'casinowar', warWin: true });
    expect(getCercleCounters().warStreak).toBe(3);
    expect(getCercleCounters().warBestStreak).toBe(3);
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-war-streak']).toBeDefined();
    recordCercleHand({ game: 'casinowar', warWin: false });
    expect(getCercleCounters().warStreak).toBe(0);
    expect(getCercleCounters().warBestStreak).toBe(3);
  });

  it('relance gagnante contre un croupier qualifi\u00e9 et quinte flush royale d\u00e9bloquent leurs succ\u00e8s', () => {
    recordCercleHand({ game: 'caribbeanstud', qualifiedWin: true });
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-caribbean-qualified-loss']).toBeDefined();
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-caribbean-royal']).toBeUndefined();
    recordCercleHand({ game: 'caribbeanstud', royalFlush: true });
    expect(getCercleCounters().caribbeanRoyals).toBe(1);
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-caribbean-royal']).toBeDefined();
  });

  it('une main jou\u00e9e au store (abandon au Caribbean Stud) enregistre une main du Cercle', () => {
    store().enter('caribbeanstud', 'cercle-caribbeanstud-1');
    store().setChip(25);
    store().addBet('ante');
    store().deal();
    store().fold();
    expect(getCercleCounters().handsPlayed).toBe(1);
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-member']).toBeDefined();
  });
});
"""
patch(root, 'src/games/__tests__/cercle.test.ts', [
    (
        "import { QUICK_HELP } from '../../ui/table/tableHelp';",
        "import { QUICK_HELP } from '../../ui/table/tableHelp';\n"
        "import { achievementDef } from '../../progression/catalog';\n"
        "import { useProfile } from '../../progression/profileStore';\n"
        "import {\n  getCercleCounters,\n  recordCercleHand,\n  resetCercleCounters,\n} from '../cercle/cercleCareer';",
    ),
    (
        "  useCercleTableStore.getState().leave();\n  setCercleRng(createRng(5101));\n});",
        "  useCercleTableStore.getState().leave();\n  useProfile.getState().resetProfile();\n  resetCercleCounters();\n"
        "  // Succ\u00e8s \u00ab Membre du Cercle \u00bb d\u00e9j\u00e0 acquis : ces tests de moteur ne m\u00eal\u00e8lent pas les r\u00e9compenses de succ\u00e8s au solde.\n"
        "  useProfile.setState((s) => ({\n    profile: {\n      ...s.profile,\n"
        "      achievements: { ...s.profile.achievements, 'ach-p51-cercle-member': 1 },\n    },\n  }));\n"
        "  setCercleRng(createRng(5101));\n});",
    ),
])
s = read(root, 'src/games/__tests__/cercle.test.ts')
if s.count("describe('\u00c9tape 3 \u2014 Le Cercle") > 0:
    raise SystemExit('test : deja patche')
write(root, 'src/games/__tests__/cercle.test.ts', s + TEST_APPEND)

# 6. Serveur : miroir des quatre succès dans ACH_RAW (modification ciblée).
patch(root, 'server/src/progression.js', [(
    "'turfForecastWins', 1],\n];",
    "'turfForecastWins', 1],\n"
    "  // \u00c9tape 3 \u2014 Le Cercle.\n"
    "  ['ach-p51-cercle-member', 'Membre du Cercle', '\U0001F3A9', 60, 120, 'cercleHandsPlayed', 1],\n"
    "  ['ach-p51-cercle-war-streak', 'Trois batailles d\u2019affil\u00e9e', '\u2694\ufe0f', 120, 250, 'cercleWarBestStreak', 3],\n"
    "  ['ach-p51-cercle-caribbean-qualified-loss', 'Relance payante', '\U0001F0CF', 110, 220, 'cercleCaribbeanQualifiedWins', 1],\n"
    "  ['ach-p51-cercle-caribbean-royal', 'Royale au Cercle', '\U0001F451', 180, 500, 'cercleCaribbeanRoyals', 1],\n];",
)])

print('cercle-sync ok')

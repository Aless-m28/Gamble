import { rankDef, rankProgress } from '../../games/phase26/rank';
import { useRankStore } from '../../games/phase26/rankStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

/** Phase 26 — badge de rang du joueur (barre du haut, menu, profil). */
export default function RankBadge({ compact = false }: { compact?: boolean }) {
  const xp = useRankStore((s) => s.xp);
  const lang = usePolish((s) => s.lang);
  const prog = rankProgress(xp);
  const def = rankDef(prog.rank);
  const name = L(lang, def.nameFr, def.nameEn);
  return (
    <div
      className={`p26-rank${compact ? ' p26-rank--compact' : ''}`}
      title={L(
        lang,
        `Rang ${def.rank} — ${def.nameFr} · ${xp} XP de rang`,
        `Rank ${def.rank} — ${def.nameEn} · ${xp} rank XP`,
      )}
      data-testid="rank-badge"
      data-rank={def.rank}
    >
      <span className="p26-rank__emblem" aria-hidden="true">{def.emblem}</span>
      <span className="p26-rank__text">
        <strong>{L(lang, `Rang ${def.rank}`, `Rank ${def.rank}`)}</strong>
        {!compact && <small>{name}</small>}
      </span>
      {!compact && (
        <span className="p26-rank__bar" aria-hidden="true">
          <i style={{ width: `${Math.round(prog.ratio * 100)}%` }} />
        </span>
      )}
    </div>
  );
}

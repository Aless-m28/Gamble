import { useEffect, useMemo, useState } from 'react';
import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import { useProfile } from '../../progression/profileStore';
import { AVATAR_EMOJI, colorValue, frameValue, levelProgress, titleLabel } from '../../progression/catalog';
import {
  useMeta, currentAccountLevel,
} from '../../games/meta/metaStore';
import {
  PASS_TIER_COUNT, PASS_XP_PER_TIER, PASS_PREMIUM_PRICE, PASS_TIERS, passProgress, passRewardLabel, unclaimedCount,
  type PassReward,
} from '../../games/meta/battlePass';
import {
  EVENT_QUEST_STEPS, JACKPOT_HOURS_BONUS, canClaimJackpotBonus, eventBoard, formatCountdown, questStepState,
} from '../../games/meta/liveEvents';
import {
  META_CATEGORIES, effectivePrice, filterShop, metaShopItem, previewItem, type MetaCategory, type MetaShopItem, type ShopSort,
} from '../../games/meta/shop';
import {
  ALBUM_CARDS, ALBUM_TOTAL, COMPLETION_REWARDS, CRAFT_COST, RARITIES, albumCard, canClaimCompletion, cardsOfRarity,
  type AlbumPersisted, type CardRarity,
} from '../../games/meta/album';
import { buildShowcaseStats, showcaseLook } from '../../games/meta/profile';

type Tab = 'pass' | 'events' | 'shop' | 'album' | 'profile';

const TABS: Array<{ id: Tab; icon: string; label: string }> = [
  { id: 'pass', icon: '🎫', label: 'Saison & Pass' },
  { id: 'events', icon: '⚡', label: 'Événements live' },
  { id: 'shop', icon: '🛍️', label: 'Boutique' },
  { id: 'album', icon: '📚', label: 'Album' },
  { id: 'profile', icon: '👤', label: 'Profil & vitrine' },
];

function rewardChip(r: PassReward): string {
  if (r.kind === 'rc') return `+${r.amount} RC`;
  if (r.kind === 'fragment') return `+${r.amount} fragments`;
  if (r.kind === 'card') return `🃏 Carte ${r.value === 'epic' ? 'épique+' : 'rare+'}`;
  return `🎁 ${passRewardLabel(r.value)}`;
}

export default function MetaHub({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('pass');
  const balance = useWallet((s) => s.balance);
  const meta = useMeta();
  const season = meta.season();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const prog = passProgress(meta.pass);
  const seasonEnd = Math.max(0, season.endAt - now);
  const unclaimed = unclaimedCount(meta.pass);

  return (
    <div className="modal bonus-modal meta-modal" role="dialog" aria-modal="true" aria-labelledby="meta-title">
      <div className="modal__card modal__card--wide bonus-card meta-card">
        <div className="bonus-head meta-head">
          <div>
            <p className="modal__eyebrow">{season.theme} · Saison {season.number}</p>
            <h2 id="meta-title" className="modal__title">Saison 1 · {season.name}</h2>
            <p className="meta-sub">Fin de saison dans <b>{formatCountdown(seasonEnd)}</b> · Pass palier {prog.tier}/{PASS_TIER_COUNT}{unclaimed > 0 ? ` · ${unclaimed} récompense(s) à réclamer` : ''}</p>
          </div>
          <div className="bonus-head__right">
            <span className="bonus-wallet">💰 {formatChips(balance)} RC</span>
            <button type="button" className="prog-close" aria-label="Fermer le pass et les événements" onClick={onClose}>✕</button>
          </div>
        </div>
        <div className="bonus-tabs" role="tablist" aria-label="Saison, événements, boutique, album, profil">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`bonus-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => { audio.unlock(); audio.click(); setTab(t.id); }}
            >
              <span aria-hidden="true">{t.icon}</span> {t.label}
            </button>
          ))}
        </div>
        <div className="bonus-body meta-body">
          {tab === 'pass' && <PassPanel prog={prog} balance={balance} />}
          {tab === 'events' && <EventsPanel now={now} />}
          {tab === 'shop' && <ShopPanel balance={balance} now={now} />}
          {tab === 'album' && <AlbumPanel />}
          {tab === 'profile' && <ProfilePanel />}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ PASS
function PassPanel({ prog, balance }: { prog: ReturnType<typeof passProgress>; balance: number }) {
  const pass = useMeta((s) => s.pass);
  const claim = useMeta((s) => s.claimPassReward);
  const buyPremium = useMeta((s) => s.buyPremiumPass);
  const getMultiplier = useMeta((s) => s.passXpMultiplier);
  const m = getMultiplier();
  const [notice, setNotice] = useState<string | null>(null);
  const act = (fn: () => { ok: boolean; error?: string }) => {
    audio.unlock();
    const r = fn();
    if (!r.ok) { audio.error(); setNotice(r.error ?? 'Action impossible.'); } else { audio.chip(); setNotice(null); }
  };
  return (
    <div className="meta-pass">
      <div className="meta-season" style={{ background: `linear-gradient(120deg, ${'#ff3d6e'}33, #15111c 55%, #ffd45e22)` }}>
        <div>
          <h3>Battle pass cosmétique · 100 % virtuel</h3>
          <p>{PASS_TIER_COUNT} paliers · {PASS_XP_PER_TIER} XP par palier · XP gagnée par toutes les activités (slots, tables, bonus, missions). Aucun avantage de jeu, uniquement des cosmétiques et des Royal Chips virtuels.</p>
          <p className="meta-xp">XP de pass : <b>{pass.xp}</b> / {PASS_TIER_COUNT * PASS_XP_PER_TIER}{m.multiplier > 1 ? ` · bonus actif ×${m.multiplier} (${m.labels.join(', ')})` : ''}</p>
          <div className="meta-bar"><span style={{ width: `${Math.round(prog.ratio * 100)}%` }} /></div>
          <p className="meta-small">{prog.maxed ? 'Pass terminé — toutes les récompenses sont accessibles.' : `Palier ${prog.tier} → ${prog.next?.tier} : ${prog.into}/${prog.need} XP`}</p>
        </div>
        <div className="meta-premium">
          {pass.premium ? (
            <span className="meta-badge is-on">✨ Pass premium actif</span>
          ) : (
            <>
              <span className="meta-badge">Piste gratuite active</span>
              <button type="button" className="btn btn--gold" disabled={balance < PASS_PREMIUM_PRICE} onClick={() => act(buyPremium)}>
                👑 Débloquer le premium · {PASS_PREMIUM_PRICE} RC virtuels
              </button>
              <small>Paiement en Royal Chips virtuels uniquement. Aucune monnaie réelle.</small>
            </>
          )}
        </div>
      </div>
      {notice && <p className="bonus-notice" role="alert">{notice}</p>}
      <div className="meta-tiers" role="list">
        {PASS_TIERS.map((t) => {
          const reached = prog.tier >= t.tier;
          const freeClaimed = pass.claimedFree.includes(t.tier);
          const premClaimed = pass.claimedPremium.includes(t.tier);
          return (
            <div key={t.tier} role="listitem" className={`meta-tier${reached ? ' is-reached' : ''}${t.tier === prog.tier ? ' is-current' : ''}`}>
              <div className="meta-tier__num">Palier {t.tier}<small>{t.xpNeeded} XP</small></div>
              <div className="meta-tier__track">
                <button type="button" className={`meta-reward${freeClaimed ? ' is-claimed' : reached ? ' is-ready' : ''}`} disabled={!reached || freeClaimed}
                  onClick={() => act(() => claim(t.tier, 'free'))}>
                  <small>Gratuit</small><span>{rewardChip(t.free)}</span>{freeClaimed ? <em>✓ réclamé</em> : reached ? <em>Réclamer</em> : <em>🔒</em>}
                </button>
                <button type="button" className={`meta-reward is-premium${premClaimed ? ' is-claimed' : reached && pass.premium ? ' is-ready' : ''}`} disabled={!reached || premClaimed || !pass.premium}
                  onClick={() => act(() => claim(t.tier, 'premium'))}>
                  <small>Premium</small><span>{rewardChip(t.premium)}</span>{premClaimed ? <em>✓ réclamé</em> : !pass.premium ? <em>🔒 Premium</em> : reached ? <em>Réclamer</em> : <em>🔒</em>}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ ÉVÉNEMENTS
function EventsPanel({ now }: { now: number }) {
  const quest = useMeta((s) => s.quest);
  const lastJackpot = useMeta((s) => s.lastJackpotDay);
  const claimStep = useMeta((s) => s.claimQuestStep);
  const claimJackpot = useMeta((s) => s.claimJackpotBonus);
  const [notice, setNotice] = useState<string | null>(null);
  const board = eventBoard(now);
  const jackpot = canClaimJackpotBonus({ lastClaimDay: lastJackpot }, now);
  return (
    <div className="meta-events">
      {notice && <p className="bonus-notice" role="alert">{notice}</p>}
      <div className="meta-event-grid">
        {board.map(({ def, window }) => (
          <div key={def.id} className={`meta-event${window.active ? ' is-live' : ''}`} style={{ borderColor: window.active ? def.accent : undefined }}>
            <div className="meta-event__head">
              <b>{def.icon} {def.name}</b>
              <span className={`meta-live${window.active ? ' is-on' : ''}`}>{window.active ? 'EN DIRECT' : 'À VENIR'}</span>
            </div>
            <p>{def.description}</p>
            <p className="meta-small">
              {window.active ? <>Fin dans <b>{formatCountdown(window.msLeft)}</b> · multiplicateur d’XP ×{def.xpMultiplier}</> : <>Ouvre dans <b>{formatCountdown(window.msLeft)}</b></>}
            </p>
            {def.id === 'jackpot-hours' && (
              <button type="button" className="btn btn--gold btn--sm" disabled={!jackpot.ok}
                onClick={() => { const r = claimJackpot(); if (!r.ok) { audio.error(); setNotice(r.error ?? ''); } else { audio.chip(); setNotice(null); } }}>
                🔥 Bonus du jour · +{JACKPOT_HOURS_BONUS} RC
              </button>
            )}
            {def.id === 'event-quest' && (
              <div className="meta-quest">
                {EVENT_QUEST_STEPS.map((st) => {
                  const state = questStepState(st, quest.counters);
                  const claimed = quest.claimed.includes(st.id);
                  return (
                    <div key={st.id} className={`meta-quest__step${state.done ? ' is-done' : ''}`}>
                      <span>{claimed ? '✅' : state.done ? '🎁' : '⬜'} {st.label}</span>
                      <small>{state.value}/{state.target} · {st.reward.rc ? `+${st.reward.rc} RC ` : ''}{st.reward.passXp ? `+${st.reward.passXp} XP ` : ''}{st.reward.card ? '+carte ' : ''}{st.reward.fragments ? `+${st.reward.fragments} fragments` : ''}</small>
                      <button type="button" className="btn btn--ghost btn--sm" disabled={claimed || !state.done}
                        onClick={() => { const r = claimStep(st.id); if (!r.ok) { audio.error(); setNotice(r.error ?? ''); } else { audio.chip(); setNotice(null); } }}>
                        {claimed ? 'Réclamé' : 'Réclamer'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ BOUTIQUE
function ShopPanel({ balance, now }: { balance: number; now: number }) {
  const ownedItems = useMeta((s) => s.ownedItems);
  const showcase = useMeta((s) => s.showcase);
  const buy = useMeta((s) => s.buyShopItem);
  const equip = useMeta((s) => s.equipMeta);
  const season = useMeta((s) => s.season());
  const [cat, setCat] = useState<MetaCategory | 'all' | 'owned' | 'pass'>('all');
  const [sort, setSort] = useState<ShopSort>('price-asc');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [selected, setSelected] = useState<MetaShopItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const rows = useMemo(() => filterShop({ category: cat, sort, balance, owned: ownedItems, affordableOnly: false, season, now }), [cat, sort, balance, ownedItems, season, now]);
  const visible = ownedOnly ? rows.filter((r) => r.owned) : rows;
  const act = (fn: () => { ok: boolean; error?: string }) => {
    audio.unlock();
    const r = fn();
    if (!r.ok) { audio.error(); setNotice(r.error ?? 'Action impossible.'); } else { audio.chip(); setNotice(null); }
  };
  const preview = selected ? previewItem(selected) : null;
  const selectedPrice = selected ? effectivePrice(selected, season, now) : 0;
  const selectedOwned = selected ? ownedItems.includes(selected.id) || selected.id === 'coin-gold' || selected.id === 'back-classic' : false;
  const selectedEquipped = selected ? (selected.category === 'coin' ? showcase.coin === selected.id : selected.category === 'cardback' ? showcase.cardBack === selected.id : selected.category === 'banner' ? showcase.banner === selected.id : selected.category === 'frame' ? showcase.frame === selected.value : selected.category === 'title' ? showcase.title === selected.value : showcase.pinned === selected.id) : false;
  return (
    <div className="meta-shop">
      <div className="meta-shop__bar">
        <div className="meta-chips" role="group" aria-label="Filtrer par rayon">
          <button type="button" className={`bonus-tab${cat === 'all' ? ' is-active' : ''}`} onClick={() => setCat('all')}>Tout</button>
          {META_CATEGORIES.map((c) => (
            <button key={c.id} type="button" className={`bonus-tab${cat === c.id ? ' is-active' : ''}`} onClick={() => setCat(c.id)}>{c.icon} {c.label}</button>
          ))}
          <button type="button" className={`bonus-tab${cat === 'owned' ? ' is-active' : ''}`} onClick={() => setCat('owned')}>Mes objets</button>
          <button type="button" className={`bonus-tab${cat === 'pass' ? ' is-active' : ''}`} onClick={() => setCat('pass')}>Pass premium</button>
        </div>
        <div className="meta-sort">
          <label>Tri
            <select value={sort} onChange={(e) => setSort(e.target.value as ShopSort)} aria-label="Trier la boutique">
              <option value="price-asc">Prix croissant</option>
              <option value="price-desc">Prix décroissant</option>
              <option value="name">Nom A → Z</option>
              <option value="new">Nouveautés de saison</option>
            </select>
          </label>
          <label className="meta-check"><input type="checkbox" checked={ownedOnly} onChange={(e) => setOwnedOnly(e.target.checked)} /> Déjà possédés</label>
        </div>
      </div>
      {notice && <p className="bonus-notice" role="alert">{notice}</p>}
      <p className="meta-small">Remise de saison : −20 % sur les objets marqués <b>SAISON</b> pendant la saison 1. Prix en Royal Chips virtuels uniquement.</p>
      <div className="meta-shop__grid">
        {visible.map(({ item, price, discountPct, owned }) => (
          <button key={item.id} type="button" className={`meta-item${selected?.id === item.id ? ' is-selected' : ''}${owned ? ' is-owned' : ''}`} onClick={() => { audio.click(); setSelected(item); }}>
            <span className="meta-item__swatch" style={{ background: item.value.startsWith('linear-gradient') ? item.value : undefined }}>{item.category === 'title' || item.value.startsWith('linear-gradient') ? '' : item.emoji}</span>
            <b>{item.emoji} {item.name}</b>
            <small>{item.rayon}</small>
            <span className="meta-item__price">
              {item.passOnly ? '🎫 Pass premium' : owned ? '✓ Possédé' : <>{discountPct > 0 && <s>{item.price}</s>} {price} RC {discountPct > 0 && <em>−{discountPct}%</em>}</>}
              {item.seasonal && <i className="meta-tag">SAISON</i>}
            </span>
          </button>
        ))}
        {visible.length === 0 && <p className="meta-small">Aucun objet dans ce filtre.</p>}
      </div>
      {selected && preview && (
        <div className="meta-preview" role="dialog" aria-label={`Aperçu de ${selected.name}`}>
          <div className="meta-preview__card" style={{ background: preview.swatch }}>
            <span className="meta-preview__emoji">{selected.emoji}</span>
            <b>{selected.name}</b>
            <small>{itemKindLabel(selected.category)}</small>
          </div>
          <div className="meta-preview__info">
            <h4>Aperçu : {preview.title}</h4>
            <p>{preview.subtitle}</p>
            <p className="meta-small">Rayon : {selected.rayon}{selected.seasonal ? ' · remise de saison −20 %' : ''}{selected.passOnly ? ' · réservé au battle pass' : ''}</p>
            <p>Aperçu en jeu :
              {selected.category === 'coin' && <span className="meta-coin-demo" style={{ background: selected.value }} />}
              {selected.category === 'cardback' && <span className="meta-card-demo" style={{ background: selected.value }}>♛</span>}
              {selected.category === 'banner' && <span className="meta-banner-demo" style={{ background: selected.value }}>Bannière</span>}
              {selected.category === 'frame' && <span className="meta-frame-demo">🖼️ {selected.name}</span>}
              {selected.category === 'title' && <span className="meta-title-demo">« {selected.value} »</span>}
              {selected.category === 'table' && <span className="meta-banner-demo" style={{ background: 'linear-gradient(135deg,#0d3a66,#2f8fe0)' }}>Tapis : {selected.name}</span>}
              {(selected.category === 'emote' || selected.category === 'victory') && <span className="meta-title-demo">{selected.emoji} {selected.name}</span>}
            </p>
            <div className="meta-preview__actions">
              {!selected.passOnly && !selectedOwned && (
                <button type="button" className="btn btn--gold" disabled={balance < selectedPrice} onClick={() => act(() => buy(selected.id))}>
                  Acheter · {selectedPrice} RC
                </button>
              )}
              {selectedOwned && !selected.passOnly && (
                <button type="button" className="btn btn--gold" disabled={selectedEquipped} onClick={() => act(() => equip(selected.id))}>
                  {selectedEquipped ? '✓ Équipé' : 'Équiper'}
                </button>
              )}
              {selected.passOnly && <span className="meta-badge">Se gagne avec le battle pass ou l’album</span>}
              <button type="button" className="btn btn--ghost" onClick={() => setSelected(null)}>Fermer l’aperçu</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function itemKindLabel(c: MetaCategory): string {
  return META_CATEGORIES.find((x) => x.id === c)?.label ?? 'Cosmétique';
}

// ------------------------------------------------------------------ ALBUM
function AlbumPanel() {
  const album = useMeta((s) => s.album);
  const claim = useMeta((s) => s.claimAlbumCompletion);
  const craft = useMeta((s) => s.craftCommon);
  const [notice, setNotice] = useState<string | null>(null);
  const [rarity, setRarity] = useState<CardRarity | 'all'>('all');
  const [zoom, setZoom] = useState<string | null>(null);
  const owned = album.owned.length;
  const cards = rarity === 'all' ? ALBUM_CARDS : cardsOfRarity(rarity);
  const act = (fn: () => { ok: boolean; error?: string }) => {
    audio.unlock();
    const r = fn();
    if (!r.ok) { audio.error(); setNotice(r.error ?? 'Action impossible.'); } else { audio.chip(); setNotice(null); }
  };
  return (
    <div className="meta-album">
      <div className="meta-album__head">
        <div>
          <h3>Album de cartes à collectionner · {owned}/{ALBUM_TOTAL}</h3>
          <p>Cartes gagnées en jouant (1 toutes les 4 parties, activités bonus, tournois, roue) et dans les coffres. Les doublons deviennent des fragments.</p>
          <div className="meta-bar"><span style={{ width: `${Math.round((owned / ALBUM_TOTAL) * 100)}%` }} /></div>
        </div>
        <div className="meta-album__frag">🧩 <b>{album.fragments}</b> fragments<small>Échange : {CRAFT_COST} fragments = 1 carte commune</small></div>
      </div>
      {notice && <p className="bonus-notice" role="alert">{notice}</p>}
      <div className="meta-chips" role="group" aria-label="Filtrer par rareté">
        <button type="button" className={`bonus-tab${rarity === 'all' ? ' is-active' : ''}`} onClick={() => setRarity('all')}>Toutes</button>
        {(Object.keys(RARITIES) as CardRarity[]).map((r) => (
          <button key={r} type="button" className={`bonus-tab${rarity === r ? ' is-active' : ''}`} onClick={() => setRarity(r)} style={{ color: RARITIES[r].color }}>
            {RARITIES[r].label} ({cardsOfRarity(r).filter((c) => album.counts[c.id]).length}/{cardsOfRarity(r).length})
          </button>
        ))}
      </div>
      <div className="meta-cards">
        {cards.map((c) => {
          const count = album.counts[c.id] ?? 0;
          const has = count > 0;
          return (
            <button key={c.id} type="button" className={`meta-carditem${has ? ' is-owned' : ' is-missing'}`} style={{ borderColor: has ? RARITIES[c.rarity].color : undefined }} onClick={() => { audio.click(); setZoom(c.id); }} aria-label={`Carte ${c.number} ${c.name}${has ? ` possédée ×${count}` : ' manquante'}`}>
              <span className="meta-carditem__num">#{c.number}</span>
              <span className="meta-carditem__emoji">{has ? c.emoji : '❔'}</span>
              <b>{has ? c.name : '???'}</b>
              <small style={{ color: RARITIES[c.rarity].color }}>{RARITIES[c.rarity].label}{has && count > 1 ? ` ×${count}` : ''}</small>
            </button>
          );
        })}
      </div>
      {zoom && (() => {
        const c = albumCard(zoom)!;
        const has = (album.counts[c.id] ?? 0) > 0;
        return (
          <div className="meta-zoom" role="dialog" aria-label={`Carte ${c.name}`}>
            <span className="meta-zoom__emoji">{has ? c.emoji : '❔'}</span>
            <div>
              <b>#{c.number} · {has ? c.name : 'Carte manquante'}</b>
              <small>{RARITIES[c.rarity].label} · {c.theme} · doublon = {c.dupeFragments} fragments</small>
              {!has && c.rarity === 'common' && (
                <button type="button" className="btn btn--gold btn--sm" disabled={album.fragments < CRAFT_COST} onClick={() => act(() => craft(c.id))}>
                  Échanger contre {CRAFT_COST} fragments
                </button>
              )}
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setZoom(null)}>Fermer</button>
          </div>
        );
      })()}
      <h4>Récompenses de complétion</h4>
      <div className="meta-completions">
        {COMPLETION_REWARDS.map((r) => {
          const state = canClaimCompletion(album as AlbumPersisted, r.key);
          const claimed = album.claimed.includes(r.key);
          return (
            <div key={r.key} className={`meta-completion${claimed ? ' is-claimed' : state.ok ? ' is-ready' : ''}`}>
              <b>{r.label}</b>
              <small>+{r.rc} RC · +{r.passXp} XP de pass{r.item ? ' · titre exclusif' : ''}</small>
              <button type="button" className="btn btn--ghost btn--sm" disabled={claimed || !state.ok} onClick={() => act(() => claim(r.key))}>
                {claimed ? '✓ Réclamé' : state.ok ? 'Réclamer' : 'Collection incomplète'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ PROFIL & VITRINE
function ProfilePanel() {
  const prof = useProfile((s) => s.profile);
  const server = useProfile((s) => s.server);
  const pass = useMeta((s) => s.pass);
  const album = useMeta((s) => s.album);
  const ownedItems = useMeta((s) => s.ownedItems);
  const showcase = useMeta((s) => s.showcase);
  const equip = useMeta((s) => s.equipMeta);
  const setBio = useMeta((s) => s.setBio);
  const [bio, setBioInput] = useState(showcase.bio);
  const [notice, setNotice] = useState<string | null>(null);
  const lvl = levelProgress(prof.xp + (server?.xp ?? 0));
  const acc = currentAccountLevel();
  const look = showcaseLook(showcase, prof.equipped);
  const stats = buildShowcaseStats({
    played: prof.stats.played, wins: prof.stats.wins, bestWin: prof.stats.bestWin, staked: prof.stats.staked, won: prof.stats.won,
    level: acc.level, passTier: passProgress(pass).tier, cardsOwned: album.owned.length, itemsOwned: ownedItems.length, achievements: Object.keys(prof.achievements).length,
  });
  const banner = metaShopItem(showcase.banner);
  const pinned = metaShopItem(showcase.pinned);
  const metaTitle = metaShopItem(ownedItems.find((id) => metaShopItem(id)?.category === 'title' && metaShopItem(id)?.value === showcase.title) ?? '');
  const ownedTitle = showcase.title || '';
  const ownedFrame = showcase.frame || frameValue(prof.equipped.frame);
  const ownedCoin = ownedItems.filter((id) => metaShopItem(id)?.category === 'coin');
  const ownedBanner = ownedItems.filter((id) => metaShopItem(id)?.category === 'banner');
  const ownedPins = ownedItems.filter((id) => metaShopItem(id) && !['coin', 'banner', 'cardback', 'frame', 'title'].includes(metaShopItem(id)!.category));
  const doEquip = (id: string) => {
    const r = equip(id);
    if (!r.ok) { audio.error(); setNotice(r.error ?? ''); } else { audio.chip(); setNotice(null); }
  };
  return (
    <div className="meta-profile">
      {notice && <p className="bonus-notice" role="alert">{notice}</p>}
      <div className="meta-vitrine" style={{ background: banner ? banner.value : 'linear-gradient(135deg,#1c1630,#2a2214 60%,#0f1d33)' }}>
        <div className={`meta-vitrine__avatar frame-${ownedFrame}`}>
          <span className="meta-avatar" style={{ borderColor: colorValue(prof.equipped.color) }}>{AVATAR_EMOJI[prof.equipped.avatar] ?? '🦊'}</span>
        </div>
        <div className="meta-vitrine__main">
          <p className="meta-vitrine__eyebrow">Vitrine · Saison 1</p>
          <h3>{prof.name}</h3>
          <p className="meta-vitrine__title">« {ownedTitle || titleLabel(prof.equipped.title)} »</p>
          <p className="meta-vitrine__bio">{showcase.bio || 'Aucune devise de vitrine pour le moment.'}</p>
          <div className="meta-vitrine__pins">
            <span>Niveau de compte <b>{acc.level}</b></span>
            <span>Niveau casino <b>{lvl.level}</b></span>
            <span>Pass <b>{passProgress(pass).tier}/{PASS_TIER_COUNT}</b>{pass.premium ? ' 👑' : ''}</span>
            {pinned && <span>📌 Épinglé : <b>{pinned.emoji} {pinned.name}</b></span>}
            {look.coin && <span className="meta-coin-inline"><i style={{ background: metaShopItem(look.coin)?.value ?? '#e7b64a' }} /> {metaShopItem(look.coin)?.name ?? 'Jeton'}</span>}
          </div>
          <div className="meta-bar"><span style={{ width: `${Math.round(acc.ratio * 100)}%` }} /></div>
          <p className="meta-small">Niveau de compte : {acc.into}/{acc.need} XP ({acc.xp} XP au total, profil + serveur + pass).</p>
        </div>
      </div>
      <div className="meta-stats">
        <div><b>{stats.played}</b><small>parties</small></div>
        <div><b>{stats.wins}</b><small>victoires ({stats.winRate} %)</small></div>
        <div><b>{formatChips(stats.bestWin)}</b><small>meilleur gain RC</small></div>
        <div><b>{formatChips(stats.staked)}</b><small>misés RC</small></div>
        <div><b>{formatChips(stats.won)}</b><small>gagnés RC</small></div>
        <div><b>{stats.cardsOwned}/{stats.cardsTotal}</b><small>cartes</small></div>
        <div><b>{stats.itemsOwned}</b><small>cosmétiques</small></div>
        <div><b>{stats.achievements}</b><small>succès</small></div>
      </div>
      <div className="meta-showcase-edit">
        <label>Devise de vitrine
          <input type="text" maxLength={80} value={bio} placeholder="Ex. : Roi du néon, toujours partant pour un tournoi." onChange={(e) => setBioInput(e.target.value)} />
        </label>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setBio(bio); audio.click(); }}>Enregistrer la devise</button>
      </div>
      <h4>Équiper depuis ma collection</h4>
      {ownedItems.length === 0 && <p className="meta-small">Achetez des cosmétiques à la boutique ou débloquez-les avec le pass pour les exposer ici.</p>}
      <div className="meta-equip-groups">
        {ownedCoin.length > 0 && (
          <div><small>🪙 Jetons</small>
            {ownedCoin.map((id) => <button key={id} type="button" className={`prog-chipbtn${showcase.coin === id ? ' is-active' : ''}`} onClick={() => doEquip(id)}>{metaShopItem(id)?.name}</button>)}
          </div>
        )}
        {ownedBanner.length > 0 && (
          <div><small>🎏 Bannières</small>
            {ownedBanner.map((id) => <button key={id} type="button" className={`prog-chipbtn${showcase.banner === id ? ' is-active' : ''}`} onClick={() => doEquip(id)}>{metaShopItem(id)?.name}</button>)}
          </div>
        )}
        {ownedPins.length > 0 && (
          <div><small>📌 Objet épinglé</small>
            {ownedPins.map((id) => <button key={id} type="button" className={`prog-chipbtn${showcase.pinned === id ? ' is-active' : ''}`} onClick={() => doEquip(id)}>{metaShopItem(id)?.emoji} {metaShopItem(id)?.name}</button>)}
          </div>
        )}
        {ownedItems.some((id) => ['title', 'frame'].includes(metaShopItem(id)?.category ?? '')) && (
          <div><small>🏷️ Titres & cadres</small>
            {ownedItems.filter((id) => ['title', 'frame'].includes(metaShopItem(id)?.category ?? '')).map((id) => (
              <button key={id} type="button" className={`prog-chipbtn${(showcase.title === metaShopItem(id)?.value) || (showcase.frame === metaShopItem(id)?.value) ? ' is-active' : ''}`} onClick={() => doEquip(id)}>
                {metaShopItem(id)?.emoji} {metaShopItem(id)?.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {metaTitle && <p className="meta-small">Titre de vitrine actuel : « {metaTitle.value} » (visible aussi dans la carte de profil et le hub).</p>}
    </div>
  );
}

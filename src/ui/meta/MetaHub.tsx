import { useEffect, useMemo, useState } from 'react';
import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import { useActiveProfile, useActiveServer } from '../../progression/profileStore';
import { AVATAR_EMOJI, colorValue, frameValue, levelProgress, titleLabel } from '../../progression/catalog';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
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

const TABS: Array<{ id: Tab; icon: string; fr: string; en: string }> = [
  { id: 'pass', icon: '🎫', fr: 'Saison & Pass', en: 'Season & Pass' },
  { id: 'events', icon: '⚡', fr: 'Événements live', en: 'Live events' },
  { id: 'shop', icon: '🛍️', fr: 'Boutique', en: 'Shop' },
  { id: 'album', icon: '📚', fr: 'Album', en: 'Album' },
  { id: 'profile', icon: '👤', fr: 'Profil & vitrine', en: 'Profile & showcase' },
];

function categoryLabel(lang: Lang, c: MetaCategory): string {
  switch (c) {
    case 'coin': return L(lang, 'Skins de jetons', 'Chip skins');
    case 'banner': return L(lang, 'Bannières', 'Banners');
    case 'cardback': return L(lang, 'Dos de cartes', 'Card backs');
    case 'frame': return L(lang, 'Cadres de profil', 'Profile frames');
    case 'title': return L(lang, 'Titres', 'Titles');
    case 'table': return L(lang, 'Tapis de table', 'Table felts');
    case 'emote': return L(lang, 'Émotes', 'Emotes');
    case 'victory': return L(lang, 'Effets de victoire', 'Victory effects');
    default: return L(lang, 'Cosmétique', 'Cosmetic');
  }
}

function countdown(lang: Lang, ms: number): string {
  const raw = formatCountdown(ms);
  return lang === 'en' ? raw.replace(/^(\d+)j /, '$1d ') : raw;
}

function rewardChip(r: PassReward, lang: Lang): string {
  if (r.kind === 'rc') return `+${r.amount} RC`;
  if (r.kind === 'fragment') return L(lang, `+${r.amount} fragments`, `+${r.amount} fragments`);
  if (r.kind === 'card') return L(lang, `🃏 Carte ${r.value === 'epic' ? 'épique+' : 'rare+'}`, `🃏 ${r.value === 'epic' ? 'Epic+' : 'Rare+'} card`);
  return `🎁 ${msg(lang, passRewardLabel(r.value))}`;
}

export default function MetaHub({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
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
            <p className="modal__eyebrow">{msg(lang, season.theme)} · {L(lang, 'Saison', 'Season')} {season.number}</p>
            <h2 id="meta-title" className="modal__title">{L(lang, 'Saison 1', 'Season 1')} · {msg(lang, season.name)}</h2>
            <p className="meta-sub">{L(lang, 'Fin de saison dans', 'Season ends in')} <b>{countdown(lang, seasonEnd)}</b> · {L(lang, 'Pass palier', 'Pass tier')} {prog.tier}/{PASS_TIER_COUNT}{unclaimed > 0 ? L(lang, ` · ${unclaimed} récompense(s) à réclamer`, ` · ${unclaimed} reward(s) to claim`) : ''}</p>
          </div>
          <div className="bonus-head__right">
            <span className="bonus-wallet">💰 {formatChips(balance)} RC</span>
            <button type="button" className="prog-close" aria-label={L(lang, 'Fermer le pass et les événements', 'Close pass and events')} onClick={onClose}>✕</button>
          </div>
        </div>
        <div className="bonus-tabs" role="tablist" aria-label={L(lang, 'Saison, événements, boutique, album, profil', 'Season, events, shop, album, profile')}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`bonus-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => { audio.unlock(); audio.click(); setTab(t.id); }}
            >
              <span aria-hidden="true">{t.icon}</span> {L(lang, t.fr, t.en)}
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
  const lang = usePolish((s) => s.lang);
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
          <h3>{L(lang, 'Battle pass cosmétique · 100 % virtuel', 'Cosmetic battle pass · 100% virtual')}</h3>
          <p>{L(lang, `${PASS_TIER_COUNT} paliers · ${PASS_XP_PER_TIER} XP par palier · XP gagnée par toutes les activités (slots, tables, bonus, missions). Aucun avantage de jeu, uniquement des cosmétiques et des Royal Chips virtuels.`, `${PASS_TIER_COUNT} tiers · ${PASS_XP_PER_TIER} XP per tier · XP earned from every activity (slots, tables, bonuses, missions). No gameplay advantage, only cosmetics and virtual Royal Chips.`)}</p>
          <p className="meta-xp">{L(lang, 'XP de pass :', 'Pass XP:')} <b>{pass.xp}</b> / {PASS_TIER_COUNT * PASS_XP_PER_TIER}{m.multiplier > 1 ? L(lang, ` · bonus actif ×${m.multiplier} (${m.labels.map((l) => msg(lang, l)).join(', ')})`, ` · active bonus ×${m.multiplier} (${m.labels.map((l) => msg(lang, l)).join(', ')})`) : ''}</p>
          <div className="meta-bar"><span style={{ width: `${Math.round(prog.ratio * 100)}%` }} /></div>
          <p className="meta-small">{prog.maxed ? L(lang, 'Pass terminé — toutes les récompenses sont accessibles.', 'Pass complete — every reward is available.') : L(lang, `Palier ${prog.tier} → ${prog.next?.tier} : ${prog.into}/${prog.need} XP`, `Tier ${prog.tier} → ${prog.next?.tier}: ${prog.into}/${prog.need} XP`)}</p>
        </div>
        <div className="meta-premium">
          {pass.premium ? (
            <span className="meta-badge is-on">✨ {L(lang, 'Pass premium actif', 'Premium pass active')}</span>
          ) : (
            <>
              <span className="meta-badge">{L(lang, 'Piste gratuite active', 'Free track active')}</span>
              <button type="button" className="btn btn--gold" disabled={balance < PASS_PREMIUM_PRICE} onClick={() => act(buyPremium)}>
                👑 {L(lang, `Débloquer le premium · ${PASS_PREMIUM_PRICE} RC virtuels`, `Unlock premium · ${PASS_PREMIUM_PRICE} virtual RC`)}
              </button>
              <small>{L(lang, 'Paiement en Royal Chips virtuels uniquement. Aucune monnaie réelle.', 'Paid in virtual Royal Chips only. No real money.')}</small>
            </>
          )}
        </div>
      </div>
      {notice && <p className="bonus-notice" role="alert">{msg(lang, notice)}</p>}
      <div className="meta-tiers" role="list">
        {PASS_TIERS.map((t) => {
          const reached = prog.tier >= t.tier;
          const freeClaimed = pass.claimedFree.includes(t.tier);
          const premClaimed = pass.claimedPremium.includes(t.tier);
          return (
            <div key={t.tier} role="listitem" className={`meta-tier${reached ? ' is-reached' : ''}${t.tier === prog.tier ? ' is-current' : ''}`}>
              <div className="meta-tier__num">{L(lang, 'Palier', 'Tier')} {t.tier}<small>{t.xpNeeded} XP</small></div>
              <div className="meta-tier__track">
                <button type="button" className={`meta-reward${freeClaimed ? ' is-claimed' : reached ? ' is-ready' : ''}`} disabled={!reached || freeClaimed}
                  onClick={() => act(() => claim(t.tier, 'free'))}>
                  <small>{L(lang, 'Gratuit', 'Free')}</small><span>{rewardChip(t.free, lang)}</span>{freeClaimed ? <em>✓ {L(lang, 'réclamé', 'claimed')}</em> : reached ? <em>{L(lang, 'Réclamer', 'Claim')}</em> : <em>🔒</em>}
                </button>
                <button type="button" className={`meta-reward is-premium${premClaimed ? ' is-claimed' : reached && pass.premium ? ' is-ready' : ''}`} disabled={!reached || premClaimed || !pass.premium}
                  onClick={() => act(() => claim(t.tier, 'premium'))}>
                  <small>Premium</small><span>{rewardChip(t.premium, lang)}</span>{premClaimed ? <em>✓ {L(lang, 'réclamé', 'claimed')}</em> : !pass.premium ? <em>🔒 Premium</em> : reached ? <em>{L(lang, 'Réclamer', 'Claim')}</em> : <em>🔒</em>}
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
  const lang = usePolish((s) => s.lang);
  const quest = useMeta((s) => s.quest);
  const lastJackpot = useMeta((s) => s.lastJackpotDay);
  const claimStep = useMeta((s) => s.claimQuestStep);
  const claimJackpot = useMeta((s) => s.claimJackpotBonus);
  const [notice, setNotice] = useState<string | null>(null);
  const board = eventBoard(now);
  const jackpot = canClaimJackpotBonus({ lastClaimDay: lastJackpot }, now);
  return (
    <div className="meta-events">
      {notice && <p className="bonus-notice" role="alert">{msg(lang, notice)}</p>}
      <div className="meta-event-grid">
        {board.map(({ def, window }) => (
          <div key={def.id} className={`meta-event${window.active ? ' is-live' : ''}`} style={{ borderColor: window.active ? def.accent : undefined }}>
            <div className="meta-event__head">
              <b>{def.icon} {msg(lang, def.name)}</b>
              <span className={`meta-live${window.active ? ' is-on' : ''}`}>{window.active ? L(lang, 'EN DIRECT', 'LIVE NOW') : L(lang, 'À VENIR', 'UPCOMING')}</span>
            </div>
            <p>{msg(lang, def.description)}</p>
            <p className="meta-small">
              {window.active ? <>{L(lang, 'Fin dans', 'Ends in')} <b>{countdown(lang, window.msLeft)}</b> · {L(lang, 'multiplicateur d’XP', 'XP multiplier')} ×{def.xpMultiplier}</> : <>{L(lang, 'Ouvre dans', 'Opens in')} <b>{countdown(lang, window.msLeft)}</b></>}
            </p>
            {def.id === 'jackpot-hours' && (
              <button type="button" className="btn btn--gold btn--sm" disabled={!jackpot.ok}
                onClick={() => { const r = claimJackpot(); if (!r.ok) { audio.error(); setNotice(r.error ?? ''); } else { audio.chip(); setNotice(null); } }}>
                🔥 {L(lang, `Bonus du jour · +${JACKPOT_HOURS_BONUS} RC`, `Daily bonus · +${JACKPOT_HOURS_BONUS} RC`)}
              </button>
            )}
            {def.id === 'event-quest' && (
              <div className="meta-quest">
                {EVENT_QUEST_STEPS.map((st) => {
                  const state = questStepState(st, quest.counters);
                  const claimed = quest.claimed.includes(st.id);
                  return (
                    <div key={st.id} className={`meta-quest__step${state.done ? ' is-done' : ''}`}>
                      <span>{claimed ? '✅' : state.done ? '🎁' : '⬜'} {msg(lang, st.label)}</span>
                      <small>{state.value}/{state.target} · {st.reward.rc ? `+${st.reward.rc} RC ` : ''}{st.reward.passXp ? `+${st.reward.passXp} XP ` : ''}{st.reward.card ? L(lang, '+carte ', '+card ') : ''}{st.reward.fragments ? L(lang, `+${st.reward.fragments} fragments`, `+${st.reward.fragments} fragments`) : ''}</small>
                      <button type="button" className="btn btn--ghost btn--sm" disabled={claimed || !state.done}
                        onClick={() => { const r = claimStep(st.id); if (!r.ok) { audio.error(); setNotice(r.error ?? ''); } else { audio.chip(); setNotice(null); } }}>
                        {claimed ? L(lang, 'Réclamé', 'Claimed') : L(lang, 'Réclamer', 'Claim')}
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
  const lang = usePolish((s) => s.lang);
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
        <div className="meta-chips" role="group" aria-label={L(lang, 'Filtrer par rayon', 'Filter by department')}>
          <button type="button" className={`bonus-tab${cat === 'all' ? ' is-active' : ''}`} onClick={() => setCat('all')}>{L(lang, 'Tout', 'All')}</button>
          {META_CATEGORIES.map((c) => (
            <button key={c.id} type="button" className={`bonus-tab${cat === c.id ? ' is-active' : ''}`} onClick={() => setCat(c.id)}>{c.icon} {categoryLabel(lang, c.id)}</button>
          ))}
          <button type="button" className={`bonus-tab${cat === 'owned' ? ' is-active' : ''}`} onClick={() => setCat('owned')}>{L(lang, 'Mes objets', 'My items')}</button>
          <button type="button" className={`bonus-tab${cat === 'pass' ? ' is-active' : ''}`} onClick={() => setCat('pass')}>{L(lang, 'Pass premium', 'Premium pass')}</button>
        </div>
        <div className="meta-sort">
          <label>{L(lang, 'Tri', 'Sort')}
            <select value={sort} onChange={(e) => setSort(e.target.value as ShopSort)} aria-label={L(lang, 'Trier la boutique', 'Sort the shop')}>
              <option value="price-asc">{L(lang, 'Prix croissant', 'Price: low to high')}</option>
              <option value="price-desc">{L(lang, 'Prix décroissant', 'Price: high to low')}</option>
              <option value="name">{L(lang, 'Nom A → Z', 'Name A → Z')}</option>
              <option value="new">{L(lang, 'Nouveautés de saison', 'New this season')}</option>
            </select>
          </label>
          <label className="meta-check"><input type="checkbox" checked={ownedOnly} onChange={(e) => setOwnedOnly(e.target.checked)} /> {L(lang, 'Déjà possédés', 'Already owned')}</label>
        </div>
      </div>
      {notice && <p className="bonus-notice" role="alert">{msg(lang, notice)}</p>}
      <p className="meta-small">{L(lang, 'Remise de saison : −20 % sur les objets marqués', 'Season sale: −20% on items marked')} <b>{L(lang, 'SAISON', 'SEASON')}</b> {L(lang, 'pendant la saison 1. Prix en Royal Chips virtuels uniquement.', 'during season 1. Prices in virtual Royal Chips only.')}</p>
      <div className="meta-shop__grid">
        {visible.map(({ item, price, discountPct, owned }) => (
          <button key={item.id} type="button" className={`meta-item${selected?.id === item.id ? ' is-selected' : ''}${owned ? ' is-owned' : ''}`} onClick={() => { audio.click(); setSelected(item); }}>
            <span className="meta-item__swatch" style={{ background: item.value.startsWith('linear-gradient') ? item.value : undefined }}>{item.category === 'title' || item.value.startsWith('linear-gradient') ? '' : item.emoji}</span>
            <b>{item.emoji} {msg(lang, item.name)}</b>
            <small>{msg(lang, item.rayon)}</small>
            <span className="meta-item__price">
              {item.passOnly ? L(lang, '🎫 Pass premium', '🎫 Premium pass') : owned ? L(lang, '✓ Possédé', '✓ Owned') : <>{discountPct > 0 && <s>{item.price}</s>} {price} RC {discountPct > 0 && <em>−{discountPct}%</em>}</>}
              {item.seasonal && <i className="meta-tag">{L(lang, 'SAISON', 'SEASON')}</i>}
            </span>
          </button>
        ))}
        {visible.length === 0 && <p className="meta-small">{L(lang, 'Aucun objet dans ce filtre.', 'No items in this filter.')}</p>}
      </div>
      {selected && preview && (
        <div className="meta-preview" role="dialog" aria-label={L(lang, `Aperçu de ${msg(lang, selected.name)}`, `Preview of ${msg(lang, selected.name)}`)}>
          <div className="meta-preview__card" style={{ background: preview.swatch }}>
            <span className="meta-preview__emoji">{selected.emoji}</span>
            <b>{msg(lang, selected.name)}</b>
            <small>{categoryLabel(lang, selected.category)}</small>
          </div>
          <div className="meta-preview__info">
            <h4>{L(lang, 'Aperçu :', 'Preview:')} {msg(lang, preview.title)}</h4>
            <p>{msg(lang, preview.subtitle)}</p>
            <p className="meta-small">{L(lang, 'Rayon :', 'Department:')} {msg(lang, selected.rayon)}{selected.seasonal ? L(lang, ' · remise de saison −20 %', ' · season sale −20%') : ''}{selected.passOnly ? L(lang, ' · réservé au battle pass', ' · battle pass only') : ''}</p>
            <p>{L(lang, 'Aperçu en jeu :', 'In-game preview:')}
              {selected.category === 'coin' && <span className="meta-coin-demo" style={{ background: selected.value }} />}
              {selected.category === 'cardback' && <span className="meta-card-demo" style={{ background: selected.value }}>♛</span>}
              {selected.category === 'banner' && <span className="meta-banner-demo" style={{ background: selected.value }}>{L(lang, 'Bannière', 'Banner')}</span>}
              {selected.category === 'frame' && <span className="meta-frame-demo">🖼️ {msg(lang, selected.name)}</span>}
              {selected.category === 'title' && <span className="meta-title-demo">« {msg(lang, selected.value)} »</span>}
              {selected.category === 'table' && <span className="meta-banner-demo" style={{ background: 'linear-gradient(135deg,#0d3a66,#2f8fe0)' }}>{L(lang, 'Tapis :', 'Felt:')} {msg(lang, selected.name)}</span>}
              {(selected.category === 'emote' || selected.category === 'victory') && <span className="meta-title-demo">{selected.emoji} {msg(lang, selected.name)}</span>}
            </p>
            <div className="meta-preview__actions">
              {!selected.passOnly && !selectedOwned && (
                <button type="button" className="btn btn--gold" disabled={balance < selectedPrice} onClick={() => act(() => buy(selected.id))}>
                  {L(lang, `Acheter · ${selectedPrice} RC`, `Buy · ${selectedPrice} RC`)}
                </button>
              )}
              {selectedOwned && !selected.passOnly && (
                <button type="button" className="btn btn--gold" disabled={selectedEquipped} onClick={() => act(() => equip(selected.id))}>
                  {selectedEquipped ? L(lang, '✓ Équipé', '✓ Equipped') : L(lang, 'Équiper', 'Equip')}
                </button>
              )}
              {selected.passOnly && <span className="meta-badge">{L(lang, 'Se gagne avec le battle pass ou l’album', 'Earned via the battle pass or the album')}</span>}
              <button type="button" className="btn btn--ghost" onClick={() => setSelected(null)}>{L(lang, 'Fermer l’aperçu', 'Close preview')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ ALBUM
function AlbumPanel() {
  const lang = usePolish((s) => s.lang);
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
          <h3>{L(lang, 'Album de cartes à collectionner', 'Collectible card album')} · {owned}/{ALBUM_TOTAL}</h3>
          <p>{L(lang, 'Cartes gagnées en jouant (1 toutes les 4 parties, activités bonus, tournois, roue) et dans les coffres. Les doublons deviennent des fragments.', 'Cards earned by playing (1 every 4 rounds, bonus activities, tournaments, wheel) and from chests. Duplicates turn into fragments.')}</p>
          <div className="meta-bar"><span style={{ width: `${Math.round((owned / ALBUM_TOTAL) * 100)}%` }} /></div>
        </div>
        <div className="meta-album__frag">🧩 <b>{album.fragments}</b> {L(lang, 'fragments', 'fragments')}<small>{L(lang, `Échange : ${CRAFT_COST} fragments = 1 carte commune`, `Trade: ${CRAFT_COST} fragments = 1 common card`)}</small></div>
      </div>
      {notice && <p className="bonus-notice" role="alert">{msg(lang, notice)}</p>}
      <div className="meta-chips" role="group" aria-label={L(lang, 'Filtrer par rareté', 'Filter by rarity')}>
        <button type="button" className={`bonus-tab${rarity === 'all' ? ' is-active' : ''}`} onClick={() => setRarity('all')}>{L(lang, 'Toutes', 'All')}</button>
        {(Object.keys(RARITIES) as CardRarity[]).map((r) => (
          <button key={r} type="button" className={`bonus-tab${rarity === r ? ' is-active' : ''}`} onClick={() => setRarity(r)} style={{ color: RARITIES[r].color }}>
            {msg(lang, RARITIES[r].label)} ({cardsOfRarity(r).filter((c) => album.counts[c.id]).length}/{cardsOfRarity(r).length})
          </button>
        ))}
      </div>
      <div className="meta-cards">
        {cards.map((c) => {
          const count = album.counts[c.id] ?? 0;
          const has = count > 0;
          return (
            <button key={c.id} type="button" className={`meta-carditem${has ? ' is-owned' : ' is-missing'}`} style={{ borderColor: has ? RARITIES[c.rarity].color : undefined }} onClick={() => { audio.click(); setZoom(c.id); }} aria-label={L(lang, `Carte ${c.number} ${msg(lang, c.name)}${has ? ` possédée ×${count}` : ' manquante'}`, `Card ${c.number} ${msg(lang, c.name)}${has ? ` owned ×${count}` : ' missing'}`)}>
              <span className="meta-carditem__num">#{c.number}</span>
              <span className="meta-carditem__emoji">{has ? c.emoji : '❔'}</span>
              <b>{has ? msg(lang, c.name) : '???'}</b>
              <small style={{ color: RARITIES[c.rarity].color }}>{msg(lang, RARITIES[c.rarity].label)}{has && count > 1 ? ` ×${count}` : ''}</small>
            </button>
          );
        })}
      </div>
      {zoom && (() => {
        const c = albumCard(zoom)!;
        const has = (album.counts[c.id] ?? 0) > 0;
        return (
          <div className="meta-zoom" role="dialog" aria-label={L(lang, `Carte ${msg(lang, c.name)}`, `Card ${msg(lang, c.name)}`)}>
            <span className="meta-zoom__emoji">{has ? c.emoji : '❔'}</span>
            <div>
              <b>#{c.number} · {has ? msg(lang, c.name) : L(lang, 'Carte manquante', 'Missing card')}</b>
              <small>{msg(lang, RARITIES[c.rarity].label)} · {msg(lang, c.theme)} · {L(lang, `doublon = ${c.dupeFragments} fragments`, `duplicate = ${c.dupeFragments} fragments`)}</small>
              {!has && c.rarity === 'common' && (
                <button type="button" className="btn btn--gold btn--sm" disabled={album.fragments < CRAFT_COST} onClick={() => act(() => craft(c.id))}>
                  {L(lang, `Échanger contre ${CRAFT_COST} fragments`, `Trade for ${CRAFT_COST} fragments`)}
                </button>
              )}
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setZoom(null)}>{L(lang, 'Fermer', 'Close')}</button>
          </div>
        );
      })()}
      <h4>{L(lang, 'Récompenses de complétion', 'Completion rewards')}</h4>
      <div className="meta-completions">
        {COMPLETION_REWARDS.map((r) => {
          const state = canClaimCompletion(album as AlbumPersisted, r.key);
          const claimed = album.claimed.includes(r.key);
          return (
            <div key={r.key} className={`meta-completion${claimed ? ' is-claimed' : state.ok ? ' is-ready' : ''}`}>
              <b>{msg(lang, r.label)}</b>
              <small>+{r.rc} RC · +{r.passXp} {L(lang, 'XP de pass', 'pass XP')}{r.item ? L(lang, ' · titre exclusif', ' · exclusive title') : ''}</small>
              <button type="button" className="btn btn--ghost btn--sm" disabled={claimed || !state.ok} onClick={() => act(() => claim(r.key))}>
                {claimed ? L(lang, '✓ Réclamé', '✓ Claimed') : state.ok ? L(lang, 'Réclamer', 'Claim') : L(lang, 'Collection incomplète', 'Collection incomplete')}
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
  const lang = usePolish((s) => s.lang);
  const prof = useActiveProfile();
  const server = useActiveServer();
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
      {notice && <p className="bonus-notice" role="alert">{msg(lang, notice)}</p>}
      <div className="meta-vitrine" style={{ background: banner ? banner.value : 'linear-gradient(135deg,#1c1630,#2a2214 60%,#0f1d33)' }}>
        <div className={`meta-vitrine__avatar frame-${ownedFrame}`}>
          <span className="meta-avatar" style={{ borderColor: colorValue(prof.equipped.color) }}>{AVATAR_EMOJI[prof.equipped.avatar] ?? '🦊'}</span>
        </div>
        <div className="meta-vitrine__main">
          <p className="meta-vitrine__eyebrow">{L(lang, 'Vitrine · Saison 1', 'Showcase · Season 1')}</p>
          <h3>{prof.name}</h3>
          <p className="meta-vitrine__title">« {msg(lang, ownedTitle) || msg(lang, titleLabel(prof.equipped.title))} »</p>
          <p className="meta-vitrine__bio">{showcase.bio || L(lang, 'Aucune devise de vitrine pour le moment.', 'No showcase motto yet.')}</p>
          <div className="meta-vitrine__pins">
            <span>{L(lang, 'Niveau de compte', 'Account level')} <b>{acc.level}</b></span>
            <span>{L(lang, 'Niveau casino', 'Casino level')} <b>{lvl.level}</b></span>
            <span>Pass <b>{passProgress(pass).tier}/{PASS_TIER_COUNT}</b>{pass.premium ? ' 👑' : ''}</span>
            {pinned && <span>📌 {L(lang, 'Épinglé :', 'Pinned:')} <b>{pinned.emoji} {msg(lang, pinned.name)}</b></span>}
            {look.coin && <span className="meta-coin-inline"><i style={{ background: metaShopItem(look.coin)?.value ?? '#e7b64a' }} /> {msg(lang, metaShopItem(look.coin)?.name ?? 'Jeton')}</span>}
          </div>
          <div className="meta-bar"><span style={{ width: `${Math.round(acc.ratio * 100)}%` }} /></div>
          <p className="meta-small">{L(lang, 'Niveau de compte :', 'Account level:')} {acc.into}/{acc.need} XP ({acc.xp} XP {L(lang, 'au total, profil + serveur + pass', 'total, profile + server + pass')}).</p>
        </div>
      </div>
      <div className="meta-stats">
        <div><b>{stats.played}</b><small>{L(lang, 'parties', 'rounds')}</small></div>
        <div><b>{stats.wins}</b><small>{L(lang, `victoires (${stats.winRate} %)`, `wins (${stats.winRate}%)`)}</small></div>
        <div><b>{formatChips(stats.bestWin)}</b><small>{L(lang, 'meilleur gain RC', 'best RC win')}</small></div>
        <div><b>{formatChips(stats.staked)}</b><small>{L(lang, 'misés RC', 'RC staked')}</small></div>
        <div><b>{formatChips(stats.won)}</b><small>{L(lang, 'gagnés RC', 'RC won')}</small></div>
        <div><b>{stats.cardsOwned}/{stats.cardsTotal}</b><small>{L(lang, 'cartes', 'cards')}</small></div>
        <div><b>{stats.itemsOwned}</b><small>{L(lang, 'cosmétiques', 'cosmetics')}</small></div>
        <div><b>{stats.achievements}</b><small>{L(lang, 'succès', 'achievements')}</small></div>
      </div>
      <div className="meta-showcase-edit">
        <label>{L(lang, 'Devise de vitrine', 'Showcase motto')}
          <input type="text" maxLength={80} value={bio} placeholder={L(lang, 'Ex. : Roi du néon, toujours partant pour un tournoi.', 'E.g. Neon king, always up for a tournament.')} onChange={(e) => setBioInput(e.target.value)} />
        </label>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setBio(bio); audio.click(); }}>{L(lang, 'Enregistrer la devise', 'Save motto')}</button>
      </div>
      <h4>{L(lang, 'Équiper depuis ma collection', 'Equip from my collection')}</h4>
      {ownedItems.length === 0 && <p className="meta-small">{L(lang, 'Achetez des cosmétiques à la boutique ou débloquez-les avec le pass pour les exposer ici.', 'Buy cosmetics in the shop or unlock them with the pass to show them here.')}</p>}
      <div className="meta-equip-groups">
        {ownedCoin.length > 0 && (
          <div><small>🪙 {L(lang, 'Jetons', 'Chips')}</small>
            {ownedCoin.map((id) => <button key={id} type="button" className={`prog-chipbtn${showcase.coin === id ? ' is-active' : ''}`} onClick={() => doEquip(id)}>{msg(lang, metaShopItem(id)?.name ?? '')}</button>)}
          </div>
        )}
        {ownedBanner.length > 0 && (
          <div><small>🎏 {L(lang, 'Bannières', 'Banners')}</small>
            {ownedBanner.map((id) => <button key={id} type="button" className={`prog-chipbtn${showcase.banner === id ? ' is-active' : ''}`} onClick={() => doEquip(id)}>{msg(lang, metaShopItem(id)?.name ?? '')}</button>)}
          </div>
        )}
        {ownedPins.length > 0 && (
          <div><small>📌 {L(lang, 'Objet épinglé', 'Pinned item')}</small>
            {ownedPins.map((id) => <button key={id} type="button" className={`prog-chipbtn${showcase.pinned === id ? ' is-active' : ''}`} onClick={() => doEquip(id)}>{metaShopItem(id)?.emoji} {msg(lang, metaShopItem(id)?.name ?? '')}</button>)}
          </div>
        )}
        {ownedItems.some((id) => ['title', 'frame'].includes(metaShopItem(id)?.category ?? '')) && (
          <div><small>🏷️ {L(lang, 'Titres & cadres', 'Titles & frames')}</small>
            {ownedItems.filter((id) => ['title', 'frame'].includes(metaShopItem(id)?.category ?? '')).map((id) => (
              <button key={id} type="button" className={`prog-chipbtn${(showcase.title === metaShopItem(id)?.value) || (showcase.frame === metaShopItem(id)?.value) ? ' is-active' : ''}`} onClick={() => doEquip(id)}>
                {metaShopItem(id)?.emoji} {msg(lang, metaShopItem(id)?.name ?? '')}
              </button>
            ))}
          </div>
        )}
      </div>
      {metaTitle && <p className="meta-small">{L(lang, 'Titre de vitrine actuel :', 'Current showcase title:')} « {msg(lang, metaTitle.value)} » {L(lang, '(visible aussi dans la carte de profil et le hub).', '(also shown on the profile card and hub).')}</p>}
    </div>
  );
}

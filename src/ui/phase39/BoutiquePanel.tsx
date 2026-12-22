import { useMemo, useState } from 'react';
import { useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import {
  DEFAULT_EQUIPPED,
  LUXE_TIERS,
  SHOP39_CATEGORIES,
  SHOP39_ITEMS,
  luxeTierFor,
  ownedCountByCategory,
  type EquipSlot,
  type Shop39Category,
  type Shop39Item,
  type Shop39Rarity,
} from '../../games/phase39/shop39';
import { useShop39Store } from '../../games/phase39/shop39Store';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

interface BoutiquePanelProps {
  onClose: () => void;
}

const RARITY_LABEL: Record<Shop39Rarity, string> = {
  commun: 'Commun',
  rare: 'Rare',
  epique: 'Épique',
  legendaire: 'Légendaire',
};

const CATEGORY_COLORS: Record<Shop39Category, string> = {
  decor: '#d4af37',
  outfit: '#7b5cff',
  table: '#2fbf71',
  theme: '#ff7ab8',
  consumable: '#38cfff',
  luxe: '#f2c14e',
};

function stateLabel(item: Shop39Item, owned: Record<string, true>, equipped: Partial<Record<EquipSlot, string>>, stock: number): string {
  if (item.free) {
    if (item.equipSlot && equipped[item.equipSlot] === item.id) return 'Équipé ✓';
    return item.equipSlot ? 'Possédé' : 'Inclus';
  }
  if (item.consumable) return stock > 0 ? `En stock : ${stock}` : 'Aucun en stock';
  if (!owned[item.id]) return 'Non possédé';
  if (item.luxe) return 'Possédé ✓ · Collection';
  if (item.equipSlot && equipped[item.equipSlot] === item.id) return 'Équipé ✓';
  return 'Possédé';
}

/** Phase 39 — Boutique du Royale : décors, tenues, objets de table, thèmes, consommables et luxe. */
export default function BoutiquePanel({ onClose }: BoutiquePanelProps) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const owned = useShop39Store((s) => s.owned);
  const equipped = useShop39Store((s) => s.equipped);
  const consumables = useShop39Store((s) => s.consumables);
  const spent = useShop39Store((s) => s.spent);
  const notice = useShop39Store((s) => s.notice);
  const luckyArmed = useShop39Store((s) => s.luckyArmed);
  const vipArmed = useShop39Store((s) => s.vipArmed);
  const xpBoostArmed = useShop39Store((s) => s.xpBoostArmed);
  const jukeOn = useShop39Store((s) => s.jukeOn);
  const scopeOn = useShop39Store((s) => s.scopeOn);
  const buy = useShop39Store((s) => s.buy);
  const equip = useShop39Store((s) => s.equip);
  const unequip = useShop39Store((s) => s.unequip);
  const useConsumable = useShop39Store((s) => s.useConsumable);
  const clearNotice = useShop39Store((s) => s.clearNotice);
  const [cat, setCat] = useState<Shop39Category>('decor');
  const [filter, setFilter] = useState<'all' | 'owned' | 'missing'>('all');

  const counts = useMemo(() => ownedCountByCategory({ owned, equipped, consumables, spent, luckyArmed, vipArmed, xpBoostArmed }), [owned, equipped, consumables, spent, luckyArmed, vipArmed, xpBoostArmed]);
  const items = useMemo(() => {
    const list = SHOP39_ITEMS.filter((it) => it.category === cat);
    if (filter === 'owned') return list.filter((it) => !!owned[it.id]);
    if (filter === 'missing') return list.filter((it) => !owned[it.id]);
    return list;
  }, [cat, filter, owned]);
  const tier = luxeTierFor(spent);
  const nextTier = tier.next;
  const tierProgress = nextTier ? Math.min(1, Math.max(0, (spent - tier.threshold) / (nextTier.threshold - tier.threshold))) : 1;
  const ownedTotal = SHOP39_ITEMS.filter((it) => owned[it.id]).length;
  const collectionTotal = SHOP39_ITEMS.filter((it) => it.category === 'luxe').length;
  const collectionOwned = SHOP39_ITEMS.filter((it) => it.category === 'luxe' && owned[it.id]).length;

  return (
    <div className="modal p39-modal" role="dialog" aria-modal="true" aria-labelledby="p39-title" data-testid="boutique39">
      <div className="modal__card modal__card--wide p39-panel">
        <header className="p39-head">
          <div>
            <p className="modal__eyebrow">{L(lang, 'Royale Casino · Boutique', 'Royale Casino · Shop')}</p>
            <h2 id="p39-title" className="modal__title p39-title">
              {L(lang, '🛍️ Boutique du Royale', '🛍️ Royale Shop')}
            </h2>
            <p className="p39-sub">
              {L(lang, `${SHOP39_ITEMS.length} articles · ${ownedTotal} possédés · ${collectionOwned}/${collectionTotal} pièces de collection`, `${SHOP39_ITEMS.length} items · ${ownedTotal} owned · ${collectionOwned}/${collectionTotal} collectibles`)}
            </p>
          </div>
          <div className="p39-head__right">
            <div className="wallet-pill p39-balance" title={L(lang, 'Solde disponible', 'Available balance')}>
              <span className="wallet-pill__chip" aria-hidden="true" />
              <span className="wallet-pill__value">{formatChips(balance)}</span>
              <span className="wallet-pill__unit">RC</span>
            </div>
            <button type="button" className="btn btn--ghost p39-close" onClick={onClose}>
              {L(lang, 'Fermer', 'Close')}
            </button>
          </div>
        </header>

        <section className="p39-luxe" aria-label={L(lang, 'Palier de luxe', 'Luxury tier')}>
          <div className="p39-luxe__tier">
            <span className="p39-luxe__icon" aria-hidden="true">{tier.icon}</span>
            <div>
              <strong>{L(lang, 'Palier de luxe', 'Luxury tier')} : {tier.name}</strong>
              <small>
                {L(lang, `${formatChips(spent)} RC dépensés à la boutique`, `${formatChips(spent)} RC spent in the shop`)}
                {nextTier ? ` · ${L(lang, `prochain palier ${nextTier.name} à ${formatChips(nextTier.threshold)} RC`, `next tier ${nextTier.name} at ${formatChips(nextTier.threshold)} RC`)}` : ` · ${L(lang, 'palier maximal atteint', 'highest tier reached')}`}
              </small>
            </div>
          </div>
          <div className="p39-luxe__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(tierProgress * 100)}>
            <i style={{ width: `${Math.round(tierProgress * 100)}%` }} />
          </div>
          <div className="p39-luxe__pips" aria-hidden="true">
            {LUXE_TIERS.map((t) => (
              <span key={t.tier} className={spent >= t.threshold ? 'is-on' : ''} title={`${t.name} · ${formatChips(t.threshold)} RC`}>
                {t.icon}
              </span>
            ))}
          </div>
        </section>

        {(luckyArmed || vipArmed || xpBoostArmed || jukeOn || scopeOn) && (
          <div className="p39-active" aria-label={L(lang, 'Effets actifs', 'Active effects')}>
            {luckyArmed && <span className="p39-chip p39-chip--luck">🍀 {L(lang, 'Jeton de chance actif', 'Lucky chip active')}</span>}
            {vipArmed && <span className="p39-chip p39-chip--vip">🎟️ {L(lang, 'Entrée VIP prête', 'VIP pass ready')}</span>}
            {xpBoostArmed && <span className="p39-chip p39-chip--xp">⚡ {L(lang, 'Boost d’XP prêt', 'XP boost ready')}</span>}
            {jukeOn && <span className="p39-chip">🎵 {L(lang, 'Jukebox Néon 80 allumé', 'Neon 80 jukebox on')}</span>}
            {scopeOn && <span className="p39-chip">🔭 {L(lang, 'Télescope Vista actif', 'Vista telescope on')}</span>}
          </div>
        )}

        <nav className="p39-tabs" aria-label={L(lang, 'Catégories de la boutique', 'Shop categories')}>
          {SHOP39_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              data-cat={c.id}
              className={`p39-tab${cat === c.id ? ' is-active' : ''}`}
              style={{ ['--p39-cat' as string]: CATEGORY_COLORS[c.id] }}
              onClick={() => { setCat(c.id); clearNotice(); }}
            >
              <span aria-hidden="true">{c.icon}</span>
              <span className="p39-tab__label">{L(lang, c.label, c.label)}</span>
              <span className="p39-tab__count">{counts[c.id]}</span>
            </button>
          ))}
        </nav>
        <p className="p39-blurb">{msg(lang, SHOP39_CATEGORIES.find((c) => c.id === cat)?.blurb ?? '')}</p>

        <div className="p39-filter" role="group" aria-label={L(lang, 'Filtrer les articles', 'Filter items')}>
          {([
            ['all', L(lang, 'Tous', 'All')],
            ['missing', L(lang, 'À acheter', 'To buy')],
            ['owned', L(lang, 'Possédés', 'Owned')],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`p39-filter__btn${filter === id ? ' is-active' : ''}`}
              aria-pressed={filter === id}
              data-filter={id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
          <span className="p39-filter__count">
            {L(lang, `${items.length} article${items.length > 1 ? 's' : ''}`, `${items.length} item${items.length > 1 ? 's' : ''}`)}
          </span>
        </div>

        {notice && (
          <p className={`p39-notice${notice.kind === 'err' ? ' p39-notice--err' : ''}`} role="status">
            {notice.text}
          </p>
        )}

        <div className="p39-grid">
          {items.map((item) => {
            const isConsumable = !!item.consumable;
            const isOwned = !!owned[item.id];
            const isEquipped = !!item.equipSlot && equipped[item.equipSlot] === item.id;
            const stock = consumables[item.id] ?? 0;
            const tooPricey = !isOwned && balance < item.price;
            const isDefault = !!item.free && !!item.equipSlot && DEFAULT_EQUIPPED[item.equipSlot] === item.id;
            const usable = isConsumable && stock > 0;
            const armedBlock = item.consumable?.kind === 'chance' && luckyArmed
              || item.consumable?.kind === 'vip' && vipArmed
              || item.consumable?.kind === 'xp' && xpBoostArmed
              || item.consumable?.kind === 'verre';
            return (
              <article
                key={item.id}
                className={`p39-card${isOwned ? ' is-owned' : ''}${isEquipped ? ' is-equipped' : ''}`}
                data-item-id={item.id}
                data-category={item.category}
                data-owned={isOwned ? 'true' : 'false'}
                data-equipped={isEquipped ? 'true' : 'false'}
                data-stock={stock}
                style={{ ['--p39-cat' as string]: CATEGORY_COLORS[item.category] }}
              >
                <div className="p39-card__preview" style={{ background: item.preview }}>
                  <span className="p39-card__icon" aria-hidden="true">{item.icon}</span>
                  <span className={`p39-rarity p39-rarity--${item.rarity}`}>{RARITY_LABEL[item.rarity]}</span>
                </div>
                <div className="p39-card__body">
                  <div className="p39-card__top">
                    <h3 className="p39-card__name">{item.name}</h3>
                    <span className={`p39-state${isEquipped ? ' is-on' : isOwned || stock > 0 ? ' is-owned' : ''}`}>
                      {stateLabel(item, owned, equipped, stock)}
                    </span>
                  </div>
                  <p className="p39-card__desc">{item.desc}</p>
                  <div className="p39-card__foot">
                    <span className="p39-price">{item.price === 0 ? L(lang, 'Offert', 'Free') : `${formatChips(item.price)} RC`}</span>
                    <div className="p39-card__actions">
                      {isConsumable ? (
                        <>
                          <button
                            type="button"
                            className="btn btn--gold p39-btn"
                            data-action="buy"
                            disabled={balance < item.price}
                            title={balance < item.price ? L(lang, 'Solde insuffisant', 'Not enough RC') : undefined}
                            onClick={() => buy(item.id)}
                          >
                            {L(lang, 'Acheter', 'Buy')} · {formatChips(item.price)} RC
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost p39-btn"
                            data-action="use"
                            disabled={!usable || armedBlock}
                            title={item.consumable?.kind === 'verre' ? L(lang, 'À utiliser assis au bar', 'Use while seated at the bar') : armedBlock ? L(lang, 'Déjà actif', 'Already active') : undefined}
                            onClick={() => useConsumable(item.id)}
                          >
                            {item.consumable?.kind === 'verre' ? L(lang, 'Au bar', 'At the bar') : L(lang, 'Utiliser', 'Use')}
                          </button>
                        </>
                      ) : isOwned ? (
                        <>
                          {item.equipSlot && !item.luxe && (
                            <button
                              type="button"
                              className={`btn p39-btn ${isEquipped ? 'btn--ghost' : 'btn--gold'}`}
                              data-action="equip"
                              disabled={isEquipped}
                              onClick={() => equip(item.id)}
                            >
                              {isEquipped ? L(lang, 'Équipé ✓', 'Equipped ✓') : L(lang, 'Équiper', 'Equip')}
                            </button>
                          )}
                          {item.equipSlot && !isDefault && !item.luxe && (
                            <button
                              type="button"
                              className="btn btn--ghost p39-btn"
                              data-action="unequip"
                              onClick={() => unequip(item.equipSlot!)}
                            >
                              {L(lang, 'Retirer', 'Remove')}
                            </button>
                          )}
                          {item.luxe && <span className="p39-luxe-tag">💎 {L(lang, 'Pièce de collection', 'Collectible')}</span>}
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--gold p39-btn"
                          data-action="buy"
                          disabled={tooPricey}
                          title={tooPricey ? L(lang, 'Solde insuffisant', 'Not enough RC') : undefined}
                          onClick={() => buy(item.id)}
                        >
                          {L(lang, 'Acheter', 'Buy')} · {formatChips(item.price)} RC
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {items.length === 0 && <p className="p39-empty">{L(lang, 'Aucun article dans ce filtre.', 'No items in this filter.')}</p>}

        <p className="p39-foot">
          {L(lang,
            'Achats, équipements et stocks sont sauvegardés dans ce navigateur. Les décors s’affichent dans le hall ou leur salle, l’avatar équipé vous attend au hall, et les objets de table se voient dès que vous jouez.',
            'Purchases, equipped items and stocks are saved in this browser. Decorations show up in the hall or their room, your dressed avatar waits in the hall, and table items appear as soon as you play.')}
        </p>
      </div>
    </div>
  );
}

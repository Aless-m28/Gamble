import { useEffect, useMemo, useState } from 'react';
import { ROOM_LIST, type RoomId } from '../../data/rooms';
import { useBankBalance } from '../../economy/bank';
import {
  DECOR_CATEGORIES,
  DECOR_ITEMS,
  decorItem,
  decorPriceLabel,
  type DecorCategory,
  type DecorItem,
} from '../../games/phase26/decorations';
import { useDecorStore } from '../../games/phase26/decorStore';
import { useBonusStore } from '../../games/bonus/bonusStore';
import { msg, L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

function DecorPreviewArt({ item }: { item: DecorItem }) {
  return (
    <div className={`p26-decor-art p26-decor-art--${item.category}`} style={{ ['--decor-color' as string]: item.color, ['--decor-accent' as string]: item.accent }} aria-hidden="true">
      {item.category === 'tapis' && (
        <div className="p26-decor-rug"><i /></div>
      )}
      {item.category === 'luminaire' && (
        <div className="p26-decor-lamp"><span /><i /><b /></div>
      )}
      {item.category === 'tableau' && (
        <div className="p26-decor-frame"><i /></div>
      )}
      {item.category === 'plante' && (
        <div className="p26-decor-plant"><i /><span /><b /></div>
      )}
      <em>{item.emoji}</em>
    </div>
  );
}

export default function DecorationShopPanel({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const keys = useBonusStore((s) => s.keys);
  const owned = useDecorStore((s) => s.owned);
  const applied = useDecorStore((s) => s.applied);
  const preview = useDecorStore((s) => s.preview);
  const notice = useDecorStore((s) => s.notice);
  const [roomId, setRoomId] = useState<RoomId>('hall');
  const [category, setCategory] = useState<DecorCategory | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>(DECOR_ITEMS[0]!.id);
  const [flash, setFlash] = useState('');

  const selected = decorItem(selectedId) ?? DECOR_ITEMS[0]!;
  const room = ROOM_LIST.find((r) => r.id === roomId)!;
  const appliedHere = applied[roomId] ?? null;
  const isOwned = owned.includes(selected.id);
  const isPreviewing = preview?.roomId === roomId && preview?.itemId === selected.id;
  const rows = useMemo(
    () => DECOR_ITEMS.filter((i) => (category === 'all' || i.category === category) && (!i.auctionOnly || owned.includes(i.id))),
    [category, owned],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => () => { useDecorStore.getState().setPreview(null, null); useDecorStore.getState().clearNotice(); }, []);

  const choose = (id: string) => {
    setSelectedId(id);
    setFlash('');
    useDecorStore.getState().clearNotice();
    // L'aperçu 3D suit la sélection si un aperçu est déjà actif.
    if (preview) useDecorStore.getState().setPreview(roomId, id);
  };
  const changeRoom = (id: RoomId) => {
    setRoomId(id);
    setFlash('');
    if (preview) useDecorStore.getState().setPreview(id, selected.id);
  };
  const togglePreview = () => {
    useDecorStore.getState().setPreview(isPreviewing ? null : roomId, isPreviewing ? null : selected.id);
  };
  const buy = () => {
    const res = useDecorStore.getState().buy(selected.id);
    if (res.ok) setFlash(L(lang, `${selected.nameFr} acheté (−${decorPriceLabel(selected, lang)}). Appliquez-le dans la salle de votre choix.`, `${selected.nameEn} bought (−${decorPriceLabel(selected, lang)}). Apply it in the room of your choice.`));
    else setFlash('');
  };
  const apply = () => {
    const res = useDecorStore.getState().apply(roomId, selected.id);
    if (res.ok) {
      setFlash(L(lang, `${selected.nameFr} appliqué dans ${room.name}.`, `${selected.nameEn} applied in ${msg(lang, room.name)}.`));
      useDecorStore.getState().setPreview(null, null);
    }
  };
  const remove = () => {
    const res = useDecorStore.getState().apply(roomId, null);
    if (res.ok) setFlash(L(lang, `Décoration retirée de ${room.name}.`, `Decoration removed from ${msg(lang, room.name)}.`));
  };

  return (
    <div className="modal p26-modal" role="dialog" aria-modal="true" aria-labelledby="p26-decor-title">
      <div className="modal__card p26-card p26-card--decor">
        <header className="p26-head">
          <div>
            <p className="modal__eyebrow">{L(lang, 'Phase 26 · Boutique de décorations · RC ou clés de coffre', 'Phase 26 · Decoration shop · RC or chest keys')}</p>
            <h2 id="p26-decor-title" className="modal__title">🛋️ {L(lang, 'Boutique de décorations', 'Decoration shop')}</h2>
          </div>
          <button type="button" className="prog-close" aria-label={L(lang, 'Fermer', 'Close')} onClick={onClose}>✕</button>
        </header>

        <div className="p26-wallet">
          <span className="wallet-pill"><span className="wallet-pill__chip" aria-hidden="true" /><span className="wallet-pill__value">{balance.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')}</span><span className="wallet-pill__unit">RC</span></span>
          <span className="p26-keys" data-testid="decor-keys">🔑 {keys} {L(lang, 'clé' + (keys > 1 ? 's' : '') + ' de coffre', 'chest key' + (keys > 1 ? 's' : ''))}</span>
          <span className="p26-owned-count">{L(lang, `${owned.length} / ${DECOR_ITEMS.length} décorations possédées`, `${owned.length} / ${DECOR_ITEMS.length} decorations owned`)}</span>
        </div>

        <div className="p26-decor-layout">
          <div className="p26-decor-left">
            <h3 className="p26-h3">🏠 {L(lang, 'Salle à décorer', 'Room to decorate')}</h3>
            <div className="p26-room-pick">
              {ROOM_LIST.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`p26-room-btn${r.id === roomId ? ' is-active' : ''}${applied[r.id] ? ' has-decor' : ''}`}
                  style={{ ['--room-accent' as string]: r.accent }}
                  onClick={() => changeRoom(r.id)}
                  data-testid={`decor-room-${r.id}`}
                >
                  {msg(lang, r.shortName)}
                  {applied[r.id] ? <span aria-hidden="true"> ✦</span> : null}
                </button>
              ))}
            </div>
            <p className="p26-selected-room">
              {L(lang, 'Salle choisie', 'Selected room')} : <strong>{msg(lang, room.name)}</strong>
              {appliedHere ? ` · ${L(lang, 'décor actuel', 'current decor')} : ${lang === 'en' ? decorItem(appliedHere)?.nameEn : decorItem(appliedHere)?.nameFr}` : ` · ${L(lang, 'aucune décoration appliquée', 'no decoration applied')}`}
            </p>
            {(appliedHere || preview) && (
              <div className="p26-preview-actions">
                {preview && (
                  <button type="button" className="btn btn--ghost" onClick={() => useDecorStore.getState().setPreview(null, null)}>
                    {L(lang, 'Arrêter l’aperçu 3D', 'Stop 3D preview')}
                  </button>
                )}
                {appliedHere && (
                  <button type="button" className="btn btn--ghost" data-testid="decor-remove" onClick={remove}>
                    {L(lang, 'Retirer la décoration de cette salle', 'Remove decoration from this room')}
                  </button>
                )}
              </div>
            )}

            <h3 className="p26-h3">📦 {L(lang, 'Rayons', 'Categories')}</h3>
            <div className="p26-cat-pick">
              <button type="button" className={`p26-cat-btn${category === 'all' ? ' is-active' : ''}`} onClick={() => setCategory('all')}>✨ {L(lang, 'Tout', 'All')}</button>
              {DECOR_CATEGORIES.map((c) => (
                <button key={c.id} type="button" className={`p26-cat-btn${category === c.id ? ' is-active' : ''}`} onClick={() => setCategory(c.id)} data-testid={`decor-cat-${c.id}`}>
                  {c.icon} {L(lang, c.fr, c.en)}
                </button>
              ))}
            </div>
            <div className="p26-decor-list">
              {rows.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`p26-decor-item${item.id === selected.id ? ' is-active' : ''}${owned.includes(item.id) ? ' is-owned' : ''}`}
                  onClick={() => choose(item.id)}
                  data-testid={`decor-item-${item.id}`}
                >
                  <span className="p26-decor-item__emoji" aria-hidden="true">{item.emoji}</span>
                  <span className="p26-decor-item__body">
                    <strong>{L(lang, item.nameFr, item.nameEn)}</strong>
                    <small>{decorPriceLabel(item, lang)}{owned.includes(item.id) ? ` · ${L(lang, 'possédée', 'owned')}` : ''}{applied[roomId] === item.id ? ` · ${L(lang, 'appliquée ici', 'applied here')}` : ''}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="p26-decor-right p26-decor-preview" data-testid="decor-preview">
            <h3 className="p26-h3">👁️ {L(lang, 'Aperçu avant achat', 'Preview before buying')}</h3>
            <DecorPreviewArt item={selected} />
            <h4>{selected.emoji} {L(lang, selected.nameFr, selected.nameEn)}</h4>
            <p className="p19-text">{L(lang, selected.descFr, selected.descEn)}</p>
            <p className="p26-price">
              {L(lang, 'Prix', 'Price')} : <strong>{decorPriceLabel(selected, lang)}</strong>
              {!isOwned && selected.auctionOnly ? ` · ${L(lang, 'à gagner aux Enchères uniquement', 'auction-only prize')}` : ''}
              {!isOwned && !selected.auctionOnly && selected.currency === 'rc' && balance < selected.price ? ` · ${L(lang, 'solde insuffisant', 'not enough RC')}` : ''}
              {!isOwned && selected.currency === 'keys' && keys < selected.price ? ` · ${L(lang, 'clés insuffisantes', 'not enough keys')}` : ''}
            </p>
            <div className="p26-preview-actions">
              <button type="button" className="btn btn--ghost" data-testid="decor-preview-btn" onClick={togglePreview}>
                {isPreviewing ? L(lang, 'Arrêter l’aperçu 3D', 'Stop 3D preview') : L(lang, `Aperçu 3D dans ${msg(lang, room.shortName)}`, `3D preview in ${msg(lang, room.shortName)}`)}
              </button>
            </div>
            <div className="p26-decor-actions">
              {!isOwned ? (
                <button
                  type="button"
                  className="btn btn--gold"
                  data-testid="decor-buy"
                  onClick={buy}
                  disabled={!!selected.auctionOnly || (selected.currency === 'rc' ? balance < selected.price : keys < selected.price)}
                >
                  {L(lang, `Acheter — ${decorPriceLabel(selected, lang)}`, `Buy — ${decorPriceLabel(selected, lang)}`)}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--gold"
                  data-testid="decor-apply"
                  onClick={apply}
                  disabled={applied[roomId] === selected.id}
                >
                  {applied[roomId] === selected.id
                    ? L(lang, 'Déjà appliquée dans cette salle', 'Already applied in this room')
                    : L(lang, `Appliquer dans ${msg(lang, room.shortName)}`, `Apply in ${msg(lang, room.shortName)}`)}
                </button>
              )}
              {isPreviewing && <span className="p26-preview-tag">{L(lang, 'Aperçu 3D actif', '3D preview active')}</span>}
            </div>
            {notice && <p className="p19-notice p19-notice--warn" role="alert">{notice}</p>}
            {flash && <p className="p19-banner is-win" role="status">{flash}</p>}
            <p className="modal__note">
              {L(lang, 'Une décoration achetée reste dans la sauvegarde. Appliquez-la salle par salle ; l’aperçu 3D est temporaire et ne coûte rien. Les décorations n’ajoutent ni collision ni lumière : les budgets de rendu restent inchangés.', 'A bought decoration stays in your save. Apply it room by room; the 3D preview is temporary and free. Decorations add no collision and no light: rendering budgets stay unchanged.')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

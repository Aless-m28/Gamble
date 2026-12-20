/**
 * Phase 27 — petites icônes SVG inline, regroupées dans un sprite unique
 * (mises en cache par le navigateur, aucun fichier image externe).
 */
export type UiIconName = 'help' | 'close' | 'prev' | 'next' | 'spark';

const PATHS: Record<UiIconName, string> = {
  help: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-.1 15.6a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6Zm1.7-5.7c-.8.6-1.1 1-1.1 1.9h-2c0-1.7.5-2.6 1.9-3.5.8-.5 1.1-.9 1.1-1.5 0-.8-.6-1.3-1.5-1.3-1 0-1.6.6-1.7 1.6H7.2c.1-2.2 1.7-3.6 4-3.6 2.3 0 3.8 1.2 3.8 3.1 0 1.5-.6 2.4-1.4 3.3Z',
  close: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4 6.4 5Z',
  prev: 'M14.7 5.3 8 12l6.7 6.7 1.4-1.4L10.8 12l5.3-5.3-1.4-1.4Z',
  next: 'M9.3 5.3 15.4 12l-6.1 6.7-1.4-1.4L12.6 12 7.9 6.7l1.4-1.4Z',
  spark: 'M12 2.5l2 6.2 6.5 2.1-6.5 2.1-2 6.2-2-6.2-6.5-2.1 6.5-2.1 2-6.2Z',
};

export function SvgSprite() {
  return (
    <svg className="ui-sprite" aria-hidden="true" focusable="false" width="0" height="0">
      <defs>
        {(Object.keys(PATHS) as UiIconName[]).map((name) => (
          <symbol key={name} id={`ui-icon-${name}`} viewBox="0 0 24 24">
            <path d={PATHS[name]} fill="currentColor" />
          </symbol>
        ))}
      </defs>
    </svg>
  );
}

export default function UiIcon({ name, className = '' }: { name: UiIconName; className?: string }) {
  return (
    <svg className={`ui-icon ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={`#ui-icon-${name}`} />
    </svg>
  );
}

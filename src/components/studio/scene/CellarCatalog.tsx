import { Html } from '@react-three/drei';
import type { Object3D } from 'three';
import { chilled, isPinned, spirits, slot, profile, type Bottle } from './cellarLayout';
import { labelUrl } from './cellarPrint';
import './cellar.css';

const centre = (_: Object3D, __: unknown, size: { width: number; height: number }) =>
  [size.width / 2, size.height / 2] as [number, number];

function Portrait({ bottle }: { bottle: Bottle }) {
  const { w, h, print } = profile(bottle);
  return (
    <img
      className="cellar-print"
      alt=""
      src={labelUrl(bottle)}
      decoding="async"
      style={{ aspectRatio: String(w / (h * (print[1] - print[0]))) }}
    />
  );
}

export function CellarCatalog({
  cold = false,
  switchSection,
  selected,
  choose,
  close,
}: {
  cold?: boolean;
  switchSection: () => void;
  selected: number;
  choose: (i: number) => void;
  close: () => void;
}) {
  const list = cold ? chilled : spirits;
  const title = cold ? 'Wine' : 'Spirits';
  const b = list[selected];
  const back = () => choose(-1);
  return (
    <Html fullscreen calculatePosition={centre} zIndexRange={[35, 30]} style={{ pointerEvents: 'none' }}>
      <section
        role="dialog"
        aria-modal="true"
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return;
          const controls = e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),select');
          const start = controls[0],
            end = controls[controls.length - 1];
          if (e.target === (e.shiftKey ? start : end)) {
            e.preventDefault();
            (e.shiftKey ? end : start).focus();
          }
        }}
        className="bar-catalog cellar"
        aria-label={title}
        data-panel-right={(b && slot(selected, cold)[0] < 0) || undefined}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <header>
          <div className="cellar-title">
            <h2>{title}</h2>
            <button autoFocus aria-label="Close cabinet" onClick={close}>
              Close ×
            </button>
          </div>
          {!b && <p>{cold ? 'Select a bottle for wine and sake notes.' : 'Select a bottle for tasting notes.'}</p>}
          <div className="cellar-chips" role="group" aria-label="Cabinet sections">
            {['Spirits', 'Wine'].map((label) => (
              <button
                key={label}
                className={label === title ? '' : 'cellar-switch'}
                aria-pressed={label === title}
                disabled={label === title}
                onClick={switchSection}
              >
                {label}
              </button>
            ))}
          </div>
        </header>
        <nav aria-label="Drinks">
          <select aria-label="Select a bottle" value={selected} onChange={(e) => choose(Number(e.target.value))}>
            <option value={-1}>Select a bottle</option>
            {list.map((item, i) => (
              <option key={i} value={i}>
                {item.name}
              </option>
            ))}
          </select>
        </nav>
        {b && (
          <article aria-live="polite">
            <Portrait bottle={b} />
            <div>
              {isPinned(b) ? (
                <>
                  <small>
                    {b.region} · {b.country} · {b.abv}% · {b.volume} ml
                  </small>
                  <h2>{b.producer}</h2>
                  <strong>{b.name.replace(b.producer ?? '', '').trim()}</strong>
                  <p>{b.note}</p>
                </>
              ) : (
                <>
                  <small>
                    {[b.region && b.region !== b.country ? b.region : null, b.country].filter(Boolean).join(' · ')}
                  </small>
                  <h2>{b.name}</h2>
                  <strong>
                    {[
                      b.style,
                      b.category === b.style ? null : b.category,
                      b.vintage && !b.name.includes(b.vintage) ? b.vintage : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </strong>
                  {b.note && <p>{b.note}</p>}
                  <p className="cellar-meta">
                    {[b.abv && b.abv + '%', b.volume && b.volume + ' ml', b.serving].filter(Boolean).join(' · ')}
                  </p>
                </>
              )}
              <button onClick={back}>Back</button>
            </div>
          </article>
        )}
      </section>
    </Html>
  );
}

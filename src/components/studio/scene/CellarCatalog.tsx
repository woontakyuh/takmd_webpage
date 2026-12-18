import { Html } from '@react-three/drei';
import { useEffect, useRef } from 'react';
import type { Object3D } from 'three';
import { chilled, isPinned, spirits, slot, type Bottle } from './cellarLayout';
import { portrait, prints } from './cellarPrint';
import './cellar.css';

const centre = (_: Object3D, __: unknown, size: { width: number; height: number }) =>
  [size.width / 2, size.height / 2] as [number, number];

function Portrait({ bottle }: { bottle: Bottle }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    prints()
      .then((image) => {
        if (active) portrait(ref.current!.getContext('2d')!, bottle, image);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [bottle]);
  return <canvas width={192} height={384} ref={ref} aria-hidden />;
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
        className="bar-catalog cellar"
        aria-label={title}
        data-panel-right={(b && slot(selected, cold)[0] < 0) || undefined}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <header>
          <span>
            {title} <small> / {list.length}</small>
          </span>
          <button className="cellar-switch" onClick={switchSection}>
            {cold ? 'Spirits ↑' : 'Wine ↓'}
          </button>
          <button aria-label="Close cabinet" onClick={close}>
            Close ×
          </button>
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
              <button onClick={back}>Return bottle</button>
            </div>
          </article>
        )}
      </section>
    </Html>
  );
}

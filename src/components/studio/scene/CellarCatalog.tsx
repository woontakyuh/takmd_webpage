import { Html } from '@react-three/drei';
import { lazy, Suspense, useEffect, useRef } from 'react';
import type { Object3D } from 'three';
import { chilled, dimensions, isPinned, profile, spirits, type Bottle } from './cellarLayout';
import { outline, printBottle } from './cellarPrint';
import './cellar.css';

const Detail = lazy(() => import('./LoungeBottleDetail'));
const centre = (_: Object3D, __: unknown, size: { width: number; height: number }) =>
  [size.width / 2, size.height / 2] as [number, number];

function Portrait({ bottle, ink }: { bottle: Bottle; ink: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    const shape = profile(bottle);
    const path = outline(shape);
    const [r, h] = dimensions(bottle);
    const radius = (r / h) * 360;
    ctx.clearRect(0, 0, 160, 384);
    ctx.save();
    ctx.beginPath();
    for (const [x, y] of path) ctx.lineTo(80 + x * radius, 372 - y * 360);
    for (const [x, y] of path.reverse()) ctx.lineTo(80 - x * radius, 372 - y * 360);
    ctx.closePath();
    ctx.clip();
    ctx.translate(80, 12);
    ctx.scale(radius / 57, 360 / 384);
    ctx.translate(-128, 0);
    printBottle(ctx, bottle, shape, ink);
    ctx.restore();
  }, [bottle, ink]);
  return <canvas width={160} height={384} ref={ref} aria-hidden />;
}

export function CellarCatalog({
  cold = false,
  selected,
  choose,
  close,
}: {
  cold?: boolean;
  selected: number;
  choose: (i: number) => void;
  close: () => void;
}) {
  const list = cold ? chilled : spirits;
  const title = cold ? 'Wine Cellar' : 'Glass vitrine';
  const b = list[selected];
  const back = () => choose(-1);
  return (
    <Html fullscreen calculatePosition={centre} zIndexRange={[35, 30]} style={{ pointerEvents: 'none' }}>
      <section
        className="bar-catalog cellar"
        aria-label={title}
        data-panel-right={(cold && selected % 10 < 5) || undefined}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <header>
          <span>
            {title} <small> / {list.length}</small>
          </span>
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
        {b &&
          (isPinned(b) ? (
            <Suspense fallback={null}>
              <Detail index={5} back={back} />
            </Suspense>
          ) : (
            <article aria-live="polite">
              <Portrait
                bottle={b}
                ink={list.slice(0, selected).filter((item) => profile(item) === profile(b)).length}
              />
              <div>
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
                <button onClick={back}>Return bottle</button>
              </div>
            </article>
          ))}
      </section>
    </Html>
  );
}

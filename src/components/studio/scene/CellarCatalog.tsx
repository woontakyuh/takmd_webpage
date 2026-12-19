import { Html } from '@react-three/drei';
import type { Object3D } from 'three';
import { useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { chilled, spirits, dimensions, type Bottle } from './cellarLayout';
import { inspectionLayout, type BottleTurn } from './cellarMotion';
import { cellarInfo } from './cellarInfo';
import './cellar.css';

const centre = (_: Object3D, __: unknown, size: { width: number; height: number }) =>
  [size.width / 2, size.height / 2] as [number, number];

function Inspection({
  bottle,
  back,
  turn,
  width,
  height,
  invalidate,
}: {
  width: number;
  height: number;
  invalidate: () => void;
  bottle: Bottle;
  back: () => void;
  turn: BottleTurn;
}) {
  const layout = inspectionLayout(width, height);
  const drag = useRef<{ id: number; x: number; start: number } | null>(null);
  const info = cellarInfo(bottle);
  const [r, h] = dimensions(bottle);
  const facts = [
    ['Style', info.style],
    ['Age', info.age],
    ['Vintage', info.vintage],
    ['ABV', info.strength],
    ['Volume', info.volume],
    ['Grapes', info.grape],
    ['Origin', info.appellation],
    ['Serve', info.serving],
  ];
  return (
    <>
      <div className="cellar-outside" onClick={back} />
      <div
        className="cellar-turn"
        style={{
          left: layout.x * width,
          top: layout.y * height,
          height: height * layout.height * 1.12,
          width: Math.max(90, (height * layout.height * 2.6 * r) / h),
        }}
        onPointerDown={(e) => {
          if (drag.current || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, start: turn.angle };
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerMove={(e) => {
          const grip = drag.current;
          if (!grip || grip.id !== e.pointerId) return;
          turn.manual = true;
          turn.angle = grip.start + (e.clientX - grip.x) * 0.016;
          invalidate();
        }}
      />
      <span
        className="cellar-hint"
        style={{ left: layout.x * width, top: (layout.y + layout.height * 0.58) * height }}
      >
        ↔ Drag to rotate
      </span>
      <article aria-live="polite" lang="en">
        <div className="cellar-copy">
          <small>{info.origin}</small>
          <h2>{info.brand}</h2>
          <div className="cellar-expression">{info.expression}</div>
          <dl>
            {facts.map(
              ([label, value]) =>
                value && (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ),
            )}
          </dl>
          <p>{info.story}</p>
          <p>{info.character}</p>
        </div>
        <footer>
          <button autoFocus onClick={back}>
            ← Back
          </button>
          <a href={info.source} target="_blank" rel="noreferrer">
            Source ↗
          </a>
        </footer>
      </article>
    </>
  );
}

export function CellarCatalog({
  cold = false,
  switchSection,
  turn,
  selected,
  choose,
  close,
}: {
  cold?: boolean;
  turn: BottleTurn;
  switchSection: () => void;
  selected: number;
  choose: (i: number) => void;
  close: () => void;
}) {
  const { width, height } = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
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
          const controls = e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),select,a');
          const start = controls[0],
            end = controls[controls.length - 1];
          if (e.target === (e.shiftKey ? start : end)) {
            e.preventDefault();
            (e.shiftKey ? end : start).focus();
          }
        }}
        className="bar-catalog cellar"
        aria-label={title}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {b ? (
          <Inspection width={width} height={height} invalidate={invalidate} bottle={b} turn={turn} back={back} />
        ) : (
          <>
            <header>
              <div className="cellar-title">
                <h2>{title}</h2>
                <button autoFocus aria-label="Close cabinet" onClick={close}>
                  Close ×
                </button>
              </div>
              <p>{cold ? 'Select a bottle for wine and sake notes.' : 'Select a bottle for tasting notes.'}</p>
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
          </>
        )}
      </section>
    </Html>
  );
}

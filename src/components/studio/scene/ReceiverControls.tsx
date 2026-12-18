import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { Matrix4, Vector3, type Group } from 'three';
import { dialNames, dials, dialText, type Dial } from './receiver';
import { holdSceneDetails } from './motionIdle';
import type { useStereo } from './useStereo';

type Player = ReturnType<typeof useStereo>;
const targets = [...dialNames, 'loudness'] as const;

export function ReceiverTargets({ player }: { player: Player }) {
  const anchor = useRef<Group>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number; y: number; value: number; moved: boolean; release: () => void;
  } | null>(null);
  const frame = useRef<number | null>(null);
  const pending = useRef<{ name: Dial; value: number } | null>(null);
  const finishDrag = () => {
    drag.current?.release();
    drag.current = null;
  };
  const lastTap = useRef({ name: '', at: 0 });
  const [tip, setTip] = useState<typeof targets[number] | null>(null);
  const timer = useRef<number>(0);
  const [projection] = useState(() => ({
    point: new Vector3(), current: new Matrix4(), last: new Matrix4(), width: 0, height: 0, root: null as HTMLDivElement | null,
  }));
  const show = (name: typeof targets[number]) => {
    setTip(name);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setTip(null), 1250);
  };
  useEffect(() => {
    const wheel = (event: WheelEvent) => {
      if (!overlay.current?.contains(event.target as Node)) return;
      const name = (event.target as HTMLElement).dataset.dial as Dial;
      if (!Object.hasOwn(dials, name)) return;
      event.preventDefault();
      event.stopPropagation();
      const { max, min } = dials[name];
      player.tune(name, player.settings[name] - Math.sign(event.deltaY) * Math.max(1, Math.round((max - min) / 50)));
      show(name);
    };
    document.addEventListener('wheel', wheel, { passive: false, capture: true });
    return () => document.removeEventListener('wheel', wheel, true);
  }, [player]);
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    finishDrag();
  }, []);

  useFrame(({ camera, size }) => {
    const root = overlay.current;
    const base = anchor.current;
    if (!root || !base) return;
    base.updateWorldMatrix(true, false);
    const { point, current, last } = projection;
    current.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(base.matrixWorld);
    if (projection.root === root && projection.width === size.width && projection.height === size.height && current.equals(last)) return;
    projection.root = root;
    projection.width = size.width;
    projection.height = size.height;
    last.copy(current);
    let previous = 0;
    targets.forEach((name, i) => {
      const el = root.children[i] as HTMLElement;
      const x = name === 'loudness' ? 115 : dials[name].x;
      point.set(x, 38, name === 'loudness' ? 194 : 202).applyMatrix4(current);
      const left = (1 + point.x) * size.width / 2;
      const top = (1 - point.y) * size.height / 2;
      const transform = 'translate(' + left.toFixed(1) + 'px,' + top.toFixed(1) + 'px) translate(-50%,-50%)';
      if (el.style.transform !== transform) el.style.transform = transform;
      if (i === 1) {
        const width = Math.min(46, Math.abs(left - previous)).toFixed(1) + 'px';
        if (root.style.width !== width) root.style.width = width;
      }
      previous = left;
    });
  });

  return <group ref={anchor}>
    <Html fullscreen zIndexRange={[28, 24]} style={{ pointerEvents: 'none' }}
      calculatePosition={(_object, _camera, size) => [size.width / 2, size.height / 2]}>
      <div className="receiver-targets" ref={overlay} aria-hidden="true">
        {targets.map(name => <div key={name} data-dial={name}
          onPointerEnter={event => { if (!drag.current && event.pointerType === 'mouse') show(name); }}
          onPointerDown={event => {
            if (drag.current || event.button !== 0) return;
            event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, y: event.clientY, moved: false, release: holdSceneDetails(),
              value: name === 'loudness' ? 0 : player.settings[name] };
            window.clearTimeout(timer.current);
            setTip(name);
          }}
          onPointerMove={event => {
            const start = drag.current;
            if (!start || start.id !== event.pointerId) return;
            const dy = start.y - event.clientY;
            if (!start.moved && Math.abs(dy) < 3) return;
            start.moved = true;
            if (name === 'loudness') return;
            const { max, min } = dials[name];
            pending.current = { name, value: start.value + dy * (max - min) / 150 };
            frame.current ??= requestAnimationFrame(() => {
              frame.current = null;
              const next = pending.current;
              pending.current = null;
              if (next) player.tune(next.name, next.value);
            });
          }}
          onLostPointerCapture={event => {
            if (drag.current?.id !== event.pointerId) return;
            finishDrag();
            setTip(null);
          }}
          onPointerUp={event => {
            event.stopPropagation();
            const start = drag.current;
            if (!start || start.id !== event.pointerId) return;
            finishDrag();
            const at = performance.now();
            if (start.moved) lastTap.current.at = 0;
            else if (name === 'loudness') player.toggleLoudness();
            else if (lastTap.current.name === name && at - lastTap.current.at < 350) {
              player.tune(name, (dials[name].min + dials[name].max) / 2);
              lastTap.current.at = 0;
            } else lastTap.current = { name, at };
            show(name);
          }}>
          {tip === name && <span>{name === 'loudness' ? 'Loudness ' + (player.settings.loudness ? 'on' : 'off')
            : dials[name].label + ' ' + dialText(name, player.settings[name])}</span>}
        </div>)}
      </div>
    </Html>
  </group>;
}

export function TonePanel({ player, open, toggle }: { player: Player; open: boolean; toggle: () => void }) {
  return <>
    <button type="button" aria-label="Receiver EQ" aria-expanded={open} onClick={toggle}>EQ</button>
    {open && <div role="group" aria-label="Fisher 500-TX" className="receiver-eq">
      {dialNames.map(name => {
        const { label, min, max } = dials[name];
        const value = player.settings[name];
        return <label key={name}>{label}
          <input type="range" aria-label={label} min={min} max={max} value={value} aria-valuetext={dialText(name, value)}
            onChange={event => player.tune(name, event.currentTarget.valueAsNumber)} />
          <span>{dialText(name, value)}</span>
        </label>;
      })}
      <button type="button" aria-pressed={player.settings.loudness} onClick={player.toggleLoudness}>Loudness</button>
    </div>}
  </>;
}

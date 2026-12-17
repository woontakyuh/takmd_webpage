import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { LIGHT_PRESETS, LIGHT_PRESET_IDS, type LightIndicator, type LightPreset } from './lightingPresets';
import { switchLabels } from './scene/officePlan';
import { OfficeIcon } from './OfficeIcon';
import type { HaloSettings, ShadePosition } from './types';

export type RoomControl = 'room' | 'halo' | 'shades';

type Props = {
  readonly panelRef?: RefObject<HTMLDivElement | null>;
  readonly preset: LightPreset;
  readonly onPreset: (preset: LightPreset) => void;
  readonly control: RoomControl | null;
  readonly onClose: () => void;
  readonly shades: ShadePosition;
  readonly indicator: LightIndicator;
  readonly automaticLight: boolean;
  readonly onShades: (value: ShadePosition) => void;
  readonly onLights: (value: boolean) => void;
  readonly onAutomaticLight: () => void;
  readonly roomBrightness: number;
  readonly onRoomBrightness: (value: number) => void;
  readonly haloSettings: HaloSettings;
  readonly haloOn: boolean;
  readonly onHaloSettings: (value: HaloSettings) => void;
};

function DeviceIcon({ name }: { readonly name: 'power' | 'temperature' }) {
  const paths = { power: 'M12 3v8M7 5.8a8 8 0 1 0 10 0', temperature: 'M10 14.8V5a2 2 0 0 1 4 0v9.8a4 4 0 1 1-4 0ZM12 10v8' };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function HaloController({ settings, on, onChange }: {
  readonly settings: HaloSettings; readonly on: boolean; readonly onChange: (settings: HaloSettings) => void;
}) {
  const [mode, setMode] = useState<'brightness' | 'temperature'>('brightness');
  const dial = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; angle: number; value: number } | null>(null);
  const brightness = Math.round(settings.brightness * 100);
  const min = mode === 'brightness' ? 0 : 2700;
  const max = mode === 'brightness' ? 100 : 6500;
  const step = mode === 'brightness' ? 1 : 100;
  const value = mode === 'brightness' ? brightness : settings.temperature;
  const update = (next: number) => {
    const snapped = Math.min(max, Math.max(min, Math.round(next / step) * step));
    onChange(mode === 'brightness' ? { ...settings, enabled: true, brightness: snapped / 100 } : { ...settings, temperature: snapped });
  };
  const latest = useRef({ value, step, update });
  latest.current = { value, step, update };
  useEffect(() => {
    const element = dial.current;
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      const current = latest.current;
      current.update(current.value - Math.sign(event.deltaY) * current.step);
    };
    element?.addEventListener('wheel', wheel, { passive: false });
    return () => element?.removeEventListener('wheel', wheel);
  }, []);
  const angleAt = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return Math.atan2((event.clientY - bounds.top - bounds.height / 2) / bounds.height, (event.clientX - bounds.left - bounds.width / 2) / bounds.width) * 180 / Math.PI;
  };
  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, angle: angleAt(event), value };
  };
  const turnDial = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const angle = angleAt(event);
    const delta = ((angle - current.angle + 540) % 360) - 180;
    current.angle = angle;
    current.value = Math.min(max, Math.max(min, current.value + delta / 270 * (max - min)));
    update(current.value);
  };
  const releaseDial = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const changes: Record<string, number> = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: step * 10, PageDown: -step * 10 };
    if (!(event.key in changes) && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    event.stopPropagation();
    update(event.key === 'Home' ? min : event.key === 'End' ? max : value + changes[event.key]);
  };
  return <section className="office-device-halo" aria-label="BenQ ScreenBar Halo 2 controls">
    <div className="office-device-puck" data-powered={on}>
      <div className="office-device-puck-base" aria-hidden="true" />
      <div className="office-device-puck-top">
        <div ref={dial} className="office-device-dial" role="slider" tabIndex={0} data-initial-focus
          aria-label={mode === 'brightness' ? 'Halo brightness' : 'Halo color temperature'} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
          aria-valuetext={mode === 'brightness' ? `${value}% brightness` : `${value} kelvin`} aria-describedby="office-halo-dial-help"
          onPointerDown={startDrag} onPointerMove={turnDial} onPointerUp={releaseDial} onPointerCancel={releaseDial} onLostPointerCapture={() => { drag.current = null; }} onKeyDown={onKeyDown}>
          <span className="office-device-dial-marker" style={{ transform: `rotate(${-135 + (value - min) / (max - min) * 270}deg)` }} aria-hidden="true" />
        </div>
        <div className="office-device-glass">
          <span className="office-device-wordmark" aria-hidden="true">BenQ</span>
          <div className="office-device-readings">
            <button type="button" aria-label="Adjust Halo brightness" aria-pressed={mode === 'brightness'} onClick={() => { setMode('brightness'); dial.current?.focus({ preventScroll: true }); }}>
              <OfficeIcon name="sun" /><span>{brightness}<small>%</small></span><em>Brightness</em>
            </button>
            <button type="button" aria-label="Adjust Halo color temperature" aria-pressed={mode === 'temperature'} onClick={() => { setMode('temperature'); dial.current?.focus({ preventScroll: true }); }}>
              <DeviceIcon name="temperature" /><span>{settings.temperature}<small>K</small></span><em>Temperature</em>
            </button>
          </div>
          <button className="office-device-halo-power" type="button" role="switch" aria-label="Halo 2 power" aria-checked={on}
            onClick={() => onChange({ ...settings, enabled: !on, brightness: settings.brightness || 0.65 })}><DeviceIcon name="power" /></button>
        </div>
      </div>
    </div>
    <p id="office-halo-dial-help" className="office-device-help">Turn the ring · scroll · arrow keys</p>
    <p className="office-device-status">{on ? 'On' : 'Off'} <span aria-hidden="true">·</span> {mode === 'brightness' ? 'Adjusting brightness' : 'Adjusting temperature'}</p>
  </section>;
}

export function OfficeRoomControls({ panelRef, preset, onPreset, control, onClose, shades, indicator, automaticLight, onShades, onLights, onAutomaticLight,
  roomBrightness, onRoomBrightness, haloSettings, haloOn, onHaloSettings }: Props) {
  const localPanel = useRef<HTMLDivElement>(null);
  const panel = panelRef ?? localPanel;
  useEffect(() => {
    if (control) {
      panel.current?.showPopover();
      panel.current?.querySelector<HTMLElement>('[data-initial-focus]')?.focus({ preventScroll: true });
    } else panel.current?.hidePopover();
  }, [control]);
  const lightsOn = indicator !== 'off';
  const roomPercent = Math.round(roomBrightness * 100);
  return <div ref={panel} id="office-room-settings" className="office-room-panel office-device-panel" data-device={control} popover="auto" role="dialog"
    aria-label={control === 'halo' ? 'Halo 2 controls' : control === 'shades' ? switchLabels.shades : 'Room light controls'}
    onToggle={event => { if (event.newState === 'closed') onClose(); }}>
    <header className="office-device-header"><div><strong>{control === 'halo' ? 'ScreenBar Halo 2' : control === 'shades' ? switchLabels.shades : 'Room lighting'}</strong>
      <span>{control === 'halo' ? 'Wireless controller' : control === 'shades' ? 'Window keypad' : 'Wall dimmer'}</span></div>
      <button type="button" onClick={onClose} aria-label="Close controls"><OfficeIcon name="close" /></button></header>
    {control === 'room' && <section aria-label="Room lighting controls">
      <div className="office-device-wallplate office-device-room-plate">
        <div className="office-device-dimmer-mechanism">
          <button className="office-device-rocker" type="button" role="switch" data-initial-focus aria-label="Room lights" aria-checked={lightsOn} onClick={() => onLights(!lightsOn)}>
            <DeviceIcon name="power" /><span>{indicator === 'partial' ? 'Partial' : lightsOn ? 'On' : 'Off'}</span>
          </button>
          <div className="office-device-dimmer-slide">
            <div className="office-device-leds" aria-hidden="true">{[100, 85, 70, 55, 40, 25, 10].map(level => <i key={level} data-lit={lightsOn && roomPercent >= level} />)}</div>
            <input id="office-room-brightness" type="range" min="0" max="100" value={roomPercent} aria-label="Room brightness" aria-orientation="vertical" aria-valuetext={`${roomPercent}% brightness`}
              onChange={event => onRoomBrightness(Number(event.currentTarget.value) / 100)} />
          </div>
        </div>
        <label className="office-device-engraving" htmlFor="office-room-brightness">Room <output>{roomPercent}%</output></label>
      </div>
      <div className="office-device-follow"><span>{automaticLight ? 'Following local light' : 'Manual light'}</span>
        {!automaticLight && <button type="button" onClick={onAutomaticLight}>Use local light</button>}</div>
      <div className="office-device-presets" role="group" aria-label="Lighting presets">
        {LIGHT_PRESET_IDS.map(key => <button type="button" key={key} aria-pressed={preset === key} onClick={() => onPreset(key)}>
          <i style={{ background: `linear-gradient(110deg, ${LIGHT_PRESETS[key].gradient[0]}, ${LIGHT_PRESETS[key].gradient[1]})` }} aria-hidden="true" />{LIGHT_PRESETS[key].label}</button>)}
      </div>
    </section>}
    {control === 'halo' && <HaloController settings={haloSettings} on={haloOn} onChange={onHaloSettings} />}
    {control === 'shades' && <section className="office-device-wallplate office-device-shade-plate">
      <div role="group" aria-label="Both windows" className="office-device-shade-actions">
        {(['stacked', 'open', 'closed'] as const).map(stop => {
          const active = shades === stop;
          return <button key={stop} type="button" aria-pressed={active} data-initial-focus={active || undefined}
            onClick={() => onShades(stop)}>
            {stop === 'stacked' ? 'Stack aside' : stop === 'open' ? 'Open 75°' : 'Close vanes'}
          </button>;
        })}
      </div>
      <span className="office-device-engraving">BOTH WINDOWS</span>
    </section>}
  </div>;
}

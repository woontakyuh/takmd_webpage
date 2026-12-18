export const LIGHT_PRESETS = {
  warm: { label: 'Warm', downlights: .7, shelf: .8, stands: 1, color: '#ffd29a', gradient: ['#ffad52', '#ffe2b9'] },
  bright: { label: 'Bright', downlights: 1, shelf: .6, stands: .8, color: '#fff2dd', gradient: ['#ffe9c9', '#fff4e2'] },
  relax: { label: 'Relax', downlights: .3, shelf: .7, stands: .55, color: '#ffbd7b', gradient: ['#e78340', '#ffd7a5'] },
  colorful: { label: 'Night colorful', downlights: .1, shelf: .4, stands: .32, color: '#ffc59a', gradient: ['#ff7954', '#60b8b1'] },
  fairfax: { label: 'Fairfax', downlights: .55, shelf: .75, stands: .75, color: '#ffdab2', gradient: ['#e8ad64', '#a6ba85'] },
} as const;

export type LightPreset = keyof typeof LIGHT_PRESETS;
export const LIGHT_PRESET_IDS: readonly LightPreset[] = ['warm', 'bright', 'relax', 'colorful', 'fairfax'];
export type RoomLightPalette = { readonly color: string; readonly gradient: readonly [string, string] };
export type StandIndex = 0 | 1;
export type LightIndicator = 'off' | 'partial' | 'on';
type StandStates = readonly [boolean | null, boolean | null];
export interface RoomLightSettings {
  readonly preset: LightPreset;
  readonly manual: boolean | null;
  readonly brightness: number;
  readonly lastNonzero: number;
  readonly stands: StandStates;
}
export const initialRoomLights: RoomLightSettings = {
  preset: 'warm', manual: null, brightness: 1, lastNonzero: 1, stands: [null, null],
};

type RoomCommand =
  | { type: 'power'; on: boolean }
  | { type: 'preset'; preset: LightPreset }
  | { type: 'brightness'; value: number }
  | { type: 'auto' }
  | { type: 'stand'; index: StandIndex; on: boolean };

export function changeRoomLights(state: RoomLightSettings, action: RoomCommand): RoomLightSettings {
  switch (action.type) {
    case 'brightness': {
      const brightness = Math.min(1, Math.max(0, action.value));
      return { ...state, manual: brightness > 0, brightness, lastNonzero: brightness || state.lastNonzero };
    }
    case 'power':
      return { ...state, manual: action.on, brightness: state.lastNonzero };
    case 'preset':
      return { ...state, manual: true, preset: action.preset, brightness: state.lastNonzero };
    case 'auto':
      return { ...state, manual: null, brightness: 1, lastNonzero: 1 };
    case 'stand': {
      const stands: [boolean | null, boolean | null] = [...state.stands];
      stands[action.index] = action.on;
      return { ...state, stands };
    }
  }
}

export function roomZones(settings: RoomLightSettings, daylightPower: number) {
  const { manual, brightness, stands } = settings;
  const preset = LIGHT_PRESETS[settings.preset];
  const master = (manual === null ? daylightPower : Number(manual)) * brightness;
  // A local stand can be used in daylight. The wall power and dimmer always
  // take precedence over this exception, without changing either switch.
  const stand = (enabled: boolean | null) => preset.stands * (enabled === false ? 0
    : enabled && manual === null ? brightness : master);
  const lamps = [stand(stands[0]), stand(stands[1])] as const;
  const indicator: LightIndicator = master && lamps.every(level => level > 0) ? 'on'
    : master || lamps.some(level => level > 0) ? 'partial' : 'off';
  // A local display strip stays dim in automatic daylight. Manual off still wins.
  const bar = preset.shelf * (manual === null ? Math.max(master, .32 * brightness) : master);
  return { master, bar, downlights: preset.downlights * master, shelf: preset.shelf * master, lamps, indicator };
}
export type RoomZones = ReturnType<typeof roomZones>;

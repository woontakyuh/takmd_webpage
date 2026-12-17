# Office pointer feedback

## Adding a click target

Both linen stands use `useStandLamp`, which calls `useSceneAction` once per stand. Its handlers belong to the group containing the visible parts. The point light stays outside that group so hover only affects the surface finish. For a new click target, attach the action to its visible parts as shown below.

```tsx
import { useSceneAction } from './useSceneAction';

const { handlers } = useSceneAction({ disabled: editing, onActivate: toggleLamp });
return <group name="Stand light" {...handlers}>{children}</group>;
```

Keep the light mounted and change its intensity when toggled. Pass `hoverOwner: lampRef` if a separate transparent pick mesh needs to highlight a visible group. Exhibit navigation already uses this hook through `Interactive`. Use `onHoverChange` only for an existing secondary response such as the TV backlight or a label. For objects with custom gestures, spread the result of `useSceneHover(disabled)` alongside the existing down/up/click handlers. Never install both hooks on the same object.

Hover requires an unpressed mouse. The canvas owns one target at a time. Leaving, pressing, cancellation, blur, disabling and unmounting clear it. The renderer adjusts existing color, emissive and opacity values for the draw, then restores them in `finally`. Shared finishes outside the target are excluded. On mouse-capable low-tier devices, batches stay inside the target. Touch-only devices keep room-wide batches. The wall TV retains its existing `hoverReactions` intensity path. Keyboard focus styles and tap intent remain independent.

## Academic office inventory

The 51 rows count independent 3D pick targets at rest, including objects outside the current camera frame. Each row gets the common surface highlight. “Label” means a hover-specific caption, excluding printed text, focus panels and accessible names. A selected exhibit with no further action is disabled. Eight additional book controls bring the sweep total to 59.

| # | Object | Click | Cursor | Visual | Label |
|---|---|---|---|---|---|
| 1 | DESKER display | Sit / stand | pointer | Screen | Desk height · Sit / Stand |
| 2 | ScreenBar Halo 2 dial | Light settings | pointer | Dial | — |
| 3 | Mac mini including the Codex decoration | Projects | pointer | Case | — |
| 4 | Claude heart sticker | Memory | pointer | Sticker | — |
| 5 | Research volume | Research | pointer | Book | — |
| 6 | Work monitor | CV | pointer | Case and screen | — |
| 7 | Wall TV | Education | pointer | Screen and backlight | — |
| 8 | Personal painting | Inspect | pointer | Frame and print | — |
| 9 | SZQ Gallery canvas | Inspect | pointer | Canvas | — |
| 10 | Physician coat | Inspect | pointer | Garment | — |
| 11 | Control gi | Inspect | pointer | Garment | — |
| 12 | Family photograph | Inspect | pointer | Frame and screen | — |
| 13 | Side glass | Window view | pointer | Glass tint | — |
| 14 | Desk glass | Window view | pointer | Glass tint | — |
| 15 | Neurospine honor | Collection / item | pointer | Frame | — |
| 16 | KOSESS honor | Collection / item | pointer | Frame | — |
| 17 | WCMISST certificate | Collection / item | pointer | Frame | — |
| 18 | TSESS certificate | Collection / item | pointer | Frame | — |
| 19 | KSNS credential | Collection / item | pointer | Frame | — |
| 20 | SNU credential | Collection / item | pointer | Frame | — |
| 21 | KOMISS credential | Collection / item | pointer | Frame | — |
| 22 | SNU master's honor | Collection / item | pointer | Award | — |
| 23 | Hallym plaque | Collection / item | pointer | Award | — |
| 24 | SNUH award | Collection / item | pointer | Award | — |
| 25 | KOMISS award | Collection / item | pointer | Award | — |
| 26 | CGBIO workshop photograph | Collection / item | pointer | Frame | — |
| 27 | CGBIO faculty certificate | Collection / item | pointer | Frame | — |
| 28 | Award ceremony photograph | Inspect | pointer | Frame and screen | — |
| 29 | KOSESS Best Shorts Award | Focus, then external link | pointer | Metal | — |
| 30 | Fender Stratocaster | Music corner | pointer | Guitar | — |
| 31 | Deluxe Reverb | Music corner | pointer | Amplifier | — |
| 32 | Proposal frame | Open recording | pointer | Frame and screen | — |
| 33 | Vintage stereo and turntable | Focus, then playback toggle | pointer | Equipment | — |
| 34 | LP rack | Browse | pointer | Sleeves | — |
| 35 | Room light wall switch | Settings | pointer | Switch | — |
| 36 | Roller blind wall switch | Settings | pointer | Switch | — |
| 37 | Rhoton | Shelf / read | pointer | Book | — |
| 38 | Benzel volume 1 | Shelf / read | pointer | Book | — |
| 39 | Benzel volume 2 | Shelf / read | pointer | Book | — |
| 40 | Emory University Spine | Shelf / read | pointer | Book | — |
| 41 | CSRS Abstract Book | Shelf / read | pointer | Book | — |
| 42 | Consciousness | Shelf / read | pointer | Book | — |
| 43 | Essays on Life After Retirement | Shelf / read | pointer | Book | — |
| 44 | A Woodpecker on My Walk | Shelf / read | pointer | Book | — |
| 45 | Calendar flip clock | Calendar | pointer | Clock | — |
| 46 | Spine specimen | Cadaver workshop | pointer | Model | — |
| 47 | Lumbar training box | Dummy workshop | pointer | Model | — |
| 48 | Pig plush | Animal workshop | pointer | Model | — |
| 49 | Biportal endoscope tray | UBE | pointer | Instruments | — |
| 50 | Left linen stand | Toggle left lamp | pointer | Shade, stem and base | — |
| 51 | Right linen stand | Toggle right lamp | pointer | Shade, stem and base | — |

## Controls available after interaction

| Object or control | Cursor | Visual | Hover label |
|---|---|---|---|
| Rhoton and CSRS, each cover, left and right page | pointer | Surface tint on available directions | — |
| Woodpecker cover and left return surface | pointer | Surface tint | — |
| Receiver bass, treble, balance, volume and loudness | pointer | Local highlight | Name and value |
| Ten LP sleeves | pointer | Sleeve preview and highlight | Album and artist |
| Album previous, next, select, back, track list, playback, close | pointer | Control highlight | Existing text |
| Stereo track picker, previous, next, play, volume, EQ, sliders and loudness | pointer | Control highlight | Existing titles where provided |
| Halo power, mode and dial, room light rocker, presets, blind hold and full-travel buttons | pointer | Control highlight | — |
| Window magnification, navigation, guided views, help, links, light preview, close and back buttons | pointer | Control highlight | Existing titles where provided |
| CV, projects, research, TV, calendar, book catalogue, photographs and recording controls | pointer | Control highlight on enabled buttons, links, selectors, summaries and sliders | Existing titles where provided |

The DOM path in `../officeControlHover.ts` delegates mouse events to enabled controls, including the reader portals. Backdrop dismissal, camera dragging, keyboard-only launchers and furniture arrangement handles are separate gestures. The chair and loose props have no action in this revision. The cabinet, lecture stack, magazine, original folio and old TV preview targets use the same hook where enabled in other editions. They are absent from this room.

## Verification

Run `node scripts/test-office-hover.mjs dist .omo/evidence/hover-lane 4396` from the repository root with an existing build. The optional last argument selects the preview port (default 4397). The test enumerates registered click and release handlers independently, checks the draw-time response, material identities, light identities and visibility, shader compilation and program IDs, then exercises representative screen coordinates and conditional panels. The output directory contains screenshots and `sweep.json`. Run `bun test src/components/studio/scene/HoverAccent.test.mjs` for shared materials and draw restoration.

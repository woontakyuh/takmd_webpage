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

The 57 rows count independent 3D pick targets at rest, including objects outside the current camera frame. Each row gets the common surface highlight. “Label” means a hover-specific caption, excluding printed text, focus panels and accessible names. A selected exhibit with no further action is disabled. Eight additional book controls bring the sweep total to 65.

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
| 36 | Sheer shades wall switch | Settings | pointer | Switch | — |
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
| 52 | Sofa | Sit facing the TV and speakers | pointer | Sofa | — |
| 53 | Florence Knoll armchair | Sit facing the library | pointer | Chair upholstery | — |
| 54 | Open spirits shelves | Approach Spirits | pointer | Walnut back and tray | — |
| 55 | Spirit bottles | Approach Spirits or inspect label | pointer | Spirit bottles | — |
| 56 | Smoked glass doors | Approach Wine | pointer | Glass doors | — |
| 57 | Wine rack | Approach Wine or inspect label | pointer | Chilled bottles | — |

## Controls available after interaction

| Object or control | Cursor | Visual | Hover label |
|---|---|---|---|
| Rhoton and CSRS, each cover, left and right page | pointer | Surface tint on available directions | — |
| Woodpecker cover and left return surface | pointer | Surface tint | — |
| Face the room, Face the river, Spirits, Wine, bottle selector, Back and Close | pointer | Control highlight on enabled controls | — |
| Receiver bass, treble, balance, volume and loudness | pointer | Local highlight | Name and value |
| Ten LP sleeves | pointer | Sleeve preview and highlight | Album and artist |
| Album previous, next, select, back, track list, playback, close | pointer | Control highlight | Existing text |
| Stereo track picker, previous, next, play, volume, EQ, sliders and loudness | pointer | Control highlight | Existing titles where provided |
| Halo power, mode and dial, room light rocker, presets, Stack aside, Open 75° and Close vanes buttons | pointer | Control highlight | — |
| Window magnification, navigation, guided views, help, links, light preview, close and back buttons | pointer | Control highlight | Existing titles where provided |
| CV, projects, research, TV, calendar, book catalogue, photographs and recording controls | pointer | Control highlight on enabled buttons, links, selectors, summaries and sliders | Existing titles where provided |

The DOM path in `../officeControlHover.ts` delegates mouse events to enabled controls, including the reader portals. Backdrop dismissal, camera dragging, keyboard-only launchers and furniture arrangement handles are separate gestures. The desk chair and loose props have no action in this revision. The tall cabinet, lecture stack, magazine, original folio and old TV preview targets use the same hook where enabled in other editions. They are absent from this room.

## Verification

Run `nice -n 15 node scripts/test-office-hover.mjs dist .omo/evidence/seat-hover 4398` from the repository root with an existing build. The optional last argument selects the preview port (default 4397). The test enumerates registered click and release handlers independently, checks the draw-time response, material identities, light identities and visibility, shader compilation and program IDs, then exercises representative screen coordinates and conditional panels. The sweep covers 57 room targets, the two open racks and eight book surfaces. It checks the chair and section buttons separately. The output directory contains screenshots and `sweep.json`. Run `bun test src/components/studio/scene/HoverAccent.test.mjs` for shared materials and draw restoration.

## Library drinks

Select a shelf or its bottles to approach. Spirits raises the shelf lighting and Wine opens the glass doors after arrival. The guide lets you switch sections. Pick a bottle for notes and Back to return it. Close or Escape restores the previous view. Tapping outside dismisses the notes first, then the guide. Only the opened section requests an atlas. Each selected label loads separately.

## First-person seats

Click the sofa to face the stereo. The guest armchair starts facing the library and swivels toward the river. Use Face the room or Face the river to turn it. Click the window for the river. Both seats allow turns of 60° to one side and 78.3° to the other, relative to the initial gaze. Dragging vertically shifts the lens while the eye stays fixed. Escape, Stand up or a tap on empty space restores the previous orbit, lens shift and zoom. The LP rack returns to the sofa when closed. Either drinks section returns to the previous view, including the current seat and head direction. During playback the resolved intensity of each linen stand is multiplied by 0.78, so a lamp switched off stays off.

With a production build available, run `nice -n 15 node scripts/test-office-seats.mjs all` for desktop, phone touch emulation and software rendering. Use `moved` to repeat after panning, walking and zooming out. Run one at a time on port 4398. The harness records animation timestamps and render submissions separately. A browser can run animation callbacks while the software renderer is waiting for its previous frame.

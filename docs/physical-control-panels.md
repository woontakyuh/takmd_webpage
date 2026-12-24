# Physical control panels — 2026-09-08

Companion to DESIGN.md §§50–56. These panels reconstruct the approved devices as DOM/CSS controls, preserving the existing callbacks and independent room/Halo settings. They do not connect to real hardware.

## Reference contract

- BenQ ScreenBar Halo 2: [official product](https://www.benq.com/en-us/lighting/monitor-light/screenbar-halo-2.html), [official controller photograph](https://image.benq.com/is/image/benqco/effortless-precision). Both inspected in a browser. Dark metallic outer ring, recessed round glass, sloped face and deeper rear housing; luminous numeric readout. The ring adjusts the selected brightness or Kelvin setting; glass buttons select each mode and toggle power.
- Sheer shades use a single warm ivory wallplate with three flush keys for both windows. The selected key is dark green with a white label.
- Room light: original warm-ivory wall dimmer, using the existing room plaster/material palette; large tactile power paddle and a vertical slide with a restrained segmented level indicator. Keep all five existing lighting palettes below the plate.

## Tokens and behaviour

Device panels use existing Manrope, 180ms feedback, 44px hit targets, studio ink/muted/teal and the 280px maximum width. The framing is transparent so the device silhouette and room remain visible. Controls have fixed material tokens independent of day/night: ivory `#eeeae2`, ivory highlight `#f8f6f0`, edge `#c7c3b9`, engraved ink `#5c655f`; Halo metal `#343735`, metal edge `#858981`, glass `#141917`, readout `#e2e8da`, dimmed readout `#89948b`. Day/night changes only the small inherited title/help surfaces.

Halo dial: captured circular pointer dragging, wheel steps, Arrow keys, Page Up/Down and Home/End; clamp at 0–100% or 2700–6500K in 100K steps. Turning brightness enables Halo, while temperature changes preserve power. The native room range retains keyboard and assistive touch support. Avoid timers, idle animations and new dependencies. The nearest [beui range-slider source](https://beui.dev/r/range-slider/raw) was read: preserve immediate interruptible control and contained thumb bounds; this project uses direct transforms rather than spring-delayed values. Existing reduced-motion CSS disables feedback transitions.

Popover remains nonmodal with light dismissal and Escape; opening focuses the corresponding primary control without locking the room. Reset local light remains available after manual room adjustment. On narrow/short screens the bounded panel scrolls vertically without page overflow.

Desktop room-light and shade panels follow the actual wall-switch projection, using the free left side first so the window stays visible during shade travel. Keep a 24px gap from the switch and a 16px viewport gutter; use adjacent available space and clamp the measured panel bounds when the camera or viewport changes. Update positioning directly without rerendering the scene. Halo uses the same placement at its actual desk dial, on the free side of the projected Mac mini top, while retaining its dial presentation and interactions. Narrow screens retain the compact touch panel. Lighting presets keep their existing appearance and position; integrating engraved preset words into the plate is a proposal only.

## Sheer shades

The wall switch and Controls menu open the same keypad. Both windows start in **Stack aside**, with the fabric parked at the ends away from the glazed corner. **Open 75°** spreads the carriers and lets visitors see between the vanes. **Close vanes** rotates the fabric for privacy. The switch indicator lights in both deployed positions.

Each native button uses the shared mouse highlight and exposes its selection through `aria-pressed`. Opening the panel focuses the selected key. The fabric can reverse in motion and stops requesting frames on arrival. Reduced motion makes changes immediate. Inspecting the view temporarily stacks the fabric and restores the selected position on exit.

The sheer face uses 38% opacity in daylight and 14% at night. Low-tier devices draw opaque pleats with clear gaps. Neither changing the lighting nor operating the vanes requires a new shader.

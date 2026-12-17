// Drei panels and modal viewers can live outside the React root. Native pointer
// events also distinguish a mouse from a touch on the same hybrid screen.
const scope = '.studio, .office-music-portal, .slide-viewer, .room-photo-viewer, .tv-teaching-expanded';
const controls = 'button:enabled, a[href], summary, input:enabled, select:enabled, [role="slider"], [data-dial], [data-engage]';

export function officeControlHover() {
  let active: Element | null = null;
  function clear() {
    active?.removeAttribute('data-office-hover');
    active = null;
  }
  function enter(event: PointerEvent) {
    clear();
    if (event.pointerType !== 'mouse' || event.buttons || !(event.target instanceof Element)) return;
    const control = event.target.closest(controls);
    if (!control?.closest(scope) || control.closest('[inert], [aria-disabled="true"]')) return;
    active = control;
    active.setAttribute('data-office-hover', '');
  }
  document.addEventListener('pointerover', enter, true);
  document.addEventListener('pointerout', clear, true);
  document.addEventListener('pointercancel', clear, true);
  window.addEventListener('blur', clear);
  return () => {
    clear();
    document.removeEventListener('pointerover', enter, true);
    document.removeEventListener('pointerout', clear, true);
    document.removeEventListener('pointercancel', clear, true);
    window.removeEventListener('blur', clear);
  };
}

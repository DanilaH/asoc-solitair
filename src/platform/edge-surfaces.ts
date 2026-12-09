export interface EdgeColors { top:string; bottom:string; side:string }

/** Measure decorative paint in the same coordinate space as the native slot. */
export function installEdgeSurfaces(onColors?: (colors:EdgeColors) => void) {
  const root = document.documentElement;
  const app = document.querySelector<HTMLElement>('#app')!;
  const slot = document.querySelector<HTMLElement>('#banner-slot')!;
  const context = onColors ? document.createElement('canvas').getContext('2d', {willReadFrequently:true}) : null;
  if (context) context.canvas.width = context.canvas.height = 1;
  let frame = 0;
  let colorKey = '';
  let floor = -1;
  let height = -1;
  function composite(base:string, overlay:string) {
    // Resolve CSS colors (including color-mix) and alpha. This canvas never
    // reads the scene, the ad creative or the system UI.
    context!.fillStyle = base;
    context!.fillRect(0, 0, 1, 1);
    context!.fillStyle = overlay;
    context!.fillRect(0, 0, 1, 1);
    const {data} = context!.getImageData(0, 0, 1, 1);
    return '#' + Array.from(data.slice(0, 3), value => value.toString(16).padStart(2, '0')).join('');
  }
  function update() {
    const appRect = app.getBoundingClientRect();
    const slotRect = slot.getBoundingClientRect();
    // When there is no reserve, continue the visible navigation's surface
    // from its edge through the ordinary bottom inset.
    const footer = app.querySelector<HTMLElement>('.home-v5-nav') ?? app.querySelector<HTMLElement>('.casual-tray');
    const footerRect = footer?.getBoundingClientRect();
    const reserved = slotRect.height > 0;
    const boundary = reserved ? slotRect.top : footerRect?.height ? footerRect.bottom : appRect.bottom;
    const nextFloor = Math.max(0, Math.min(appRect.height, boundary - appRect.top));
    const nextHeight = reserved ? Math.max(0, appRect.bottom - boundary) : -1;
    if (nextFloor !== floor) {
      floor = nextFloor;
      root.style.setProperty('--edge-floor', `${floor}px`);
    }
    if (nextHeight !== height) {
      height = nextHeight;
      if (height < 0) root.style.removeProperty('--edge-band');
      else root.style.setProperty('--edge-band', `${height}px`);
    }

    if (!context || !onColors) return;
    const dialog = document.querySelector<HTMLDialogElement>('dialog:modal');
    const panel = dialog ? getComputedStyle(dialog) : undefined;
    const sheetOwnsEdge = Boolean(panel?.getPropertyValue('--edge-scene-art').trim());
    const surface = sheetOwnsEdge ? panel! : getComputedStyle(app);
    const shade = dialog && !sheetOwnsEdge ? getComputedStyle(dialog, '::backdrop').backgroundColor : 'transparent';
    const paint = (edge:keyof EdgeColors) => composite(surface.getPropertyValue(`--edge-${edge}`).trim(), shade);
    const colors = {top:paint('top'), bottom:paint('bottom'), side:paint('side')};
    const key = `${colors.top}/${colors.bottom}/${colors.side}`;
    if (key !== colorKey) {
      colorKey = key;
      onColors(colors);
    }
  }
  const refresh = () => {
    if (!frame) frame = requestAnimationFrame(() => {frame = 0; update();});
  };
  // ResizeObserver runs before paint, including changes that only resize the
  // ad reservation. There is no layout write or SDK measurement here.
  const sizes = new ResizeObserver(update);
  sizes.observe(app);
  sizes.observe(slot);
  const home = app.querySelector('#home');
  if (home) sizes.observe(home);
  // A bounded dialog's backdrop animates independently of its DOM box.
  // Refresh at the end of entry so the icon choice uses the settled paint.
  document.addEventListener('animationend', refresh);
  document.addEventListener('transitionend', refresh);
  const attrs = new MutationObserver(refresh);
  attrs.observe(root, {attributes:true, attributeFilter:['data-banner-slot','data-casual','data-collection']});
  attrs.observe(app, {attributes:true, attributeFilter:['data-screen','data-casual','data-cozy','data-palette','data-reward-theme']});
  if (home) attrs.observe(home, {attributes:true, attributeFilter:['data-collection-shell']});
  for (const dialog of document.querySelectorAll('dialog')) {
    attrs.observe(dialog, {attributes:true, attributeFilter:['open','data-larets','data-panel-family','data-season','data-sheet-exit']});
  }
  refresh();
  return {refresh, destroy() {
    cancelAnimationFrame(frame);
    document.removeEventListener('animationend', refresh);
    document.removeEventListener('transitionend', refresh);
    sizes.disconnect();
    attrs.disconnect();
  }};
}

import {Capacitor,registerPlugin} from '@capacitor/core';
import {resolveNativeSafeAreaCss} from '@danilah/mini-games-kit/layout';
import {installEdgeSurfaces, type EdgeColors} from './edge-surfaces';
export interface WindowGeometry {left:number;top:number;right:number;bottom:number;webX:number;webY:number;webWidth:number;webHeight:number;windowWidth:number;windowHeight:number;barsVisible:boolean;imeVisible:boolean}
type Viewport = { width: number; height: number };
type AppBounds = { left: number; right: number };

export function readLayoutViewport(): Viewport {
  const { width, height } = document.documentElement.getBoundingClientRect();
  return { width, height };
}

export function projectWindowInsets(value: WindowGeometry, viewport: Viewport,
    app: AppBounds = { left: 0, right: viewport.width }) {
  const { webX, webY, webWidth, webHeight, windowWidth, windowHeight, left, top, right, bottom } = value;
  const result = resolveNativeSafeAreaCss({
    viewport,
    webView: { x: webX, y: webY, width: webWidth, height: webHeight },
    root: { width: windowWidth, height: windowHeight },
    safeInsets: { left, top, right, bottom },
  });
  if (result.kind === 'hidden' || !Number.isFinite(app.left) || !Number.isFinite(app.right) ||
      app.left >= app.right) return;
  const innerLeft = Math.max(app.left, result.rect.x);
  const innerRight = Math.min(app.right, result.rect.x + result.rect.width);
  if (innerLeft >= innerRight) return;
  return { root: result.insets, app: {
    left: innerLeft - app.left,
    right: app.right - innerRight,
  } };
}
/** Insets use measured WebView/CSS scale, never Android density a second time. */
export function installNativeWindow() {
  const bridge=Capacitor.isNativePlatform() ? registerPlugin<{
    insets():Promise<WindowGeometry>;
    paintEdges(colors:EdgeColors):Promise<void>;
    addListener(name:string,listener:(g:WindowGeometry)=>void):Promise<{remove():Promise<void>}>;
  }>('SolitaireWindow') : undefined;
  const surfaces = installEdgeSurfaces(bridge ? colors => {void bridge.paintEdges(colors).catch(()=>{});} : undefined);
  const events = new AbortController();
  const options = {signal:events.signal};
  let latest:WindowGeometry|undefined, geometryKey='', eventKey='';
  let revision = 0;
  const app = document.querySelector('#app');
  const root = document.documentElement;
  const apply=(value:WindowGeometry)=>{
    if (events.signal.aborted) return;
    latest=value;
    const viewport = readLayoutViewport();
    const insets = projectWindowInsets(value, viewport, app?.getBoundingClientRect());
    root.dataset.immersive=String(!value.barsVisible);
    root.dataset.ime=String(value.imeVisible);
    surfaces.refresh();
    if (!insets) return;
    const next = JSON.stringify(insets);
    const geometryChanged = geometryKey !== next;
    if (geometryChanged) {
      geometryKey = next;
      for (const [edge, px] of Object.entries(insets.root)) root.style.setProperty('--native-safe-' + edge, px + 'px');
      for (const [edge, px] of Object.entries(insets.app)) root.style.setProperty('--native-app-safe-' + edge, px + 'px');
    }
    const nextEvent = JSON.stringify([next, value.barsVisible, value.imeVisible]);
    if (nextEvent === eventKey) return;
    eventKey = nextEvent;
    window.dispatchEvent(new CustomEvent('solitaire-window-layout',{detail:{...insets.root,app:insets.app,native:value}}));
    if (geometryChanged) window.dispatchEvent(new Event('resize'));
  };
  const refresh = () => {
    surfaces.refresh();
    const requested = ++revision;
    void bridge?.insets().then(value => {
      if (requested === revision) apply(value);
    }).catch(()=>{});
  };
  const listener = bridge?.addListener('insetsChanged', value => {
    revision++;
    apply(value);
  }).catch(()=>undefined);
  const resized = () => { if (latest) apply(latest); else surfaces.refresh(); };
  const observer = bridge && app ? new ResizeObserver(resized) : undefined;
  if (app) observer?.observe(app);
  window.addEventListener('resize',resized,options);
  window.visualViewport?.addEventListener('resize', refresh, options);
  window.addEventListener('focus',refresh,options);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();},options);
  refresh();
  import.meta.hot?.dispose(()=>{
    events.abort();
    observer?.disconnect();
    surfaces.destroy();
    void listener?.then(value=>value?.remove()).catch(()=>{});
  });
}

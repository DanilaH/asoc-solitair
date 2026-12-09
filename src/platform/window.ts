import {Capacitor,registerPlugin} from '@capacitor/core';
import {installEdgeSurfaces, type EdgeColors} from './edge-surfaces';
export interface WindowGeometry {left:number;top:number;right:number;bottom:number;webX:number;webY:number;webWidth:number;webHeight:number;windowWidth:number;windowHeight:number;barsVisible:boolean;imeVisible:boolean}
export function projectWindowInsets(value:WindowGeometry,width:number,app:{left:number;right:number}={left:0,right:width}){
  const scale=value.webWidth/width;if(!Number.isFinite(scale)||scale<=0)return;
  return {top:Math.max(0,value.top-value.webY)/scale,
    bottom:Math.max(0,value.bottom-(value.windowHeight-value.webY-value.webHeight))/scale,
    left:Math.max(0,(value.left-value.webX)/scale-app.left),
    right:Math.max(0,(value.right-(value.windowWidth-value.webX-value.webWidth))/scale-(width-app.right))};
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
  const apply=(value:WindowGeometry)=>{
    if (events.signal.aborted) return;
    latest=value;
    const app=document.querySelector('#app')?.getBoundingClientRect();
    const insets=projectWindowInsets(value,window.innerWidth,app);if(!insets)return;
    const root=document.documentElement;
    root.dataset.immersive=String(!value.barsVisible);
    root.dataset.ime=String(value.imeVisible);
    surfaces.refresh();
    const next = JSON.stringify(insets);
    const geometryChanged = geometryKey !== next;
    if (geometryChanged) {
      geometryKey = next;
      for (const [edge, px] of Object.entries(insets)) root.style.setProperty('--native-safe-' + edge, px + 'px');
    }
    const nextEvent = JSON.stringify([next, value.barsVisible, value.imeVisible]);
    if (nextEvent === eventKey) return;
    eventKey = nextEvent;
    window.dispatchEvent(new CustomEvent('solitaire-window-layout',{detail:{...insets,native:value}}));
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
  window.addEventListener('resize',()=>{if(latest)apply(latest);else surfaces.refresh();},options);
  window.addEventListener('focus',refresh,options);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();},options);
  refresh();
  import.meta.hot?.dispose(()=>{
    events.abort();
    surfaces.destroy();
    void listener?.then(value=>value?.remove()).catch(()=>{});
  });
}

import {Capacitor,registerPlugin} from '@capacitor/core';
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
  if (!Capacitor.isNativePlatform()) return;
  const bridge=registerPlugin<{insets():Promise<WindowGeometry>;addListener(name:string,listener:(g:WindowGeometry)=>void):Promise<{remove():Promise<void>}>}>('SolitaireWindow');
  let latest:WindowGeometry|undefined,key='';
  const apply=(value:WindowGeometry)=>{
    latest=value;
    const app=document.querySelector('#app')?.getBoundingClientRect();
    const insets=projectWindowInsets(value,window.innerWidth,app);if(!insets)return;
    const next=JSON.stringify([insets,value.barsVisible,value.imeVisible]);if(next===key)return;key=next;
    for(const [edge,px]of Object.entries(insets))document.documentElement.style.setProperty('--native-safe-'+edge,px+'px');
    document.documentElement.dataset.immersive=String(!value.barsVisible);
    document.documentElement.dataset.ime=String(value.imeVisible);
    window.dispatchEvent(new CustomEvent('solitaire-window-layout',{detail:{...insets,native:value}}));
    window.dispatchEvent(new Event('resize'));
  };
  void bridge.addListener('insetsChanged',apply).catch(()=>{});
  void bridge.insets().then(apply).catch(()=>{});
  window.addEventListener('resize',()=>{if(latest)apply(latest)});
  window.addEventListener('focus',()=>{void bridge.insets().then(apply).catch(()=>{})});
}

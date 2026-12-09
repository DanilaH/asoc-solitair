import {expect,it} from 'vitest';
import {projectWindowInsets,type WindowGeometry} from '../../src/platform/window';
const full:WindowGeometry={left:0,top:66,right:0,bottom:66,webX:0,webY:0,webWidth:1080,webHeight:2340,windowWidth:1080,windowHeight:2340,barsVisible:false,imeVisible:false};
it('projects physical cutout/gesture insets exactly once using measured WebView/CSS scale',()=>{
 expect(projectWindowInsets(full,360)).toEqual({top:22,bottom:22,left:0,right:0});
 expect(projectWindowInsets({...full,webWidth:990,windowWidth:990},360)?.top).toBe(24);
});
it('does not double reserve native offsets, keyboard-resized bounds or the tablet margin',()=>{
 expect(projectWindowInsets({...full,webY:66,webHeight:2208},360)).toEqual({top:0,bottom:0,left:0,right:0});
 expect(projectWindowInsets({...full,imeVisible:true,webHeight:1300},360)?.bottom).toBe(0);
 expect(projectWindowInsets({...full,left:90,right:90},360,{left:40,right:320})).toEqual({top:22,bottom:22,left:0,right:0});
 expect(projectWindowInsets({...full,left:66,webX:66,webWidth:1014},338)?.left).toBe(0);
});
it('rejects unlaid-out WebViews and keeps transient reveal from moving interactive geometry',()=>{
 expect(projectWindowInsets({...full,webWidth:0},360)).toBeUndefined();
 expect(projectWindowInsets({...full,barsVisible:true},360)).toEqual(projectWindowInsets(full,360));
});

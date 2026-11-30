const fs=require('node:fs');const vm=require('node:vm');const assert=require('node:assert/strict');
const source=fs.readFileSync('avatar.js','utf8');const manifest=JSON.parse(fs.readFileSync('images/threepeater/animation.json','utf8'));
async function setup(touch=false,fail=false,delay=null){
 const downloads=new Map();
 const listeners={window:{},button:{},document:{}};let callbacks=new Map(),id=0,lastDraw;const classes=new Set();
 const ctx={clearRect(){},drawImage(...args){lastDraw={source:args[0].src,x:args[1],y:args[2]};}};
 const canvas={getContext:()=>ctx};const button={dataset:{},classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)},setAttribute(){},querySelector:()=>canvas,getBoundingClientRect:()=>({left:0,top:0,width:180,height:180}),addEventListener:(n,f)=>listeners.button[n]=f};
 const document={hidden:false,getElementById:()=>button,addEventListener:(n,f)=>listeners.document[n]=f};
 const sandbox={document,window:{siteLanguage:'en',addEventListener:(n,f)=>listeners.window[n]=f},matchMedia:()=>({matches:touch,addEventListener(){}}),requestAnimationFrame:f=>(callbacks.set(++id,f),id),cancelAnimationFrame:i=>callbacks.delete(i),fetch:async()=>({ok:true,json:async()=>manifest}),Image:class{decode(){if(fail)return Promise.reject(new Error('offline'));return delay && this.src.includes(delay)?new Promise(resolve=>downloads.set(delay,resolve)):Promise.resolve()}},IntersectionObserver:class{constructor(f){this.cb=f}observe(){this.cb([{isIntersecting:true}])}}};
 vm.runInNewContext(source,sandbox);await new Promise(setImmediate);
 const emit=(type,event={})=>listeners.button[type]?.({pointerType:'mouse',clientX:90,clientY:90,detail:1,...event});
 const advance=t=>{const queue=[...callbacks.values()];callbacks.clear();queue.forEach(f=>f(t));};
 return {button,emit,advance,classes,release:()=>downloads.get(delay)?.(),getDraw:()=>lastDraw,move:event=>listeners.window.pointermove({pointerType:'mouse',...event}),callbacks};
}
(async()=>{
 let s=await setup();assert.equal(s.button.dataset.animation,'still');assert.equal(s.callbacks.size,0);
 s.move({clientX:1,clientY:1});assert.equal(s.button.dataset.animation,'still','square corner must be outside circle');
 s.move({clientX:90,clientY:90});assert.equal(s.button.dataset.animation,'idle');s.advance(0);s.advance(100);assert.notDeepEqual(s.getDraw(),{source:'images/threepeater/idle.webp',x:0,y:0});
 s.emit('click');assert.equal(s.button.dataset.animation,'stretch');assert.deepEqual(s.getDraw(),{source:'images/threepeater/stretch.webp',x:0,y:0});s.advance(200);s.advance(300);s.emit('click');assert.deepEqual(s.getDraw(),{source:'images/threepeater/stretch.webp',x:0,y:0},'repeat click restarts stretch');
 s.advance(400);s.advance(400+2670);assert.equal(s.button.dataset.animation,'idle');
 s.emit('click');s.move({clientX:1,clientY:1});assert.equal(s.button.dataset.animation,'still');assert.deepEqual(s.getDraw(),{source:'images/threepeater/idle.webp',x:0,y:0});assert.equal(s.callbacks.size,0);
 s=await setup(true);assert.equal(s.button.dataset.animation,'idle');s.emit('pointerdown',{pointerType:'touch'});s.emit('click');s.advance(0);s.advance(2670);assert.equal(s.button.dataset.animation,'idle');s.emit('click');s.advance(3000);s.advance(3040);s.emit('click');assert.deepEqual(s.getDraw(),{source:'images/threepeater/stretch.webp',x:0,y:0});
 s=await setup(false,true);assert.equal(s.button.dataset.animation,'fallback');assert.equal(s.classes.has('animation-ready'),false);
 s=await setup(true,false,'stretch');s.emit('pointerdown',{pointerType:'touch'});s.emit('click');s.release();await new Promise(setImmediate);assert.equal(s.button.dataset.animation,'stretch','early tap waits for background stretch download');
 s=await setup(false,false,'stretch');s.move({clientX:90,clientY:90});s.emit('click');s.emit('pointerleave');s.release();await new Promise(setImmediate);assert.equal(s.button.dataset.animation,'still','leaving cancels a queued stretch');
 s=await setup(true,false,'idle');s.emit('pointerdown',{pointerType:'touch'});s.emit('click');s.release();await new Promise(setImmediate);assert.equal(s.button.dataset.animation,'stretch','tap before animation setup is not lost');
 console.log('Passed: desktop still/hover/circular boundary/exit, one-shot duration/restart, mobile idle/restart, asset failure fallback.');
})().catch(e=>{console.error(e);process.exitCode=1});

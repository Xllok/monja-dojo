'use strict';
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const pan=$('#pan'), ctx=pan.getContext('2d',{alpha:false}), act=$('#action'), sheet=$('#sheet');
const food=new Image();food.src='food.webp';
const tau=2*Math.PI,{sin,cos,hypot,atan2,sqrt,abs,min,max,round,floor}=Math;
const rnd=(lo=0,hi=1)=>lo+(hi-lo)*Math.random(), clamp=(v,lo=0,hi=1)=>min(hi,max(lo,v)),seq=(n,f)=>Array.from({length:n},(_,i)=>f(i)),mean=a=>a.reduce((a,b)=>a+b,0)/a.length;
const recipes=['海鮮','豚玉','明太もちチーズ'], S=12, HITS=48;
let pick=0,stage=-1,clock=0,paused=false,muted=false,ac,noise,fire,best=0;
try{best=Number(localStorage.monjaHigh)||0;muted=localStorage.monjaMuted==='1'}catch{}
$('#high').textContent=best;
let basinMap,land,origin,flowTime,bladeAngle,taps,hitAnim,gesture;
let bits,spread,heat,spill,poured,loss,pouring,settle,cookTime,chop,seal,hand,trail,burst,wait,drag,cutCount,strokes,delay,shown;
function audio(){
 if(muted||!window.AudioContext)return;
 if(!ac){
  ac=new AudioContext();noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);
  const samples=noise.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=(Math.random()-.5)*(.22+Math.pow(Math.random(),20)*1.55);
  const s=ac.createBufferSource(),filter=ac.createBiquadFilter();filter.type='highpass';filter.frequency.value=2800;
  s.buffer=noise;s.loop=true;fire=ac.createGain();fire.gain.value=0;s.connect(filter).connect(fire).connect(ac.destination);s.start();
 }
 if(ac.state==='suspended')ac.resume().catch(()=>{});
}
function fx(hz=950,len=.07,vol=.12,hiss=false){
 if(!ac||muted)return;
 const src=hiss?ac.createBufferSource():ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;
 if(hiss){src.buffer=noise;const f=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=hz;src.connect(f).connect(g)}
 else{src.type='triangle';src.frequency.setValueAtTime(hz,t);src.frequency.exponentialRampToValueAtTime(hz*.56,t+len);src.connect(g)}
 g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+len);g.connect(ac.destination);src.start(t);src.stop(t+len);
}
function sizzle(vol){if(fire)fire.gain.setTargetAtTime(muted||paused||document.hidden?0:vol,ac.currentTime,.06)}
function soundIcon(){
 $('#waves').setAttribute('d',muted?'M16 9L22 15M16 15L22 9':'M15 9Q18 12 15 15 M18 5Q24 12 18 19');
 $('#sound').setAttribute('aria-label',muted?'効果音を入れる':'効果音を切る');
}
soundIcon();
$('#sound').onclick=()=>{muted=!muted;audio();sizzle(0);fx();soundIcon();try{localStorage.monjaMuted=muted?'1':'0'}catch{}};
function select(i){pick=i;all('.choice').forEach((e,j)=>e.setAttribute('aria-pressed',i===j));audio();fx(730+i*160)}
all('.choice').forEach((e,i)=>e.onclick=()=>select(i));
function msg(s,bad=false,d=1.1){
 const m=$('#flash');m.textContent=s;m.classList.toggle('bad',bad);wait=d;
 m.animate?.([{opacity:0,scale:.7},{opacity:1,scale:1.08,offset:.15},{opacity:1,scale:1}],{duration:230})
}
function goMenu(){
 closeSheet();stage=-1;sizzle(0);document.body.classList.remove('play');$('#best').hidden=$('#menu').hidden=false;$('#home').hidden=$('#game').hidden=true;
}
function closeSheet(){sheet.close();paused=false;last=performance.now()}
function popup(html,actions){
 if(pouring)pourEnd();
 paused=true;sizzle(0);drag=null;hand=null;
 $('#content').innerHTML=html;
 actions.forEach(([label,cb],i)=>{let el=document.createElement('button');el.className=i?'sub':'primary';el.textContent=label;el.onclick=cb;$('#content').append(el)});
 sheet.showModal();sheet.scrollTop=0
}
sheet.oncancel=e=>{e.preventDefault();if(stage===4)goMenu();else closeSheet()};
$('#home').onclick=()=>popup('<h2>焼くのをやめる？</h2><p>今のもんじゃは最初からになります。</p>',[['続ける',closeSheet],['お品書きに戻る',goMenu]]);
$('#help').onclick=()=>popup('<h2>鉄板の心得</h2><ol><li><b>刻む</b>　48打まで。タップした場所だけ切れる。大きい具が残ると土手も崩れやすい。</li><li><b>土手</b>　短いドラッグで具を押し、真ん中を空けよう。薄い所には横から具を寄せる。</li><li><b>注ぐ</b>　くぼみを長押しして75 mLを狙おう。32 mL以上こぼすか、残りが27 mL未満で失敗！</li><li><b>焼く</b>　薄く広げ、ふちが色づいたら仕上げよう。焦げる前が勝負！</li></ol><p>刻み20点・土手30点・注ぎ15点・焼き35点。90点から「店だせる」！</p>',[[stage<0?'わかった':'調理に戻る',closeSheet]]);
function newGame(){
 closeSheet();audio();fx(480,.15);fx(4000,.28,.45,true);
 document.body.classList.add('play');$('#menu').hidden=$('#best').hidden=true;$('#game').hidden=$('#home').hidden=false;
 basinMap=land=origin=hitAnim=gesture=null;taps=flowTime=0;seal=0;bladeAngle=0;spread=seq(S,()=>0);heat=seq(S,()=>0);trail=[];burst=[];bits=[];
 settle=delay=loss=cookTime=poured=chop=cutCount=strokes=wait=0;spill=pouring=shown=false;hand=drag=null;
 $('#flash').textContent='';
 function add(type,x,y,w,h=w,level=0){
  const a=rnd(-3.14,3.14);
  bits.push({type,x,y,w,h,a,level,u:0,v:0,sw:1,sh:1,vx:0,vy:0,seed:rnd(),spin:rnd(-2,2)})
 }
 for(let i=0;i<115;i++){
  let a=rnd(0,tau),r=153*sqrt(rnd()),leaf=i<56;
  add(leaf?5:-1,r*cos(a),r*sin(a),leaf?rnd(44,75):rnd(16,43),leaf?rnd(21,46):rnd(6,14),leaf?1:3)
 }
 for(let i=0;i<100;i++){
  const a=rnd(0,tau),r=156*sqrt(rnd());
  add([-2,-3,-4,-4][i%4],r*cos(a),r*sin(a),rnd(7,17),i%4===1?20:10,4)
 }
 const layouts=[[[1,-73,-56,96],[1,56,72,92],[2,86,-71,68],[2,-93,62,67],[0,7,-63,115],[0,72,12,108],[0,-26,42,112]],[[3,-54,-55,134,83],[3,52,-48,143,86],[3,-59,51,130,87],[3,59,50,142,90],[4,0,0,91]],[[8,54,-28,136],[8,-45,40,130],[7,-101,0,55],[7,-40,-84,58],[7,96,63,55],[7,8,103,51],[6,39,-55,123,79],[6,-11,23,133,80]]];
 layouts[pick].forEach(args=>add(...args));measure();next(0)
}
$('#start').onclick=newGame;
function measure(){
 let sum=0,done=0;
 for(let b of bits){if(b.type<0)continue;let w=b.w*b.h;sum+=w;done+=w*clamp((b.level-(b.type===5?1:0))/(b.type===5?2:4))}
 chop=done/sum;
}
function next(n){
 stage=n;drag=hand=hitAnim=null;trail=[];delay=0;act.disabled=false;
 all('#steps span').forEach((e,i)=>{e.className=i===n?'on':i<n?'done':''});
 $('#order').textContent=['大きな具を狙ってタップ！','ヘラで具を押して、土手を作ろう','注ぎたい場所を長押し！','全体を広げて、焼き色を見極めよう'][n];
 act.textContent=['土手を作る','注ぎに進む','長押しで中央に注ぐ','完成！'][n];
 $('#meter em').hidden=true;
 $('#flash').textContent='';wait=0;
 $('#meter').hidden=n===1;
 if(n===1){
  for(const b of bits){b.vx=0;b.vy=0}
 }
 if(n===2)land=terrain();
 if(n===3){
  for(const b of bits){
   let a=atan2(b.y,b.x);b.startX=b.x;b.startY=b.y;b.sector=floor((a/tau+.5)*S)%S;
   b.endA=a+rnd(-.55,.55);b.endR=sqrt(rnd())*(138+min(.84,poured-loss)*61);b.order=rnd();
  }
 }
 updateHUD()
}
function updateHUD(){
 let val=0,name='',info='';
 if(stage===0){
  name='残り '+(HITS-taps)+' 打';val=chop;info='刻み '+(val>.9999?100:floor(val*100))+'%';
  act.disabled=taps===0;
 }
 if(stage===1){
  name='ヘラ '+strokes+' 回';info='隙間はない？';act.disabled=strokes===0;
 }
 if(stage===2){
  name='だし生地 '+round(poured*100)+' mL';val=poured;
  info=spill?'流出 '+round(loss*100)+' mL':'目安 75 mL';act.disabled=settle>0;
 }
 if(stage===3){
  act.disabled=cookTime<=.25;name='焼き時間 '+cookTime.toFixed(1)+' 秒';val=mean(spread);
  info='広がり '+round(val*100)+'%';
 }
 if($('#metric').textContent!==name)$('#metric').textContent=name;if($('#value').textContent!==info)$('#value').textContent=info;$('#meter i').style.width=(100*clamp(val))+'%';
}
function switchStage(){
 if(paused||act.disabled||drag)return;
 if(stage===0){next(1);fx(990)}
 else if(stage===1){next(2);fx(1130)}
 else if(stage===3&&cookTime>.25)finish()
}
act.onclick=switchStage;
function pourStart(point={x:0,y:0},id='key'){
 if(stage!==2||settle>0||paused||pouring)return;
 origin={x:clamp(point.x,-225,225),y:clamp(point.y,-225,225)};
 gesture=id;basinMap=basin(land,origin);seal=clamp(basinMap.capacity/.79);
 pouring=true;audio();fx(540,.23,.55,true)
}
function pourEnd(e){
 if(!pouring||(e&&e.pointerId!==gesture))return;
 pouring=false;gesture=null;
 if(poured<.075&&!spill){poured=0;origin=null;msg('長押しで注いでね');return}
 settle=1.72;act.disabled=true;act.textContent='じゅわ〜っ';
 if(spill)msg('こぼれたよ！！',true,1.5);else msg(poured<.67?'生地が少ない！':poured<=.81?'いい感じ！':'生地が多い！',poured<.67);
 fx(3100,1.4,.8,true)
}
act.addEventListener('pointerdown',e=>{if(stage===2&&!pouring&&!paused&&e.button===0){act.setPointerCapture(e.pointerId);pourStart(undefined,e.pointerId)}});
for(const t of ['pointerup','pointercancel','lostpointercapture'])act.addEventListener(t,pourEnd);
act.onkeydown=e=>{if(stage===2&&[' ','Enter'].includes(e.key)){e.preventDefault();pourStart()}};
act.onkeyup=e=>{if(stage===2&&gesture==='key'&&[' ','Enter'].includes(e.key)){e.preventDefault();pourEnd()}};
// Each shovelful stays where the blade leaves it. The spatula advances
// in short steps so a fast swipe cannot pass through a pile.
function pushFood(x,y,dx,dy){
 const length=hypot(dx,dy);if(!length)return;
 let moved=false;
 for(const b of bits){
  let px=b.x-x,py=b.y-y;
  if(abs(px)>57||abs(py)>57)continue;
  const d=hypot(px,py),r=39+min(13,sqrt(b.w*b.h)*.29);
  if(d>=r)continue;
  const forward=(px*dx+py*dy)/length;
  if(forward< -r*.52)continue;
  const grip=clamp(.96-(d/r)**4*.45+.46*forward/r,.16,1);
  const side=(py*dx-px*dy)/(length*r);
  const slide=.27*side*clamp(forward/r+.25);
  b.x=clamp(b.x+dx*grip-dy*slide,-232,232);
  b.y=clamp(b.y+dy*grip+dx*slide,-232,232);
  b.a+=side*length*.011;b.vx=b.vy=0;moved=true;
 }
 if(moved&&clock>delay){fx(1400,.16,.53,true);delay=clock+.094}
}
// A terrain of overlapping pieces. Moving a piece moves its whole
// contribution. Big uncut pieces leave channels underneath them.
const G=101,CELLS=G*G,STEP=5,U=83000;
const gx=i=>(i%G-50)*STEP,gy=i=>(floor(i/G)-50)*STEP;
function terrain(){
 const height=new Float32Array(CELLS);
 for(const b of bits){
  let area=b.w*b.h,sigma=8.2+min(9,sqrt(area)*.18);
  let fine=b.type<0?1:clamp((b.level-(b.type===5?1:0))/(b.type===5?2:4));
  const mass=area*(.29+.71*fine)*.66;
  let cx=50+b.x/STEP,cy=50+b.y/STEP,s=sigma/STEP,r=s*2.8;
  const peak=mass/(tau*sigma*sigma);
  for(let y=max(0,Math.ceil(cy-r));y<=min(G-1,cy+r);y++)
   for(let x=max(0,Math.ceil(cx-r));x<=min(G-1,cx+r);x++)
    height[y*G+x]+=peak*Math.exp(-((x-cx)**2+(y-cy)**2)/(2*s*s));
 }
 return height
}
// Priority flood from the pour point. The first route reaching the rim
// gives the actual spillway, including winding openings and low ridges.
function basin(height,point){
 let source=clamp(round(point.x/STEP)+50,1,G-2)+G*clamp(round(point.y/STEP)+50,1,G-2);
 const offsets=[1,-1,G,-G,G-1,G+1,-G-1,1-G];
 for(let n=0;n<5;n++){
  let k=source;
  for(const off of offsets)if(height[source+off]<height[k])k=source+off;
  if(k===source||k%G<=1||k%G>=G-2||k<2*G||k>=CELLS-2*G)break;
  source=k
 }
 const cost=new Float64Array(CELLS).fill(Infinity),parent=new Int32Array(CELLS).fill(-1),heap=[],order=[],vols=[];
 function put(i,v,prev){
  cost[i]=v;parent[i]=prev;
  let p=heap.length;
  while(p&&heap[(p-1)>>1].v>v){heap[p]=heap[(p-1)>>1];p=(p-1)>>1}
  heap[p]={i,v}
 }
 function pop(){
  const top=heap[0],last=heap.pop();
  if(heap.length){
   let k=0;
   while(k*2+1<heap.length){
    let j=k*2+1;if(j+1<heap.length&&heap[j+1].v<heap[j].v)j++;
    if(heap[j].v>=last.v)break;
    heap[k]=heap[j];k=j
   }
   heap[k]=last
  }
  return top
 }
 let edge,volume=0,prev=0,level=0;
 put(source,height[source],-1);
 while(heap.length){
  const {i,v}=pop();if(v!==cost[i])continue;
  volume+=(v-prev)*order.length*STEP*STEP;prev=v;
  if(i%G<=1||i%G>=G-2||i<2*G||i>=CELLS-2*G){edge=i;level=v;break}
  order.push(i);vols.push(volume);
  for(let j=0;j<8;j++){
   let k=i+offsets[j];
   const v2=max(height[k],v+(j<4?.0025:.003536));
   if(v2<cost[k])put(k,v2,i)
  }
 }
 const path=[];
 for(let k=edge;k>=0;k=parent[k])path.push(k);
 path.reverse();
 let crest=0;
 for(let i=1;i<path.length;i++)if(height[path[i]]>height[path[crest]])crest=i;
 // Discard cells downstream of the lip. They only get wet after a spill.
 level=cost[path[crest]];
 while(order.length>1&&cost[order[order.length-1]]>level){order.pop();vols.pop()}
 volume=vols[vols.length-1]||0;
 let bowl=0,depth=0;
 for(let i of order){
  let d=max(0,level-height[i]-.10);
  if(d>0){bowl+=d*STEP*STEP;depth=max(depth,d)}
 }
 let capacity=min(bowl/U,volume/U);
 if(height[source]>.26)capacity*=clamp(1-(height[source]-.26)*1.85);
 const outlet=path[crest],open=height[outlet]<.24||depth<.19;
 if(open)capacity=min(.05,capacity);
 return {height,source,order,vols,cost,volume,level,capacity,path,crest,outlet,open}
}
function leak(){
 spill=true;msg('こぼれたよ！！',true,1.6);fx(180,.35);fx(3400,1,.63,true)
}
function split(b){
 let wide=b.w>b.h,off=(wide?b.w:b.h)*.25,angle=b.a+(wide?0:Math.PI/2);
 return [-1,1].map(d=>{
  let c={...b,x:b.x+cos(angle)*off*d,y:b.y+sin(angle)*off*d,a:b.a+rnd(-.2,.2),vx:cos(angle)*rnd(25,90)*d,vy:sin(angle)*rnd(25,90)*d,level:b.level+1,seed:rnd()};
  if(wide){c.w/=2;c.sw/=2;if(d===1)c.u+=c.sw}
  else{c.h/=2;c.sh/=2;if(d===1)c.v+=c.sh}
  return c
 })
}
function spark(x,y,color,n){
 for(let i=0;i<n;i++)burst.push({x,y,vx:rnd(-95,95),vy:rnd(-155,-32),ttl:rnd(.15,.4),color})
}
function stroke(x,y,d){
 if(stage===0){
  let hits=0;
  bits=bits.flatMap(b=>{
   if(b.type<0||b.level>=(b.type===5?3:4)||hypot(x-b.x,y-b.y)>44+max(b.w,b.h)*.29)return [b];
   hits++;return split(b)
  });
  if(hits){
   measure();cutCount++;spark(x,y,'#ffeb96',3);
   if(clock>delay){fx(rnd(780,1160),.085,.14);fx(3300,.1,.55,true);delay=clock+.055}
   if(chop>.965&&!shown){shown=true;msg('みじん切り！')}
  }
 }else if(stage===3&&hypot(x,y)<218){
  
  for(let i=0;i<S;i++){
   let a=(i+.5)*tau/S-Math.PI,dist=hypot(x-105*cos(a),y-105*sin(a));
   spread[i]=min(1,spread[i]+clamp(1-dist/136)*min(d,22)/101)
  }
  if(clock>delay){fx(1250,.2,.55,true);delay=clock+.12}
 }
}
// Keep rapid taps and long presses on the griddle inside the game.
for(const type of ['contextmenu','dblclick','gesturestart','gesturechange','touchstart','touchmove']){
 pan.addEventListener(type,e=>{if(e.cancelable)e.preventDefault()},{passive:false})
}
act.addEventListener('contextmenu',e=>e.preventDefault());
function pos(e){let b=pan.getBoundingClientRect();return {x:(e.clientX-b.left)*500/b.width-250,y:(e.clientY-b.top)*500/b.height-250}}
pan.onpointerdown=e=>{
 if(paused||drag||stage<0||stage===4||e.isPrimary===false||(e.button!==undefined&&e.button!==0))return;
 audio();pan.setPointerCapture(e.pointerId);
 if(stage===2){pourStart(pos(e),e.pointerId);return}
 hand=pos(e);drag={...hand,id:e.pointerId};trail=[];
 if(stage===0){
  if(taps>=HITS){msg('刻み終了！');return}
  taps++;hitAnim={...hand,start:clock};const before=cutCount;
  stroke(hand.x,hand.y,0);
  if(taps===HITS)msg('刻み終了！');
  if(cutCount===before){fx(380,.09);spark(hand.x,hand.y,'#eee2d4',2)}
  updateHUD()
 }
};
pan.onpointermove=e=>{
 if(paused||!drag||e.pointerId!==drag.id||stage===0)return;
 hand=pos(e);let dx=hand.x-drag.x,dy=hand.y-drag.y,dist=hypot(dx,dy);
 if(dist<2)return;
 if(stage===1&&!drag.moved)strokes++;
 bladeAngle=atan2(dx,-dy);
 const cnt=min(240,Math.ceil(dist/4));
 for(let i=1;i<=cnt;i++){
  const x=drag.x+dx*i/cnt,y=drag.y+dy*i/cnt;
  if(stage===1)pushFood(x,y,dx/cnt,dy/cnt);
  if(stage===3)stroke(x,y,dist/cnt);
 }
 drag={...hand,id:e.pointerId,moved:true};trail.push({...hand,t:clock});
};
pan.onlostpointercapture=pan.onpointercancel=pan.onpointerup=e=>{if(stage===2)pourEnd(e);if(drag&&drag.id===e.pointerId){if(e.type==='pointerup')pan.onpointermove(e);drag=hand=null}};
function onInterrupt(){
 if(stage<0||stage>3||paused)return;
 drag=hand=null;pourEnd();sizzle(0);
 if(stage>=2)popup('<h2>ひと休み</h2><p>調理を一時停止しています。</p>',[['続ける',()=>{audio();closeSheet()}]])
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)onInterrupt();last=performance.now()});
if(window.addEventListener){
 window.addEventListener('pagehide',onInterrupt);
 window.addEventListener('orientationchange',onInterrupt);
}
function tick(dt){
 clock+=dt;
 if(wait>0&&(wait-=dt)<=0)$('#flash').textContent='';
 if(stage===2){
  if(pouring){
   poured=min(1,poured+dt*(.285+.25*poured));
   if(poured>=1)pourEnd()
  }
  if(poured>=.075&&basinMap){
   const excess=poured-basinMap.capacity;
   if(!spill&&excess>.001)leak();
   if(spill){
    flowTime+=dt;loss=clamp(loss+dt*(.16+max(0,excess-loss)*3.7),0,max(0,excess))
   }
  }
  if(settle>0&&(settle-=dt)<=0){
   if(loss>=.32||poured-loss<.27){finish(true);return}
   next(3);fx(690);msg('薄く広げて！')
  }
 }
 if(stage===3){
  cookTime+=dt;
  for(let i=0;i<S;i++){
   heat[i]+=dt*(.47+.53*spread[i])*(.65+.35*chop)*(1+loss*.38)/(8.9+[.25,.9,0][pick]+(poured-.75)*1.8);
  }
  if(max(...heat)>1.69||mean(heat)>1.46){finish();return}
 }
 for(let b of bits){
  if(stage===0){
   b.x+=b.vx*dt;b.y+=b.vy*dt;b.vx*=Math.exp(-dt*8);b.vy*=Math.exp(-dt*8);
   const r=hypot(b.x,b.y);if(r>187){b.x*=187/r;b.y*=187/r}
  }else if(stage>=3){
   let s=spread[b.sector],t=clamp((s-b.order*.28)*1.55);
   b.x+=((b.startX*(1-t)+b.endR*cos(b.endA)*t)-b.x)*min(1,dt*16);
   b.y+=((b.startY*(1-t)+b.endR*sin(b.endA)*t)-b.y)*min(1,dt*16);
  }
 }
 burst=burst.filter(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=390*dt;return(b.ttl-=dt)>0});
 trail=trail.filter(b=>clock-b.t<.15);
 updateHUD();sizzle(stage<2?.052:stage===2?.075+poured*.12:.16);
 if(Math.random()<dt*5)fx(rnd(900,2900),.055,rnd(.065,.2),true);
}
function shareResult(recipe,points,rank,state,summary){
 const intent=new URL('https://twitter.com/intent/tweet');
 intent.searchParams.set('text',[
  recipe+'もんじゃで'+points+'点！ 判定は「'+rank+'」',
  state+'　'+summary,
  '',
  'あなたは何点取れる？ #もんじゃ道場'
 ].join('\n'));
 intent.searchParams.set('url','https://xllok.github.io/monja-dojo/');
 const link=document.createElement('a');
 link.className='share-x';
 link.href=intent.href;
 link.target='_blank';
 link.rel='noopener noreferrer';
 link.textContent='Xで結果をシェア';
 return link
}
function finish(failed=false){
 if(stage!==3&&!(stage===2&&failed))return;
 stage=4;drag=hand=null;sizzle(0);fx(failed?175:390,.24);
 let avg=mean(heat),low=min(...heat),high=max(...heat),even=mean(spread);
 const raw=avg<.58||low<.43,under=avg<.965||low<.81,burn=avg>1.15||high>1.29;
 let out=basinMap.outlet;
 if(basinMap.open&&basinMap.crest<4)out=basinMap.path[min(28,basinMap.path.length-1)];
 const dir=['右','右下','下','左下','左','左上','上','右上'][(8+round(atan2(gy(out)-origin.y,gx(out)-origin.x)/tau*8))%8];
 const quantity=round(poured*100),waste=spill?max(1,round(loss*100)):0;
 const over=poured>.81&&basinMap.capacity>=.72;
 const state=failed?(spill?'土手決壊！':'生地が足りない！'):raw?'生焼け！':under&&burn?'焦げてるのに中は生焼け！':under?'火の通りが甘い':avg>1.36?'真っ黒こげ！':burn?'ちょっと焦げすぎ':even<.79?'厚みにムラあり':'こんがり、食べごろ！';
 const scores=[round(20*chop**1.6),round(30*seal**1.7),round(15*clamp(1-max(0,abs(poured-.75)-.035)*4.7-loss*2.4)),round(35*clamp(1-max(0,abs(avg-1.056)-.077)*2.65)*(.19+.81*even)*clamp(1-max(0,high-low-.1)))];
 if(raw)scores[3]=0;
 const sum=scores.reduce((a,b)=>a+b),points=min(sum,failed?24:raw?39:avg>1.36?39:under?64:burn?72:spill?max(40,79-waste):poured<.57?65:even<.8?74:100);
 const rank=points>=90?'店だせる':points>=75?'うまい':points>=55?'まあまあ':points>=40?'まだまだ':'へたくそ';
 let advice;
 if(spill){
  advice=over?'土手の高さを超えたよ。75 mLを目安に指を離そう。':
   basinMap.height[basinMap.source]>.26?'具の上に注いでしまった！ 鉄板が見えるくぼみを作ろう。':
   basinMap.open?dir+'に抜け道あり。隣の具を少しずつ寄せて塞ごう。':
   dir+'の土手を厚く。くぼみも少し広げてみよう。';
 }else if(failed||poured<.67)advice='注ぐ量が少ないよ。75 mLを狙ってもう少し長押ししよう。';
 else if(raw||under)advice=even<.86?'厚い所が残ってるよ。外側から中央まで混ぜて薄く広げよう。':'まだ早い！ 次はふちがこんがり色づくまで待とう。';
 else if(burn)advice='焼きすぎ！ 次はふちに焦げ目がついたらすぐ仕上げよう。';
 else if(chop<.91)advice='大きい具を優先して、場所を変えながらタップしよう。';
 else if(even<.95)advice='薄く広がっていない所を早めにならそう。';
 else if(poured>.81)advice='少しだしが多いよ。75 mLを狙ってみよう。';
 else advice=points===100?'満点！ ふちはパリッと、中はとろとろ！':'いい腕前！ 次は満点を狙おう。';
 const record=points>best;best=max(points,best);$('#high').textContent=best;try{localStorage.monjaHigh=best}catch{}
 const rows=scores.map((v,i)=>'<div class="line"><span>'+['刻み具合','土手の強さ','注ぎ方',failed?'焼き加減（未調理）':'焼き加減'][i]+'</span><b>'+v+' / '+[20,30,15,35][i]+'</b></div>').join('');
 render();
 const summary=quantity+' mL 注いで、'+(spill?dir+'から '+waste+' mL 流出':'こぼれなし！');
 popup('<div>'+recipes[pick]+'もんじゃ　'+(record?'最高記録！':'最高 '+best+'点')+'</div><div class="verdict"><canvas id="finished" width="260" height="260" aria-label="調理の結果"></canvas><div><div class="grade">'+rank+'</div><div class="points">'+points+'<small> 点</small></div></div></div><div class="note">'+state+'</div><div class="report">'+summary+'</div>'+rows+(sum>points?'<div class="line"><span>仕上がり減点</span><b>−'+(sum-points)+'</b></div>':'')+'<p>'+advice+'</p>',[['もう一度焼く',newGame],['ほかの具材を選ぶ',goMenu]]);
 $('#content .report').after(shareResult(recipes[pick],points,rank,state,summary));
 const photo=$('#finished');if(photo?.getContext)photo.getContext('2d').drawImage(pan,0,0,pan.width,pan.height,0,0,260,260);
}
function dot(c,x,y,r,col,sy=r){
 c.fillStyle=col;c.beginPath();c.ellipse(x,y,r,sy,0,0,tau);c.fill()
}
function line(c,x,y,X,Y,color,width){
 c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
}
function makeIron(){
 const plate=document.createElement('canvas');plate.width=plate.height=1000;
 const c=plate.getContext('2d'),g=c.createRadialGradient(415,268,55,500,500,680);
 g.addColorStop(0,'#555453');g.addColorStop(.5,'#39383a');g.addColorStop(.9,'#181719');g.addColorStop(1,'#09080a');c.fillStyle=g;c.fillRect(0,0,1000,1000);
 let pix=c.getImageData(0,0,1000,1000);
 for(let i=0;i<pix.data.length;i+=4){let v=rnd(-10,10);for(let j=0;j<3;j++)pix.data[i+j]+=v}
 c.putImageData(pix,0,0);
 for(let i=0;i<2300;i++){
  let x=rnd(0,1000),y=rnd(0,1000);
  line(c,x,y,x+rnd(10,270),y+rnd(-8,8),i%2?'#fff0ce0b':'#130d1212',rnd(.3,1.6))
 }
 for(let i=0;i<480;i++){
  let x=rnd(10,990),y=rnd(10,990),r=rnd(1,5);
  dot(c,x,y,r,'#0e040e40',r*.85);dot(c,x-r*.36,y-r*.5,r*.44,'#f9e2b54a',r*.22)
 }
 c.shadowColor='#080407';c.shadowBlur=25;c.lineWidth=17;c.strokeStyle='#0f0b0d';c.strokeRect(-6,-6,1012,1012);c.shadowBlur=0;
 for(const x of [30,970])for(const y of [30,970]){
  dot(c,x,y,13,'#141314');dot(c,x-1,y-1,10,'#938b80');dot(c,x,y,9,'#484443');line(c,x-6,y-6,x+6,y+6,'#0a0808',3)
 }
 return plate
}
const plate=makeIron();
function drawBit(b){
 const c=ctx,t=b.type,w=b.w,h=b.h;
 c.save();c.translate(b.x,b.y);c.rotate(b.a+b.spin*(spread[b.sector]||0));
 if(t>=0&&food.naturalWidth){
  let q=food.naturalWidth/3;
  let sx=(t%3+b.u)*q,sy=(floor(t/3)+b.v)*q;
  c.drawImage(food,sx,sy,b.sw*q,b.sh*q,-w/2,-h/2,w,h);
 }else if(t===-2){
  c.strokeStyle='#326110';c.lineWidth=4;c.beginPath();c.ellipse(0,0,w*.5,w*.36,0,0,tau);c.stroke();
  c.strokeStyle='#bde65a';c.lineWidth=1.8;c.stroke()
 }else if(t===-4){
  dot(c,0,1,w*.5,'#c07319',w*.47);dot(c,-1,-1,w*.43,'#f7bd50');dot(c,-2,-2,w*.24,'#ffe69a')
 }else{
  c.fillStyle=t===-3?'#e33021':b.seed<.4?'#b3ce55':'#f9efb3';
  c.beginPath();c.roundRect(-w/2,-h/2,w,h,2);c.fill();line(c,-w*.43,-h*.26,w*.37,-h*.26,'#ffffd194',1.7)
 }
 c.restore()
}
const poolLayer=document.createElement('canvas'),poolMask=document.createElement('canvas');
poolLayer.width=poolLayer.height=500;poolMask.width=poolMask.height=G;
const poolCtx=poolLayer.getContext('2d'),maskCtx=poolMask.getContext('2d');
const paint=maskCtx.createImageData(G,G);
function drawSpill(c){
 if(!spill)return;
 const {path,crest}=basinMap;
 const start=max(0,crest-4),n=min(path.length-1,start+floor(flowTime*36));
 const w=clamp(sqrt(loss)*33,2,28);
 c.save();c.lineJoin='round';c.lineCap='round';
 for(let j=start;j<=n;j++){
  let k=path[j],x=gx(k),y=gy(k),l=path[max(j-1,0)],a=sin(j*1.31);
  const r=w*(.65+.12*a+.13*cos(j*.53))*(.95+.18*sin(j*.12));
  line(c,gx(l),gy(l),x,y,'#d99143',r*2.12);
  dot(c,x,y,r,'#d99143',r*.95);
  if(j%2===0)dot(c,x-r*.23,y-r*.31,1.5+.86*a,'#fff5bb9a',1.1)
 }
 let x=gx(path[n]),y=gy(path[n]);
 dot(c,x,y,w*1.24,'#d99143',w*1.06);dot(c,x-w*.3,y-w*.49,w*.51,'#fff1aeae',w*.19);
 dot(c,x+w*.7,y+w*1.36,w*.18,'#d99143');
 c.restore()
}
function drawPool(c){
 const z=basinMap;if(!z||!origin)return;
 const {order,cost,vols,volume,capacity,level}=z;
 const retained=max(.002,poured-loss);
 const frac=capacity>.01?min(1,retained/capacity):1;
 // Fill connected depressions before advancing over the next ridge.
 let lo=0,hi=vols.length;
 while(lo<hi){const j=(lo+hi)>>1;if(vols[j]<=volume*frac)lo=j+1;else hi=j}
 const stop=min(lo,order.length),alt=cost[order[stop-1]]||level;
 paint.data.fill(0);
 const radius=clamp(24+sqrt(retained)*215,30,300);
 for(let j=0;j<stop;j++){
  const k=order[j],d=hypot(gx(k)-origin.x,gy(k)-origin.y);
  if(d>radius)continue;
  const under=clamp((alt-cost[k])*20+.34);
  paint.data[k*4+3]=round(255*under*clamp((radius-d)/11))
 }
 maskCtx.putImageData(paint,0,0);
 const g=poolCtx;g.setTransform(1,0,0,1,250,250);g.clearRect(-250,-250,500,500);
 g.imageSmoothingEnabled=true;g.drawImage(poolMask,-252.5,-252.5,505,505);
 dot(g,origin.x,origin.y,8+min(29,retained*175),'#f4bd70');
 g.globalCompositeOperation='source-in';
 let grad=g.createRadialGradient(origin.x-18,origin.y-24,6,origin.x,origin.y,162);
 grad.addColorStop(0,'#f7d994');grad.addColorStop(.74,'#df9a4e');grad.addColorStop(1,'#a34a20');g.fillStyle=grad;g.fillRect(-250,-250,500,500);
 g.globalCompositeOperation='source-atop';
 for(let i=0;i<132;i++){
  let k=order[floor(stop*((i*.618034)%1))];if(k===undefined)break;
  const x=gx(k),y=gy(k),size=(1.3+2.4*abs(sin(i*9)))*((clock*(.51+i%5*.23)+i*.19)%1);
  dot(g,x,y,size+1,'#8539116b');dot(g,x,y,size,'#ffd792b5');dot(g,x-size*.32,y-size*.47,size*.48,'#fff9d0',size*.25)
 }
 g.globalCompositeOperation='source-over';
 c.drawImage(poolLayer,-250,-250,500,500);
 if(pouring){
  let x=origin.x,y=origin.y,X=x>0?195:-195;
  line(c,X,-250,x,y,'#ad6029',21);line(c,X,-250,x,y,'#ffcc74',16);line(c,X-3,-250,x-3,y,'#ffeab3',4);
  dot(c,x,y,16,'#ffe3a8b3',10)
 }
}

function batter(){
 const c=ctx,hot=mean(heat),mix=mean(spread),fluid=clamp(poured-loss);
 drawSpill(c);
 if(stage===2||!cookTime){drawPool(c);return}
 if(mix<.30){drawPool(c);if(mix<=.01)return}
 let radius=(136+min(.84,fluid)*68)*(.55+.45*sqrt(mix));
 c.save();c.globalAlpha=clamp(mix/.30);
 let gradient=c.createRadialGradient(-45,-50,8,0,0,radius+4);
 gradient.addColorStop(0,'#f6cd8c');gradient.addColorStop(.65,'#d99951');gradient.addColorStop(.92,'#cb7333');gradient.addColorStop(1,'#71320c');
 c.beginPath();
 for(let i=0;i<144;i++){
  let a=i*tau/144,r=radius*(1+.016*sin(a*9+clock*3)+.014*sin(a*17-clock*4)+.009*cos(a*36));
  c.lineTo(cos(a)*r,sin(a)*r)
 }
 c.closePath();c.fillStyle=gradient;c.fill();c.lineWidth=3;c.strokeStyle='#ffc86e';c.stroke();
 c.save();c.clip();
 if(hot>0){c.fillStyle='rgba(83,24,1,'+clamp(hot*.39+max(0,hot-1.1)*1.3)+')';c.fillRect(-230,-230,460,460)}
 for(let i=1;i<230;i++){
  let r=radius*sqrt(i/230),a=i*2.4,x=r*cos(a),y=r*sin(a);
  let size=(1+4*(.5+.5*sin(i*121)))*((clock*(.57+i%5*.19)+i*.222)%1);
  dot(c,x,y,size+1,'#772e0c70');dot(c,x,y,size,'#ffcf7b99');dot(c,x-size*.37,y-size*.51,size*.55,'#fff3bde6',size*.23)
 }
 c.restore();
 c.restore()
}
function spatula(x,y,angle){
 const c=ctx;c.save();c.translate(x,y);c.rotate(angle);c.lineJoin='round';
 let g=c.createLinearGradient(-40,0,40,15);
 ['#77747a','#f3ecdb','#aaa6ac','#fffcf4','#78767e'].forEach((col,i)=>g.addColorStop(i/4,col));
 c.beginPath();c.moveTo(-37,0);c.lineTo(37,0);c.lineTo(30,49);c.quadraticCurveTo(29,56,12,60);c.lineTo(7,87);c.lineTo(-7,87);c.lineTo(-12,60);c.quadraticCurveTo(-29,56,-30,49);c.closePath();
 c.strokeStyle='#1a1010';c.lineWidth=3;c.stroke();c.fillStyle=g;c.fill();line(c,-34,2,34,2,'white',3);
 c.fillStyle='#743510';c.beginPath();c.roundRect(-11,76,22,96,6);c.stroke();c.fill();line(c,-7,80,-7,166,'#da7836',3);dot(c,0,87,4,'#efc66a');dot(c,0,154,4,'#efc66a');c.restore()
}
function render(){
 const c=ctx;c.setTransform(1,0,0,1,0,0);c.drawImage(plate,0,0,pan.width,pan.height);
 const scale=pan.width/500;c.setTransform(scale,0,0,scale,pan.width/2,pan.height/2);c.lineCap='round';
 if(stage>=2&&poured>0)batter();
 if(stage===0){
  let shadow=c.createRadialGradient(0,5,80,0,5,185);shadow.addColorStop(0,'#1d06039c');shadow.addColorStop(1,'#23080100');dot(c,0,5,185,shadow)
 }
 for(let b of bits)drawBit(b);
 if(stage>=3&&cookTime>0){
  for(let i=0;i<S;i++){
   let a=i*tau/S-Math.PI,t=heat[i],m=spread[i];
   c.beginPath();c.moveTo(0,0);c.arc(0,0,201,a,a+tau/S+.005);c.closePath();
   c.fillStyle='rgba(163,60,4,'+clamp(t*.33)+')';c.fill();
   if(t>1.04){c.fillStyle='rgba(22,7,2,'+clamp((t-1.04)*1.9,0,.83)+')';c.fill()}
   if(stage===3&&m<.95){c.beginPath();c.arc(0,0,211,a+.06,a+tau/S-.06);c.lineWidth=4;c.strokeStyle='rgba(255,216,97,'+(.7-.42*m)+')';c.stroke()}
  }
  const mix=mean(spread);
  for(let i=1;i<1120;i++){
   let a=i*2.399963,r=196*sqrt(i/1120),x=cos(a)*r,y=sin(a)*r;
   if(r>121&&mix<.58)continue;
   let t=heat[floor((atan2(y,x)/tau+.5)*S)%S];
   let toasted=clamp((t-.52)*1.78),scorched=clamp((t-1.08)*3);
   c.globalAlpha=.19+.52*toasted;
   let size=1.5+sin(3*i)*.75+(r>171?1.25:0);
   dot(c,x,y,size*1.35,i%5===0?'#ffe090':i%4===0?'#f7ab46':r>170?'#6a2407':'#913a0e',size);
   if(i%4===1)dot(c,x,y-1,size*.65,'#fffbc8',size*.45);
   if(i%6===2)line(c,x,y,x+5*sin(i),y+5*cos(i),'#47651a',2);
   if(scorched>.1){c.globalAlpha=scorched;dot(c,x,y,1.5+3*scorched,'#29110a',size)}
  }
  c.globalAlpha=1;
  for(let i=0;i<180;i++){
   let a=i*2.39996,r=192*sqrt((i+.5)/180),x=cos(a)*r,y=sin(a)*r;
   let size=3*((clock*(.64+i%4*.23)+i*.15)%1);
   if(r<125||spread[floor((atan2(y,x)/tau+.5)*S)%S]>.45){
    dot(c,x,y,size,'#6a320768');dot(c,x-.5,y-1,size*.75,'#ffdd93a1',size*.49)
   }
  }
 }
 for(let i=0;i<13;i++){
  let p=(clock*.45+i*.3337)%1,x=sin(i*37)*145+13*sin(p*5+i),y=cos(i*37)*102-142*p;
  let g=c.createRadialGradient(x,y,0,x,y,36);
  g.addColorStop(0,'rgba(255,247,223,'+sin(p*Math.PI)*(stage>=2?.12:.065)+')');g.addColorStop(1,'#fffae000');
  dot(c,x,y,36,g)
 }
 for(let b of burst)dot(c,b.x,b.y,2,b.color,3);
 for(let i=1;i<trail.length;i++)line(c,trail[i-1].x,trail[i-1].y,trail[i].x,trail[i].y,'#ffe5a883',2+i*.25);
 if(stage===0&&hitAnim&&clock-hitAnim.start<.19){
  const p=(clock-hitAnim.start)/.19;
  c.save();c.globalAlpha=1-p*.86;
  c.beginPath();c.arc(hitAnim.x,hitAnim.y,26+p*29,0,tau);c.lineWidth=2.7;c.strokeStyle='#ffdc89';c.stroke();
  spatula(hitAnim.x,hitAnim.y-21*p*p,hitAnim.x>0?-.38:.38);c.restore()
 }
 else if(stage===1&&hand){
  c.save();c.strokeStyle='#ffeba67a';c.lineWidth=1.5;c.beginPath();c.arc(hand.x,hand.y,44,0,tau);c.stroke();
  spatula(hand.x+sin(bladeAngle)*32,hand.y-cos(bladeAngle)*32,bladeAngle);c.restore()
 }
 else if(hand&&stage===3)spatula(hand.x,hand.y,bladeAngle);
 else if(stage===0&&!taps)spatula(118,92+4*sin(clock*5),-.56)
}
let last=performance.now(),lastDraw=-Infinity;
const touchScreen=window.matchMedia?.('(pointer:coarse)')?.matches;
if(touchScreen){
 const px=innerWidth<=450?800:1000;
 pan.width=pan.height=px;
}

function frame(now){
 let dt=min(.1,max(0,(now-last)/1000));last=now;
 if(!paused&&!document.hidden&&stage>=0&&stage<4){
  tick(dt);
  if(!touchScreen||now-lastDraw>=(drag||pouring||stage===3?15:31)){render();lastDraw=now}
 }
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame);

// MOTOR do estilo Caderno de Lendas (não precisa mexer): desenho, personagens, cobra, mapa, legenda e render.
// As cenas do vídeo ficam em cenas.js. Tela lógica 360x640 (= 1080x1920 / 3).
const W=360,H=640;var DUR=window.DUR||60;
// zona segura (360x640 = 1080x1920/3): conteúdo em x 25..300, y 80..430; legenda y~468
const INK='#2b2b2b',PAPER='#f3ead3',RED='#c0392b',HL='#c6e03a',BLUE='#3b6ea5',
 EARTH='#c79a62',EARTH2='#a87a45',GRASS='#86a957',LEAF='#6f9a4a',LEAF2='#557d38',SKIN='#f0cfa8',WALL='#efe3c8',ROOF='#b5583a',NIGHT='#26303f';
const FONT='"Segoe Print","Comic Sans MS",cursive';
let C,R,T;
function rng(s){s=((s*2654435761)>>>0)%2147483647||7;for(let i=0;i<5;i++)s=s*16807%2147483647;return()=>(s=s*16807%2147483647)/2147483647}
const ease=x=>{x=Math.max(0,Math.min(1,x));return x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2};
const cl=x=>Math.max(0,Math.min(1,x));
const back=x=>{x=cl(x);const c1=1.7,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2)};
function wob(pts,amp){amp=amp??1;C.beginPath();pts.forEach((p,i)=>{const x=p[0]+(R()-.5)*amp,y=p[1]+(R()-.5)*amp;i?C.lineTo(x,y):C.moveTo(x,y)})}
function L(pts,w,col,amp){C.lineWidth=w;C.strokeStyle=col||INK;C.lineCap='round';C.lineJoin='round';wob(pts,amp);C.stroke()}
function P(pts,fill,w,amp){wob(pts,amp);C.closePath();if(fill){C.fillStyle=fill;C.fill()}if(w!==0){C.lineWidth=w||2.2;C.strokeStyle=INK;C.lineJoin='round';C.stroke()}}
function E(x,y,rx,ry,fill,w){C.beginPath();C.ellipse(x+(R()-.5)*.8,y+(R()-.5)*.8,rx,ry,0,0,7);if(fill){C.fillStyle=fill;C.fill()}if(w!==0){C.lineWidth=w||2.2;C.strokeStyle=INK;C.stroke()}}
function rect(x,y,w,h,fill,lw){P([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],fill,lw)}
function txt(s,x,y,size,o={}){C.save();C.font=`bold ${size}px ${FONT}`;C.textAlign=o.align||'center';const tw=C.measureText(s).width;const x0=o.align==='left'?x:o.align==='right'?x-tw:x-tw/2;
 if(o.hl){C.fillStyle=o.hlc||HL;C.globalAlpha=.85;C.fillRect(x0-5,y-size*.82,(tw+10)*cl(o.hlp??1),size*1.05);C.globalAlpha=1}
 if(o.out){C.lineWidth=o.out;C.strokeStyle=o.outc||PAPER;C.lineJoin='round';C.strokeText(s,x,y)}C.fillStyle=o.col||INK;C.fillText(s,x,y);C.restore()}
function paper(dark){C.fillStyle=dark?'#1c1b19':PAPER;C.fillRect(0,0,W,H);C.strokeStyle=dark?'rgba(140,160,200,.10)':'rgba(70,110,170,.22)';C.lineWidth=1;for(let y=48;y<H;y+=22){C.beginPath();C.moveTo(0,y);C.lineTo(W,y);C.stroke()}
 C.fillStyle=dark?'rgba(255,255,255,.02)':'rgba(120,100,60,.05)';for(let i=0;i<30;i++){const s=rng(i*5+1);C.beginPath();C.arc(s()*W,s()*H,20+s()*50,0,7);C.fill()}}
function cam(z,cx,cy,dx,dy){C.translate(cx,cy);C.scale(z,z);C.translate(-cx+(dx||0),-cy+(dy||0))}
// ---------- cenário ----------
function sky(y,night){C.fillStyle=night?NIGHT:'#dce8e6';C.fillRect(-400,-400,1200,y+400);if(night){for(let i=0;i<40;i++){const s=rng(i*7+3);C.fillStyle=`rgba(255,245,210,${.4+.4*Math.abs(Math.sin(T*2+i))})`;C.fillRect(-100+s()*560,-100+s()*(y+80),1.6,1.6)}E(270,110,16,16,'#f6efcf',0)}}
function ground(y,deep){C.fillStyle=EARTH;C.fillRect(-400,y,1200,900);C.fillStyle=EARTH2;for(let i=0;i<90;i++){const s=rng(i*13+2);C.beginPath();C.ellipse(-100+s()*560,y+12+s()*(deep||400),2+s()*5,1.5+s()*3,0,0,7);C.fill()}
 C.fillStyle=GRASS;C.fillRect(-400,y-3,1200,9);L([[-400,y-3],[800,y-3]],2.2,INK,1.2);L([[-400,y+6],[800,y+6]],1.4,'rgba(43,43,43,.5)',1.2)}
function house(x,y,w,h,wall,roof){rect(x,y-h,w,h,wall||WALL);P([[x-5,y-h],[x+w/2,y-h-h*.55],[x+w+5,y-h]],roof||ROOF);rect(x+w*.58,y-h*.6,w*.24,h*.6,'#7a5232',1.8);rect(x+w*.14,y-h*.7,w*.26,h*.28,'#9fc3cf',1.8)}
function church(x,y,s){C.save();C.translate(x,y);C.scale(s,s);rect(-22,-50,44,50,'#f7f1e1');P([[-26,-50],[0,-72],[26,-50]],'#e9ddc2');rect(-9,-110,18,40,'#f7f1e1');P([[-11,-110],[0,-128],[11,-110]],'#e9ddc2');L([[0,-128],[0,-140]],2.2);L([[-5,-135],[5,-135]],2.2);
 P([[-8,0],[-8,-20],[0,-28],[8,-20],[8,0]],'#7a5232',1.8);E(0,-90,4,4,'#9fc3cf',1.5);C.restore()}
function town(x,y,s){C.save();C.translate(x,y);C.scale(s,s);house(-120,0,46,36,'#efe3c8');house(-68,0,40,30,'#f2d9b5','#a34d33');church(5,0,1);house(40,0,44,34,'#e8e0cc');house(90,0,38,28,'#f0d3b0');C.restore()}
function cajueiro(x,y,s,sway){C.save();C.translate(x,y);C.scale(s,s);const sw=Math.sin(T*1.5)*(sway||2);
 P([[-10,0],[-6,-40],[-26,-70],[-18,-74],[0,-48],[14,-80],[22,-76],[8,-40],[12,0]],'#8a6440',2.2);
 [[-40,-90,40,28,LEAF2],[25,-95,44,30,LEAF2],[-10,-115,46,30,LEAF],[-55,-75,28,20,LEAF],[50,-78,30,20,LEAF],[0,-88,40,26,LEAF]].forEach(([a,b,rx,ry,c])=>E(a+sw,b,rx,ry,c,2));
 [[-30,-70],[20,-72],[44,-90],[-48,-96],[5,-104]].forEach(([a,b])=>{E(a+sw,b,4,5.5,'#e8a33c',1.4);E(a+sw,b+7,2.5,2,'#8d7d64',1)});C.restore()}
function obelisk(x,y,s){C.save();C.translate(x,y);C.scale(s,s);rect(-34,-14,68,14,'#cfc8b6');rect(-26,-26,52,12,'#d9d3c3');P([[-16,-26],[-10,-160],[10,-160],[16,-26]],'#e6e0d2');rect(-8,-120,16,22,'#bfb7a3',1.6);
 rect(-12,-166,24,6,'#cfc8b6');P([[-8,-166],[-11,-196],[11,-196],[8,-166]],'#5b7fb0');E(0,-202,6,6,SKIN,1.8);E(0,-208,9,3,'#e8c84a',1.4);C.restore()}
function bubble(x,y,s,size,col,o={}){C.save();C.font=`bold ${size}px ${FONT}`;const w=C.measureText(s).width+20,h=size*1.6;const p=back(o.p??1);C.translate(x,y);C.scale(p,p);
 C.fillStyle='#fffdf3';C.strokeStyle=INK;C.lineWidth=2.2;C.beginPath();C.roundRect(-w/2,-h/2,w,h,12);C.fill();C.stroke();
 const tx=o.tail??-1;C.beginPath();C.moveTo(tx*w*.2-6,h/2-1);C.lineTo(tx*w*.35,h/2+12);C.lineTo(tx*w*.2+8,h/2-1);C.fillStyle='#fffdf3';C.fill();C.stroke();C.fillRect(tx*w*.2-5,h/2-3,12,4);
 C.fillStyle=col||RED;C.textAlign='center';C.textBaseline='middle';C.fillText(s,0,1);C.restore()}
function handIcon(x,y,s,a){C.save();C.translate(x,y);C.scale(s,s);C.rotate(a||0);rect(-10,-6,20,22,SKIN,2);[[-9,-6,-24],[-3,-6,-30],[3,-6,-29],[9,-6,-24]].forEach(([a,b,c])=>{C.lineWidth=2;C.strokeStyle=INK;C.fillStyle=SKIN;C.beginPath();C.roundRect(a-2.6,c,5.2,b-c+3,2.6);C.fill();C.stroke()});C.beginPath();C.roundRect(10,0,12,5,2.5);C.fill();C.stroke();C.restore()}
// ---------- cobra ----------
const SN={ink:INK,fill:'#d4a24c',pat:'#6e4a1f',eye:HL,glow:true};
function bodyW(s,L,k){return(2+7*Math.min(1,s/90)+3*Math.min(1,L/600))*(k||1)}
function snake(pts,Ln,o){o=Object.assign({},SN,o||{});if(pts.length<2)return;const k=o.k||1;C.lineCap='round';
 for(let i=1;i<pts.length;i++){C.strokeStyle=o.ink;C.lineWidth=bodyW(i*4,Ln,k)*2+3;C.beginPath();C.moveTo(...pts[i-1]);C.lineTo(...pts[i]);C.stroke()}
 for(let i=1;i<pts.length;i++){C.strokeStyle=(i%5<2)?o.pat:o.fill;C.lineWidth=bodyW(i*4,Ln,k)*2-1.5;C.beginPath();C.moveTo(...pts[i-1]);C.lineTo(...pts[i]);C.stroke()}
 // chocalho
 const t0=pts[0],t1=pts[Math.min(3,pts.length-1)],ta=Math.atan2(t0[1]-t1[1],t0[0]-t1[0]);C.save();C.translate(t0[0],t0[1]);C.rotate(ta+Math.sin(T*55)*.25);for(let i=0;i<4;i++){C.fillStyle='#e9d6a8';C.strokeStyle=o.ink;C.lineWidth=1.6;C.beginPath();C.ellipse(i*5.5*k,0,4.5*k,(5.5-i*.7)*k,0,0,7);C.fill();C.stroke()}C.restore();
 const h=pts[pts.length-1],p=pts[Math.max(0,pts.length-3)],a=Math.atan2(h[1]-p[1],h[0]-p[0]),hw=bodyW(Ln,Ln,k)+4*k;
 C.save();C.translate(h[0],h[1]);C.rotate(a);C.fillStyle=o.ink;C.beginPath();C.ellipse(4,0,hw*1.55,hw*1.05,0,0,7);C.fill();C.fillStyle=o.fill;C.beginPath();C.ellipse(4,0,hw*1.3,hw*.82,0,0,7);C.fill();
 if(o.glow){C.shadowColor=o.eye;C.shadowBlur=10}C.fillStyle=o.eye;[-1,1].forEach(q=>{C.beginPath();C.ellipse(9*k,q*hw*.45,2.8*k,2.2*k,0,0,7);C.fill()});C.shadowBlur=0;C.fillStyle=INK;[-1,1].forEach(q=>{C.fillRect(9*k-.6,q*hw*.45-2,1.2,4)});
 if(Math.sin(T*7)>.2){C.strokeStyle=RED;C.lineWidth=1.6;const z=hw*1.55+4;C.beginPath();C.moveTo(z,0);C.lineTo(z+8,0);C.lineTo(z+12,-3);C.moveTo(z+8,0);C.lineTo(z+12,3);C.stroke()}C.restore()}
function meander(Ln,x0,y0,RL,TR){const per=RL+Math.PI*TR,pts=[];for(let s=0;s<=Ln;s+=4){const row=Math.floor(s/per),q=s-row*per,dir=row%2?-1:1;let x,y;
 if(q<RL){x=dir>0?x0+q:x0+RL-q;y=y0+row*TR*2+Math.sin(q*.08-T*4)*3}else{const a=(q-RL)/TR;const cx=dir>0?x0+RL:x0;x=cx+dir*Math.sin(a)*TR;y=y0+row*TR*2+TR-Math.cos(a)*TR}pts.push([x+(R()-.5),y+(R()-.5)])}return pts}
function wave(x0,y0,len,amp,fq,ph){const pts=[];for(let s=0;s<=len;s+=4)pts.push([x0+s,y0+Math.sin(s*fq-T*5+(ph||0))*amp*Math.min(1,s/40)+(R()-.5)]);return pts}
function coil(Ln,cx,cy,k){const pts=[];for(let s=0;s<=Ln;s+=4){const r=10*k+s*.075,a=s*.055/k+T*.3;pts.push([cx+Math.cos(a)*r*1.3,cy+Math.sin(a)*r*.75])}return pts}
// ---------- personagens ----------
function person(x,y,s,o={}){C.save();C.translate(x,y);C.scale(s*(o.flip?-1:1),s);const ph=o.walk?Math.sin(T*11):0;const j=o.jump?Math.sin(cl(o.jump)*Math.PI)*16:0;C.translate(0,-j-(o.walk?Math.abs(ph)*1.5:0));
 const top=o.sit?-36:-50,bot=o.sit?-12:-20;
 if(o.sit){L([[-6,bot],[-16,bot],[-16,0]],3.2);L([[6,bot],[16,bot],[16,0]],3.2)}else{L([[-4,bot],[-6-ph*6,0]],3.2);L([[4,bot],[6+ph*6,0]],3.2)}
 P([[-11,bot],[-12,top+4],[0,top],[12,top+4],[11,bot]],o.shirt||'#d9cbb0',2.2);
 const pose=o.pose||'down',sw=Math.sin(T*8);
 const arm=(sx,pts)=>L(pts.map(([a,b])=>[a*sx,b]),3);
 if(pose==='down'){arm(1,[[10,top+6],[15,bot+4]]);arm(-1,[[10,top+6],[15,bot+4]])}
 if(pose==='up'){arm(1,[[10,top+6],[22,top-10+sw*2]]);arm(-1,[[10,top+6],[22,top-10-sw*2]])}
 if(pose==='talk'){arm(1,[[10,top+6],[24,top+2+sw*4]]);arm(-1,[[10,top+6],[15,bot+4]])}
 if(pose==='point'){arm(1,[[10,top+6],[30,top]]);arm(-1,[[10,top+6],[15,bot+4]])}
 const hy=top-12;E(0,hy,11,11,o.skin||SKIN,2.2);
 if(o.beard)P([[-10,hy+2],[0,hy+18],[10,hy+2]],'#e8e4dc',1.8);
 C.fillStyle=INK;const bl=(T%2.7)<.1;[-4,4].forEach(q=>{if(bl)C.fillRect(q-2,hy-1,4,1.4);else{C.beginPath();C.arc(q,hy-1,1.5,0,7);C.fill()}});
 if(o.shock){E(0,hy+5,2.6,3.6,'#7a2a22',1.4)}else if(o.mouth==='talk'){E(0,hy+5,3,1+Math.abs(Math.sin(T*14))*2.5,'#7a2a22',1.4)}else{C.lineWidth=1.6;C.strokeStyle=INK;C.beginPath();C.arc(0,hy+3,4,.3,Math.PI-.3);C.stroke()}
 if(o.hat){P([[-17,hy-6],[17,hy-6],[11,hy-10],[7,hy-19],[-7,hy-19],[-11,hy-10]],o.hat,2)}
 C.restore()}
function donkey(x,y,s){C.save();C.translate(x,y);C.scale(s,s);const ph=Math.sin(T*11);L([[-14,-14],[-16-ph*4,0]],3);L([[-6,-14],[-4+ph*4,0]],3);L([[10,-14],[8+ph*4,0]],3);L([[18,-14],[20-ph*4,0]],3);
 E(2,-22,22,11,'#9a9088',2.2);P([[18,-28],[28,-44],[40,-40],[34,-26]],'#9a9088',2);P([[28,-44],[26,-56],[31,-45]],'#9a9088',1.8);P([[32,-44],[34,-56],[36,-43]],'#9a9088',1.8);C.fillStyle=INK;C.beginPath();C.arc(33,-38,1.4,0,7);C.fill();L([[-20,-24],[-28,-14+ph*2]],2.2);
 rect(-12,-36,22,8,'#b5583a',1.8);C.restore()}
function prof(x,y,s,o={}){C.save();C.translate(x,y);C.scale(s*(o.flip?-1:1),s);const sw=Math.sin(T*5);
 P([[-36,100],[-30,30],[0,20],[30,30],[36,100]],'#7d6447',2.4);P([[-9,23],[0,62],[9,23]],'#fbf7ee',2);P([[-7,26],[0,31],[7,26],[0,21]],RED,1.6);
 const pose=o.pose||'point';
 if(pose==='point'){L([[22,40],[50,12+sw*6],[60,-2+sw*6]],3.4);E(64,-6+sw*6,5,5,SKIN,2);L([[64,-11+sw*6],[64,-22+sw*6]],3)}
 if(pose==='finger'){L([[22,40],[38,8],[40,-8]],3.4);E(40,-12,5,5,SKIN,2);L([[40,-17],[40,-30+sw*1.5]],3)}
 if(pose==='shrug'){[-1,1].forEach(q=>{L([[q*24,40],[q*48,30+sw*3],[q*56,14+sw*3]],3.4);E(q*57,10+sw*3,5,5,SKIN,2)})}
 if(pose==='worry'){[-1,1].forEach(q=>{L([[q*24,40],[q*30,10],[q*20,-8]],3.4);E(q*18,-10,5,5,SKIN,2)})}
 E(0,0,23,23,SKIN,2.4);E(-23,2,4,6,SKIN,1.8);E(23,2,4,6,SKIN,1.8);
 C.lineWidth=2;C.strokeStyle=INK;[-9,9].forEach(q=>{C.beginPath();C.arc(q,-1,7,0,7);C.stroke()});L([[-2,-1],[2,-1]],2);
 const bl=(T%3.1)<.12;C.fillStyle=INK;[-9,9].forEach(q=>{if(bl)C.fillRect(q-3,-1.5,6,1.6);else{C.beginPath();C.arc(q,-1,1.9,0,7);C.fill()}});
 if(o.pose==='worry'){L([[-14,-12],[-5,-9]],1.8);L([[14,-12],[5,-9]],1.8)}
 P([[-11,8],[0,6],[11,8],[0,11]],'#8d7d64',1.4);
 const talk=o.talk?Math.abs(Math.sin(T*13))*4:0;E(0,15,o.pose==='worry'?3:6,1.4+talk,'#7a2a22',1.6);
 L([[-14,-19],[-12,-23]],1.2,'rgba(43,43,43,.5)');L([[14,-19],[12,-23]],1.2,'rgba(43,43,43,.5)');C.restore()}
// ---------- mapa ----------
const CE=[[-41.42,-2.92],[-40.5,-2.8],[-39.7,-3.1],[-38.9,-3.45],[-38.45,-3.72],[-38.0,-4.1],[-37.6,-4.45],[-37.25,-4.82],[-37.7,-5.3],[-38.3,-5.9],[-38.6,-6.6],[-38.9,-7.3],[-39.3,-7.85],[-39.9,-7.6],[-40.6,-7.4],[-40.9,-6.8],[-40.6,-6.0],[-40.95,-5.3],[-41.2,-4.6],[-41.45,-3.8]];
const mp=(lon,lat,m)=>[m.x+(lon-m.lon0)*m.s,m.y-(lat-m.lat0)*m.s];
function mapa(m,p){const pts=CE.map(([a,b])=>mp(a,b,m));C.fillStyle='#bcd0e0';C.fillRect(-400,-400,1200,1400);const n=Math.max(2,Math.floor(pts.length*cl(p)));if(p>=1)P(pts,'#e9dcb8',2.6);else L(pts.slice(0,n),2.6)}
function pin(x,y,p,col){const s=back(p);C.save();C.translate(x,y);C.scale(s,s);P([[0,0],[-9,-16],[-9,-24],[0,-31],[9,-24],[9,-16]],col||RED,2);E(0,-22,3.5,3.5,'#fff',1.2);C.restore()}
// ---------- legendas ----------
const CH=[];(function(){let cur=[];WORDS.forEach((w,i)=>{cur.push(w);const end=/[.,?!]$/.test(w[2]);const gap=WORDS[i+1]?WORDS[i+1][0]-w[1]:9;if(cur.length>=3||end||gap>.5||(cur.map(x=>x[2]).join(' ').length>15)){CH.push(cur);cur=[]}});if(cur.length)CH.push(cur)})();
const KEY=/cascavel|cobra|gigante|1694|ninho|bizarra|serpente|três|palmos|bento|maior|cresce|diminui|criatura|coragem|não|lenda|monumento/i;
let NOCAP=[];
function legenda(t){if(NOCAP.some(([a,b])=>t>=a&&t<b))return;let c=null;for(let i=0;i<CH.length;i++){const s=CH[i][0][0],e=CH[i+1]?Math.min(CH[i+1][0][0],CH[i][CH[i].length-1][1]+.6):CH[i][CH[i].length-1][1]+1;if(t>=s-.05&&t<e){c=CH[i];break}}if(!c)return;
 C.save();C.font=`900 25px ${FONT}`;const parts=c.map(w=>w[2].replace(/[.,]$/,'').toUpperCase());const sp=8;const ws=parts.map(p=>C.measureText(p).width);let tot=ws.reduce((a,b)=>a+b,0)+sp*(parts.length-1);
 const sc=Math.min(1,270/tot);const age=t-c[0][0];const b=age<.12?.85+age/.12*.15:1;C.translate(165,470);C.scale(sc*b,sc*b);let x=-tot/2;
 parts.forEach((p,i)=>{const w=c[i],on=t>=w[0]-.03;const k=KEY.test(p);C.textAlign='left';
  if(on&&t<w[1]+.15){C.fillStyle=HL;C.globalAlpha=.95;C.fillRect(x-4,-22,ws[i]+8,30);C.globalAlpha=1}
  C.lineWidth=7;C.lineJoin='round';C.strokeStyle='#fbf3dc';C.strokeText(p,x,0);C.fillStyle=k?RED:'#1c1c1c';C.globalAlpha=on?1:.35;C.fillText(p,x,0);C.globalAlpha=1;x+=ws[i]+sp});C.restore()}

// ---------- engine de quadro (não precisa mexer) ----------
let SEMLEG=false;
function draw(t){const fr=Math.floor(t*12);R=rng(fr*13+5);T=t;let i=0;for(let k=0;k<S.length;k++)if(t>=S[k][0])i=k;const u=t-S[i][0];
 C.save();C.clearRect(0,0,W,H);C.fillStyle=PAPER;C.fillRect(0,0,W,H);const sl=i?1-ease(u/.2):0;C.save();C.translate((i%2?-1:1)*sl*W,0);S[i][1](u,t);C.restore();
 if(u<.06&&i>0){C.fillStyle='rgba(255,255,255,.4)';C.fillRect(0,0,W,H)}
 C.globalAlpha=.05;for(let k=0;k<150;k++){C.fillStyle=R()<.5?'#000':'#fff';C.fillRect(R()*W,R()*H,1,1)}C.globalAlpha=1;
 const vg=C.createRadialGradient(W/2,H/2,H*.35,W/2,H/2,H*.75);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.28)');C.fillStyle=vg;C.fillRect(0,0,W,H);
 if(!SEMLEG)legenda(t);C.restore()}
const cv=document.getElementById('v');C=cv.getContext('2d');C.scale(3,3);
window.isReady=()=>true;window.CUES=CUES;window.frameJPG=(t,nosub)=>{SEMLEG=!!nosub;draw(t);return cv.toDataURL('image/jpeg',.9)};
// abrir o index.html no navegador = prévia ao vivo (?t=12.5 congela num tempo)
if(!/render/.test(location.search)){const FX=parseFloat(new URLSearchParams(location.search).get('t'));const t0=performance.now();(function loop(now){const tt=isNaN(FX)?((now-t0)/1000)%DUR:FX;draw(Math.floor(tt*24)/24);requestAnimationFrame(loop)})(t0)}

// CENAS deste vídeo (exemplo: Cascavel-CE). Uma ideia por cena, corte a cada 2-5 s.
// cena(início_s, (u = tempo dentro da cena, t = tempo do vídeo) => { desenho }, 'som do corte'); cue(t,'som'); NOCAP.push([de,até]) esconde a legenda.
// Sons: whoosh pop popsoft rattle stamp boom grow shrink tick scratch page riser
const S=[],CUES=[];function cena(t0,f,som){S.push([t0,f]);CUES.push([t0,som||'whoosh'])}function cue(t,n){CUES.push([t,n])}
const GY=250; // linha do chão padrão
// 0 cidade em corte -> câmera desce até a cobra
cena(0,(u)=>{const d=ease((u-.6)/1.4)*170;C.save();C.translate(0,-d);sky(GY,true);ground(GY,600);town(170,GY,1);
 const pts=coil(560,165,GY+170,1.6);snake(pts,560,{k:1.6});C.restore()},'boom');
cue(1.2,'rattle');
// 1 mapa do Ceará
cena(2.5,(u)=>{const m={lon0:-41.7,lat0:-2.6,s:60,x:30,y:95};C.save();cam(1+u*.05,190,250);mapa(m,u/.8);const[c1,c2]=mp(-38.24,-4.13,m);
 if(u>.8)pin(c1,c2,(u-.8)/.3);txt('CEARÁ',150,300,28,{col:'rgba(43,43,43,.6)'});if(u>1.1)txt('Cascavel',c1-14,c2-36,17,{hl:true,align:'right'});C.restore();
 if(u>1.4){const pts=wave(60,400,220*ease((u-1.4)/.7),10,.05);snake(pts,320,{k:1.25})}});
cue(2.5+.8,'pop');cue(2.5+1.4,'rattle');
// 2 professor: "tem um detalhe"
cena(4.9,(u)=>{paper();const p=back(u/.35);C.save();C.translate(165,300);C.scale(p,p);prof(0,0,2.1,{pose:'finger',talk:true});C.restore();bubble(230,110,'detalhe:',20,INK,{p:(u-.3)/.3,tail:-1})},'pop');
// 3 pessoa fala o nome -> ondas descem pro chão
cena(6.2,(u)=>{sky(GY,false);ground(GY,400);house(40,GY,70,50);person(150,GY,1.6,{pose:'talk',mouth:'talk',hat:'#d9b45a',shirt:'#9fb7cf'});
 bubble(210,120,'Cascavel!',22,RED,{p:(u-.5)/.3,tail:-1});
 for(let i=0;i<4;i++){const k=((u*1.2+i/4)%1);if(u>.7){C.globalAlpha=1-k;C.strokeStyle=HL;C.lineWidth=3;C.beginPath();C.ellipse(150,GY+10+k*120,30+k*80,8+k*20,0,0,Math.PI);C.stroke();C.globalAlpha=1}}
 const pts=wave(60,GY+150,230,8,.05);snake(pts,260)},'whoosh');
cue(6.7,'pop');
// 4 cobra cresce
cena(9.0,(u)=>{C.save();cam(1.15,165,330);sky(150,true);ground(150,600);town(170,150,.7);const Ln=260+ease((u-.15)/.6)*260;const pts=meander(Ln,60,230,200,22);snake(pts,Ln,{k:1.15});
 if(u>.2){[0,1,2].forEach(i=>{const a=cl((u-.2-i*.12)/.3);C.globalAlpha=a;txt('↑',285,330-i*28-a*10,30,{col:RED});C.globalAlpha=1})}C.restore()},'grow');
// 5 calendário até 1694
NOCAP.push([10.7,13.9]);
cena(10.7,(u)=>{paper();const yr=Math.round(1500+194*ease(u/1.25));C.save();C.translate(165,250);C.rotate(-.03);const sh=u>1.25&&u<1.4?(R()-.5)*8:0;C.translate(sh,sh);
 rect(-100,-100,200,200,'#fffdf3',2.6);rect(-100,-100,200,46,RED,2.6);E(-55,-100,6,10,'#ddd',2);E(55,-100,6,10,'#ddd',2);txt('A HISTÓRIA COMEÇA',0,-68,15,{col:'#fff'});
 txt(String(yr),0,40,64,{col:INK});C.restore()},'tick');
cue(10.7+1.25,'stamp');
// 6 o sítio (fazenda) com placa de cobra
cena(13.9,(u)=>{C.save();cam(1.25-ease(u/3.7)*.2,165,260);sky(GY,false);ground(GY,400);cajueiro(70,GY,.8);house(170,GY,80,55,'#efe3c8');
 for(let x=20;x<340;x+=22){rect(x,GY-26,5,26,'#a07850',1.6)}L([[15,GY-20],[340,GY-20]],2.2);L([[15,GY-10],[340,GY-10]],2.2);
 const p=back((u-.9)/.4);C.save();C.translate(110,GY-30);C.scale(p,p);rect(-3,-40,6,40,'#8a6440',1.8);rect(-46,-80,92,44,'#d9b07a',2.4);const pts=wave(-34,-58,64,6,.18);snake(pts,60,{k:.45,glow:false});C.restore();C.restore()},'whoosh');
cue(13.9+.9,'pop');
// 7 rota Fortaleza -> Aracati
cena(17.6,(u)=>{const m={lon0:-39.0,lat0:-3.25,s:155,x:20,y:110};mapa(m,1);const F=mp(-38.52,-3.73,m),A=mp(-37.77,-4.56,m),Cc=mp(-38.24,-4.13,m);
 [[F,'Fortaleza',0.4],[A,'Aracati',1.0]].forEach(([p,n,d],i)=>{if(u>d){pin(p[0],p[1],(u-d)/.3,INK);txt(n,p[0]+(i?-14:14),p[1]-36,18,{hl:true,align:i?'right':'left'})}});
 const pr=cl((u-1.2)/3.2);const q=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k];const P2=q(F,A,pr);C.setLineDash([7,7]);L([F,P2],3,RED,0);C.setLineDash([]);
 if(pr>0){person(P2[0]-8,P2[1]-4,.6,{walk:true,hat:'#d9b45a',shirt:'#c9b48a'});donkey(P2[0]-30,P2[1]-4,.55)}},'whoosh');
cue(17.6+.4,'pop');cue(17.6+1.0,'pop');
// 8 cajueiro: viajantes descansam
cena(22.3,(u)=>{C.save();cam(1.1+ease(u/4)*.12,165,260);sky(GY+20,false);E(280,110,22,22,'#f5d36a',2);ground(GY+20,400);cajueiro(160,GY+20,1.55,3);
 const a=ease(u/1.2);person(60+a*60,GY+20,1.1,{sit:u>1.2,walk:u<=1.2,hat:'#d9b45a',shirt:'#c9b48a'});person(10+a*80,GY+20,1.05,{sit:u>1.3,walk:u<=1.3,hat:'#b98f4e',shirt:'#9fb7cf',flip:false});donkey(250-a*20,GY+20,1);
 if(u>1.6)txt('z z z',120,GY-40-((u*10)%10),16,{col:'#666'});C.restore()},'whoosh');
// 9 antigos moradores contam
cena(26.3,(u)=>{paper();person(110,380,2.7,{beard:true,pose:'talk',mouth:'talk',hat:'#cdb27a',shirt:'#e2d6bd'});
 const p=back((u-.4)/.4);C.save();C.translate(230,160);C.scale(p,p);E(0,0,80,58,'#fffdf3',2.4);E(-55,62,8,6,'#fffdf3',2);E(-70,78,5,4,'#fffdf3',2);
 cajueiro(-10,40,.42,1);const pts=wave(-40,34,70,4,.2);snake(pts,60,{k:.4,glow:false});C.restore()},'whoosh');
// 10 o ninho debaixo do cajueiro
cena(29.5,(u)=>{C.save();const z=1.3;cam(z,165,250);sky(200,false);ground(200,500);cajueiro(165,200,1,2);
 L([[150,205],[120,250],[100,270]],3,'#6b4a2e');L([[175,205],[205,255],[230,270]],3,'#6b4a2e');E(165,300,78,38,'#8a6440',2.4);
 for(let i=0;i<7;i++){const s=rng(i*11+3);if(u>.3+i*.12){const pts=wave(115+s()*60,282+s()*36,46+s()*16,4,.2,i);snake(pts,50,{k:.45})}}
 person(232,200,1.1,{jump:cl((u-.6)/.5),pose:'up',shock:true,hat:'#d9b45a',shirt:'#c9b48a'});if(u>.6)txt('!',258,122,40,{col:RED});C.restore()},'rattle');
cue(29.5+1.4,'rattle');
// 11 placa do caminho com cobra
cena(33.1,(u)=>{C.save();cam(1.15,165,260);sky(GY,false);ground(GY,400);L([[-20,GY+60],[120,GY+20],[400,GY+30]],18,'#d8c49a',2);
 const p=back((u-.3)/.4);C.save();C.translate(165,GY);C.scale(p,p);rect(-4,-120,8,120,'#8a6440',2);P([[-80,-130],[60,-130],[80,-108],[60,-86],[-80,-86]],'#d9b07a',2.6);
 const pts=wave(-62,-108,110,8,.12);snake(pts,90,{k:.6,glow:false});C.restore();
 const k=ease((u-1)/3);person(40+k*120,GY+40,1,{walk:true,hat:'#d9b45a',shirt:'#c9b48a'});donkey(0+k*120,GY+40,.9);person(300,GY+38,1,{pose:'point',flip:true,hat:'#b98f4e',shirt:'#9fb7cf'});C.restore()},'whoosh');
cue(33.1+.3,'pop');
// 12 ainda mais bizarra (escuro, olhos)
cena(37.2,(u)=>{paper(true);const sh=(R()-.5)*3;C.save();C.translate(sh,sh);[[115,250],[215,250]].forEach(([x,y])=>{const o=ease((u-.4)/.6);C.save();C.shadowColor=HL;C.shadowBlur=24;E(x,y,30,13*o+.1,HL,0);C.restore();E(x,y,4,12*o+.1,'#111',0)});C.restore();
 if(Math.floor(u*12)%7===0){C.fillStyle='rgba(192,57,43,.25)';C.fillRect(0,0,W,H)}},'riser');
cue(40.3,'boom');
// 13 a lenda (livro velho)
cena(40.5,(u)=>{paper();const o=ease((u-.2)/.6);C.save();C.translate(165,260);C.rotate(-.03);
 P([[-130,-90],[0,-80],[0,110],[-130,100]],'#efe2bf',2.6);P([[0,-80],[130*o,-90],[130*o,100],[0,110]],'#f5ead0',2.6);txt('LENDAS',-65,-40,22,{col:'#7a2a22'});txt('do Ceará',-65,-14,16,{col:'#7a2a22'});
 if(o>.9){const Ln=120+ease((u-.9)/1.5)*220;const pts=coil(Ln,65,15,.8);snake(pts,Ln,{k:.7})}C.restore()},'page');
// 14 monumento + cobra embaixo
cena(44.8,(u)=>{const d=ease((u-1.2)/1.4)*120;C.save();C.translate(0,-d);sky(GY+30,true);ground(GY+30,600);obelisk(165,GY+30,1);
 if(u>1)E(165,GY+190,90,50,'rgba(0,0,0,.18)',0);const pts=coil(420,165,GY+190,1.25);snake(pts,420,{k:1.25});C.restore()},'boom');
cue(44.8+1.3,'rattle');
// 15 professor preocupado: "sabe o pior?"
cena(48.8,(u)=>{paper();const p=back(u/.3);C.save();C.translate(165,290);C.scale(p,p);prof(0,0,2.2,{pose:'worry',talk:true});C.restore()},'pop');
// 16 fala cascavel -> +3 palmos
cena(50.0,(u,t)=>{const g=ease((t-51.5)/.5);C.save();cam(1.05,165,280);sky(170,true);ground(170,600);obelisk(80,170,.5);person(240,170,.9,{pose:'talk',mouth:'talk',hat:'#d9b45a',shirt:'#9fb7cf',flip:true});
 if(t>51.2)bubble(205,70+(t<51.6?0:0),'Cascavel!',18,RED,{p:(t-51.2)/.3,tail:1});
 const Ln=330+190*g;const pts=meander(Ln,55,215,200,22);snake(pts,Ln,{k:1.1});C.restore();
 [0,1,2].forEach(i=>{const tt=53.4+i*.18;if(t>tt){handIcon(70+i*55,420,1.3*back((t-tt)/.25),.1)}});if(t>53.9)txt('+3',250,430,40,{col:RED,out:5})},'whoosh');
cue(51.2,'pop');cue(51.5,'grow');cue(53.4,'pop');cue(53.58,'pop');cue(53.76,'pop');
// 17 São Bento -> diminui 1
cena(54.4,(u,t)=>{const g=ease((t-56.9)/.5);C.save();cam(1.05,165,280);sky(170,true);ground(170,600);obelisk(80,170,.5);person(240,170,.9,{pose:'talk',mouth:'talk',hat:'#d9b45a',shirt:'#9fb7cf',flip:true});
 if(t>56.3)bubble(205,70,'São Bento!',18,BLUE,{p:(t-56.3)/.3,tail:1});const Ln=520-60*g;const pts=meander(Ln,55,215,200,22);snake(pts,Ln,{k:1.1});C.restore();
 [0,1,2].forEach(i=>{const out=i===2?ease((t-58.4)/.3):0;C.globalAlpha=1-out;handIcon(70+i*55,420-out*30,1.3,.1);C.globalAlpha=1});if(t>58.5)txt('-1',250,430,40,{col:BLUE,out:5});},'whoosh');
cue(56.3,'pop');cue(56.9,'shrink');cue(58.4,'pop');
// 18 trocar o nome da cidade
cena(59.5,(u,t)=>{C.save();cam(1.1,165,250);sky(GY+40,false);ground(GY+40,400);L([[60,GY+40],[60,GY-60]],6,'#8a6440');L([[270,GY+40],[270,GY-60]],6,'#8a6440');
 rect(40,GY-150,250,92,'#2f6b45',2.8);rect(48,GY-142,234,76,null,1.6);
 const cov=ease((t-61.6)/1.2);txt('CASCAVEL',165,GY-92,36,{col:'#fff'});if(cov>0){C.fillStyle='#2f6b45';C.fillRect(52,GY-140,226*cov,72)}
 if(t>62.4)txt('SÃO BENTO',165,GY-92,34,{col:'#fff',hl:false});
 person(80+cov*170,GY-60+0,1,{pose:'up',hat:'#e0e0e0',shirt:'#c9b48a'});L([[60+cov*170,GY+40],[90+cov*170,GY-60]],3,'#a07850');L([[90+cov*170,GY+40],[118+cov*170,GY-60]],3,'#a07850');
 for(let i=0;i<5;i++)L([[64+i*7+cov*170,GY+40-i*20],[96+i*6+cov*170,GY+40-i*20]],2,'#a07850');
 const pts=wave(40,GY+150,260,7,.05);snake(pts,260,{k:1});C.restore()},'whoosh');
cue(61.6,'scratch');cue(62.4,'pop');
// 19 não adiantou
cena(65.7,(u)=>{C.save();const sh=u>.15&&u<.6?(R()-.5)*10:0;C.translate(sh,sh);cam(1.1,165,250);sky(GY+40,false);ground(GY+40,400);
 rect(40,GY-150,250,92,'#2f6b45',2.8);txt('SÃO BENTO',165,GY-92,34,{col:'#fff'});if(u>.15){L([[150,GY-150],[170,GY-110],[155,GY-90],[175,GY-58]],3,'#111')}
 const k=ease((u-.1)/.4);const pts=[];for(let s=0;s<=150*k;s+=4)pts.push([110+Math.sin(s*.06-T*5)*12,GY+60-s]);if(pts.length>2)snake(pts.reverse().reverse(),200,{k:1.2});
 if(u>.5){const p=back((u-.5)/.3);C.save();C.translate(165,GY-100);C.scale(p,p);L([[-60,-60],[60,60]],14,RED,0);L([[60,-60],[-60,60]],14,RED,0);C.restore()}C.restore()},'boom');
cue(65.7+.5,'stamp');
// 20 anos e anos falando "cascavel"
cena(67.6,(u)=>{C.save();cam(1,165,250);sky(150,false);ground(150,600);town(170,150,.75);
 const yr=Math.round(1700+326*ease(u/5.5));rect(220,80,80,40,'#fffdf3',2);txt(String(yr),260,108,20,{col:RED});
 for(let i=0;i<12;i++){const s=rng(i*19+4),tt=i*.42;if(u>tt&&u<tt+1.2){bubble(40+s()*200,60+s()*60,'Cascavel!',12,RED,{p:(u-tt)/.25,tail:s()<.5?-1:1})}}
 const Ln=300+u*160;const pts=meander(Ln,40,190,240,18);snake(pts,Ln,{k:1});C.restore()},'whoosh');
[0,1,2,3,4,5,6,7,8,9,10,11].forEach(i=>cue(67.6+i*.42,'popsoft'));
// 21 tamanho hoje: zoom out gigante
cena(73.3,(u)=>{const z=2.2-ease(u/2.2)*1.65;C.save();cam(z,165,140);sky(120,true);ground(120,1400);town(165,120,.5);const pts=meander(4200,-150,150,630,26);snake(pts,4200,{k:1.8});C.restore()},'boom');
cue(73.3+.3,'rattle');
// 22 CTA
NOCAP.push([78.6,82.3]);
cena(76.2,(u)=>{paper();const p=back(u/.35);C.save();C.translate(165,225);C.scale(p,p);prof(0,0,1.35,{pose:'shrug',talk:u<5.5});C.restore();
 bubble(165,120,'e aí?',24,INK,{p:(u-.3)/.3,tail:0});
 if(u>2.4){[['SIM',100,'#2f8a4a'],['NÃO',230,RED]].forEach(([s,x,c],i)=>{const q=back((u-2.4-i*.15)/.3);C.save();C.translate(x,420);C.scale(q,q);rect(-52,-30,104,52,'#fffdf3',3);txt(s,0,10,30,{col:c});C.restore()});
  if(u>2.9)txt('responde nos comentários',165,480,15,{col:'#555'})}},'whoosh');
cue(76.2+2.4,'pop');cue(76.2+2.55,'pop');

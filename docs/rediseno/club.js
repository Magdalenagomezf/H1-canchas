/* Club de noche con cuatro canchas de pádel y dos quinchos.
   sel: null = todo el club, 'padel' = las cuatro juntas, número = el quincho que se mira.
   Nunca se reserva una cancha puntual: los horarios son de todas juntas, y no se muestra cuántas hay */
{const ARMA=location.hash=='#acomodar';if(ARMA)document.body.classList.add('arma');
S.s=0;S.h=23;let sel=null,mov=-1,sucia=20;
const L=$('#sel'),Mr=$('#marcas'),PA=PLANO.map((p,i)=>i).filter(i=>PLANO[i].t==0),QU=PLANO.map((p,i)=>i).filter(i=>PLANO[i].t==4);
Mr.innerHTML=ARMA?PLANO.map(p=>`<button tabindex="-1">${p.n}</button>`).join(''):'';const marcas=[...Mr.children];
L.innerHTML=[['Pádel','Con paredes de vidrio'],['Quinchos','Con asador']].map(([n,d])=>`<div><button class="n"><b>${n}</b><span>${d}</span></button><button class="v" aria-label="Ver horarios de ${n.toLowerCase()}">Ver horarios</button></div>`).join('');
const lado=s=>s==null?-1:s=='padel'?0:1;let mira=-1;
const pintar=()=>{const k=lado(sel);document.body.classList.toggle('eleg',k>=0);[...L.children].forEach((d,i)=>{d.className=i==k?'si':'';d.firstChild.setAttribute('aria-pressed',i==k)});window.M3&&M3.ver()};
const ir=s=>{if(s===sel)return;sel=s;mira=-1;if(window.M3)M3.girar();pintar()};
/* Volver a tocar el elegido, tocar el piso o Escape muestra todo el club otra vez */
[...L.children].forEach((d,i)=>{d.firstChild.onclick=()=>ir(lado(sel)==i?null:i?QU[0]:'padel');d.lastChild.onclick=()=>horarios(i?'quincho':'padel');d.onpointerenter=e=>{if(e.pointerType=='mouse')mira=i};d.onpointerleave=()=>mira=-1});
addEventListener('keydown',e=>e.key=='Escape'&&!ARMA&&ir(null));
const horarios=k=>{$('#velo').className='si';setTimeout(()=>location.href=`canchas.html#${k}-club`,300)};
addEventListener('pageshow',e=>e.persisted&&location.reload());$('#rayo b').addEventListener('animationend',e=>e.animationName=='apaga'&&$('#rayo').remove());if(quieto||ARMA)$('#rayo').remove();
const t0=performance.now();let ab=false;const abrir=()=>{if(ab)return;ab=true;setTimeout(()=>document.body.classList.add('abre'),Math.max(0,1050-(performance.now()-t0)))};setTimeout(abrir,3000);
/* Hacia abajo */
const P=$('#paneles'),INF=[['padel','Pádel','Canchas con paredes de vidrio, para jugar de a cuatro.'],['quincho','Quinchos','Con asador, para juntarse hasta 25 personas.']];
P.innerHTML=INF.map(([k,n,d],i)=>`<article${i?'':' class="ab"'}><i style="background-image:url(img/${k}.jpg)"></i><h3>${n}</h3><div><p>${d}</p><button>Ver horarios</button></div></article>`).join('');
[...P.children].forEach((a,i)=>{const f=()=>[...P.children].forEach(b=>b.classList.toggle('ab',a==b));a.onpointerenter=e=>e.pointerType=='mouse'&&f();a.onclick=f;a.querySelector('button').onclick=e=>{e.stopPropagation();horarios(INF[i][0])}});
/* Medidas */
const med=i=>PLANO[i].t<0?[PLANO[i].ancho+2,9]:[M3.MOD[PLANO[i].t].w+3.4,M3.MOD[PLANO[i].t].l+3.4],rd=i=>PLANO[i].giro*Math.PI/180;
const dentro=(p,i,m=0)=>{const q=PLANO[i],a=rd(i),dx=p.x-q.x,dz=p.z-q.z,[w,l]=med(i);return Math.abs(dx*Math.cos(a)-dz*Math.sin(a))<w/2+m&&Math.abs(dx*Math.sin(a)+dz*Math.cos(a))<l/2+m},cual=p=>PLANO.findIndex((_,i)=>dentro(p,i));
const esq=i=>{const[w,l]=med(i),a=rd(i),q=PLANO[i];return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>{const x=s*w/2,z=t*l/2;return{x:q.x+x*Math.cos(a)+z*Math.sin(a),z:q.z-x*Math.sin(a)+z*Math.cos(a)}})};
const caja=L=>{const c=L.flatMap(esq),X=c.map(v=>v.x),Z=c.map(v=>v.z),a=Math.min(...X),b=Math.max(...X),d=Math.min(...Z),e=Math.max(...Z);return{x:(a+b)/2,z:(d+e)/2,w:b-a,l:e-d,f:e}};
const chocan=(i,j)=>{const A=esq(i),B=esq(j);for(const P of[A,B])for(let k=0;k<2;k++){const nx=P[k+1].z-P[k].z,nz=P[k].x-P[k+1].x,pr=Q=>Q.map(c=>c.x*nx+c.z*nz),a=pr(A),b=pr(B);if(Math.max(...a)<=Math.min(...b)+.01||Math.max(...b)<=Math.min(...a)+.01)return false}return true};
let cT,cP,cR;const grupos=[],luces=[],extras=[],juegos=[],humo=[],carteles=[];let letra;
const colocar=()=>{PLANO.forEach((p,i)=>{grupos[i].position.set(p.x,0,p.z);grupos[i].rotation.y=rd(i)});cT=caja(PLANO.map((_,i)=>i).filter(i=>PLANO[i].t>=0));cP=caja(PA);cT.z+=3;extras.forEach(o=>o.visible=!PLANO.some((_,i)=>dentro(o.position,i,o.userData.m)));letra.position.set(cP.x,.03,cP.f+4.6);sucia=6};
/* Taller */
const taller=()=>{if(!ARMA)return;const c=PLANO.map((_,i)=>PLANO.some((_,j)=>j!=i&&chocan(i,j)));marcas.forEach((b,i)=>b.className=c[i]?'choca':i==mov?'foco':'');$('#gi').disabled=mov<0;$('#tt').innerHTML=c.some(Boolean)?'<b>Hay espacios que se pisan.</b> Son los marcados en rojo.':mov<0?'<b>Arrastrá cada espacio a su lugar.</b> Queda guardado en este navegador.':`<b>${PLANO[mov].n}.</b> Arrastralo, movelo con las flechas o giralo.`};
const listo=()=>{colocar();taller();guardarPlano();M3.ver()};$('#gi').onclick=()=>{PLANO[mov].giro=(PLANO[mov].giro+15)%360;listo()};$('#re').onclick=()=>{PLANO.forEach((p,i)=>Object.assign(p,PLANO_BASE[i]));mov=-1;listo()};
$('#cp').onclick=async e=>{try{await navigator.clipboard.writeText(PLANO.map(p=>`${p.n} (${p.id}): x ${p.x}, z ${p.z}, giro ${p.giro}`).join('\n'));e.target.textContent='Copiada'}catch(_){e.target.textContent='No se pudo copiar'}setTimeout(()=>e.target.textContent='Copiar distribución',1800)};
if(ARMA)addEventListener('keydown',e=>{const d={ArrowLeft:[-.5,0],ArrowRight:[.5,0],ArrowUp:[0,-.5],ArrowDown:[0,.5]}[e.key];if(d&&mov>=0){e.preventDefault();PLANO[mov].x+=d[0];PLANO[mov].z+=d[1];listo()}});
const lim=v=>Math.max(-48,Math.min(48,Math.round(v*2)/2));let ax=0,az=0,tt=0;
/* Distancia para que una zona entre en pantalla */
const entra=(M,b,a,el,mw,mh)=>{const t=Math.tan(17*Math.PI/180),p=M.ancho/M.alto,w=b.w*Math.cos(a)+b.l*Math.sin(a),h=(b.l*Math.cos(a)+b.w*Math.sin(a))*Math.sin(el);return Math.max(h/(2*t*mh),w/(2*t*p*mw))+b.l*.22};
window.OPC={multi:true,fija:true,niebla:[260,620],
 toque:p=>{if(ARMA)return true;const i=cual(p),t=i<0?-1:PLANO[i].t;if(t==0||(t<0&&sel==null&&p.z>cP.f&&p.z<cP.f+9&&Math.abs(p.x-cP.x)<13))ir('padel');else if(t==4)ir(i);else ir(null);return true},
 encima:p=>{const i=cual(p),t=i<0?-1:PLANO[i].t;mira=ARMA?-1:t==0?0:t==4?1:-1;return ARMA?i>=0:t>=0},
 baja:p=>{if(!ARMA)return false;mov=cual(p);taller();if(mov<0)return false;ax=PLANO[mov].x-p.x;az=PLANO[mov].z-p.z;return true},mueve:p=>{PLANO[mov].x=lim(p.x+ax);PLANO[mov].z=lim(p.z+az);listo()},
 vista:M=>{const mo=M.ancho<=800,p=M.ancho/M.alto,t=Math.tan(17*Math.PI/180);
  if(ARMA)return{x:0,z:-2,y:0,az:0,el:1.499,d:Math.max(41/(t*.84),37/(t*p*.95)),oy:.05,rol:0};
  if(sel==null)return{x:cT.x,z:cT.z,az:.24,el:mo?.98:.74,d:entra(M,cT,.24,mo?.98:.74,mo?1.14:.86,mo?.58:.72),ox:mo?0:-.15,oy:mo?.15:.1,rol:.6,vel:2};
  if(sel=='padel')return{x:cP.x,z:cP.z+2,az:.3,el:mo?.95:.72,d:entra(M,cP,.3,mo?.95:.72,mo?1:.86,mo?.6:.76),oy:mo?.14:.1,rol:.7,vel:2};
  const m=M.MOD[PLANO[sel].t],q=PLANO[sel];return{x:q.x,z:q.z,az:rd(sel)+(q.x<0?.55:.75),el:.46,d:m.d*(mo?1.45/Math.max(.55,p*1.25):1.12),oy:mo?.16:.12,rol:.8,vel:2.1}},
 listo:M=>{const{T,E,G,mat,negro}=M;window.cTa=new T.Color();M.R.shadowMap.autoUpdate=false;M.sol.castShadow=false;/* Une las piezas del mismo material en una sola malla: mucho menos trabajo para el celular */
  const juntar=g=>{g.updateMatrixWorld(true);const inv=g.matrixWorld.clone().invert(),por=new Map();g.traverse(o=>{if(o.isMesh&&o.geometry.index&&!o.material.transparent)(por.get(o.material)||por.set(o.material,[]).get(o.material)).push(o)});
   for(const[mt,L]of por){if(L.length<2)continue;const p=[],n=[],u=[],ix=[];let k=0;for(const o of L){const q=o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld));p.push(...q.attributes.position.array);n.push(...q.attributes.normal.array);u.push(...q.attributes.uv.array);for(const i of q.index.array)ix.push(i+k);k+=q.attributes.position.count;o.parent.remove(o)}
    const q=new T.BufferGeometry();q.setAttribute('position',new T.Float32BufferAttribute(p,3));q.setAttribute('normal',new T.Float32BufferAttribute(n,3));q.setAttribute('uv',new T.Float32BufferAttribute(u,2));q.setIndex(ix);const o=new T.Mesh(q,mt);o.castShadow=L[0].castShadow;o.receiveShadow=true;g.add(o)}};
  for(const t of[0,4]){G[t].scale.y=1;juntar(G[t])}
  const cielo=E.children.find(o=>o.isHemisphereLight);window.cielo3=cielo;const movil=innerWidth<800;
  const piel=mat(0xb98a6a,.8),rop=[mat(0xf1f3f8,.8),mat(0x7587b2,.8)],pant=mat(0x10172b,.9),som=new T.MeshBasicMaterial({color:0,transparent:true,opacity:.42,depthWrite:false}),cu=new T.CapsuleGeometry(.27,.62,4,10),pi=new T.CapsuleGeometry(.2,.5,3,8),ca=new T.SphereGeometry(.19,14,10),so=new T.CircleGeometry(.5,18).rotateX(-Math.PI/2),pa=new T.CylinderGeometry(.19,.19,.04,16);
  const persona=(g,r,x,z,sent)=>{const o=new T.Group();const a=new T.Mesh(cu,r);a.position.y=sent?.95:1.1;const b=new T.Mesh(ca,piel);b.position.y=sent?1.6:1.78;o.add(a,b);if(!sent){const c=new T.Mesh(pi,pant);c.position.y=.45;const d=new T.Mesh(so,som);d.position.y=.03;const e=new T.Mesh(pa,negro);e.position.set(.5,1.15,0);e.rotation.x=Math.PI/2;o.add(c,d,e)}o.position.set(x,0,z);g.add(o);return o};
  const pintado=(n,w)=>{const c=document.createElement('canvas');c.width=1600;c.height=400;const x=c.getContext('2d'),tx=new T.CanvasTexture(c);tx.anisotropy=16;const o=new T.Mesh(new T.PlaneGeometry(w,w/4).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:tx,transparent:true,toneMapped:false,fog:false,depthWrite:false}));document.fonts.load('400 100px Outfit').then(()=>{let f=380;for(let q=0;q<2;q++){x.font=`400 ${f}px Outfit,Manrope,sans-serif`;x.letterSpacing=-f*.02+'px';if(!q)f=Math.min(380,f*1540/x.measureText(n).width)}x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.fillText(n,800,215);tx.needsUpdate=true;M.ver()});return o};
  letra=pintado('Pádel',25);E.add(letra);
  PLANO.forEach((q,i)=>{const g=new T.Group();E.add(g);grupos.push(g);if(q.t<0){const w=q.ancho,cuerpo=mat(0x1a1c24,.8),vid=new T.MeshBasicMaterial({color:0xffd3a0});M.caja(w,3.6,6,cuerpo,0,1.8,0,g);M.caja(w+2,.3,8.4,negro,0,3.7,1,g);for(let k=0;k<w/2.6-1;k++){const o=new T.Mesh(new T.PlaneGeometry(2,2.4),vid);o.position.set(-w/2+1.7+k*2.6,1.5,3.03);g.add(o)}for(let k=0;k<=w/6;k++)M.caja(.14,3.6,.14,negro,-w/2+k*6,1.8,5,g);const l=new T.PointLight(0xffb870,90,26,1.6);l.position.set(0,2,6);juntar(g);g.add(l);return}
   const m=M.MOD[q.t],e=G[q.t].clone(true);e.position.set(0,0,0);e.scale.y=1;e.visible=true;g.add(e);let brasa=null;e.traverse(o=>{if(o.isPointLight)brasa=o});
   const f=mat(m.c,.75);f.map=M.grano;M.caja(m.w+3.4,.06,m.l+3.4,mat(m.b,.9),0,-.05,0,g).castShadow=false;M.caja(m.w+.3,.08,m.l+.3,f,0,-.03,0,g).castShadow=false;
   const lm=new T.MeshStandardMaterial({color:m.junta?0x4b4d55:0xffffff,emissive:m.junta?0:0xffffff,emissiveIntensity:.15});for(const[a,b,c,d]of m.L){const w=Math.hypot(c-a,d-b),o=new T.Mesh(new T.BoxGeometry(w+.08,.012,m.junta?.04:.13),lm);o.position.set((a+c)/2,.02,(b+d)/2);o.rotation.y=-Math.atan2(d-b,c-a);g.add(o)}
   juntar(g);const l=new T.SpotLight(0xdfe8ff,0,0,Math.atan((m.l/2+4)/17),.45,0);l.position.set(4,17,3);l.castShadow=true;l.shadow.mapSize.set(movil?512:1024,movil?512:1024);l.shadow.bias=-.0008;l.shadow.normalBias=.03;g.add(l,l.target);
   const lamp=new T.MeshBasicMaterial({color:0});if(q.t==0)for(const s of[-1,1]){M.caja(.12,6.4,.12,negro,s*5.7,3.2,0,g);M.caja(.3,.22,1.5,negro,s*5.5,6.4,0,g);const o=new T.Mesh(new T.PlaneGeometry(.26,1.3).rotateX(Math.PI/2),lamp);o.position.set(s*5.5,6.27,0);g.add(o)}
   luces[i]={l,lamp,lm,f,brasa,on:0,m};
   if(q.t==0){/* un partido de dobles en cada cancha */const J=[[-2.3,6.2],[2.3,6.2],[-2.3,-6.2],[2.3,-6.2]].map(([x,z],k)=>{const o=persona(g,rop[k>1?1:0],x,z);o.userData={x,z};if(z<0)o.rotation.y=Math.PI;return o});const b=new T.Mesh(new T.SphereGeometry(.17,16,12),new T.MeshBasicMaterial({color:0xe4f03c}));g.add(b);juegos.push({J,b,t:i*.37,T:1.15+i*.09,a:[1.8,5.6],c:[-2,-5.4],l:1})}
   else{for(const[x,z,k]of[[-.55,0,0],[-.55,1.7,1],[1.75,-.6,1],[1.75,1.1,0],[1.75,2.6,1]])persona(g,rop[k],x,z,true);persona(g,rop[0],-2.9,-3.9);
    const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),r=x.createRadialGradient(32,32,2,32,32,32);r.addColorStop(0,'rgba(200,205,220,.5)');r.addColorStop(1,'rgba(200,205,220,0)');x.fillStyle=r;x.fillRect(0,0,64,64);const tx=new T.CanvasTexture(c);for(let k=0;k<7;k++){const o=new T.Sprite(new T.SpriteMaterial({map:tx,transparent:true,depthWrite:false}));o.userData.f=k/7;g.add(o);humo.push(o)}
    const n=pintado('Quincho',11);n.position.set(0,.03,m.l/2+3.4);g.add(n);carteles.push(n)}});
  const hoja=mat(0x1d3a22,.95),tr=mat(0x33241a);[[-33,-16],[-33,18],[-22,-14],[-21,20],[33,-16],[33,18],[22,-14],[21,20],[-30,30],[30,30],[-34,2],[34,1],[-17,32],[18,33]].forEach(([x,z],i)=>{const g=new T.Group();M.caja(.25,2.4,.25,tr,0,1.2,0,g);const o=new T.Mesh(new T.IcosahedronGeometry(1.6+i%3*.45,1),hoja);o.position.y=3.6;g.add(o);g.position.set(x,0,z);g.userData.m=2;E.add(g);extras.push(g)});
  const pb=new T.MeshBasicMaterial({color:0xffe2b8});for(let k=-27;k<=30;k+=6)for(const x of[-15.6,15.6]){const o=new T.Mesh(new T.SphereGeometry(.13,8,6),pb);o.position.set(x,.3,k);o.userData.m=.2;E.add(o);extras.push(o)}
  if(ARMA){const gr=new T.GridHelper(100,20,0x3a4a78,0x1d2744);gr.position.y=-.04;E.add(gr)}
  colocar();taller();Object.assign(M.C,{x:cT.x,z:cT.z,az:ARMA?0:.7,el:ARMA?1.49:1.15,d:ARMA?170:entra(M,cT,.3,.9,.7,.6)*1.35});requestAnimationFrame(()=>requestAnimationFrame(abrir))},
 cuadro:(dt,t)=>{tt+=dt;cielo3.intensity=ARMA?1.5:.7;letra.material.opacity+=((ARMA||sel!=null?0:1)-letra.material.opacity)*(1-Math.exp(-dt*5));carteles.forEach(o=>o.material.opacity+=((ARMA||sel!=null?0:1)-o.material.opacity)*(1-Math.exp(-dt*5)));
  PLANO.forEach((q,i)=>{const c=luces[i];if(!c)return;const pr=t>.3+i*.28,act=sel==null||ARMA||(sel=='padel'?q.t==0:q.t==4),mio=mira==(q.t==0?0:1),v=!pr?0:!act?.18:sel==null&&mira>=0?(mio?1.15:.32):1,ti=pr&&t<4&&c.on<.6&&!quieto?(Math.random()>.35?1:.3):1;c.on+=(v-c.on)*(1-Math.exp(-dt*6));c.l.intensity=c.on*ti*(c.m.junta?1.6:2.6);if(c.brasa)c.brasa.intensity=34*c.on;c.lamp.color.setScalar(.06+c.on*1.6);c.lm.emissiveIntensity=.05+c.on*.35;c.f.color.lerp(cTa.set(c.m.c).multiplyScalar(.4+.6*Math.min(1,c.on)),1-Math.exp(-dt*6))});
  for(const j of juegos){j.t+=dt/j.T;if(j.t>=1){j.t%=1;j.a=j.c;j.l=-j.l;j.c=[(Math.random()-.5)*7.4,(j.l>0?-1:1)*(4+Math.random()*4)]}const e=j.t;j.b.position.set(j.a[0]+(j.c[0]-j.a[0])*e,1.1+Math.sin(e*Math.PI)*2.1,j.a[1]+(j.c[1]-j.a[1])*e);
   const lado=Math.sign(j.c[1]),prox=j.J.filter(o=>Math.sign(o.userData.z)==lado).sort((a,b)=>Math.abs(a.userData.x-j.c[0])-Math.abs(b.userData.x-j.c[0]))[0];for(const o of j.J){const va=o==prox,X=va?j.c[0]-.45*Math.cos(o.rotation.y):o.userData.x,Z=va?j.c[1]+lado*.3:o.userData.z,k=1-Math.exp(-dt*(va?4.2:2));o.position.x+=(X-o.position.x)*k;o.position.z+=(Z-o.position.z)*k;o.position.y=Math.abs(Math.sin(tt*9+o.userData.x))*.05}}
  humo.forEach(o=>{const f=(o.userData.f+tt*.11)%1;o.position.set(-1.4+f*1.3,3.3+f*4.2,-5.1);o.scale.setScalar(.7+f*2.6);o.material.opacity=.34*(1-f)*Math.min(1,f*6)});
  if(sel!=null&&typeof sel=='number'){const q=PLANO[sel];extras.forEach(o=>{if(o.userData.m==2)o.children.forEach(a=>a.visible=(o.position.x-q.x)*Math.sin(M3.C.az)+(o.position.z-q.z)*Math.cos(M3.C.az)<0)})}else extras.forEach(o=>o.children.forEach(a=>a.visible=true));
  if(sucia-->0)M3.R.shadowMap.needsUpdate=true},
 despues:()=>marcas.forEach((b,i)=>{const q=PLANO[i],p=M3.pantalla(q.x,0,q.z);b.style.transform=`translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-50%)`})};
pintar()}

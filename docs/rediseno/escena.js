/* Motor 3D compartido. Cada página define window.OPC con su vista y sus gestos. */
window.alCambiar=()=>{};
/* Si no hay 3D (equipo viejo, sin WebGL o sin red) queda la foto de la cancha y todo lo demás sigue igual */
const sin3D=()=>{const h=$('#hero');h.classList.add('sin3d');(window.alCambiar=()=>h.style.setProperty('--foto',`url(img/${DEPORTES[S.s].id}.jpg)`))()};
(async()=>{const T=await import('https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js'),O=window.OPC;

const cv=$('#gl'),hero=$('#hero');
const R=new T.WebGLRenderer({canvas:cv,antialias:true});
R.setPixelRatio(Math.min(devicePixelRatio,innerWidth<800?1.5:2));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;
R.toneMapping=T.ACESFilmicToneMapping;
const E=new T.Scene();E.fog=new T.Fog(0x04060c,...(O.niebla||[130,320]));E.background=new T.Color(0x04060c);
const cam=new T.PerspectiveCamera(34,1,.1,300);
const caja=(w,h,d,m,x=0,y=0,z=0,p=E)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;p.add(o);return o};
const mat=(c,r=.7,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
/* Texturas dibujadas: grano del piso, red */
const lienzo=(n,f)=>{const c=document.createElement('canvas');c.width=c.height=n;f(c.getContext('2d'),n);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};
const grano=lienzo(256,(g,n)=>{g.fillStyle='#e4e4e4';g.fillRect(0,0,n,n);for(let i=0;i<9000;i++){const v=190+Math.random()*65|0;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(Math.random()*n,Math.random()*n,2,2)}});grano.repeat.set(7,7);
const redT=(rx,ry,a)=>{const t=lienzo(64,(g,n)=>{g.strokeStyle='#fff';g.lineWidth=a;g.strokeRect(0,0,n,n)});t.repeat.set(rx,ry);return t};
const redM=(rx,ry,c=0xffffff,a=7,o=.75)=>new T.MeshBasicMaterial({map:redT(rx,ry,a),alphaMap:redT(rx,ry,a),color:c,transparent:true,opacity:o,side:2,depthWrite:false});
const plano=(w,h,m,x,y,z,ry,p)=>{const o=new T.Mesh(new T.PlaneGeometry(w,h),m);o.position.set(x,y,z);o.rotation.y=ry;p.add(o);return o};
const negro=mat(0x15181f,.45,.6),blanco=mat(0xf2f4f8,.5),vidrio=new T.MeshStandardMaterial({color:0xa9c4ff,transparent:true,opacity:.13,roughness:.05,metalness:.3,side:2,depthWrite:false});
/* Suelo */
const suelo=new T.Mesh(new T.PlaneGeometry(400,400),mat(0x0d1017,.95));suelo.rotation.x=-Math.PI/2;suelo.position.y=-.06;suelo.receiveShadow=true;E.add(suelo);
const pisoM=new T.MeshStandardMaterial({color:0x2450c0,map:grano,roughness:.75}),borde=mat(0x1b2e5a,.9);
const piso=new T.Mesh(new T.BoxGeometry(1,.08,1),pisoM);piso.position.y=-.04;piso.receiveShadow=true;E.add(piso);
const vereda=new T.Mesh(new T.BoxGeometry(1,.06,1),borde);vereda.position.y=-.05;vereda.receiveShadow=true;E.add(vereda);
/* Líneas de cada deporte en metros: [x1,z1,x2,z2] */
const rect=(w,l)=>[[-w/2,-l/2,w/2,-l/2],[w/2,-l/2,w/2,l/2],[w/2,l/2,-w/2,l/2],[-w/2,l/2,-w/2,-l/2]];
const arco=(cx,cz,r,a,b,n)=>Array.from({length:n},(_,i)=>{const p=a+(b-a)*i/n,q=a+(b-a)*(i+1)/n;return[cx+r*Math.cos(p),cz+r*Math.sin(p),cx+r*Math.cos(q),cz+r*Math.sin(q)]});
const P=Math.PI,MOD=[
 {w:10,l:20,c:0x2450c0,b:0x1b2e5a,d:29,bola:.2,bc:0xe4f03c,L:[...rect(10,20),[-5,-6.95,5,-6.95],[-5,6.95,5,6.95],[0,-6.95,0,6.95]]},
 {w:18,l:32,c:0x2f7a35,b:0x173d1d,d:47,bola:.42,bc:0xffffff,L:[...rect(18,32),[-9,0,9,0],...arco(0,0,3,0,2*P,16),...arco(0,-16,5.5,0,P,10),...arco(0,16,5.5,P,2*P,10)]},
 {w:6,l:10,c:0x1f3fd0,b:0x10131c,d:18,bola:.2,bc:0xffffff,L:[...rect(6,10),[-3,-2.6,3,-2.6],[-3,2.6,3,2.6],[0,-5,0,-2.6],[0,2.6,0,5]]},
 {w:8,l:16,c:0xc9a877,b:0x8f744c,d:25,bola:.26,bc:0xffffff,L:rect(8,16),azul:1},
 {w:8,l:12,c:0x7d7f86,b:0x26401f,d:21,bola:0,bc:0,L:[...rect(8,12),[-8/6,-6,-8/6,6],[8/6,-6,8/6,6],[-4,-3,4,-3],[-4,0,4,0],[-4,3,4,3]],junta:1}];
const NL=42,lineaM=new T.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:.22,roughness:.6});
const lineas=Array.from({length:NL},()=>{const o=new T.Mesh(new T.BoxGeometry(1,.012,1),lineaM);o.receiveShadow=true;E.add(o);return o});
const seg=k=>{const L=MOD[k].L;return Array.from({length:NL},(_,i)=>L[i]||[...L[i%L.length]])};
let act=lineas.map(()=>[0,0,0,0]),desde=act.map(a=>[...a]),hacia=seg(0),tm=0;
/* Estructura de cada deporte, crece desde el piso */
const G=MOD.map(()=>{const g=new T.Group();g.scale.y=.001;g.visible=false;E.add(g);return g});
const poste=(g,x,z,h,r=.09)=>caja(r,h,r,negro,x,h/2,z,g);
const redJuego=(g,w,y0,y1,paso=.14)=>{plano(w,y1-y0,redM(w/paso,(y1-y0)/paso),0,(y0+y1)/2,0,0,g);caja(w,.07,.04,blanco,0,y1,0,g)};
{const g=G[0];redJuego(g,10,0,.9);
 for(const s of[-1,1]){plano(10,3,vidrio,0,1.5,s*10,0,g);plano(10,1,redM(60,6,0x8c96ad,8,.5),0,3.5,s*10,0,g);caja(10,.08,.08,negro,0,4,s*10,g);caja(10,.06,.06,negro,0,3,s*10,g);
  for(let x=-5;x<=5;x+=2)poste(g,x,s*10,4);
  for(const e of[-1,1]){plano(4,3,vidrio,s*5,1.5,e*8,P/2,g);plano(5.2,3,redM(31,18,0x8c96ad,8,.5),s*5,1.5,e*3.4,P/2,g);caja(.07,.07,9.2,negro,s*5,3,e*5.4,g);for(const z of[1,3.4,6,8])poste(g,s*5,e*z,3)}}}
{const g=G[1];for(const s of[-1,1]){const z=s*16;for(const x of[-1.7,1.7])caja(.12,2.2,.12,blanco,x,1.1,z,g);caja(3.5,.12,.12,blanco,0,2.2,z,g);plano(3.4,2.2,redM(20,13),0,1.1,z+s*1.1,0,g);for(const x of[-1.7,1.7])plano(1.1,2.2,redM(7,13),x,1.1,z+s*.55,P/2,g);
  plano(20,4,redM(70,14,0x8c96ad,7,.32),0,2,s*18,0,g);for(let x=-10;x<=10;x+=4)poste(g,x,s*18,4);caja(20,.08,.08,negro,0,4,s*18,g)}}
{const g=G[2];redJuego(g,6,0,1);for(const s of[-1,1]){plano(6,2.5,vidrio,0,1.25,s*5,0,g);caja(6,.08,.08,negro,0,2.5,s*5,g);for(let x=-3;x<=3;x+=2)poste(g,x,s*5,2.5,.1);
 for(const e of[-1,1]){plano(3.9,2.5,vidrio,s*3,1.25,e*3.05,P/2,g);caja(.08,.08,3.9,negro,s*3,2.5,e*3.05,g);for(const z of[1.1,3])poste(g,s*3,e*z,2.5,.1)}}}
{const g=G[3];redJuego(g,8.6,1.45,2.45,.16);const az=mat(0x1b2e5a,.6);for(const s of[-1,1]){caja(.16,2.6,.16,az,s*4.6,1.3,0,g);caja(.36,1.7,.36,az,s*4.6,.85,0,g)}}
const brasa=new T.PointLight(0xffa050,0,14,1.4),foco=new T.MeshBasicMaterial({color:0xffd9a0});
{const g=G[4],mad=mat(0x8a5a34,.6),cem=mat(0x6d7079,.9);for(const x of[-3.8,3.8])for(const z of[-5.6,0,5.6])poste(g,x,z,3,.18);
 caja(.16,.26,11.6,negro,-3.8,3.05,0,g);caja(.16,.26,11.6,negro,3.8,3.05,0,g);for(let i=0;i<22;i++)caja(7.9,.16,.07,mad,0,3.24,-5.6+i*.533,g);
 caja(1.3,.09,5.6,mad,.6,.78,1,g);for(const z of[-1.2,3.2])caja(1,.76,.09,negro,.6,.38,z,g);for(const s of[-1,1]){caja(.38,.07,5.2,mad,.6+s*1.15,.46,1,g);for(const z of[-1,3])caja(.3,.45,.07,negro,.6+s*1.15,.22,z,g)}
 caja(5.4,.95,.8,cem,-.6,.47,-5.1,g);caja(1.7,1.1,.75,negro,-1.4,1.95,-5.1,g);caja(.5,.8,.4,negro,-1.4,2.8,-5.1,g);caja(1.5,.06,.4,new T.MeshBasicMaterial({color:0xff7a30}),-1.4,.97,-4.95,g);
 for(const z of[-.6,1,2.6]){caja(.02,.9,.02,negro,.6,2.75,z,g);const o=new T.Mesh(new T.SphereGeometry(.16,16,12),foco);o.position.set(.6,2.25,z);g.add(o)}
 brasa.position.set(.6,2.1,1);g.add(brasa)}
/* Torres de luz */
const lampM=[0,1,2,3].map(()=>new T.MeshBasicMaterial({color:0x000000})),hazM=[0,1,2,3].map(()=>new T.MeshBasicMaterial({color:0x9db8ff,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,side:2,
 alphaMap:lienzo(64,(g,n)=>{const q=g.createLinearGradient(0,0,0,n);q.addColorStop(0,'#fff');q.addColorStop(.5,'#333');q.addColorStop(1,'#000');g.fillStyle=q;g.fillRect(0,0,n,n)})}));
const torres=lampM.map((m,i)=>{const g=new T.Group();caja(.16,9,.16,negro,0,4.5,0,g);const c=new T.Group();c.position.y=9;g.add(c);caja(1.5,.62,.16,negro,0,0,0,c);for(const x of[-.5,0,.5])for(const y of[-.14,.14]){const o=new T.Mesh(new T.PlaneGeometry(.4,.22),m);o.position.set(x,y,.1);c.add(o)}
 const h=new T.Mesh(new T.CylinderGeometry(.5,4.6,11,28,1,true),hazM[i]);h.geometry.translate(0,-5.5,0);h.rotation.x=-P/2;c.add(h);
 const s=new T.SpotLight(0xdfe8ff,0,0,.75,.6,0);s.position.y=9;g.add(s);s.target.position.set(0,0,0);E.add(s.target);if(i<2){s.castShadow=true;s.shadow.mapSize.set(1024,1024);s.shadow.bias=-.0006;s.shadow.normalBias=.03}
 E.add(g);return{g,c,s,on:0}});
const cielo=new T.HemisphereLight(0x8fa8e0,0x10131c,.3);E.add(cielo);
const sol=new T.DirectionalLight(0xffffff,0);sol.castShadow=true;sol.shadow.mapSize.set(innerWidth<800?1024:2048,innerWidth<800?1024:2048);Object.assign(sol.shadow.camera,{left:-22,right:22,top:22,bottom:-22,far:90});sol.shadow.bias=-.0006;sol.shadow.normalBias=.04;E.add(sol);
/* Pelota y anillos de pique */
const bola=new T.Mesh(new T.SphereGeometry(1,28,20),new T.MeshStandardMaterial({color:0xe4f03c,roughness:.6,emissive:0xe4f03c,emissiveIntensity:.25}));bola.castShadow=true;E.add(bola);
const vel=new T.Vector3();bola.position.set(0,3,-5);
const anillos=Array.from({length:5},()=>{const o=new T.Mesh(new T.RingGeometry(.86,1,48),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false}));o.rotation.x=-P/2;o.position.y=.02;o.t=9;E.add(o);return o});let na=0;
const tirar=(x,z,t)=>{const r=MOD[Math.max(0,S.s)].bola,b=bola.position;vel.set((x-b.x)/t,(r-b.y+4.9*t*t)/t,(z-b.z)/t)};
let piques=0,juega=false;
const pique=()=>{const a=anillos[na++%5];a.position.x=bola.position.x;a.position.z=bola.position.z;a.t=0;piques++;vel.y=Math.max(2.2,Math.abs(vel.y)*.62);
 if(M.plana){vel.multiplyScalar(.45);if(vel.y<.9)vel.set(0,0,0);return}if(piques>1||juega){const m=MOD[Math.max(0,S.s)],lado=bola.position.z>0?-1:1;juega=false;piques=0;setTimeout(()=>M.plana||tirar((Math.random()-.5)*m.w*.72,lado*m.l*(.18+Math.random()*.22),1.25),240)}};
/* Lo que cada diseño puede usar */
const v3=new T.Vector3();
const M=window.M3={T,E,R,cam,MOD,G,caja,mat,negro,bola,tirar,sol,grano,plana:false,get dia(){return DE},get hora(){return hora},get ancho(){return VW},get alto(){return VH},
 lineas:L=>{desde=act.map(a=>[...a]);hacia=Array.from({length:NL},(_,i)=>[...L[i%L.length]]);tm=0},girar:()=>azX=0,ver:()=>despertar(),
 pantalla:(x,y,z)=>{v3.set(x,y,z).project(cam);return[(v3.x+1)/2*VW,(1-v3.y)/2*VH]}};
if(O.multi)[piso,vereda,bola,...lineas,...anillos,...torres.map(t=>t.g)].forEach(o=>o.visible=false);
/* Estado animado */
let W=MOD[Math.max(0,S.s)].w,Lg=MOD[Math.max(0,S.s)].l,hora=S.h,az=.72,azX=0,mx=0,my=0,sx=0,sy=0,arr=null,t0=performance.now(),antes=t0,visible=true;
const cp=new T.Color(MOD[0].c),cb=new T.Color(MOD[0].b),cc=new T.Color(),noche=new T.Color(0x04060c),ocaso=new T.Color(0x241d42),dia=new T.Color(0x14305e);
let ultimo=S.s,ocupada=false;
window.alCambiar=()=>{if(ultimo!=S.s&&!O.multi){M.lineas(O.trazos&&O.trazos()||MOD[Math.max(0,S.s)].L);ultimo=S.s;const m=MOD[Math.max(0,S.s)];if(m.bola){bola.material.color.set(m.bc);bola.material.emissive.set(m.bc);bola.position.set(0,5,-m.l*.3);tirar(0,m.l*.25,1.3)}if(!O.fija)azX+=.35}despertar()};
let VW=1,VH=1;const medir=()=>{const w=hero.clientWidth,h=hero.clientHeight;R.setSize(w,h,false);cam.aspect=w/h;VW=w;VH=h;cam.updateProjectionMatrix()};
new ResizeObserver(()=>{medir();despertar()}).observe(hero);
const ray=new T.Raycaster(),pl=new T.Plane(new T.Vector3(0,1,0),0),pt=new T.Vector3();
const suelo3=e=>{const r=cv.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),cam);return ray.ray.intersectPlane(pl,pt)};
cv.onpointerdown=e=>{if(O.baja&&suelo3(e)&&O.baja(pt)){ocupada=true;cv.setPointerCapture(e.pointerId);return}arr={x:e.clientX,y:e.clientY,a:azX,m:0};cv.setPointerCapture(e.pointerId)};
cv.onpointermove=e=>{if(ocupada){if(suelo3(e))O.mueve(pt);return}if(!arr&&O.encima&&suelo3(e))cv.style.cursor=O.encima(pt)?'pointer':'grab';const r=cv.getBoundingClientRect();mx=(e.clientX-r.left)/r.width*2-1;my=(e.clientY-r.top)/r.height*2-1;if(arr){const d=e.clientX-arr.x;arr.m=Math.max(arr.m,Math.hypot(d,e.clientY-arr.y));if(arr.m>6)azX=arr.a-d*.006}despertar()};
cv.onpointercancel=()=>{arr=null;ocupada=false};
cv.onpointerup=e=>{if(ocupada){ocupada=false;return}if(arr&&arr.m<=6&&O.toque&&suelo3(e)&&O.toque(pt)){arr=null;return}if(arr&&arr.m<=6&&MOD[Math.max(0,S.s)].bola&&!O.multi){const r=cv.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),cam);if(ray.ray.intersectPlane(pl,pt)){const m=MOD[Math.max(0,S.s)];tirar(Math.max(-m.w/2,Math.min(m.w/2,pt.x)),Math.max(-m.l/2,Math.min(m.l/2,pt.z)),.75);juega=true;piques=0}}arr=null;const q=$('#pista');if(q)q.style.opacity=0};
setTimeout(()=>{const q=$('#pista');if(q)q.style.opacity=0},9000);
const ease=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2,sm=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)};
function paso(dt,seg0){
 const m=MOD[Math.max(0,S.s)],k=1-Math.exp(-dt*3.6);
 if(!O.multi)unaCancha(dt,m,k);luzDelCielo(dt);if(!O.multi)torresYpelota(dt,seg0,m,k);
 if(O.cuadro)O.cuadro(dt,seg0);camara(dt,seg0,m,k);if(O.despues)O.despues()}
function unaCancha(dt,m,k){
 W+=(m.w-W)*k;Lg+=(m.l-Lg)*k;piso.scale.set(W+.3,1,Lg+.3);vereda.scale.set(W+4,1,Lg+4);
 pisoM.color.copy(cp.lerp(cc.set(m.c),k));borde.color.copy(cb.lerp(cc.set(m.b),k));
 tm=Math.min(1,tm+dt/1.15);
 lineas.forEach((o,i)=>{const e=ease(Math.max(0,Math.min(1,tm*1.5-i/NL*.5))),a=act[i];for(let j=0;j<4;j++)a[j]=desde[i][j]+(hacia[i][j]-desde[i][j])*e;
  const dx=a[2]-a[0],dz=a[3]-a[1],l=Math.hypot(dx,dz);o.visible=l>.02;o.position.set((a[0]+a[2])/2,.008+Math.sin(e*P)*.9*(i%3+1)/3,(a[1]+a[3])/2);o.rotation.y=-Math.atan2(dz,dx);o.scale.set(l+.07,1,m.junta?.035:W>12?.12:.08)});
 lineaM.color.lerp(cc.set(m.azul?0x1b3f9a:m.junta?0x4b4d55:0xffffff),k);lineaM.emissive.copy(lineaM.color);cv.dataset.listo=1;
 G.forEach((g,i)=>{const q=i==S.s&&tm>.35&&!M.plana?1:.001;g.scale.y+=(q-g.scale.y)*(1-Math.exp(-dt*(q==1?5:11)));g.visible=g.scale.y>.01});
}
let DE=0;function luzDelCielo(dt){
 /* Hora: el sol baja y las torres se prenden de a una */
 hora+=(S.h-hora)*(1-Math.exp(-dt*3));const de=1-sm(16.5,20.6,hora),oc=sm(16.5,19.2,hora)*(1-sm(19.4,21,hora));DE=de;
 cc.copy(noche).lerp(dia,de).lerp(ocaso,oc*.75);E.background.copy(cc);E.fog.color.copy(cc);suelo.material.color.setRGB(.008+.002*de,.011+.012*de,.019+.05*de);
 sol.intensity=2.6*de+.9*oc;sol.color.setRGB(1,.96-.32*oc,.88-.5*oc);const an=(hora-12)/8*1.25;sol.position.set(Math.sin(an)*34,Math.max(5,Math.cos(an)*38),14);cielo.intensity=.28+1.2*de+.35*oc;
}
function torresYpelota(dt,seg0,m,k){const de=DE;
 torres.forEach((t,i)=>{const s=[[1,-1],[-1,1],[-1,-1],[1,1]][i],q=S.h>=19&&seg0>.5+i*.38?1:0;t.on+=(q-t.on)*(1-Math.exp(-dt*(q?9:5)));const tit=q&&t.on<.9?(Math.random()>.35?1:.25):1,v=t.on*tit;
  t.g.position.set(s[0]*(W/2+3.4),0,s[1]*(Lg/2+.5));t.c.lookAt(0,0,0);t.c.rotation.z=0;t.s.intensity=v*(m.junta?.8:1.75);/* la torre que queda delante de la cámara no se dibuja */const dl=O.sinTorres||M.plana||t.g.position.x*Math.sin(C.az)+t.g.position.z*Math.cos(C.az)>Lg*.3;t.g.children.forEach(o=>{if(!o.isLight)o.visible=!dl});lampM[i].color.setScalar(.05+v*2.5);hazM[i].opacity=v*.1*(1-de)});
 brasa.intensity=S.s==4?26*(1-de*.7):0;
 /* Pelota */
 const r=m.bola;bola.scale.setScalar(Math.max(.001,bola.scale.x+(r-bola.scale.x)*k));
 if(r&&!(M.plana&&!vel.lengthSq()&&bola.position.y<r+.05)){vel.y-=9.8*dt;bola.position.addScaledVector(vel,dt);bola.rotation.x+=vel.z*dt*2;if(bola.position.y<r&&vel.y<0){bola.position.y=r;pique()}
  if(Math.abs(bola.position.x)>m.w/2){vel.x*=-.8;bola.position.x=Math.sign(bola.position.x)*m.w/2}if(Math.abs(bola.position.z)>m.l/2){vel.z*=-.8;bola.position.z=Math.sign(bola.position.z)*m.l/2}}
 anillos.forEach(a=>{a.t+=dt;const q=Math.min(1,a.t/.7);a.scale.setScalar((.2+q*1.5)*(W>12?1.7:1));a.material.opacity=(1-q)*.9});
}
/* Cámara: cada diseño dice hacia dónde ir y acá se suaviza el viaje */
const C=M.C={az:.72,el:.44,d:MOD[Math.max(0,S.s)].d*1.7,x:0,y:.6,z:0,ox:0,oy:0};
const ajuste=()=>{const p=VW/VH;return p<.8?Math.min(1.75,.95/p):Math.max(1,1.55/p)};
function camara(dt,seg0,m,k){sx+=(mx-sx)*k;sy+=(my-sy)*k;const v={az:.72,el:.44,d:m.d*ajuste(),x:0,y:.6,z:0,ox:0,oy:.13,rol:1,...(O.vista?O.vista(M,m):{})};
 const q=1-Math.exp(-dt*(seg0<2.5?1.5:v.vel||2.6));for(const c in C)C[c]+=(v[c]+(c=='az'?azX*v.rol:0)-C[c])*q;
 cam.setViewOffset(VW,VH,C.ox*VW,C.oy*VH,VW,VH);const a=C.az+sx*.2*v.rol,el=Math.min(1.5,C.el+sy*.08*v.rol),d=C.d;
 cam.position.set(C.x+Math.sin(a)*Math.cos(el)*d,Math.sin(el)*d,C.z+Math.cos(a)*Math.cos(el)*d);cam.lookAt(C.x,C.y,C.z);cam.updateMatrixWorld()}
let pend=0;
function cuadro(t){pend=0;const dt=Math.min(.04,(t-antes)/1000);antes=t;paso(dt,(t-t0)/1000);R.render(E,cam);if(visible&&!quieto)pedir()}
const pedir=()=>{if(!pend)pend=requestAnimationFrame(cuadro)};
function despertar(){if(quieto){for(let i=0;i<90;i++)paso(.04,9);R.render(E,cam)}else pedir()}
new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(visible){antes=performance.now();pedir()}}).observe(hero);
bola.material.color.set(MOD[Math.max(0,S.s)].bc);bola.material.emissive.set(MOD[Math.max(0,S.s)].bc);cp.set(MOD[Math.max(0,S.s)].c);cb.set(MOD[Math.max(0,S.s)].b);medir();if(O.listo)O.listo(M);M.lineas(O.trazos&&O.trazos()||MOD[Math.max(0,S.s)].L);tm=1;act=hacia.map(a=>[...a]);if(O.nace&&!quieto){/* la cancha se arma desde cero: crece el piso, salen las líneas y sube la estructura */act=act.map(()=>[0,0,0,0]);desde=act.map(a=>[...a]);tm=-.45;W=.2;Lg=.2}tirar(0,MOD[Math.max(0,S.s)].l*.25,1.3);despertar();
})().catch(sin3D);

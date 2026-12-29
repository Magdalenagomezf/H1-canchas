/* Datos y piezas compartidas por los tres diseños */
const DEPORTES=[
 {id:'padel',n:'Pádel',precio:40000,d:'Cancha de pádel al aire libre'},
 {id:'futbol',n:'Fútbol 5',precio:80000,d:'Cinco contra cinco'},
 {id:'padbol',n:'Padbol',precio:30000,d:'Cancha para 4 personas'},
 {id:'voley',n:'Beach vóley',precio:80000,d:'Cancha de arena'},
 {id:'quincho',n:'Quincho',precio:40000,d:'Hasta 25 personas, con asador'}];
const HORAS=[12,13,14,15,16,17,18,19,20,21,22,23];
const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches;
const pesos=n=>'$'+n.toLocaleString('es-AR');
const DIAS=Array.from({length:14},(_,i)=>{const d=new Date();d.setDate(d.getDate()+i);
 return i==0?'Hoy':i==1?'Mañana':d.toLocaleDateString('es-AR',{weekday:'short',day:'numeric'}).replace('.','').replace(',','')});
/* Disponibilidad de muestra: en la página real viene del servidor */
const ocupado=(s,d,h)=>((s*7+d*5+h*11+(h%3)*s)%9)<3;
const S={s:0,d:0,h:21};
const libre=()=>{if(!ocupado(S.s,S.d,S.h))return;S.h=HORAS.filter(h=>!ocupado(S.s,S.d,h)).sort((a,b)=>Math.abs(a-S.h)-Math.abs(b-S.h))[0]};
const $=q=>document.querySelector(q);
document.querySelectorAll('[data-logo]').forEach(e=>e.innerHTML=`<img src="img/club-h1-icono.svg" alt="Club H1" width="60" height="60">`);
document.querySelectorAll('[data-pie]').forEach(e=>{e.className='pie';e.id='ubicacion';e.innerHTML=`<div><img src="img/club-h1-fondo-negro.svg" alt="Club H1, Fray M. Esquiú"></div>
<div><h3>Dónde estamos</h3><p>Fray Mamerto Esquiú, Catamarca</p></div><div><h3>Horarios</h3><p>Todos los días, de 12 a 24</p></div>
<p class="nota">Prototipo de diseño. Los horarios libres y ocupados son de muestra.</p>`});
function pintarDias(el,cb){el.className='dias';el.innerHTML=DIAS.map((d,i)=>`<button aria-pressed="${i==S.d}">${d}</button>`).join('');
 [...el.children].forEach((b,i)=>b.onclick=()=>{S.d=i;[...el.children].forEach((c,j)=>c.setAttribute('aria-pressed',i==j));cb()})}

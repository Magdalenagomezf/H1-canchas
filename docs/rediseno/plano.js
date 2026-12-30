/* PLANO DEL CLUB, en metros vistos desde arriba. x: izquierda(-) a derecha(+). z: fondo(-) a frente(+). giro en grados.
   t: 0 pádel, 4 quincho, -1 locales. Para sumar otra cancha se agrega un renglón. */
const PLANO_BASE=[
 /* Las canchas en una fila; cruzando el pasillo, los quinchos; desde la última cancha hacia la derecha, dos filas de locales enfrentadas */
 {id:'p1',t:0,n:'Cancha 1',x:-22.2,z:-14,giro:0},{id:'p2',t:0,n:'Cancha 2',x:-7.4,z:-14,giro:0},{id:'p3',t:0,n:'Cancha 3',x:7.4,z:-14,giro:0},{id:'p4',t:0,n:'Cancha 4',x:22.2,z:-14,giro:0},
 {id:'q1',t:4,n:'Quincho 1',x:-14.8,z:12,giro:0},{id:'q2',t:4,n:'Quincho 2',x:0,z:12,giro:0},
 {id:'l1',t:-1,n:'Locales',x:31.5,z:5.5,giro:0,ancho:30},{id:'l2',t:-1,n:'Locales',x:31.5,z:20,giro:180,ancho:30}];
let PLANO=PLANO_BASE.map(p=>({...p}));
try{const g=JSON.parse(localStorage.getItem('h1-plano-fila')||'[]');PLANO.forEach(p=>{const q=g.find(a=>a.id==p.id);if(q&&[q.x,q.z,q.giro].every(Number.isFinite))Object.assign(p,{x:q.x,z:q.z,giro:q.giro})})}catch(e){}
const guardarPlano=()=>{try{localStorage.setItem('h1-plano-fila',JSON.stringify(PLANO))}catch(e){}};

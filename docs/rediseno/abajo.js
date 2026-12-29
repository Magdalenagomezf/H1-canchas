/* Portada al bajar: secciones que aparecen al llegar y fotos del paseo que pasan solas */
{
const mira=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){e.target.classList.add('ver');mira.unobserve(e.target)}}),{threshold:.15});
document.querySelectorAll('main section').forEach(s=>mira.observe(s));

const caja=document.querySelector('.pasa'),fotos=[...caja.querySelectorAll('img')],tiempos=[...caja.querySelectorAll('.tiempos button')];
let i=0;
const ir=n=>{
  if(n==i)return;
  const sale=fotos[i],entra=fotos[n];
  entra.style.transition='none';entra.style.transform='translateX(100%)';void entra.offsetWidth;
  entra.style.transition='';entra.style.transform='none';sale.style.transform='translateX(-100%)';
  tiempos.forEach((b,k)=>b.setAttribute('aria-current',k==n));i=n;
};
tiempos.forEach((b,k)=>{b.onclick=()=>ir(k);b.firstElementChild.onanimationend=()=>ir((k+1)%fotos.length)});
/* Solo avanzan mientras se ven */
new IntersectionObserver(l=>caja.classList.toggle('vista',l[l.length-1].isIntersecting),{threshold:.3}).observe(caja);
}

/* Portada al bajar: secciones que aparecen al llegar y fotos del paseo que pasan solas */
{
const mira=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){e.target.classList.add('ver');mira.unobserve(e.target)}}),{threshold:.15});
document.querySelectorAll('main section').forEach(s=>mira.observe(s));

const marco=document.querySelector('.marco'),fotos=[...marco.querySelectorAll('img')];
let i=0,vista=false;
const pasar=()=>{
  /* Frenan fuera de la pantalla, con la pestaña oculta o con el mouse encima */
  if(!vista||document.hidden||marco.matches(':hover'))return;
  const sale=fotos[i],entra=fotos[i=(i+1)%fotos.length];
  entra.style.transition='none';entra.style.transform='translateX(100%)';void entra.offsetWidth;
  entra.style.transition='';entra.style.transform='none';sale.style.transform='translateX(-100%)';
};
new IntersectionObserver(l=>vista=l[l.length-1].isIntersecting,{threshold:.3}).observe(marco.parentElement);
if(!quieto)setInterval(pasar,4500);
}

function switcher(box,action){const btns=[...box.querySelectorAll('button')];function select(i){btns.forEach((b,n)=>b.setAttribute('aria-pressed',String(i===n)));action(i)}btns.forEach((b,i)=>b.onclick=()=>select(i));select(0)}
const study=document.querySelector('.study');switcher(study.querySelector('.choices'),i=>study.querySelectorAll('article').forEach((p,n)=>p.hidden=n!==i));

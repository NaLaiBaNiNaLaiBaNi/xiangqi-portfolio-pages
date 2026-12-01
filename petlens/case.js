'use strict';
const viewer=document.querySelector('#image-viewer');
document.querySelectorAll('[data-zoom]').forEach(button=>button.addEventListener('click',()=>{const img=viewer.querySelector('img');img.src=button.dataset.zoom;img.alt=button.querySelector('img').alt;viewer.showModal()}));
document.querySelector('#close-viewer').addEventListener('click',()=>viewer.close());
viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close()});
document.querySelectorAll('[data-game-scene]').forEach(button=>button.addEventListener('click',()=>{const breed=button.dataset.gameScene;if(!['ragdoll','samoyed'].includes(breed))return;const figure=document.querySelector('#breed-game-figure'),image=figure.querySelector('img'),zoom=figure.querySelector('[data-zoom]'),file='assets/adventure-'+breed+'-v2.png';image.src=file;image.alt=breed==='ragdoll'?'实际游戏画面：奶糖以布偶形象在草地中冒险':'实际游戏画面：云朵以萨摩耶形象在草地中冒险';zoom.dataset.zoom=file;document.querySelectorAll('[data-game-scene]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)))}));

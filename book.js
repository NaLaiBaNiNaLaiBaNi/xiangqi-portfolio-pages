const main=document.querySelector('main');
const pages=[...main.querySelectorAll(':scope > section')];
const names=['封面','个人介绍','三个切面','图文成雕','市场调研','用户反馈','摄影构思','无人机研究','企业实习','爪印 PetLens','屏幕之外'];
const ids=['cover','top','sage-page','work','work-report','feedback','photography','practice','internship','petlens','about'];
const pageTotal=String(pages.length).padStart(2,'0');
const lastPage = names.length - 1;
document.body.classList.add('reading');
const reader=document.createElement('div');reader.className='reader';document.body.append(reader);
reader.innerHTML=`
  <div class="reader-bar">
    <span>叶香琪<span class="reader-brand-detail">　/　作品集</span></span>
    <div class="reader-bar-actions">
      <span class="reader-music-volume-control">
        <input class="reader-music-volume" type="range" min="0" max="100" value="100" aria-label="背景音乐音量" aria-controls="record-track" title="背景音乐音量">
        <span class="reader-music-volume-note" aria-hidden="true"></span>
      </span>
      <button class="reader-music-toggle" type="button" aria-label="背景音乐《Magic Waltz》" aria-pressed="false" aria-controls="record-track" title="播放《Magic Waltz》" hidden>
        <span class="reader-music-toggle-note" aria-hidden="true">♪</span><span class="reader-music-label">播放</span>
      </button>
      <label><span class="reader-directory-label">目录　</span><select aria-label="跳转章节"></select></label>
    </div>
  </div>
  <div class="stage">
    <button class="cover" aria-label="翻开叶香琪的作品集《我与世界的接口》">
      <span class="window" aria-hidden="true">
        <img data-cover-src="cover-resting.webp" decoding="async" fetchpriority="high" alt="" width="720" height="960">
        <img class="portrait-greeting" data-cover-src="cover-greeting.webp" decoding="async" alt="" width="720" height="960">
      </span>
      <strong class="cover-title">我与世界的接口</strong>
      <span class="byline">叶香琪 · Xiangqi Ye</span>
      <small class="open-label">点击翻开</small>
    </button>
    <button class="cover-record-player" type="button" aria-label="《Magic Waltz》播放开关" aria-pressed="false" aria-controls="record-track" title="播放《Magic Waltz》" hidden>
      <span class="record-player-body" aria-hidden="true">
        <img class="record-player-case" data-cover-src="record-player-case.webp" decoding="async" width="587" height="660" alt="">
        <span class="record-player-disc">
          <img class="record-player-disc-image" data-cover-src="record-player-vinyl.webp" decoding="async" width="512" height="512" alt="">
        </span>
        <span class="record-player-spindle"></span>
        <span class="record-player-arm"></span>
        <span class="record-player-pivot"></span>
        <span class="record-player-notes"><span>♪</span><span>♫</span><span>♪</span></span>
      </span>
    </button>
  </div>
  <div class="controls"><button class="prev">上一页</button><output aria-live="polite"></output><button class="next">下一页</button></div>
  <audio id="record-track" src="magic-waltz.m4a" loop preload="none" hidden></audio>
`;
const stage=reader.querySelector('.stage'),cover=reader.querySelector('.cover'),select=reader.querySelector('select'),prev=reader.querySelector('.prev'),next=reader.querySelector('.next'),out=reader.querySelector('output');
const recordPlayer=stage.querySelector('.cover-record-player');

const chapterScripts = {
  "top": [
    "tunnel-photos.js?v=tunnel-thumbnails",
    "tunnel-renderer.js?v=layered-photo-textures",
    "tunnel.js?v=layered-photo-textures"
  ],
  "work": [
    "relief-orbit.js?v=compressed-relief",
    "work-stats.js?v=2"
  ],
  "feedback": [
    "work-stats.js?v=2",
    "feedback-cat.js?v=resting-pitch"
  ],
  "photography": [
    "photography-camera.js?v=guide",
    "photography.js?v=first-click"
  ],
  "practice": [
    "research-flight.js?v=visible-squirrel"
  ],
  "about": [
    "outside-pool.js?v=smooth-pool",
    "outside-duck.js?v=compact-ducks"
  ]
};
const startedScripts = new Set();
function activateChapter(index) {
  if (index === 0) {
    for (const image of stage.querySelectorAll("[data-cover-src]")) {
      image.src = image.dataset.coverSrc;
      image.removeAttribute("data-cover-src");
    }
  }
  for (const source of chapterScripts[ids[index]] ?? []) {
    if (startedScripts.has(source)) continue;
    startedScripts.add(source);
    const script = document.createElement("script");
    script.async = false;
    script.src = source;
    document.body.append(script);
  }
}

window.setTimeout(() => reader.classList.add('lamp-lit'), 1000);
reader.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || cover.hidden) return;

  const bounds = reader.getBoundingClientRect();
  const book = cover.getBoundingClientRect();
  reader.style.setProperty('--lamp-x', `${(event.clientX - bounds.left) / bounds.width * 100}%`);
  reader.style.setProperty('--lamp-y', `${(event.clientY - bounds.top) / bounds.height * 100}%`);

  const distanceX = Math.max(book.left - event.clientX, event.clientX - book.right, 0);
  const distanceY = Math.max(book.top - event.clientY, event.clientY - book.bottom, 0);
  const glowReach = Math.min(window.innerWidth, window.innerHeight) * 0.32;
  const coverLight = Math.max(0, 1 - Math.hypot(distanceX, distanceY) / glowReach);
  cover.style.setProperty('--cover-light', coverLight);
  cover.classList.toggle('beam-away', coverLight < 0.25);
}, { passive: true });

main.classList.add('folio');stage.append(main);

const resumeTrigger = document.querySelector('.resume-trigger');

const detailPages = new Map([...main.querySelectorAll('[data-book-detail]')].map(link => [link.dataset.bookDetail, link]));
const detailDialog = document.createElement('dialog');
detailDialog.className = 'reader-detail';
detailDialog.setAttribute('aria-label', '作品集详情');
detailDialog.innerHTML = `
  <div class="reader-detail-bar">
    <button type="button" class="reader-detail-back" autofocus>返回作品集</button>
    <button type="button" class="reader-music-toggle reader-detail-music-toggle" aria-label="背景音乐《Magic Waltz》" aria-pressed="false" aria-controls="record-track" title="播放《Magic Waltz》">
      <span class="reader-music-toggle-note" aria-hidden="true">♪</span><span class="reader-music-label">播放</span>
    </button>
  </div>
`;
reader.append(detailDialog);

const portfolioHome = new URL('./', location.href);
const portfolioIndex = new URL('index.html', portfolioHome);
let detailFrame;
let visibleDetail;
let closingDetail = false;

function isPlainClick(event) {
  return !event.defaultPrevented && event.button === 0
    && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

function closeDetail() {
  if (!detailDialog.open || closingDetail) return;
  if (history.state?.bookDetail === visibleDetail) {
    closingDetail = true;
    history.back();
  } else {
    const url = new URL(location.href);
    url.searchParams.delete('detail');
    history.replaceState(history.state, '', url);
    syncDetail();
  }
}

function syncDetail() {
  closingDetail = false;
  const key = new URL(location.href).searchParams.get('detail');
  const link = detailPages.get(key);
  if (!link) {
    detailFrame?.remove();
    detailFrame = undefined;
    visibleDetail = undefined;
    if (detailDialog.open) detailDialog.close();
    main.removeAttribute('data-detail-open');
    return;
  }
  if (visibleDetail === key) return;
  detailFrame?.remove();
  const frame = document.createElement('iframe');
  frame.name = 'portfolio-detail';
  frame.title = link.dataset.detailTitle;
  const frameUrl = new URL(link.href);
  frameUrl.searchParams.set('v', 'detail-return');
  frame.src = frameUrl;
  frame.addEventListener('load', () => {
    const detailDocument = frame.contentDocument;
    if (!detailDocument) return;
    detailDocument.addEventListener('click', event => {
      const anchor = event.target.closest('a[href]');
      if (!isPlainClick(event) || !anchor || anchor.target || anchor.hasAttribute('download')) return;
      const destination = new URL(anchor.href);
      if (destination.origin !== portfolioHome.origin) return;
      const toPortfolio = destination.pathname === portfolioHome.pathname || destination.pathname === portfolioIndex.pathname;
      if (toPortfolio && ids.includes(destination.hash.slice(1))) {
        event.preventDefault();
        closeDetail();
      } else if (anchor.getAttribute('href').startsWith('#')) {
        // Keep section jumps inside the detail page out of the book's history.
        event.preventDefault();
        detailDocument.defaultView.location.replace(anchor.href);
      }
    });
    detailDocument.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.defaultPrevented && !detailDocument.querySelector('dialog[open]')) closeDetail();
    });
  });
  detailFrame = frame;
  visibleDetail = key;
  main.setAttribute('data-detail-open', '');
  detailDialog.append(frame);
  if (!detailDialog.open) detailDialog.showModal();
}

function openDetail(link) {
  const key = link.dataset.bookDetail;
  const url = new URL(location.href);
  url.searchParams.set('detail', key);
  history.pushState({bookDetail:key}, '', url);
  syncDetail();
}

detailDialog.querySelector('.reader-detail-back').addEventListener('click', closeDetail);
detailDialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeDetail();
});
main.addEventListener('click', event => {
  const link = event.target.closest('[data-book-detail]');
  if (!link || link === resumeTrigger || !isPlainClick(event)) return;
  event.preventDefault();
  openDetail(link);
});

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const resumeHitArea = resumeTrigger.parentElement;

resumeHitArea.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || reduceMotion.matches) return;
  const rect = resumeHitArea.getBoundingClientRect();
  const offsetX = Math.max(-19, Math.min(19, (event.clientX - rect.left - rect.width / 2) * .36));
  const offsetY = Math.max(-11, Math.min(11, (event.clientY - rect.top - rect.height / 2) * .43));
  resumeTrigger.style.setProperty('--magnet-x', `${offsetX}px`);
  resumeTrigger.style.setProperty('--magnet-y', `${offsetY}px`);
});
resumeHitArea.addEventListener('pointerleave', () => {
  resumeTrigger.style.removeProperty('--magnet-x');
  resumeTrigger.style.removeProperty('--magnet-y');
});

let resumeOpening = false;
resumeTrigger.addEventListener('click', async event => {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  if (resumeOpening) return;

  resumeOpening = true;
  // Start the download during the click, before the preview navigation.
  const download = document.createElement('a');
  download.href = 'xiangqi-resume.pdf';
  download.download = '叶香琪简历(1).pdf';
  download.hidden = true;
  document.body.append(download);
  download.click();
  download.remove();

  if (!reduceMotion.matches) {
    const rebound = resumeTrigger.querySelector('.resume-button-face').animate(
      [{transform:'scale(.93) translateY(2px)'}, {transform:'scale(1.045)', offset:.57}, {transform:'scale(1)'}],
      {duration:280, easing:'ease-out'},
    );
    await rebound.finished.catch(() => {});
  }
  openDetail(resumeTrigger);
  resumeOpening = false;
});

names.forEach((name,i)=>select.add(new Option(name,i)));
pages.forEach((page,i)=>page.id=ids[i+1]);
function fromHash(){return Math.max(0,ids.indexOf(location.hash.slice(1)))}
let current=-1;
function show(n,animate=true){if(n===current||n<0||n>=names.length)return;
const old=current;
main.toggleAttribute('data-from-photography', ids[old] === 'photography');
current=n;stage.querySelector('.turn-leaf')?.remove();cover.hidden=n!==0;recordPlayer.hidden=cover.hidden;pages.forEach((p,i)=>{p.hidden=i+1!==n});main.hidden=n===0;if(n)pages[n-1].scrollTop=0;
activateChapter(n);select.value=n;prev.disabled=n===0;next.textContent=n===lastPage?'回到首页':n?'下一页':'翻开';out.textContent=n?String(n).padStart(2,'0')+' / '+pageTotal+'　'+names[n]:'封面';if(animate&&old>=0&&!matchMedia('(prefers-reduced-motion:reduce)').matches){const leaf=document.createElement('div');leaf.className='turn-leaf'+(n<old?' back':'');stage.append(leaf);const deg=n<old?174:-174;leaf.animate([{transform:'rotateY(0deg)',opacity:.96},{transform:'rotateY('+deg+'deg)',opacity:0}],{duration:560,easing:'cubic-bezier(.24,.65,.3,1)'}).onfinish=()=>leaf.remove()}}
function go(n){if(n<0||n>=names.length||n===current)return;history.pushState(null,'','#'+ids[n]);show(n)}
cover.onclick=()=>go(1);prev.onclick=()=>go(current-1);next.onclick=()=>go(current===lastPage?0:current+1);select.onchange=()=>go(Number(select.value));addEventListener('hashchange',()=>show(fromHash()));addEventListener('popstate',()=>show(fromHash()));
main.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(a){const i=ids.indexOf(a.hash.slice(1));if(i>=0){e.preventDefault();go(i)}}});

const pageContent = [
  'a', 'button', 'input', 'select', 'textarea', 'label', 'details', 'dialog', '[contenteditable]',
  'img', 'svg', 'figure', 'video', 'audio', 'iframe', '.profile-note', '.profile-danmaku',
  '.tunnel-card', '.placeholder', '.stat', '.line', '.cards article', '.frame-stage',
].join(', ');
let pagePress;
main.addEventListener('pointerdown', event => {
  pagePress = { page:current, x:event.clientX, y:event.clientY };
});
main.addEventListener('pointercancel', () => { pagePress = null; });

function isOverPageText(target, x, y) {
  const range = document.createRange();
  for (const node of target.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
    range.selectNodeContents(node);
    if ([...range.getClientRects()].some(rect => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom)) return true;
  }
  return false;
}

main.addEventListener('click', event => {
  const press = pagePress;
  pagePress = null;
  const page = pages[current - 1];
  const { target, clientX:x, clientY:y } = event;
  if (!page?.contains(target) || event.defaultPrevented || event.button !== 0 || !event.detail
      || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (press?.page !== current || Math.hypot(x - press.x, y - press.y) > 8) return;
  if (target.closest(pageContent) || isOverPageText(target, x, y)) return;
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && page.contains(selection.anchorNode)) return;
  const bounds = page.getBoundingClientRect();
  go(current + (x < bounds.left + bounds.width / 2 ? -1 : 1));
});

document.addEventListener('keydown',e=>{if(detailDialog.open||e.target.matches('input,select,textarea')||e.altKey||e.ctrlKey||e.metaKey)return;if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();go(current+(e.key==='ArrowRight'?1:-1))}});
let start;stage.addEventListener('touchstart',e=>{start=e.touches.length===1&&!e.target.closest('input,select,button,a,summary,.creation-model-canvas,.research-paper-pages,.shoot-experience')?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});stage.addEventListener('touchend',e=>{if(!start)return;const dx=e.changedTouches[0].clientX-start[0],dy=e.changedTouches[0].clientY-start[1];if(Math.abs(dx)>55&&Math.abs(dx)>1.6*Math.abs(dy))go(current+(dx<0?1:-1));start=null},{passive:true});show(fromHash(),false);
addEventListener('popstate', syncDetail);
syncDetail();

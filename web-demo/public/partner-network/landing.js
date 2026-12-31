const utPendingFrames=new WeakMap();function utCancel(el,key){const m=utPendingFrames.get(el);if(m&&m[key]){cancelAnimationFrame(m[key].id);delete m[key]}}function utFrame(el,key,e,fn){let m=utPendingFrames.get(el);if(!m){m={};utPendingFrames.set(el,m)}if(m[key]){m[key].event=e;return}const job={event:e,id:0};m[key]=job;job.id=requestAnimationFrame(()=>{delete m[key];if(!document.hidden)fn(job.event)})};

// public-navigation
const home = document.querySelector('.partner-public');
const menu = document.getElementById('public-navigation');
const toggle = document.querySelector('.public-menu-toggle');
function closeMenu() {
  menu.classList.remove('open');
  toggle.setAttribute('aria-expanded', 'false');
}
toggle.addEventListener('click', () => {
  toggle.setAttribute('aria-expanded', String(menu.classList.toggle('open')));
});
menu.addEventListener('click', event => {
  if (event.target.closest('a')) closeMenu();
});
if (location.hash === '#home') history.replaceState(null, '', '#tong-quan');
if (location.hash === '#register') location.replace('/dang-ky-to-chuc');
// Single selected item, with scroll-aware section state.
(()=>{const nav=document.querySelector('.public-nav');const links=[...document.querySelectorAll('#public-navigation a')];let lockUntil=0;const sections=['#tong-quan','#loi-ich','#quy-trinh','#co-hoi','#bai-viet','#faq','#danh-gia','#lien-he'];function active(hash){links.forEach(a=>{if(a.getAttribute('href')===hash){const v=hash==='#tong-quan'?'page':'location';if(a.getAttribute('aria-current')!==v)a.setAttribute('aria-current',v)}else if(a.hasAttribute('aria-current'))a.removeAttribute('aria-current')})}function syncHash(){const h=location.hash;lockUntil=Date.now()+1100;active(sections.includes(h)?h:'#tong-quan')}function measure(){if(!home.hidden)document.documentElement.style.setProperty('--nav-height',nav.offsetHeight+'px')}measure();if(window.ResizeObserver)new ResizeObserver(measure).observe(nav);window.addEventListener('resize',measure);links.forEach(a=>a.addEventListener('click',()=>{const h=a.getAttribute('href');if(h.startsWith('#')){lockUntil=Date.now()+1100;active(h);if(h===location.hash&&sections.includes(h)){const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';if(h==='#tong-quan')window.scrollTo({top:0,behavior});else document.querySelector(h).scrollIntoView({behavior})}}}));window.addEventListener('hashchange',()=>{syncHash();measure()});let queued=false;window.addEventListener('scroll',()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;if(home.hidden||Date.now()<lockUntil)return;const edge=nav.offsetHeight+100;let selected='#tong-quan';for(const h of sections.slice(1))if(document.querySelector(h).getBoundingClientRect().top<=edge)selected=h;if(window.scrollY>50&&window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-8)selected='#lien-he';active(selected)})},{passive:true});syncHash()})();



(()=>{const hero=document.querySelector('.public-illustration'); const reduce=matchMedia('(prefers-reduced-motion: reduce)');function sync(){hero.classList.toggle('cinematic-playing',!home.hidden&&!reduce.matches)}sync();addEventListener('hashchange',sync);reduce.addEventListener('change',sync);})();


;(()=>{const nav=document.querySelector('.public-nav');const update=()=>nav.classList.toggle('signature-scrolled',scrollY>12);addEventListener('scroll',update,{passive:true});update();if(matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches){document.querySelectorAll('.public-benefit').forEach(card=>card.addEventListener('pointermove',e=>utFrame(card,'spot',e,ev=>{const r=card.getBoundingClientRect();card.style.setProperty('--spot-x',`${ev.clientX-r.left}px`);card.style.setProperty('--spot-y',`${ev.clientY-r.top}px`)})));}const steps=document.querySelector('.public-steps');if('IntersectionObserver'in window){const obs=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){steps.classList.add('signature-visible');obs.disconnect()}},{threshold:.2});obs.observe(steps)}else steps.classList.add('signature-visible');})();

(()=>{if(!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const targets=[...document.querySelectorAll('.public-benefit,.public-steps li,.public-cta')];const io=new IntersectionObserver(entries=>{for(const e of entries){if(!e.isIntersecting)continue;const el=e.target;const i=[...el.parentElement.children].indexOf(el);el.animate([{opacity:0,translate:'0 12px'},{opacity:1,translate:'0 0'}],{duration:500,delay:Math.min(i,3)*75,easing:'cubic-bezier(.2,.7,.3,1)',fill:'backwards'});io.unobserve(el);}}, {threshold:.14});targets.forEach(t=>io.observe(t));})();

// Ultimate: one sliding active marker; no layout changes or extra menu links.
(()=>{const n=document.querySelector('#public-navigation');const marker=document.createElement('span');marker.className='ultimate-indicator';marker.setAttribute('aria-hidden','true');n.prepend(marker);const update=()=>{const a=n.querySelector('a[aria-current]');if(!a||!a.offsetWidth||home.hidden)return;marker.style.width=a.offsetWidth+'px';marker.style.height=a.offsetHeight+'px';marker.style.transform=`translate(${a.offsetLeft}px,${a.offsetTop}px)`;marker.classList.add('ready')};new MutationObserver(update).observe(n,{subtree:true,attributes:true,attributeFilter:['aria-current']});if(window.ResizeObserver)new ResizeObserver(update).observe(n);addEventListener('resize',update);addEventListener('hashchange',()=>requestAnimationFrame(update));update();})();
(()=>{document.querySelectorAll('.public-steps li').forEach((el,i)=>el.style.setProperty('--step-index',i));if(!matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches)return;document.querySelectorAll('.public-benefit').forEach(el=>{let frame=0;el.addEventListener('pointermove',e=>{if(frame)return;frame=requestAnimationFrame(()=>{frame=0;const r=el.getBoundingClientRect();el.style.setProperty('--tilt-x',`${(0.5-(e.clientY-r.top)/r.height)*7}deg`);el.style.setProperty('--tilt-y',`${((e.clientX-r.left)/r.width-.5)*7}deg`)})});el.addEventListener('pointerleave',()=>{cancelAnimationFrame(frame);frame=0;el.style.setProperty('--tilt-x','0deg');el.style.setProperty('--tilt-y','0deg')})});})();;

(()=>{const areas=[document.querySelector('.public-illustration'),document.querySelector('.registration-orbit')].filter(Boolean);const visible=new Map();function sync(){for(const el of areas){const pause=document.hidden||visible.get(el)===false||!!el.closest('[hidden]');el.classList.toggle('ultra-paused',pause);for(const svg of el.querySelectorAll('svg')){if(svg.pauseAnimations){if(pause||matchMedia('(prefers-reduced-motion:reduce)').matches)svg.pauseAnimations();else svg.unpauseAnimations()}}}}if('IntersectionObserver'in window){const io=new IntersectionObserver(es=>{for(const e of es)visible.set(e.target,e.isIntersecting);sync()});areas.forEach(x=>io.observe(x))}document.addEventListener('visibilitychange',sync);addEventListener('hashchange',()=>requestAnimationFrame(sync));const reg=document.querySelector('.registration-orbit');if(reg&&matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches){reg.addEventListener('pointermove',e=>{const r=reg.getBoundingClientRect();reg.style.setProperty('--rx',((.5-(e.clientY-r.top)/r.height)*5)+'deg');reg.style.setProperty('--ry',(((e.clientX-r.left)/r.width-.5)*5)+'deg')});reg.addEventListener('pointerleave',()=>{reg.style.setProperty('--rx','0deg');reg.style.setProperty('--ry','0deg')})}sync()})();;

// living-background-motion
document.querySelectorAll('.living-bg').forEach(bg=>{const root=bg.parentElement,cv=bg.querySelector('canvas'),ctx=cv.getContext('2d');if(!ctx)return;const reduced=matchMedia('(prefers-reduced-motion: reduce)');let w=0,h=0,frame=0,wake=0,last=0,mouse=null,points=[],scrollDirty=true;function resize(){const nw=innerWidth,nh=innerHeight;if(nw===w&&nh===h&&points.length)return;w=nw;h=nh;const d=Math.min(devicePixelRatio||1,1);cv.width=Math.round(w*d);cv.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);points=Array.from({length:w<760?22:48},(_,i)=>({x:((i*73+13)%997)/997*w,y:((i*137+9)%991)/991*h,vx:Math.sin(i*2.7)*.24,vy:Math.cos(i*1.8)*.24}));}function paint(dt){ctx.clearRect(0,0,w,h);for(let i=0;i<points.length;i++){const p=points[i];p.x=(p.x+p.vx*dt+w)%w;p.y=(p.y+p.vy*dt+h)%h;ctx.fillStyle=i%5===0?'#b99a6988':'#119c8377';ctx.beginPath();ctx.arc(p.x,p.y,i%5===0?2.4:1.7,0,Math.PI*2);ctx.fill();for(let j=i+1;j<points.length;j++){const q=points[j],dx=p.x-q.x,dy=p.y-q.y,d2=dx*dx+dy*dy;if(d2<14400){ctx.strokeStyle=`rgba(8,140,120,${.28*(1-Math.sqrt(d2)/120)})`;ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke()}}if(mouse&&!reduced.matches){const d=Math.hypot(p.x-mouse.x,p.y-mouse.y);if(d<160){ctx.strokeStyle=`rgba(8,140,120,${.55*(1-d/160)})`;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(mouse.x,mouse.y);ctx.stroke()}}}}function tick(t){frame=0;if(document.hidden||root.hidden||document.documentElement.classList.contains("ut-intro-running")||reduced.matches)return;if(scrollDirty){bg.style.setProperty('--living-scroll',Math.min(scrollY*.06,65)+'px');scrollDirty=false}if(t-last>=40){paint(Math.min((t-last)/16.67,3));last=t}wake=setTimeout(()=>{wake=0;frame=requestAnimationFrame(tick)},24)}function sync(){clearTimeout(wake);wake=0;cancelAnimationFrame(frame);frame=0;const stop=document.hidden||root.hidden||document.documentElement.classList.contains("ut-intro-running");bg.classList.toggle('paused',stop||reduced.matches);mouse=null;scrollDirty=true;if(!stop){resize();last=performance.now();paint(0);if(!reduced.matches)frame=requestAnimationFrame(tick)}}addEventListener('resize',sync,{passive:true});addEventListener('hashchange',sync);document.addEventListener('visibilitychange',sync);document.addEventListener("ut-intro-done",sync);reduced.addEventListener('change',sync);root.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')mouse={x:e.clientX,y:e.clientY}},{passive:true});root.addEventListener('pointerleave',()=>mouse=null);addEventListener('scroll',()=>{scrollDirty=true},{passive:true});sync()});;

(()=>{const w=document.querySelector('.hero-first-screen'),h=document.querySelector('.public-nav');if(!w||!h)return;function size(){const main=w.parentElement;const pad=parseFloat(getComputedStyle(main).paddingTop)||0;w.style.setProperty('--hero-screen-height',Math.max(0,window.innerHeight-h.getBoundingClientRect().height-pad)+'px');}size();window.addEventListener('resize',size,{passive:true});if(window.ResizeObserver)new ResizeObserver(size).observe(h);})();;

// hero-energy-border-init
(()=>{const frame=document.querySelector('.partner-public .hero-first-screen>.public-hero');if(!frame)return;const svg=frame.querySelector('.hero-energy-border');if(!svg)return;function fit(){const w=frame.clientWidth,h=frame.clientHeight;if(!w||!h)return;svg.setAttribute('viewBox',`0 0 ${w} ${h}`);const radius=Math.max(0,parseFloat(getComputedStyle(frame).borderTopLeftRadius)-3);svg.querySelectorAll('rect').forEach(r=>{r.setAttribute('x',3);r.setAttribute('y',3);r.setAttribute('width',Math.max(0,w-6));r.setAttribute('height',Math.max(0,h-6));r.setAttribute('rx',radius);});}fit();if('ResizeObserver'in window)new ResizeObserver(fit).observe(frame);else window.addEventListener('resize',fit);})();;

// bridora-logo-spin-fit
(()=>{const box=document.querySelector('.photo-ecosystem'),el=box.querySelector('.bridora-spin-anchor');function fit(){let W=box.clientWidth,H=box.clientHeight,k=Math.max(W/1672,H/941);Object.assign(el.style,{left:((W-1672*k)/2+759*k)+'px',top:((H-941*k)/2+497*k)+'px',width:(148*k)+'px',height:(151*k)+'px'})}new ResizeObserver(fit).observe(box);fit();})();;

// bridora-solid-mesh
(()=>{
const canvas=document.querySelector('.bridora-solid-u'), ctx=canvas.getContext('2d');
const path=new Path2D('M 12 6 H 49 Q 54 6 54 11 V 76 C 54 92 61 102 74 102 C 87 102 94 92 94 76 V 11 Q 94 6 99 6 H 136 Q 141 6 141 11 V 79 C 141 124 116 146 74 146 C 32 146 7 124 7 79 V 11 Q 7 6 12 6 Z');
const pts=[]; const add=(x,y)=>pts.push([x-74,y-75.5]);
const line=(x,y)=>add(x,y);const curve=(x1,y1,x2,y2,x3,y3)=>{let [x0,y0]=pts.at(-1);x0+=74;y0+=75.5;for(let i=1;i<=16;i++){let t=i/16,u=1-t;add(u*u*u*x0+3*u*u*t*x1+3*u*t*t*x2+t*t*t*x3,u*u*u*y0+3*u*u*t*y1+3*u*t*t*y2+t*t*t*y3)}};
add(12,6);line(49,6);curve(53,6,54,8,54,11);line(54,76);curve(54,92,61,102,74,102);curve(87,102,94,92,94,76);line(94,11);curve(94,8,95,6,99,6);line(136,6);curve(140,6,141,8,141,11);line(141,79);curve(141,124,116,146,74,146);curve(32,146,7,124,7,79);line(7,11);curve(7,8,8,6,12,6);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');let start=performance.now();
const area=canvas.closest('.public-illustration'), scene=canvas.closest('.cinematic-intro');
let frame=0, visible=true, w=0,h=0,lastDraw=0;
function measure(){w=canvas.clientWidth;h=canvas.clientHeight;sync();}
function active(){return !document.hidden && !document.documentElement.classList.contains('ut-intro-running') && visible && w>0 && h>0 && !area.closest('[hidden]');}
function sync(){if(frame)cancelAnimationFrame(frame);frame=0;if(active())frame=requestAnimationFrame(render);}
function render(now){frame=0;if(!active())return;
if(!reduced.matches && now-lastDraw<32){frame=requestAnimationFrame(render);return}lastDraw=now;const anim=scene.getAnimations().find(a=>a.animationName==='fixedScene18');const phase=anim&&typeof anim.currentTime==='number'?(anim.currentTime%18000)/18000:0;
if(w&&h&&(phase<.48||phase>=.97)){let d=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}ctx.setTransform(canvas.width/148,0,0,canvas.height/151,canvas.width/2,canvas.height/2);ctx.clearRect(-74,-75.5,148,151);let a=reduced.matches?0:(now-start)*Math.PI*2/8000,c=Math.cos(a),s=Math.sin(a),depth=8;
const pr=(p,z)=>[p[0]*c+z*s,p[1]];const faces=[];for(let i=0;i<pts.length-1;i++){let p=pts[i],q=pts[i+1];let dx=q[0]-p[0],dy=q[1]-p[1];let len=Math.hypot(dx,dy)||1;let light=.55+.30*Math.abs(dy/len)+.12*Math.cos(a);faces.push({poly:[pr(p,-depth),pr(q,-depth),pr(q,depth),pr(p,depth)],z:-(p[0]+q[0])*s/2,light})}faces.sort((a,b)=>a.z-b.z);for(const f of faces){let l=f.light;ctx.beginPath();f.poly.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=`rgb(${Math.round(17*l)},${Math.round(137*l)},${Math.round(113*l)})`;ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.8;ctx.fill();ctx.stroke()}
if(Math.abs(c)>.006){ctx.save();ctx.translate((c>=0?depth:-depth)*s,0);ctx.scale(Math.abs(c),1);ctx.translate(-74,-75.5);let g=ctx.createLinearGradient(8,8,135,130);g.addColorStop(0,'#a2d47f');g.addColorStop(.45,'#369e87');g.addColorStop(.74,'#006a65');g.addColorStop(1,'#034943');ctx.fillStyle=g;ctx.fill(path);ctx.lineWidth=1.2;ctx.strokeStyle='#d9fff0';ctx.stroke(path);ctx.restore()}}
if(!reduced.matches && active())frame=requestAnimationFrame(render);}
new ResizeObserver(measure).observe(canvas);
if('IntersectionObserver' in window)new IntersectionObserver(es=>{visible=es[0].isIntersecting;sync()}).observe(area);
addEventListener('hashchange',()=>requestAnimationFrame(measure));document.addEventListener('visibilitychange',sync);document.addEventListener('ut-intro-done',sync);reduced.addEventListener('change',sync);measure();
})();;

// final-motion-visibility
(()=>{const hero=document.querySelector('.public-hero');if(!hero||!('IntersectionObserver' in window))return;new IntersectionObserver(entries=>hero.classList.toggle('motion-offscreen',!entries[0].isIntersecting)).observe(hero);})();;

(()=>{const d=document.querySelector('.marketing-quick');if(!d)return;d.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{d.open=false}));document.addEventListener('click',e=>{if(!d.contains(e.target))d.open=false});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&d.open){d.open=false;d.querySelector('summary').focus()}});window.addEventListener('hashchange',()=>d.open=false)})();;

(()=>{const n=document.querySelector('#public-navigation'),b=document.querySelector('.public-menu-toggle'),path=b.querySelector('path');function close(focus=false){n.classList.remove('open');b.setAttribute('aria-expanded','false');if(focus)b.focus()}function sync(){const open=b.getAttribute('aria-expanded')==='true';path.setAttribute('d',open?'M6 6l12 12M18 6L6 18':'M4 6h16M4 12h16M4 18h16');b.setAttribute('aria-label',open?'Đóng menu điều hướng':'Mở menu điều hướng');n.inert=b.getClientRects().length>0&&!open}new MutationObserver(sync).observe(b,{attributes:true,attributeFilter:['aria-expanded']});addEventListener('resize',sync);sync();document.addEventListener('click',e=>{if(!n.contains(e.target)&&!b.contains(e.target))close()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&n.classList.contains('open'))close(true)});})();;

// bridora-premium-scroll-js
(()=>{const home=document.querySelector('.partner-public'),root=document.documentElement,btn=document.createElement('button');if(!home)return;btn.id='bridora-back-top';btn.type='button';btn.setAttribute('aria-label','Quay về đầu trang');btn.title='Quay về đầu trang';btn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5m-6 6 6-6 6 6"/></svg>';home.append(btn);let pending=false;function sync(){pending=false;const active=!home.hidden;root.classList.toggle('bridora-home-scroll',active);btn.classList.toggle('is-visible',active&&window.scrollY>320)}function schedule(){if(!pending){pending=true;requestAnimationFrame(sync)}}btn.addEventListener('click',()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));addEventListener('scroll',schedule,{passive:true});function invalidate(){schedule()}addEventListener('resize',invalidate,{passive:true});addEventListener('hashchange',invalidate);new MutationObserver(invalidate).observe(home,{attributes:true,attributeFilter:['hidden']});sync()})();;

// visible-scroll-rail-js
(()=>{const root=document.documentElement,home=document.querySelector('.partner-public');if(!home)return;const rail=document.createElement('div'),thumb=document.createElement('div');rail.id='ut-scroll-rail';thumb.id='ut-scroll-thumb';rail.append(thumb);document.body.append(rail);rail.tabIndex=0;rail.setAttribute('role','scrollbar');rail.setAttribute('aria-label','Cuộn trang tổng quan');rail.setAttribute('aria-orientation','vertical');rail.setAttribute('aria-valuemin','0');rail.setAttribute('aria-valuemax','100');let max=0,travel=0,grab=0,drag=false,queued=false;function place(){const nav=document.querySelector('.top-shell, .site-shell, .public-nav, .org-registration-header');const top=Math.max(window.innerWidth<=760?116:132,Math.round((nav?.getBoundingClientRect().height||0)+18));const bottom=window.innerWidth<=760?84:94;rail.style.top=top+'px';rail.style.bottom=bottom+'px';rail.style.right=(window.innerWidth<=760?6:10)+'px'}let geometryDirty=true;function update(){queued=false;if(geometryDirty){place();geometryDirty=false;}max=Math.max(0,root.scrollHeight-root.clientHeight);const on=!home.hidden&&max>1;root.classList.toggle('ut-visible-rail',on);if(!on)return;const h=rail.clientHeight,th=Math.min(h,Math.min(88,Math.max(54,h*root.clientHeight/root.scrollHeight)));travel=Math.max(0,h-th);thumb.style.height=th+'px';thumb.style.transform='translateY('+(travel*Math.min(1,Math.max(0,scrollY/max)))+'px)';rail.setAttribute('aria-valuenow',String(Math.round((max?scrollY/max:0)*100)))}function schedule(){if(!queued){queued=true;requestAnimationFrame(update)}}function jump(y){if(travel>0)window.scrollTo({top:Math.max(0,Math.min(max,(y-rail.getBoundingClientRect().top-grab)/travel*max)),behavior:'instant'})}rail.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();grab=e.target===thumb?e.clientY-thumb.getBoundingClientRect().top:thumb.offsetHeight/2;drag=true;rail.classList.add('dragging');rail.setPointerCapture(e.pointerId);jump(e.clientY)});rail.addEventListener('pointermove',e=>{if(drag)jump(e.clientY)});function stop(){drag=false;rail.classList.remove('dragging')}rail.addEventListener('pointerup',stop);rail.addEventListener('pointercancel',stop);rail.addEventListener('lostpointercapture',stop);rail.addEventListener('keydown',e=>{const a={ArrowDown:scrollY+60,ArrowUp:scrollY-60,PageDown:scrollY+innerHeight*.9,PageUp:scrollY-innerHeight*.9,Home:0,End:max};if(e.key in a){e.preventDefault();window.scrollTo({top:a[e.key],behavior:'instant'})}});addEventListener('scroll',schedule,{passive:true});function invalidate(){geometryDirty=true;schedule()}addEventListener('resize',invalidate,{passive:true});addEventListener('hashchange',invalidate);new MutationObserver(invalidate).observe(home,{attributes:true,attributeFilter:['hidden']});if('ResizeObserver'in window)new ResizeObserver(schedule).observe(home);update()})();;

// ut-clean-cycle
(()=>{const stage=document.getElementById('ut-clean-scenes');if(!stage)return;const layers=[...stage.querySelectorAll('.ut-orb-layer')], assets=[["/partner-network/image-17.webp", "/partner-network/image-18.webp", 0.8618421052631579, 0.1785334750265675, 0.05562200956937799], ["/partner-network/image-19.webp", "/partner-network/image-20.webp", 0.632177033492823, 0.5324123273113709, 0.06937799043062201]];const canvas=document.createElement('canvas');canvas.id='ut-journey-canvas';canvas.setAttribute('aria-hidden','true');stage.append(canvas);const ctx=canvas.getContext('2d');if(!ctx)return;const surface=getComputedStyle(stage).backgroundColor;const imgs=assets.map(a=>a.slice(0,2).map(src=>{const i=new Image();i.src=src;return i}));let elapsed=0,last=0,raf=0,visible=true,geometry=null,wake=0;const reduced=matchMedia('(prefers-reduced-motion: reduce)');function active(){return visible&&!document.documentElement.classList.contains("ut-intro-running")&&!document.hidden&&!stage.closest("[hidden]")&&!reduced.matches}function sync(){if(raf)cancelAnimationFrame(raf);clearTimeout(wake);wake=0;raf=0;last=0;if(active())raf=requestAnimationFrame(frame);else if(reduced.matches){stage.classList.remove("journey-active","show-second");elapsed=0}}function frame(now){raf=0;if(!active())return;if(!last)last=now;const dt=Math.max(0,now-last);last=now;if(document.hidden||stage.closest('[hidden]'))return;elapsed=(elapsed+dt)%36000;const second=elapsed>=18000,local=elapsed%18000,travel=local>=16000&&!reduced.matches&&imgs.every(a=>a.every(i=>i.complete&&i.naturalWidth));stage.classList.toggle('show-second',second);stage.classList.toggle('journey-active',travel);if(!travel){wake=setTimeout(()=>{wake=0;raf=requestAnimationFrame(frame)},Math.min(200,Math.max(16,16000-local)));return;}raf=requestAnimationFrame(frame);const W=stage.clientWidth,H=stage.clientHeight;if(!W||!H)return;const dpr=Math.min(devicePixelRatio||1,1.25);if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);const from=second?0:1,to=1-from;const q=(local-16000)/2000,e=q*q*(3-2*q);function geom(i){const im=imgs[i][0],contain=getComputedStyle(layers[i].querySelector('img')).objectFit==='contain',k=(contain?Math.min:Math.max)(W/im.width,H/im.height),w=im.width*k,h=im.height*k,x=contain?(W-w)/2:W-w,y=(H-h)/2,a=assets[i];return {x,y,w,h,cx:x+a[2]*w,cy:y+a[3]*h,r:a[4]*w}}if(!geometry||geometry.W!==W||geometry.H!==H)geometry={W,H,items:[geom(0),geom(1)]};const a=geometry.items[from],b=geometry.items[to];ctx.fillStyle=surface;ctx.fillRect(0,0,W,H);ctx.drawImage(imgs[from][0],a.x,a.y,a.w,a.h);ctx.globalAlpha=e;ctx.drawImage(imgs[to][0],b.x,b.y,b.w,b.h);ctx.globalAlpha=1;const x=a.cx+(b.cx-a.cx)*e,y=a.cy+(b.cy-a.cy)*e-Math.sin(Math.PI*e)*Math.min(45,H*.07),r=a.r+(b.r-a.r)*e;ctx.save();const bloom=Math.sin(Math.PI*q);if(bloom>0.02){const g=ctx.createRadialGradient(x,y,r*.7,x,y,r*2.0);g.addColorStop(0,'rgba(185,255,231,0)');g.addColorStop(.45,'rgba(185,255,231,'+(.18*bloom)+')');g.addColorStop(1,'rgba(185,255,231,0)');ctx.fillStyle=g;ctx.fillRect(x-r*2,y-r*2,r*4,r*4);const t0=Math.max(0,e-.24);const px=a.cx+(b.cx-a.cx)*t0,py=a.cy+(b.cy-a.cy)*t0-Math.sin(Math.PI*t0)*Math.min(45,H*.07);const grad=ctx.createLinearGradient(px,py,x,y);grad.addColorStop(0,'rgba(185,255,231,0)');grad.addColorStop(.75,'rgba(207,186,145,'+(.65*bloom)+')');grad.addColorStop(1,'rgba(255,253,247,'+(.95*bloom)+')');ctx.strokeStyle=grad;ctx.lineWidth=2.5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(px,py);for(let j=1;j<=12;j++){const t=t0+(e-t0)*j/12;ctx.lineTo(a.cx+(b.cx-a.cx)*t,a.cy+(b.cy-a.cy)*t-Math.sin(Math.PI*t)*Math.min(45,H*.07))}ctx.stroke()}ctx.restore();ctx.save();ctx.shadowColor='#b9ffe7';ctx.shadowBlur=14*Math.sin(Math.PI*q);ctx.strokeStyle='rgba(213,255,244,'+(.7*Math.sin(Math.PI*q))+')';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,r+3,0,Math.PI*2);ctx.stroke();ctx.restore();ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();ctx.drawImage(imgs[from][1],x-r,y-r,2*r,2*r);ctx.globalAlpha=e;ctx.drawImage(imgs[to][1],x-r,y-r,2*r,2*r);ctx.restore();window.utDrawSpinU(ctx,x,y,r,now); }if("IntersectionObserver" in window)new IntersectionObserver(es=>{visible=es[0].isIntersecting;sync()},{rootMargin:"80px"}).observe(stage);if("ResizeObserver" in window)new ResizeObserver(()=>{geometry=null}).observe(stage);document.addEventListener("visibilitychange",sync);document.addEventListener("ut-intro-done",sync);addEventListener("hashchange",sync);reduced.addEventListener("change",sync);sync()})();;

// ut-heartbeat-orb-js
(()=>{const scene=document.getElementById('ut-clean-scenes');if(!scene)return;const layers=[...scene.querySelectorAll('.ut-orb-layer')];const coords=[[560/650,65/366,37/650],[410/650,194/366,45/650]];function fit(){const W=scene.clientWidth,H=scene.clientHeight;if(!W||!H)return;layers.forEach((layer,i)=>{const img=layer.querySelector('img'),a=layer.querySelector('.ut-orb-anchor'),p=layer.querySelector('.ut-orb-pulse');if(!img.naturalWidth)return;const iw=img.naturalWidth,ih=img.naturalHeight,contain=getComputedStyle(img).objectFit==='contain',k=(contain?Math.min:Math.max)(W/iw,H/ih),w=iw*k,h=ih*k,x0=contain?(W-w)/2:W-w,y0=(H-h)/2,[cx,cy,r]=coords[i],x=cx*w,y=cy*h,d=2*r*w;Object.assign(a.style,{left:(x0+x)+'px',top:(y0+y)+'px',width:d+'px',height:d+'px'});Object.assign(p.style,{backgroundImage:'url("'+img.src+'")',backgroundSize:w+'px '+h+'px',backgroundPosition:(d/2-x)+'px '+(d/2-y)+'px'});});}layers.forEach(l=>l.querySelector('img').addEventListener('load',fit));if(window.ResizeObserver)new ResizeObserver(fit).observe(scene);window.addEventListener('resize',fit);fit();})();;

// ut-living-connection-js
(()=>{const stage=document.querySelector('#ut-clean-scenes');if(!stage)return;const ns='http://www.w3.org/2000/svg';const configs={front:{hub:[1041,493],nodes:[[821,291],[1294,363],[880,758]],edges:true},back:{hub:[1420,166],nodes:[[1251,68],[1526,255],[1374,331]],edges:false}};function el(tag,attrs){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))if(k==='style')e.style.animationDelay=v.slice('animation-delay:'.length);else e.setAttribute(k,v);return e}for(const layer of stage.querySelectorAll('.ut-orb-layer')){const img=layer.querySelector('img'),a=layer.querySelector('.ut-orb-anchor');if(!img||!a)continue;const c=configs[layer.classList.contains('ut-orb-front')?'front':'back'];for(const name of ['ut-orb-ring','ut-orb-reflect']){const e=document.createElement('div');e.className=name;a.append(e)}const svg=el('svg',{class:'ut-living-wire','aria-hidden':'true',viewBox:'0 0 1648 928',preserveAspectRatio:'xMaxYMid slice'});layer.append(svg);for(const [i,n] of c.nodes.entries()){svg.append(el('path',{class:'ut-energy-path',d:`M${c.hub.join(' ')} L${n.join(' ')}`,pathLength:'1',style:`animation-delay:${-i*.13}s`}));svg.append(el('circle',{class:'ut-energy-node',cx:n[0],cy:n[1],r:4,style:`animation-delay:${-i*.13}s`}))}if(c.edges){const [a,b,d]=c.nodes;svg.append(el('path',{class:'ut-energy-path reverse',d:`M${a.join(' ')} L${b.join(' ')} L${d.join(' ')} Z`,pathLength:'1'}))}function fit(){svg.setAttribute('preserveAspectRatio',getComputedStyle(img).objectFit==='contain'?'xMidYMid meet':'xMaxYMid slice')}fit();if(window.ResizeObserver)new ResizeObserver(fit).observe(stage);img.addEventListener('load',fit);}})();;

// portal-upgrade-js (supports live /api/v1/public-articles, horizontal carousel when > 3 items, and static fallback)
(()=>{const section=document.querySelector('.portal-news'),grid=section?.querySelector('.portal-news-grid'),filterBar=section?.querySelector('.portal-filters'),filters=[...(section?.querySelectorAll('[data-filter]')||[])],dialog=document.getElementById('portal-reader'),body=document.getElementById('portal-reader-body');if(!section||!grid||!dialog||!body)return;const catLabels={'hop-tac':'Hợp tác','dao-tao':'Đào tạo','sinh-vien':'Sinh viên'};let items=[],currentFilter='all',index=0,dragged=false;const controls=document.createElement('div');controls.className='portal-news-controls';const nav=document.createElement('div');nav.className='portal-carousel-nav';nav.hidden=true;nav.setAttribute('aria-label','Điều hướng bài viết');const prevBtn=document.createElement('button');prevBtn.type='button';prevBtn.className='portal-carousel-btn';prevBtn.setAttribute('aria-label','Cuộn sang trái');prevBtn.textContent='←';const nextBtn=document.createElement('button');nextBtn.type='button';nextBtn.className='portal-carousel-btn';nextBtn.setAttribute('aria-label','Cuộn sang phải');nextBtn.textContent='→';nav.append(prevBtn,nextBtn);if(filterBar&&filterBar.parentElement){filterBar.parentElement.insertBefore(controls,filterBar);controls.append(filterBar,nav)}function syncNav(){const isCar=grid.classList.contains('is-carousel');nav.hidden=!isCar;if(!isCar)return;prevBtn.disabled=grid.scrollLeft<=4;nextBtn.disabled=grid.scrollLeft+grid.clientWidth>=grid.scrollWidth-4}function scrollStep(dir){const card=grid.querySelector('.portal-article:not([hidden])');const step=card?card.getBoundingClientRect().width+18:360;grid.scrollBy({left:dir*step,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}prevBtn.addEventListener('click',()=>scrollStep(-1));nextBtn.addEventListener('click',()=>scrollStep(1));grid.addEventListener('scroll',syncNav,{passive:true});addEventListener('resize',syncNav,{passive:true});let dragStart=null;grid.addEventListener('pointerdown',e=>{if(!grid.classList.contains('is-carousel')||e.button!==0||e.pointerType!=='mouse')return;dragStart={x:e.clientX,left:grid.scrollLeft,moved:false};dragged=false});grid.addEventListener('pointermove',e=>{if(!dragStart)return;const dx=e.clientX-dragStart.x;if(!dragStart.moved&&Math.abs(dx)>6){dragStart.moved=true;dragged=true;grid.classList.add('is-dragging')}if(dragStart.moved)grid.scrollLeft=dragStart.left-dx});const endDrag=()=>{if(!dragStart)return;dragStart=null;grid.classList.remove('is-dragging');if(dragged)setTimeout(()=>{dragged=false},80)};grid.addEventListener('pointerup',endDrag);grid.addEventListener('pointerleave',endDrag);grid.addEventListener('pointercancel',endDrag);function applyFilter(f){currentFilter=f;filters.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.filter===f)));const cards=[...grid.querySelectorAll('.portal-article')];let visibleCount=0;cards.forEach(c=>{const hide=f!=='all'&&c.dataset.category!==f;c.hidden=hide;if(!hide)visibleCount++});const useCarousel=visibleCount>3;grid.classList.toggle('is-carousel',useCarousel);grid.classList.toggle('filtered',!useCarousel&&f!=='all');grid.scrollLeft=0;requestAnimationFrame(syncNav)}filters.forEach(b=>b.addEventListener('click',()=>applyFilter(b.dataset.filter||'all')));function renderReaderFromItem(item){const frag=document.createDocumentFragment();const h2=document.createElement('h2');h2.textContent=item.title;frag.append(h2);if(item.coverUrl){const img=document.createElement('img');img.className='portal-reader-photo';img.src=item.coverUrl;img.alt=item.title;img.decoding='async';img.loading='lazy';frag.append(img)}if(item.photoCredit){const credit=document.createElement('p');credit.className='portal-credit';credit.textContent=item.photoCredit;frag.append(credit)}String(item.content||'').split(/\n{2,}/).map(s=>s.trim()).filter(Boolean).forEach(text=>{const p=document.createElement('p');p.textContent=text;frag.append(p)});body.replaceChildren(frag)}function show(i){const cards=[...grid.querySelectorAll('.portal-article')];if(!cards.length)return;index=(i+cards.length)%cards.length;if(items.length&&items[index]){renderReaderFromItem(items[index])}else{const tpl=document.getElementById('portal-article-'+index);if(tpl)body.replaceChildren(tpl.content.cloneNode(true))}dialog.scrollTop=0;if(!dialog.open)dialog.showModal()}function bindCards(){grid.querySelectorAll('[data-read]').forEach(b=>b.addEventListener('click',()=>{if(!dragged)show(Number(b.dataset.read))}))}function renderLiveArticles(list){items=list;if(!list.length){const empty=document.createElement('div');empty.className='portal-news-empty';empty.textContent='Hiện chưa có bài viết nào được xuất bản.';grid.replaceChildren(empty);grid.classList.remove('is-carousel','filtered');syncNav();return}const frag=document.createDocumentFragment();list.forEach((a,idx)=>{const art=document.createElement('article');art.className='portal-article';art.dataset.category=a.category||'hop-tac';const photoBtn=document.createElement('button');photoBtn.type='button';photoBtn.className='portal-photo';photoBtn.dataset.read=String(idx);photoBtn.setAttribute('aria-label','Đọc: '+a.title);const img=document.createElement('img');img.src=a.coverUrl;img.alt=a.title;img.decoding='async';img.loading='lazy';photoBtn.append(img);const copy=document.createElement('div');copy.className='portal-article-copy';const small=document.createElement('small');small.textContent=catLabels[a.category]||a.category;const h3=document.createElement('h3');h3.textContent=a.title;const p=document.createElement('p');p.textContent=a.summary;const readBtn=document.createElement('button');readBtn.type='button';readBtn.className='portal-read';readBtn.dataset.read=String(idx);readBtn.append(document.createTextNode('Đọc bài viết '));const arrow=document.createElement('span');arrow.setAttribute('aria-hidden','true');arrow.textContent='↗';readBtn.append(arrow);copy.append(small,h3,p,readBtn);art.append(photoBtn,copy);frag.append(art)});grid.replaceChildren(frag);bindCards();applyFilter(currentFilter)}bindCards();applyFilter('all');document.getElementById('portal-close').onclick=()=>dialog.close();document.getElementById('portal-prev').onclick=()=>show(index-1);document.getElementById('portal-next').onclick=()=>show(index+1);dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});const articlesReady=fetch('/api/v1/public-articles',{cache:'no-store',headers:{Accept:'application/json'}}).then(r=>r.ok?r.json():null).then(data=>{if(Array.isArray(data))renderLiveArticles(data)}).catch(()=>{});
document.addEventListener('utbridora:read-article', async event => {
  const id = event.detail;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return;
  await articlesReady;
  const articleIndex = items.findIndex(item => item.id === id);
  if (articleIndex >= 0) { show(articleIndex); return; }
  try {
    const response = await fetch('/api/v1/public-articles/' + id, { cache: 'no-store' });
    if (!response.ok || dialog.open) return;
    const article = await response.json();
    if (dialog.open || article.id !== id) return;
    renderReaderFromItem(article);
    const navigation = [document.getElementById('portal-prev'), document.getElementById('portal-next')];
    navigation.forEach(button => { button.disabled = true; });
    dialog.addEventListener('close', () => navigation.forEach(button => { button.disabled = false; }), { once: true });
    dialog.scrollTop = 0;
    dialog.showModal();
  } catch { /* The published article list remains available. */ }
});
})();;

// faq-signature-interactions
(()=>{const root=document.getElementById('faq');if(!root)return;const items=[...root.querySelectorAll('.faq-signature-item')];function set(item,open){item.classList.toggle('is-open',open);item.querySelector('button').setAttribute('aria-expanded',String(open));item.querySelector('.faq-answer').inert=!open;}items.forEach(item=>item.querySelector('button').addEventListener('click',()=>{const open=!item.classList.contains('is-open');items.forEach(other=>set(other,other===item&&open));}));})();;

// ut-executive-interactions
(()=>{const sync=()=>document.body.classList.toggle('ut-scrolled',scrollY>12);addEventListener('scroll',sync,{passive:true});sync();if(matchMedia('(hover:hover) and (pointer:fine)').matches&&!matchMedia('(prefers-reduced-motion:reduce)').matches){document.querySelectorAll('.public-actions .public-button,.public-nav-actions .public-button-login,.public-cta .public-button,.org-registration-submit').forEach(b=>{b.addEventListener('pointermove',e=>utFrame(b,'magnetic',e,e=>{const r=b.getBoundingClientRect();b.style.setProperty('--ut-mx',Math.max(-3,Math.min(3,(e.clientX-r.left-r.width/2)*.025))+'px');b.style.setProperty('--ut-my',Math.max(-2,Math.min(2,(e.clientY-r.top-r.height/2)*.06))+'px')}));b.addEventListener('pointerleave',()=>{utCancel(b,'magnetic');b.style.removeProperty('--ut-mx');b.style.removeProperty('--ut-my')})})}})();;

// ut-silk-interactions
(()=>{if(matchMedia('(prefers-reduced-motion: reduce)').matches)return; if(matchMedia('(hover:hover) and (pointer:fine)').matches){document.querySelectorAll('.public-benefit,.portal-article,.portal-opp-grid article,.public-steps li').forEach(el=>{el.addEventListener('pointermove',e=>utFrame(el,'silk',e,e=>{const r=el.getBoundingClientRect();el.style.setProperty('--silk-x',(e.clientX-r.left)+'px');el.style.setProperty('--silk-y',(e.clientY-r.top)+'px');el.style.setProperty('--silk-alpha','.55')}));el.addEventListener('pointerleave',()=>{utCancel(el,'silk');el.style.setProperty('--silk-alpha','0')})})}document.querySelectorAll('.public-actions .public-button,.public-nav-actions .public-button-login,.public-cta .public-button,.org-registration-submit').forEach(el=>{el.addEventListener('pointerdown',e=>{const r=el.getBoundingClientRect(),d=Math.max(r.width,r.height)*2,n=document.createElement('span');n.className='silk-ripple';Object.assign(n.style,{width:d+'px',height:d+'px',left:e.clientX-r.left-d/2+'px',top:e.clientY-r.top-d/2+'px'});el.append(n);n.addEventListener('animationend',()=>n.remove(),{once:true});setTimeout(()=>n.remove(),700)})})})();;

// ut-final-performance-js
(()=>{const targets=[...document.querySelectorAll('.public-hero,.public-benefit,.public-steps,.portal-article,.portal-opp-grid article,#faq,.public-cta,.registration-orbit,.reg-secure-art')];const seen=new Map();function update(){for(const el of targets)el.classList.toggle('ut-motion-idle',document.hidden||!!el.closest('[hidden]')||seen.get(el)===false)}if('IntersectionObserver'in window){const io=new IntersectionObserver(entries=>{for(const e of entries)seen.set(e.target,e.isIntersecting);update()},{rootMargin:'100px'});targets.forEach(el=>io.observe(el))}document.addEventListener('visibilitychange',update);addEventListener('hashchange',update);update()})();;

// ut-banner-logo-spin-js
(()=>{const path='M2 2 H34 V70 Q34 87 50 87 Q66 87 66 70 V2 H98 V70 Q98 113 50 113 Q2 113 2 70 Z';for(const pulse of document.querySelectorAll('#ut-clean-scenes .ut-orb-pulse')){const wrap=document.createElement('div');wrap.className='ut-spin-u';const body=document.createElement('div');body.className='ut-spin-body';for(let z=-4;z<=4;z++){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 100 115');svg.style.transform=`translateZ(${z*.65}px)`;const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);body.append(svg)}wrap.append(body);pulse.append(wrap)}const shape=new Path2D(path);window.utDrawSpinU=(ctx,x,y,r,now)=>{const angle=now/5000*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle),w=r*.56,h=r*.64;ctx.save();ctx.translate(x,y-r*.16);for(let i=-4;i<=4;i++){ctx.save();ctx.translate(i*r*.014*s,0);ctx.scale(Math.abs(c)*w/100+.0001,h/115);ctx.translate(-50,-57.5);ctx.fillStyle=i===4?'#096c58':'#08745e';ctx.fill(shape);ctx.restore()}ctx.restore()};})();;

// ut-grand-crystal-init
(()=>{for(const a of document.querySelectorAll('#ut-clean-scenes .ut-orb-anchor')){for(const name of ['ut-grand-halo','ut-grand-wave','ut-grand-wave second','ut-grand-orbit']){const e=document.createElement('i');e.className=name;e.setAttribute('aria-hidden','true');a.append(e)}}for(const svg of document.querySelectorAll('#ut-clean-scenes .ut-living-wire')){[...svg.querySelectorAll('.ut-energy-node')].forEach((n,i)=>n.style.animationDelay=`${-i*1.2}s`)}})();;

// ut-process-visibility
(()=>{const el=document.getElementById('quy-trinh');if(!el)return;if('IntersectionObserver' in window){new IntersectionObserver(([e])=>el.classList.toggle('ut-process-paused',!e.isIntersecting),{threshold:0}).observe(el)}})();;

// ut-process-v2-js (hover/click/keyboard flip + example toggle)
(()=>{const sec=document.getElementById('quy-trinh');if(!sec)return;const slots=[...sec.querySelectorAll('.ut-flip-slot')],exToggle=document.getElementById('ut-proc-ex-toggle'),exClose=document.getElementById('ut-proc-ex-close'),exBox=document.getElementById('ut-proc-example');slots.forEach(slot=>{slot.addEventListener('mouseleave',()=>{slot.classList.remove('ut-flipped')});slot.addEventListener('click',()=>{slot.classList.toggle('ut-flipped')});slot.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();slot.classList.toggle('ut-flipped')}})});function setExample(open){if(!exBox||!exToggle)return;exBox.hidden=!open;exToggle.setAttribute('aria-expanded',String(open));const txt=open?'Đóng ví dụ hợp tác thực tập':'Xem ví dụ hợp tác thực tập';exToggle.setAttribute('aria-label',txt);exToggle.setAttribute('data-tooltip',txt)}if(exToggle){exToggle.addEventListener('click',()=>setExample(exBox.hidden))}if(exClose){exClose.addEventListener('click',()=>setExample(false))}})();;

// ut-role-cta-and-freelance-js
(()=>{
  const roles = {
    school: {
      desc: 'Đăng ký để nộp hồ sơ đại diện trường và tìm doanh nghiệp hợp tác.',
      ctaText: 'Đăng ký tổ chức',
      ctaHref: '/dang-ky-to-chuc',
      showCta: true,
      showStudentHelp: false
    },
    company: {
      desc: 'Đăng ký để giới thiệu doanh nghiệp và gửi nhu cầu thực tập.',
      ctaText: 'Đăng ký tổ chức',
      ctaHref: '/dang-ky-to-chuc',
      showCta: true,
      showStudentHelp: false
    },
    student: {
      desc: 'Mở thư mời từ trường để kích hoạt. Đã có tài khoản?',
      ctaText: 'Đăng nhập',
      ctaHref: '/dang-nhap',
      showCta: true,
      showStudentHelp: true
    }
  };
  const tabs = Array.from(document.querySelectorAll('.ut-role-tab'));
  const descEl = document.getElementById('ut-role-desc');
  const ctaEl = document.getElementById('ut-role-cta');
  const guideBtn = document.getElementById('ut-student-guide-btn');
  const guideBox = document.getElementById('ut-student-guide-box');
  const helpBtn = document.getElementById('ut-student-help-btn');
  const helpBox = document.getElementById('ut-student-help-box');
  function selectRole(key){
    const cfg = roles[key];
    if(!cfg) return;
    tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.role === key)));
    if(descEl) descEl.textContent = cfg.desc;
    if(ctaEl){
      ctaEl.hidden = !cfg.showCta;
      const label = ctaEl.querySelector('.ut-cta-label');
      if(label) label.textContent = cfg.ctaText;
      else ctaEl.textContent = cfg.ctaText;
      ctaEl.setAttribute('href', cfg.ctaHref);
    }
    if(guideBtn) guideBtn.hidden = !cfg.showStudentHelp;
    if(helpBtn) helpBtn.hidden = !cfg.showStudentHelp;
    if(!cfg.showStudentHelp){
      if(guideBox && guideBtn){ guideBox.hidden = true; guideBtn.setAttribute('aria-expanded', 'false'); }
      if(helpBox && helpBtn){ helpBox.hidden = true; helpBtn.setAttribute('aria-expanded', 'false'); }
    }
  }
  if(tabs.length){
    selectRole('school');
    tabs.forEach(t => t.addEventListener('click', () => selectRole(t.dataset.role)));
  }
  if(guideBtn && guideBox){
    guideBtn.addEventListener('click', () => {
      const next = guideBox.hidden;
      guideBox.hidden = !next;
      guideBtn.setAttribute('aria-expanded', String(next));
      if(next && helpBox && helpBtn){ helpBox.hidden = true; helpBtn.setAttribute('aria-expanded', 'false'); }
    });
  }
  if(helpBtn && helpBox){
    helpBtn.addEventListener('click', () => {
      const next = helpBox.hidden;
      helpBox.hidden = !next;
      helpBtn.setAttribute('aria-expanded', String(next));
      if(next && guideBox && guideBtn){ guideBox.hidden = true; guideBtn.setAttribute('aria-expanded', 'false'); }
    });
  }
  const fBtn = document.getElementById('ut-freelance-toggle');
  const fDetail = document.getElementById('ut-freelance-detail');
  const oppGrid = fBtn ? fBtn.closest('.portal-opp-grid') : null;
  if(fBtn && fDetail){
    fBtn.addEventListener('click', () => {
      const next = fDetail.hidden;
      fDetail.hidden = !next;
      if(oppGrid) oppGrid.classList.toggle('is-detail-open', next);
      fBtn.setAttribute('aria-expanded', String(next));
      fBtn.innerHTML = next
        ? 'Thu gọn quy trình <span aria-hidden="true">▴</span>'
        : 'Xem quy trình dự án <span aria-hidden="true">▾</span>';
    });
  }
})();;

// ut-internship-week-js
(()=>{
  const root = document.getElementById('mot-tuan-thuc-tap');
  if(!root) return;
  const arrowSvg = '<span class="ut-wf-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="m13 6 6 6-6 6"></path></svg></span>';
  const icons = {
    folderPlus: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 10v6"></path><path d="M9 13h6"></path><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"></path></svg>',
    userPlus: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><line x1="19" x2="19" y1="8" y2="14"></line><line x1="22" x2="16" y1="11" y2="11"></line></svg>',
    send: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"></path><path d="M22 2 11 13"></path></svg>',
    sparkles: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 4.6L5.5 9.5l4.6 1.9L12 16l1.9-4.6 4.6-1.9-4.6-1.9Z"></path></svg>',
    sliders: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="m16 11 2 2 4-4"></path></svg>',
    clipboardCheck: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"></rect><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><path d="m9 14 2 2 4-4"></path></svg>',
    inbox: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path></svg>',
    codeCheck: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"></path><polyline points="14 2 14 8 20 8"></polyline><path d="m9 15 2 2 4-4"></path></svg>',
    upload: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" x2="12" y1="3" y2="15"></line></svg>'
  };
  const data = {
    hr: {
      photo: '/partner-network/image-06.webp',
      photoAlt: 'Hướng dẫn thực hành và đào tạo thực tế tại doanh nghiệp',
      credit: 'Ảnh minh họa: hoạt động đào tạo và chuẩn bị nhóm thực tập tại doanh nghiệp',
      steps: [
        { label: 'Tạo nhóm thực tập', ico: icons.folderPlus },
        { label: 'Thêm sinh viên', ico: icons.userPlus },
        { label: 'Mời người hướng dẫn', ico: icons.send }
      ],
      previewTitle: 'Nhân sự doanh nghiệp · Chuẩn bị nhóm thực tập',
      outcome: 'Nhóm thực tập đã sẵn sàng và đã gửi lời mời đến người hướng dẫn.',
      previewHtml:
        '<div class="ut-wp-card"><div class="ut-wp-row"><strong>Nhóm Kiểm thử phần mềm – Đợt 1</strong><span class="ut-wp-tag">2 sinh viên</span></div><div class="ut-wp-sub">Tạo nhóm theo đợt tiếp nhận · Gắn mã SV-01 (QA), SV-02 (QA) đã xác nhận · Thông tin cá nhân được ẩn để bảo mật.</div></div>' +
        '<div class="ut-wp-card"><div class="ut-wp-row"><strong>Lời mời người hướng dẫn · Mentor A</strong><span class="ut-wp-tag warn">Chờ chấp nhận</span></div><div class="ut-wp-sub">Nhân sự doanh nghiệp (HR) gửi lời mời phụ trách hướng dẫn cho nhóm Kiểm thử phần mềm.</div></div>'
    },
    mentor: {
      photo: '/partner-network/image-04.webp',
      photoAlt: 'Hướng dẫn sinh viên trong chương trình học kỳ doanh nghiệp',
      credit: 'Ảnh minh họa: người hướng dẫn trao đổi và giao việc cho sinh viên',
      steps: [
        { label: 'Xem gợi ý công việc', ico: icons.sparkles },
        { label: 'Giao cho sinh viên', ico: icons.sliders },
        { label: 'Hướng dẫn & góp ý', ico: icons.clipboardCheck }
      ],
      previewTitle: 'Người hướng dẫn · Giao việc và theo dõi',
      outcome: 'Sinh viên đã nhận rõ công việc cần làm, thời hạn và tiêu chí đánh giá.',
      previewHtml:
        '<div class="ut-wp-card"><div class="ut-wp-row"><strong>Công việc: Kiểm thử đăng nhập</strong><span class="ut-wp-tag">Gợi ý AI (tham khảo)</span></div><div class="ut-wp-meta-grid"><div class="ut-wp-field"><strong>Người phụ trách</strong>SV-01 (có thể điều chỉnh)</div><div class="ut-wp-field"><strong>Hạn nộp</strong>Thứ 6 · 17:00</div></div><div class="ut-wp-sub">Bao gồm kiểm tra đăng nhập đúng, xử lý sai mật khẩu và khóa tạm thời.</div><span class="ut-wp-cta-sim">Người hướng dẫn xác nhận giao việc</span></div>'
    },
    student: {
      photo: '/partner-network/image-03.webp',
      photoAlt: 'Sinh viên thực tập và làm việc nhóm thực tế',
      credit: 'Ảnh minh họa: sinh viên thực hiện nhiệm vụ và tổng hợp kết quả thực tập',
      steps: [
        { label: 'Nhận công việc', ico: icons.inbox },
        { label: 'Thực hiện nhiệm vụ', ico: icons.codeCheck },
        { label: 'Nộp kết quả', ico: icons.upload }
      ],
      previewTitle: 'Sinh viên · Thực hiện và nộp kết quả',
      outcome: 'Hoàn thành công việc đúng hạn và được xác nhận đạt yêu cầu.',
      previewHtml:
        '<div class="ut-wp-card"><div class="ut-wp-row"><strong>Kiểm thử đăng nhập</strong><span class="ut-wp-tag">Đang thực hiện</span></div><div class="ut-wp-sub"><strong>Lịch sử nộp:</strong> Lần 1 (24/12) – Thiếu trường hợp sai mật khẩu · Lần 2 (26/12) – Đã bổ sung đầy đủ báo cáo.</div></div>' +
        '<div class="ut-wp-card"><div class="ut-wp-row"><strong>Góp ý của người hướng dẫn · Mentor A</strong><span class="ut-wp-tag">Đạt yêu cầu</span></div><div class="ut-wp-sub">Đã bổ sung đủ 5 trường hợp kiểm thử và ảnh chụp minh họa rõ ràng.</div></div>'
    }
  };
  const tabs = Array.from(root.querySelectorAll('.ut-week-tab'));
  const arrows = Array.from(root.querySelectorAll('.ut-week-arrow'));
  const photoBoxEl = root.querySelector('.ut-week-photo-box');
  const photoEl = document.getElementById('ut-week-photo');
  const creditEl = document.getElementById('ut-week-photo-credit');
  const previewEl = root.querySelector('.ut-week-preview');
  const miniStepsEl = document.getElementById('ut-week-mini-steps');
  const pTitleEl = document.getElementById('ut-week-preview-title');
  const outcomeEl = document.getElementById('ut-week-outcome-text');
  const pBodyEl = document.getElementById('ut-week-preview-body');
  const pBodyInnerEl = pBodyEl ? pBodyEl.querySelector('.ut-week-preview-inner') : null;
  const detailBtn = document.getElementById('ut-week-detail-toggle');
  const detailLabelEl = detailBtn ? detailBtn.querySelector('.ut-week-detail-label') : null;
  function triggerSwitchMotion(el){
    if(!el) return;
    el.classList.remove('is-switching');
    void el.offsetWidth;
    el.classList.add('is-switching');
  }
  function selectWeekRole(role){
    const cfg = data[role];
    if(!cfg) return;
    const activeIdx = tabs.findIndex(t => t.dataset.weekRole === role);
    tabs.forEach((t, i) => {
      t.setAttribute('aria-selected', String(i === activeIdx));
      t.classList.toggle('is-done', i < activeIdx);
    });
    arrows.forEach((a, i) => a.classList.toggle('is-done', i < activeIdx));
    if(photoEl){
      photoEl.src = cfg.photo;
      photoEl.alt = cfg.photoAlt;
      photoEl.dataset.weekRole = role;
    }
    if(creditEl) creditEl.textContent = cfg.credit || '';
    if(miniStepsEl){
      miniStepsEl.innerHTML = cfg.steps.map(st =>
        '<div class="ut-wf-node"><span class="ut-wf-ico">' + st.ico + '</span><span class="ut-wf-label">' + st.label + '</span></div>'
      ).join(arrowSvg);
    }
    if(pTitleEl) pTitleEl.textContent = cfg.previewTitle;
    if(outcomeEl) outcomeEl.textContent = cfg.outcome;
    if(pBodyInnerEl) pBodyInnerEl.innerHTML = cfg.previewHtml;
    triggerSwitchMotion(previewEl);
    triggerSwitchMotion(photoBoxEl);
  }
  tabs.forEach(t => t.addEventListener('click', () => selectWeekRole(t.dataset.weekRole)));
  if(detailBtn && pBodyEl){
    detailBtn.addEventListener('click', () => {
      const next = !pBodyEl.classList.contains('is-open');
      pBodyEl.classList.toggle('is-open', next);
      pBodyEl.setAttribute('aria-hidden', String(!next));
      detailBtn.setAttribute('aria-expanded', String(next));
      if(detailLabelEl) detailLabelEl.textContent = next ? 'Thu gọn chi tiết' : 'Xem cách hoạt động';
    });
  }
})();;

// ut-faq-popover-js
(()=>{
  const faqRoot = document.getElementById('faq');
  const popover = document.getElementById('faq-popover');
  if(!faqRoot || !popover) return;
  if(popover.parentElement !== document.body) document.body.appendChild(popover);
  const badgeEl = document.getElementById('faq-popover-badge');
  const titleEl = document.getElementById('faq-popover-title');
  const bodyEl = document.getElementById('faq-popover-body');
  const closeBtn = document.getElementById('faq-popover-close');
  let activeTrigger = null;
  const faqMap = {
    '1': { grp: 'Đăng ký & xác thực', q: 'Ai có thể đăng ký tổ chức?', a: 'Nhà trường và doanh nghiệp có thể đăng ký tổ chức để tham gia mạng lưới.' },
    '2': { grp: 'Đăng ký & xác thực', q: 'Đăng ký bằng cách nào?', a: 'Nhập email tổ chức tại trang đăng ký và thực hiện hướng dẫn xác thực.' },
    '3': { grp: 'Đăng ký & xác thực', q: 'Liên kết xác thực có hiệu lực bao lâu?', a: 'Liên kết dùng một lần, có hiệu lực trong 48 giờ.' },
    '4': { grp: 'Phân quyền & kết nối đối tác', q: 'Có được cấp quyền ngay sau khi xác thực email?', a: 'Không. Hồ sơ và minh chứng quyền đại diện cần được quản trị viên xét duyệt.' },
    '6': { grp: 'Phân quyền & kết nối đối tác', q: 'Vì sao đã kết nối nhưng vẫn cần xác minh theo trường?', a: 'Hai bên đã đồng ý trao đổi. Mỗi trường sẽ xét hồ sơ doanh nghiệp riêng trước khi nhận đề nghị hợp tác thực tập.' },
    '5': { grp: 'Sinh viên & thực tập', q: 'Sinh viên lấy tài khoản ở đâu?', a: 'Mở email mời từ nhà trường để kích hoạt tài khoản. Nếu chưa nhận được, hãy kiểm tra thư rác và liên hệ cán bộ trường.' },
    '7': { grp: 'Sinh viên & thực tập', q: 'Gửi nguyện vọng có nghĩa là đã được nhận chưa?', a: 'Nhà trường sẽ xem xét nguyện vọng. Bạn có thể theo dõi lời mời và phản hồi trong tài khoản sinh viên.' }
  };
  function closePopover(){
    popover.classList.remove('is-visible');
    popover.setAttribute('aria-hidden', 'true');
    if(activeTrigger){
      activeTrigger.classList.remove('is-active');
      activeTrigger = null;
    }
  }
  function positionPopover(btn){
    const rect = btn.getBoundingClientRect();
    const pw = Math.min(360, window.innerWidth - 32);
    popover.style.width = pw + 'px';
    const ph = popover.offsetHeight || 160;
    let left = rect.left;
    if(left + pw > window.innerWidth - 16) left = window.innerWidth - pw - 16;
    if(left < 16) left = 16;
    let top = rect.bottom + 8;
    if(top + ph > window.innerHeight - 16){
      top = Math.max(16, rect.top - ph - 8);
    }
    popover.style.left = Math.round(left) + 'px';
    popover.style.top = Math.round(top) + 'px';
  }
  function openPopover(btn, relId){
    const data = faqMap[String(relId)];
    if(!data) return;
    if(activeTrigger === btn && popover.classList.contains('is-visible')){
      closePopover();
      return;
    }
    if(activeTrigger) activeTrigger.classList.remove('is-active');
    activeTrigger = btn;
    btn.classList.add('is-active');
    badgeEl.textContent = data.grp;
    titleEl.textContent = data.q;
    bodyEl.textContent = data.a;
    popover.setAttribute('aria-hidden', 'false');
    popover.classList.add('is-visible');
    positionPopover(btn);
  }
  faqRoot.addEventListener('click', (e) => {
    if(e.target.closest('.faq-toggle')){ closePopover(); return; }
    const relBtn = e.target.closest('.faq-rel-btn');
    if(relBtn){
      e.stopPropagation();
      openPopover(relBtn, relBtn.dataset.relFaq);
    }
  });
  faqRoot.addEventListener('keydown', (e) => {
    if(e.key !== 'Enter' && e.key !== ' ') return;
    const relBtn = e.target.closest('.faq-rel-btn');
    if(relBtn){
      e.preventDefault();
      e.stopPropagation();
      openPopover(relBtn, relBtn.dataset.relFaq);
    }
  });
  if(closeBtn){
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closePopover();
    });
  }
  document.addEventListener('click', (e) => {
    if(!popover.classList.contains('is-visible')) return;
    if(popover.contains(e.target) || e.target.closest('.faq-rel-btn')) return;
    closePopover();
  });
  document.addEventListener('keydown', (e) => {
    if(e.key === 'Escape' && popover.classList.contains('is-visible')) closePopover();
  });
  window.addEventListener('scroll', () => {
    if(popover.classList.contains('is-visible') && activeTrigger) positionPopover(activeTrigger);
  }, { passive: true });
})();;

// ut-wave-ticker-keyboard-js & reader-arrow-keys
(()=>{
  const ticker = document.querySelector('.partner-public .marketing-strip.ut-wave-ticker');
  if(ticker){
    ticker.addEventListener('mouseenter', () => { ticker.classList.remove('ut-kb-resumed'); });
    ticker.addEventListener('mouseleave', () => { ticker.classList.remove('is-paused'); });
    ticker.addEventListener('focusout', () => { ticker.classList.remove('is-paused', 'ut-kb-resumed'); });
    ticker.addEventListener('keydown', e => {
      if(e.key === ' ' || e.key === 'Enter' || e.key === 'p' || e.key === 'P'){
        e.preventDefault();
        if(ticker.classList.contains('ut-kb-resumed')){
          ticker.classList.remove('ut-kb-resumed');
          ticker.classList.add('is-paused');
        }else{
          ticker.classList.remove('is-paused');
          ticker.classList.add('ut-kb-resumed');
        }
      }else if(e.key === 'Escape'){
        ticker.classList.remove('is-paused');
        ticker.classList.add('ut-kb-resumed');
        ticker.blur();
      }
    });
  }
  const reader = document.getElementById('portal-reader');
  if(reader){
    reader.addEventListener('keydown', e => {
      if(e.key === 'ArrowLeft') document.getElementById('portal-prev')?.click();
      if(e.key === 'ArrowRight') document.getElementById('portal-next')?.click();
    });
  }
})();;

// ut-crystal-chat-js
(() => {
  const root = document.getElementById('ut-chat');
  if (!root) return;
  const panel = document.getElementById('ut-chat-panel');
  const launch = document.getElementById('ut-chat-launch');
  const input = document.getElementById('ut-chat-input');
  const form = document.getElementById('ut-chat-form');
  const log = document.getElementById('ut-chat-log');
  const topics = document.getElementById('ut-chat-topics');
  const roles = [...root.querySelectorAll('[data-chat-role]')];
  const submit = form.querySelector('button[type=submit]');
  const linkTargets = new Set(['/dang-ky-to-chuc', '/dang-nhap', '/quen-mat-khau']);
  const sectionTargets = new Set(['#quy-trinh', '#bai-viet', '#faq', '#danh-gia', '#loi-ich']);
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const defaults = {
    GUEST: ['Quy trình hợp tác gồm mấy bước?', 'Tổ chức đăng ký như thế nào?', 'Có bài viết nào mới?'],
    SCHOOL: ['Nhà trường đăng ký như thế nào?', 'Quy trình hợp tác gồm mấy bước?', 'Mời sinh viên kích hoạt thế nào?'],
    ENTERPRISE: ['Doanh nghiệp đăng ký như thế nào?', 'Khi nào được kết nối đối tác?', 'Ai có thể xem hồ sơ đối tác?'],
    STUDENT: ['Sinh viên kích hoạt tài khoản thế nào?', 'Tìm cơ hội thực tập thế nào?', 'Có bài viết nào mới?'],
  };
  let audienceHint = 'GUEST';
  let history = [];
  let request;

  function toggle(open, restoreFocus = true) {
    panel.hidden = !open;
    launch.setAttribute('aria-expanded', String(open));
    launch.setAttribute('aria-label', open ? 'Đóng trợ lý UTBridora' : 'Mở trợ lý UTBridora');
    if (open) input.focus({ preventScroll: true });
    else if (restoreFocus) launch.focus({ preventScroll: true });
  }

  function scrollToSection(hash) {
    const section = document.getElementById(hash.slice(1));
    section?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    if (matchMedia('(max-width: 620px)').matches) toggle(false, false);
    return section;
  }

  function actionHandler(action) {
    const { type, target } = action;
    if (type === 'link' && linkTargets.has(target)) return () => location.assign(target);
    if (type === 'scroll' && sectionTargets.has(target)) return () => scrollToSection(target);
    if (type === 'article' && typeof target === 'string' && uuid.test(target)) return () => {
      scrollToSection('#bai-viet');
      document.dispatchEvent(new CustomEvent('utbridora:read-article', { detail: target }));
    };
    if (type === 'review' && target === 'open') return () => {
      scrollToSection('#danh-gia');
      document.getElementById('ur-open')?.click();
    };
    if (type === 'review' && typeof target === 'string' && /^star:[1-5]$/.test(target)) return () => {
      const section = scrollToSection('#danh-gia');
      section?.querySelector('[data-ur-audience="ALL"]')?.click();
      section?.querySelector('[data-ur-star="' + target.slice(-1) + '"]')?.click();
    };
    return null;
  }

  function button(label, handler) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.addEventListener('click', handler);
    return element;
  }

  function addMessage(content, role) {
    const row = document.createElement('div');
    row.className = 'uc-msg ' + (role === 'user' ? 'uc-user' : 'uc-bot');
    const text = document.createElement('div');
    text.textContent = content;
    row.append(text);
    log.append(row);
    const messages = [...log.querySelectorAll('.uc-msg')];
    messages.slice(0, Math.max(0, messages.length - 24)).forEach(old => old.remove());
    log.scrollTop = log.scrollHeight;
    return { row, text };
  }

  function suggestions(questions = defaults[audienceHint]) {
    const hasMessages = Boolean(log.querySelector('.uc-msg'));
    const limit = hasMessages ? 2 : 3;
    topics.classList.toggle('uc-topics-compact', hasMessages);
    topics.replaceChildren(...questions.slice(0, limit)
      .filter(question => typeof question === 'string' && question.trim() && question.length <= 100)
      .map(question => button(question, () => void ask(question))));
  }

  function setBusy(busy) {
    submit.disabled = busy;
    form.setAttribute('aria-busy', String(busy));
    topics.querySelectorAll('button').forEach(item => { item.disabled = busy; });
  }

  function fallback(question) {
    const query = question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    if (/quy trinh|hop tac|4 buoc/.test(query)) return {
      reply: 'Quy trình gồm 4 bước: đăng ký tài khoản, hoàn thiện hồ sơ tổ chức, xác minh rồi kết nối hợp tác.',
      actions: [{ label: 'Xem quy trình 4 bước', type: 'scroll', target: '#quy-trinh' }],
    };
    if (audienceHint === 'STUDENT') return {
      reply: 'Sinh viên kích hoạt tài khoản qua liên kết nhà trường gửi trong email. Bạn có thể đăng nhập sau khi kích hoạt.',
      actions: [{ label: 'Đăng nhập', type: 'link', target: '/dang-nhap' }, { label: 'Xem câu hỏi thường gặp', type: 'scroll', target: '#faq' }],
    };
    return {
      reply: 'Chưa kết nối được trợ lý. Bạn có thể xem quy trình hợp tác hoặc bắt đầu đăng ký tổ chức từ trang này.',
      actions: [{ label: 'Xem quy trình 4 bước', type: 'scroll', target: '#quy-trinh' }, { label: 'Đăng ký tổ chức', type: 'link', target: '/dang-ky-to-chuc' }],
    };
  }

  async function ask(question) {
    if (!question || question.length > 800 || request) return;
    const pending = new AbortController();
    request = pending;
    addMessage(question, 'user');
    const { row, text } = addMessage('Đang tìm câu trả lời…', 'assistant');
    setBusy(true);
    let answer;
    let remember = true;
    try {
      const csrfResponse = await fetch('/api/v1/auth/csrf', { cache: 'no-store', signal: pending.signal });
      if (!csrfResponse.ok) throw new Error();
      const { headerName, token } = await csrfResponse.json();
      const response = await fetch('/api/v1/public-assistant/chat', {
        method: 'POST',
        signal: pending.signal,
        headers: { 'Content-Type': 'application/json', [headerName]: token },
        body: JSON.stringify({ message: question, history: history.slice(-6), audienceHint }),
      });
      if (response.status === 429) {
        remember = false;
        answer = { reply: 'Bạn đã gửi nhiều câu hỏi. Vui lòng thử lại sau.' };
      } else {
        if (!response.ok) throw new Error();
        answer = await response.json();
        if (typeof answer?.reply !== 'string' || !answer.reply.trim()) throw new Error();
      }
    } catch {
      if (pending.signal.aborted) return;
      remember = false;
      answer = fallback(question);
    }
    if (pending.signal.aborted) return;
    request = undefined;
    text.textContent = answer.reply;
    const actions = document.createElement('div');
    actions.className = 'uc-actions';
    for (const action of Array.isArray(answer.actions) ? answer.actions.slice(0, 2) : []) {
      if (!action || typeof action.label !== 'string') continue;
      const execute = actionHandler(action);
      if (execute) actions.append(button(action.label, execute));
    }
    if (actions.childElementCount) row.append(actions);
    // Keep older bot bubbles clean: remove unrated feedback rows before adding the latest one.
    log.querySelectorAll('.uc-feedback:not([data-rated="1"])').forEach(oldFb => oldFb.remove());
    if (remember && answer.intent && answer.intent !== 'GREETING') {
      const fb = document.createElement('div');
      fb.className = 'uc-feedback';
      const alts = (Array.isArray(answer.alternatives) && answer.alternatives.length ? answer.alternatives : (Array.isArray(answer.suggestions) ? answer.suggestions : [])).slice(0, 3);
      const sendFb = async helpful => {
        fb.dataset.rated = '1';
        fb.replaceChildren();
        const note = document.createElement('span');
        note.className = 'uc-fb-note';
        note.textContent = helpful ? 'Cảm ơn phản hồi của bạn!' : 'Bạn thử chọn chủ đề gần nhất:';
        fb.append(note);
        if (!helpful && alts.length) {
          const altWrap = document.createElement('div');
          altWrap.className = 'uc-actions';
          alts.forEach(q => {
            if (typeof q === 'string' && q.trim()) altWrap.append(button(q, () => void ask(q)));
          });
          if (altWrap.childElementCount) fb.append(altWrap);
        }
        try {
          const csrfRes = await fetch('/api/v1/auth/csrf', { cache: 'no-store' });
          if (!csrfRes.ok) return;
          const { headerName, token } = await csrfRes.json();
          await fetch('/api/v1/public-assistant/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', [headerName]: token },
            body: JSON.stringify({ query: question, intent: answer.intent, confidence: answer.confidence ?? 0, helpful, currentScreen: 'partner-landing' }),
          });
        } catch {}
      };
      const label = document.createElement('span');
      label.className = 'uc-fb-note';
      label.textContent = 'Hữu ích?';
      const up = button('👍 Có', () => void sendFb(true));
      up.className = 'uc-fb-btn';
      const down = button('👎 Chưa đúng', () => void sendFb(false));
      down.className = 'uc-fb-btn';
      fb.append(label, up, down);
      row.append(fb);
    }
    if (remember) history = [...history, { role: 'user', content: question }, { role: 'assistant', content: answer.reply.slice(0, 1800) }].slice(-6);
    suggestions(Array.isArray(answer.suggestions) && answer.suggestions.length ? answer.suggestions : undefined);
    setBusy(false);
    log.scrollTop = log.scrollHeight;
  }

  launch.addEventListener('click', () => toggle(panel.hidden));
  root.querySelector('.uc-close').addEventListener('click', () => toggle(false));
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) toggle(false);
  });
  roles.forEach(role => role.addEventListener('click', () => {
    audienceHint = role.getAttribute('aria-pressed') === 'true' ? 'GUEST' : role.dataset.chatRole;
    roles.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.chatRole === audienceHint)));
    suggestions();
    setBusy(Boolean(request));
  }));
  root.querySelector('.uc-clear').addEventListener('click', () => {
    request?.abort();
    request = undefined;
    history = [];
    input.value = '';
    log.querySelectorAll('.uc-msg').forEach(row => row.remove());
    try { localStorage.removeItem('utbridora.chat.history.v2'); } catch { /* Storage can be disabled. */ }
    suggestions();
    setBusy(false);
    input.focus({ preventScroll: true });
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question || request) return;
    input.value = '';
    void ask(question);
  });
  suggestions();
})();

// ut-chat-drag-js
(()=>{const root=document.getElementById('ut-chat'),launch=document.getElementById('ut-chat-launch'),panel=document.getElementById('ut-chat-panel');if(!root||!launch||!panel)return;
const key='utbridora.chat.position.v1',pad=12;let pos=null,gesture=null,suppressUntil=0,raf=0,pending=null;
const clamp=(n,a,b)=>Math.min(Math.max(n,a),Math.max(a,b));
function bounds(){const v=window.visualViewport;return {x:v?v.offsetLeft:0,y:v?v.offsetTop:0,w:v?v.width:innerWidth,h:v?v.height:innerHeight};}
function layoutPanel(){if(panel.hidden)return;const b=bounds(),r=root.getBoundingClientRect(),w=Math.min(365,b.w-2*pad),above=r.top-b.y-pad-12,below=b.y+b.h-r.bottom-pad-12;let h=Math.min(520,Math.max(above,below));const side=h>=240; if(!side)h=Math.min(520,b.h-2*pad);panel.style.setProperty('--ut-panel-height',Math.max(100,h)+'px');panel.style.width=w+'px';const ph=panel.offsetHeight;panel.style.left=clamp(r.right-w,b.x+pad,b.x+b.w-w-pad)+'px';panel.style.top=clamp(side?(above>=below?r.top-ph-12:r.bottom+12):b.y+pad,b.y+pad,b.y+b.h-ph-pad)+'px';}
function place(x,y){const b=bounds();pos={x:clamp(x,b.x+pad,b.x+b.w-launch.offsetWidth-pad),y:clamp(y,b.y+pad,b.y+b.h-launch.offsetHeight-pad)};root.classList.add('ut-positioned');root.style.left=pos.x+'px';root.style.top=pos.y+'px';layoutPanel();}
function save(){if(!pos)return;const b=bounds();try{localStorage.setItem(key,JSON.stringify({x:(pos.x-b.x-pad)/Math.max(1,b.w-launch.offsetWidth-2*pad),y:(pos.y-b.y-pad)/Math.max(1,b.h-launch.offsetHeight-2*pad)}))}catch(e){}}
function restore(){try{const v=JSON.parse(localStorage.getItem(key));if(v&&Number.isFinite(v.x)&&Number.isFinite(v.y)){const b=bounds();place(b.x+pad+clamp(v.x,0,1)*Math.max(0,b.w-launch.offsetWidth-2*pad),b.y+pad+clamp(v.y,0,1)*Math.max(0,b.h-launch.offsetHeight-2*pad));return}}catch(e){}if(pos)place(pos.x,pos.y);}
launch.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;const r=root.getBoundingClientRect();gesture={id:e.pointerId,sx:e.clientX,sy:e.clientY,x:r.left,y:r.top,moved:false};launch.setPointerCapture(e.pointerId)});
launch.addEventListener('pointermove',e=>{if(!gesture||e.pointerId!==gesture.id)return;const dx=e.clientX-gesture.sx,dy=e.clientY-gesture.sy;if(!gesture.moved&&Math.hypot(dx,dy)<6)return;gesture.moved=true;root.classList.add('ut-dragging');pending=[gesture.x+dx,gesture.y+dy];if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(pending){place(...pending);pending=null}});});
function end(e){if(!gesture||e.pointerId!==gesture.id)return;if(gesture.moved){if(raf)cancelAnimationFrame(raf);raf=0;if(pending)place(...pending);pending=null;suppressUntil=performance.now()+450;save()}gesture=null;root.classList.remove('ut-dragging');if(launch.hasPointerCapture(e.pointerId))launch.releasePointerCapture(e.pointerId)}
launch.addEventListener('pointerup',end);launch.addEventListener('pointercancel',end);launch.addEventListener('lostpointercapture',end);launch.addEventListener('click',e=>{if(e.detail!==0&&performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();suppressUntil=0}},true);
new MutationObserver(()=>{if(!panel.hidden){if(!pos){const r=root.getBoundingClientRect();place(r.left,r.top)}else layoutPanel()}}).observe(panel,{attributes:true,attributeFilter:['hidden']});
addEventListener('resize',restore);addEventListener('hashchange',()=>{if(pos)place(pos.x,pos.y)});if(window.visualViewport){visualViewport.addEventListener('resize',restore);visualViewport.addEventListener('scroll',()=>{if(pos)place(pos.x,pos.y)})}restore();
})();;

// ut-submission-scheduler
(()=>{const root=document.documentElement;const targets=[...document.querySelectorAll('.public-hero,.public-benefits,.public-steps,.portal-opportunities,.portal-news,.portal-faq,#danh-gia,.public-cta,.registration-orbit,.reg-secure-art,.ut-wave-ticker')];if('IntersectionObserver'in window){const io=new IntersectionObserver(entries=>{for(const e of entries)e.target.classList.toggle('ut-perf-idle',!e.isIntersecting)},{rootMargin:'120px'});targets.forEach(el=>io.observe(el));}const sync=()=>root.classList.toggle('ut-tab-idle',document.hidden);document.addEventListener('visibilitychange',sync);sync();})();;

(()=>{const toast=document.getElementById('ut-final-toast');let timeout;function notify(t,k){if(!t)return;clearTimeout(timeout);toast.textContent=t;toast.dataset.kind=k;toast.hidden=false;timeout=setTimeout(()=>toast.hidden=true,3600)}for(const id of ['feedback','ur-status']){const el=document.getElementById(id);if(!el)continue;new MutationObserver(()=>{const t=el.textContent.trim();if(t)notify(t,el.classList.contains('error')||t.startsWith('Vui lòng')?'error':'info')}).observe(el,{childList:true,characterData:true,subtree:true})}addEventListener('hashchange',()=>{toast.hidden=true;clearTimeout(timeout)});for(const b of document.querySelectorAll('button[aria-label]'))if(!b.title)b.title=b.getAttribute('aria-label');})();;

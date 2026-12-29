const stage=document.querySelector('main'), buttons=[...document.querySelectorAll('nav button')]
const names=['flyover','orbit','solar'],language=document.querySelector('#lang')
let cn=navigator.language.startsWith('zh'),paused=matchMedia('(prefers-reduced-motion:reduce)').matches
let scene,index=0,t=0,last=0,frame=0,env={mx:.5,my:.5}
function labels(){
 const strings=cn?['环地飞行','晨昏线','太阳系',paused?'继续':'暂停']:['Flyover','Twilight','Solar',paused?'Play':'Pause']
 buttons.forEach((b,i)=>{b.textContent=strings[i];b.setAttribute('aria-pressed',i===index)})
 language.textContent=cn?'EN':'中文';document.documentElement.lang=cn?'zh-CN':'en'
}
function run(now){
 frame=0
 if(!last||now-last>=40){
  t+=last?Math.min(.1,(now-last)/1000):0
  last=now;scene.draw(t,env)
 }
 if(!document.hidden&&!paused)frame=requestAnimationFrame(run)
}
function start(){
 cancelAnimationFrame(frame);last=0
 env.w=Math.min(2048,stage.clientWidth);env.h=env.w/1.6
 run(performance.now());labels()
}
function jump(i){
 if(i===3)paused=!paused
 else{
  scene?.destroy();stage.replaceChildren();t=0;index=(i+3)%3
  scene=SkyScenes[names[index]](stage)
 }
 start()
}
buttons.forEach((b,i)=>b.onclick=()=>jump(i))
language.onclick=()=>{cn=!cn;labels()}
stage.onclick=()=>document.body.classList.toggle('hide')
window.onpointermove=e=>{env.mx=e.clientX/innerWidth;env.my=e.clientY/innerHeight}
window.onresize=start
document.onvisibilitychange=start
window.onkeydown=e=>{
 if(e.key==='ArrowRight')jump((index+1)%3)
 if(e.key==='ArrowLeft')jump(index-1)
 if(e.key==='Escape')document.body.classList.remove('hide')
}
function clock(){document.querySelector('time').textContent=new Date().toTimeString().slice(0,5)}
clock();setInterval(clock,10000)
if(location.protocol==='file:'){
 const loader=document.createElement('script')
 loader.onload=()=>jump(0)
 loader.onerror=()=>jump(0)
 loader.src='textures.js'
 document.body.append(loader)
}else jump(0)

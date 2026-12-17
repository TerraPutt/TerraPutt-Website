#!/usr/bin/env node
// node tools/preview.cjs  (requires jszip, e.g. npm install --no-save jszip)
// Previews and deployable files come from one snapshot. This does not edit the site.
const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');
const root = path.resolve(__dirname,'..');
const output = path.join(root,'dist/coastal');
const files = new Map();
function bytes(file) {
  if(!files.has(file)) files.set(file, fs.readFileSync(path.resolve(root,file)));
  return files.get(file);
}
const raw = file => bytes(file).toString('utf8').replaceAll('\r\n','\n');
const uri = file => {
  const mime={'.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'};
  return 'data:'+mime[path.extname(file)]+';base64,'+bytes(file).toString('base64');
};
const moduleUrl = text => 'data:text/javascript;base64,'+Buffer.from(text).toString('base64');

function check(source,...required) {
  for(const hook of required) if(!source.includes(hook)) throw Error('Missing preview hook: '+hook);
}
function save(name,data) {
  fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,name),data);
  console.log(name,Buffer.byteLength(data),'bytes');
}

const modules=['coast/putt.js','coast/sculpt.js','coast/height.js','coast/home.js','coast/water.js','coast/elements.js','coast/scene.js','coast/contours.js','coast/relief.js','ambience.js'];

// Share the photo and font payloads across CSS, JS, the main page and its form.
// Leave module imports in place so lazy imports work from a file: URL too.
function offline(read, encode=uri) {
  const assets={}, imports={};
  const asset=file=>{
    file=path.posix.normalize(file);
    assets[file]??=encode(file);
    return file;
  };
  function markup(file) {
    return read(file)
      .replace(/<link rel="(?:preload|apple-touch-icon|canonical)"[^>]*>/g,'')
      .replace(/<link rel="icon" href="\.\/favicon.ico"[^>]*>/g,'')
      .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,css)=>{
        const style=read(css).replace(/url\(['"]?([^)'"]+)['"]?\)/g,(_,name)=>
          'url("@@'+asset(path.posix.join(path.posix.dirname(css),name))+'@@")');
        return '<style>'+style+'</style>';
      })
      .replace(/(?<=["'])(?:\.\/)?(?:assets|coast)\/[\w/-]+\.(?:woff2|svg|webp)(?=["'])/g,
        name=>'@@'+asset(name)+'@@');
  }
  const form=markup('apply.html')
    .replaceAll('href="./"','href="#" onclick="parent.postMessage(&quot;closeForm&quot;,&quot;*&quot;);return false"')
    .replace(/<script>[\s\S]*?<\/script>/g,'<script>document.forms[0].onsubmit=e=>e.preventDefault()</script>')
    .replace('<button type="submit" class="submit">','<button type="submit" class="submit" disabled>')
    .replace('Submit application','Preview only')
    .replace('Pricing on application','Submissions disabled offline');
  check(form,'class="submit" disabled','closeForm','preventDefault()');
  const home=markup('index.html')
    .replaceAll('href="./apply.html"','href="#apply"')
    .replace('<script type="module" src="coast/home.js"></script>','');
  const [head,body]=home.split(/<\/head>\s*<body>/);
  check(body,'#apply');
  for(const file of modules) {
    const code=read(file)
      .replace(/["'](?:\.\.\/|\.\/)([\w-]+)\.js["']/g,"'tp-$1'")
      .replace(/["']((?:\.\/)?(?:coast|assets)\/[\w/-]+\.webp)["']/g,
        (_,name)=>'globalThis.tpImages['+JSON.stringify(asset(name))+']');
    imports['tp-'+path.basename(file,'.js')]=moduleUrl(code);
  }
  const embed=value=>JSON.stringify(value).replaceAll('<','\\u003c');
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="color-scheme" content="only light">',
    '<script type="importmap">'+embed({imports})+'</script></head><body>',
    '<script>',
    'globalThis.tpImages='+embed(assets)+';',
    'const expand=html=>html.replace(/@@([^@]+)@@/g,(_,file)=>tpImages[file]);',
    'document.head.insertAdjacentHTML("beforeend",expand('+embed(head.split('<head>')[1])+'));',
    'document.body.insertAdjacentHTML("afterbegin",expand('+embed(body.split('</body>')[0])+'));',
    'const app=document.createElement("iframe");app.title="Application preview";',
    'app.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:none;z-index:99;background:#f8f7ef";',
    'function show(){const open=location.hash==="#apply";',
    'if(open&&!app.isConnected){app.srcdoc=expand('+embed(form)+');document.body.append(app);app.focus()}',
    'else if(!open)app.remove();document.body.style.overflow=open?"hidden":""}',
    'addEventListener("hashchange",show);',
    'addEventListener("message",e=>{if(e.source===app.contentWindow&&e.data==="closeForm")location.hash="home"});',
    'show();</script><script type="module">import "tp-home";</script></body></html>'
  ].join('\n');
}

async function archive(read) {
  const zip=new JSZip();
  const media=['favicon.ico','coast/social.jpg',
    ...fs.readdirSync(path.join(root,'coast')).filter(f=>f.endsWith('.webp')).map(f=>'coast/'+f),
    ...fs.readdirSync(path.join(root,'assets/fonts')).map(f=>'assets/fonts/'+f),
    ...['alpine.webp','alpine-tall.webp','og-alpine.jpg','mark.svg','icon.svg','apple-touch-icon.png','dew.webp','oaks.webp'].map(f=>'assets/'+f)];
  for(const file of media) zip.file(file,bytes(file));
  for(const file of ['index.html','apply.html','base.css','coast/shore.css','coast/sculpt.css',...modules]) zip.file(file,read(file));
  zip.file('netlify.toml',raw('netlify.toml').replace(/# Netlify serves.*\n# remains.*\n/,''));
  const data=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:6}});
  await JSZip.loadAsync(data,{checkCRC32:true});
  return data;
}

// This standalone lab reuses the page renderers with synchronized viewpoints.
function comparison() {
  const app=`import {createScene} from 'scene';
  import {createRelief} from 'model';
  import {contours} from 'profiles';
  const $=s=>document.querySelector(s);
  const views=[...document.querySelectorAll('article')];
  const choose=$('select');
  let index=0, alpine=false, token=0;
  const sources=${JSON.stringify(['coast/coast-hd.webp','coast/alpine-hd.webp'].map(uri))};
  for(const [i,c] of contours.entries()) choose.add(new Option(c.name,i));
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const state=views.map((node,i)=>{
    const canvas=node.querySelector('.side');
    const label=node.querySelector('.height');
    return {node,canvas,label,original:!i,model:createRelief(canvas,0,!i)};
  });
  let progress=1,start=0,frame,clock=0,last=0;
  const contour=s=>({...contours[index],original:s.original});
  function redraw(){
    for(const s of state){
      s.scene?.draw(clock,progress,Number($('#lines').checked));
      const span=s.scene?.span();
      if(span!==undefined){
        const text=(span/.0254).toFixed(1)+' in';
        if(s.label.textContent!==text)s.label.textContent=text;
      }
    }
  }
  function tick(now){
    if(document.hidden || !state[0].scene)return;
    if(!last || now-last>=32 || progress<1){
      if(!reduced.matches && last) clock+=Math.min(.1,(now-last)/1000);
      if(progress<1)progress=Math.min(1,(now-start)/1350);
      redraw();
      last=now;
    }
    if(!reduced.matches || progress<1)frame=requestAnimationFrame(tick);
  }
  function resume(){
    cancelAnimationFrame(frame);
    last=0;
    frame=requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange',resume);
  reduced.addEventListener('change',()=>{if(reduced.matches) progress=1;resume()});
  function change(value) {
    index=(value+contours.length)%contours.length;
    choose.value=index;
    for(const s of state) {
      s.model(index);
      s.scene?.select(contour(s),progress);
    }
    start=performance.now();
    cancelAnimationFrame(frame);
    progress=reduced.matches?1:0;
    redraw();
    resume();
  }
  function fitPanels(){
    const ratio=Math.min(2,Math.max(1.35,devicePixelRatio))*1.36;
    for(const s of state) {
      const photo=s.node.querySelector('.photo');
      s.scene?.fit(photo.clientWidth*ratio,photo.clientHeight*ratio,2800000);
    }
  }
  window.addEventListener('resize',()=>{fitPanels();redraw();});
  async function mount(){
    const id=++token;
    const img=new Image();
    img.src=sources[+alpine];
    await img.decode();
    if(id!==token)return;
    for(const s of state){
      s.scene?.destroy();
      s.scene=createScene(s.node.querySelector('.photo'),img,alpine?'alpine':'coast',contour(s));
    }
    progress=1;
    fitPanels();
    redraw();
    resume();
    if(!state[0].scene) {
      document.body.classList.add('noGL');
      $('#note').textContent='WebGL is unavailable. The drawings below compare the two profiles.';
      for(const s of state)s.label.textContent=s.original?'Original':'4 in max';
    }
    document.body.classList.add('ready');
  }
  $('#lines').onchange=redraw;
  $('#place').onchange=()=>{alpine=$('#place').checked;mount()};
  choose.onchange=()=>change(+choose.value);
  $('#prev').onclick=()=>change(index-1);
  $('#next').onclick=()=>change(index+1);
  for(const s of state){
   const other=state.find(v=>v!==s);
   let prev;
   s.canvas.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0)prev=e.clientX});
   s.canvas.addEventListener('pointermove',e=>{
     if(prev==null || !e.isPrimary)return;
     other.model.rotate((e.clientX-prev)*2*Math.PI/s.canvas.clientWidth);
     prev=e.clientX;
   });
   s.canvas.addEventListener('lostpointercapture',()=>prev=null);
   s.canvas.addEventListener('keydown',e=>{
     if(['ArrowLeft','ArrowRight'].includes(e.key))other.model.rotate((e.key==='ArrowLeft'?-1:1)*Math.PI/6);
   });
  }
  mount();`;
  const scene=raw('coast/scene.js')
   .replace("'./height.js'","'height'").replace("'./putt.js'","'putt'")
   .replace("'./elements.js'","'elements'").replace("'./water.js'","'water'")
   .replace('  if(!contour.original) limitRange(data,4);',`  let lo=0, hi=0;
    if(!contour.original) limitRange(data,4);
    for(let i=0;i<data.length;i+=4){lo=Math.min(lo,data[i]); hi=Math.max(hi,data[i])}
    data.amplitude=hi-lo;`)
   .replace('    draw(time,progress,detail,shot=null) {','    span(){return b.amplitude;},\n    draw(time,progress,detail,shot=null) {');
  const model=raw('coast/relief.js')
   .replace("'./height.js'","'height'")
   .replace("'./contours.js'","'profiles'")
   .replace('function field(index) {','function field(index,original) {')
   .replace('const mask=new Float32Array(values.length);','if(original)return values;\n  const mask=new Float32Array(values.length);')
   .replace('function createRelief(canvas, initialIndex = 0)', 'function createRelief(canvas, initialIndex = 0, original=false)')
   .replaceAll('field(index)','field(index,original)')
   .replaceAll('field(next)','field(next,original)')
   .replace('let yaw = .98','let yaw = 1.52')
   .replace('const tilt = .55;', 'const tilt = .125;')
   .replace('  return function select(next, immediate = false)','  function select(next, immediate = false)')
   .replace(/  };\s*}\s*$/,'  }\n  select.rotate=turn;\n  return select;\n}\n')
   .replace('()=>Math.random()*256','(_,i)=>((Math.sin(i*62.71)+1)*41839)%256');
  const font=file=>uri('assets/fonts/'+file+'.woff2');
  check(scene,'span(){return b.amplitude;', 'data.amplitude=hi-lo');
  check(model,'select.rotate=turn','if(original)return values;');
  const imports={height:moduleUrl(raw('coast/height.js')),putt:moduleUrl(raw('coast/putt.js')),elements:moduleUrl(raw('coast/elements.js')),water:moduleUrl(raw('coast/water.js')),scene:moduleUrl(scene),model:moduleUrl(model),profiles:moduleUrl(raw('coast/contours.js'))};
  const article=(caption)=>`<article>
   <div class="photo"><div class="tag"><span>${caption}</span><strong class="height"></strong></div></div>
   <canvas tabindex="0" class="side" aria-label="${caption} surface. Drag or use the arrow keys to rotate both models"></canvas>
  </article>`;
  const arrow='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>';
  return `<!doctype html><html lang="en"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>TerraPutt · Four inches of relief</title>
  <style>
  @font-face{font-family:Fraunces;src:url(${font('fraunces-normal-300-600-latin')});font-weight:300 600}
  @font-face{font-family:Inter;src:url(${font('inter-tight-variable-latin')});font-weight:100 900}
  *{box-sizing:border-box}
  body{margin:0;background:#f6f4ed;color:#173228;font:450 16px Inter,sans-serif;-webkit-font-smoothing:antialiased}
  main{max-width:1820px;margin:auto;padding:clamp(20px,2.5vw,46px) 3.35vw 24px}
  header,.controls,footer,label,.choose,.logo{display:flex;align-items:center}
  header,footer{justify-content:space-between}
  header{margin-bottom:2.1vw}
  .logo{gap:9px;font-size:26px;letter-spacing:-.045em;font-weight:570}
  .logo img{width:42px;filter:brightness(.15)}
  button,select,label{cursor:pointer}
  .controls{gap:2.2vw;font-size:15px}
  input{margin:0 8px 0 0;appearance:none;height:20px;width:35px;border:1px solid #67796f;padding:3px;border-radius:20px;background:transparent;cursor:pointer}
  input:before{content:"";display:block;width:12px;height:12px;border-radius:50%;background:#67796f}
  input:checked{background:#224d38;border-color:#224d38}
  input:checked:before{background:white;transform:translateX(15px)}
  .choose{gap:16px}
  select{font:350 clamp(26px,3vw,58px)/1.2 Fraunces,serif;letter-spacing:-.035em;color:inherit;border:0;background:transparent;width:8em;text-align:center;appearance:none;text-align-last:center}
  option{font:450 17px Inter,sans-serif}
  button{border:1px solid #879287;display:grid;place-items:center;border-radius:100%;background:none;color:inherit;width:40px;height:40px}
  button:hover{color:#fff;background:#173228}
  #prev svg{transform:rotate(180deg)}
  .compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.15vw}
  .photo{overflow:hidden;aspect-ratio:1.62;background:#102519;position:relative}
  .photo canvas{width:100%;height:100%;object-fit:cover;object-position:80% center;transform:scale(1.36);transform-origin:95% 87%;display:block}
  .tag{position:absolute;inset:0 0 auto 0;z-index:1;padding:3.5% 4.3% 12%;background:linear-gradient(#06190fe6,transparent);color:white;display:flex;align-items:baseline;justify-content:space-between}
  .tag span{font-size:clamp(12px,1.06vw,22px);font-weight:540;letter-spacing:.115em;text-transform:uppercase}
  .tag strong{font:340 clamp(28px,2.8vw,64px) Fraunces,serif;letter-spacing:-.045em}
  .side{display:block;width:100%;aspect-ratio:3.16;cursor:grab;touch-action:pan-y}
  .side:active{cursor:grabbing}
  footer{border-top:1px solid #a6b1a1;padding:18px 0 0;gap:12px;font-size:clamp(14px,1.1vw,19px);color:#3a5247}
  footer span:last-child{white-space:nowrap}
  .noGL .photo{aspect-ratio:5.25}
  .noGL .controls{visibility:hidden}
  @media (max-width:1020px){
   header{flex-wrap:wrap;gap:16px}
   .choose{order:3;width:100%;justify-content:center}
   .choose select{width:8.4em;font-size:26px}
   .side{aspect-ratio:2.9}
  }
  @media(max-width:720px){
   main{padding:15px}
   .logo{font-size:19px;gap:5px}
   .logo img{width:28px}
   .controls{font-size:12px;gap:12px}
   .controls input{margin-right:5px;transform:scale(.9)}
   .choose{gap:6px}
   header{margin-bottom:16px}
   .compare{display:block}
   article+article{margin-top:8px;border-top:1px solid #cfd4cc;padding-top:14px}
   .photo{aspect-ratio:1.84}
   .side{aspect-ratio:3.2}
   footer{align-items:start;flex-direction:column;font-size:14px;line-height:1.4}
  }
  </style></head><body><main>
  <header><div class="logo"><img src="${uri('assets/mark.svg')}" alt="">TerraPutt</div>
  <div class="choose"><button id="prev" aria-label="Previous contour">${arrow}</button><select aria-label="Choose a contour"></select><button id="next" aria-label="Next contour">${arrow}</button></div>
  <div class="controls"><label><input type="checkbox" id="lines">Contours</label><label><input type="checkbox" id="place">Alpine</label></div></header>
  <div class="compare">${article('Original')}${article('4-inch limit')}</div>
  <footer><span id="note">Heights are measured from low to high across the green. Both models use the same scale in all directions.</span><span>Drag either model to rotate</span></footer>
  </main>
  <script type="importmap">${JSON.stringify({imports})}</script><script type="module">${app}</script></body></html>`;
}

// Smaller self-contained preview for viewers with a document size limit.
// Keep both full desktop photos. The intermediate desktop tier is redundant
// in a file that already contains all of its images.
async function compact() {
  const sharp=require('sharp');
  // Apply the remapping before collecting assets to skip duplicate tiers.
  const read=file=>raw(file)
    .replaceAll('coast/coast-hd.webp','coast/coast-uhd.webp')
    .replaceAll('coast/alpine-hd.webp','coast/alpine-uhd.webp');
  const assets=new Map();
  offline(read,file=>{assets.set(file,null);return '';});
  for (const file of assets.keys()) {
    if (!file.endsWith('.webp'))continue;
    const desktop=file.endsWith('-uhd.webp');
    // Preserve the single native Houston image in the preview too.
    if(file==='coast/houston-grounds.webp')continue;
    const portrait=file.endsWith('-hd.webp');
    const poster=/\/(coast|alpine)-base\.webp$/.test(file);
    const fallback=['coast/coast.webp','coast/phone.webp','assets/alpine-tall.webp'].includes(file);
    const png=process.env.TP_MASTER_DIR && desktop
      ? path.join(process.env.TP_MASTER_DIR,'stitched-'+path.basename(file,'-uhd.webp')+'.png')
      : null;
    const input=png && fs.existsSync(png) ? png : bytes(file);
    const source=sharp(input);
    // Keep all three full-width landscapes. Save bytes on the quick first
    // frame and the static images reserved for devices without WebGL.
    const [quality,width]=
      desktop ? [59] :
      portrait ? [50,1450] :
      poster ? [41,1440] :
      fallback ? [36,1240] :
      [42];
    if(width)source.resize({width,withoutEnlargement:true});
    const out=await source.avif({quality,effort:5,chromaSubsampling:'4:2:0'}).toBuffer();
    assets.set(file,'data:image/avif;base64,'+out.toString('base64'));
  }
  const page=offline(read,name=>assets.get(name) || uri(name));
  if(Buffer.byteLength(page)>=4995000)throw Error('Compact preview exceeds the 5 MB viewer budget');
  save('TerraPutt-Preview.html',page);
}

async function build() {
  if(process.argv.includes('--compact'))return compact();
  const lab=comparison();
  const capped=offline(raw);
  const cappedZip=await archive(raw);
  save('TerraPutt-Coast.html',capped);
  save('TerraPutt-4in.html',capped);
  save('TerraPutt-Compare.html',lab);
  save('TerraPutt-Website.zip',cappedZip);
  save('TerraPutt-4in.zip',cappedZip);
  const portable=new JSZip();
  portable.file('TerraPutt.html',capped);
  save('TerraPutt-Offline.zip',await portable.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
}
build().catch(error=>{console.error(error);process.exitCode=1});

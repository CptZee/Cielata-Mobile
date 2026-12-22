'use strict';
const bridge=window.CielataProviders;
const torrents=window.CielataTorrents;
let pendingTorrent;
function torrentHash(raw){
  if(typeof raw!=='string')return '';
  let value=raw.trim();
  if(/^magnet:\?/i.test(value)){
    const xt=new URLSearchParams(value.slice(8)).getAll('xt').find(x=>/^urn:btih:/i.test(x));
    value=xt?.slice(9)||'';
  }
  if(/^[a-f0-9]{40}$/i.test(value))return value.toLowerCase();
  if(!/^[a-z2-7]{32}$/i.test(value))return '';
  let buf=0,bits=0,hex='';
  for(const c of value.toUpperCase()){
    buf=(buf<<5)|'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c);bits+=5;
    if(bits>=8){bits-=8;hex+=((buf>>>bits)&255).toString(16).padStart(2,'0')}
  }
  return hex;
}
function episodeTag(name){
  const match=name.match(/(?:^|[^a-z0-9])(?:s(\d{1,3})[ ._-]*e(\d{1,4})|(\d{1,3})x(\d{1,4}))(?!\d)/i);
  if(!match)return null;
  return {season:Number(match[1]||match[3]),episode:Number(match[2]||match[4])};
}
function torrentItem(hash,file){
  return {type:'local',name:file.name,id:'torrent:'+hash+':'+file.index};
}
function resumeTorrent(m){
  const match=/^torrent:([0-9a-f]{40}):(\d+)$/.exec(m.id);
  if(!match)return false;
  beginTorrent(main,match[1],'',null,null,Number(match[2]));
  return true;
}
function torrentPicker(parent,pack,choose,active=null){
  const rows=pack.files.map(file=>({...file,tag:episodeTag(file.name)}));
  const seasons=[...new Set(rows.map(f=>f.tag?.season??-1))].sort((a,b)=>(a>0?a:10000-a)-(b>0?b:10000-b));
  const tabs=el('div','','tabs'),list=el('div','','packList');
  function show(season){
    for(const [i,b] of Array.from(tabs.children).entries())b.setAttribute('aria-pressed',String(seasons[i]===season));
    list.replaceChildren();
    const files=rows.filter(f=>(f.tag?.season??-1)===season).sort((a,b)=>
      (a.tag?.episode||0)-(b.tag?.episode||0)||a.name.localeCompare(b.name,undefined,{numeric:true}));
    for(const f of files){
      const b=btn('',()=>choose(f),'packFile');
      const h=historyMap[torrentItem(pack.hash,f).id];
      const labels=[f.tag?'Episode '+f.tag.episode:'File '+(f.index+1)];
      if(f.size)labels.push(f.size>=1073741824?(f.size/1073741824).toFixed(2)+' GB':Math.ceil(f.size/1048576)+' MB');
      if(f.index===active){labels.push('Now playing');b.setAttribute('aria-current','true');b.disabled=true}
      else if(h?.done)labels.push('Watched');
      else if(h?.at)labels.push('Resume '+clock(h.at));
      b.append(el('small',labels.join(' · ')),el('strong',f.name));
      list.append(b);
    }
    list.scrollTop=0;
    const current=list.querySelector('[aria-current]');
    if(current)list.scrollTop=current.offsetTop-list.offsetTop;
  }
  for(const s of seasons)tabs.append(btn(s===-1?'Files':s===0?'Specials':'Season '+s,()=>show(s)));
  if(seasons.length>1||seasons[0]!==-1)parent.append(tabs);
  parent.append(list);
  const start=rows.find(f=>f.index===active);
  show(start?start.tag?.season??-1:seasons[0]);
  const selected=tabs.querySelector('[aria-pressed=true]');
  if(selected)tabs.scrollLeft=selected.offsetLeft-tabs.offsetLeft;
}
function cancelTorrent(){
  if(!pendingTorrent)return;
  const {id,panel}=pendingTorrent;pendingTorrent=null;
  torrents.stop(id);panel.remove();
}
function beginTorrent(parent,hash,encoded='',m=null,v=null,index=null,sourceKey=null){
  if(!parent.isConnected||!torrents||choosing||viewer.kid)return;
  if(!hash&&!encoded)return inform('Enter a public BitTorrent v1 magnet or info hash.');
  if(playing?.torrent)return inform('Stop the current torrent before opening another.');
  cancelTorrent();
  const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  const panel=el('section','','panel torrentPanel'),note=el('p',torrents.allowed?.(viewer.id)?'Starting torrent...':'Waiting for permission...'),files=el('div','','torrentFiles');
  note.setAttribute('aria-live','polite');
  panel.append(el('h2','Torrent playback'),note,files,btn('Cancel',cancelTorrent));
  parent.prepend(panel);
  panel.scrollIntoView({block:'nearest'});
  pendingTorrent={id,panel,note,files,m,v,index,sourceKey,profile:viewer.id,hash,encoded,parent};
  torrents.begin(id,hash,encoded,viewer.id);
}
window.torrentResult=(id,event,data)=>{
  if(event==='stats'){playing?.peerStats?.(id,data);return}
  const p=pendingTorrent;
  if(!p||p.id!==id)return;
  if(choosing||viewer.kid||p.profile!==viewer.id||!p.panel.isConnected)return cancelTorrent();
  if(event==='retryable'){
    p.note.textContent=data;
    const again=btn('Retry torrent',()=>{
      if(pendingTorrent!==p||p.profile!==viewer.id||!again.isConnected)return;
      beginTorrent(p.parent,p.hash,p.encoded,p.m,p.v,p.index,p.sourceKey);
    });
    p.panel.replaceChildren(el('h2','Torrent playback'),p.note,again,btn('Dismiss',cancelTorrent));
    return;
  }
  if(event==='error'){cancelTorrent();inform(data);return}
  if(event==='hash'){p.hash=torrentHash(data);return}
  if(event==='status'){p.note.textContent=data;return}
  if(event==='files'){
    const filesBox=p.files;
    const files=p.files=JSON.parse(data);
    const select=f=>{
      p.selected=f;
      filesBox.replaceChildren();p.note.textContent='Preparing '+f.name;
      torrents.select(id,f.index);
    };
    const match=files.find(f=>f.index===p.index);
    if(match||files.length===1&&p.index==null)return select(match||files[0]);
    p.note.textContent='Choose a video to play';
    torrentPicker(filesBox,p,select);
  }
  if(event==='ready'){
    pendingTorrent=null;p.panel.remove();
    const m=p.m||torrentItem(p.hash,p.selected);
    playFile(null,m,p.v,'swarm/'+id,{hash:p.hash,encoded:p.encoded,files:p.files,selected:p.selected},p.sourceKey);
  }
};
function torrentLibrary(){
  if(!torrents||viewer.kid)return;
  const panel=el('section','','panel'),form=el('form'),input=el('input');
  input.placeholder='Magnet link or info hash';input.setAttribute('aria-label',input.placeholder);
  input.autocomplete='off';input.spellcheck=false;input.maxLength=16384;
  form.append(input,el('button','Open','primary'));
  form.onsubmit=e=>{e.preventDefault();beginTorrent(panel,torrentHash(input.value))};
  panel.append(el('h2','Torrent playback'),el('p','Public v1 torrents only. Uses peer discovery without embedded trackers or web seeds. Peers can see your IP address. Uploads and downloads use data.'),form,
    btn('Open .torrent file',()=>chooseFile('.torrent,application/x-bittorrent',file=>{
      if(!file.size||file.size>2097152)return inform('Choose a torrent file up to 2 MB.');
      const reader=new FileReader();
      reader.onload=()=>beginTorrent(panel,'',String(reader.result).split(',')[1]);
      reader.onerror=()=>inform('Could not read torrent file.');
      reader.readAsDataURL(file);
    })));
  main.append(panel);
}
const requests=new Map();
let sequence=0;
window.providerResult=(id,token)=>{
  requests.get(id)?.(token);requests.delete(id);
};
function authorize(raw,media=false){
  return new Promise((resolve,reject)=>{
    const id=++sequence;
    requests.set(id,token=>token?resolve(token):reject(Error('Host not approved')));
    bridge.authorize(id,raw,media);
  });
}
async function providerData(url){
  const token=await authorize(url);
  try{
    const response=await fetch('/approved/'+token,{credentials:'omit',cache:'no-store'});
    if(!response.ok)throw Error();
    return await response.json();
  }finally{bridge.release(token)}
}
function addonSettings(){
  if(!bridge)return;
  const panel=el('section','','panel');
  panel.append(el('h2','Stream and subtitle add-ons'),el('p','Install a trusted HTTPS manifest. Links are encrypted on this device. Supports direct video, public torrent hashes, SRT and VTT.'));
  const providers=read('providers',[]);
  for(const p of providers){
    const item=el('div','','row');
    item.append(el('strong',p.name),el('small',p.host));
    const disable=btn(p.enabled?'Disable':'Enable',()=>{
      p.enabled=!p.enabled;write('providers',providers);stopVideo();bridge.reset();render(scrollY);
    });
    disable.setAttribute('aria-pressed',String(p.enabled));
    item.append(disable,btn('Remove',()=>{
      write('providers',providers.filter(v=>v.host!==p.host));stopVideo();bridge.reset();render(scrollY);
    }));
    panel.append(item);
  }
  const input=el('input'),form=el('form'),submit=el('button','Install','primary'),error=el('p');
  input.type='password';input.autocomplete='off';input.placeholder='https://…/manifest.json';
  input.setAttribute('aria-label','Add-on manifest URL');input.required=true;
  form.append(input,submit);
  form.onsubmit=async e=>{
    e.preventDefault();submit.disabled=true;error.textContent='';
    try{
      const url=new URL(input.value.trim().replace(/^stremio:\/\//,'https://'));
      if(url.protocol!=='https:'||url.port||url.username||url.password||url.search||url.hash||!url.pathname.endsWith('/manifest.json'))throw Error();
      if(providers.some(p=>p.host===url.host)){error.textContent='Remove this provider before replacing its configuration.';return}
      const manifest=await providerData(url.href);
      if(!form.isConnected)return;
      const resources=manifest.resources.map(r=>r.name||r).filter(r=>['stream','subtitles'].includes(r));
      if(!resources.length){error.textContent='No compatible streams or subtitles.';return}
      const sealed=bridge.seal(viewer.id,url.href);
      if(!sealed)throw Error();
      providers.push({host:url.host,name:String(manifest.name||url.host).slice(0,60),sealed,resources,enabled:true});
      if(write('providers',providers))render(scrollY);
    }catch{error.textContent='Could not install. Check the manifest, provider approval and connection.'}
    finally{submit.disabled=false}
  };
  panel.append(form,error);
  if(providers.length)panel.append(btn('Revoke session approvals',()=>{stopVideo();bridge.reset();inform('Approvals cleared')}));
  main.append(panel);
}
let authorizingDownload=false,downloadWatch;
const recoveryPrompts=new Set();

function downloadBytes(){
  return read('downloads',[]).reduce((sum,x)=>sum+Number(bridge.videoSize(x.name)),0);
}
const storageUnits={MiB:1048576,GiB:1073741824};
function storageLimit(){
  const bytes=Math.floor((prefs.storageGiB||0)*storageUnits.GiB);
  return Number.isSafeInteger(bytes)&&bytes>0?bytes:0;
}
function storageText(bytes){
  if(bytes<1024)return bytes+' B';
  const unit=bytes>=storageUnits.GiB?'GiB':bytes>=storageUnits.MiB?'MiB':'KiB';
  return Number((bytes/(storageUnits[unit]||1024)).toFixed(2))+' '+unit;
}
function downloadSettings(panel){
  if(!bridge?.videoSize)return;
  const used=downloadBytes();
  const form=el('form','','storageLimit'),amount=el('input'),units=el('select');
  const summary=el('p'),status=el('p'),meter=el('progress');
  const fields=el('div','','filterPair'),actions=el('div','','row');
  const submit=el('button','Save limit','primary');
  const clear=btn('Remove limit',()=>save(0));
  amount.type='text';amount.inputMode='decimal';amount.placeholder='Enter amount';
  amount.setAttribute('aria-label','Download storage limit');
  units.setAttribute('aria-label','Storage unit');
  for(const unit of ['GiB','MiB'])units.append(new Option(unit,unit));
  units.value=prefs.storageUnit==='MiB'?'MiB':'GiB';
  amount.value=storageLimit()?String(prefs.storageGiB*storageUnits.GiB/storageUnits[units.value]):'';
  status.setAttribute('aria-live','polite');
  meter.setAttribute('aria-label','Download storage used');
  function update(){
    const limit=storageLimit();
    clear.hidden=meter.hidden=!limit;
    meter.max=limit||1;meter.value=Math.min(used,limit);
    const remaining=limit-used;
    summary.textContent=storageText(used)+' used. '+(!limit?'No profile limit.':
      remaining<0?storageText(-remaining)+' over the limit.':storageText(remaining)+' remaining.');
  }
  function save(gib){
    const next={...prefs,storageGiB:gib,storageUnit:units.value};
    if(!write('preferences',next))return;
    Object.assign(prefs,next);
    amount.value=gib?String(gib*storageUnits.GiB/storageUnits[units.value]):'';
    amount.removeAttribute('aria-invalid');
    status.textContent=gib?'Saved '+amount.value+' '+units.value+'.':'Limit removed.';
    update();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const raw=amount.value.trim().replace(',','.');
    const bytes=Number(raw)*storageUnits[units.value];
    if(!/^(?:\d+\.?\d*|\.\d+)$/.test(raw)||bytes<1||!Number.isSafeInteger(Math.floor(bytes))){
      amount.setAttribute('aria-invalid','true');
      status.textContent='Enter a positive number, such as 1.5. Choose Remove limit for unlimited storage.';
      amount.focus();return;
    }
    save(bytes/storageUnits.GiB);
  };
  fields.append(amount,units);actions.append(submit,clear);
  form.append(el('h3','Download limit'),summary,meter,fields,actions,status,
    el('small','Applies to this profile when a download starts or resumes. Existing videos stay on the device.'));
  panel.append(form);update();
}
const dayMillis=86400000;
function cleanupPlan(){
  const plan=read('offlineCleanup',null);
  if(!plan||!Number.isInteger(plan.days)||plan.days<1||plan.days>365||!plan.finished)return null;
  return plan;
}
function cleanupSettings(panel){
  if(!bridge?.removeVideo||privateMode||viewer.kid)return;
  const form=el('form','','storageLimit'),days=el('input'),plan=cleanupPlan();
  days.type='number';days.min='1';days.max='365';days.required=true;
  days.setAttribute('aria-label','Days to keep finished downloads');
  days.value=String(plan?.days||7);
  const label=el('label','Days to keep finished downloads');
  label.append(days);
  const state=el('p',plan?'On for '+plan.days+' days':'Off');
  const actions=el('div','','row');
  actions.append(el('button',plan?'Update cleanup':'Enable cleanup','primary'));
  if(plan)actions.append(btn('Turn off cleanup',()=>{
    localStorage.removeItem(key('offlineCleanup'));render(scrollY);
  }));
  form.append(el('h3','Automatic cleanup'),state,
    el('small','When you open Library, delete downloads you finished on this device after the selected time. Shared videos stay. Changing the period cancels existing schedules.'),
    label,actions);
  form.onsubmit=e=>{
    e.preventDefault();
    const n=Number(days.value);
    if(!Number.isInteger(n)||n<1||n>365||n===plan?.days)return;
    if(write('offlineCleanup',{days:n,finished:{}}))render(scrollY);
  };
  panel.append(form);
}
function trackOffline(name,finished){
  if(!name||privateMode||viewer.kid||choosing)return;
  const plan=cleanupPlan();
  if(!plan)return;
  if(finished){
    const item=read('downloads',[]).find(x=>x.name===name);
    if(!item||item.shared)return;
    plan.finished[name]=Date.now();
  }else{
    if(!plan.finished[name])return;
    delete plan.finished[name];
  }
  write('offlineCleanup',plan);
}
function cleanupDue(plan,name){
  const time=plan?.finished[name];
  return Number.isSafeInteger(time)&&time>0?time+plan.days*dayMillis:0;
}
function cleanFinishedDownloads(){
  if(!bridge?.removeVideo||privateMode||viewer.kid||choosing||document.hidden)return;
  const plan=cleanupPlan();
  if(!plan)return;
  const files=read('downloads',[]),now=Date.now();
  let removed=0,failed=0;
  const remaining=files.filter(item=>{
    const due=cleanupDue(plan,item.name);
    if(!due||due>now||item.shared||playing?.id===identify(item.m,item.v))return true;
    if(!bridge.removeVideo(item.name)){failed++;return true}
    delete plan.finished[item.name];removed++;return false;
  });
  if(removed){
    if(!write('downloads',remaining))return;
    write('offlineCleanup',plan);
  }
  if(failed)inform('Some finished downloads could not be removed.');
  else if(removed)inform('Removed '+removed+' finished download'+(removed===1?'':'s'));
}
function jobTitle(job){
  return job.m.name+(job.v?' S'+job.v.season+' E'+job.v.episode:'');
}
function advanceDownload(job){
  const head=read('pendingDownload',null);
  if(head?.id!==job.id)return false;
  const [next,...waiting]=head.waiting||[];
  if(!next){localStorage.removeItem(key('pendingDownload'));return true}
  if(!write('pendingDownload',{...next,waiting,waitingOnline:true}))return false;
  const profile=viewer.id;
  setTimeout(()=>{
    if(viewer.id===profile&&read('pendingDownload',null)?.id===next.id)watchDownload();
  },0);
  return true;
}
function queueControls(job){
  if(!job.waiting?.length)return;
  const panel=el('section','','panel');
  panel.append(el('h2','Up next in downloads'));
  for(const [index,item] of job.waiting.entries()){
    const row=el('div','','row');
    function change(first){
      const current=read('pendingDownload',null);
      if(current?.id!==job.id)return;
      const list=current.waiting.filter(x=>x.id!==item.id);
      if(first)list.unshift(item);
      if(write('pendingDownload',{...current,waiting:list}))render(scrollY);
    }
    row.append(el('span',jobTitle(item)));
    if(index)row.append(btn('Move up next',()=>change(true)));
    row.append(btn('Remove from queue',()=>change(false)));
    panel.append(row);
  }
  main.append(panel);
}
function finishDownload(job,name){
  if(read('pendingDownload',null)?.id!==job.id)return false;
  const files=read('downloads',[]);
  if(!files.some(x=>x.name===name)&&!write('downloads',[{name,m:job.m,v:job.v},...files]))return false;
  if(!advanceDownload(job))return false;
  inform('Available offline');
  return true;
}
let refreshingJob=null;
function renewableProvider(job){
  return job.provider&&enabledStreams().find(p=>p.sealed===job.provider);
}
function refreshedSource(streams,original,provider){
  const old=new URL(original);
  const matches=streams.map(r=>sourceCandidate(r,provider.name)).filter(s=>
    s?.type===2&&!s.adaptive&&s.href.origin===old.origin&&s.href.pathname===old.pathname);
  if(matches.length!==1||matches[0].href.href===old.href)return null;
  return matches[0].href.href;
}
async function refreshDownload(job,automatic=false){
  const profile=viewer.id,provider=renewableProvider(job);
  const ready=()=>navigator.onLine&&!privateMode&&!choosing&&!viewer.kid&&!document.hidden&&profile===viewer.id&&
    read('pendingDownload',null)?.id===job.id&&renewableProvider(job)&&
    bridge.transferState(job.id)==='expired'&&(!automatic||prefs.refreshLinks);
  if(!provider||refreshingJob||authorizingDownload||!ready())return;
  refreshingJob=job.id;
  try{
    const current=read('pendingDownload',null);
    if(automatic&&current.refreshTried)return;
    if(!write('pendingDownload',{...current,refreshTried:true}))return;
    const manifest=new URL(bridge.open(profile,provider.sealed));
    if(manifest.protocol!=='https:'||manifest.host!==provider.host)throw Error();
    const id=identify(job.m,job.v);
    const data=await providerData(new URL('stream/'+job.m.type+'/'+id+'.json',manifest).href);
    if(!ready())return;
    const context=profile+':download:'+job.id;
    const url=refreshedSource(data.streams,bridge.open(context,job.sealed),provider);
    if(!url)throw Error();
    const token=await authorize(url,true);
    if(!ready()){bridge.release(token);return}
    const sealed=bridge.seal(context,url);
    if(!sealed||!write('pendingDownload',{...read('pendingDownload',null),sealed})){
      bridge.release(token);return;
    }
    startDownload(job,token);
  }catch{
    if(ready())inform('Could not refresh this link. Try again or choose a new source.');
  }finally{refreshingJob=null}
}
function resumeDownload(job){
  if(!navigator.onLine)return inform('Offline. Resume this download when connected.');
  const url=bridge.open(viewer.id+':download:'+job.id,job.sealed);
  if(!url)return inform('Cancel this download and choose the source again');
  return downloadVideo(url,job.m,job.v,job);
}
// Keep completed files available even if the user never visits Library.
function watchDownload(recover=false){
  clearTimeout(downloadWatch);
  if(!bridge?.transferState||choosing||viewer.kid||privateMode||document.hidden)return;
  const job=read('pendingDownload',null);
  if(!job)return;
  if(job.waitingOnline){
    if(navigator.onLine&&!authorizingDownload){
      // Consume the request before host approval so a refusal cannot prompt again.
      if(!write('pendingDownload',{...job,waitingOnline:false}))return;
      if(tab==='Library'&&!detail)render(scrollY);
      resumeDownload(job);
    }
    return;
  }
  const [state,name]=bridge.transferState(job.id).split(':');
  if(state==='done'){
    if(finishDownload(job,name)&&tab==='Library'&&!detail)render(scrollY);
  }else if(state==='running'||state==='pausing'){
    downloadWatch=setTimeout(()=>watchDownload(),2000);
  }else if(state==='expired'&&prefs.refreshLinks&&!job.refreshTried){
    refreshDownload(job,true);
  }else if(state==='interrupted'&&navigator.onLine&&recover&&prefs.recoverDownloads&&
           !authorizingDownload&&!recoveryPrompts.has(job.id)){
    recoveryPrompts.add(job.id);
    // Consume this attempt before asking so a refusal cannot loop on relaunch.
    bridge.pauseTransfer(job.id);
    resumeDownload(job);
  }
}
let refreshVisibleTransfer;
function resumeMonitoring(){
  watchDownload(true);
  if(!document.hidden)refreshVisibleTransfer?.();
}
document.addEventListener('visibilitychange',resumeMonitoring);
window.addEventListener('online',resumeMonitoring);
async function downloadVideo(url,m,v,job=null,provider=null){
  if(authorizingDownload)return;
  if(choosing||privateMode||viewer.kid)return;
  const head=read('pendingDownload',null);
  if(!job&&(head||!navigator.onLine)){
    const list=head?.waiting||[];
    if(head&&[head,...list].some(x=>identify(x.m,x.v)===identify(m,v)))return inform('Already in downloads');
    const id=bridge.downloadId(),sealed=bridge.seal(viewer.id+':download:'+id,url);
    if(!sealed)return inform('Could not save download details');
    const episode=v?{season:v.season,episode:v.episode,title:v.title||v.name}:null;
    const entry={id,sealed,m:compact(m),v:episode,provider};
    if(!head){
      if(write('pendingDownload',{...entry,waitingOnline:true}))inform('Queued until you reconnect');
      return;
    }
    list.push(entry);
    if(write('pendingDownload',{...head,waiting:list}))inform('Queued in Library');
    return;
  }
  const profile=viewer.id;
  authorizingDownload=true;
  try{
    const token=await authorize(url,true);
    if(profile!==viewer.id||choosing||privateMode||viewer.kid||document.hidden||
       (job&&read('pendingDownload',null)?.id!==job.id)){
      bridge.release(token);return;
    }
    if(!job){
      const id=bridge.downloadId(),sealed=bridge.seal(profile+':download:'+id,url);
      const episode=v?{season:v.season,episode:v.episode,title:v.title||v.name}:null;
      job={id,sealed,m:compact(m),v:episode,provider};
      if(!sealed||!write('pendingDownload',job)){
        bridge.release(token);return inform('Could not save download details');
      }
    }
    startDownload(job,token);
  }catch{inform('Could not start download')}
  finally{authorizingDownload=false}
}
function startDownload(job,token){
  const limit=storageLimit();
  const budget=limit?Math.max(0,limit-downloadBytes()):-1;
  if(!bridge.startTransfer(job.id,token,budget))return inform('Download unavailable. Retry in Library.');
  inform('Downloading · manage in Library');
  if(tab==='Library'&&!detail)render(scrollY);
  watchDownload();
}
function pendingDownload(){
  const job=read('pendingDownload',null);
  if(!job||!bridge.transferState||viewer.kid||privateMode)return;
  const panel=el('section','','panel'),status=el('p'),controls=el('div','','row');
  panel.append(el('h2',jobTitle(job)),status,controls);main.append(panel);
  const profile=viewer.id;
  let last='',timer;
  refreshVisibleTransfer=refresh;
  function refresh(){
    clearTimeout(timer);
    if(!panel.isConnected||profile!==viewer.id||privateMode||choosing||document.hidden)return;
    const [state,value]=job.waitingOnline?['waiting']:bridge.transferState(job.id).split(':');
    if(state==='done'){
      if(!finishDownload(job,value)){
        status.textContent='Free device storage and reopen Library to finish saving.';return;
      }
      panel.remove();
      if(last)render(scrollY);
      return;
    }
    status.textContent=state==='waiting'?(navigator.onLine?'Waiting for approval':'Queued until you reconnect'):
      state==='running'?'Downloading · '+value+'%':
      state==='pausing'?'Pausing…':state==='paused'?'Download paused':
      state==='limit'?'Download exceeds your profile limit. Change it in Settings or remove a video.':
      state==='storage'?'Not enough device storage. Free space before retrying.':
      state==='expired'?(renewableProvider(job)?'Link expired. Ask the original provider for a replacement.':'Link unavailable. Cancel and choose a fresh source.'):
      state==='failed'?'Download failed':'Download interrupted';
    if(last!==state){
      controls.replaceChildren();
      if(state==='running')controls.append(btn('Pause download',()=>{bridge.pauseTransfer(job.id);refresh()}));
      else if(state!=='pausing'){
        if(state==='expired'&&renewableProvider(job)){
          controls.append(btn('Refresh link',()=>refreshDownload(job),'primary'));
        }else if(state!=='waiting')controls.append(btn(state==='failed'?'Retry download':'Resume download',()=>resumeDownload(job),'primary'));
        controls.append(btn('Cancel download',()=>{
          if(!bridge.discardTransfer(job.id))return inform('Cannot discard download');
          if(advanceDownload(job))render(scrollY);
        }));
      }
      last=state;
    }
    if(state==='running'||state==='pausing')timer=setTimeout(refresh,700);
  }
  refresh();
  if(panel.isConnected)queueControls(job);
}
function downloads(){
  refreshVisibleTransfer=null;
  if(!bridge)return;
  cleanFinishedDownloads();
  pendingDownload();
  const files=read('downloads',[]);
  if(!files.length)return;
  main.append(el('h2','Downloads'));
  const list=el('section','','downloadList'),rows=[];
  const search=el('input'),sort=el('select'),summary=el('p');
  search.type='search';search.placeholder='Search downloads';
  search.setAttribute('aria-label',search.placeholder);
  sort.setAttribute('aria-label','Sort downloads');
  sort.append(new Option('Newest first','new'),new Option('Title A-Z','title'));
  summary.setAttribute('aria-live','polite');
  function refresh(){
    const terms=search.value.trim().toLowerCase().split(/\s+/);
    const matches=rows.filter(x=>terms.every(term=>x.text.includes(term)));
    if(sort.value==='title')matches.sort((a,b)=>
      a.m.name.localeCompare(b.m.name,undefined,{numeric:true,sensitivity:'base'})||
      (a.v?.season??0)-(b.v?.season??0)||(a.v?.episode??0)-(b.v?.episode??0));
    summary.textContent=matches.length?matches.length+' of '+files.length+' downloads':'No matching downloads';
    list.replaceChildren(...matches.map(x=>x.row));
  }
  if(files.length>1){
    const controls=el('div','','row filterPair downloadControls');
    controls.append(search,sort);main.append(controls,summary);
    search.oninput=sort.onchange=refresh;
  }
  main.append(list);
  const plan=privateMode?null:cleanupPlan();
  for(const item of files){
    const {m,v,name}=item;
    const row=el('div','','row');
    row.append(btn(m.name+(v?' · S'+v.season+' E'+v.episode:''),()=>playFile(null,m,v,'offline/'+name)),
      btn('Remove',()=>{
        const ask=el('div','','panel');
        ask.append(el('p','Remove this download from your device?'),btn('Cancel',()=>ask.remove()),btn('Remove file',()=>{
          if(playing?.id===identify(m,v))stopVideo();
          if(bridge.removeVideo(name)){trackOffline(name,false);write('downloads',files.filter(f=>f.name!==name));render(scrollY)}
          else inform('Cannot remove download');
        }));
        row.append(ask);
      }));
    if(viewer.pin&&approvedTitles().some(item=>item.id===m.id)){
      row.append(option('Share download with kids',item,'shared',()=>{
        if(write('downloads',files)&&item.shared){
          trackOffline(name,false);render(scrollY);
        }
      }));
    }
    const due=cleanupDue(plan,name);
    if(due&&!item.shared){
      row.append(el('small','Cleanup after '+new Date(due).toLocaleString()),
        btn('Keep download',()=>{trackOffline(name,false);render(scrollY)}));
    }
    const text=[m.name,v?.title,v?'S'+v.season+' E'+v.episode:''].join(' ').toLowerCase();
    rows.push({m,v,text,row});
  }
  refresh();
}
function subtitleSources(drawer,m,id,load){
  if(!bridge||m.type==='local')return;
  const list=read('providers',[]).filter(p=>p.enabled&&p.resources?.includes('subtitles'));
  if(!list.length)return;
  const rows=el('div','','sources');
  for(const p of list){
    const find=btn('Find on '+p.name,async()=>{
      find.disabled=true;
      try{
        const manifest=bridge.open(viewer.id,p.sealed);
        if(!manifest||new URL(manifest).host!==p.host)throw Error();
        const data=await providerData(new URL('subtitles/'+m.type+'/'+id+'.json',manifest).href);
        if(!find.isConnected)return;
        rows.replaceChildren();
        const subs=(data.subtitles||[]).filter(s=>typeof s.url==='string'&&s.url.startsWith('https://'));
        subs.sort((a,b)=>Number(b.lang===prefs.subLanguage)-Number(a.lang===prefs.subLanguage));
        for(const s of subs.slice(0,35)){
          let url;try{url=new URL(s.url)}catch{continue}
          const b=btn((s.lang||'Unknown')+' · '+url.host,async()=>{
            b.disabled=true;let token;
            try{
              token=await new Promise((resolve,reject)=>{
                const n=++sequence;
                requests.set(n,key=>key?resolve(key):reject(Error()));
                bridge.caption(n,s.url);
              });
              const result=await fetch('/approved/'+token,{cache:'no-store'});
              if(!result.ok)throw Error();
              const cues=parseSubtitles(await result.text());
              if(!cues.length)throw Error();
              if(!b.isConnected)return;
              prefs.subLanguage=s.lang;write('preferences',prefs);
              load(cues);
            }catch{inform('Cannot load these captions')}
            finally{if(token)bridge.release(token);b.disabled=false}
          });
          rows.append(b);
        }
        if(!rows.childElementCount)rows.append(el('p','No subtitles found.'));
      }catch{inform('Subtitle provider unavailable')}
      finally{find.disabled=false}
    });
    drawer.append(find);
  }
  drawer.append(rows);
}
const qualities=['All qualities','4K','1080p','720p','SD','Other'];
const transports=['All types','Torrent','Direct','External'];
const sourceDefaults={quality:0,source:0,query:'',peers:0,gb:0,hdr:false,codec:'',language:'',exclude:''};
function sourceQuality(text){
  for(const word of text.toLowerCase().split(/[^a-z0-9]+/)){
    if(['2160p','2160','4k','uhd','3840x2160'].includes(word))return 1;
    if(['1080p','1080i','1080','1920x1080','fhd'].includes(word))return 2;
    if(['720p','720','1280x720'].includes(word))return 3;
    if(['480p','360p','576p','sd'].includes(word))return 4;
  }
  return 5;
}
function sourcePeers(r){
  if(/^\d+$/.test(String(r.seeders)))return Number(r.seeders);
  for(const s of [r.description,r.title,r.name]){
    const n=String(s||'').match(/👤\s*(\d+)/);
    if(n)return Number(n[1]);
  }
  return null;
}
function sourceMetadata(r,provider,type){
  const summary=[r.name,r.title,r.description].join(' ').toLowerCase();
  const text=summary+' '+String(r.behaviorHints?.filename||'').toLowerCase();
  const bytes=r.behaviorHints?.videoSize,parsed=text.match(/💾\s*(\d+(?:\.\d+)?)\s*([mg])i?b/);
  const size=Number.isFinite(bytes)?bytes/1073741824:parsed?Number(parsed[1])/(parsed[2]==='m'?1024:1):null;
  return {provider,type,text,summary,size,peers:sourcePeers(r),quality:sourceQuality(text),
    hdr:/(?:^|[^a-z0-9])(?:hdr|(?:dv|dovi)(?:[^a-z0-9]|$))|dolby vision/.test(text),
    normalized:text.replace(/h\.?265|x265/g,'hevc').replace(/h\.264|x264/g,'h264')};
}
function sourceMatches(s,f,saver){
  if(saver&&sourceQuality(s.summary)<=2)return false;
  if(f.source&&f.source!==s.type)return false;
  if(f.quality&&s.type!==3&&f.quality!==s.quality)return false;
  if(f.peers>0&&s.type===1&&(s.peers??0)<f.peers)return false;
  if(f.gb>0&&(s.size===null||s.size>f.gb))return false;
  if(f.hdr&&!s.hdr)return false;
  const codec=f.codec.trim().toLowerCase().replace(/\./g,'').replace(/^[xh]265$/,'hevc').replace(/^x264$/,'h264');
  if(!s.normalized.includes(codec)||!s.text.includes(f.language.trim().toLowerCase()))return false;
  const provider=s.provider.toLowerCase();
  const contains=term=>s.text.includes(term)||provider.includes(term);
  if(f.exclude.toLowerCase().split(',').map(t=>t.trim()).some(t=>t&&contains(t)))return false;
  return f.query.toLowerCase().split(/\s+/).every(contains);
}
function sourceCandidate(r,name){
  if(!r||typeof r!=='object')return;
  const url=raw=>{
    if(typeof raw!=='string'||!raw.startsWith('https://'))return;
    try{
      const u=new URL(raw);
      if(!u.username&&!u.password&&!u.port&&!u.hash)return u;
    }catch{}
  };
  const direct=url(r.url),external=url(r.externalUrl);
  let type,href,hash;
  const adaptive=!!direct&&/\.(m3u8|mpd)$/i.test(direct.pathname);
  if(direct&&!r.behaviorHints?.proxyHeaders&&!/\.torrent$/i.test(direct.pathname)&&
     (!adaptive||window.CielataAdaptive)){
    type=2;href=direct;
  }else if(torrents&&direct&&!r.behaviorHints?.proxyHeaders&&/\.torrent$/i.test(direct.pathname)){type=1;href=direct}
  else if(torrents&&(hash=torrentHash(r.infoHash||r.url||r.externalUrl)))type=1;
  else if(external&&bridge.external){type=3;href=external}
  else return;
  const index=Number.isInteger(r.fileIdx)?r.fileIdx:null;
  return {...sourceMetadata(r,name,type),hash,href,index,adaptive,
    title:String(r.title||r.description||r.behaviorHints?.filename||r.name||transports[type]).slice(0,320),
    label:String(r.name||'').slice(0,90)};
}
async function sourceFingerprint(s){
  const value=s.hash?s.hash+':'+s.index:s.href.href;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest).slice(0,16),n=>n.toString(16).padStart(2,'0')).join('');
}
function lowerVariants(best,items){
  if(best.type!==2||best.adaptive||best.quality>=4)return [];
  const label=s=>s.summary.replace(/\b(2160p?|4k|1080p?|720p?|480p?|360p?|576p?|sd|uhd|fhd)\b/g,'').replace(/\s+/g,' ').trim();
  return items.filter(s=>s.type===2&&!s.adaptive&&s.href.origin===best.href.origin&&s.href.href!==best.href.href&&
    s.quality>best.quality&&s.quality<=4&&label(s)===label(best))
    .sort((a,b)=>a.quality-b.quality).filter((s,i,all)=>!i||s.quality!==all[i-1].quality);
}
function smartSource(items,last){
  const aliases=['en eng english','ja jpn japanese','es spa spanish','fr fra fre french','de deu ger german','ko kor korean','zh chi zho chinese','it ita italian','tl fil tgl tagalog filipino','pt por portuguese','hi hin hindi',
    'ar ara arabic','ru rus russian','id ind indonesian','th tha thai','vi vie vietnamese','nl nld dut dutch',
    'tr tur turkish','pl pol polish','sv swe swedish','ta tam tamil','te tel telugu','yue cantonese','cmn mandarin'];
  const tags=String(prefs.audio||'en').toLowerCase().split(/[-_]/)[0];
  const lang=(aliases.find(a=>a.split(' ').includes(tags))||tags).split(' ');
  let best,rank;
  for(const s of items){
    if(s.type===3)continue;
    const words=s.summary.split(/[^a-z0-9]+/),n=s.peers??0,q=sourceQuality(s.summary);
    const health=s.peers===null?1:n===0?0:2+Math.min(20,Math.floor(n/[1,8,3,2,1,1][q]));
    const score=[Number(!!last&&last===s.key&&!(prefs.reliable&&s.type===1&&s.peers===0)),Number(s.type===2),
      Number(s.peers!==0),lang.some(a=>words.includes(a))?2:words.some(w=>['en','eng','english'].includes(w))?1:0,
      prefs.reliable&&s.type===1?health:0,[0,40,35,20,5,0][q]+Math.min(n,50),n];
    const diff=rank?score.findIndex((x,i)=>x!==rank[i]):-1;
    if(!rank||diff>=0&&score[diff]>rank[diff]){best=s;rank=score}
  }
  return best;
}
function sourcePanel(list,m,v,providers){
  const id=identify(m,v);
  const f={...sourceDefaults,...read('sourceFilters',{})};
  const last=privateMode?null:read('lastSources',{})[id];
  const groups=[],fields=[],bar=el('section','','sourceFilters'),head=el('div','','row');
  const clear=btn('Clear filters',()=>{
    Object.assign(f,sourceDefaults);
    for(const [node,k] of fields)if(k==='hdr')node.checked=false;else node.value=String(f[k]);
    changed();
  });
  const count=el('strong','Sources');count.setAttribute('aria-live','polite');
  head.append(count,clear);
  const pair=el('div','','filterPair'),limits=el('div','','filterPair'),extra=el('div','','filterExtra');
  extra.hidden=true;
  const advanced=btn('Advanced filters',()=>{
    extra.hidden=!extra.hidden;advanced.setAttribute('aria-expanded',String(!extra.hidden));
  });
  advanced.setAttribute('aria-label','Advanced filters');
  advanced.setAttribute('aria-expanded','false');
  function input(k,hint,max){
    const box=el('input');
    box.setAttribute('aria-label',hint);box.placeholder=hint;box.value=f[k];box.autocomplete='off';
    if(max){box.type='number';box.min=0;box.max=max;box.step=k==='gb'?.1:1;box.inputMode=k==='gb'?'decimal':'numeric'}
    else box.maxLength=k==='query'?100:120;
    box.oninput=()=>{
      const n=Math.max(0,Math.min(max,Number(box.value)||0));
      f[k]=max?(k==='peers'?Math.floor(n):n):box.value;changed();
    };
    if(max)box.onblur=()=>{box.value=f[k]};
    fields.push([box,k]);return box;
  }
  for(const [k,options] of [['quality',qualities],['source',transports]]){
    const select=el('select');select.setAttribute('aria-label',k==='quality'?'Quality':'Source type');
    options.forEach((t,i)=>select.add(new Option(t,String(i))));
    select.value=String(f[k]);select.onchange=()=>{f[k]=Number(select.value);changed()};
    fields.push([select,k]);pair.append(select);
  }
  for(const [k,title,max] of [['peers','Minimum seeders',100000],['gb','Maximum GB',5000]]){
    const label=el('label',title);label.append(input(k,title,max));limits.append(label);
  }
  const hdr=option('HDR or Dolby Vision',f,'hdr',changed);
  fields.push([hdr.querySelector('input'),'hdr']);
  extra.append(limits,el('small','Zero removes a limit. Unknown values are excluded when limited.'),hdr,
    input('codec','Codec (HEVC, AV1…)'),input('language','Language keyword'),input('exclude','Exclude keywords, comma separated'));
  bar.append(head,input('query','Filter by provider, language, codec…'),pair,advanced,extra);
  if(prefs.saver)bar.append(el('small','Data saver hides 4K and 1080p. Change this in Settings.'));
  const smart=btn('',()=>{},'smartSource');
  smart.hidden=true;bar.append(smart);list.append(bar);
  function changed(){
    if(!privateMode)write('sourceFilters',f);
    draw();
  }
  async function play(s,b,variants=[]){
    if(s.type===3){if(!playing)bridge.external(s.href.href);else inform('Stop playback before opening another app.');return}
    if(s.type===1){
      let encoded='';
      if(!s.hash){
        b.disabled=true;
        let grant;
        try{
          grant=await authorize(s.href.href,true);
          if(!b.isConnected)return;
          const response=await fetch('/approved/'+grant,{credentials:'omit',cache:'no-store'});
          if(!response.ok)throw Error();
          const bytes=await response.blob();
          if(!bytes.size||bytes.size>2097152)throw Error();
          encoded=await new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onerror=reject;
            reader.onload=()=>resolve(String(reader.result).split(',')[1]);
            reader.readAsDataURL(bytes);
          });
          if(!b.isConnected||!sourceMatches(s,f,prefs.saver))return;
        }catch{inform('Torrent file unavailable or host not approved');return}
        finally{if(grant)bridge.release(grant);b.disabled=false}
      }
      if(list.closest('.drawer')||playing?.torrent){
        const ask=el('section','','panel switchSource');
        list.querySelector('.switchSource')?.remove();
        ask.append(el('h2','Switch torrent source?'),el('p','This stops playback and starts the selected torrent.'),
          btn('Cancel',()=>ask.remove()),btn('Stop and switch',()=>{
            if(!ask.isConnected||!sourceMatches(s,f,prefs.saver))return;
            ask.remove();stopVideo();beginTorrent(main,s.hash||'',encoded,m,v,s.index,s.key);
          },'primary'));
        list.prepend(ask);ask.scrollIntoView({block:'nearest'});
      }else beginTorrent(list,s.hash||'',encoded,m,v,s.index,s.key);
      return;
    }
    b.disabled=true;
    try{
      const token=await authorize(s.href.href,true);
      if(!b.isConnected||!sourceMatches(s,f,prefs.saver)){bridge.release(token);return}
      if(s.adaptive){
        if(room){bridge.release(token);return inform('Choose a direct source for watch parties')}
        startAdaptive(m,v,token,s.key);
      }else playFile(null,m,v,token,null,s.key,variants);
    }catch{inform('Playback host not approved')}
    finally{b.disabled=false}
  }
  function draw(){
    list.querySelector('.switchSource')?.remove();
    const changedKeys=Object.keys(sourceDefaults).filter(k=>f[k]!==sourceDefaults[k]);
    clear.disabled=!changedKeys.length;
    advanced.textContent=changedKeys.some(k=>!['source','quality','query'].includes(k))?'Advanced filters · On':'Advanced filters';
    const visible=[];
    let loaded=false;
    for(const g of groups){
      if(!g.items)continue;
      loaded=true;
      const matches=g.items.filter(s=>(!playing||s.type!==3)&&sourceMatches(s,f,prefs.saver));
      for(const s of matches)visible.push(s);
      g.rows.replaceChildren();
      if(!matches.length)g.rows.append(el('p',g.items.length?'No matching sources.':'No compatible sources found.'));
      let offset=0;
      function more(){
        const fragment=document.createDocumentFragment();
        for(const s of matches.slice(offset,offset+20)){
          const card=el('article','','streamCard'),b=btn('',()=>play(s,b));
          const meta=[s.adaptive?(/\.mpd$/i.test(s.href.pathname)?'DASH':'HLS'):transports[s.type],s.quality!==5&&qualities[s.quality],s.peers!==null&&s.peers+' seeders',
            s.size!==null&&s.size.toFixed(2)+' GB',s.href?.host].filter(Boolean);
          if(last&&last===s.key)b.append(el('small','Last used'));
          if(s.peers>=10&&s.peers===g.popular)b.append(el('small','Popular','popular'));
          b.append(el('small',meta.join(' · ')),el('strong',s.title));
          if(s.label&&s.label!==s.title)b.append(el('span',s.label));
          if(s.type===3)b.append(el('span','Open provider ↗'));
          card.append(b);
          if(window.CielataCast&&!privateMode&&!room&&!playing&&s.type===2&&!s.adaptive&&
             !s.href.search&&/\.(mp4|webm)$/i.test(s.href.pathname)){
            const cast=btn('Cast',async()=>{
              cast.disabled=true;
              try{
                const token=await authorize(s.href.href,true);
                if(!cast.isConnected||privateMode||choosing||room||playing||!sourceMatches(s,f,prefs.saver))bridge.release(token);
                else window.CielataCast.choose(token);
              }catch{inform('Cast host not approved')}
              finally{cast.disabled=false}
            });
            card.append(cast);
          }
          if(s.type===2&&!s.adaptive&&bridge.startTransfer&&!privateMode)card.append(btn('Download',()=>downloadVideo(s.href.href,m,v,null,g.provider.sealed),'downloadSource'));
          fragment.append(card);
        }
        offset+=20;
        if(offset<matches.length){
          const next=btn('Show more · '+(matches.length-offset)+' remaining',()=>{next.remove();more()});
          fragment.append(next);
        }
        g.rows.append(fragment);
      }
      more();
    }
    count.textContent=loaded?'Sources · '+visible.length:'Sources';
    const best=smartSource(visible,last);
    smart.hidden=!best;
    if(best){
      smart.textContent=['Smart Play',best.provider,transports[best.type],best.quality!==5&&qualities[best.quality]].filter(Boolean).join(' · ');
      smart.onclick=()=>{
        const group=groups.find(g=>g.items?.includes(best));
        const variants=prefs.adaptive&&!room&&group?lowerVariants(best,group.items.filter(s=>sourceMatches(s,f,prefs.saver))):[];
        play(best,smart,variants);
      };
    }
  }
  for(const provider of providers){
    const rows=el('div'),g={rows,provider};groups.push(g);
    const load=btn(provider.name,async()=>{
      load.disabled=true;g.items=null;draw();rows.replaceChildren(el('div','','loading'));
      try{
        const manifest=bridge.open(viewer.id,provider.sealed);
        if(!manifest||new URL(manifest).host!==provider.host)throw Error();
        const url=new URL('stream/'+m.type+'/'+id+'.json',manifest);
        const data=await providerData(url.href);
        if(!load.isConnected)return;
        const streams=Array.isArray(data.streams)?data.streams:[];
        g.popular=streams.reduce((n,r)=>Math.max(n,r?sourcePeers(r)||0:0),0);
        const items=streams.map(r=>sourceCandidate(r,provider.name)).filter(Boolean);
        for(let i=0;i<items.length;i+=40){
          if(!load.isConnected)return;
          await Promise.all(items.slice(i,i+40).map(async s=>{if(s.type!==3)s.key=await sourceFingerprint(s)}));
        }
        if(!load.isConnected)return;
        g.items=items;draw();
      }catch{rows.replaceChildren(el('p','Provider unavailable or permission denied.'))}
      finally{load.disabled=false}
    });
    list.append(load,rows);
  }
  draw();
}
function enabledStreams(){
  return read('providers',[]).filter(p=>p.enabled&&(!p.resources||p.resources.includes('stream')));
}
function addSources(actions,m,v){
  if(!bridge)return;
  const list=el('section','','sourceList');
  const toggle=btn('Sources',()=>{
    if(list.childElementCount){if(list.contains(pendingTorrent?.panel||null))cancelTorrent();list.replaceChildren();return}
    const providers=enabledStreams();
    if(!providers.length){
      list.append(btn('Set up stream add-ons',()=>{detail=null;tab='Settings';render();main.lastElementChild.scrollIntoView()}));return;
    }
    sourcePanel(list,m,v,providers);
  });
  actions.classList.add('sourceActions');
  actions.prepend(toggle);actions.append(list);
}
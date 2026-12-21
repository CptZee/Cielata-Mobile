'use strict';
const account=window.CielataAccount;
let authenticated=false,serial=0;
const calls=new Map();
window.serviceReply=(id,status,text)=>{
  const callback=calls.get(id);
  if(!callback)return;
  calls.delete(id);callback(status,text);
};
function service(path,data){
  return new Promise((resolve,reject)=>{
    const id=++serial;
    calls.set(id,(code,text)=>{
      if(code===200){
        try{resolve(JSON.parse(text))}catch{reject(Error('Invalid response'))}
        return;
      }
      if(code===401){authenticated=false;stopAutoSync();disablePersistent()}
      if(code===409){reject(Object.assign(Error('Conflicting change. Refresh before trying again.'),{status:code}));return}
      reject(Error(({0:'',401:'Sign in again or check your credentials.',429:'Please wait a moment and try again.',400:'Check the details you entered.'})[code]??'Could not confirm the request. Refresh before trying again.'));
    });
    if(path==='release')account.checkRelease(id);
    else if(path==='news')account.news(id,data.variety,data.tv);
    else if(path==='login')account.login(id,data);
    else if(path==='delete-user')account.requestDeletion(id);
    else account.call(id,path,data===undefined?'':JSON.stringify(data));
  });
}
let persistentSync=false,lastImport=0;
function disablePersistent(){
  if(persistentSync)account.disableSync();
  persistentSync=false;lastImport=0;
}
function restorePersistent(){
  if(!account?.restore||choosing||privateMode)return;
  if(viewer.kid){account.disableSync();return}
  persistentSync=account.restore(viewer.id);
  if(persistentSync){authenticated=true;readWorkerResult()}
}
function readWorkerResult(currentStatus){
  if(!persistentSync||choosing||viewer.kid||privateMode)return;
  const status=currentStatus??account.syncStatus(viewer.id);
  if(!status){persistentSync=false;authenticated=false;return}
  const time=Number(status.split(':')[0]);
  if(time>lastImport){
    const text=account.syncedLibrary(viewer.id);
    if(text&&importSnapshot(JSON.parse(text)))lastImport=time;
  }
}
function workerSnapshot(){
  return JSON.stringify(mergeSnapshot({titles:[],saved:[],watched:[],progress:{}}));
}
function queueLibrary(now=false){
  if(!persistentSync||!authenticated||choosing||viewer.kid||privateMode)return;
  const queued=account.queue(viewer.id,workerSnapshot(),now);
  if(!queued)inform('Unable to queue library sync');
  return queued;
}
let refreshSyncStatus;
function persistentControls(panel,buttons,message){
  refreshSyncStatus=null;
  if(!account.persist||privateMode)return;
  if(persistentSync){
    let timer;
    const update=()=>{
      clearTimeout(timer);
      if(!panel.isConnected||!persistentSync||document.hidden)return;
      const status=account.syncStatus(viewer.id);
      if(!status){persistentSync=false;authenticated=false;render(scrollY);return}
      const [time,wifi,state]=status.split(':');
      message.textContent='Background sync '+state+' · '+(wifi==='true'?'Unmetered only':'Any connection')+
        ' · '+(Number(time)?'Last synced '+new Date(Number(time)).toLocaleString():'Waiting for first sync');
      readWorkerResult(status);
      timer=setTimeout(update,3000);
    };
    buttons.append(btn('Sync now',()=>{if(queueLibrary(true))inform('Sync queued')}),
      btn('Stop background sync',()=>{disablePersistent();render(scrollY)}));
    refreshSyncStatus=update;
    timer=setTimeout(update,0);return;
  }
  buttons.append(btn('Background sync',()=>{
    if(panel.querySelector('section'))return;
    const ask=el('section','','panel'),settings={wifi:true};
    ask.append(el('h2','Keep this profile signed in?'),
      el('p','Store an encrypted session and library on this device. Android can merge saved titles, watched history and positions after you close the app. Removed saves stay hidden in this profile. Private mode, profile switching or signing out stops future work.'),
      option('Unmetered networks only',settings,'wifi',()=>{}),
      btn('Cancel',()=>ask.remove()),btn('Allow background sync',()=>{
        if(!ask.isConnected||!authenticated||privateMode||choosing)return;
        if(!account.persist(viewer.id,workerSnapshot(),settings.wifi))return inform('Could not enable background sync');
        stopAutoSync();persistentSync=true;render(scrollY);
      },'primary'));
    panel.append(ask);ask.scrollIntoView();
  }));
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)queueLibrary();else{readWorkerResult();refreshSyncStatus?.()}
});
let autoSync=false,syncEpoch=0,syncBusy=false,syncTimer;
function stopAutoSync(){
  autoSync=false;syncEpoch++;clearInterval(syncTimer);
}
async function syncLibrary(automatic=false){
  const epoch=syncEpoch,profile=viewer.id;
  const valid=()=>authenticated&&profile===viewer.id&&!choosing&&!viewer.kid&&
    !privateMode&&syncEpoch===epoch&&(!automatic||autoSync);
  if(!valid()||syncBusy)return false;
  syncBusy=true;
  try{
    for(let attempt=0;attempt<2;attempt++){
      const remote=await service('');
      if(!valid())return false;
      const snapshot=mergeSnapshot(remote.snapshot);
      const unchanged=Object.keys(snapshot).every(k=>
        JSON.stringify(snapshot[k])===JSON.stringify(remote.snapshot[k]));
      if(!automatic||!unchanged){
        try{await service('',{snapshot,revision:remote.revision})}
        catch(e){
          if(e.status===409&&attempt===0&&valid())continue;
          throw e;
        }
      }
      return valid()&&importSnapshot(snapshot);
    }
  }finally{syncBusy=false}
}
async function syncInBackground(){
  if(!autoSync||syncBusy||privateMode||!navigator.onLine)return;
  const epoch=syncEpoch;
  try{
    if(!await syncLibrary(true)&&epoch===syncEpoch&&autoSync)inform('Could not save the merged library');
  }catch(e){
    if(epoch===syncEpoch&&autoSync&&!privateMode)inform('Library sync delayed. Retrying in five minutes.');
  }
}
window.addEventListener('online',syncInBackground);
document.addEventListener('visibilitychange',()=>{if(document.hidden)syncInBackground()});
function signOut(){
  window.CielataCast?.stop();
  disablePersistent();stopAutoSync();
  leaveRoom();
  authenticated=false;
  account?.logout();
  for(const callback of calls.values())callback(0,'');
  calls.clear();
}
function mergeSnapshot(remote){
  const titles=new Map(remote.titles.map(m=>[m.id,m]));
  const watched=new Set(remote.watched),progress={...remote.progress};
  const savedIds=new Set(remote.saved);
  const add=m=>{
    if(!/^tt\d+$/.test(m.id)||!['movie','series'].includes(m.type))return false;
    titles.set(m.id,{id:m.id,name:m.name,type:m.type});return true;
  };
  for(const m of saved)if(add(m))savedIds.add(m.id);
  for(const [id,h] of Object.entries(historyMap)){
    if(!add(h.m))continue;
    if(h.done)watched.add(id);
    if(h.length>0&&h.length<=604800&&(!progress[id]||progress[id].updated<h.time))
      progress[id]={at:Math.floor(h.at),length:Math.floor(h.length),updated:h.time,finished:h.done};
  }
  return {titles:[...titles.values()],saved:[...savedIds],watched:[...watched],progress};
}
async function reviewCloudSave(m,panel){
  const profile=viewer.id,epoch=syncEpoch;
  const valid=()=>panel.isConnected&&authenticated&&!privateMode&&!choosing&&!viewer.kid&&
    !autoSync&&!persistentSync&&viewer.id===profile&&syncEpoch===epoch&&read('removedSaved',{})[m.id];
  if(!valid())return;
  if(syncBusy)return inform('Sync in progress. Try again shortly.');
  syncBusy=true;
  panel.textContent='Checking cloud save...';
  try{
    const {snapshot,revision}=await service('');
    if(!valid())return;
    if(!snapshot?.saved?.includes(m.id)){panel.textContent='No cloud save found.';return}
    const confirm=btn('Remove cloud save',async()=>{
      if(!valid()||!confirm.isConnected)return;
      if(syncBusy)return inform('Sync in progress. Try again shortly.');
      syncBusy=true;
      panel.textContent='Removing cloud save...';
      try{
        await service('',{revision,snapshot:{...snapshot,saved:snapshot.saved.filter(id=>id!==m.id)}});
        if(valid())panel.textContent='Cloud save removed.';
      }catch(e){if(panel.isConnected)panel.textContent=e.message+' Review the cloud save again.'}
      finally{syncBusy=false}
    });
    panel.replaceChildren(el('p','Remove '+m.name+' from the signed-in account? Watch history and playback positions stay.'),confirm,btn('Cancel',()=>panel.replaceChildren()));
  }catch(e){if(panel.isConnected)panel.textContent=e.message||'Unable to check cloud save.'}
  finally{syncBusy=false}
}
function importSnapshot(snapshot){
  const titles=new Map(snapshot.titles.map(m=>[m.id,{...m,poster:'https://images.metahub.space/poster/small/'+m.id+'/img'}]));
  const next=saved.slice(),history={...historyMap};
  const existing=new Set(saved.map(m=>m.id));
  const removed=read('removedSaved',{});
  for(const id of snapshot.saved)if(!removed[id]&&!existing.has(id)&&titles.has(id))next.push(titles.get(id));
  const done=new Set(snapshot.watched);
  for(const id of new Set([...done,...Object.keys(snapshot.progress||{})])){
    const [base,s,e]=id.split(':'),m=titles.get(base),p=snapshot.progress?.[id];
    if(!m)continue;
    if(history[id] && (!p||history[id].time>=p.updated))continue;
    history[id]={m,season:s?Number(s):undefined,episode:e?Number(e):undefined,at:p?.at||0,
      length:p?.length||0,done:p?p.finished:true,time:p?.updated||0};
  }
  if(!write('library',next))return false;
  saved=next;
  if(!write('history',history))return false;
  historyMap=history;return true;
}
function releasePanel(){
  if(!account?.checkRelease||privateMode||viewer.kid)return;
  const panel=el('section','','panel'),result=el('p');
  result.setAttribute('aria-live','polite');
  const check=btn('Check for updates',async()=>{
    check.disabled=true;result.textContent='Checking GitHub...';
    try{
      const release=await service('release');
      if(!panel.isConnected||privateMode||choosing)return;
      if(release==='current')result.textContent='No newer stable release is available.';
      else{
        result.textContent='Version '+release+' is available. ';
        result.append(btn('View release on GitHub',()=>account.openRelease(release)));
      }
    }catch{result.textContent='Could not check GitHub. Try again later.'}
    finally{check.disabled=false}
  });
  panel.append(el('h2','Cielata '+account.installedVersion()),
    el('p','Checking contacts GitHub and shares your IP address. Updates are never installed automatically.'),check,result);
  main.append(panel);
}
function accountPanel(){
  if(!account)return;
  const panel=el('section','','panel'),message=el('p'),buttons=el('div','','row');
  panel.append(el('h2','Cielata account'),buttons,message);
  if(!authenticated){
    message.textContent='Optional. Sign in for discussions and library sharing.';
    for(const create of [false,true]){
      buttons.append(btn(create?'Create account':'Sign in',async()=>{
        buttons.inert=true;
        try{
          await service('login',create);authenticated=true;render(scrollY);
        }catch(e){message.textContent=e.message}
        finally{buttons.inert=false}
      },create?'':'primary'));
    }
  }else{
    buttons.append(btn('Sign out',()=>{signOut();render(scrollY)}));
    message.textContent=privateMode?'Sharing is paused in private mode.':autoSync?'Automatic sync is on for this session.':'Signed in for this session. Library sharing is manual.';
    persistentControls(panel,buttons,message);
    if(!privateMode&&account.requestDeletion)buttons.append(btn('Delete cloud account',async()=>{
      if(autoSync||persistentSync)return inform('Stop automatic and background sync first.');
      if(syncBusy)return inform('Wait for sync to finish.');
      buttons.inert=true;
      try{
        const result=await service('delete-user');
        if(!panel.isConnected)return;
        if(result.deleted){signOut();render();inform('Cloud account deleted. Local profile retained.')}
        else message.textContent='Check your email for verification. Deletion is not confirmed.';
      }catch(e){if(panel.isConnected&&e.message)message.textContent='Deletion unconfirmed. Check your account or contact support.'}
      finally{buttons.inert=false}
    }));
    if(!privateMode&&!persistentSync)buttons.append(btn(autoSync?'Stop automatic sync':'Automatic sync',()=>{
      if(autoSync){stopAutoSync();render(scrollY);return}
      if(panel.querySelector('section'))return;
      const ask=el('section','','panel');
      ask.append(el('h2','Sync this profile automatically?'),
        el('p','Merge saved titles, watched status, positions and timestamps with your account now, every five minutes, on reconnect and when leaving the app. Works while this session is running. Local files and bookmarks stay here. Sign out, change profiles or enter private mode to stop.'),
        btn('Cancel',()=>ask.remove()),btn('Enable for this session',()=>{
          if(!authenticated||privateMode||!ask.isConnected)return;
          autoSync=true;syncTimer=setInterval(syncInBackground,300000);
          render(scrollY);syncInBackground();
        },'primary'));
      panel.append(ask);ask.scrollIntoView();
    }));
    if(!privateMode&&!persistentSync)buttons.append(btn('Merge library',()=>{
      const confirm=el('section','','panel');
      const epoch=viewer.id;
      confirm.append(el('h2','Merge with this account?'),el('p','This exchanges saved titles, watched status, playback positions and timestamps with Cielata and other devices on this account. The latest position wins. Local files, add-ons and bookmarks stay on this device.'),
        btn('Cancel',()=>confirm.remove()),btn('Agree and merge',async()=>{
          confirm.inert=true;message.textContent='Merging…';
          try{
            const merged=await syncLibrary();
            if(confirm.isConnected&&viewer.id===epoch&&authenticated&&!privateMode){
              if(merged)inform('Library merged');
              message.textContent=merged?'Cloud copy updated.':'Merge incomplete. Try again.';
            }
          }catch(e){message.textContent=e.message}
          finally{confirm.remove()}
        },'primary'));
      if(panel.querySelector('section'))return;
      panel.append(confirm);confirm.scrollIntoView();
    },'primary'));
  }
  main.append(panel);
}
function discussion(m){
  if(!account||!authenticated||privateMode)return;
  const panel=el('section','','panel'),tabs=el('div','','tabs'),body=el('div');
  panel.append(el('h2','Community'),tabs,body);main.append(panel);
  let channel='',version=0;
  function open(name){
    channel=name;
    tabs.replaceChildren(segments(['Spoiler-free comments','Reviews'],name==='reviews'?'Reviews':'Spoiler-free comments',v=>open(v==='Reviews'?'reviews':'comments')));
    const form=el('section','','composer'),text=el('textarea'),message=el('p'),list=el('div'),review=channel==='reviews';
    let rating=read('ratings',{})[m.id]||0,replyTo='';
    const replying=el('div','','row');form.append(replying);
    text.placeholder=review?'Write a review…':'Add a spoiler-free comment…';
    text.maxLength=750;text.rows=3;text.setAttribute('aria-label',text.placeholder);
    const submit=btn(review?'Post review':'Comment',()=>run('post'),'primary');
    if(review){
      const stars=el('div','','stars');
      function draw(){
        stars.replaceChildren(el('span','Rating'));
        for(let i=1;i<=5;i++)stars.append(btn(i<=rating?'★':'☆',()=>{rating=i;draw()}));
      }
      draw();form.append(stars,el('p','Reviews may contain spoilers.'));
    }
    const search=el('input'),order=el('select');
    search.type='search';search.placeholder='Search posts or authors';
    search.setAttribute('aria-label',search.placeholder);order.setAttribute('aria-label','Discussion order');
    order.append(new Option('Recent','recent'),new Option('Most liked','likes'),new Option('My posts','mine'));
    function filter(){
      const rows=[...list.children],term=search.value.trim().toLowerCase();
      rows.sort((a,b)=>order.value==='likes'?Number(b.dataset.likes)-Number(a.dataset.likes):Number(a.dataset.index)-Number(b.dataset.index));
      for(const row of rows){
        row.hidden=(order.value==='mine'&&row.dataset.mine!=='true')||!row.dataset.search.includes(term);
        list.append(row);
      }
      message.textContent=rows.length&&!rows.some(row=>!row.hidden)?'No matching posts.':rows.length?'':'No posts yet.';
    }
    search.oninput=order.onchange=filter;
    form.append(text,submit);body.replaceChildren(form,search,order,btn('Refresh posts',()=>run('list')),message,list);
    async function run(action,id){
      if(action==='post'&&(!text.value.trim()||(review&&!rating))){message.textContent='Complete your post first.';return}
      const ticket=++version;
      body.inert=true;message.textContent='';
      try{
        const data=await service('discussion',{media:m.id,action,channel,id,seconds:0,...(action==='post'?{body:(replyTo?'[Reply #'+replyTo+']\n':'')+text.value.trim(),score:rating*2}:{})});
        if(ticket!==version||!body.isConnected)return;
        if(action==='post'){text.value='';replyTo='';replying.replaceChildren()}
        list.replaceChildren();
        for(const post of data.posts){
          const row=el('article','','post'),controls=el('div','','tabs');
          row.dataset.likes=String(Number(post.likes)||0);row.dataset.mine=String(!!post.mine);
          row.dataset.index=String(list.children.length);
          row.dataset.search=(post.handle+' '+post.body).toLowerCase();
          row.append(el('small',(post.mine?'You':'@'+post.handle)+(review?' · '+post.score/2+'/5':'')),el('p',post.body));
          if(!review)controls.append(btn('Reply',()=>{
            replyTo=/^\[Reply #(\d+)\]\n/.exec(post.body)?.[1]||post.id;
            replying.replaceChildren(el('span','Replying to @'+post.handle),btn('Cancel',()=>{replyTo='';replying.replaceChildren()}));
            text.focus();text.scrollIntoView({block:'center'});
          }));
          if(post.mine)controls.append(btn('Delete',()=>run('delete',String(post.id))));
          else controls.append(btn((post.liked?'Unlike':'Like')+' · '+post.likes,()=>run(post.liked?'unlike':'like',String(post.id))),btn('Report',()=>run('report',String(post.id))));
          row.append(controls);list.append(row);
        }
        filter();
      }catch(e){message.textContent=e.message}
      finally{if(ticket===version)body.inert=false}
    }
    run('list');
  }
  tabs.append(btn('Spoiler-free comments',()=>open('comments')),btn('Reviews',()=>open('reviews')));
}
let room=null;
function partyKey(){
  return [...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function partyVideo(r){
  return playing&&playing.id===(r.title?.episode||r.title?.id)?playing.video:null;
}
function leaveRoom(){
  const r=room;if(!r)return;
  room=null;clearTimeout(r.timer);
  if(r.lan){
    if(!r.host)r.video?.pause();
    r.lan.close();return;
  }
  service('room',{action:'leave',name:r.name,code:r.code}).catch(()=>{});
}
async function tick(r){
  if(r!==room)return;
  const video=partyVideo(r),text=r.queue.shift();
  const data={action:r.creating?'create':'tick',code:r.code,name:r.name,text};
  if(r.creating)data.title=r.title;
  if(r.host)data.clock={ready:!!video&&video.readyState>=2,playing:!!video&&!video.paused,pos:video?.currentTime||0};
  try{
    const result=await service('room',data);
    if(r!==room)return;
    r.title=result.title;r.creating=false;r.info=result;r.failures=0;
    const v=partyVideo(r);
    if(!r.host&&v&&v.readyState>=2){
      if(result.clock.ready&&Math.abs(v.currentTime-result.clock.pos)>2)v.currentTime=result.clock.pos;
      if(!result.clock.ready||!result.clock.playing)v.pause();
      else if(v.paused)v.play().catch(()=>{});
    }
    if(!r.started){r.started=true;render()}
    r.update?.();
  }catch(e){
    if(r!==room)return;
    if(!r.started||++r.failures>3){
      room=null;inform(e.message||'Room unavailable');render();return;
    }
    if(!r.host)partyVideo(r)?.pause();
    inform(text?'Message unconfirmed. Check room chat.':'Reconnecting to room…');
  }
  if(r===room)r.timer=setTimeout(()=>tick(r),r.failures?4000:1800);
}
// One invited peer, no relay or signaling service. Only accept local host candidates.
function lanSignal(sdp){
  if(/[^\x20-\x7e\r\n]|\r(?!\n)/.test(sdp))throw Error();
  const lines=sdp.split(/\r?\n/);
  const local=address=>/^(10\.\d{1,3}|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}$/.test(address)||
    /^[a-z0-9-]+\.local$/i.test(address)||/^f[cd][a-f\d]{2}:[a-f\d:]+$/i.test(address);
  if(sdp.length>16000||lines.filter(l=>l.startsWith('m=')).length!==1||
    !lines.some(l=>l.startsWith('m=application ')&&l.endsWith(' UDP/DTLS/SCTP webrtc-datachannel')))throw Error();
  const out=lines.filter(l=>{
    if(!l.startsWith('a=candidate:'))return !/candidate:/i.test(l);
    const fields=l.split(' ');
    return fields[2]?.toLowerCase()==='udp'&&fields[7]==='host'&&local(fields[4]);
  });
  if(!out.some(l=>l.startsWith('a=candidate:')))throw Error();
  return out.map(l=>l.startsWith('c=')?'c=IN IP4 0.0.0.0':l).join('\r\n');
}
function createLan(host){
  if(room||privateMode||viewer.kid||choosing)return;
  let pc;
  try{pc=new RTCPeerConnection({iceServers:[]})}catch{return inform('Local connections unavailable')}
  const r=room={lan:pc,host,chat:[],status:'Preparing connection...',signal:''};
  const update=text=>{if(room===r){r.status=text;r.refresh?.()}};
  const fail=()=>update('Connection failed. Check the code and Wi-Fi, then leave and try again.');
  const send=payload=>{
    if(r.channel?.readyState==='open'&&r.channel.bufferedAmount<16384)r.channel.send(JSON.stringify(payload));
  };
  r.send=send;
  function attach(channel){
    if(room!==r||r.channel||channel.label!=='cielata'){channel.close();return}
    r.channel=channel;
    channel.onopen=()=>{
      if(room!==r)return;
      r.started=true;render();
      if(host){
        const clock=()=>{
          if(room!==r)return;
          const v=r.video===playing?.video?r.video:null;
          if(v&&v.readyState>=1&&!v.seeking){
            send({ready:true,position:v.currentTime,play:!v.paused&&v.readyState>=2});
          }else send({ready:false,play:false});
          r.timer=setTimeout(clock,1000);
        };
        clock();
      }
    };
    channel.onclose=()=>{
      if(room!==r)return;
      leaveRoom();render();inform('LAN party disconnected');
    };
    channel.onmessage=e=>{
      if(room!==r||typeof e.data!=='string'||e.data.length>4096)return;
      let msg;try{msg=JSON.parse(e.data)}catch{return}
      if(typeof msg?.chat==='string'){
        r.chat.push((host?'Guest: ':'Host: ')+msg.chat.slice(0,300));r.chat=r.chat.slice(-50);r.refresh?.();return;
      }
      const v=r.video;
      if(host||document.hidden||!v||v!==playing?.video||v.readyState<1)return;
      if(msg?.ready===false){clearTimeout(r.timer);v.pause();return}
      if(!Number.isFinite(msg?.position)||msg.position<0||typeof msg.play!=='boolean')return;
      clearTimeout(r.timer);
      // Avoid leaving the guest running if the host disappears without closing the channel.
      r.timer=setTimeout(()=>{if(room===r&&r.video===v)v.pause()},5000);
      if(Math.abs(v.currentTime-msg.position)>1.5)v.currentTime=Math.max(0,Math.min(v.duration,msg.position));
      if(msg.play===true){if(v.paused)v.play().catch(()=>{})}
      else v.pause();
    };
  }
  pc.onconnectionstatechange=()=>{
    if(room!==r)return;
    if(['failed','disconnected'].includes(pc.connectionState)){
      if(!host)r.video?.pause();
      if(pc.connectionState==='failed'){leaveRoom();render();inform('LAN connection failed')}
    }
  };
  async function local(description){
    await pc.setLocalDescription(description);
    if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
      const timer=setTimeout(resolve,5000);
      pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);resolve()}};
    });
    if(room!==r)return;
    r.signal=btoa(lanSignal(pc.localDescription.sdp));
    update(host?'Share this invitation privately and enter the reply.':'Return this reply to the host.');
  }
  r.accept=async code=>{
    try{
      if(code.length>24000)throw Error();
      await pc.setRemoteDescription({type:host?'answer':'offer',sdp:lanSignal(atob(code.trim()))});
      if(!host)await local(await pc.createAnswer());
      else if(!r.started)update('Connecting...');
    }catch{fail()}
  };
  if(host){attach(pc.createDataChannel('cielata'));pc.createOffer().then(local).catch(fail)}
  else{pc.ondatachannel=e=>attach(e.channel);r.status='Paste the host invitation.'}
  render();
}
function lanPanel(r){
  const panel=el('section','','panel'),status=el('p'),box=el('textarea'),input=el('textarea');
  panel.append(el('h2',r.host?'LAN host':'LAN guest'),status);
  if(!r.started){
    box.readOnly=true;box.onclick=()=>box.select();box.setAttribute('aria-label','Your LAN code');
    input.placeholder=r.host?'Paste reply':'Paste invitation';
    const connect=btn('Use code',()=>r.accept(input.value));
    panel.append(box,input,connect);
    r.refresh=()=>{
      status.textContent=r.status;box.value=r.signal;box.hidden=!r.signal;
      input.hidden=connect.hidden=!r.host&&!!r.signal;
    };
  }else{
    const log=el('div','','chat');
    status.textContent='Connected. Choose the same video on both devices. The host controls play, pause and seeking.';
    input.placeholder='LAN message';input.maxLength=300;
    panel.append(btn('Choose party video',()=>chooseFile('video/*',file=>{
      if(room!==r||privateMode||choosing)return;
      playFile(file,{id:'file:'+file.name+':'+file.size,name:file.name,type:'local'});
      r.video=playing.video;if(!r.host)r.video.pause();
    }),'primary'),log,input,btn('Send to peer',()=>{
      const chat=input.value.trim();if(!chat)return;
      r.send({chat});r.chat.push('You: '+chat);r.chat=r.chat.slice(-50);input.value='';r.refresh();
    }));
    r.refresh=()=>log.replaceChildren(...r.chat.map(text=>el('p',text)));
  }
  panel.append(btn('Leave LAN party',()=>{leaveRoom();render()}));main.append(panel);r.refresh();
}
function partyPage(){
  main.append(el('h1','Watch party'));
  if(room?.lan){lanPanel(room);return}
  if(!privateMode&&!room&&window.RTCPeerConnection){
    const panel=el('section','','panel');
    panel.append(el('h2','Local network'),el('p','Pair two viewers on trusted Wi-Fi without an account. Share codes only with the other viewer. They contain local network information. Timing and chat go directly to the peer. Each person opens their own file.'),
      btn('Host LAN party',()=>createLan(true)),btn('Join LAN party',()=>createLan(false)));
    main.append(panel);
  }
  if(!authenticated||privateMode){
    main.append(el('p',privateMode?'Turn off private mode in Settings to join a party.':'Sign in from Settings to watch together.'),
      btn('Settings',()=>{tab='Settings';render()}));return;
  }
  if(room){
    if(!room.started){main.append(el('div','','loading'),btn('Cancel',()=>{leaveRoom();render()}));return}
    const r=room,t=r.title,panel=el('section','','panel'),people=el('p'),chat=el('section','','chat');
    const invite=el('input');invite.readOnly=true;invite.value='cielata://online/'+r.code;invite.setAttribute('aria-label','Private invite');
    invite.onclick=()=>invite.select();
    const title={name:t.name,id:t.id,type:t.kind};
    const ep=t.episode?.split(':');
    const v=ep?.length===3?{season:Number(ep[1]),episode:Number(ep[2])}:null;
    const actions=el('div','','row');
    actions.append(playButton(title,v));addSources(actions,title,v);
    panel.append(el('small',r.host?'HOST':'GUEST'),el('h2',t.name+(v?' · S'+v.season+' E'+v.episode:'')),people,
      el('p','Each viewer chooses their own video. The host controls playback.'),actions,
      el('small','PRIVATE INVITE'),invite,btn(r.host?'End party':'Leave party',()=>{leaveRoom();render()}));
    const form=el('form'),input=el('input');input.placeholder='Message the room';input.maxLength=300;
    form.append(input,el('button','Send','primary'));
    form.onsubmit=e=>{e.preventDefault();if(input.value.trim()&&r.queue.length<5){r.queue.push(input.value.trim());input.value=''}};
    main.append(panel,el('h2','Room chat'),chat,form);
    r.update=()=>{
      if(!panel.isConnected)return;
      people.textContent=Object.values(r.info.people).join(' · ');
      const follow=chat.scrollHeight-chat.clientHeight-chat.scrollTop<28;
      chat.replaceChildren(...r.info.chat.map(([who,text])=>el('p',who+' · '+text)));
      if(follow)chat.scrollTop=chat.scrollHeight;
    };r.update();return;
  }
  const panel=el('section','','panel'),name=el('input'),invite=el('input');
  name.value=viewer.name;name.maxLength=24;name.setAttribute('aria-label','Display name');
  invite.placeholder='Paste a cielata://online/ invite';invite.setAttribute('aria-label','Invite link');
  panel.append(el('h2','Join friends'),el('p','Your display name, messages and playback timing are shared through Cielata. Invites are private.'),
    name,invite,btn('Join party',()=>{
      const match=/^cielata:\/\/online\/([a-f0-9]{32})$/.exec(invite.value.trim());
      if(!match||!name.value.trim())return inform('Check the invite link and display name');
      room={name:name.value.trim(),code:match[1],host:false,queue:[],failures:0};render();tick(room);
    },'primary'));
  main.append(panel,el('h2','Host a party'),el('p','Choose a movie or episode, then tap Watch party.'));
}
function hostButton(actions,m,v){
  if(!authenticated||privateMode||room)return;
  actions.append(btn('Watch party',()=>{
    const ask=el('section','','panel confirm');
    ask.append(el('p','Host as '+viewer.name+'? Share this title, display name, timing and room messages with invited viewers. Hosting replaces any existing party on this account.'),
      btn('Cancel',()=>ask.remove()),btn('Start party',()=>{
        room={code:partyKey(),host:true,creating:true,name:viewer.name,queue:[],failures:0,
          title:{name:m.name,kind:m.type,id:m.id,episode:v?identify(m,v):''}};
        tab='Party';detail=null;render();tick(room);
      },'primary'));
    if(!actions.querySelector('.confirm'))actions.append(ask);
  },'host'));
}
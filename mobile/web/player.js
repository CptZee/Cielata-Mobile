'use strict';
let playing=null,adaptiveSession=null,adaptiveId=0,translationId=0;
window.translationResult=(id,result)=>playing?.translated?.(id,result);
function startAdaptive(m,v,token,sourceKey){
  stopVideo();cancelTorrent();
  const previous=historyMap[identify(m,v)];
  const start=previous&&!previous.done?Math.floor(previous.at*1000):0;
  adaptiveSession={id:++adaptiveId,m,v,profile:viewer.id,sourceKey,hidden:privateMode};
  window.CielataAdaptive.open(adaptiveId,token,start,!!prefs.saver,prefs.audio||'en',!!prefs.gestures,!!prefs.retry);
}
window.adaptiveProgress=(id,at,length,closed,error)=>{
  const s=adaptiveSession;
  if(!s||id!==s.id)return;
  if(closed)adaptiveSession=null;
  if(choosing||viewer.id!==s.profile)return;
  if(!s.hidden&&!privateMode&&at>0&&length>0&&s.lastAt!==at){
    s.lastAt=at;
    remember(s.m,s.v,at/1000,length/1000,at>=length*.95);
    if(s.sourceKey){
      const last=read('lastSources',{});last[identify(s.m,s.v)]=s.sourceKey;
      write('lastSources',last);s.sourceKey=null;
    }
  }
  if(error==='network')inform('Connection lost. Reopen the stream when online.');
  else if(error)inform('Adaptive playback unavailable. Try another source on the approved host.');
};
const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':');
function chooseFile(accept,done){
  if(choosing||viewer.kid)return;
  const input=el('input');input.type='file';input.accept=accept;
  input.onchange=()=>{if(input.files[0])done(input.files[0])};
  input.click();
}
function pickVideo(m,v){
  const id=viewer.id;
  chooseFile('video/*',file=>{
    if(viewer.id!==id)return;
    if(!m||m.type==='local')m={id:'file:'+file.name+':'+file.size,name:file.name,type:'local'};
    playFile(file,m,v);
  });
}
function playButton(m,v){
  const p=historyMap[identify(m,v)];
  return btn(p?.at&&!p.done?'Resume at '+clock(p.at):'Play local file',()=>pickVideo(m,v),'primary');
}
function stopVideo(){playing?.close()}
function playerBack(){
  if(!playing||playing.mini)return false;
  if(prefs.mini)playing.minimize();else stopVideo();
  return true;
}
window.pauseVideo=()=>playing?.suspend();
window.pipUnavailable=()=>inform('Picture-in-picture is unavailable');
window.pipChanged=active=>{playing?.cancelSeek?.();playing?.box.classList.toggle('pip',active)};
function parseSubtitles(text){
  const cues=[];
  const seconds=t=>t.replace(',','.').split(':').reduce((n,s)=>n*60+Number(s),0);
  for(const chunk of text.replace(/\r/g,'').split(/\n\s*\n/)){
    const lines=chunk.split('\n'),i=lines.findIndex(l=>l.includes('-->'));
    if(i<0)continue;
    const [a,b]=lines[i].split('-->').map(s=>seconds(s.trim().split(/\s/)[0]));
    const body=lines.slice(i+1).join('\n').replace(/<[^>]+>/g,'');
    if(Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a&&body)cues.push({a,b,body});
  }
  return cues.sort((x,y)=>x.a-y.a);
}
function playFile(file,m,v,token,pack=null,sourceKey=null,variants=[]){
  if(choosing || (viewer.kid&&!sharedDownloads(m).some(x=>'offline/'+x.name===token&&identify(m,x.v)===identify(m,v))))return;
  stopVideo();
  cancelTorrent();
  const torrent=token?.startsWith('swarm/');
  const id=identify(m,v),previous=historyMap[id],url=torrent||token?.startsWith('offline/')?'/'+token:token?'/approved/'+token:URL.createObjectURL(file);
  const box=el('section','','screen'),video=el('video'),caption=el('div','','caption');
  const top=el('div','','playerTop'),bottom=el('div','','playerBottom'),controls=el('div','','transport');
  const seek=el('input'),time=el('small'),message=el('p','','playMessage'),drawer=el('section','','drawer');
  const label=m.name+(v?' · S'+v.season+' E'+v.episode+' · '+(v.title||v.name||''):'');
  let cues=[],hideTimer,stallTimer,last=0,closed=false,subtitles=true;
  const state=playing={id,video,box,torrent,mini:false,close,minimize};
  const peers=el('small','','peerStats');
  function syncStats(){
    peers.textContent='';
    if(torrent)torrents.statistics?.(token.slice(6),!!prefs.stats&&!document.hidden);
  }
  state.peerStats=(key,data)=>{
    if(!torrent||!prefs.stats||token!=='swarm/'+key)return;
    const [count,down,up]=data.split(',').map(Number);
    const rate=n=>n<1048576?Math.round(n/1024)+' KB/s':(n/1048576).toFixed(1)+' MB/s';
    peers.textContent=count+' peers · ↓ '+rate(down)+' · ↑ '+rate(up);
  };
  syncStats();
  const native=()=>window.CielataPlayer?.state(!closed&&!video.paused,!closed&&!state.mini);
  let lastSaved;
  function save(){
    if(!Number.isFinite(video.duration)||video.currentTime<=0)return;
    const done=video.ended||video.currentTime/video.duration>=.95;
    const checkpoint=[video.currentTime,video.duration,done].join('/');
    if(checkpoint===lastSaved)return;
    lastSaved=checkpoint;
    remember(m,v,video.currentTime,video.duration,done);
  }
  function close(){
    if(closed)return;
    if(room?.lan&&room.video===video)room.video=null;
    if(state.translated)window.CielataTools?.cancelTranslation();
    cancelRecovery();
    document.removeEventListener('visibilitychange',visibility);
    state.cancelSeek?.();clearTimeout(sleepTimer);clearTimeout(stallTimer);endScrub();clearNext();save();closed=true;context?.close();clearTimeout(hideTimer);video.pause();
    video.removeAttribute('src');video.load();if(torrent)torrents.stop(token.slice(6));else if(token)bridge.release(token);else URL.revokeObjectURL(url);
    box.remove();document.body.classList.remove('watching');playing=null;native();
  }
  function minimize(){
    state.cancelSeek?.();endScrub();drawer.hidden=true;state.mini=true;box.classList.add('mini');document.body.classList.remove('watching');native();
  }
  function expand(){
    state.mini=false;box.classList.remove('mini');document.body.classList.add('watching');native();wake();
  }
  function wake(){
    box.classList.remove('idle');clearTimeout(hideTimer);
    if(pointer===null&&!video.paused&&!state.mini&&drawer.hidden)hideTimer=setTimeout(()=>box.classList.add('idle'),3500);
  }
  function seekTo(t){if(Number.isFinite(video.duration)){video.currentTime=Math.max(0,Math.min(t,video.duration));wake()}}
  function start(){
    video.play().catch(e=>{
      if(!closed&&!video.error&&e.name!=='AbortError')message.textContent='Tap Play or choose a compatible video file.';
    });
  }
  function toggle(){
    if(failed){retryStream();return}
    if(video.paused)start();else video.pause();
  }
  const skip=btn('Skip',()=>{if(skip.to)seekTo(skip.to)},'skip');
  skip.hidden=true;
  const timings=read('timings',{}),ranges=timings[id]||{};
  let offset=0,context,bands,voice,retried=false,retryPosition=null;
  function adjust(){
    if(!context)return;
    const gains=prefs.gains||[];
    bands.forEach((band,i)=>band.gain.value=prefs.eq?(gains[i]||0):0);
    voice.gain.value=prefs.dialogue?5:0;
  }
  function activateAudio(){
    if(!window.AudioContext)return;
    if(!context){
      context=new AudioContext();
      const source=context.createMediaElementSource(video);
      bands=[80,250,1000,4000,12000].map(hz=>{
        const band=context.createBiquadFilter();
        band.type='peaking';band.frequency.value=hz;band.Q.value=1.1;return band;
      });
      voice=context.createBiquadFilter();voice.type='peaking';voice.frequency.value=2200;voice.Q.value=.7;
      let node=source;
      for(const effect of [...bands,voice]){node.connect(effect);node=effect}
      node.connect(context.destination);
    }
    context.resume().catch(()=>inform('Audio effects unavailable'));adjust();
  }
  function extras(){
    if(cues.length){
      const line=el('div','','row'),value=el('span');
      const shift=d=>{offset=Math.round((offset+d)*10)/10;value.textContent=offset+' s';update()};
      shift(0);line.append(btn('−0.5 s',()=>shift(-.5)),value,btn('+0.5 s',()=>shift(.5)));
      drawer.append(el('h2','Subtitle delay'),line);
    }
    const tracks=Array.from(video.audioTracks||[]);
    if(tracks.length>1){
      drawer.append(el('h2','Audio track'));
      for(const track of tracks){
        const b=btn(track.label||track.language||'Audio',()=>{
          tracks.forEach(t=>t.enabled=t===track);
          if(track.language){prefs.audio=track.language;write('preferences',prefs)}
          showTools();
        });
        b.setAttribute('aria-pressed',String(track.enabled));drawer.append(b);
      }
    }
    const opts=el('section');
    opts.append(el('h2','Playback extras'));
    for(const [field,name] of Object.entries({bigSubs:'Larger subtitles',stats:'Buffer statistics',mini:'Keep playing while browsing',retry:'Retry a failed stream once',autoSkip:'Auto-skip marked segments',dialogue:'Dialogue boost',eq:'Equalizer'})){
      opts.append(option(name,prefs,field,()=>{
        write('preferences',prefs);applyPrefs();
        if(field==='dialogue'||field==='eq')activateAudio();
        if(field==='stats'){syncStats();update()}
        if(field==='eq')showTools();
      }));
    }
    if(prefs.eq){
      const values=prefs.gains??=[0,0,0,0,0];
      ['80 Hz','250 Hz','1 kHz','4 kHz','12 kHz'].forEach((freq,i)=>{
        const slider=el('input'),line=el('label','','band'),text=el('small',values[i]+' dB');
        slider.type='range';slider.min=-10;slider.max=10;slider.value=values[i];
        slider.oninput=()=>{values[i]=Number(slider.value);text.textContent=slider.value+' dB';adjust()};
        slider.onchange=()=>write('preferences',prefs);
        line.append(el('span',freq),slider,text);opts.append(line);
      });
    }
    drawer.append(opts,el('h2','Skip timing'),el('p','Pause at a boundary and set its time for this video.'));
    const actions=el('div','','tabs');
    for(const [key,name] of Object.entries({start:'Intro start',end:'Intro end',outro:'Credits'})){
      actions.append(btn(name+(ranges[key]!=null?' · '+clock(ranges[key]):''),()=>{
        ranges[key]=Math.floor(video.currentTime);timings[id]=ranges;
        if(!privateMode)write('timings',timings);showTools();
      }));
    }
    actions.append(btn('Reset',()=>{
      for(const k of Object.keys(ranges))delete ranges[k];
      if(!privateMode){delete timings[id];write('timings',timings)}showTools();
    }));
    drawer.append(actions);
    if(authenticated&&!privateMode&&m.type!=='local'){
      const runtime=Math.floor(video.duration);
      const use=data=>{
        for(const segment of data.segments||[]){
          if(segment.votes<2)continue;
          if(segment.kind==='intro'){ranges.start=segment.start;ranges.end=segment.end}
          if(segment.kind==='outro')ranges.outro=segment.start;
        }
        showTools();
      };
      drawer.append(el('p','Shared timing requests send this title or episode ID and duration. Sharing also sends your marked times. Only timings with two or more matching votes are loaded.'));
      const share=async(kind,start,end)=>{
        try{
          const data=await service('timings',{media:id,runtime,action:kind?'submit':'list',kind,start,end});
          if(closed)return;
          if(!kind)use(data);
          inform(kind?'Timing shared':data.segments.some(x=>x.votes>=2)?'Timings loaded':'No matching timings yet');
        }catch(e){inform(e.message)}
      };
      drawer.append(btn('Load community timings',()=>share()));
      if(ranges.end>(ranges.start||0))drawer.append(btn('Share intro',()=>share('intro',ranges.start||0,ranges.end)));
      if(ranges.outro>0)drawer.append(btn('Share credits',()=>share('outro',ranges.outro,runtime)));
    }
  }
  function showPack(){
    if(!pack||room||viewer.kid)return;
    clearNext();drawer.hidden=false;wake();
    drawer.replaceChildren(btn('Done',()=>{drawer.hidden=true;wake()},'primary'),el('h2','Torrent files'));
    torrentPicker(drawer,pack,f=>{
      const tag=episodeTag(f.name);
      const series=m.type==='series'&&tag;
      const episode=series?m.videos?.find(e=>e.season===tag.season&&e.episode===tag.episode)||{...tag,title:f.name}:null;
      drawer.replaceChildren(el('h2','Switch video?'),el('p',f.name),el('p','This stops the current torrent and opens the selected file.'),
        btn('Cancel',showPack),btn('Stop and switch',()=>{
          if(room||closed)return;
          close();
          beginTorrent(main,pack.hash,pack.encoded||'',series?m:null,episode,f.index);
        },'primary'));
      drawer.scrollTop=0;
    },pack.selected.index);
    drawer.scrollTop=0;
  }
  let sleepTimer,sleepUntil=0;
  function setSleep(minutes){
    clearTimeout(sleepTimer);
    sleepUntil=minutes===-1?Infinity:minutes?Date.now()+minutes*60000:0;
    if(minutes>0)sleepTimer=setTimeout(()=>{
      if(closed)return;
      setSleep(0);clearNext();
      if(torrent){close();render(scrollY);inform('Sleep timer stopped the torrent');return}
      state.suspend();save();wake();message.textContent='Sleep timer finished';
    },minutes*60000);
    if(!drawer.hidden)showTools();
  }
  const languages={en:'English',es:'Spanish',fr:'French',de:'German',it:'Italian',pt:'Portuguese',ja:'Japanese',ko:'Korean',zh:'Chinese',hi:'Hindi',tl:'Tagalog',ar:'Arabic'};
  let originalCues;
  function translationControls(){
    if(!cues.length||!window.CielataTools?.translate)return;
    if(originalCues){
      drawer.append(btn('Original subtitles',()=>{cues=originalCues;originalCues=null;update();showTools()}));return;
    }
    if(state.translated){
      drawer.append(el('p','Preparing translation on this device...'),btn('Cancel translation',()=>{
        window.CielataTools.cancelTranslation();state.translated=null;showTools();
      }));return;
    }
    const select=(label,code)=>{
      const input=el('select');input.setAttribute('aria-label',label);
      for(const [id,name] of Object.entries(languages))input.append(new Option(name,id));
      input.value=code;return input;
    };
    const from=select('Subtitle language','en'),to=select('Translate into','es');
    drawer.append(el('h2','Translate subtitles'),el('p','Choose the original and target languages. Google language models download over Wi-Fi. Text stays on this device.'),from,to,btn('Translate on device',()=>{
      if(from.value===to.value)return inform('Choose two different languages');
      const ticket=++translationId,source=cues;
      state.translated=(n,data)=>{
        if(n!==ticket)return;
        state.translated=null;
        if(cues===source&&data){
          const lines=JSON.parse(data);
          originalCues=source;cues=source.map((c,i)=>({...c,body:lines[i]}));subtitles=true;update();
        }else if(!data)inform('Translation unavailable. Check Wi-Fi and subtitle size.');
        if(!drawer.hidden)showTools();
      };
      window.CielataTools.translate(ticket,from.value,to.value,JSON.stringify(cues.map(c=>c.body)));showTools();
    }));
  }
  function showTools(){
    clearNext();
    drawer.hidden=false;wake();drawer.replaceChildren(btn('Done',()=>{drawer.hidden=true;wake()},'primary'),el('h2','Playback speed'));
    if(!room){
      const timer=el('div','','tabs');
      for(const n of [15,30,60])timer.append(btn(n+' min',()=>setSleep(n)));
      timer.append(btn('End of video',()=>setSleep(-1)));
      const status=sleepUntil===Infinity?' at end':sleepUntil?' at '+new Date(sleepUntil).toLocaleTimeString():'';
      if(sleepUntil)timer.append(btn('Cancel timer',()=>setSleep(0)));
      drawer.insertBefore(el('h2','Sleep timer'+status),drawer.lastChild);
      drawer.insertBefore(timer,drawer.lastChild);
    }
    const speeds=el('div','','tabs');
    for(const rate of [.5,.75,1,1.25,1.5,2]){
      const b=btn(rate+'×',()=>{video.playbackRate=rate;showTools()});
      b.setAttribute('aria-pressed',String(video.playbackRate===rate));speeds.append(b);
    }
    if(!viewer.kid&&bridge&&m.type!=='local'&&enabledStreams().length){
      drawer.append(btn('Change source',()=>{
        const panel=el('section','','sourceList');
        drawer.replaceChildren(btn('Back to playback settings',showTools),panel);
        sourcePanel(panel,m,v,enabledStreams());drawer.scrollTop=0;
      }));
    }
    if(nextFile())drawer.append(btn('Play next episode',playNext,'primary'));
    if(v&&token?.startsWith('offline/')&&!viewer.kid)drawer.append(option('Autoplay next download',prefs,'autoNext',()=>write('preferences',prefs)));
    if(viewer.kid){drawer.append(speeds,btn('Start over',()=>{seekTo(0);drawer.hidden=true;start()}));return}
    drawer.append(speeds,btn('Start over',()=>{seekTo(0);drawer.hidden=true;start()}),el('h2','Subtitles'));
    drawer.append(btn('Load SRT or VTT',()=>chooseFile('.srt,.vtt',async f=>{
      if(f.size>2000000)return inform('Subtitle file is too large');
      try{
        const parsed=parseSubtitles(await f.text());if(!parsed.length)throw Error();
        originalCues=null;cues=parsed;subtitles=true;update();showTools();
      }catch{inform('Cannot read subtitles')}
    })));
    subtitleSources(drawer,m,id,parsed=>{originalCues=null;cues=parsed;subtitles=true;update();showTools()});
    translationControls();
    if(cues.length)drawer.append(btn(subtitles?'Turn off':'Turn on',()=>{subtitles=!subtitles;update();showTools()}));
    if(!privateMode){
      const form=el('form'),name=el('input');name.placeholder='Optional label';name.maxLength=60;
      form.append(name,el('button','Bookmark','primary'));
      form.onsubmit=e=>{
        e.preventDefault();
        (marks[id]??=[]).push({at:video.currentTime,label:name.value.trim()});
        write('marks',marks);showTools();
      };
      drawer.append(el('h2','Bookmarks'),form);
      const entries=marks[id]||[];
      for(const [i,mark] of [...entries.entries()].sort((a,b)=>a[1].at-b[1].at)){
        const row=el('div','','row bookmark');
        const jump=btn(clock(mark.at)+' '+mark.label,()=>{seekTo(mark.at);drawer.hidden=true;wake()});
        const rename=btn('Rename',()=>{
          const editor=el('form'),input=el('input');
          input.setAttribute('aria-label','Bookmark label at '+clock(mark.at));
          input.maxLength=60;input.value=mark.label;
          function finish(){
            row.replaceChildren(jump,rename,remove);
            rename.focus();
          }
          editor.onsubmit=e=>{
            e.preventDefault();
            mark.label=input.value.trim();
            write('marks',marks);
            jump.textContent=clock(mark.at)+' '+mark.label;
            finish();
          };
          editor.append(input,el('button','Save','primary'),btn('Cancel',finish));
          row.replaceChildren(editor);
          input.focus();input.select();
        });
        const remove=btn('Remove',()=>{entries.splice(i,1);write('marks',marks);showTools()});
        row.append(jump,rename,remove);
        drawer.append(row);
      }
    }
    extras();
  }
  function update(){
    const now=video.currentTime,duration=video.duration;
    if(!Number.isFinite(duration))return;
    seek.max=duration;if(pointer===null)seek.value=now;
    let ahead=0;
    if(prefs.stats){
      const buffered=video.buffered;
      for(let i=0;i<buffered.length;i++){
        if(buffered.start(i)<=now&&buffered.end(i)>=now){ahead=buffered.end(i)-now;break}
      }
    }
    time.textContent=clock(now)+' / '+clock(duration)+(prefs.stats?' · '+Math.round(ahead)+'s buffered':'');
    const lines=[];
    if(subtitles)for(const cue of cues){
      if(cue.a>now-offset)break;
      if(cue.b>now-offset)lines.push(cue.body);
    }
    const text=lines.join('\n');
    if(caption.textContent!==text)caption.textContent=text;
    const intro=now>=(ranges.start||0)&&now<ranges.end&&ranges.end<duration;
    const outro=now>=ranges.outro&&now<duration-.05;
    skip.hidden=!(intro||outro);
    if(!skip.hidden){
      skip.textContent=intro?'Skip intro':'Skip credits';skip.to=intro?ranges.end:duration;
      if(prefs.autoSkip&&!video.paused&&!video.seeking)video.currentTime=skip.to;
    }
    if(Date.now()-last>5000){save();last=Date.now()}
  }
  video.playsInline=true;video.onclick=()=>state.mini?expand():wake();
  video.onloadedmetadata=()=>{
    const tracks=Array.from(video.audioTracks||[]);
    const chosen=tracks.find(t=>t.language===prefs.audio)||tracks.find(t=>/^en(g)?(-|$)/i.test(t.language));
    if(chosen)tracks.forEach(t=>t.enabled=t===chosen);
    if(retryPosition!==null){seekTo(retryPosition);retryPosition=null}
    else if(previous&&!previous.done&&Math.abs(previous.length-video.duration)<3)seekTo(previous.at);
    update();
  };
  video.ontimeupdate=update;
  let failed=false,recoveryTimer;
  function cancelRecovery(){
    clearTimeout(recoveryTimer);
    window.removeEventListener('online',recover);
  }
  function visibility(){
    if(torrent&&prefs.stats)syncStats();
    if(document.hidden&&failed)stopRetry();
  }
  document.addEventListener('visibilitychange',visibility);
  function stopRetry(){
    cancelRecovery();
    if(failed)message.textContent='Stream interrupted. Tap Retry to resume.';
  }
  state.suspend=()=>{stopRetry();video.pause()};
  function retryStream(){
    if(closed||playing!==state||!failed||choosing||document.hidden||room)return;
    if(!navigator.onLine){message.textContent='Offline. Tap Retry when connected.';return}
    cancelRecovery();
    failed=false;retried=true;pause.textContent='Play';
    message.textContent='Reconnecting...';
    video.load();start();
  }
  function recover(){
    cancelRecovery();
    if(!failed||!prefs.retry||retried||room||document.hidden||closed)return;
    if(!navigator.onLine){
      message.textContent='Offline. Waiting for a connection to retry.';
      window.addEventListener('online',recover,{once:true});
      return;
    }
    message.textContent='Connection interrupted. Retrying shortly.';
    recoveryTimer=setTimeout(()=>{
      if(!navigator.onLine){recover();return}
      if(!room&&prefs.retry)retryStream();else stopRetry();
    },2000);
  }
  video.onerror=()=>{
    if(closed)return;
    cancelRecovery();clearTimeout(stallTimer);stallTimer=null;
    const code=video.error?.code;
    if(token?.startsWith('video-')&&!room&&[2,4].includes(code)){
      retryPosition=retryPosition??(video.currentTime||(!previous?.done&&previous?.at)||0);
      failed=true;video.pause();pause.textContent='Retry';wake();
      message.textContent=code===2?'Connection interrupted. Retry or change source.':
        'Stream unavailable or unsupported. Retry or change source.';
      if(code===2||!navigator.onLine)recover();
      return;
    }
    if(torrent){torrents.stop(token.slice(6));message.textContent='Torrent stalled or unsupported codec. Close and try another source.';wake();return}
    message.textContent=code===3?'Video decoding failed. Try another format.':
      offlineName?'Cannot read this download. Check the file or download it again.':
      'Unable to play. Try a direct MP4 with H.264 and AAC or another source.';
    wake();
  };
  const upcoming=el('section','','upcoming');
  upcoming.hidden=true;
  let countdown;
  function nextFile(){
    if(!v||!token?.startsWith('offline/')||room||closed||choosing)return;
    const files=viewer.kid?sharedDownloads(m):read('downloads',[]);
    return files.find(x=>x.m.id===m.id&&x.v&&Number(x.v.season)===Number(v.season)&&
      Number(x.v.episode)===Number(v.episode)+1);
  }
  function clearNext(){
    clearInterval(countdown);
    upcoming.hidden=true;
    upcoming.replaceChildren();
  }
  function playNext(){
    const next=nextFile();
    clearNext();
    if(!next)return;
    playFile(null,next.m,next.v,'offline/'+next.name);
  }
  function offerNext(){
    clearNext();
    const next=nextFile();
    if(!next)return;
    drawer.hidden=true;
    const ep=next.v,info=el('small','Up next'),actions=el('div','','row');
    actions.append(btn('Play next',playNext,'primary'),btn('Dismiss',clearNext));
    upcoming.append(info,el('strong','S'+ep.season+' · E'+ep.episode+(ep.title?'  '+ep.title:'')),actions);
    upcoming.hidden=false;
    if(!prefs.autoNext||viewer.kid||state.mini||document.hidden||box.classList.contains('pip'))return;
    let remaining=8;
    info.textContent='Up next in '+remaining+'s';
    countdown=setInterval(()=>{
      if(state.mini||document.hidden||!drawer.hidden||room||!video.ended||box.classList.contains('pip')){
        clearInterval(countdown);info.textContent='Up next';return;
      }
      if(--remaining===0){playNext();return}
      info.textContent='Up next in '+remaining+'s';
    },1000);
  }
  const offlineName=token?.startsWith('offline/')?token.slice(8):null;
  if(offlineName)video.addEventListener('playing',()=>trackOffline(offlineName,false));
  video.onended=()=>{
    trackOffline(offlineName,true);
    save();wake();
    if(torrent){close();render(scrollY);inform('Playback finished · Torrent stopped');return}
    if(sleepUntil){setSleep(0);return}
    offerNext();
  };
  video.onseeking=clearNext;
  const pause=btn('Play',toggle,'primary');
  video.onplay=()=>{clearNext();pause.textContent='Pause';message.textContent='';wake();native()};
  video.onpause=()=>{pause.textContent=failed?'Retry':'Play';if(!closed){save();wake();native()}};
  top.append(btn('‹ Back',()=>{playerBack();render(scrollY)}),el('strong',label),btn('Close',()=>{close();render(scrollY)}));
  seek.type='range';seek.min=0;seek.step=.1;seek.value=0;seek.setAttribute('aria-label','Playback position');
  let pointer=null,frame=null;
  const preview=el('div','','scrubPreview'),stamp=el('strong');
  preview.hidden=true;preview.append(stamp);
  function updatePreview(){
    const target=Number(seek.value);
    stamp.textContent=clock(target);
    const x=seek.offsetLeft+seek.offsetWidth*target/video.duration;
    const margin=preview.offsetWidth/2+8;
    preview.style.left=Math.max(margin,Math.min(bottom.clientWidth-margin,x))+'px';
    if(frame&&frame.readyState>=1&&!frame.seeking&&Math.abs(frame.currentTime-target)>.05)
      frame.currentTime=target;
  }
  function endScrub(commit=false){
    if(pointer===null)return;
    pointer=null;preview.hidden=true;
    if(frame){
      frame.onloadedmetadata=frame.onseeked=frame.onerror=null;
      frame.removeAttribute('src');frame.load();frame.remove();frame=null;
    }
    if(commit)seekTo(Number(seek.value));
    else{seek.value=video.currentTime;wake()}
  }
  seek.onpointerdown=e=>{
    if(pointer!==null||e.button!==0||!(video.duration>0&&Number.isFinite(video.duration)))return;
    pointer=e.pointerId;seek.setPointerCapture(pointer);wake();
    preview.hidden=false;
    // Only local media can open a second decoder without another network request.
    if(!token||token.startsWith('offline/')){
      frame=el('video');frame.muted=true;frame.playsInline=true;
      frame.onloadedmetadata=frame.onseeked=updatePreview;
      frame.onerror=()=>{frame.hidden=true};
      preview.prepend(frame);frame.src=url;
    }
    updatePreview();
  };
  seek.oninput=()=>pointer===null?seekTo(Number(seek.value)):updatePreview();
  seek.onpointerup=e=>{if(e.pointerId===pointer)endScrub(true)};
  seek.onpointercancel=seek.onlostpointercapture=e=>{if(e.pointerId===pointer)endScrub()};
  controls.append(btn('−10',()=>seekTo(video.currentTime-10)),pause,btn('+10',()=>seekTo(video.currentTime+10)),btn('More',showTools));
  if(window.CielataPlayer)controls.append(btn('PiP',()=>window.CielataPlayer.pictureInPicture()));
  if(pack?.files.length>1&&!room)top.insertBefore(btn('Files',showPack),top.lastElementChild);
  bottom.append(peers,time,seek,controls,preview);
  drawer.hidden=true;
  const mini=el('div','','miniTools');
  mini.append(btn('Restore',expand),btn('Play / pause',toggle),btn('Stop',()=>{close();render(scrollY)}));
  box.append(video,caption,message,skip,top,bottom,upcoming,drawer,mini);document.body.append(box);
  box.onpointerdown=wake;
  if(prefs.gestures&&!room)enableSeeking();
  function enableSeeking(){
    video.classList.add('touchSeek');
    const hint=el('div','','seekHint');
    hint.hidden=true;box.append(hint);
    let contact,lastTap,hideHint;
    const available=()=>!closed&&!state.mini&&!room&&drawer.hidden&&!document.hidden&&
      !box.classList.contains('pip')&&pointer===null&&video.duration>0&&Number.isFinite(video.duration);
    function reset(){
      contact=lastTap=null;clearTimeout(hideHint);hint.hidden=true;
    }
    function show(at){
      hint.textContent=clock(at);hint.hidden=false;
    }
    box.addEventListener('pointerdown',e=>{
      if(e.target!==video||!e.isPrimary||e.pointerType!=='touch'||!available()){reset();return}
      clearTimeout(hideHint);hint.hidden=true;
      contact={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,at:video.currentTime};
    });
    video.onpointermove=e=>{
      if(!contact||contact.id!==e.pointerId)return;
      const dx=e.clientX-contact.x,dy=e.clientY-contact.y;
      if(!available()||Math.abs(dy)>Math.max(12,Math.abs(dx))){reset();return}
      if(Math.abs(dx)<16&&contact.target===undefined)return;
      lastTap=null;
      const delta=dx/video.clientWidth*Math.min(120,video.duration);
      contact.target=Math.min(video.duration,Math.max(0,contact.at+delta));
      show(contact.target);
    };
    video.onpointercancel=reset;
    video.onlostpointercapture=()=>{if(contact)reset()};
    state.cancelSeek=reset;
    video.onpointerup=e=>{
      if(!contact||contact.id!==e.pointerId||!available()){reset();return}
      const start=contact;
      contact=null;
      let target=start.target;
      if(target===undefined){
        const x=e.clientX/video.clientWidth;
        if(e.timeStamp-start.time>350||Math.hypot(e.clientX-start.x,e.clientY-start.y)>12||
          (x>.4&&x<.6)){reset();return}
        if(!lastTap||e.timeStamp-lastTap.timeStamp>350||
          Math.hypot(lastTap.clientX-e.clientX,lastTap.clientY-e.clientY)>44){
          lastTap=e;return;
        }
        target=video.currentTime+(x<.5?-10:10);
      }
      lastTap=null;seekTo(target);show(video.currentTime);
      hideHint=setTimeout(()=>{hint.hidden=true},800);
    };
  }
  if(torrent){
    video.onwaiting=()=>{message.textContent='Buffering from peers…'};
    video.onplaying=()=>{message.textContent=''};
  }
  if(variants.length){
    let switching=false;
    const canSwitch=()=>!closed&&!failed&&navigator.onLine&&!document.hidden&&!room&&!video.paused&&!video.seeking&&!video.ended&&
      prefs.adaptive&&playing===state;
    video.onwaiting=()=>{
      if(!canSwitch()||switching||!variants.length||stallTimer)return;
      const at=video.currentTime;
      stallTimer=setTimeout(async()=>{
        stallTimer=null;
        if(!canSwitch()||video.currentTime>at+.25)return;
        const next=variants.shift();
        if(prefs.saver&&next.quality<=2)return;
        switching=true;
        try{
          const grant=await authorize(next.href.href,true);
          if(!canSwitch()||Math.abs(video.currentTime-at)>.25){bridge.release(grant);return}
          retryPosition=video.currentTime;
          bridge.release(token);token=grant;sourceKey=next.key;
          retried=false;video.src='/approved/'+token;
          message.textContent='Switching to '+qualities[next.quality];
          start();
        }catch{inform('Lower quality unavailable')}
        finally{switching=false}
      },8000);
    };
    for(const event of ['playing','pause','seeking']){
      video.addEventListener(event,()=>{clearTimeout(stallTimer);stallTimer=null});
    }
  }
  let recordedKey;
  if(sourceKey&&!privateMode)video.addEventListener('playing',()=>{
    if(closed||privateMode||playing!==state||recordedKey===sourceKey)return;
    recordedKey=sourceKey;
    const last=read('lastSources',{});
    last[id]=sourceKey;
    write('lastSources',last);
  });
  video.src=url;if(prefs.eq||prefs.dialogue)activateAudio();expand();start();
}
window.addEventListener('pagehide',()=>{cancelTorrent();stopVideo()});

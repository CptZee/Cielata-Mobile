const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const base='https://app.cielata.invalid/';
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:360,height:760},isMobile:true,hasTouch:true});
  const errors=[],calls=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4000);
  await page.addInitScript(()=>{
    window.acceptHost=sessionStorage.approveRecovery==='yes';
    window.jobState=sessionStorage.mockTransfer;
    window.attempts=0;
    window.swarmCalls=[];
    window.CielataTorrents={
      begin(id,hash,encoded,profile){
        window.peerProfile=profile;
        if(window.noPeers)return torrentResult(id,'retryable','No peers found after 90 seconds.');
        swarmCalls.push(['begin',hash,encoded.length]);
        if(!window.allowPeers)return torrentResult(id,'error','Torrent cancelled');
        torrentResult(id,'hash',hash||'a'.repeat(40));
        torrentResult(id,'files',JSON.stringify([{index:2,name:'Pilot.S01E01.webm'},{index:5,name:'Finale.S02E03.webm'}]));
      },
      statistics(id,enabled){if(enabled)torrentResult(id,'stats','6,2097152,1024')},
      select(id,index){swarmCalls.push(['select',index]);torrentResult(id,'ready','Video.webm')},
      stop(id){swarmCalls.push(['stop'])}
    };
    window.CielataProviders={
      external(url){window.externalLink=url},
      authorize(id,url,media){
        if(media)window.attempts++;
        const token=url.endsWith('.torrent')?'torrent':media?'video':url.endsWith('manifest.json')?'manifest':'sources';
        window.providerResult(id,window.acceptHost?token:'');
      },
      caption(id){window.providerResult(id,'caption')},
      videoSize(){return 1234},
      downloadId(){return crypto.randomUUID()},
      startTransfer(id,token,budget){window.activeId=id;window.budget=budget;window.jobState='running:35';return true},
      transferState(id){return window.activeId&&window.activeId!==id?'paused':window.jobState||'interrupted'},
      pauseTransfer(){window.jobState=sessionStorage.mockTransfer='paused'},
      discardTransfer(){return true},
      removeVideo(){return true},
      release(){},reset(){},seal(key,url){return url.includes('?renewed')?'refreshed':'encrypted'},
      open(key){return key.includes(':download:')?'https://video.example/sample.webm':'https://provider.example/manifest.json'}
    };
  });
  let renew=false;
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(url===base+'approved/video-recovery'||url.startsWith(base+'swarm/')||url===base+'offline/sample.webm'){
      const bytes=require('node:fs').readFileSync(path.join(__dirname,'../target/mobile/fixture.webm'));
      const range=route.request().headers().range;
      const start=range?Number(range.split('=')[1].split('-')[0]):0;
      return route.fulfill({status:range?206:200,contentType:'video/webm',
        headers:{'accept-ranges':'bytes','content-range':'bytes '+start+'-'+(bytes.length-1)+'/'+bytes.length},
        body:bytes.subarray(start)});
    }
    if(url.startsWith(base+'approved/')){
      calls.push(url);
      if(url.endsWith('caption'))return route.fulfill({body:'WEBVTT\\n\\n00:00:00.000 --> 00:00:30.000\\nSample caption'.replaceAll('\\n','\n')});
      if(url.endsWith('torrent'))return route.fulfill({body:'fixture'});
      if(url.endsWith('video'))return route.fulfill({contentType:'video/webm',path:path.join(__dirname,'../target/mobile/fixture.webm')});
      if(renew&&url.endsWith('sources'))return route.fulfill({json:{streams:[
        {url:'https://other.example/sample.webm'},{url:'https://video.example/sample.webm?renewed'}
      ]}});
      if(url.endsWith('manifest'))return route.fulfill({json:{name:'Fixture',resources:['stream','subtitles']}});
      return route.fulfill({json:{subtitles:[{lang:'eng',url:'https://subs.example/english.vtt'}],streams:[{title:'Torrent fixture',description:'1080p x265 English 👤 28 💾 3.8 GB',name:'HDR',fileIdx:5,infoHash:'a'.repeat(40)},{title:'Sample',url:'https://video.example/sample.webm'},{url:'http://bad.example'},{title:'Torrent file link',url:'https://files.example/small.torrent'},{title:'Browser offer',externalUrl:'https://watch.example/movie'},
        ...Array.from({length:51},(_,i)=>({title:'Clip '+i+' SD',infoHash:'c'.repeat(40),fileIdx:i})),
        {title:'Late match',behaviorHints:{filename:'Movie.1920x1080.H.264',videoSize:536870912},seeders:'11',infoHash:'d'.repeat(40)}]}});
    }
    if(url.startsWith(base)){
      const file=url.slice(base.length);
      return route.fulfill({path:path.join(__dirname,file==='cielata.png'?'../assets':'web',file)});
    }
    const meta={id:'tt234',name:'Test movie',type:'movie',description:'Movie description'};
    return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{meta,metas:[meta]}});
  });
  await page.goto(base+'index.html');
      await page.getByText('Agree and continue',{exact:true}).click();
      await page.waitForSelector('#viewer');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.evaluate(()=>{
    window.CielataAdaptive={open(...args){window.nativeArgs=args}};
  });
  assert.deepEqual(await page.evaluate(()=>{
    const m={id:'tt919191',type:'movie',name:'Adaptive fixture'};
    const candidates=['stream.m3u8?token=fixture','stream.mpd'].map(path=>
      sourceCandidate({url:'https://same.example/'+path},'Fixture').adaptive);
    startAdaptive(m,null,'video-test','fingerprint');
    const initial=nativeArgs.slice(5);prefs.gestures=true;prefs.retry=true;
    adaptiveProgress(nativeArgs[0],13000,60000,true,false);
    startAdaptive(m,null,'video-test','fingerprint');
    const start=nativeArgs[2];delete prefs.gestures;delete prefs.retry;
    adaptiveProgress(nativeArgs[0],0,0,true,false);
    delete historyMap[m.id];write('history',historyMap);
    localStorage.removeItem('lastSources');
    return [...candidates,start,initial,nativeArgs.slice(5)];
  }),[true,true,13000,[false,false],[true,true]]);
  assert.deepEqual(await page.evaluate(()=>{
    const item=(title,host='video.example')=>sourceCandidate({title,url:'https://'+host+'/'+title},'Fixture');
    const top=item('Movie English 1080p');
    return lowerVariants(top,[item('Movie English 480p'),item('Movie French 720p'),
      item('Movie English 720p','other.example'),item('Movie English 720p'),top]).map(s=>s.quality);
  }),[3,4]);
  await click('Enable Cinemeta');await click('Settings');
  await page.getByLabel('Add-on manifest URL').fill('https://provider.example/manifest.json');
  await click('Install');await page.getByText(/Could not install/).waitFor();
  assert.equal(calls.length,0);
  await page.evaluate(()=>window.acceptHost=true);
  await click('Install');await page.getByText('Fixture').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.providers.includes('manifest.json')),false);
  await click('Home');await click('Test movie');await click('Sources');await click('Fixture');
  await page.getByText('Sample').waitFor();
  const panel=page.locator('main .sourceList').first();
  await panel.getByText('Popular').waitFor();
  await panel.getByLabel('Quality',{exact:true}).selectOption({label:'1080p'});
  await panel.getByLabel('Source type').selectOption({label:'Torrent'});
  await page.getByText('Late match').waitFor();
  assert.equal(await panel.locator('.streamCard').count(),2);
  await click('Advanced filters');
  await panel.getByLabel('Minimum seeders').fill('20');
  await panel.getByLabel('Maximum GB').fill('4');
  await panel.getByLabel('HDR or Dolby Vision').check();
  await panel.getByLabel('Codec (HEVC, AV1…)').fill('H.265');
  await panel.getByLabel('Language keyword').fill('english');
  await panel.getByLabel('Filter by provider, language, codec…').fill('Fixture ENGLISH');
  assert.equal(await panel.locator('.streamCard').count(),1);
  await panel.getByText('Torrent fixture').waitFor();
  await panel.getByLabel('Minimum seeders').fill('29');
  assert.equal(await panel.locator('.streamCard').count(),0);
  await panel.getByLabel('Minimum seeders').fill('20');
  await panel.getByLabel('Maximum GB').fill('3');
  assert.equal(await panel.locator('.streamCard').count(),0);
  await panel.getByLabel('Maximum GB').fill('4');
  await panel.getByLabel('Exclude keywords, comma separated').fill('cam, English');
  assert.ok(await panel.locator('.smartSource').isHidden());
  await panel.getByLabel('Exclude keywords, comma separated').fill('');
  for(const width of [320,390,768]){
    await page.setViewportSize({width,height:760});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'filter layout '+width);
  }
  await page.screenshot({path:path.join(__dirname,'../target/mobile/sources.png')});
  await click('Clear filters');
  await panel.getByLabel('Source type').selectOption({label:'External'});
  await panel.getByText('Browser offer').click();
  assert.equal(await page.evaluate(()=>window.externalLink),'https://watch.example/movie');
  assert.ok(await panel.locator('.smartSource').isHidden());
  await click('Clear filters');
  await panel.getByLabel('Source type').selectOption({label:'Direct'});
  assert.ok(await panel.locator('.smartSource').isVisible());
  assert.equal(calls.length,2);
  await page.evaluate(()=>window.acceptHost=false);
  await page.getByText('Sample').click();
  assert.equal(calls.length,2);
  await page.evaluate(()=>window.acceptHost=true);
  await panel.locator('.smartSource').click();
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
  await click('More');await click('Change source');
  const drawer=page.locator('.drawer');
  assert.equal(await drawer.getByLabel('Source type').inputValue(),'2');
  await drawer.getByText('Fixture',{exact:true}).click();
  await drawer.getByText('Last used').waitFor();
  await drawer.getByText('Clear filters').click();
  await click('Back to playback settings');await click('Find on Fixture');await click('eng · subs.example');
  await click('Done');await page.getByText('Sample caption').waitFor();
  await click('Close');
  await click('Sources');await click('Fixture');await click('Download');
  await page.getByText(/Downloading .*manage in Library/).waitFor();
  await page.evaluate(async()=>{
    const m={id:'tt321',name:'Queue fixture',type:'series'};
    for(const n of [1,2,2])await downloadVideo('https://video.example/private/'+n,m,{season:2,episode:n});
  });
  const queue=await page.evaluate(()=>localStorage.pendingDownload);
  assert.equal(JSON.parse(queue).waiting.length,2);
  assert.ok(!queue.includes('video.example'));
  let before=calls.length;
  await click('Library');
  await click('Move up next');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.pendingDownload).waiting[0].v.episode),2);
  await page.getByRole('button',{name:'Remove from queue'}).last().click();
  await click('Pause download');await click('Resume download');
  await page.getByText('Downloading · 35%',{exact:true}).waitFor();
  await page.evaluate(()=>window.jobState='failed');
  await click('Retry download');
  await page.getByText('Downloading · 35%',{exact:true}).waitFor();
  renew=true;
  await page.evaluate(()=>{prefs.refreshLinks=true;window.jobState='expired';watchDownload()});
  await page.waitForFunction(()=>window.jobState==='running:35');
  const updated=await page.evaluate(()=>localStorage.pendingDownload);
  assert.equal(JSON.parse(updated).sealed,'refreshed');
  assert.equal(JSON.parse(updated).waiting.length,1);
  assert.ok(!updated.includes('renewed'));
  assert.equal(calls.length,++before);
  await page.evaluate(()=>{window.jobState='expired';watchDownload()});
  await page.getByRole('button',{name:'Refresh link'}).waitFor();
  assert.equal(calls.length,before);
  await click('Refresh link');
  await page.waitForFunction(()=>window.jobState==='running:35');
  assert.equal(calls.length,++before);
  await page.evaluate(()=>{prefs.refreshLinks=false});
  assert.ok(await page.evaluate(()=>{
    const original='https://video.example/sample.webm';
    const check=streams=>refreshedSource(streams,original,{name:'Fixture'})===null;
    return check([{url:original}])&&check([{url:'https://elsewhere.example/sample.webm'}])&&
      check([{url:original+'?a'},{url:original+'?b'}]);
  }));
  renew=false;
  await page.evaluate(()=>window.jobState='done:sample.webm');
  await page.getByRole('heading',{name:'Queue fixture S2 E2',exact:true}).waitFor();
  await page.waitForFunction(()=>window.activeId===JSON.parse(localStorage.pendingDownload).id);
  await click('Pause download');await click('Cancel download');
  await page.locator('.downloadList .row').getByText('Test movie').first().click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('pendingDownload')),null);
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
  await click('+10');
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>9);
  await click('Close');await click('Remove');await click('Remove file');
  assert.equal(calls.length,before);
  assert.equal(await page.getByText('Downloads',{exact:true}).count(),0);
  const magnet=page.getByLabel('Magnet link or info hash');
  await magnet.fill('magnet:?xt=urn:btih:invalid');await click('Open');
  assert.deepEqual(await page.evaluate(()=>swarmCalls),[]);
  await magnet.fill('magnet:?xt=urn:btih:'+'b'.repeat(40)+'&tr=https://ignored.example');
  await click('Open');await page.getByText('Torrent cancelled').waitFor();
  assert.deepEqual(await page.evaluate(()=>swarmCalls),[['begin','b'.repeat(40),0],['stop']]);
  await page.evaluate(()=>{window.allowPeers=true;window.noPeers=true});
  await click('Open');
  assert.equal(await page.evaluate(()=>peerProfile),'default');
  await page.getByText('No peers found after 90 seconds.').waitFor();
  const oldAttempt=await page.evaluate(()=>pendingTorrent.id);
  await page.evaluate(()=>window.noPeers=false);
  await click('Retry torrent');
  assert.notEqual(await page.evaluate(()=>pendingTorrent.id),oldAttempt);
  await click('Cancel');
  await click('Open');await page.locator('.packList').getByText('Pilot.S01E01.webm').click();
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
  await click('Close');
  await page.locator('.resumeCard').filter({hasText:'Pilot.S01E01'}).first().click();
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
  assert.deepEqual(await page.evaluate(()=>swarmCalls.slice(-2)),[['begin','b'.repeat(40),0],['select',2]]);
  assert.equal(await page.locator('.peerStats').textContent(),'');
  await click('More');await page.getByText('Buffer statistics').click();await click('Done');
  await page.getByText(/6 peers/).waitFor();
  await click('Files');await click('Season 2');await page.getByText('Finale.S02E03.webm').click();
  await click('Cancel');await page.getByText(/Now playing/).waitFor();
  await click('Season 2');await page.getByText('Finale.S02E03.webm').click();await click('Stop and switch');
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
  assert.deepEqual(await page.evaluate(()=>swarmCalls.slice(-3)),[['stop'],['begin','b'.repeat(40),0],['select',5]]);
  await click('More');
  await page.evaluate(()=>{
    const original=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>{
      if(ms!==1800000)return original(fn,ms,...args);
      window.expireTorrent=fn;window.setTimeout=original;
    };
  });
  await click('30 min');await click('Done');
  await page.evaluate(()=>expireTorrent());
  assert.equal(await page.locator('.screen > video').count(),0);
  assert.deepEqual(await page.evaluate(()=>swarmCalls.at(-1)),['stop']);
  const chooser=page.waitForEvent('filechooser');await click('Open .torrent file');
  await (await chooser).setFiles({name:'fixture.torrent',mimeType:'application/x-bittorrent',buffer:Buffer.from('fixture')});
  await click('Cancel');
  assert.deepEqual(await page.evaluate(()=>swarmCalls.slice(-4)),[['select',5],['stop'],['begin','',12],['stop']]);
  await click('Home');await click('Test movie');await click('Sources');await click('Fixture');
  await panel.getByText('Torrent file link').click();
  await panel.getByText('Cancel',{exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>swarmCalls.slice(-2)),[['begin','',12],['stop']]);
  await page.getByText('Torrent fixture').click();
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
  await click('Close');
  assert.deepEqual(await page.evaluate(()=>swarmCalls.slice(-3)),[['begin','a'.repeat(40),0],['select',5],['stop']]);
  console.log('Mock torrent consent, magnet, file selection, resume, statistics, season switch, provider and shutdown passed');
  await page.evaluate(()=>{
    prefs.adaptive=true;
    const variant=sourceCandidate({title:'Fixture 480p',url:'https://video.example/low.webm'},'Fixture');
    variant.key='lower-fixture';
    playFile(null,{name:'Test movie',id:'tt234',type:'movie'},null,'video',null,'top-fixture',[variant]);
  });
  await page.waitForFunction(()=>playing?.video.currentTime>0);
  await page.evaluate(()=>{
    const v=playing.video;
    const original=window.setTimeout;
    let fire;
    window.setTimeout=(fn,ms,...args)=>ms===8000?(fire=fn,999999):original(fn,ms,...args);
    try{v.dispatchEvent(new Event('waiting'))}finally{window.setTimeout=original}
    if(!fire)throw Error('Missing stall timer');
    return fire();
  });
  await page.waitForFunction(()=>JSON.parse(localStorage.lastSources).tt234==='lower-fixture');
  await click('Close');
  await page.evaluate(()=>{
    prefs.retry=true;
    playFile(null,{name:'Recovery fixture',id:'tt921',type:'movie'},null,'video-recovery');
  });
  await page.waitForFunction(()=>playing.video.currentTime>0);
  await page.evaluate(()=>playing.video.currentTime=12);
  await page.waitForFunction(()=>playing.video.currentTime>=12&&!playing.video.seeking);
  await page.context().setOffline(true);
  await page.waitForFunction(()=>!navigator.onLine);
  const failStream=()=>page.evaluate(()=>{
    const v=playing.video;
    Object.defineProperty(v,'error',{configurable:true,value:{code:2}});
    v.dispatchEvent(new Event('error'));
    delete v.error;
  });
  await failStream();
  await page.getByText(/Waiting for a connection/).waitFor();
  assert.ok(await page.evaluate(()=>playing.video.paused));
  await page.context().setOffline(false);
  await page.waitForFunction(()=>playing.video.currentTime>=12&&!playing.video.paused,null,{timeout:8000});
  await failStream();
  await page.getByText(/Connection interrupted. Retry or change source/).waitFor();
  await click('Retry');
  await page.waitForFunction(()=>playing.video.currentTime>=12&&!playing.video.paused);
  await click('Close');
  console.log('Direct stream waits offline, retries once and preserves position on manual retry');
  await click('Settings');await click('Disable');
  await click('Home');await click('Test movie');await click('Sources');
  await page.getByText('Set up stream add-ons').waitFor();
  // A fresh WebView must never restore the previous session's host approval.
  await page.evaluate(()=>{
    localStorage.pendingDownload=JSON.stringify({id:'lost',sealed:'encrypted',m:{id:'tt123',name:'Recovered movie'}});
    sessionStorage.mockTransfer='interrupted';
  });
  const restart=async()=>{
    await page.reload();
    await page.waitForSelector('#viewer');
  };
  await restart();
  assert.equal(await page.evaluate(()=>window.attempts),0);
  await click('Settings');
  const amount=page.getByLabel('Download storage limit');
  const unit=page.getByLabel('Storage unit');
  await page.setViewportSize({width:320,height:680});
  const storageForms=page.locator('.storageLimit');
  assert.equal(await storageForms.count(),2);
  assert.ok(await storageForms.evaluateAll(forms=>forms.every(f=>f.scrollWidth<=f.clientWidth)));
  await page.setViewportSize({width:360,height:760});
  await amount.fill('72.5');await click('Save limit');
  await page.getByText('Saved 72.5 GiB.').waitFor();
  for(const bad of ['','0','-5','abc','1e3','9999999999999999999']){
    await amount.fill(bad);await click('Save limit');
    assert.equal(await amount.getAttribute('aria-invalid'),'true');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.preferences).storageGiB),72.5);
  }
  await click('Remove limit');
  assert.equal(await page.evaluate(()=>storageLimit()),0);
  await unit.selectOption('MiB');await amount.fill('750,5');await click('Save limit');
  await restart();await click('Settings');
  assert.equal(await amount.inputValue(),'750.5');
  assert.equal(await unit.inputValue(),'MiB');
  await page.getByText('Recover interrupted downloads',{exact:true}).click();
  await restart();
  await page.waitForFunction(()=>window.attempts===1);
  assert.equal(await page.evaluate(()=>window.jobState),'paused');
  await restart();
  assert.equal(await page.evaluate(()=>window.attempts),0);
  await page.evaluate(()=>sessionStorage.mockTransfer='failed');
  await restart();
  assert.equal(await page.evaluate(()=>window.attempts),0);
  await page.evaluate(()=>{
    sessionStorage.approveRecovery='yes';
    sessionStorage.mockTransfer='interrupted';
  });
  await restart();
  await page.waitForFunction(()=>window.jobState==='running:35');
  assert.equal(await page.evaluate(()=>window.attempts),1);
  assert.equal(await page.evaluate(()=>window.budget),750.5*1048576);
  await page.evaluate(()=>window.jobState='done:sample.webm');
  await page.waitForFunction(()=>!localStorage.pendingDownload);
  await click('Library');
  assert.equal(await page.locator('.downloadList').getByText('Recovered movie').count(),1);
  await click('Settings');
  await amount.fill('0.001');await click('Save limit');
  await page.getByText(/over the limit/).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.downloads).length),1);
  await page.context().setOffline(true);
  await page.waitForFunction(()=>!navigator.onLine);
  const approvals=await page.evaluate(async()=>{
    const before=window.attempts;
    window.acceptHost=false;window.jobState='paused';
    await downloadVideo('https://video.example/sample.webm?secret=test',{id:'tt981',name:'Queued offline',type:'movie'});
    return before;
  });
  assert.equal(await page.evaluate(()=>window.attempts),approvals);
  assert.ok(!await page.evaluate(()=>localStorage.pendingDownload.includes('secret')));
  await click('Library');
  await page.getByText('Queued offline',{exact:true}).waitFor();
  await page.evaluate(()=>{privateMode=true});
  await page.context().setOffline(false);
  await page.waitForFunction(()=>navigator.onLine);
  assert.equal(await page.evaluate(()=>window.attempts),approvals);
  await page.evaluate(()=>{privateMode=false;resumeMonitoring()});
  await page.waitForFunction(n=>window.attempts===n+1,approvals);
  await page.evaluate(()=>resumeMonitoring());
  assert.equal(await page.evaluate(()=>window.attempts),approvals+1);
  await page.evaluate(()=>window.acceptHost=true);
  await click('Resume download');
  await page.waitForFunction(()=>window.jobState==='running:35');
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    const original=bridge.transferState;
    window.hiddenPolls=0;
    bridge.transferState=id=>{window.hiddenPolls++;return original(id)};
    refreshVisibleTransfer();watchDownload();
    bridge.transferState=original;
    window.jobState='done:offline.webm';
  });
  assert.equal(await page.evaluate(()=>hiddenPolls),0);
  assert.ok(await page.evaluate(()=>!!localStorage.pendingDownload));
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
  await page.waitForFunction(()=>!localStorage.pendingDownload);
  console.log('Offline queue, private mode, approval refusal and foreground recovery passed');
  console.log('Custom caps, queue order, link refresh, opt-in recovery and offline completion passed');
  assert.deepEqual(errors,[]);
  console.log('Provider consent, refusal, installation, playback and disabling passed with mock bridge');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
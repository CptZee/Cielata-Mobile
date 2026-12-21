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
    window.acceptHost=false;
    window.CielataProviders={
      authorize(id,url,media){
        const token=media?'video':url.endsWith('manifest.json')?'manifest':'sources';
        window.providerResult(id,window.acceptHost?token:'');
      },
      release(){},reset(){},seal(){return 'encrypted'},open(){return 'https://provider.example/manifest.json'}
    };
  });
  await page.addInitScript(()=>{
    window.log=[];
    window.CielataAccount={
      installedVersion(){return '0.6.0-rc.1'},
      checkRelease(id){window.checked=true;serviceReply(id,200,JSON.stringify(window.newVersion||'current'))},
      openRelease(v){window.opened=v},
      persist(profile,data,wifi){localStorage.worker=JSON.stringify({profile,data,wifi});return true},
      restore(profile){return JSON.parse(localStorage.worker||'{}').profile===profile},
      syncStatus(){return localStorage.worker?'0:true:queued':''},
      queue(profile,data,now){window.queued={profile,data,now};return true},
      disableSync(){localStorage.removeItem('worker')},
      login(id){serviceReply(id,200,'{}')},logout(){},
      call(id,path,body){
        const data=body?JSON.parse(body):{};
        window.log.push([path,data]);
        if(path==='room')return serviceReply(id,200,JSON.stringify({title:data.title||{name:'Test movie',id:'tt234',kind:'movie'},clock:{},people:{1:'Viewer'},chat:[]}));
        if(path==='discussion')return serviceReply(id,200,JSON.stringify({posts:[]}));
        serviceReply(id,200,JSON.stringify({revision:3,snapshot:{titles:[{id:'tt23',name:'Cloud title',type:'movie'}],watched:[],saved:['tt23']}}));
      }
    };
  });
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(base+'approved/')){
      calls.push(url);
      if(url.endsWith('video'))return route.fulfill({contentType:'video/webm',path:path.join(__dirname,'../target/mobile/fixture.webm')});
      if(url.endsWith('manifest'))return route.fulfill({json:{name:'Fixture',resources:['stream']}});
      return route.fulfill({json:{streams:[{title:'Sample',url:'https://video.example/sample.webm'},{url:'http://bad.example'}]}});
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
  await click('Enable Cinemeta');await click('Settings');
  assert.equal(await page.evaluate(()=>window.checked),undefined);
  await click('Check for updates');
  await page.getByText('No newer stable release is available.').waitFor();
  await page.evaluate(()=>window.newVersion='0.6.0');
  await click('Check for updates');await click('View release on GitHub');
  assert.equal(await page.evaluate(()=>window.opened),'0.6.0');
  await click('Sign in');
  assert.equal(await page.evaluate(()=>window.log.length),0);
  await click('Merge library');await click('Agree and merge');
  await page.getByText('Cloud copy updated.').waitFor();
  await click('Automatic sync');await click('Cancel');
  assert.equal(await page.evaluate(()=>window.log.length),2);
  await click('Automatic sync');await click('Enable for this session');
  await page.waitForFunction(()=>window.log.length===4);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.waitForFunction(()=>window.log.length===6);
  await page.getByText('Private session',{exact:true}).click();
  assert.equal(await page.getByText('Check for updates').count(),0);
  assert.equal(await page.getByText('Show diagnostics').count(),0);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  assert.equal(await page.evaluate(()=>window.log.length),6);
  await page.getByText('Private session',{exact:true}).click();
  await page.getByRole('button',{name:'Automatic sync',exact:true}).waitFor();
  const callsBefore=await page.evaluate(()=>log.length);
  await click('Show diagnostics');
  await page.getByText('App version 0.6.0-rc.1').waitFor();
  await page.getByText('Background sync detected').waitFor();
  await page.getByText('Native HLS and DASH unavailable').waitFor();
  await click('Hide diagnostics');
  assert.equal(await page.evaluate(()=>log.length),callsBefore);
  await click('Library');await page.getByText('Cloud title').waitFor();
  await click('Home');await click('Test movie');
  await click('5 stars');await click('+ Save');await click('Up next');
  await click('Reviews');await page.getByPlaceholder('Write a review…').fill('Great');
  await click('Post review');
  assert.equal(await page.evaluate(()=>window.log.at(-1)[1].score),10);
  await click('Watch party');await click('Start party');
  const link=await page.getByLabel('Private invite').inputValue();
  assert.match(link,/^cielata:\/\/online\/[0-9a-f]{32}$/);
  await click('End party');await page.getByLabel('Invite link').fill(link);
  await click('Join party');await click('Leave party');
  await click('Settings');await click('Background sync');await click('Cancel');
  assert.equal(await page.evaluate(()=>localStorage.worker),undefined);
  await click('Background sync');await click('Allow background sync');
  await page.reload();await click('Settings');await click('Sync now');
  assert.ok(await page.evaluate(()=>queued.now&&JSON.parse(queued.data).saved.includes('tt234')));
  const polls=await page.evaluate(()=>{
    const original=account.syncStatus;
    let count=0;
    account.syncStatus=()=>{count++;return original()};
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    refreshSyncStatus();
    const hidden=count;
    delete document.hidden;
    refreshSyncStatus();
    account.syncStatus=original;
    return [hidden,count];
  });
  assert.deepEqual(polls,[0,1]);
  await page.evaluate(()=>{account.queue=()=>false});
  await click('Sync now');
  await page.getByText('Unable to queue library sync',{exact:true}).waitFor();
  await click('Stop background sync');
  assert.equal(await page.evaluate(()=>localStorage.worker),undefined);
  const cancelled=await page.evaluate(async()=>{
    const original=account.call;
    let reads=0,writes=0;
    account.call=(id,path,body)=>{
      if(body){writes++;return serviceReply(id,409,'')}
      if(++reads===2)stopAutoSync();
      serviceReply(id,200,JSON.stringify({revision:reads,snapshot:{titles:[],saved:[],watched:[]}}));
    };
    try{return [await syncLibrary(),reads,writes,syncBusy]}finally{account.call=original}
  });
  assert.deepEqual(cancelled,[false,2,1,false]);
  const retries=await page.evaluate(async()=>{
    const original=account.call;
    const revisions=[];
    let reads=0,conflict=false;
    account.call=(id,path,body)=>{
      if(!body){
        reads++;
        const title={id:'tt'+(500+reads),name:'Concurrent save',type:'movie'};
        return serviceReply(id,200,JSON.stringify({revision:reads,snapshot:{titles:[title],saved:[title.id],watched:[]}}));
      }
      revisions.push(JSON.parse(body).revision);
      serviceReply(id,conflict||reads===1?409:200,'{}');
    };
    try{
      const merged=await syncLibrary();
      conflict=true;
      let status;
      try{await syncLibrary()}catch(e){status=e.status}
      return {merged,revisions,status,ids:saved.map(m=>m.id).filter(id=>/^tt50/.test(id)),syncBusy};
    }finally{account.call=original}
  });
  assert.deepEqual(retries,{merged:true,revisions:[1,2,3,4],status:409,ids:['tt502'],syncBusy:false});
  await click('Home');await click('Test movie');await click('Remove from library');
  await page.evaluate(()=>{
    const snapshot={titles:[{name:'Test movie',id:'tt234',type:'movie'}],saved:['tt234','tt23'],watched:['tt234'],progress:{tt234:{at:42,length:90,updated:1}}};
    importSnapshot(snapshot);
    window.writes=[];
    CielataAccount.call=(id,path,body)=>{
      if(!body)return serviceReply(id,200,JSON.stringify({revision:4+writes.length,snapshot}));
      writes.push(JSON.parse(body));serviceReply(id,writes.length===1?409:200,'{}');
    };
  });
  assert.equal(await page.evaluate(()=>saved.some(m=>m.id==='tt234')),false);
  await click('Library');await click('Review removed titles');
  await click('Review cloud save');await click('Remove cloud save');
  await page.getByText(/Conflicting change/).waitFor();
  await click('Review cloud save');await click('Remove cloud save');
  await page.getByText('Cloud save removed.').waitFor();
  const writes=await page.evaluate(()=>window.writes);
  assert.deepEqual(writes.map(w=>w.revision),[4,5]);
  assert.deepEqual(writes[1].snapshot.saved,['tt23']);
  assert.deepEqual(writes[1].snapshot.watched,['tt234']);
  assert.equal(writes[1].snapshot.progress.tt234.at,42);
  await click('Restore locally');
  assert.ok(await page.evaluate(()=>saved.some(m=>m.id==='tt234')));
  await click('Settings');await click('Sign out');
  await page.getByRole('button',{name:'Sign in',exact:true}).waitFor();
  await click('Sign in');
  const interrupted=await page.evaluate(async()=>{
    const before=localStorage.library;
    let calls=0;
    account.call=(id,path,body)=>serviceReply(id,++calls===1?503:401,'');
    const results=[];
    for(let n=0;n<2;n++){
      try{await syncLibrary()}catch{results.push([authenticated,syncBusy,before===localStorage.library])}
    }
    return results;
  });
  assert.deepEqual(interrupted,[[true,false,true],[false,false,true]]);
  assert.deepEqual(errors,[]);
  console.log('Mock sign-in, manual sync, ratings, reviews, hosting and joining passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
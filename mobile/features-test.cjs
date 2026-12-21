const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const base='https://app.cielata.invalid/';
(async()=>{
 const browser=await chromium.launch();
 const errors=[];
 const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
 async function setup(){
   const p=await browser.newPage({viewport:{width:360,height:740}});
   p.on('pageerror',e=>errors.push(e.message));
   p.setDefaultTimeout(10000);
   await p.addInitScript(()=>{
     window.CielataAccount={
       login(id){serviceReply(id,200,'{}')},logout(){},
       requestDeletion(id){serviceReply(id,200,JSON.stringify({deleted:!!window.confirmed}))},
       call(id,path){if(path!=='discussion')throw Error('Unexpected service');
         serviceReply(id,200,JSON.stringify({posts:[
           {id:'1',body:'Opening scene',handle:'One',likes:1,mine:true,score:8},
           {id:'2',body:'Final scene',handle:'Two',likes:5,mine:false,score:10}]}))}
     };
     window.CielataTools={
       remind(id,when){if(when)reminderResult(id,true);else window.cancelled=id},
       translate(id,from,to,lines){translationResult(id,JSON.stringify(JSON.parse(lines).map(x=>'Hola')))},
       cancelTranslation(){}
     };
     window.CielataPlayer={state(){},exportData(json){window.backup=json}};
   });
   await p.route('**/*',route=>{
     const url=route.request().url();
     if(!url.startsWith(base))return route.abort();
     const file=url.slice(base.length);
     return route.fulfill({path:path.join(__dirname,file==='cielata.png'?'../assets':'web',file)});
   });
   await p.goto(base+'index.html');await click(p,'Agree and continue');await p.waitForSelector('#viewer');
   return p;
 }
 async function file(p,label,data){
   const picker=p.waitForEvent('filechooser');await click(p,label);await (await picker).setFiles(data);
 }
 try{
   const a=await setup(),b=await setup();
   for(const p of [a,b])await click(p,'Party');
   await click(a,'Host LAN party');await click(b,'Join LAN party');
   async function exchange(sender,receiver,placeholder){
     await sender.waitForFunction(()=>room?.signal||room?.status?.startsWith('Connection failed'));
     const signal=await sender.getByLabel('Your LAN code').inputValue();
     assert.ok(signal.length>50,'No local peer candidates');
     await receiver.getByPlaceholder(placeholder).fill(signal);await click(receiver,'Use code');
   }
   await exchange(a,b,'Paste invitation');await exchange(b,a,'Paste reply');
   await a.getByPlaceholder('LAN message').fill('Hello');await click(a,'Send to peer');
   await b.getByText('Host: Hello',{exact:true}).waitFor();
   const video=path.resolve(__dirname,'../target/mobile/fixture.webm');
   for(const p of [a,b])await file(p,'Choose party video',video);
   await b.waitForFunction(()=>playing.video.currentTime>0);
   await b.evaluate(()=>{
     window.receiveTiming=room.channel.onmessage;
     room.channel.onmessage=null;
   });
   await b.waitForFunction(()=>playing.video.paused);
   assert.ok(await b.evaluate(()=>playing.video.currentTime>=4&&!playing.video.ended));
   await b.evaluate(()=>{room.channel.onmessage=receiveTiming});
   await b.waitForFunction(()=>!playing.video.paused);
   await a.evaluate(()=>{playing.video.pause();playing.video.currentTime=14});
   await b.waitForFunction(()=>playing.video.paused&&Math.abs(playing.video.currentTime-14)<1);
   await b.evaluate(()=>{
     window.hostMissing=false;
     room.channel.addEventListener('message',event=>{
       if(JSON.parse(event.data).ready===false)window.hostMissing=true;
     });
   });
   await click(a,'Close');
   await b.waitForFunction(()=>hostMissing);
   assert.ok(await b.evaluate(()=>playing.video.paused&&Math.abs(playing.video.currentTime-14)<1));
   await file(a,'Choose party video',video);
   await a.waitForFunction(()=>playing.video.currentTime>=14&&!playing.video.paused);
   await b.waitForFunction(()=>!playing.video.paused&&playing.video.currentTime>=14);
   await click(a,'Close');await click(a,'Leave LAN party');await b.waitForFunction(()=>!room);
   assert.ok(await b.evaluate(()=>playing.video.paused));
   console.log('Two local WebRTC peers exchanged chat and synchronized play, pause and seek');
   await a.locator('nav').getByText('Settings').click();await click(a,'Sign in');
   await a.evaluate(()=>{
     window.movie={id:'tt1234',name:'Demo',type:'movie'};
     openTitle(movie);
   });
   await click(a,'+ Save');await click(a,'Remind me');await click(a,'Schedule');
   await a.evaluate(()=>{
     const remember=CielataTools.remind;
     CielataTools.remind=(key,date)=>reminderResult(key,null);
     window.restoreReminder=()=>{CielataTools.remind=remember};
   });
   await click(a,'Remind me');await click(a,'Schedule');
   await a.getByText(/Unable to schedule reminder/).waitFor();
   assert.equal(await a.evaluate(()=>{restoreReminder();return read('reminders',[]).length}),1);
   await click(a,'Reviews');await a.getByPlaceholder('Search posts or authors').fill('Final');
   assert.equal(await a.locator('.post:visible').count(),1);
   await a.getByPlaceholder('Search posts or authors').fill('');
   await a.getByLabel('Discussion order').selectOption('likes');
   assert.match(await a.locator('.post').first().innerText(),/Final/);
   await click(a,'Settings');await click(a,'Remove reminder');
   assert.ok(await a.evaluate(()=>!!cancelled&&!read('reminders',[]).length));
   await click(a,'Export local data');
   const backup=JSON.parse(await a.evaluate(()=>backup));
   backup.preferences.news=true;backup.providers=['untrusted'];
   await file(a,'Import profile backup',{name:'profile.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
   await click(a,'Restore new profile');
   assert.ok(await a.evaluate(()=>{
     const id=profiles[1].id;
     return saved.length===1&&JSON.parse(localStorage[id+'.library'])[0].id==='tt1234'&&
        !JSON.parse(localStorage[id+'.preferences']).news&&!localStorage[id+'.providers'];
   }));
   assert.ok(await a.evaluate(()=>{try{decodeBackup({name:'bad',library:[{}],history:{}});return false}catch{return true}}));
   await click(a,'Delete cloud account');await a.getByText(/Deletion is not confirmed/).waitFor();
   await a.evaluate(()=>window.confirmed=true);await click(a,'Delete cloud account');
   await a.getByRole('button',{name:'Sign in',exact:true}).waitFor();
   await click(a,'Library');await file(a,'Open video from device',video);
   await click(a,'More');
   await file(a,'Load SRT or VTT',{name:'fixture.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:00,000 --> 00:00:35,000\nHello')});
   await click(a,'Translate on device');await a.getByText('Hola',{exact:true}).waitFor();
   await click(a,'Original subtitles');await a.getByText('Hello',{exact:true}).waitFor();
   assert.deepEqual(errors,[]);
   console.log('Import isolation, discussion filters, reminders, translation and deletion responses passed with mock bridges');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

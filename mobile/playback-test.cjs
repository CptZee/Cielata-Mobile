const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const base='https://app.cielata.invalid/';
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:360,height:760},isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route('**/*',route=>{
    const file=route.request().url().slice(base.length);
    if(!['index.html','style.css','consent.js','app.js','hub.js','account.js','discovery.js','sources.js','library.js','player.js','player.css','cielata.png'].includes(file))return route.abort();
    return route.fulfill({path:path.join(__dirname,file==='cielata.png'?'../assets':'web',file)});
  });
  await page.goto(base+'index.html');
      await page.getByText('Agree and continue',{exact:true}).click();
      await page.waitForSelector('#viewer');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  async function file(name,data){
    const chooser=page.waitForEvent('filechooser');
    await click(name);await (await chooser).setFiles(data);
  }
  const video=path.resolve(__dirname,'../target/mobile/fixture.webm');
  await click('Settings');
  await page.getByText('Keep playing while browsing').click();
  await page.getByText('Double-tap and swipe to seek').click();
  await click('Library');
  await file('Open video from device',video);
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
  await click('+10');await click('Pause');
  await click('More');await click('End of video');await click('Cancel timer');
  await page.evaluate(()=>{
    const original=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>{
      if(ms!==900000)return original(fn,ms,...args);
      window.fireSleep=fn;window.setTimeout=original;
    };
  });
  await click('15 min');await click('Done');await click('Play');
  await page.waitForFunction(()=>!document.querySelector('video').paused);
  await page.evaluate(()=>fireSleep());
  assert.ok(await page.evaluate(()=>document.querySelector('video').paused));

  const position=()=>page.locator('.screen > video').evaluate(v=>v.currentTime);
  const original=await position();
  const tap=x=>page.touchscreen.tap(x,300);
  await tap(300);await tap(300);
  assert.ok(Math.abs(await position()-original-10)<.2);
  await tap(60);await tap(60);
  assert.ok(Math.abs(await position()-original)<.2);
  const surface=page.locator('.screen > video');
  const touch=(name,x)=>surface.dispatchEvent(name,{pointerType:'touch',pointerId:4,isPrimary:true,clientX:x,clientY:300});
  await touch('pointerdown',100);await touch('pointermove',190);
  assert.ok(await page.locator('.seekHint').isVisible());
  assert.ok(Math.abs(await position()-original)<.001);
  await touch('pointercancel',190);
  assert.ok(await page.locator('.seekHint').isHidden());
  await touch('pointerdown',100);await touch('pointermove',190);await touch('pointerup',190);
  assert.ok(Math.abs(await position()-original-10)<.2);
  await tap(60);await tap(60);
  for(const mode of ['party','pip']){
    await page.evaluate(mode=>{if(mode==='party')room={};else pipChanged(true)},mode);
    await tap(300);await tap(300);
    assert.ok(Math.abs(await position()-original)<.2);
    await page.evaluate(()=>{room=null;pipChanged(false)});
  }
  const bar=await page.getByLabel('Playback position').boundingBox();
  const before=await position();
  await page.mouse.move(bar.x+bar.width*.6,bar.y+bar.height/2);
  await page.mouse.down();
  await page.mouse.move(bar.x+bar.width*.75,bar.y+bar.height/2);
  await page.waitForFunction(()=>{
    const v=document.querySelector('.scrubPreview video');
    return v?.readyState>=2&&!v.seeking&&v.currentTime>28;
  });
  assert.equal(await position(),before);
  await page.mouse.up();
  assert.ok(await position()>28);
  assert.equal(await page.locator('.scrubPreview video').count(),0);
  await page.getByLabel('Playback position').press('Home');
  await click('+10');await click('More');
  await file('Load SRT or VTT',{name:'caption.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:09,000 --> 00:00:35,000\nHello Cielata')});
  await page.getByText('Hello Cielata').waitFor();
  await page.getByPlaceholder('Optional label').fill('Scene');
  await click('Bookmark');
  await click('Rename');
  const label=page.getByLabel(/^Bookmark label at/);
  await label.fill('Discard');await click('Cancel');
  await page.getByText(/Scene/).waitFor();
  await click('Rename');await label.fill('  Finale  ');await click('Save');
  await click('Done');await page.getByLabel('Playback position').press('Home');
  await click('More');await page.getByPlaceholder('Optional label').fill('Opening');
  await click('Bookmark');
  const rows=page.locator('.bookmark');
  assert.match(await rows.first().innerText(),/Opening/);
  assert.match(await rows.last().innerText(),/Finale/);
  await rows.first().getByText('Remove').click();
  await page.getByText(/Finale/).click();
  await page.waitForFunction(()=>document.querySelector('video').currentTime>9);
  await click('More');
  await page.getByText('Equalizer',{exact:true}).click();
  assert.equal(await page.locator('.band').count(),5);
  await page.getByText('Dialogue boost',{exact:true}).click();
  await click('Intro end');await click('Done');await click('‹ Back');
  await click('Restore');await click('Close');
  await page.getByText('Continue watching').waitFor();
  await file('Open video from device',video);
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>9);
  await click('More');await page.getByText(/Finale/).waitFor();assert.equal(await rows.count(),1);await click('Done');await click('Close');
  await click('Switch profile');
  await page.getByPlaceholder('Profile name').fill('Second');
  await click('Add');await click('Library');
  assert.equal(await page.getByText('Continue watching').count(),0);
  await click('Settings');await page.getByText('Private session',{exact:true}).click();
  await click('Library');await file('Open video from device',video);
  await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
  await click('More');assert.equal(await page.getByText('Bookmarks',{exact:true}).count(),0);
  await click('Done');await click('Close');
  assert.equal(await page.getByText('Continue watching').count(),0);
  await page.reload();await page.getByText('Viewer',{exact:true}).click();
  await page.getByText('Continue watching').waitFor();
  assert.deepEqual(errors,[]);console.log('Local playback, captions, seeking, mini player, resume, bookmarks and profiles passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

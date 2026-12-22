package app.cielata.mobile;

import android.content.Context;
import android.os.*;
import android.view.MotionEvent;
import android.view.View;
import android.widget.TextView;
import androidx.media3.ui.PlayerView;
import androidx.media3.common.*;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.io.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.json.*;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class NativeTest {
    @Test public void nativeTorrentStartup()throws Exception{
        Context ctx=InstrumentationRegistry.getInstrumentation().getTargetContext();
        Swarm swarm=new Swarm(ctx.getCacheDir(),"qa-"+java.util.UUID.randomUUID());
        Thread cancel=new Thread(()->{SystemClock.sleep(2500);swarm.stopped=true;});
        cancel.start();
        try{
            swarm.connect("1234567890abcdef1234567890abcdef12345678",1);
            fail("Unexpected fixture peers");
        }catch(IOException expected){
            assertTrue("Early startup failure",swarm.stopped);
            assertNotNull("Missing native handle",swarm.handle);
            assertTrue(swarm.handle.isValid());
        }finally{swarm.shutdown();cancel.join();}
    }
    @Test public void publicCastLinksOnly()throws Exception{
        assertTrue(ScreenCast.eligible(Endpoint.parse("https://example.org/video.mp4",true)));
        assertTrue(ScreenCast.eligible(Endpoint.parse("https://example.org/movie.webm",true)));
        assertFalse(ScreenCast.eligible(Endpoint.parse("https://example.org/stream.m3u8",true)));
        assertFalse(ScreenCast.eligible(Endpoint.parse("https://example.org/video.mp4?token=fixture",true)));
        assertFalse(ScreenCast.eligible(null));
    }
    @Test public void scheduledReminder()throws Exception{
        Context ctx=InstrumentationRegistry.getInstrumentation().getTargetContext();
        String key=java.util.UUID.randomUUID().toString();
        androidx.work.WorkManager manager=androidx.work.WorkManager.getInstance(ctx);
        ReleaseReminder.schedule(ctx,key,System.currentTimeMillis()+3600000).getResult().get(10,TimeUnit.SECONDS);
        assertTrue(manager.getWorkInfosForUniqueWork("release-"+key).get(10,TimeUnit.SECONDS)
            .stream().anyMatch(info->info.getState()==androidx.work.WorkInfo.State.ENQUEUED));
        ReleaseReminder.schedule(ctx,key,0).getResult().get(10,TimeUnit.SECONDS);
        assertTrue(manager.getWorkInfosForUniqueWork("release-"+key).get(10,TimeUnit.SECONDS)
            .stream().noneMatch(info->!info.getState().isFinished()));
    }
    @Test public void deliverReminder()throws Exception{
        Context ctx=InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("app.cielata.mobile.qa",ctx.getPackageName());
        if(!ReleaseReminder.allowed(ctx)){
            assertFalse(ctx.getSystemService(android.app.NotificationManager.class).areNotificationsEnabled());
            return;
        }
        String key=java.util.UUID.randomUUID().toString();
        android.app.NotificationManager notifications=ctx.getSystemService(android.app.NotificationManager.class);
        ReleaseReminder.schedule(ctx,key,System.currentTimeMillis()+1000).getResult().get(10,TimeUnit.SECONDS);
        androidx.work.WorkInfo job=androidx.work.WorkManager.getInstance(ctx)
            .getWorkInfosForUniqueWork("release-"+key).get(10,TimeUnit.SECONDS).get(0);
        int id=job.getId().hashCode();
        try{
            for(int n=0;n<80;n++){
                for(android.service.notification.StatusBarNotification item:notifications.getActiveNotifications()){
                    if(item.getId()!=id)continue;
                    assertEquals("Cielata release reminder",item.getNotification().extras.getString(android.app.Notification.EXTRA_TITLE));
                    assertEquals(android.app.Notification.VISIBILITY_PRIVATE,item.getNotification().visibility);
                    return;
                }
                Thread.sleep(250);
            }
            fail("Expected a scheduled reminder notification");
        }finally{notifications.cancel(id);}
    }
    @Test public void retryOnlyNetworkErrors(){
        assertTrue(AdaptivePlayer.networkFailure(PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED));
        assertTrue(AdaptivePlayer.networkFailure(PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT));
        assertFalse(AdaptivePlayer.networkFailure(PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS));
        assertFalse(AdaptivePlayer.networkFailure(PlaybackException.ERROR_CODE_DECODING_FAILED));
        assertFalse(AdaptivePlayer.networkFailure(PlaybackException.ERROR_CODE_IO_UNSPECIFIED));
    }
    @Test public void installedReleaseCandidate(){
        assertTrue(ReleaseCheck.newer("0.6.0","0.6.0-rc.1"));
        assertTrue(ReleaseCheck.newer("0.6.1","0.6.0-rc.12"));
        assertFalse(ReleaseCheck.newer("0.5.8","0.6.0-rc.1"));
        assertFalse(ReleaseCheck.newer("0.6.0-rc.2","0.6.0-rc.1"));
        assertFalse(ReleaseCheck.newer("0.6.0","0.6.0-rc.0"));
        assertFalse(ReleaseCheck.valid("0.6.0-rc.1"));
    }
    @Test public void stableReleases()throws Exception{
        JSONObject release=new JSONObject("{draft:false,prerelease:false,tag_name:'v0.10.0',assets:["+
            "{name:'Cielata-Android.apk',state:uploaded,size:10},{name:'SHA256SUMS.txt',state:uploaded,size:2}]}");
        assertEquals("0.10.0",ReleaseCheck.parse(release,"0.9.99"));
        assertEquals("current",ReleaseCheck.parse(release,"0.10.0"));
        assertEquals("current",ReleaseCheck.parse(release,"1.0.0"));
        assertFalse(ReleaseCheck.valid("1.2.3/other"));
        release.put("prerelease",true);
        try{ReleaseCheck.parse(release,"0.1.0");fail("preview accepted");}catch(IOException expected){}
        release.put("prerelease",false).put("assets",new JSONArray());
        try{ReleaseCheck.parse(release,"0.1.0");fail("missing assets accepted");}catch(IOException expected){}
    }
    private void touch(PlayerView view,int action,float x){
        long now=SystemClock.uptimeMillis();
        MotionEvent event=MotionEvent.obtain(now,now,action,x,200,0);
        try{view.dispatchTouchEvent(event);}finally{event.recycle();}
    }
    private void gestures(Context ctx,ExoPlayer p){
        p.pause();p.seekTo(2000);
        PlayerView view=new PlayerView(ctx);
        view.layout(0,0,1000,600);
        view.setPlayer(p);view.hideController();
        TextView hint=new TextView(ctx);
        AtomicBoolean active=new AtomicBoolean(true);
        AdaptiveSeek seek=new AdaptiveSeek(view,p,hint,active::get);
        view.setOnTouchListener(seek);
        try{
            touch(view,MotionEvent.ACTION_DOWN,200);
            touch(view,MotionEvent.ACTION_MOVE,450);
            assertEquals(View.VISIBLE,hint.getVisibility());
            assertEquals(2000,p.getCurrentPosition());
            touch(view,MotionEvent.ACTION_CANCEL,450);
            assertEquals(View.GONE,hint.getVisibility());
            assertEquals(2000,p.getCurrentPosition());
            touch(view,MotionEvent.ACTION_DOWN,200);
            touch(view,MotionEvent.ACTION_MOVE,450);
            touch(view,MotionEvent.ACTION_UP,450);
            assertEquals(2000+p.getDuration()/4,p.getCurrentPosition(),2);
            for(int x:new int[]{100,900}){
                for(int i=0;i<2;i++){
                    touch(view,MotionEvent.ACTION_DOWN,x);
                    touch(view,MotionEvent.ACTION_UP,x);
                }
                assertEquals(x==100?0:10000,p.getCurrentPosition());
            }
            p.seekTo(2000);
            touch(view,MotionEvent.ACTION_DOWN,200);
            active.set(false);
            touch(view,MotionEvent.ACTION_UP,700);
            assertEquals(2000,p.getCurrentPosition());
        }finally{seek.reset();view.setPlayer(null);}
    }
    @Test public void dash()throws Exception {play("test.mpd");}
    @Test public void hls()throws Exception {play("master.m3u8");}
    private void switchLanguage(android.app.Instrumentation i,ExoPlayer p,String language)throws Exception{
        CountDownLatch selected=new CountDownLatch(1);
        Player.Listener listener=new Player.Listener(){
            @Override public void onTracksChanged(Tracks tracks){
                for(Tracks.Group g:tracks.getGroups()){
                    if(g.getType()!=C.TRACK_TYPE_AUDIO)continue;
                    for(int n=0;n<g.length;n++)
                        if(g.isTrackSelected(n)&&language.equals(g.getTrackFormat(n).language))selected.countDown();
                }
            }
        };
        i.runOnMainSync(()->{
            p.addListener(listener);
            for(Tracks.Group g:p.getCurrentTracks().getGroups()){
                if(g.getType()!=C.TRACK_TYPE_AUDIO)continue;
                for(int n=0;n<g.length;n++){
                    if(language.equals(g.getTrackFormat(n).language)&&g.isTrackSupported(n)){
                        AdaptivePlayer.selectAudio(p,new TrackSelectionOverride(g.getMediaTrackGroup(),n));
                        listener.onTracksChanged(p.getCurrentTracks());
                        return;
                    }
                }
            }
            fail("Missing audio track "+language);
        });
        assertTrue("Could not switch to "+language,selected.await(10,TimeUnit.SECONDS));
        i.runOnMainSync(()->p.removeListener(listener));
    }
    private void play(String manifest)throws Exception{
        android.app.Instrumentation i=InstrumentationRegistry.getInstrumentation();
        Context ctx=i.getTargetContext();
        File dir=new File(ctx.getCacheDir(),"streams");dir.mkdirs();
        for(String name:i.getContext().getAssets().list("streams")){
            try(InputStream in=i.getContext().getAssets().open("streams/"+name);
                OutputStream out=new FileOutputStream(new File(dir,name))){
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))!=-1)out.write(buf,0,n);
            }
        }
        AtomicReference<ExoPlayer> player=new AtomicReference<>();
        CountDownLatch rendered=new CountDownLatch(1);
        AtomicReference<String> error=new AtomicReference<>();
        AtomicInteger variants=new AtomicInteger();
        i.runOnMainSync(()->{
            ExoPlayer p=new ExoPlayer.Builder(ctx).build();player.set(p);
            p.addListener(new Player.Listener(){
                @Override public void onPlayerError(PlaybackException e){error.set(e.getErrorCodeName());rendered.countDown();}
                @Override public void onIsPlayingChanged(boolean playing){
                    if(playing){
                        for(Tracks.Group g:p.getCurrentTracks().getGroups())
                            if(g.getType()==C.TRACK_TYPE_VIDEO)variants.addAndGet(g.length);
                        rendered.countDown();
                    }
                }
            });
            p.setMediaItem(MediaItem.fromUri(android.net.Uri.fromFile(new File(dir,manifest))));
            p.prepare();p.play();
        });
        try{
            assertTrue(rendered.await(30,TimeUnit.SECONDS));assertNull(error.get());
            assertTrue("Expected two resolutions",variants.get()>=2);
            if(manifest.endsWith(".mpd")){
                switchLanguage(i,player.get(),"es");
                switchLanguage(i,player.get(),"en");
                i.runOnMainSync(()->AdaptivePlayer.selectAudio(player.get(),null));
            }
            Thread.sleep(1200);
            i.runOnMainSync(()->{
                assertTrue(player.get().getCurrentPosition()>0);
                gestures(ctx,player.get());
            });
        }finally{i.runOnMainSync(()->player.get().release());}
    }
    @Test public void refreshAfterConflict()throws Exception{
        JSONObject local=new JSONObject("{titles:[],saved:[b],watched:[],progress:{b:{updated:2}}}");
        AtomicInteger reads=new AtomicInteger(),writes=new AtomicInteger();
        JSONObject result=LibraryWorker.reconcile(local,data->{
            if(data==null)return new JSONObject(reads.incrementAndGet()==1?
                "{revision:3,snapshot:{titles:[],saved:[a],watched:[]}}":
                "{revision:4,snapshot:{titles:[],saved:[c],watched:[c],progress:{b:{updated:9}}}}");
            if(writes.incrementAndGet()==1)throw new LibraryWorker.Conflict();
            assertEquals(4,data.getLong("revision"));
            return null;
        });
        assertEquals(2,writes.get());
        assertEquals("[\"c\",\"b\"]",result.getJSONArray("saved").toString());
        assertEquals(9,result.getJSONObject("progress").getJSONObject("b").getLong("updated"));
        reads.set(0);
        try{
            LibraryWorker.reconcile(local,data->{
                if(data!=null)throw new LibraryWorker.Conflict();
                reads.incrementAndGet();
                return new JSONObject("{revision:1,snapshot:{titles:[],saved:[],watched:[]}}");
            });
            fail("Unexpected success");
        }catch(LibraryWorker.Conflict expected){assertEquals(2,reads.get());}
    }
    @Test public void encryptedSyncAndConflict()throws Exception{
        Context ctx=InstrumentationRegistry.getInstrumentation().getTargetContext();
        String sealed=Providers.encrypt("worker:token:a","test-session");
        assertEquals("test-session",Providers.decrypt("worker:token:a",sealed));
        assertEquals("",Providers.decrypt("worker:token:b",sealed));
        JSONObject cloud=new JSONObject("{titles:[],saved:[a],watched:[],progress:{a:{updated:5}}}");
        JSONObject local=new JSONObject("{titles:[],saved:[a,b],watched:[b],progress:{a:{updated:1},b:{updated:9}}}");
        LibraryMerge.merge(cloud,local);LibraryMerge.merge(cloud,local);
        assertEquals(2,cloud.getJSONArray("saved").length());
        assertEquals(5,cloud.getJSONObject("progress").getJSONObject("a").getLong("updated"));
        assertEquals(9,cloud.getJSONObject("progress").getJSONObject("b").getLong("updated"));
    }
}

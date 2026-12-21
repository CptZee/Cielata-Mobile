package app.cielata.mobile;

import android.app.*;
import android.view.*;
import android.widget.*;
import android.webkit.*;
import android.os.*;
import androidx.media3.common.*;
import androidx.media3.datasource.ResolvingDataSource;
import androidx.media3.datasource.okhttp.OkHttpDataSource;
import androidx.media3.exoplayer.*;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.PlayerView;
import java.net.*;
import java.io.IOException;
import java.util.*;
import okhttp3.OkHttpClient;

final class AdaptivePlayer {
    private final MainActivity activity;
    private final WebView web;
    private final Providers providers;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private FrameLayout overlay;
    private LinearLayout actions;
    private ExoPlayer player;
    private int session;
    private boolean saver;
    private AdaptiveHosts hosts;
    private AlertDialog hostDialog;
    private AdaptiveSeek seek;
    private boolean foreground;
    void foreground(boolean visible){
        foreground=visible;
        if(!visible){cancelPrompt();if(seek!=null)seek.reset();}
    }
    private void cancelPrompt(){
        if(hosts!=null)hosts.cancelPrompt();
        if(hostDialog!=null){hostDialog.dismiss();hostDialog=null;}
    }
    private void requestHost(String host,java.util.concurrent.CompletableFuture<Boolean> answer){
        if(Looper.myLooper()==Looper.getMainLooper()){answer.complete(false);return;}
        handler.post(()->{
            if(answer.isDone()||player==null||!foreground||activity.isFinishing()||
               activity.isDestroyed()||activity.isInPictureInPictureMode()){
                answer.complete(false);return;
            }
            AlertDialog dialog=new AlertDialog.Builder(activity)
                .setTitle("Allow another media host?")
                .setMessage(host+"\n\nThis video uses another server. It will receive your IP address and requests for media, subtitles or playback keys. Allow it only for this playback?")
                .setPositiveButton("Allow for this video",(d,w)->answer.complete(true))
                .setNegativeButton("Block",(d,w)->answer.complete(false))
                .setOnCancelListener(d->answer.complete(false)).create();
            hostDialog=dialog;
            answer.whenComplete((ok,error)->handler.post(()->{
                if(hostDialog==dialog){dialog.dismiss();hostDialog=null;}
            }));
            dialog.show();
        });
    }
    private final Runnable tick=new Runnable(){
        public void run(){
            if(player==null||!player.isPlaying())return;
            report(false,false);
            handler.postDelayed(this,5000);
        }
    };
    AdaptivePlayer(MainActivity activity,WebView web,Providers providers){
        this.activity=activity;this.web=web;this.providers=providers;
    }
    @JavascriptInterface public void open(int id,String token,long start,boolean dataSaver,String language,boolean gestures,boolean retry){
        URL url=providers.takeMedia(token);
        activity.runOnUiThread(()->{
            if(activity.isDestroyed())return;
            close(false);session=id;saver=dataSaver;
            try{
                if(url==null||activity.isFinishing())throw new IOException();
                String path=url.getPath().toLowerCase(Locale.ROOT);
                String mime=path.endsWith(".mpd")?MimeTypes.APPLICATION_MPD:
                    path.endsWith(".m3u8")?MimeTypes.APPLICATION_M3U8:null;
                if(mime==null)throw new IOException();
                final AdaptiveHosts policy=new AdaptiveHosts(url.getHost(),this::requestHost);
                hosts=policy;
                OkHttpClient http=new OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
                    .dns(host->{
                        List<InetAddress> ips=Arrays.asList(InetAddress.getAllByName(host));
                        for(InetAddress ip:ips)try{Endpoint.check(ip);}catch(IOException e){throw new UnknownHostException();}
                        return ips;
                    }).build();
                ResolvingDataSource.Factory sources=new ResolvingDataSource.Factory(
                    new OkHttpDataSource.Factory(http),spec->{
                        policy.check(spec.uri.toString());
                        return spec;
                    });
                androidx.media3.exoplayer.trackselection.DefaultTrackSelector selector=
                    new androidx.media3.exoplayer.trackselection.DefaultTrackSelector(activity);
                selector.setParameters(selector.buildUponParameters().setExceedVideoConstraintsIfNecessary(!saver));
                player=new ExoPlayer.Builder(activity).setTrackSelector(selector).setMediaSourceFactory(new DefaultMediaSourceFactory(sources)).build();
                player.setAudioAttributes(AudioAttributes.DEFAULT,true);
                player.setHandleAudioBecomingNoisy(true);
                player.setTrackSelectionParameters(player.getTrackSelectionParameters().buildUpon()
                    .setPreferredAudioLanguage(language).setPreferredTextLanguage(language)
                    .setMaxVideoSize(Integer.MAX_VALUE,saver?720:Integer.MAX_VALUE)
                    .build());
                overlay=new FrameLayout(activity);
                PlayerView view=new PlayerView(activity);
                view.setKeepContentOnPlayerReset(false);view.setPlayer(player);view.setShowSubtitleButton(true);
                overlay.addView(view,new FrameLayout.LayoutParams(-1,-1));
                if(gestures){
                    TextView hint=new TextView(activity);
                    hint.setTextColor(0xffffffff);hint.setBackgroundColor(0xed171320);
                    hint.setTextSize(20);hint.setPadding(24,12,24,12);
                    overlay.addView(hint,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
                    seek=new AdaptiveSeek(view,player,hint,()->foreground&&!activity.isInPictureInPictureMode());
                    view.setOnTouchListener(seek);
                }
                actions=new LinearLayout(activity);
                button("Close",()->close(false));button("Tracks",this::tracks);
                button("Sleep",this::sleepMenu);button("PiP",()->activity.nativePip());
                overlay.addView(actions,new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.CENTER_HORIZONTAL));
                view.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener)
                    visibility->{if(actions!=null&&!activity.isInPictureInPictureMode())actions.setVisibility(visibility);});
                web.setVisibility(View.GONE);
                activity.addContentView(overlay,new ViewGroup.LayoutParams(-1,-1));
                final ExoPlayer owner=player;
                player.addListener(new Player.Listener(){
                    private boolean retried;
                    public void onPlayerError(PlaybackException e){
                        if(player!=owner)return;
                        boolean network=networkFailure(e.errorCode);
                        if(network&&retry&&!retried&&foreground&&owner.getPlayWhenReady()){
                            retried=true;
                            handler.post(()->{
                                if(player!=owner)return;
                                if(foreground&&owner.getPlayWhenReady())owner.prepare();
                                else close(true,true);
                            });
                            return;
                        }
                        close(true,network);
                    }
                    public void onIsPlayingChanged(boolean playing){
                        if(player!=owner)return;
                        overlay.setKeepScreenOn(playing);
                        handler.removeCallbacks(tick);
                        if(playing)handler.postDelayed(tick,5000);
                        else report(false,false);
                    }
                    public void onPlaybackStateChanged(int state){
                        if(player==owner&&state==Player.STATE_ENDED)close(false);
                    }
                });
                player.setMediaItem(new MediaItem.Builder().setUri(url.toString()).setMimeType(mime).build(),
                    start>0?start:C.TIME_UNSET);
                player.prepare();player.play();
            }catch(Exception e){if(player==null){if(hosts!=null)hosts.close();hosts=null;report(true,true);}else close(true);}
        });
    }
    private void button(String label,Runnable action){
        Button b=new Button(activity);b.setMinWidth(0);b.setMinimumWidth(0);b.setAllCaps(false);b.setText(label);b.setOnClickListener(v->action.run());actions.addView(b);
    }
    private long sleepUntil;
    private final Runnable sleep=()->{sleepUntil=0;pause();};
    private void sleepMenu(){
        final ExoPlayer owner=player;
        long left=sleepUntil-android.os.SystemClock.elapsedRealtime();
        String title=left>0?"Sleep in "+((left+59999)/60000)+" min":"Sleep timer";
        new AlertDialog.Builder(activity).setTitle(title)
            .setItems(new String[]{"15 min","30 min","60 min","Cancel timer"},(dialog,i)->{
                if(player!=owner||owner==null)return;
                handler.removeCallbacks(sleep);
                long delay=new int[]{15,30,60,0}[i]*60000L;
                sleepUntil=delay==0?0:android.os.SystemClock.elapsedRealtime()+delay;
                if(delay>0)handler.postDelayed(sleep,delay);
            }).show();
    }
    private Presentation presentation;
    private void tracks(){
        final ExoPlayer owner=player;
        new AlertDialog.Builder(activity).setTitle("Playback options")
            .setItems(new String[]{"Video quality","Audio language",presentation==null?"External display":"Return to phone"},(d,i)->{
                if(owner==null||player!=owner)return;
                if(i==0)quality();else if(i==1)audio(owner);else display(owner);
            }).show();
    }
    static void selectAudio(ExoPlayer owner,TrackSelectionOverride track){
        TrackSelectionParameters.Builder builder=owner.getTrackSelectionParameters().buildUpon()
            .clearOverridesOfType(C.TRACK_TYPE_AUDIO);
        if(track!=null)builder.setOverrideForType(track);
        owner.setTrackSelectionParameters(builder.build());
    }
    private void audio(ExoPlayer owner){
        List<TrackSelectionOverride> picks=new ArrayList<>();
        List<String> labels=new ArrayList<>();labels.add("Automatic");
        for(Tracks.Group g:owner.getCurrentTracks().getGroups()){
            if(g.getType()!=C.TRACK_TYPE_AUDIO)continue;
            for(int i=0;i<g.length;i++)if(g.isTrackSupported(i)){
                Format f=g.getTrackFormat(i);
                String language=f.language==null?"":Locale.forLanguageTag(f.language).getDisplayName();
                String label=(language+" "+(f.label==null?"":f.label)).trim();
                labels.add((g.isTrackSelected(i)?"Selected - ":"")+(label.isEmpty()?"Audio "+labels.size():label));
                picks.add(new TrackSelectionOverride(g.getMediaTrackGroup(),i));
            }
        }
        new AlertDialog.Builder(activity).setTitle("Audio language")
            .setItems(labels.toArray(new String[0]),(dialog,i)->{
                if(player!=owner)return;
                selectAudio(owner,i==0?null:picks.get(i-1));
            }).show();
    }
    private void display(ExoPlayer owner){
        if(presentation!=null){presentation.dismiss();return;}
        android.hardware.display.DisplayManager manager=activity.getSystemService(android.hardware.display.DisplayManager.class);
        Display[] screens=manager.getDisplays(android.hardware.display.DisplayManager.DISPLAY_CATEGORY_PRESENTATION);
        if(screens.length==0){Toast.makeText(activity,"Connect an external display first",Toast.LENGTH_LONG).show();return;}
        new AlertDialog.Builder(activity).setTitle("Show video on")
            .setItems(Arrays.stream(screens).map(Display::getName).toArray(String[]::new),(d,i)->{
                if(player!=owner||presentation!=null)return;
                Presentation screen=new Presentation(activity,screens[i]);
                PlayerView remote=new PlayerView(screen.getContext());
                remote.setUseController(false);screen.setContentView(remote);
                PlayerView local=(PlayerView)overlay.getChildAt(0);
                screen.setOnDismissListener(dialog->{
                    if(presentation!=screen)return;
                    presentation=null;remote.setPlayer(null);
                    if(player==owner){local.setPlayer(null);local.setPlayer(owner);}
                });
                try{
                    screen.show();presentation=screen;remote.setPlayer(owner);
                }catch(WindowManager.InvalidDisplayException e){
                    Toast.makeText(activity,"Display disconnected",Toast.LENGTH_SHORT).show();
                }
            }).show();
    }
    private void quality(){
        final ExoPlayer owner=player;
        if(owner==null)return;
        TreeMap<Integer,TrackSelectionOverride> options=new TreeMap<>(Collections.reverseOrder());
        for(Tracks.Group group:owner.getCurrentTracks().getGroups()){
            if(group.getType()!=C.TRACK_TYPE_VIDEO)continue;
            for(int i=0;i<group.length;i++){
                int h=group.getTrackFormat(i).height;
                if(h>0&&(!saver||h<=720)&&group.isTrackSupported(i))
                    options.putIfAbsent(h,new TrackSelectionOverride(group.getMediaTrackGroup(),i));
            }
        }
        ArrayList<String> labels=new ArrayList<>();labels.add(saver?"Auto (up to 720p)":"Auto");
        for(Integer height:options.keySet())labels.add(height+"p");
        new AlertDialog.Builder(activity).setTitle("Video quality").setItems(labels.toArray(new String[0]),(dialog,i)->{
            if(owner!=player)return;
            TrackSelectionParameters.Builder builder=owner.getTrackSelectionParameters().buildUpon()
                .clearOverridesOfType(C.TRACK_TYPE_VIDEO);
            if(i>0)builder.setOverrideForType(new ArrayList<>(options.values()).get(i-1));
            owner.setTrackSelectionParameters(builder.build());
        }).show();
    }
    static boolean networkFailure(int code){
        return code==PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED||
            code==PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT;
    }
    private void report(boolean closed,boolean error){report(closed,error,false);}
    private void report(boolean closed,boolean error,boolean network){
        long at=0,length=0;
        if(player!=null&&!player.isCurrentMediaItemLive()&&player.getDuration()>0){
            at=player.getCurrentPosition();length=player.getDuration();
        }
        if(!activity.isDestroyed())web.evaluateJavascript("window.adaptiveProgress("+session+","+at+","+length+","+closed+","+(network?"'network'":Boolean.toString(error))+")",null);
    }
    void pip(boolean active){if(active){cancelPrompt();if(seek!=null)seek.reset();}if(actions!=null)actions.setVisibility(active?View.GONE:View.VISIBLE);}
    boolean active(){return player!=null;}
    void pause(){if(player!=null)player.pause();}
    void close(boolean error){close(error,false);}
    private void close(boolean error,boolean network){
        if(player==null)return;
        if(hosts!=null)hosts.close();
        hosts=null;cancelPrompt();
        handler.removeCallbacks(sleep);sleepUntil=0;handler.removeCallbacks(tick);report(true,error,network);
        if(seek!=null){seek.reset();seek=null;}
        ExoPlayer old=player;player=null;
        if(presentation!=null){presentation.dismiss();presentation=null;}
        if(overlay!=null&&overlay.getChildAt(0) instanceof PlayerView)
            ((PlayerView)overlay.getChildAt(0)).setPlayer(null);
        old.release();
        if(overlay!=null&&overlay.getParent()!=null)((ViewGroup)overlay.getParent()).removeView(overlay);
        actions=null;overlay=null;web.setVisibility(View.VISIBLE);
    }
}

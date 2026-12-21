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
    private final Runnable tick=new Runnable(){
        public void run(){
            if(player==null)return;
            report(false,false);
            handler.postDelayed(this,5000);
        }
    };
    AdaptivePlayer(MainActivity activity,WebView web,Providers providers){
        this.activity=activity;this.web=web;this.providers=providers;
    }
    @JavascriptInterface public void open(int id,String token,long start,boolean dataSaver,String language){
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
                // Pin every manifest, key, subtitle and segment to the approved origin.
                OkHttpClient http=new OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
                    .dns(host->{
                        List<InetAddress> ips=Arrays.asList(InetAddress.getAllByName(host));
                        for(InetAddress ip:ips)try{Endpoint.check(ip);}catch(IOException e){throw new UnknownHostException();}
                        return ips;
                    }).build();
                ResolvingDataSource.Factory sources=new ResolvingDataSource.Factory(
                    new OkHttpDataSource.Factory(http),spec->{
                        try{
                            URL next=Endpoint.parse(spec.uri.toString(),true);
                            if(!url.getHost().equalsIgnoreCase(next.getHost()))throw new IOException();
                        }catch(Exception e){throw new IOException("Unapproved adaptive resource");}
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
                actions=new LinearLayout(activity);
                button("Close",()->close(false));button("Quality",this::quality);
                button("PiP",()->activity.nativePip());
                overlay.addView(actions,new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.CENTER_HORIZONTAL));
                view.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener)
                    visibility->{if(actions!=null&&!activity.isInPictureInPictureMode())actions.setVisibility(visibility);});
                web.setVisibility(View.GONE);
                activity.addContentView(overlay,new ViewGroup.LayoutParams(-1,-1));
                final ExoPlayer owner=player;
                player.addListener(new Player.Listener(){
                    public void onPlayerError(PlaybackException e){if(player==owner)close(true);}
                    public void onIsPlayingChanged(boolean playing){if(player==owner)overlay.setKeepScreenOn(playing);}
                    public void onPlaybackStateChanged(int state){
                        if(player==owner&&state==Player.STATE_ENDED)close(false);
                    }
                });
                player.setMediaItem(new MediaItem.Builder().setUri(url.toString()).setMimeType(mime).build(),
                    start>0?start:C.TIME_UNSET);
                player.prepare();player.play();handler.post(tick);
            }catch(Exception e){if(player==null)report(true,true);else close(true);}
        });
    }
    private void button(String label,Runnable action){
        Button b=new Button(activity);b.setText(label);b.setOnClickListener(v->action.run());actions.addView(b);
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
    private void report(boolean closed,boolean error){
        long at=0,length=0;
        if(player!=null&&!player.isCurrentMediaItemLive()&&player.getDuration()>0){
            at=player.getCurrentPosition();length=player.getDuration();
        }
        if(!activity.isDestroyed())web.evaluateJavascript("window.adaptiveProgress("+session+","+at+","+length+","+closed+","+error+")",null);
    }
    void pip(boolean active){if(actions!=null)actions.setVisibility(active?View.GONE:View.VISIBLE);}
    boolean active(){return player!=null;}
    void pause(){if(player!=null){player.pause();report(false,false);}}
    void close(boolean error){
        if(player==null)return;
        handler.removeCallbacks(tick);report(true,error);
        ExoPlayer old=player;player=null;
        if(overlay!=null&&overlay.getChildAt(0) instanceof PlayerView)
            ((PlayerView)overlay.getChildAt(0)).setPlayer(null);
        old.release();
        if(overlay!=null&&overlay.getParent()!=null)((ViewGroup)overlay.getParent()).removeView(overlay);
        actions=null;overlay=null;web.setVisibility(View.VISIBLE);
    }
}

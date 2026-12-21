package app.cielata.mobile;

import android.app.AlertDialog;
import android.webkit.JavascriptInterface;
import android.widget.*;
import androidx.mediarouter.media.MediaRouter;
import com.google.android.gms.cast.*;
import com.google.android.gms.cast.framework.*;
import java.net.URL;
import java.util.Locale;

final class ScreenCast {
    private final MainActivity activity;
    private final Providers providers;
    private SessionManager sessions;
    private CastSession sent;
    private AlertDialog picker;
    ScreenCast(MainActivity activity,Providers providers){this.activity=activity;this.providers=providers;}
    private void notice(String text){Toast.makeText(activity,text,Toast.LENGTH_LONG).show();}
    @JavascriptInterface public void stop(){
        activity.runOnUiThread(()->{
            if(picker!=null)picker.dismiss();
            if(sent!=null&&sessions!=null&&sent==sessions.getCurrentCastSession())sessions.endCurrentSession(true);
            sent=null;
        });
    }
    static boolean eligible(URL url){
        return url!=null&&"https".equals(url.getProtocol())&&url.getQuery()==null&&url.getUserInfo()==null&&
            url.getRef()==null&&url.getPath().toLowerCase(Locale.ROOT).matches(".+[.](mp4|webm)");
    }
    @JavascriptInterface public void choose(String token){
        URL url=providers.takeMedia(token);
        activity.runOnUiThread(()->{
            if(!eligible(url)||activity.isDestroyed()||activity.isFinishing())return;
            new AlertDialog.Builder(activity).setTitle("Cast this public video?")
                .setMessage("Google Cast discovers receivers on your network. The receiver gets the full video URL from "+url.getHost()+
                    " and contacts the media host directly. Only continue for a public, shareable link. Casting can replace current playback.")
                .setNegativeButton("Cancel",null).setPositiveButton("Choose receiver",(d,w)->discover(url)).show();
        });
    }
    private void discover(URL url){
        try{
            CastContext context=CastContext.getSharedInstance(activity);
            sessions=context.getSessionManager();
            CastSession current=sessions.getCurrentCastSession();
            if(current!=null&&current.isConnected()){
                new AlertDialog.Builder(activity).setTitle("Connected Cast receiver")
                    .setMessage(current.getCastDevice()==null?"Cast device":current.getCastDevice().getFriendlyName())
                    .setNegativeButton("Cancel",null).setPositiveButton("Play here",(d,w)->send(current,url))
                    .setNeutralButton("Disconnect",(d,w)->sessions.endCurrentSession(true)).show();
                return;
            }
            MediaRouter router=MediaRouter.getInstance(activity);
            androidx.mediarouter.media.MediaRouteSelector selector=context.getMergedSelector();
            LinearLayout devices=new LinearLayout(activity);devices.setOrientation(LinearLayout.VERTICAL);
            ScrollView list=new ScrollView(activity);list.addView(devices);
            String[] selected={null};
            Runnable refresh=()->{
                devices.removeAllViews();
                for(MediaRouter.RouteInfo route:router.getRoutes()){
                    if(!route.isEnabled()||!route.matchesSelector(selector)||route.isDefault())continue;
                    Button button=new Button(activity);button.setText(route.getName());
                    button.setOnClickListener(v->{
                        CastDevice device=route.getExtras()==null?null:CastDevice.getFromBundle(route.getExtras());
                        if(device==null){notice("Choose a Google Cast receiver");return;}
                        selected[0]=device.getDeviceId();devices.setVisibility(android.view.View.GONE);
                        route.select();notice("Connecting to Cast receiver");
                    });
                    devices.addView(button);
                }
                if(devices.getChildCount()==0){
                    TextView wait=new TextView(activity);wait.setText("Looking for receivers on this network...");devices.addView(wait);
                }
            };
            MediaRouter.Callback scan=new MediaRouter.Callback(){
                public void onRouteAdded(MediaRouter r,MediaRouter.RouteInfo route){refresh.run();}
                public void onRouteRemoved(MediaRouter r,MediaRouter.RouteInfo route){refresh.run();}
            };
            AlertDialog dialog=new AlertDialog.Builder(activity).setTitle("Cast video").setView(list)
                .setNegativeButton("Cancel",null).create();
            SessionManagerListener<CastSession> listener=new SessionManagerListener<CastSession>(){
                public void onSessionStarted(CastSession s,String id){if(dialog.isShowing()){
                    dialog.dismiss();
                    if(s.getCastDevice()!=null&&s.getCastDevice().getDeviceId().equals(selected[0]))send(s,url);
                    else notice("Receiver changed. Choose Cast again.");
                }}
                public void onSessionStartFailed(CastSession s,int error){dialog.dismiss();notice("Could not connect to receiver");}
                public void onSessionStarting(CastSession s){}
                public void onSessionEnding(CastSession s){}
                public void onSessionEnded(CastSession s,int error){}
                public void onSessionResumed(CastSession s,boolean suspended){}
                public void onSessionResuming(CastSession s,String id){}
                public void onSessionResumeFailed(CastSession s,int error){}
                public void onSessionSuspended(CastSession s,int reason){}
            };
            dialog.setOnDismissListener(d->{
                router.removeCallback(scan);sessions.removeSessionManagerListener(listener,CastSession.class);picker=null;
            });
            picker=dialog;dialog.show();sessions.addSessionManagerListener(listener,CastSession.class);
            router.addCallback(selector,scan,MediaRouter.CALLBACK_FLAG_PERFORM_ACTIVE_SCAN);refresh.run();
            list.postDelayed(()->{if(dialog.isShowing())dialog.dismiss();},60000);
        }catch(RuntimeException|LinkageError e){notice("Google Cast requires compatible Google Play services");}
    }
    private void send(CastSession session,URL url){
        if(!session.isConnected()||session.getRemoteMediaClient()==null){notice("Receiver disconnected");return;}
        String type=url.getPath().toLowerCase(Locale.ROOT).endsWith(".mp4")?"video/mp4":"video/webm";
        MediaInfo media=new MediaInfo.Builder(url.toString()).setContentType(type)
            .setStreamType(MediaInfo.STREAM_TYPE_BUFFERED).build();
        sent=session;
        session.getRemoteMediaClient().load(new MediaLoadRequestData.Builder().setMediaInfo(media).setAutoplay(true).build())
            .setResultCallback(result->notice(result.getStatus().isSuccess()?"Playing on Cast receiver":"Receiver could not play this link"));
    }
}

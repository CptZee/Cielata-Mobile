package app.cielata.mobile;

import android.app.*;
import android.content.*;
import android.os.IBinder;
import java.io.File;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;

public final class DownloadService extends Service {
    private static VideoTransfer active;
    private static URL source;
    private static String paused="",failed="";
    private static boolean valid(String id){return id!=null&&id.matches("[a-f0-9-]{36}");}
    static synchronized boolean begin(Context ctx,String id,URL url){
        if(active!=null||!valid(id)||state(ctx,id).startsWith("done:"))return false;
        active=new VideoTransfer(ctx.getFilesDir(),id);
        source=url;
        try{
            ctx.startForegroundService(new Intent(ctx,DownloadService.class).putExtra("id",id));
            return true;
        }catch(RuntimeException e){active=null;source=null;return false;}
    }
    static synchronized void pauseActive(){if(active!=null)active.stopped=true;}
    static synchronized void pause(String id){if(active!=null&&active.id.equals(id))pauseActive();}
    static synchronized String state(Context ctx,String id){
        if(!valid(id))return "invalid";
        if(active!=null&&active.id.equals(id))return active.stopped?"pausing":"running:"+active.percent;
        for(String ext:new String[]{".mp4",".webm"})
            if(new File(ctx.getFilesDir(),id+ext).isFile())return "done:"+id+ext;
        return id.equals(failed)?"failed":id.equals(paused)?"paused":"interrupted";
    }
    static synchronized boolean discard(Context ctx,String id){
        if(!valid(id)||(active!=null&&active.id.equals(id))||state(ctx,id).startsWith("done:"))return false;
        VideoTransfer task=new VideoTransfer(ctx.getFilesDir(),id);
        return (!task.part.exists()||task.part.delete())&&(!task.meta.exists()||task.meta.delete());
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        final VideoTransfer task;
        final URL url;
        synchronized(DownloadService.class){
            task=active;url=source;
            if(task==null||intent==null||!task.id.equals(intent.getStringExtra("id"))){
                stopSelf(startId);return START_NOT_STICKY;
            }
        }
        NotificationManager manager=getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("offline","Downloads",NotificationManager.IMPORTANCE_LOW));
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE);
        startForeground(11,new Notification.Builder(this,"offline").setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Cielata download").setContentText("Manage in Library").setOngoing(true)
            .setContentIntent(open).setProgress(0,0,true).build());
        new Thread(()->{
            HttpsURLConnection connection=null;
            boolean complete=false;
            try{
                for(InetAddress ip:InetAddress.getAllByName(url.getHost()))Endpoint.check(ip);
                if(!task.stopped){
                    connection=(HttpsURLConnection)url.openConnection();
                    task.copy(connection);
                    complete=true;
                }
            }catch(Exception ignored){
                // The Library reports failure without exposing provider URLs.
            }finally{
                if(connection!=null)connection.disconnect();
                synchronized(DownloadService.class){
                    paused=task.stopped?task.id:"";
                    failed=task.stopped||complete?"":task.id;
                    stopForeground(STOP_FOREGROUND_REMOVE);
                    stopSelf(startId);
                    active=null;source=null;
                }
            }
        },"Cielata download").start();
        return START_NOT_STICKY;
    }
}

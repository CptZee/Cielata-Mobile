package app.cielata.mobile;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import androidx.work.*;
import java.util.concurrent.TimeUnit;

public final class ReleaseReminder extends Worker {
    public ReleaseReminder(Context c,WorkerParameters p){super(c,p);}
    private static final String CHANNEL="release-reminders";
    static boolean allowed(Context c){
        NotificationManager manager=c.getSystemService(NotificationManager.class);
        NotificationChannel channel=manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled()&&(channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static Operation schedule(Context c,String key,long date){
        String job="release-"+key;
        WorkManager manager=WorkManager.getInstance(c);
        if(date==0)return manager.cancelUniqueWork(job);
        return manager.enqueueUniqueWork(job,ExistingWorkPolicy.REPLACE,new OneTimeWorkRequest.Builder(ReleaseReminder.class)
            .setInitialDelay(Math.max(0,date-System.currentTimeMillis()),TimeUnit.MILLISECONDS).build());
    }
    @Override public Result doWork(){
        Context c=getApplicationContext();
        NotificationManager manager=c.getSystemService(NotificationManager.class);
        if(!allowed(c)||isStopped())return Result.success();
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Release reminders",NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open=PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE);
        Notification notice=new Notification.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("Cielata release reminder").setContentText("Check your release reminders in Settings.")
            .setContentIntent(open).setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).build();
        try{manager.notify(getId().hashCode(),notice);}catch(SecurityException ignored){}
        return Result.success();
    }
}

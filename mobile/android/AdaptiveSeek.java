package app.cielata.mobile;

import android.os.*;
import android.view.*;
import android.widget.TextView;
import androidx.media3.common.Player;
import androidx.media3.ui.PlayerView;
import java.util.Locale;
import java.util.function.BooleanSupplier;

// PlayerView dispatches touches to its buttons and timeline before this listener.
final class AdaptiveSeek implements View.OnTouchListener {
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final PlayerView view;
    private final Player player;
    private final TextView hint;
    private final BooleanSupplier active;
    private final float density;
    private final Runnable click=this::singleTap;
    private final Runnable hide=this::hideHint;
    private float x,y,lastX,lastY;
    private long start,at,target,lastTap;
    private boolean tracking,pending;

    AdaptiveSeek(PlayerView view,Player player,TextView hint,BooleanSupplier active){
        this.view=view;this.player=player;this.hint=hint;this.active=active;
        density=view.getResources().getDisplayMetrics().density;
        hideHint();
    }
    private void hideHint(){hint.setVisibility(View.GONE);}
    private void singleTap(){
        pending=false;
        if(active.getAsBoolean())view.performClick();
    }
    void reset(){
        tracking=pending=false;
        handler.removeCallbacks(click);handler.removeCallbacks(hide);hideHint();
    }
    private boolean available(){
        return active.getAsBoolean()&&view.getWidth()>0&&player.getDuration()>0&&
            !player.isCurrentMediaItemLive()&&player.isCurrentMediaItemSeekable()&&!player.isPlayingAd();
    }
    private void preview(long ms){
        target=Math.max(0,Math.min(player.getDuration(),ms));
        hint.setText(String.format(Locale.ROOT,"%d:%02d",target/60000,target/1000%60));
        hint.setVisibility(View.VISIBLE);
    }
    @Override public boolean onTouch(View v,MotionEvent e){
        int action=e.getActionMasked();
        if(!available()||e.getPointerCount()!=1||action==MotionEvent.ACTION_CANCEL){
            boolean consumed=tracking;reset();return consumed;
        }
        float px=e.getX(),py=e.getY();
        if(action==MotionEvent.ACTION_DOWN){
            if(pending)handler.removeCallbacks(click);
            handler.removeCallbacks(hide);hideHint();
            tracking=true;x=px;y=py;start=e.getEventTime();at=player.getCurrentPosition();target=-1;
            return true;
        }
        if(!tracking)return false;
        float dx=px-x,dy=py-y;
        if(Math.abs(dy)>Math.max(12*density,Math.abs(dx))){reset();return true;}
        if(action==MotionEvent.ACTION_MOVE||action==MotionEvent.ACTION_UP){
            if(target>=0||Math.abs(dx)>=16*density){
                pending=false;
                preview(at+Math.round(dx/view.getWidth()*Math.min(120000L,player.getDuration())));
            }
        }
        if(action!=MotionEvent.ACTION_UP)return true;
        tracking=false;
        if(target<0){
            if(e.getEventTime()-start>350||Math.hypot(dx,dy)>12*density){reset();return true;}
            float side=px/view.getWidth();
            if(side>.4f&&side<.6f){reset();singleTap();return true;}
            if(!pending||e.getEventTime()-lastTap>350||Math.hypot(px-lastX,py-lastY)>44*density||
                    (lastX<view.getWidth()/2f)!=(side<.5f)){
                pending=true;lastX=px;lastY=py;lastTap=e.getEventTime();
                handler.postDelayed(click,350);return true;
            }
            pending=false;
            preview(player.getCurrentPosition()+(side<.5f?-10000:10000));
        }
        player.seekTo(target);
        handler.postDelayed(hide,800);
        return true;
    }
}

package app.cielata.mobile;

import android.content.Context;
import android.content.pm.PackageManager;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.work.*;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class RestartTest {
    private void approval(Context ctx,boolean first)throws Exception{
        android.app.Instrumentation inst=InstrumentationRegistry.getInstrumentation();
        android.app.Activity activity=inst.startActivitySync(new android.content.Intent(ctx,MainActivity.class)
            .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK));
        java.util.concurrent.CountDownLatch result=new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.atomic.AtomicReference<Torrents> bridge=new java.util.concurrent.atomic.AtomicReference<>();
        inst.runOnMainSync(()->bridge.set(new Torrents(activity,new android.webkit.WebView(activity){
            @Override public void evaluateJavascript(String script,android.webkit.ValueCallback<String> callback){
                if(script.startsWith("window.torrentResult("))result.countDown();
            }
        })));
        Torrents torrents=bridge.get();
        try{
            String profile="fixture-torrent";
            if(first)assertTrue(torrents.forget(profile));
            assertEquals(!first,torrents.allowed(profile));
            assertFalse(torrents.allowed("other"));
            // An invalid hash exercises the approval flow without starting discovery.
            torrents.begin("1234567890abcdef1234567890abcdef","invalid","",profile);
            if(first){
                android.app.UiAutomation ui=inst.getUiAutomation();
                boolean clicked=false;
                for(int n=0;n<40&&!clicked;n++){
                    android.os.SystemClock.sleep(150);
                    android.view.accessibility.AccessibilityNodeInfo root=ui.getRootInActiveWindow();
                    if(root==null||root.findAccessibilityNodeInfosByText("Allow torrents for this profile?").isEmpty())continue;
                    for(android.view.accessibility.AccessibilityNodeInfo node:root.findAccessibilityNodeInfosByText("Allow")){
                        if("Allow".equalsIgnoreCase(String.valueOf(node.getText()))&&node.isClickable())
                            clicked=node.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK);
                    }
                }
                assertTrue("Expected the profile approval prompt",clicked);
            }
            assertTrue("Expected response without another prompt",result.await(5,TimeUnit.SECONDS));
            assertTrue(torrents.allowed(profile));
            assertFalse(torrents.allowed("other"));
            if(!first){assertTrue(torrents.forget(profile));assertFalse(torrents.allowed(profile));}
        }finally{torrents.destroy();inst.runOnMainSync(activity::finish);}
    }
    @Test public void acrossProcesses()throws Exception{
        Context ctx=InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("app.cielata.mobile.qa",ctx.getPackageName());
        assertEquals(PackageManager.PERMISSION_DENIED,ctx.checkSelfPermission("android.permission.INTERNET"));
        String phase=InstrumentationRegistry.getArguments().getString("phase");
        // Opening the default viewer clears sync sessions owned by a different profile.
        // Exercise the torrent dialog in dedicated processes after the sync assertions.
        if("approve".equals(phase)||"remember".equals(phase)){
            boolean first="approve".equals(phase);
            android.content.SharedPreferences fixture=ctx.getSharedPreferences("fixture",0);
            if(first)assertTrue(fixture.edit().putInt("approvalPid",android.os.Process.myPid()).commit());
            else assertNotEquals(android.os.Process.myPid(),fixture.getInt("approvalPid",-1));
            approval(ctx,first);
            return;
        }
        if("enqueue".equals(phase)){
            ctx.getSharedPreferences("fixture",0).edit().putInt("pid",android.os.Process.myPid()).commit();
            assertTrue(LibraryWorker.enable(ctx,"qa","fixture-token","{}",true));
            assertTrue(LibraryWorker.queue(ctx,"qa","{}",false));
        }else{
            assertEquals("restore",phase);
            assertNotEquals(android.os.Process.myPid(),ctx.getSharedPreferences("fixture",0).getInt("pid",-1));
        }
        assertEquals("fixture-token",LibraryWorker.session(ctx,"qa"));
        assertNull(LibraryWorker.session(ctx,"other"));
        assertTrue(LibraryWorker.status(ctx,"qa").contains(":true:"));
        WorkManager wm=WorkManager.getInstance(ctx);
        assertTrue(wm.getWorkInfosForUniqueWork("cielata.library.change").get(10,TimeUnit.SECONDS)
            .stream().anyMatch(item->!item.getState().isFinished()));
        if("restore".equals(phase)){
            LibraryWorker.disable(ctx);
            assertNull(LibraryWorker.session(ctx,"qa"));
        }
    }
}

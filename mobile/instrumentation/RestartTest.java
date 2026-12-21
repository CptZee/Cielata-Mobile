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
    @Test public void acrossProcesses()throws Exception{
        Context ctx=InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("app.cielata.mobile.qa",ctx.getPackageName());
        assertEquals(PackageManager.PERMISSION_DENIED,ctx.checkSelfPermission("android.permission.INTERNET"));
        String phase=InstrumentationRegistry.getArguments().getString("phase");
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

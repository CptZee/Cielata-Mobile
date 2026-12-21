package app.cielata.mobile;

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.util.Rational;
import android.view.View;
import android.os.Bundle;
import android.webkit.*;
import java.io.IOException;

public final class MainActivity extends Activity {
    private static final String ROOT = "https://app.cielata.invalid/";
    private WebView browser;
    private ValueCallback<Uri[]> pendingFile;
    private boolean playing;
    private String export;
    private ViewerTools tools;
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==94&&tools!=null)tools.permission();
    }
    private Account account;
    private AdaptivePlayer adaptive;
    void nativePip(){new Playback().pictureInPicture();}
    private Providers providers;
    private Torrents torrents;
    private final class Playback {
        @JavascriptInterface public void state(boolean active, boolean full) {
            runOnUiThread(() -> {
                playing = active;
                browser.setKeepScreenOn(active);
                browser.setSystemUiVisibility(full
                    ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    : View.SYSTEM_UI_FLAG_VISIBLE);
            });
        }
        @JavascriptInterface public void exportData(String json) {
            runOnUiThread(()->{
                if(export!=null)return;
                export=json;
                Intent create=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE,"Cielata-profile.json");
                try {startActivityForResult(create,72);}
                catch(android.content.ActivityNotFoundException e){export=null;}
            });
        }
        @JavascriptInterface public void pictureInPicture() {
            runOnUiThread(() -> {
                boolean entered = false;
                if ((playing||adaptive.active()) && getPackageManager().hasSystemFeature("android.software.picture_in_picture")) {
                    try {
                        entered = enterPictureInPictureMode(new PictureInPictureParams.Builder()
                            .setAspectRatio(new Rational(16,9)).build());
                    } catch (IllegalStateException | IllegalArgumentException ignored) {}
                }
                if (!entered) browser.evaluateJavascript("window.pipUnavailable()",null);
            });
        }
    }
    @Override public void onPictureInPictureModeChanged(boolean active, Configuration config) {
        super.onPictureInPictureModeChanged(active,config);
        adaptive.pip(active);
        browser.evaluateJavascript("window.pipChanged("+active+")",null);
    }
    @Override protected void onStart() {
        super.onStart();
        adaptive.foreground(true);
    }
    @Override protected void onStop() {
        adaptive.foreground(false);
        if (!isInPictureInPictureMode()) browser.evaluateJavascript("window.pauseVideo()",null);
        if(!isInPictureInPictureMode())adaptive.pause();
        super.onStop();
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code,result,data);
        if(code==72){
            String copy=export;export=null;
            Uri dest=result==RESULT_OK && data!=null ?data.getData():null;
            if(copy!=null && dest!=null && "content".equals(dest.getScheme())){
                new Thread(()->{
                    boolean ok=false;
                    try(java.io.OutputStream out=getContentResolver().openOutputStream(dest,"wt")){
                        out.write(copy.getBytes(java.nio.charset.StandardCharsets.UTF_8));ok=true;
                    }catch(Exception e){ok=false;}
                    String msg=ok?"Profile exported":"Could not save export";
                    runOnUiThread(()->android.widget.Toast.makeText(this,msg,android.widget.Toast.LENGTH_SHORT).show());
                }).start();
            }
            return;
        }
        if (code != 71 || pendingFile == null) return;
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        pendingFile.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
        pendingFile = null;
    }

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(0xff17151f);
        getWindow().setNavigationBarColor(0xff211e2d);
        browser = new WebView(this);
        browser.setBackgroundColor(0xff17151f);
        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        tools=new ViewerTools(this,browser);
        browser.addJavascriptInterface(tools,"CielataTools");
        account=new Account(this,browser);
        browser.addJavascriptInterface(account,"CielataAccount");
        providers=new Providers(this,browser);
        browser.addJavascriptInterface(new ScreenCast(this,providers),"CielataCast");
        adaptive=new AdaptivePlayer(this,browser,providers);
        browser.addJavascriptInterface(adaptive,"CielataAdaptive");
        torrents=new Torrents(this,browser);
        browser.addJavascriptInterface(torrents,"CielataTorrents");
        browser.addJavascriptInterface(providers,"CielataProviders");
        browser.addJavascriptInterface(new Playback(),"CielataPlayer");
        browser.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (!(ROOT+"index.html").equals(view.getUrl())) return false;
                if (pendingFile != null) pendingFile.onReceiveValue(null);
                pendingFile = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                String[] accept = params.getAcceptTypes();
                picker.setType(accept.length > 0 && "video/*".equals(accept[0]) ? "video/*" : "*/*");
                try { startActivityForResult(picker,71); }
                catch (android.content.ActivityNotFoundException e) {
                    pendingFile = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }
        });
        browser.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (!url.startsWith(ROOT)) return null;
                String path = url.substring(ROOT.length());
                if(path.startsWith("swarm/"))return torrents.serve(path.substring(6),request);
                if(path.startsWith("offline/"))return providers.offline(path.substring(8),request);
                if(path.startsWith("approved/"))return providers.fetch(path.substring(9),request);
                String mime;
                switch (path) {
                    case "TORRENT.txt": case "PRIVACY.txt": case "TERMS.txt": case "COMMUNITY.txt": mime="text/plain";break;
                    case "index.html": mime = "text/html"; break;
                    case "player.css": case "style.css": mime = "text/css"; break;
                    case "consent.js": case "hub.js": case "account.js": case "discovery.js": case "sources.js": case "player.js": case "library.js": case "app.js": mime = "application/javascript"; break;
                    case "cielata.png": mime = "image/png"; break;
                    default: return new WebResourceResponse("text/plain","UTF-8",null);
                }
                try {
                    return new WebResourceResponse(mime,"UTF-8",getAssets().open(path));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain","UTF-8",null);
                }
            }
        });
        setContentView(browser);
        if(android.os.Build.VERSION.SDK_INT>=30)((View)browser.getParent()).setOnApplyWindowInsetsListener((v,insets)->{
            android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars()|
                android.view.WindowInsets.Type.displayCutout());
            v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            return insets;
        });
        browser.loadUrl(ROOT+"index.html");
    }

    @Override public void onBackPressed() {
        if(adaptive.active()){adaptive.close(false);return;}
        browser.evaluateJavascript("Boolean(window.goBack && window.goBack())", result -> {
            if (!"true".equals(result)) finish();
        });
    }
    @Override protected void onDestroy() {
        if (pendingFile != null) pendingFile.onReceiveValue(null);
        adaptive.close(false);
        torrents.destroy();
        // User-started transfers belong to DownloadService.
        tools.stop();account.destroy();
        browser.destroy();
        super.onDestroy();
    }
}
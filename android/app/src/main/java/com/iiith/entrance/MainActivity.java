package com.iiith.entrance;

import android.Manifest;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import com.razorpay.Checkout;
import com.razorpay.PaymentData;
import com.razorpay.PaymentResultWithDataListener;
import org.json.JSONObject;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin, PaymentResultWithDataListener {
    private static final int REQUEST_DOWNLOAD_STORAGE_PERMISSION = 201;
    private RazorpayNativePlugin activeRazorpayPlugin;
    private boolean doubleBackToExitPressedOnce = false;
    private String pendingDownloadUrl;
    private String pendingDownloadUserAgent;
    private String pendingDownloadContentDisposition;
    private String pendingDownloadMimeType;
    private String pendingDownloadFilename;

    public class AndroidSecurityBridge {
        @JavascriptInterface
        public void enableScreenshotRestriction() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
                }
            });
        }

        @JavascriptInterface
        public void disableScreenshotRestriction() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
            });
        }
    }

    public class AndroidDownloadBridge {
        @JavascriptInterface
        public void requestDownload(String url, String fileName) {
            runOnUiThread(() -> {
                Uri downloadUri = Uri.parse(url);
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                Uri pageUri = webView != null ? Uri.parse(webView.getUrl()) : null;
                if (pageUri == null || !"https".equals(downloadUri.getScheme()) ||
                        !pageUri.getHost().equals(downloadUri.getHost()) ||
                        !"/api/learning/download".equals(downloadUri.getPath())) {
                    Toast.makeText(MainActivity.this, "Invalid PDF download link", Toast.LENGTH_LONG).show();
                    return;
                }

                String userAgent = webView.getSettings().getUserAgentString();
                if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P &&
                        checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                    pendingDownloadUrl = url;
                    pendingDownloadUserAgent = userAgent;
                    pendingDownloadContentDisposition = null;
                    pendingDownloadMimeType = "application/pdf";
                    pendingDownloadFilename = fileName;
                    requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQUEST_DOWNLOAD_STORAGE_PERMISSION);
                    return;
                }

                enqueueDownload(url, userAgent, null, "application/pdf", fileName);
            });
        }
    }

    public void updateSecurityFlagForUrl(String url) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (url != null && url.contains("/attempts/") && !url.contains("/result") && !url.contains("/review")) {
                    getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
            }
        });
    }

    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN
                && requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX) {
            PluginHandle pluginHandle = getBridge().getPlugin("SocialLogin");

            if (pluginHandle == null) {
                Log.i("Google Activity Result", "SocialLogin login handle is null");
                return;
            }

            Plugin plugin = pluginHandle.getInstance();
            if (!(plugin instanceof SocialLoginPlugin)) {
                Log.i("Google Activity Result", "SocialLogin plugin instance is not SocialLoginPlugin");
                return;
            }

            ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
        }
    }

    private void enqueueDownload(String url, String userAgent, String contentDisposition, String mimeType, String requestedFilename) {
        String fileName = requestedFilename == null || requestedFilename.trim().isEmpty()
                ? URLUtil.guessFileName(url, contentDisposition, mimeType)
                : requestedFilename.replaceAll("[\\\\/:*?\"<>|\\r\\n]+", "-");
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        request.setTitle(fileName);
        request.setDescription("Downloading learning material");
        request.setMimeType(mimeType);
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
        request.setAllowedOverMetered(true);
        request.setAllowedOverRoaming(false);

        if (userAgent != null && !userAgent.isEmpty()) {
            request.addRequestHeader("User-Agent", userAgent);
        }
        String cookie = CookieManager.getInstance().getCookie(url);
        if (cookie != null && !cookie.isEmpty()) {
            request.addRequestHeader("Cookie", cookie);
        }

        DownloadManager downloadManager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        if (downloadManager == null) {
            Toast.makeText(this, "Unable to start the download", Toast.LENGTH_LONG).show();
            return;
        }

        downloadManager.enqueue(request);
        Toast.makeText(this, "Downloading " + fileName, Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_DOWNLOAD_STORAGE_PERMISSION) return;

        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            enqueueDownload(pendingDownloadUrl, pendingDownloadUserAgent, pendingDownloadContentDisposition, pendingDownloadMimeType, pendingDownloadFilename);
        } else {
            Toast.makeText(this, "Storage permission is required to save this PDF", Toast.LENGTH_LONG).show();
        }

        pendingDownloadUrl = null;
        pendingDownloadUserAgent = null;
        pendingDownloadContentDisposition = null;
        pendingDownloadMimeType = null;
        pendingDownloadFilename = null;
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {
    }

    public void openRazorpayCheckout(JSONObject options, RazorpayNativePlugin plugin) throws Exception {
        String keyId = options.optString("key", "");
        if (keyId.isEmpty()) {
            throw new IllegalArgumentException("Razorpay key ID is missing.");
        }

        runOnUiThread(() -> {
            try {
                activeRazorpayPlugin = plugin;
                Checkout.preload(getApplicationContext());
                Checkout checkout = new Checkout();
                checkout.setKeyID(keyId);
                checkout.open(MainActivity.this, options);
            } catch (Exception error) {
                activeRazorpayPlugin = null;
                plugin.onNativePaymentError(-1, error.getMessage() != null
                    ? error.getMessage()
                    : "Unable to initialize Razorpay checkout.");
            }
        });
    }

    @Override
    public void onPaymentSuccess(String razorpayPaymentId, PaymentData paymentData) {
        Log.i("RazorpayNative", "Checkout success callback. paymentId=" + razorpayPaymentId
            + ", orderId=" + (paymentData != null ? paymentData.getOrderId() : "null"));
        if (activeRazorpayPlugin != null) {
            activeRazorpayPlugin.onNativePaymentSuccess(paymentData);
            activeRazorpayPlugin = null;
        } else {
            Log.w("RazorpayNative", "Payment success callback arrived with no active plugin call.");
        }
    }

    @Override
    public void onPaymentError(int code, String response, PaymentData paymentData) {
        Log.e("RazorpayNative", "Checkout error callback. code=" + code + ", response=" + response
            + ", paymentId=" + (paymentData != null ? paymentData.getPaymentId() : "null")
            + ", orderId=" + (paymentData != null ? paymentData.getOrderId() : "null"));
        if (activeRazorpayPlugin != null) {
            activeRazorpayPlugin.onNativePaymentError(code, response);
            activeRazorpayPlugin = null;
        } else {
            Log.w("RazorpayNative", "Payment error callback arrived with no active plugin call.");
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RazorpayNativePlugin.class);
        super.onCreate(savedInstanceState);

        getWindow().setFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);

        new Handler(Looper.getMainLooper()).post(new Runnable() {
            @Override
            public void run() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    webView.addJavascriptInterface(new AndroidSecurityBridge(), "AndroidSecurityBridge");
                    webView.addJavascriptInterface(new AndroidDownloadBridge(), "AndroidDownloadBridge");
                    webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
                        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P &&
                                checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                            pendingDownloadUrl = url;
                            pendingDownloadUserAgent = userAgent;
                            pendingDownloadContentDisposition = contentDisposition;
                            pendingDownloadMimeType = mimeType;
                            pendingDownloadFilename = null;
                            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQUEST_DOWNLOAD_STORAGE_PERMISSION);
                            return;
                        }

                        enqueueDownload(url, userAgent, contentDisposition, mimeType, null);
                    });

                    WebSettings webSettings = webView.getSettings();
                    webSettings.setDomStorageEnabled(true);
                    webSettings.setDatabaseEnabled(true);
                    webSettings.setCacheMode(WebSettings.LOAD_DEFAULT);
                    webSettings.setLoadsImagesAutomatically(true);
                    webSettings.setJavaScriptCanOpenWindowsAutomatically(true);

                    // Ensure CookieManager accepts third-party cookies for Supabase & OAuth
                    android.webkit.CookieManager cookieManager = android.webkit.CookieManager.getInstance();
                    cookieManager.setAcceptCookie(true);
                    cookieManager.setAcceptThirdPartyCookies(webView, true);

                    // Remove '; wv' from User-Agent so Google OAuth does not block with 403 disallowed_useragent
                    String userAgent = webSettings.getUserAgentString();
                    if (userAgent != null && userAgent.contains("; wv")) {
                        webSettings.setUserAgentString(userAgent.replace("; wv", ""));
                    }

                    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                        webSettings.setOffscreenPreRaster(true);
                    }
                }
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;

                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    if (webView.getUrl() != null) {
                        updateSecurityFlagForUrl(webView.getUrl());
                    }
                    return;
                }

                if (doubleBackToExitPressedOnce) {
                    moveTaskToBack(true);
                    return;
                }

                doubleBackToExitPressedOnce = true;
                Toast.makeText(MainActivity.this, "Press back again to exit", Toast.LENGTH_SHORT).show();

                new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        doubleBackToExitPressedOnce = false;
                    }
                }, 2000);
            }
        });
    }

    @Override
    public void onBackPressed() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            if (webView.getUrl() != null) {
                updateSecurityFlagForUrl(webView.getUrl());
            }
            return;
        }

        if (doubleBackToExitPressedOnce) {
            super.onBackPressed();
            return;
        }

        doubleBackToExitPressedOnce = true;
        Toast.makeText(this, "Press back again to exit", Toast.LENGTH_SHORT).show();

        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override
            public void run() {
                doubleBackToExitPressedOnce = false;
            }
        }, 2000);
    }
}

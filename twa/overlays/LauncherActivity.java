/*
 * Forces in-app WebView instead of Trusted Web Activity / Custom Tabs.
 * GitHub Pages project URLs cannot host Digital Asset Links at domain root,
 * so TWA falls back to a browser toolbar (share / open in browser).
 */
package ru.svodka.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import com.google.androidbrowserhelper.trusted.LauncherActivityMetadata;
import com.google.androidbrowserhelper.trusted.WebViewFallbackActivity;

public class LauncherActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.O) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT);
        } else {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }

        Uri launchUrl = Uri.parse(getString(R.string.launchUrl));
        if (getIntent() != null && getIntent().getData() != null) {
            launchUrl = getIntent().getData();
        }

        LauncherActivityMetadata metadata = LauncherActivityMetadata.parse(this);
        Intent intent = WebViewFallbackActivity.createLaunchIntent(this, launchUrl, metadata);
        startActivity(intent);
        finish();
    }
}

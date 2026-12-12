package com.mrzestaro.zestcare

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.*
import androidx.appcompat.app.AppCompatActivity

/** Zestcare: the web app (always up to date) in a WebView. Phone numbers open the dialer; other sites open in the browser. */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView
    private val home = "https://zestaro.foo.ng/Zestcare/app/?android=1"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.databaseEnabled = true
        web.setBackgroundColor(0xFF0F2A1C.toInt())
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (u.scheme == "tel") { startActivity(Intent(Intent.ACTION_DIAL, u)); return true }
                if (u.host == "zestaro.foo.ng" && u.path?.startsWith("/Zestcare/app") == true) return false
                startActivity(Intent(Intent.ACTION_VIEW, u)); return true
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) view.loadData("<body style='font-family:sans-serif;background:#0F2A1C;color:#e8f5e9;padding:40px;text-align:center'><h2>You're offline</h2><p>Zestcare needs the internet to look up medicines.</p><p>In an emergency call <a style='color:#a3e635' href='tel:108'>108</a> or <a style='color:#a3e635' href='tel:112'>112</a>.</p><p><a style='color:#a3e635' href='$home'>Try again</a></p></body>", "text/html", "utf-8")
            }
        }
        web.addJavascriptInterface(Bridge(), "ZestcareAndroid")
        if (savedInstanceState == null) web.loadUrl(home) else web.restoreState(savedInstanceState)
    }

    inner class Bridge {
        @JavascriptInterface fun openUrl(url: String) { runOnUiThread { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } }
    }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); web.saveState(outState) }
    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION") override fun onBackPressed() { if (web.canGoBack()) web.goBack() else super.onBackPressed() }
}

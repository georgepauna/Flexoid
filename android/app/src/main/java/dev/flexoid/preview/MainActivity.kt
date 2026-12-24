package dev.flexoid.preview

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Presentation
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.hardware.display.DisplayManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.view.Display
import android.view.Gravity
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max

private const val TAG = "FlexoidPreview"

/** The answer to a file asked for. */
private const val PICK = 1

/** The page is served from the app's own files under this name, so it has one origin whichever copy runs. */
private const val HOST = "flexoid.preview"
private const val HOME = "https://$HOST/preview.html"

/**
 * A shell round the preview page (demo/preview.html): it fetches the latest build of the page on start, serves the
 * copy it has to a WebView, hands the controller to the page, shows the page's panel on a second screen where there
 * is one, and saves and opens files for it. Everything the app does is in the page.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var status: TextView
    private val io = Executors.newSingleThreadExecutor()

    /** The downloaded build that is served; null: the one in the APK. */
    @Volatile private var siteDir: File? = null
    @Volatile private var info = JSONObject()
    private var panel: Presentation? = null

    /** Who waits for the file that is being chosen. */
    private var picking: ValueCallback<Array<Uri>>? = null

    // the controller: sticks and triggers, and the buttons as bits in the order of the web's standard gamepad
    private val axes = FloatArray(6)
    private var keys = 0
    private var hat = 0

    /** Buttons that went down since the page was last told: a tap shorter than a frame is still a press. */
    private var hits = 0
    private var padQueued = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WebView.setWebContentsDebuggingEnabled(true)
        web = WebView(this).apply { setUp(this) }
        web.addJavascriptInterface(Host(), "FlexoidHost")
        status = TextView(this).apply {
            setTextColor(Color.rgb(0xf2, 0xc2, 0x30))
            setBackgroundColor(Color.rgb(0x15, 0x18, 0x1c))
            textSize = 18f
            gravity = Gravity.CENTER
        }
        setContentView(FrameLayout(this).apply {
            setBackgroundColor(Color.rgb(0x15, 0x18, 0x1c))
            addView(web, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(status, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        })
        start(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.hasExtra("url")) start(intent)
    }

    override fun onWindowFocusChanged(has: Boolean) {
        super.onWindowFocusChanged(has)
        if (has) window.insetsController?.let {
            it.hide(WindowInsets.Type.systemBars())
            it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    override fun onPause() {
        super.onPause()
        web.onPause()
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onDestroy() {
        panel?.dismiss()
        web.destroy()
        io.shutdownNow()
        super.onDestroy()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setUp(view: WebView) {
        view.setBackgroundColor(Color.rgb(0x15, 0x18, 0x1c))
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setSupportZoom(false)
        }
        view.isHapticFeedbackEnabled = false
        // or the whole picture is veiled as "focused" as soon as a button of the pad has been pressed
        view.defaultFocusHighlightEnabled = false
        view.overScrollMode = View.OVER_SCROLL_NEVER
        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (request.url.host == HOST) serve(request.url.path ?: "/") else null
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                Log.println(if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.ERROR else Log.INFO, TAG, "${m.message()} (${m.sourceId()}:${m.lineNumber()})")
                return true
            }

            /** A file asked for by the page (a cast, a description). */
            override fun onShowFileChooser(v: WebView, done: ValueCallback<Array<Uri>>, asked: FileChooserParams): Boolean {
                picking?.onReceiveValue(null)
                picking = done
                // (any kind of file: what a device calls JSON is anybody's guess)
                val open = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                try {
                    startActivityForResult(open, PICK)
                } catch (e: ActivityNotFoundException) {
                    picking = null
                    done.onReceiveValue(null)
                }
                return true
            }
        }
    }

    @Deprecated("The page's file fields are all that is asked for")
    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        if (request != PICK) return super.onActivityResult(request, result, data)
        val file = data?.data?.takeIf { result == RESULT_OK }
        picking?.onReceiveValue(if (file == null) null else arrayOf(file))
        picking = null
    }

    /** Where builds are fetched from. */
    private var from = BuildConfig.SITE

    /**
     * `--es url http://localhost:5173/preview.html` shows a page under development instead (with `adb reverse tcp:5173 tcp:5173`),
     * `--es site http://localhost:8765/` fetches builds from another place. Both in a debug build only: any app can start this one.
     */
    private fun start(intent: Intent) {
        val dev = intent.getStringExtra("url").takeIf { BuildConfig.DEBUG }
        intent.getStringExtra("site")?.takeIf { BuildConfig.DEBUG }?.let { from = it }
        if (dev != null) {
            info = JSONObject().put("source", "dev").put("version", "dev")
            status.visibility = View.GONE
            web.loadUrl(dev)
            return
        }
        say("Flexoid Preview\n\nlooking for the latest build…")
        io.execute {
            val ok = update()
            runOnUiThread {
                if (ok) {
                    web.loadUrl(HOME)
                    // the page is slow to its first picture: the note stays until it says it is up, or for a while
                    status.postDelayed({ status.visibility = View.GONE }, 6000)
                } else say("Flexoid Preview\n\nNo build of the page in this app and none could be fetched.\nConnect to a network and start again.")
            }
        }
    }

    private fun say(text: String) = runOnUiThread {
        status.text = text
        status.visibility = View.VISIBLE
    }

    // ---- the page's files ----------------------------------------------------------

    private val site get() = File(filesDir, "site")

    private fun bundled(): JSONObject? = try {
        assets.open("site/version.json").use { JSONObject(it.readBytes().decodeToString()) }
    } catch (e: Exception) {
        null
    }

    /** Settles which build is served, fetching a newer one if the site has it. False: there is none at all. */
    private fun update(): Boolean {
        val inApk = bundled()
        var dir = File(site, "current").takeIf { it.exists() }?.let { File(site, it.readText().trim()) }?.takeIf { File(it, "version.json").exists() }
        var have = dir?.let { runCatching { JSONObject(File(it, "version.json").readText()) }.getOrNull() }
        // a newer app carries a newer page than the one fetched for the old app
        if (have == null || (inApk != null && inApk.optString("built") > have.optString("built"))) {
            dir = null
            have = inApk
        }
        var source = if (dir != null) "fetched" else "bundled"
        try {
            val text = fetch(URL(from + "version.json")) { it.readBytes().decodeToString() }
            val remote = JSONObject(text)
            val version = remote.getString("version")
            if (have == null || (version != have.optString("version") && remote.optString("built") > have.optString("built"))) {
                dir = download(remote, text)
                have = remote
                source = "updated"
            }
        } catch (e: Exception) {
            Log.w(TAG, "no update: $e")
            if (source == "fetched") source = "offline"
        }
        if (have == null) return false
        siteDir = dir
        info = JSONObject().put("source", source).put("version", have.optString("version")).put("built", have.optString("built"))
        return true
    }

    private fun <T> fetch(url: URL, read: (InputStream) -> T): T {
        val c = url.openConnection() as HttpURLConnection
        c.connectTimeout = 4000
        c.readTimeout = 15000
        c.useCaches = false
        try {
            if (c.responseCode != 200) throw IOException("${c.responseCode} for $url")
            return c.inputStream.use(read)
        } finally {
            c.disconnect()
        }
    }

    /** Every file of a build into a folder of its own, which only becomes the current one when all of it is there. */
    private fun download(remote: JSONObject, text: String): File {
        val version = remote.getString("version").filter { it.isLetterOrDigit() || it == '-' || it == '.' }
        val files = remote.getJSONArray("files")
        // what is in assets/ is named after what is in it: a file the last build had already is the same file
        val had = File(site, "current").takeIf { it.exists() }?.let { File(site, it.readText().trim()) }
        val tmp = File(site, "tmp")
        tmp.deleteRecursively()
        tmp.mkdirs()
        for (i in 0 until files.length()) {
            val f = files.getJSONObject(i)
            val path = f.getString("path")
            if (path.contains("..") || path.startsWith("/")) throw IOException("bad path $path")
            say("Flexoid Preview\n\nfetching build $version\n${i + 1} of ${files.length()}")
            val to = File(tmp, path)
            to.parentFile?.mkdirs()
            val same = had?.let { File(it, path) }?.takeIf { path.startsWith("assets/") && it.isFile && it.length() == f.getLong("size") }
            if (same != null) same.copyTo(to, true)
            else fetch(URL(from + path)) { input -> to.outputStream().use { input.copyTo(it) } }
            if (to.length() != f.getLong("size")) throw IOException("$path is ${to.length()} bytes, not ${f.getLong("size")}")
        }
        File(tmp, "version.json").writeText(text)
        val dir = File(site, version)
        dir.deleteRecursively()
        if (!tmp.renameTo(dir)) throw IOException("could not keep the build")
        File(site, "current").writeText(version)
        site.listFiles()?.forEach { if (it.isDirectory && it != dir) it.deleteRecursively() }
        return dir
    }

    private fun serve(path: String): WebResourceResponse {
        val name = path.trimStart('/').ifEmpty { "preview.html" }
        val stream: InputStream = try {
            if (name.contains("..")) throw IOException("bad path")
            siteDir?.let { FileInputStream(File(it, name)) } ?: assets.open("site/$name")
        } catch (e: IOException) {
            return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        }
        val type = when (name.substringAfterLast('.')) {
            "html" -> "text/html"
            "js", "mjs" -> "text/javascript"
            "css" -> "text/css"
            "json", "map" -> "application/json"
            "svg" -> "image/svg+xml"
            "png" -> "image/png"
            "jpg" -> "image/jpeg"
            "webp" -> "image/webp"
            "wasm" -> "application/wasm"
            else -> "application/octet-stream"
        }
        val textual = type.startsWith("text/") || type == "application/json" || type == "image/svg+xml"
        return WebResourceResponse(type, if (textual) "utf-8" else null, 200, "OK", mapOf("Cache-Control" to "no-cache"), stream)
    }

    // ---- what the page asks of the shell ---------------------------------------------

    inner class Host {
        /** Which build runs and where it came from: `{ source: bundled | fetched | updated | offline | dev, version, built }`. */
        @JavascriptInterface fun info(): String = info.toString()

        /** The page has drawn its first picture. */
        @JavascriptInterface fun up() = runOnUiThread { status.visibility = View.GONE }

        /** Whether there is a second screen to put the panel on. */
        @JavascriptInterface fun hasPanel(): Boolean = second() != null

        /** Shows the page's panel on the second screen (the same page, opened with `#panel`), or takes it away. */
        @JavascriptInterface fun panel(on: Boolean) = runOnUiThread { if (on) openPanel() else closePanel() }

        /** Puts a file (base64) into the device's Downloads. What goes wrong is thrown, and the page says so. */
        @JavascriptInterface fun save(name: String, type: String, data: String) {
            val file = name.replace(Regex("[^A-Za-z0-9._-]"), "-")
            val bytes = Base64.decode(data, Base64.DEFAULT)
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                // (the common folder wants a permission there: the app's own does not)
                File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), file).writeBytes(bytes)
                return
            }
            val about = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, file)
                put(MediaStore.MediaColumns.MIME_TYPE, type)
                put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
            }
            val at = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, about) ?: throw IOException("no place for $file")
            contentResolver.openOutputStream(at)?.use { it.write(bytes) } ?: throw IOException("$file could not be written")
        }
    }

    private fun second(): Display? =
        (getSystemService(Context.DISPLAY_SERVICE) as DisplayManager).getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION).firstOrNull()

    private fun openPanel() {
        if (panel != null) return
        val display = second() ?: return
        val url = (web.url ?: HOME).substringBefore('#') + "#panel"
        panel = object : Presentation(this, display) {
            lateinit var view: WebView
            override fun onCreate(saved: Bundle?) {
                super.onCreate(saved)
                // the pad stays with the main screen: this window is for fingers only
                window?.addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE)
                view = WebView(context).apply { setUp(this) }
                setContentView(view)
                view.loadUrl(url)
            }
            override fun onStop() {
                view.destroy()
                super.onStop()
            }
        }.also {
            try {
                it.show()
            } catch (e: WindowManager.InvalidDisplayException) {
                panel = null
            }
        }
    }

    private fun closePanel() {
        panel?.dismiss()
        panel = null
    }

    // ---- the controller ------------------------------------------------------------

    private fun bit(code: Int): Int = when (code) {
        KeyEvent.KEYCODE_BUTTON_A -> 0
        KeyEvent.KEYCODE_BUTTON_B, KeyEvent.KEYCODE_BACK -> 1
        KeyEvent.KEYCODE_BUTTON_X -> 2
        KeyEvent.KEYCODE_BUTTON_Y -> 3
        KeyEvent.KEYCODE_BUTTON_L1 -> 4
        KeyEvent.KEYCODE_BUTTON_R1 -> 5
        KeyEvent.KEYCODE_BUTTON_L2 -> 6
        KeyEvent.KEYCODE_BUTTON_R2 -> 7
        KeyEvent.KEYCODE_BUTTON_SELECT -> 8
        KeyEvent.KEYCODE_BUTTON_START -> 9
        KeyEvent.KEYCODE_BUTTON_THUMBL -> 10
        KeyEvent.KEYCODE_BUTTON_THUMBR -> 11
        KeyEvent.KEYCODE_DPAD_UP -> 12
        KeyEvent.KEYCODE_DPAD_DOWN -> 13
        KeyEvent.KEYCODE_DPAD_LEFT -> 14
        KeyEvent.KEYCODE_DPAD_RIGHT -> 15
        else -> -1
    }

    /** Every button of the pad ends here, so that B does not leave the app and the cross does not move the focus about. */
    override fun dispatchKeyEvent(e: KeyEvent): Boolean {
        val b = bit(e.keyCode)
        if (b < 0) return super.dispatchKeyEvent(e)
        if (e.action == KeyEvent.ACTION_DOWN) {
            if (keys and (1 shl b) == 0) hits = hits or (1 shl b)
            keys = keys or (1 shl b)
        } else if (e.action == KeyEvent.ACTION_UP) keys = keys and (1 shl b).inv()
        pushPad()
        return true
    }

    override fun dispatchGenericMotionEvent(e: MotionEvent): Boolean {
        if (e.source and InputDevice.SOURCE_JOYSTICK != InputDevice.SOURCE_JOYSTICK || e.action != MotionEvent.ACTION_MOVE) return super.dispatchGenericMotionEvent(e)
        axes[0] = e.getAxisValue(MotionEvent.AXIS_X)
        axes[1] = e.getAxisValue(MotionEvent.AXIS_Y)
        axes[2] = e.getAxisValue(MotionEvent.AXIS_Z)
        axes[3] = e.getAxisValue(MotionEvent.AXIS_RZ)
        axes[4] = max(e.getAxisValue(MotionEvent.AXIS_LTRIGGER), e.getAxisValue(MotionEvent.AXIS_BRAKE))
        axes[5] = max(e.getAxisValue(MotionEvent.AXIS_RTRIGGER), e.getAxisValue(MotionEvent.AXIS_GAS))
        val hx = e.getAxisValue(MotionEvent.AXIS_HAT_X)
        val hy = e.getAxisValue(MotionEvent.AXIS_HAT_Y)
        val was = hat
        hat = (if (hy < -0.5f) 1 shl 12 else 0) or (if (hy > 0.5f) 1 shl 13 else 0) or (if (hx < -0.5f) 1 shl 14 else 0) or (if (hx > 0.5f) 1 shl 15 else 0)
        hits = hits or (hat and was.inv())
        pushPad()
        return true
    }

    /** The pad's state to the page, once per frame at most. */
    private fun pushPad() {
        if (padQueued) return
        padQueued = true
        web.postOnAnimation {
            padQueued = false
            val a = axes.joinToString(",") { if (abs(it) < 0.001f) "0" else "%.3f".format(java.util.Locale.ROOT, it) }
            web.evaluateJavascript("window.__pad&&__pad([$a],${keys or hat},$hits)", null)
            hits = 0
        }
    }
}

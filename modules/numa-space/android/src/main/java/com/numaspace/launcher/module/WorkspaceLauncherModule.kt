package com.numaspace.launcher.module

import android.app.Activity
import android.app.SearchManager
import android.app.role.RoleManager
import android.content.BroadcastReceiver
import android.content.ComponentCallbacks
import android.content.ComponentName
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.LauncherApps
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Rect
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Process
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.MediaStore
import android.provider.Settings
import android.telecom.TelecomManager
import android.view.View
import android.view.ViewTreeObserver
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.roundToInt
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch

class WorkspaceLauncherModule : Module() {
  private val context
    get() = requireNotNull(appContext.reactContext)

  private val iconCache by lazy { IconCache(context) }
  private val launcherApps by lazy { context.getSystemService(LauncherApps::class.java) }
  private val userHandle by lazy { Process.myUserHandle() }

  private var statusBarDecorView: View? = null
  private var statusBarFocusListener: ViewTreeObserver.OnWindowFocusChangeListener? = null

  private var batteryReceiver: BroadcastReceiver? = null
  private var dateChangeReceiver: BroadcastReceiver? = null
  @Volatile
  private var batteryPercentage: Int? = null
  @Volatile
  private var batteryCharging: Boolean? = null
  private var configurationCallbacks: ComponentCallbacks? = null

  private var appsCallback: LauncherApps.Callback? = null
  private val pendingChangedPackages = linkedSetOf<String>()
  private var appsDebounceJob: Job? = null
  private val appsLock = Any()
  private var appsCache: List<InstalledAppRecord>? = null
  private var appsJob: Deferred<List<InstalledAppRecord>>? = null
  private var appsShutdown = false

  override fun definition() = ModuleDefinition {
    Name("WorkspaceLauncher")

    Events("onHomePressed", "onDefaultLauncherResult", "onAppsChanged", "onBatteryChanged", "onDateChanged")

    // Bulk work runs on the IO scope, NOT on Queues.DEFAULT. That queue is a single serial
    // HandlerThread, so scanning packages or decoding icons there stalls other bridge calls.
    AsyncFunction("getInstalledApps").Coroutine<List<InstalledAppRecord>> {
      installedApps()
    }.runOnQueue(appContext.backgroundCoroutineScope)

    AsyncFunction("getIcons") { packageNames: List<String>, greyscale: Boolean ->
      packageNames.mapNotNull { pkg ->
        iconCache.get(pkg, greyscale)?.let { pkg to it }
      }.toMap()
    }.runOnQueue(appContext.backgroundCoroutineScope)

    // Launching runs on MAIN where the foreground Activity lives, avoiding background thread hops
    // and non-Activity transition delays.
    AsyncFunction("launchApp") { packageName: String, activityName: String, sourceX: Double?, sourceY: Double? ->
      launchApp(packageName, activityName, sourceX, sourceY)
    }.runOnQueue(Queues.MAIN)

    // The phone is the one app that must always remain reachable, so it is exposed separately
    // from the workspace grid instead of being subject to the user's app selection.
    AsyncFunction("openDialer") {
      openDialer()
    }.runOnQueue(Queues.MAIN)

    // Same reasoning as the dialer: the camera is needed to capture a moment without first
    // hunting for it, and opening it needs no permission in this form.
    AsyncFunction("openCamera") {
      openCamera()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("openSearch") {
      openSearch()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("openClock") {
      openClock()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("openCalendar") {
      openCalendar()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("openAppInfo") { packageName: String, activityName: String ->
      openAppInfo(packageName, activityName)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("getAppShortcuts") { packageName: String ->
      getAppShortcuts(packageName)
    }.runOnQueue(appContext.backgroundCoroutineScope)

    AsyncFunction("startAppShortcut") { packageName: String, shortcutId: String ->
      startAppShortcut(packageName, shortcutId)
    }.runOnQueue(Queues.MAIN)

    // Resolving the HOME intent plus two role queries is three Binder round trips; run off MAIN
    // and off Queues.DEFAULT so it never stalls UI work.
    AsyncFunction("getLauncherStatus") {
      val isDefault = isDefaultLauncher()
      LauncherStatusRecord().apply {
        this.isDefault = isDefault
        this.isStale = isHomeRoleHeld() && !isDefault
      }
    }.runOnQueue(appContext.backgroundCoroutineScope)

    AsyncFunction("requestDefaultLauncher") {
      requestDefaultLauncher()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("openHomeSettings") {
      openHomeSettings()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("refreshWindow") {
      invalidateWindow()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("clearIconCache") {
      iconCache.clear()
    }.runOnQueue(appContext.backgroundCoroutineScope)

    AsyncFunction("getBatteryStatus") {
      val status = currentBatteryStatus()
      BatteryStatusRecord().apply {
        percentage = status.first
        charging = status.second
      }
    }.runOnQueue(appContext.backgroundCoroutineScope)

    View(WorkspaceClockView::class) {
      Name("WorkspaceClockView")

      Prop("color") { view: WorkspaceClockView, color: String? ->
        if (!color.isNullOrEmpty()) {
          view.setColorHex(color)
        }
      }

      Prop("fontSize") { view: WorkspaceClockView, fontSize: Float? ->
        if (fontSize != null) {
          view.setFontSizeSp(fontSize)
        }
      }
    }

    // A push, not a poll: installing or uninstalling an app refreshes the grid without any
    // timer, coalesced so batch Play Store updates do not repeatedly wake the JS thread.
    OnCreate {
      val callbacks = launcherApps

      if (callbacks != null) {
        val callback = object : LauncherApps.Callback() {
          override fun onPackageAdded(packageName: String?, user: android.os.UserHandle?) {
            enqueuePackageChange(packageName)
          }

          override fun onPackageRemoved(packageName: String?, user: android.os.UserHandle?) {
            enqueuePackageChange(packageName)
          }

          override fun onPackageChanged(packageName: String?, user: android.os.UserHandle?) {
            enqueuePackageChange(packageName)
          }

          override fun onPackagesAvailable(
            packageNames: Array<out String>?,
            user: android.os.UserHandle?,
            replacing: Boolean
          ) {
            enqueuePackageChanges(packageNames)
          }

          override fun onPackagesUnavailable(
            packageNames: Array<out String>?,
            user: android.os.UserHandle?,
            replacing: Boolean
          ) {
            enqueuePackageChanges(packageNames)
          }
        }
        callbacks.registerCallback(callback)
        appsCallback = callback
      }

      // Start the package scan at process start so the splash is not waiting for it after the
      // first React frame. The JS call joins this job; the result is cached until the callback
      // reports a package change.
      appContext.backgroundCoroutineScope.launch {
        runCatching { installedApps() }
      }

      val batteryFilter = IntentFilter(Intent.ACTION_BATTERY_CHANGED)
      val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
          updateBatteryStatus(intent, emit = true)
        }
      }
      val registration = runCatching {
        ContextCompat.registerReceiver(
          context,
          receiver,
          batteryFilter,
          ContextCompat.RECEIVER_NOT_EXPORTED
        )
      }
      if (registration.isSuccess) {
        batteryReceiver = receiver
        updateBatteryStatus(registration.getOrNull(), emit = false)
      }

      val dateFilter = IntentFilter().apply {
        addAction(Intent.ACTION_DATE_CHANGED)
        addAction(Intent.ACTION_TIME_CHANGED)
        addAction(Intent.ACTION_TIMEZONE_CHANGED)
        addAction(Intent.ACTION_LOCALE_CHANGED)
      }
      val dateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
          sendEvent("onDateChanged")
        }
      }
      val dateRegistration = runCatching {
        ContextCompat.registerReceiver(
          context,
          dateReceiver,
          dateFilter,
          ContextCompat.RECEIVER_NOT_EXPORTED
        )
      }
      if (dateRegistration.isSuccess) {
        dateChangeReceiver = dateReceiver
      }

      val configCallbacks = object : ComponentCallbacks {
        override fun onConfigurationChanged(newConfig: Configuration) {
          guardStatusBar()
        }

        override fun onLowMemory() {}
      }
      context.registerComponentCallbacks(configCallbacks)
      configurationCallbacks = configCallbacks

      guardStatusBar()
    }

    OnActivityEntersForeground {
      guardStatusBar()
      publishBatteryStatus()
    }

    OnDestroy {
      val debounceJob: Job?
      synchronized(pendingChangedPackages) {
        debounceJob = appsDebounceJob
        appsDebounceJob = null
        pendingChangedPackages.clear()
      }
      val scanJob: Deferred<List<InstalledAppRecord>>?
      synchronized(appsLock) {
        appsShutdown = true
        scanJob = appsJob
        appsJob = null
        appsCache = null
      }
      debounceJob?.cancel()
      scanJob?.cancel()

      val currentContext = appContext.reactContext
      val launcherCallback = appsCallback
      appsCallback = null
      val battery = batteryReceiver
      batteryReceiver = null
      val dateReceiver = dateChangeReceiver
      dateChangeReceiver = null
      val configCallbacks = configurationCallbacks
      configurationCallbacks = null
      currentContext?.let { ctx ->
        launcherCallback?.let { callback ->
          runCatching {
            ctx.getSystemService(LauncherApps::class.java)?.unregisterCallback(callback)
          }
        }
        battery?.let { runCatching { ctx.unregisterReceiver(it) } }
        dateReceiver?.let { runCatching { ctx.unregisterReceiver(it) } }
        configCallbacks?.let { runCatching { ctx.unregisterComponentCallbacks(it) } }
      }
      releaseStatusBarGuard()
    }

    OnActivityDestroys {
      releaseStatusBarGuard()
    }

    OnNewIntent { intent ->
      guardStatusBar()
      if (intent.action == Intent.ACTION_MAIN && intent.hasCategory(Intent.CATEGORY_HOME)) {
        sendEvent("onHomePressed")
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode == REQUEST_HOME_ROLE) {
        sendEvent(
          "onDefaultLauncherResult",
          mapOf("granted" to isDefaultLauncher())
        )
      }
    }
  }

  private fun publishBatteryStatus() {
    val intent = runCatching {
      context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    }.getOrNull()
    val percentage = extractBatteryPercentage(intent) ?: return
    val charging = extractBatteryCharging(intent)
    batteryPercentage = percentage
    batteryCharging = charging
    sendEvent("onBatteryChanged", mapOf("percentage" to percentage, "charging" to charging))
  }

  private fun currentBatteryStatus(): Pair<Int, Boolean> {
    val cachedPercentage = batteryPercentage
    val cachedCharging = batteryCharging
    if (cachedPercentage != null && cachedCharging != null) {
      return cachedPercentage to cachedCharging
    }
    val intent = runCatching {
      context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    }.getOrNull()
    val percentage = extractBatteryPercentage(intent) ?: 0
    val charging = extractBatteryCharging(intent)
    batteryPercentage = percentage
    batteryCharging = charging
    return percentage to charging
  }

  private fun updateBatteryStatus(intent: Intent?, emit: Boolean) {
    val percentage = extractBatteryPercentage(intent) ?: return
    val charging = extractBatteryCharging(intent)
    val changed = batteryPercentage != percentage || batteryCharging != charging
    batteryPercentage = percentage
    batteryCharging = charging
    if (emit && changed) {
      sendEvent("onBatteryChanged", mapOf("percentage" to percentage, "charging" to charging))
    }
  }

  private fun extractBatteryPercentage(intent: Intent?): Int? {
    if (intent == null) return null
    val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
    if (level < 0 || scale <= 0) return null
    return (level * 100f / scale).roundToInt().coerceIn(0, 100)
  }

  private fun extractBatteryCharging(intent: Intent?): Boolean {
    if (intent == null) return false
    return intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ==
      BatteryManager.BATTERY_STATUS_CHARGING
  }

  // Best-effort visual refresh for the native stack; input never waits on drawing or frame callbacks.
  private fun invalidateWindow() {
    val activity = appContext.currentActivity ?: return
    if (activity.isFinishing || activity.isDestroyed) {
      return
    }
    val decorView = activity.window?.decorView ?: return
    // Resume can restore an old frame while a traversal is still pending. Queue both layout and
    // invalidation without changing the surface lifecycle or delaying any touch event.
    decorView.requestLayout()
    decorView.postInvalidateOnAnimation()
  }

  // JS StatusBar only applies on mount; dialogs and app switches can change the bar natively.
  // The bar must stay requested visible because SystemUI hides conversation bubbles whenever the
  // foreground window hides the status bar. Opposite-tinted icons blend into the theme background.
  private fun guardStatusBar() {
    val activity = appContext.currentActivity ?: return
    activity.runOnUiThread {
      if (activity.isFinishing || activity.isDestroyed) {
        return@runOnUiThread
      }
      val window = activity.window ?: return@runOnUiThread
      val decorView = window.decorView
      attachStatusBarFocusGuard(decorView)
      decorView.postInvalidateOnAnimation()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        window.isNavigationBarContrastEnforced = false
      }
      val nightMode = activity.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
      val isDarkTheme = nightMode == Configuration.UI_MODE_NIGHT_YES
      WindowInsetsControllerCompat(window, decorView).apply {
        systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        isAppearanceLightNavigationBars = !isDarkTheme
        isAppearanceLightStatusBars = isDarkTheme
        show(WindowInsetsCompat.Type.statusBars())
      }
    }
  }

  private fun attachStatusBarFocusGuard(decorView: View) {
    if (statusBarDecorView === decorView && statusBarFocusListener != null) {
      return
    }
    releaseStatusBarGuard()
    val listener = ViewTreeObserver.OnWindowFocusChangeListener { hasFocus ->
      if (hasFocus) {
        guardStatusBar()
      }
    }
    decorView.viewTreeObserver.addOnWindowFocusChangeListener(listener)
    statusBarDecorView = decorView
    statusBarFocusListener = listener
  }

  private fun releaseStatusBarGuard() {
    val decorView = statusBarDecorView
    val listener = statusBarFocusListener
    statusBarDecorView = null
    statusBarFocusListener = null
    if (decorView != null && listener != null) {
      runCatching { decorView.viewTreeObserver.removeOnWindowFocusChangeListener(listener) }
    }
  }

  private fun enqueuePackageChange(packageName: String?) {
    if (packageName.isNullOrEmpty()) return
    synchronized(pendingChangedPackages) {
      pendingChangedPackages.add(packageName)
    }
    scheduleAppsChangedFlush()
  }

  private fun enqueuePackageChanges(packageNames: Array<out String>?) {
    if (packageNames.isNullOrEmpty()) return
    synchronized(pendingChangedPackages) {
      for (pkg in packageNames) {
        if (pkg.isNotEmpty()) {
          pendingChangedPackages.add(pkg)
        }
      }
    }
    scheduleAppsChangedFlush()
  }

  private fun scheduleAppsChangedFlush() {
    synchronized(pendingChangedPackages) {
      appsDebounceJob?.cancel()
      appsDebounceJob = appContext.backgroundCoroutineScope.launch {
        delay(APPS_CHANGED_DEBOUNCE_MS)
        val batch = synchronized(pendingChangedPackages) {
          if (pendingChangedPackages.isEmpty()) return@launch
          val copy = pendingChangedPackages.toList()
          pendingChangedPackages.clear()
          copy
        }
        iconCache.invalidate(batch)
        synchronized(appsLock) {
          appsCache = null
          appsJob?.cancel()
          appsJob = null
        }
        sendEvent("onAppsChanged", mapOf("packages" to batch))
      }
    }
  }

  private suspend fun queryLauncherApps(): List<InstalledAppRecord> {
    val coroutineContext = currentCoroutineContext()
    coroutineContext.ensureActive()
    val ctx = appContext.reactContext ?: return emptyList()
    val pm = ctx.packageManager
    val self = ctx.packageName
    val appsByPackage = LinkedHashMap<String, InstalledAppRecord>()

    fun addApp(
      packageName: String?,
      activityName: String?,
      appInfo: ApplicationInfo,
      label: () -> CharSequence?
    ) {
      val pkg = packageName?.takeIf { it.isNotEmpty() } ?: return
      val activity = activityName?.takeIf { it.isNotEmpty() } ?: return
      if (pkg == self || appsByPackage.containsKey(pkg)) return

      appsByPackage[pkg] = InstalledAppRecord().apply {
        this.packageName = pkg
        this.activityName = activity
        this.label = label()?.toString()?.trim().orEmpty().ifEmpty { pkg }
        this.isSystem = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0 &&
          (appInfo.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0
        this.applicationCategory = appCategory(appInfo)
      }
    }

    try {
      val apps = ctx.getSystemService(LauncherApps::class.java)
      if (apps != null) {
        for (info in apps.getActivityList(null, userHandle)) {
          coroutineContext.ensureActive()
          val component = info.componentName
          val activityInfo = info.activityInfo
          val appInfo = info.applicationInfo
          addApp(component.packageName, component.className, appInfo) {
            activityInfo.loadLabel(pm)
          }
        }
      }
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (_: Throwable) {
    }

    try {
      val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      val resolved = pm.queryIntentActivities(intent, 0)
      for (info in resolved) {
        coroutineContext.ensureActive()
        val activityInfo = info.activityInfo ?: continue
        val appInfo = activityInfo.applicationInfo
        addApp(activityInfo.packageName, activityInfo.name, appInfo) {
          info.loadLabel(pm)
        }
      }
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (_: Throwable) {
    }

    coroutineContext.ensureActive()
    return appsByPackage.values.sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.label })
  }

  private fun appCategory(appInfo: ApplicationInfo): String? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
    return when (appInfo.category) {
      ApplicationInfo.CATEGORY_GAME -> "game"
      ApplicationInfo.CATEGORY_AUDIO -> "audio"
      ApplicationInfo.CATEGORY_VIDEO -> "video"
      ApplicationInfo.CATEGORY_IMAGE -> "image"
      ApplicationInfo.CATEGORY_SOCIAL -> "social"
      ApplicationInfo.CATEGORY_NEWS -> "news"
      ApplicationInfo.CATEGORY_MAPS -> "maps"
      ApplicationInfo.CATEGORY_PRODUCTIVITY -> "productivity"
      ApplicationInfo.CATEGORY_ACCESSIBILITY -> "accessibility"
      else -> null
    }
  }

  private suspend fun installedApps(): List<InstalledAppRecord> {
    while (true) {
      currentCoroutineContext().ensureActive()
      val cached = synchronized(appsLock) {
        if (appsShutdown) {
          throw CancellationException("Launcher module is shutting down")
        }
        appsCache
      }
      if (cached != null) {
        return cached
      }
      val job = synchronized(appsLock) {
        if (appsShutdown) {
          throw CancellationException("Launcher module is shutting down")
        }
        val pending = appsJob
        if (pending != null && pending.isActive) {
          pending
        } else {
          appContext.backgroundCoroutineScope.async {
            queryLauncherApps()
          }.also { appsJob = it }
        }
      }
      val apps = try {
        job.await()
      } catch (cancelled: CancellationException) {
        synchronized(appsLock) {
          if (appsJob === job) {
            appsJob = null
          }
        }
        currentCoroutineContext().ensureActive()
        appContext.backgroundCoroutineScope.coroutineContext.ensureActive()
        continue
      } catch (error: Throwable) {
        synchronized(appsLock) {
          if (appsJob === job) {
            appsJob = null
          }
        }
        throw error
      }
      val accepted = synchronized(appsLock) {
        if (appsJob !== job) {
          false
        } else {
          if (apps.isNotEmpty()) {
            appsCache = apps
          }
          appsJob = null
          true
        }
      }
      if (!accepted) {
        currentCoroutineContext().ensureActive()
        appContext.backgroundCoroutineScope.coroutineContext.ensureActive()
        continue
      }
      return apps
    }
  }

  private fun startIntentSafely(
    intent: Intent,
    isMainLaunch: Boolean = false,
    sourceBounds: Rect? = null
  ): Boolean {
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (isMainLaunch) {
      intent.addFlags(Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
    }
    if (sourceBounds != null) {
      intent.sourceBounds = sourceBounds
    }
    val activity = appContext.currentActivity
    if (activity != null) {
      val startedFromActivity = runCatching {
        activity.startActivity(intent)
      }.isSuccess
      if (startedFromActivity) return true
    }
    return runCatching { context.startActivity(intent) }.isSuccess
  }

  private fun launchPackage(packageName: String, sourceBounds: Rect? = null): Boolean {
    val apps = launcherApps
    if (apps != null) {
      val activityInfo = runCatching {
        apps.getActivityList(packageName, userHandle).firstOrNull()
      }.getOrNull()
      if (activityInfo != null) {
        val started = runCatching {
          apps.startMainActivity(activityInfo.componentName, userHandle, sourceBounds, null)
        }.isSuccess
        if (started) return true
      }
    }

    val fallback = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
    return startIntentSafely(fallback, isMainLaunch = true, sourceBounds = sourceBounds)
  }

  private fun resolvePreferredPackage(
    intent: Intent,
    flags: Int = PackageManager.MATCH_DEFAULT_ONLY
  ): String? {
    val pm = context.packageManager
    val resolved = pm.resolveActivity(intent, flags)
      ?.activityInfo
      ?.packageName
    if (!resolved.isNullOrEmpty() && resolved != "android" && resolved != context.packageName) {
      return resolved
    }

    val candidates = pm.queryIntentActivities(intent, flags)
      .mapNotNull { info ->
        val activityInfo = info.activityInfo ?: return@mapNotNull null
        val pkg = activityInfo.packageName
        if (pkg.isNullOrEmpty() || pkg == "android" || pkg == context.packageName) {
          return@mapNotNull null
        }
        activityInfo
      }
      .distinctBy { it.packageName }

    if (candidates.size == 1) {
      return candidates.first().packageName
    }

    // When multiple handlers exist and no default is chosen, prefer the preinstalled system
    // app so tapping the shortcut opens the device camera/dialer directly.
    val systemApp = candidates.firstOrNull {
      (it.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0
    }
    return systemApp?.packageName
  }

  private fun launchApp(
    packageName: String,
    activityName: String,
    sourceX: Double?,
    sourceY: Double?
  ): Boolean {
    val sourceBounds = toSourceBounds(sourceX, sourceY)
    val apps = launcherApps
    if (apps != null && activityName.isNotEmpty()) {
      val started = runCatching {
        apps.startMainActivity(
          ComponentName(packageName, activityName),
          userHandle,
          sourceBounds,
          null
        )
      }.isSuccess
      if (started) return true
    }

    return launchPackage(packageName, sourceBounds)
  }

  private fun toSourceBounds(sourceX: Double?, sourceY: Double?): Rect? {
    if (
      sourceX == null ||
      sourceY == null ||
      !sourceX.isFinite() ||
      !sourceY.isFinite() ||
      sourceX < 0 ||
      sourceY < 0
    ) {
      return null
    }
    val density = context.resources.displayMetrics.density.toDouble()
    val x = (sourceX * density).roundToInt()
    val y = (sourceY * density).roundToInt()
    return Rect(x, y, x + 1, y + 1)
  }

  /**
   * Opens the default phone app's home entry point, matching the system home screen's phone icon.
   * It never places a call and needs no CALL_PHONE permission; ACTION_DIAL is only a fallback for
   * a phone app without a launchable main activity.
   */
  private fun openDialer(): Boolean {
    val defaultDialer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      context.getSystemService(TelecomManager::class.java)?.defaultDialerPackage
    } else {
      null
    }
    if (!defaultDialer.isNullOrEmpty() && launchPackage(defaultDialer)) {
      return true
    }

    val resolved = resolvePreferredPackage(Intent(Intent.ACTION_DIAL))
    if (resolved != null && launchPackage(resolved)) {
      return true
    }

    return startIntentSafely(Intent(Intent.ACTION_DIAL))
  }

  /**
   * Opens the user's camera app via its main launcher entry point rather than an implicit capture
   * trampoline, which can black-screen on some OEM camera apps (e.g. ColorOS/OxygenOS) and
   * never needs a CAMERA permission or output URI.
   */
  private fun openCamera(): Boolean {
    val cameraPackage =
      resolvePreferredPackage(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA))
        ?: resolvePreferredPackage(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA), 0)
        ?: resolvePreferredPackage(Intent(MediaStore.INTENT_ACTION_VIDEO_CAMERA), 0)

    if (cameraPackage != null && launchPackage(cameraPackage)) {
      return true
    }

    val capture = Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)
    return startIntentSafely(capture)
  }

  /**
   * Targets Google Search directly rather than an unscoped GLOBAL_SEARCH, which resolves to the
   * OEM's local app/device search on skins such as ColorOS and OxygenOS.
   */
  private fun openSearch(): Boolean {
    val googleWebSearch = Intent(Intent.ACTION_WEB_SEARCH)
      .setPackage(GOOGLE_SEARCH_PACKAGE)
    if (startIntentSafely(googleWebSearch)) {
      return true
    }

    val googleGlobalSearch = Intent(SearchManager.INTENT_ACTION_GLOBAL_SEARCH)
      .setPackage(GOOGLE_SEARCH_PACKAGE)
      .putExtra(SearchManager.EXTRA_NEW_SEARCH, true)
    if (startIntentSafely(googleGlobalSearch)) {
      return true
    }

    if (launchPackage(GOOGLE_SEARCH_PACKAGE)) {
      return true
    }

    val webSearch = Intent(Intent.ACTION_WEB_SEARCH)
    if (startIntentSafely(webSearch)) {
      return true
    }

    val browserFallback = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com"))
    return startIntentSafely(browserFallback)
  }

  /**
   * Opens the native Clock app on its Alarms screen. Tries SHOW_ALARMS first, and if a ROM guards
   * that action behind SET_ALARM permission or omits it, falls back to launching the resolved
   * clock package via its main launcher entry point (no permission needed).
   */
  private fun openClock(): Boolean {
    val showAlarms = Intent(AlarmClock.ACTION_SHOW_ALARMS)
    if (startIntentSafely(showAlarms)) {
      return true
    }

    val clockPackage =
      resolvePreferredPackage(Intent(AlarmClock.ACTION_SHOW_ALARMS))
        ?: resolvePreferredPackage(Intent(AlarmClock.ACTION_SHOW_ALARMS), 0)
        ?: resolvePreferredPackage(Intent(AlarmClock.ACTION_SHOW_TIMERS), 0)
        ?: resolvePreferredPackage(Intent(AlarmClock.ACTION_SET_ALARM), 0)
        ?: CLOCK_FALLBACK_PACKAGES.firstOrNull { pkg ->
          context.packageManager.getLaunchIntentForPackage(pkg) != null
        }

    if (clockPackage != null && launchPackage(clockPackage)) {
      return true
    }

    return false
  }

  /**
   * Opens the calendar at the current day/time. No calendar permission is required to view the
   * calendar, and a device without a calendar app simply reports false instead of crashing.
   */
  private fun openCalendar(): Boolean {
    val atTime = Intent(Intent.ACTION_VIEW)
      .setData(
        ContentUris.appendId(
          CalendarContract.CONTENT_URI.buildUpon().appendPath("time"),
          System.currentTimeMillis()
        ).build()
      )
    if (startIntentSafely(atTime)) {
      return true
    }

    val calendarApp = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_CALENDAR)
    return startIntentSafely(calendarApp)
  }

  private fun openAppInfo(packageName: String, activityName: String): Boolean {
    val apps = launcherApps
    if (apps != null && activityName.isNotEmpty()) {
      val started = runCatching {
        apps.startAppDetailsActivity(
          ComponentName(packageName, activityName),
          userHandle,
          null,
          null
        )
      }.isSuccess
      if (started) return true
    }

    val settingsIntent = Intent(
      Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
      Uri.fromParts("package", packageName, null)
    )
    return startIntentSafely(settingsIntent)
  }

  private fun getAppShortcuts(packageName: String): List<AppShortcutRecord> {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) {
      return emptyList()
    }
    val apps = launcherApps ?: return emptyList()
    if (!runCatching { apps.hasShortcutHostPermission() }.getOrDefault(false)) {
      return emptyList()
    }

    val query = LauncherApps.ShortcutQuery()
      .setPackage(packageName)
      .setQueryFlags(
        LauncherApps.ShortcutQuery.FLAG_MATCH_DYNAMIC or
          LauncherApps.ShortcutQuery.FLAG_MATCH_MANIFEST or
          LauncherApps.ShortcutQuery.FLAG_MATCH_PINNED
      )

    val shortcuts = runCatching {
      apps.getShortcuts(query, userHandle)
    }.getOrNull() ?: return emptyList()

    return shortcuts
      .asSequence()
      .filter { it.isEnabled }
      .mapNotNull { info ->
        val title = (info.longLabel ?: info.shortLabel)?.toString()?.trim().orEmpty()
        if (title.isEmpty()) return@mapNotNull null
        AppShortcutRecord().apply {
          this.id = info.id
          this.packageName = packageName
          this.label = title
        }
      }
      .distinctBy { it.id }
      .take(MAX_SHORTCUTS)
      .toList()
  }

  private fun startAppShortcut(packageName: String, shortcutId: String): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) {
      return false
    }
    val apps = launcherApps ?: return false
    if (!runCatching { apps.hasShortcutHostPermission() }.getOrDefault(false)) {
      return false
    }

    return runCatching {
      apps.startShortcut(packageName, shortcutId, null, null, userHandle)
    }.isSuccess
  }

  private fun isDefaultLauncher(): Boolean {
    val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val resolved = context.packageManager
      .resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
    return resolved?.activityInfo?.packageName == context.packageName
  }

  private fun isHomeRoleHeld(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
    val roleManager = context.getSystemService(RoleManager::class.java) ?: return false
    return roleManager.isRoleAvailable(RoleManager.ROLE_HOME) &&
      roleManager.isRoleHeld(RoleManager.ROLE_HOME)
  }

  private fun requestDefaultLauncher() {
    val activity = appContext.currentActivity ?: run {
      openHomeSettings()
      return
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val roleManager = activity.getSystemService(RoleManager::class.java)
      if (roleManager != null &&
        roleManager.isRoleAvailable(RoleManager.ROLE_HOME) &&
        !roleManager.isRoleHeld(RoleManager.ROLE_HOME)
      ) {
        val intent = roleManager.createRequestRoleIntent(RoleManager.ROLE_HOME)
        val started = runCatching {
          activity.startActivityForResult(intent, REQUEST_HOME_ROLE)
        }.isSuccess
        if (started) return
      }
    }

    openHomeSettingsIntent(activity)
  }

  private fun openHomeSettings() {
    val activity: Activity? = appContext.currentActivity
    if (activity != null) {
      openHomeSettingsIntent(activity)
    } else {
      for (intent in homeSettingsIntents().map { it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }) {
        if (runCatching { context.startActivity(intent) }.isSuccess) {
          return
        }
      }
    }
  }

  /**
   * This is the user's escape hatch out of the launcher, so try progressively broader targets:
   * the Home picker first, then Default apps, then all of Settings.
   */
  private fun homeSettingsIntents(): List<Intent> = buildList {
    add(Intent(Settings.ACTION_HOME_SETTINGS))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      add(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))
    }
    add(Intent(Settings.ACTION_SETTINGS))
  }

  private fun openHomeSettingsIntent(activity: Activity) {
    for (intent in homeSettingsIntents()) {
      if (runCatching { activity.startActivity(intent) }.isSuccess) {
        return
      }
    }
  }

  companion object {
    private const val REQUEST_HOME_ROLE = 7281
    private const val APPS_CHANGED_DEBOUNCE_MS = 400L
    private const val MAX_SHORTCUTS = 4
    private const val GOOGLE_SEARCH_PACKAGE = "com.google.android.googlequicksearchbox"
    private val CLOCK_FALLBACK_PACKAGES = listOf(
      "com.google.android.deskclock",
      "com.coloros.alarmclock",
      "com.oneplus.deskclock",
      "com.sec.android.app.clockpackage",
      "com.android.deskclock"
    )
  }
}

package com.miniworkspace.launcher.module

import android.app.Activity
import android.app.role.RoleManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.os.Build
import android.os.Process
import android.provider.MediaStore
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WorkspaceLauncherModule : Module() {
  private val context
    get() = requireNotNull(appContext.reactContext)

  private val iconCache by lazy { IconCache(context) }

  private var appsCallback: android.content.pm.LauncherApps.Callback? = null

  override fun definition() = ModuleDefinition {
    Name("WorkspaceLauncher")

    Events("onHomePressed", "onDefaultLauncherResult", "onAppsChanged")

    // Bulk work runs on the IO scope, NOT on Queues.DEFAULT. That queue is a single serial
    // HandlerThread shared with launching, so decoding icons there would delay startMainActivity
    // behind every pending bitmap. Launching keeps the default queue so it stays prioritised.
    AsyncFunction("getInstalledApps") {
      queryLauncherApps()
    }.runOnQueue(appContext.backgroundCoroutineScope)

    AsyncFunction("getIcons") { packageNames: List<String>, greyscale: Boolean ->
      packageNames.mapNotNull { pkg ->
        iconCache.get(pkg, greyscale)?.let { pkg to it }
      }.toMap()
    }.runOnQueue(appContext.backgroundCoroutineScope)

    AsyncFunction("launchApp") { packageName: String, activityName: String ->
      launchApp(packageName, activityName)
    }

    // The phone is the one app that must always remain reachable, so it is exposed separately
    // from the workspace grid instead of being subject to the user's app selection.
    AsyncFunction("openDialer") {
      openDialer()
    }

    // Same reasoning as the dialer: the camera is needed to capture a moment without first
    // hunting for it, and opening it needs no permission in this form.
    AsyncFunction("openCamera") {
      openCamera()
    }

    // Async: resolving the HOME intent plus two role queries is three Binder round trips, and
    // this is read on every Home press. Blocking the JS thread there stutters the launcher.
    AsyncFunction("getLauncherStatus") {
      val isDefault = isDefaultLauncher()
      LauncherStatusRecord().apply {
        this.isDefault = isDefault
        this.isStale = isHomeRoleHeld() && !isDefault
      }
    }

    AsyncFunction("requestDefaultLauncher") {
      requestDefaultLauncher()
    }

    AsyncFunction("openHomeSettings") {
      openHomeSettings()
    }

    AsyncFunction("clearIconCache") {
      iconCache.clear()
    }.runOnQueue(appContext.backgroundCoroutineScope)

    // A push, not a poll: installing or uninstalling an app refreshes the grid without any
    // timer, which keeps the battery profile clean.
    OnCreate {
      val callbacks = context.getSystemService(android.content.pm.LauncherApps::class.java)

      if (callbacks != null) {
        val callback = object : android.content.pm.LauncherApps.Callback() {
          override fun onPackageAdded(packageName: String?, user: android.os.UserHandle?) {
            this@WorkspaceLauncherModule.sendEvent("onAppsChanged")
          }

          override fun onPackageRemoved(packageName: String?, user: android.os.UserHandle?) {
            this@WorkspaceLauncherModule.sendEvent("onAppsChanged")
          }

          override fun onPackageChanged(packageName: String?, user: android.os.UserHandle?) {
            this@WorkspaceLauncherModule.sendEvent("onAppsChanged")
          }

          override fun onPackagesAvailable(
            packageNames: Array<out String>?,
            user: android.os.UserHandle?,
            replacing: Boolean
          ) {
            this@WorkspaceLauncherModule.sendEvent("onAppsChanged")
          }

          override fun onPackagesUnavailable(
            packageNames: Array<out String>?,
            user: android.os.UserHandle?,
            replacing: Boolean
          ) {
            this@WorkspaceLauncherModule.sendEvent("onAppsChanged")
          }
        }
        callbacks.registerCallback(callback)
        appsCallback = callback
      }
    }

    OnDestroy {
      val callbacks = context.getSystemService(android.content.pm.LauncherApps::class.java)
      appsCallback?.let { callbacks?.unregisterCallback(it) }
      appsCallback = null
    }

    OnNewIntent {
      sendEvent("onHomePressed")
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

  private fun queryLauncherApps(): List<InstalledAppRecord> {
    val pm = context.packageManager
    val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val resolved: List<ResolveInfo> = pm.queryIntentActivities(intent, 0)

    val self = context.packageName
    val seen = HashSet<String>(resolved.size)

    return resolved
      .mapNotNull { info ->
        val activityInfo = info.activityInfo ?: return@mapNotNull null
        val packageName = activityInfo.packageName ?: return@mapNotNull null
        if (packageName == self || !seen.add(packageName)) return@mapNotNull null

        val appInfo = activityInfo.applicationInfo
        val system = (appInfo.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0 &&
          (appInfo.flags and android.content.pm.ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0

        InstalledAppRecord().apply {
          this.packageName = packageName
          this.activityName = activityInfo.name
          this.label = info.loadLabel(pm)?.toString()?.trim().orEmpty()
            .ifEmpty { packageName }
          this.isSystem = system
        }
      }
      .sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.label })
  }

  private fun launchApp(packageName: String, activityName: String): Boolean {
    val launcherApps = context.getSystemService(android.content.pm.LauncherApps::class.java)
    if (launcherApps != null && activityName.isNotEmpty()) {
      val started = runCatching {
        launcherApps.startMainActivity(
          ComponentName(packageName, activityName),
          Process.myUserHandle(),
          null,
          null
        )
      }.isSuccess
      if (started) return true
    }

    val fallback = context.packageManager.getLaunchIntentForPackage(packageName)
      ?: return false
    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return runCatching { context.startActivity(fallback) }.isSuccess
  }

  /**
   * Opens whatever the user has set as their dialer. ACTION_DIAL only fills the number pad, which
   * is exactly the "just let me make a call" behaviour a launcher needs — it never places a call
   * on its own and needs no permission.
   */
  private fun openDialer(): Boolean {
    val withNumberPad = Intent(Intent.ACTION_DIAL)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (runCatching { context.startActivity(withNumberPad) }.isSuccess) {
      return true
    }

    // Some OEM skins expose only the main entry point of the phone app.
    val resolved = context.packageManager
      .queryIntentActivities(Intent(Intent.ACTION_DIAL), PackageManager.MATCH_DEFAULT_ONLY)
      .firstOrNull()
      ?.activityInfo
      ?.packageName

    if (resolved != null) {
      val launch = context.packageManager.getLaunchIntentForPackage(resolved)
      if (launch != null) {
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return runCatching { context.startActivity(launch) }.isSuccess
      }
    }

    val mainIntent = Intent(Intent.ACTION_MAIN)
      .addCategory(Intent.CATEGORY_APP_MESSAGING)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return runCatching { context.startActivity(mainIntent) }.isSuccess
  }

  /**
   * Opens the user's camera app. Deliberately not ACTION_IMAGE_CAPTURE: that contract requires a
   * caller-supplied output URI and, depending on the OEM, a CAMERA permission this app does not
   * request. Launching the camera app's own entry point keeps it permission-free.
   */
  private fun openCamera(): Boolean {
    val capture = Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (runCatching { context.startActivity(capture) }.isSuccess) {
      return true
    }

    val decorated = context.packageManager
      .queryIntentActivities(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA), 0)
      .firstOrNull()
      ?.activityInfo
      ?.packageName

    if (decorated != null) {
      val launch = context.packageManager.getLaunchIntentForPackage(decorated)
      if (launch != null) {
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return runCatching { context.startActivity(launch) }.isSuccess
      }
    }

    // Last resort: any app that can handle a still capture.
    return runCatching {
      val fallback = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(fallback)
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
  }
}

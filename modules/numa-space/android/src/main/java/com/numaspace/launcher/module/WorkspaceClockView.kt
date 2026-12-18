package com.numaspace.launcher.module

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.widget.TextClock
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/**
 * Wraps Android's native TextClock so the OS drives minute-level updates via ACTION_TIME_TICK
 * when visible on screen and pauses automatically when off-screen, avoiding JS timers or wakeups.
 */
class WorkspaceClockView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout: Boolean = true

  private val clockTypeface = runCatching {
    Typeface.createFromAsset(context.assets, CLOCK_FONT_ASSET)
  }.getOrElse {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      Typeface.create(Typeface.SANS_SERIF, 600, false)
    } else {
      Typeface.create("sans-serif-medium", Typeface.NORMAL)
    }
  }

  private val textClock = TextClock(context).apply {
    layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
    gravity = Gravity.START or Gravity.CENTER_VERTICAL
    maxLines = 1
    ellipsize = TextUtils.TruncateAt.END
    includeFontPadding = false
    setTextSize(TypedValue.COMPLEX_UNIT_SP, DEFAULT_FONT_SIZE_SP)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
      letterSpacing = -0.02f
      fontFeatureSettings = "tnum"
    }
    typeface = clockTypeface
    // Let React Native's Pressable handle taps and press opacity cleanly.
    isClickable = false
    isFocusable = false
    isLongClickable = false
  }

  init {
    addView(textClock)
  }

  fun setColorHex(colorHex: String) {
    runCatching { Color.parseColor(colorHex) }
      .onSuccess { textClock.setTextColor(it) }
  }

  fun setFontSizeSp(sizeSp: Float) {
    if (sizeSp > 0f) {
      textClock.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
    }
  }

  companion object {
    private const val DEFAULT_FONT_SIZE_SP = 32f
    private const val CLOCK_FONT_ASSET = "fonts/OpenSans-SemiBold.ttf"
  }
}

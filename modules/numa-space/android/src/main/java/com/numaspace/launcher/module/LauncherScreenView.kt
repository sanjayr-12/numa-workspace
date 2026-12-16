package com.numaspace.launcher.module

import android.content.Context
import android.graphics.Canvas
import android.os.Build
import android.view.MotionEvent
import com.facebook.react.uimanager.PointerEvents
import com.facebook.react.uimanager.ReactPointerEventsView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

class LauncherScreenView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext), ReactPointerEventsView {
  private var drawn = false
  private var pendingCommit: Runnable? = null
  private var ignoringGesture = false

  // Fabric positions the route content. LinearLayout must not reposition it on reattach.
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = Unit

  // React Native hit-tests from the root before Android dispatches to this view.
  override val pointerEvents: PointerEvents
    get() = if (drawn && pendingCommit == null) PointerEvents.AUTO else PointerEvents.BOX_ONLY

  override fun onVisibilityAggregated(isVisible: Boolean) {
    super.onVisibilityAggregated(isVisible)
    cancelCommit()
    if (isVisible) {
      requestFrame(waitForCommit = true)
    } else {
      drawn = false
    }
  }

  override fun onDetachedFromWindow() {
    cancelCommit()
    super.onDetachedFromWindow()
  }

  private fun cancelCommit() {
    val callback = pendingCommit ?: return
    pendingCommit = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      viewTreeObserver.unregisterFrameCommitCallback(callback)
    }
  }

  private fun requestFrame(waitForCommit: Boolean) {
    drawn = false
    if (waitForCommit && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && isHardwareAccelerated) {
      val callback = object : Runnable {
        override fun run() {
          // A previous screen attachment may already have queued its callback.
          if (pendingCommit === this) pendingCommit = null
        }
      }
      pendingCommit = callback
      viewTreeObserver.registerFrameCommitCallback(callback)
    }
    invalidate()
    rootView.invalidate()
  }

  override fun dispatchDraw(canvas: Canvas) {
    super.dispatchDraw(canvas)
    if (!drawn && width > 0 && height > 0 && childCount > 0) drawn = true
  }

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    if (event.actionMasked == MotionEvent.ACTION_DOWN) {
      ignoringGesture = pointerEvents == PointerEvents.BOX_ONLY
      if (ignoringGesture) {
        // If Android dropped the commit callback, require a fresh draw without waiting on it again.
        val missedCommit = drawn && pendingCommit != null
        cancelCommit()
        rootView.requestLayout()
        requestFrame(waitForCommit = !missedCommit)
      }
    }
    return ignoringGesture || super.dispatchTouchEvent(event)
  }
}

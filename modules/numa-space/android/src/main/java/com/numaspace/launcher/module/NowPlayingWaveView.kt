package com.numaspace.launcher.module

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.view.Choreographer
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlin.math.PI
import kotlin.math.sin

class NowPlayingWaveView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout: Boolean = true

  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val path = Path()
  private val choreographer = Choreographer.getInstance()
  private val frameCallback = object : Choreographer.FrameCallback {
    override fun doFrame(frameTimeNanos: Long) {
      if (!running) return
      phase += FRAME_PHASE_STEP
      invalidate()
      choreographer.postFrameCallback(this)
    }
  }

  private var color = Color.WHITE
  private var intensity = DEFAULT_INTENSITY
  private var phase = 0f
  private var running = false

  fun setColorHex(colorHex: String) {
    runCatching { Color.parseColor(colorHex) }
      .onSuccess { color = it }
  }

  fun setIntensity(value: Float) {
    intensity = value.coerceIn(0f, 1f)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    start()
  }

  override fun onDetachedFromWindow() {
    stop()
    super.onDetachedFromWindow()
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility == VISIBLE) start() else stop()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val width = width.toFloat()
    val height = height.toFloat()
    if (width <= 0f || height <= 0f) return

    paint.strokeWidth = (height * STROKE_WIDTH_RATIO).coerceAtLeast(1f)
    val centerY = height / 2f
    val maxAmplitude =
      height * MAX_AMPLITUDE_RATIO * (MIN_INTENSITY_SCALE + (1f - MIN_INTENSITY_SCALE) * intensity)

    for (index in 0 until WAVE_COUNT) {
      val amplitude = maxAmplitude * (1f - index * AMPLITUDE_FALLOFF)
      val frequency = BASE_FREQUENCY + index * FREQUENCY_STEP
      val speed = BASE_SPEED + index * SPEED_STEP
      paint.color = withAlpha(color, WAVE_ALPHA[index])
      path.reset()
      path.moveTo(0f, centerY)
      var x = 0f
      while (x <= width) {
        val y = centerY + sin((x / width) * frequency * TWO_PI + phase * speed + index) * amplitude
        path.lineTo(x, y)
        x += POINT_STEP
      }
      canvas.drawPath(path, paint)
    }
  }

  private fun start() {
    if (running || !isAttachedToWindow) return
    running = true
    choreographer.postFrameCallback(frameCallback)
  }

  private fun stop() {
    if (!running) return
    running = false
    choreographer.removeFrameCallback(frameCallback)
  }

  private fun withAlpha(color: Int, alpha: Float): Int {
    return Color.argb(
      (Color.alpha(color) * alpha).toInt().coerceIn(0, 255),
      Color.red(color),
      Color.green(color),
      Color.blue(color)
    )
  }

  companion object {
    private const val WAVE_COUNT = 3
    private const val DEFAULT_INTENSITY = 0.6f
    private const val FRAME_PHASE_STEP = 0.018f
    private const val STROKE_WIDTH_RATIO = 0.022f
    private const val MAX_AMPLITUDE_RATIO = 0.2f
    private const val MIN_INTENSITY_SCALE = 0.55f
    private const val AMPLITUDE_FALLOFF = 0.22f
    private const val BASE_FREQUENCY = 1f
    private const val FREQUENCY_STEP = 0.65f
    private const val BASE_SPEED = 0.8f
    private const val SPEED_STEP = 0.35f
    private const val POINT_STEP = 4f
    private const val TWO_PI = (2.0 * PI).toFloat()
    private val WAVE_ALPHA = floatArrayOf(0.9f, 0.5f, 0.28f)
  }
}

package com.numaspace.launcher.module

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream

class IconCache(private val context: Context) {
  // v2: the first greyscale implementation never applied its colour filter, so every cached "-g"
  // icon was actually colour. A new directory makes those stale files unreachable.
  private val dir: File = File(context.cacheDir, "app-icons-v2").apply { mkdirs() }

  fun get(packageName: String, greyscale: Boolean): String? {
    val file = fileFor(packageName, greyscale)
    // length() alone is enough: a missing file reports 0.
    if (file.length() > 0) {
      return "file://${file.absolutePath}"
    }
    return write(packageName, greyscale)?.let { "file://${it.absolutePath}" }
  }

  private fun fileFor(packageName: String, greyscale: Boolean): File {
    val suffix = if (greyscale) "g" else "c"
    return File(dir, "$packageName-$suffix.png")
  }

  private fun write(packageName: String, greyscale: Boolean): File? {
    val drawable = runCatching {
      context.packageManager.getApplicationIcon(packageName)
    }.getOrNull() ?: return null

    val size = ICON_SIZE
    val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)

    if (greyscale) {
      paint.colorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
      // Drawable.draw() accepts only a Canvas, so the filter on this Paint is applied when the
      // saved layer is composited. Passing Paint to draw() would silently do nothing.
      canvas.saveLayer(null, paint)
    }

    drawable.setBounds(0, 0, canvas.width, canvas.height)
    drawable.draw(canvas)

    if (greyscale) {
      canvas.restore()
    }

    return persist(bitmap, packageName, greyscale)
  }

  private fun persist(bitmap: Bitmap, packageName: String, greyscale: Boolean): File? {
    val file = fileFor(packageName, greyscale)
    return runCatching {
      BufferedOutputStream(FileOutputStream(file)).use { out ->
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      }
      file
    }.getOrNull().also { bitmap.recycle() }
  }

  fun invalidate(packageNames: Collection<String>) {
    for (packageName in packageNames) {
      fileFor(packageName, true).delete()
      fileFor(packageName, false).delete()
    }
  }

  fun clear() {
    dir.listFiles()?.forEach { it.delete() }
  }

  companion object {
    // Rendered at 96px for a 28dp slot: still >3x the slot on xxhdpi, but a quarter of the
    // pixels to deflate compared with the previous 192px.
    private const val ICON_SIZE = 96
  }
}

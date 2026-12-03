package com.miniworkspace.launcher.module

import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import java.io.File
import java.io.FileOutputStream

class IconCache(private val context: Context) {
  private val dir: File
    get() = File(context.cacheDir, "app-icons").apply { mkdirs() }

  fun get(packageName: String, greyscale: Boolean): String? {
    val file = fileFor(packageName, greyscale)
    if (file.exists() && file.length() > 0) {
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
    }

    // setBounds + draw with the paint applies the filter to the drawable itself; drawing the
    // bitmap back onto its own canvas would be a no-op at best.
    drawable.setBounds(0, 0, canvas.width, canvas.height)
    drawable.draw(canvas)

    if (greyscale) {
      val saturated = bitmap.copy(Bitmap.Config.ARGB_8888, true)
      val desaturating = Canvas(saturated)
      desaturating.drawBitmap(bitmap, 0f, 0f, paint)
      bitmap.recycle()
      return persist(saturated, packageName, greyscale)
    }

    return persist(bitmap, packageName, greyscale)
  }

  private fun persist(bitmap: Bitmap, packageName: String, greyscale: Boolean): File? {
    val file = fileFor(packageName, greyscale)
    return runCatching {
      FileOutputStream(file).use { out ->
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      }
      file
    }.getOrNull().also { bitmap.recycle() }
  }

  fun clear() {
    dir.listFiles()?.forEach { it.delete() }
  }

  companion object {
    private const val ICON_SIZE = 192
  }
}

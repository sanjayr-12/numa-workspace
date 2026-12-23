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
  private val locks = Array(LOCK_STRIPE_COUNT) { Any() }

  fun get(packageName: String, greyscale: Boolean): String? =
    synchronized(lockFor(packageName)) {
      val file = fileFor(packageName, greyscale)
      // Writes are committed by rename, so an existing non-empty file is complete.
      if (file.length() > 0) {
        "file://${file.absolutePath}"
      } else {
        write(packageName, greyscale)?.let { "file://${it.absolutePath}" }
      }
    }

  private fun lockFor(packageName: String): Any {
    val index = (packageName.hashCode() and Int.MAX_VALUE) % locks.size
    return locks[index]
  }

  private fun <T> withAllLocks(action: () -> T): T {
    fun acquire(index: Int): T {
      if (index >= locks.size) {
        return action()
      }
      return synchronized(locks[index]) { acquire(index + 1) }
    }
    return acquire(0)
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
    return try {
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

      persist(bitmap, packageName, greyscale)
    } catch (_: Throwable) {
      null
    } finally {
      bitmap.recycle()
    }
  }

  private fun persist(bitmap: Bitmap, packageName: String, greyscale: Boolean): File? {
    val target = fileFor(packageName, greyscale)
    if (writeAtomically(bitmap, target)) {
      return target
    }
    // cacheDir can be purged while the process is alive; retry only after a failed write rather
    // than calling mkdirs for every icon.
    if (!dir.exists() && dir.mkdirs() && writeAtomically(bitmap, target)) {
      return target
    }
    return null
  }

  private fun writeAtomically(bitmap: Bitmap, target: File): Boolean {
    var temp: File? = null
    try {
      val tempFile = File.createTempFile("icon-", ".tmp", dir)
      temp = tempFile
      val compressed = BufferedOutputStream(FileOutputStream(tempFile)).use { out ->
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      }
      if (!compressed || tempFile.length() <= 0L) {
        return false
      }
      if (!tempFile.renameTo(target)) {
        target.delete()
        if (!tempFile.renameTo(target)) {
          return false
        }
      }
      return true
    } catch (_: Throwable) {
      return false
    } finally {
      temp?.delete()
    }
  }

  fun invalidate(packageNames: Collection<String>) {
    for (packageName in packageNames) {
      synchronized(lockFor(packageName)) {
        fileFor(packageName, true).delete()
        fileFor(packageName, false).delete()
      }
    }
  }

  fun clear() {
    withAllLocks {
      dir.listFiles()?.forEach { it.delete() }
    }
  }

  companion object {
    // Rendered at 96px for a 28dp slot: still >3x the slot on xxhdpi, but a quarter of the
    // pixels to deflate compared with the previous 192px.
    private const val ICON_SIZE = 96
    private const val LOCK_STRIPE_COUNT = 32
  }
}

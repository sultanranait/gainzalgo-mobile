package com.sultanrana.gainzalgocharts

import android.Manifest
import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.PermissionAwareActivity
import com.sultanrana.gainzalgocharts.specs.NativeLocalNotificationsSpec

// Alert notifications posted straight from the app, no push server involved.
class LocalNotificationsModule(context: ReactApplicationContext) : NativeLocalNotificationsSpec(context) {

  private val manager = NotificationManagerCompat.from(context)
  private var nextId = 1

  override fun getName() = NAME

  override fun getStatus(promise: Promise) {
    promise.resolve(
        when {
          manager.areNotificationsEnabled() -> "granted"
          needsRuntimePermission() -> "undetermined"
          else -> "denied" // turned off in system settings
        })
  }

  override fun requestPermission(promise: Promise) {
    val activity = reactApplicationContext.currentActivity as? PermissionAwareActivity
    if (!needsRuntimePermission() || activity == null) {
      promise.resolve(manager.areNotificationsEnabled())
      return
    }
    activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_CODE) { _, _, results ->
      promise.resolve(results.firstOrNull() == PackageManager.PERMISSION_GRANTED)
      true
    }
  }

  @SuppressLint("MissingPermission") // checked by areNotificationsEnabled(); a race is caught below
  override fun show(title: String, body: String) {
    if (!manager.areNotificationsEnabled()) return
    manager.createNotificationChannel(
        NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_HIGH)
            .setName("Alerts")
            .build())
    val context = reactApplicationContext
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val notification =
        NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher_monochrome)
            .setColor(ACCENT)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(open?.let { PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE) })
            .build()
    try {
      manager.notify(nextId++, notification)
    } catch (e: SecurityException) {
      // permission revoked since the check above
    }
  }

  // Android 13+ asks at runtime; older versions allow notifications unless they are turned off in settings.
  private fun needsRuntimePermission() =
      Build.VERSION.SDK_INT >= 33 &&
          ContextCompat.checkSelfPermission(reactApplicationContext, Manifest.permission.POST_NOTIFICATIONS) !=
              PackageManager.PERMISSION_GRANTED

  companion object {
    const val NAME = "NativeLocalNotifications"
    private const val CHANNEL = "alerts"
    private const val REQUEST_CODE = 7301
    private const val ACCENT = 0xFF53F445.toInt()
  }
}

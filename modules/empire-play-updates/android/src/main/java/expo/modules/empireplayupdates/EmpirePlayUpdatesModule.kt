package expo.modules.empireplayupdates

import android.app.Activity
import android.os.Build
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class EmpirePlayUpdatesModule : Module() {
  private var manager: AppUpdateManager? = null
  private var observing = false
  private val listener = InstallStateUpdatedListener { state ->
    sendEvent("onUpdateState", mapOf(
      "installStatus" to state.installStatus(),
      "bytesDownloaded" to state.bytesDownloaded().toDouble(),
      "totalBytes" to state.totalBytesToDownload().toDouble()
    ))
  }

  private fun updates(): AppUpdateManager = manager ?: AppUpdateManagerFactory.create(
    requireNotNull(appContext.reactContext) { "Application context unavailable" }
  ).also { manager = it }

  private fun stopObserving() {
    if (observing) manager?.unregisterListener(listener)
    observing = false
  }

  override fun definition() = ModuleDefinition {
    Name("EmpirePlayUpdates")
    Events("onUpdateState")
    OnStartObserving {
      if (!observing) { updates().registerListener(listener); observing = true }
    }
    OnStopObserving { stopObserving() }
    OnDestroy { stopObserving(); manager = null }

    AsyncFunction("checkAsync") { promise: Promise ->
      val context = requireNotNull(appContext.reactContext)
      @Suppress("DEPRECATION")
      val installed = context.packageManager.getPackageInfo(context.packageName, 0).let {
        if (Build.VERSION.SDK_INT >= 28) it.longVersionCode else it.versionCode.toLong()
      }
      updates().appUpdateInfo
        .addOnSuccessListener { info ->
          promise.resolve(mapOf(
            "installedVersionCode" to installed.toDouble(),
            "availableVersionCode" to info.availableVersionCode(),
            "available" to (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE),
            "flexibleAllowed" to info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE),
            "installStatus" to info.installStatus()
          ))
        }
        .addOnFailureListener { promise.reject("E_UPDATE_CHECK", it.message, it) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("startAsync") { promise: Promise ->
      // Every launch uses fresh Play metadata; update intents are single-use.
      updates().appUpdateInfo.addOnSuccessListener { info ->
        val activity = appContext.currentActivity
        when {
          info.installStatus() == InstallStatus.DOWNLOADED -> promise.resolve("ready")
          info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE -> promise.resolve("unavailable")
          activity == null || activity.isFinishing -> promise.reject("E_UPDATE_ACTIVITY", "Activity unavailable", null)
          else -> updates().startUpdateFlow(info, activity,
            AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build())
            .addOnSuccessListener { result ->
              promise.resolve(if (result == Activity.RESULT_OK) "accepted" else "cancelled")
            }
            .addOnFailureListener { promise.reject("E_UPDATE_START", it.message, it) }
        }
      }.addOnFailureListener { promise.reject("E_UPDATE_CHECK", it.message, it) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("completeAsync") { promise: Promise ->
      updates().appUpdateInfo.addOnSuccessListener { info ->
        if (info.installStatus() != InstallStatus.DOWNLOADED) {
          promise.reject("E_UPDATE_NOT_READY", "Update is not downloaded", null)
        } else {
          updates().completeUpdate()
            .addOnSuccessListener { promise.resolve(null) }
            .addOnFailureListener { promise.reject("E_UPDATE_INSTALL", it.message, it) }
        }
      }.addOnFailureListener { promise.reject("E_UPDATE_CHECK", it.message, it) }
    }.runOnQueue(Queues.MAIN)
  }
}

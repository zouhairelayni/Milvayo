// /src/platform/modules/milvayo-app-check/android/src/main/java/expo/modules/milvayoappcheck/MilvayoAppCheckModule.kt
package expo.modules.milvayoappcheck

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MilvayoAppCheckModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MilvayoAppCheck")

    AsyncFunction("getPlayIntegrityToken") { projectId: String, appId: String, apiKey: String, promise: Promise ->
      try {
        val context = requireContext(projectId, appId)
        val check = playIntegrity(context, projectId, appId, apiKey)
        check.getAppCheckToken(true).addOnCompleteListener { task ->
          val result = if (task.isSuccessful) task.result else null
          if (result != null) {
            promise.resolve(mapOf("token" to result.token, "expireTimeMillis" to result.expireTimeMillis))
          } else {
            promise.reject("APP_CHECK_ATTESTATION", "Android App Check attestation did not finish.", null)
          }
        }
      } catch (_: Exception) {
        promise.reject("APP_CHECK_CONFIGURATION", "Android App Check could not start.", null)
      }
    }

    AsyncFunction("getDebugToken") { projectId: String, appId: String, apiKey: String ->
      try {
        LocalDebugAppCheck.exchange(requireContext(projectId, appId), projectId, appId, apiKey)
      } catch (_: Exception) {
        throw IllegalStateException("Android App Check debug mode is unavailable.")
      }
    }
  }

  private fun requireContext(projectId: String, appId: String): Context {
    val context = checkNotNull(appContext.reactContext).applicationContext
    check(context.packageName == "com.milvayo.projects")
    check(projectId == "milvayo" && appId.matches(Regex("1:743625866918:android:[a-f0-9]+")))
    return context
  }

  @Synchronized
  private fun playIntegrity(context: Context, projectId: String, appId: String, apiKey: String): FirebaseAppCheck {
    val name = "milvayo-app-check"
    val options = FirebaseOptions.Builder().setProjectId(projectId).setApplicationId(appId).setApiKey(apiKey).build()
    val existing = FirebaseApp.getApps(context).firstOrNull { it.name == name }
    if (existing != null) {
      check(existing.options == options)
      return FirebaseAppCheck.getInstance(existing)
    }
    val app = FirebaseApp.initializeApp(context, options, name)
    return FirebaseAppCheck.getInstance(app).apply {
      installAppCheckProviderFactory(PlayIntegrityAppCheckProviderFactory.getInstance())
    }
  }
}

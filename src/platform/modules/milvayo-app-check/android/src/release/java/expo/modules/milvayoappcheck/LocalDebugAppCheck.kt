// /src/platform/modules/milvayo-app-check/android/src/release/java/expo/modules/milvayoappcheck/LocalDebugAppCheck.kt
package expo.modules.milvayoappcheck

import android.content.Context

internal object LocalDebugAppCheck {
  @Suppress("UNUSED_PARAMETER")
  fun exchange(context: Context, projectId: String, appId: String, apiKey: String): Map<String, Any> {
    error("Debug App Check is unavailable in release builds.")
  }
}

// /src/platform/modules/milvayo-app-check/android/src/debug/java/expo/modules/milvayoappcheck/LocalDebugAppCheck.kt
package expo.modules.milvayoappcheck

import android.content.Context
import android.content.pm.ApplicationInfo
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

internal object LocalDebugAppCheck {
  fun exchange(context: Context, projectId: String, appId: String, apiKey: String): Map<String, Any> {
    check(context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
    val file = File(context.noBackupFilesDir, "milvayo-app-check-debug")
    check(file.length() in 16L..256L)
    val secret = file.readText().trim()
    check(secret.matches(Regex("[a-zA-Z0-9_-]{16,128}")))
    val key = URLEncoder.encode(apiKey, "UTF-8")
    val url = URL("https://firebaseappcheck.googleapis.com/v1/projects/$projectId/apps/$appId:exchangeDebugToken?key=$key")
    val connection = url.openConnection() as HttpURLConnection
    try {
      connection.requestMethod = "POST"
      connection.instanceFollowRedirects = false
      connection.connectTimeout = 10_000
      connection.readTimeout = 10_000
      connection.doOutput = true
      connection.setRequestProperty("Content-Type", "application/json")
      connection.outputStream.use { it.write(JSONObject().put("debugToken", secret).toString().toByteArray(Charsets.UTF_8)) }
      check(connection.responseCode == 200)
      val response = connection.inputStream.bufferedReader().use { JSONObject(it.readText()) }
      val seconds = response.getString("ttl").removeSuffix("s").toDouble()
      check(seconds.isFinite() && seconds > 0 && seconds <= 604_800)
      return mapOf("token" to response.getString("token"), "expireTimeMillis" to
        (System.currentTimeMillis() + (seconds * 1000).toLong()))
    } finally {
      connection.disconnect()
    }
  }
}

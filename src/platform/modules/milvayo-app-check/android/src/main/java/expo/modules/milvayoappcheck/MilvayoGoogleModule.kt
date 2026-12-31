// /src/platform/modules/milvayo-app-check/android/src/main/java/expo/modules/milvayoappcheck/MilvayoGoogleModule.kt
package expo.modules.milvayoappcheck

import android.util.Base64
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.SecureRandom
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import kotlinx.coroutines.CancellationException

class MilvayoGoogleModule : Module() {
  private val pending = AtomicBoolean(false)
  private val generation = AtomicLong()

  override fun definition() = ModuleDefinition {
    Name("MilvayoGoogle")
    OnDestroy { generation.incrementAndGet() }

    AsyncFunction("signIn") Coroutine { webClientId: String ->
      if (!pending.compareAndSet(false, true)) return@Coroutine mapOf("status" to "busy")
      val requestId = generation.get()
      try {
        val activity = appContext.currentActivity
        if (activity == null || activity.isFinishing || activity.isDestroyed ||
            activity.packageName != "com.milvayo.projects" ||
            !webClientId.matches(Regex("743625866918-[a-z0-9]+[.]apps[.]googleusercontent[.]com"))) {
          return@Coroutine mapOf("status" to "unavailable")
        }
        val bytes = ByteArray(32).also { SecureRandom().nextBytes(it) }
        val nonce = Base64.encodeToString(bytes, Base64.NO_WRAP or Base64.NO_PADDING or Base64.URL_SAFE)
        val option = GetSignInWithGoogleOption.Builder(webClientId).setNonce(nonce).build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        val result = CredentialManager.create(activity).getCredential(activity, request).credential
        if (requestId != generation.get() || appContext.currentActivity !== activity ||
            activity.isFinishing || activity.isDestroyed) return@Coroutine mapOf("status" to "cancelled")
        if (result !is CustomCredential || result.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL)
          return@Coroutine mapOf("status" to "invalid")
        val token = GoogleIdTokenCredential.createFrom(result.data).idToken
        mapOf("status" to "ok", "idToken" to token)
      } catch (_: GetCredentialCancellationException) {
        mapOf("status" to "cancelled")
      } catch (_: NoCredentialException) {
        mapOf("status" to "no-account")
      } catch (e: CancellationException) {
        throw e
      } catch (_: Exception) {
        mapOf("status" to "unavailable")
      } finally {
        pending.set(false)
      }
    }

    AsyncFunction("clear") Coroutine { ->
      generation.incrementAndGet()
      try {
        val context = appContext.reactContext ?: return@Coroutine false
        CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
        true
      } catch (e: CancellationException) {
        throw e
      } catch (_: Exception) {
        false
      }
    }
  }
}

package expo.modules.wearlink

import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.TimeUnit

/** Pont JavaScript ↔ Data Layer Wear OS. */
class WearLinkModule : Module() {
  private val ctx get() = appContext.reactContext ?: throw Exception("Contexte Android indisponible")

  override fun definition() = ModuleDefinition {
    Name("WearLink")
    Events("onWearEvent")

    OnCreate {
      WearQueue.listener = { _ -> sendEvent("onWearEvent", mapOf("pending" to true)) }
    }
    OnDestroy { WearQueue.listener = null }

    /** Publie un état (JSON) que la montre lit quand elle veut, même hors de portée au moment de l'envoi. */
    AsyncFunction("putState") { path: String, json: String ->
      val req = PutDataMapRequest.create(path).apply {
        dataMap.putString("json", json)
        dataMap.putLong("t", System.currentTimeMillis())
      }.asPutDataRequest().setUrgent()
      Tasks.await(Wearable.getDataClient(ctx).putDataItem(req), 15, TimeUnit.SECONDS)
      true
    }

    /** Événements reçus de la montre depuis le dernier appel. */
    AsyncFunction("drainEvents") { -> WearQueue.drain(ctx) }

    /** Montres connectées (nom), vide si aucune. */
    AsyncFunction("connectedNodes") { ->
      Tasks.await(Wearable.getNodeClient(ctx).connectedNodes, 10, TimeUnit.SECONDS).map { it.displayName }
    }
  }
}

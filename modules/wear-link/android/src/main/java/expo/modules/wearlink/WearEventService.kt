package expo.modules.wearlink

import android.content.Context
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService
import java.io.File

/**
 * Événements envoyés par la montre (« /event/… »). Ils sont mis en file dans un fichier
 * (lu par l'appli au prochain passage) puis supprimés du Data Layer.
 */
class WearEventService : WearableListenerService() {
  override fun onDataChanged(events: DataEventBuffer) {
    for (e in events) {
      if (e.type != DataEvent.TYPE_CHANGED) continue
      val item = e.dataItem
      val path = item.uri.path ?: continue
      if (!path.startsWith("/event")) continue
      val json = DataMapItem.fromDataItem(item).dataMap.getString("json") ?: continue
      WearQueue.push(this, json)
      Wearable.getDataClient(this).deleteDataItems(item.uri)
    }
    events.release()
  }
}

/** File d'attente simple (une ligne JSON par événement) partagée avec le module JS. */
object WearQueue {
  @Volatile var listener: ((String) -> Unit)? = null

  private fun file(ctx: Context) = File(ctx.filesDir, "wear-events.jsonl")

  @Synchronized
  fun push(ctx: Context, json: String) {
    file(ctx).appendText(json.replace("\n", " ") + "\n")
    listener?.invoke(json)
  }

  @Synchronized
  fun drain(ctx: Context): List<String> {
    val f = file(ctx)
    if (!f.exists()) return emptyList()
    val lines = f.readLines().filter { it.isNotBlank() }
    f.delete()
    return lines
  }
}

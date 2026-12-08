package com.fittracker.wear

import android.content.Context
import android.net.Uri
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.tasks.await
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/** Séries d'un exercice telles qu'envoyées par le téléphone. */
data class WatchSet(val reps: Int?, val kg: Double?, val min: Double?)
data class WatchExercise(val name: String, val sets: List<WatchSet>)
data class WatchSession(val id: String, val title: String, val exercises: List<WatchExercise>)

data class WatchState(
    val updatedAt: Long,
    val date: String,
    val steps: Int,
    val stepsGoal: Int,
    val kcalLeft: Int,
    val waterMl: Int,
    val waterGoal: Int,
    val glassMl: Int,
    val restSeconds: Int,
    val sessions: List<WatchSession>,
)

/**
 * État reçu du téléphone (« /state ») et envoi des actions (« /event/… ») par le Data Layer.
 * Le dernier état est gardé en cache pour s'afficher même si le téléphone est loin.
 */
class WatchRepo(private val ctx: Context) : DataClient.OnDataChangedListener {
    private val prefs = ctx.getSharedPreferences("fittracker", Context.MODE_PRIVATE)
    private val _state = MutableStateFlow(prefs.getString("state", null)?.let { parse(it) })
    val state: StateFlow<WatchState?> = _state

    private val client get() = Wearable.getDataClient(ctx)

    fun start() = client.addListener(this)
    fun stop() = client.removeListener(this)

    /** Relit l'état publié par le téléphone (au lancement). */
    suspend fun refresh() {
        try {
            val items = client.getDataItems(Uri.parse("wear://*/state")).await()
            var newest: WatchState? = null
            for (item in items) {
                val json = DataMapItem.fromDataItem(item).dataMap.getString("json") ?: continue
                val s = parse(json) ?: continue
                if (newest == null || s.updatedAt > newest.updatedAt) newest = s
                remember(json, s)
            }
            items.release()
            newest?.let { _state.value = it }
        } catch (_: Exception) {
            // Téléphone injoignable : on garde le cache.
        }
    }

    override fun onDataChanged(events: DataEventBuffer) {
        for (e in events) {
            if (e.type != DataEvent.TYPE_CHANGED || e.dataItem.uri.path != "/state") continue
            val json = DataMapItem.fromDataItem(e.dataItem).dataMap.getString("json") ?: continue
            parse(json)?.let {
                remember(json, it)
                _state.value = it
            }
        }
    }

    private fun remember(json: String, s: WatchState) {
        val cur = _state.value
        if (cur == null || s.updatedAt >= cur.updatedAt) prefs.edit().putString("state", json).apply()
    }

    /** +1 verre d'eau : affiché tout de suite, envoyé au téléphone (livré dès qu'il est joignable). */
    suspend fun addWater(): Boolean {
        val s = _state.value
        val ml = s?.glassMl ?: 250
        if (s != null) _state.value = s.copy(waterMl = s.waterMl + ml)
        val ev = JSONObject()
            .put("type", "water")
            .put("ml", ml)
            .put("date", today())
            .put("at", System.currentTimeMillis())
        return sendEvent("water", ev)
    }

    private suspend fun sendEvent(kind: String, json: JSONObject): Boolean = try {
        val req = PutDataMapRequest.create("/event/$kind/${UUID.randomUUID()}").apply {
            dataMap.putString("json", json.toString())
            dataMap.putLong("t", System.currentTimeMillis())
        }.asPutDataRequest().setUrgent()
        client.putDataItem(req).await()
        true
    } catch (_: Exception) {
        false
    }

    companion object {
        fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.FRANCE).format(Date())

        fun parse(json: String): WatchState? = try {
            val o = JSONObject(json)
            val water = o.optJSONObject("water") ?: JSONObject()
            val sessions = mutableListOf<WatchSession>()
            val arr = o.optJSONArray("sessions")
            if (arr != null) for (i in 0 until arr.length()) {
                val so = arr.getJSONObject(i)
                val exs = mutableListOf<WatchExercise>()
                val ea = so.optJSONArray("exercises")
                if (ea != null) for (j in 0 until ea.length()) {
                    val eo = ea.getJSONObject(j)
                    val sets = mutableListOf<WatchSet>()
                    val sa = eo.optJSONArray("sets")
                    if (sa != null) for (k in 0 until sa.length()) {
                        val st = sa.getJSONObject(k)
                        sets.add(
                            WatchSet(
                                reps = if (st.isNull("reps")) null else st.optInt("reps"),
                                kg = if (st.isNull("kg")) null else st.optDouble("kg"),
                                min = if (st.isNull("min")) null else st.optDouble("min"),
                            )
                        )
                    }
                    exs.add(WatchExercise(eo.optString("name"), sets))
                }
                sessions.add(WatchSession(so.optString("id"), so.optString("title"), exs))
            }
            WatchState(
                updatedAt = o.optLong("updatedAt"),
                date = o.optString("date"),
                steps = o.optInt("steps"),
                stepsGoal = o.optInt("stepsGoal", 8000),
                kcalLeft = o.optInt("kcalLeft"),
                waterMl = water.optInt("ml"),
                waterGoal = water.optInt("goal", 2000),
                glassMl = water.optInt("glass", 250),
                restSeconds = o.optInt("restSeconds", 90),
                sessions = sessions,
            )
        } catch (_: Exception) {
            null
        }
    }
}

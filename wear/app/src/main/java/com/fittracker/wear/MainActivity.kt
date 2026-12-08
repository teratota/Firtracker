package com.fittracker.wear

import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material.Button
import androidx.wear.compose.material.ButtonDefaults
import androidx.wear.compose.material.Chip
import androidx.wear.compose.material.ChipDefaults
import androidx.wear.compose.material.CircularProgressIndicator
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val Cyan = Color(0xFF19C3F0)
private val Green = Color(0xFF22C55E)
private val Water = Color(0xFF38BDF8)
private val Card = Color(0xFF1F242C)

class MainActivity : ComponentActivity() {
    private lateinit var repo: WatchRepo

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        repo = WatchRepo(applicationContext)
        setContent { App(repo) }
    }

    override fun onResume() {
        super.onResume()
        repo.start()
        lifecycleScope.launch { repo.refresh() }
    }

    override fun onPause() {
        repo.stop()
        super.onPause()
    }
}

@Composable
fun App(repo: WatchRepo) {
    val nav = rememberSwipeDismissableNavController()
    val state by repo.state.collectAsState()
    MaterialTheme {
        SwipeDismissableNavHost(navController = nav, startDestination = "home") {
            composable("home") { Home(repo, state, onTimer = { nav.navigate("timer") }, onSessions = { nav.navigate("sessions") }) }
            composable("timer") { RestTimer(state?.restSeconds ?: 90) }
            composable("sessions") { Sessions(state) { i -> nav.navigate("session/$i") } }
            composable("session/{i}") { back ->
                val i = back.arguments?.getString("i")?.toIntOrNull() ?: 0
                SessionDetail(state?.sessions?.getOrNull(i))
            }
        }
    }
}

private fun fmtL(ml: Int) = String.format(Locale.FRANCE, "%.1f", ml / 1000.0)
private fun fmtKg(kg: Double) = if (kg % 1.0 == 0.0) kg.toInt().toString() else String.format(Locale.FRANCE, "%.1f", kg)

@Composable
fun Home(repo: WatchRepo, state: WatchState?, onTimer: () -> Unit, onSessions: () -> Unit) {
    val listState = rememberScalingLazyListState()
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    val isToday = state?.date == WatchRepo.today()
    Scaffold(timeText = { TimeText() }, positionIndicator = { PositionIndicator(scalingLazyListState = listState) }) {
        ScalingLazyColumn(state = listState, modifier = Modifier.fillMaxSize()) {
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("FIT", color = Cyan, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Text("TRACKER", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            }
            if (state != null && isToday) {
                item {
                    Text(
                        "👟 ${"%,d".format(Locale.FRANCE, state.steps)} pas · 🍽️ ${state.kcalLeft} kcal",
                        fontSize = 12.sp,
                        color = Color(0xFFB0B8C4),
                        textAlign = TextAlign.Center,
                    )
                }
            }
            item {
                val ml = if (isToday) state?.waterMl ?: 0 else 0
                val goal = state?.waterGoal ?: 2000
                Chip(
                    onClick = {
                        scope.launch {
                            repo.addWater()
                            vibrate(ctx, 40)
                        }
                    },
                    label = { Text("💧 +1 verre (${state?.glassMl ?: 250} ml)") },
                    secondaryLabel = { Text("${fmtL(ml)} / ${fmtL(goal)} L") },
                    colors = ChipDefaults.chipColors(backgroundColor = Water.copy(alpha = 0.35f)),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            item {
                Chip(
                    onClick = onTimer,
                    label = { Text("⏱️ Minuteur de repos") },
                    secondaryLabel = { Text("${state?.restSeconds ?: 90} s par défaut") },
                    colors = ChipDefaults.secondaryChipColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            item {
                Chip(
                    onClick = onSessions,
                    label = { Text("🏋️ Séances") },
                    secondaryLabel = {
                        Text(
                            when {
                                state == null -> "En attente du téléphone"
                                state.sessions.isEmpty() -> "Aucune séance prête"
                                else -> state.sessions.first().title
                            },
                            maxLines = 1,
                        )
                    },
                    colors = ChipDefaults.secondaryChipColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            item {
                Text(
                    if (state == null) "Ouvre FitTracker sur le téléphone"
                    else "Synchro ${SimpleDateFormat("HH:mm", Locale.FRANCE).format(Date(state.updatedAt))}${if (isToday) "" else " (hier)"}",
                    fontSize = 11.sp,
                    color = Color(0xFF7D8793),
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 6.dp),
                )
            }
        }
    }
}

fun vibrate(ctx: Context, ms: Long, pattern: LongArray? = null) {
    val v: Vibrator? = if (Build.VERSION.SDK_INT >= 31) {
        (ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
    } else {
        @Suppress("DEPRECATION")
        ctx.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }
    if (v == null) return
    if (pattern != null) v.vibrate(VibrationEffect.createWaveform(pattern, -1))
    else v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
}

@Composable
fun RestTimer(defaultSeconds: Int) {
    val ctx = LocalContext.current
    var total by remember { mutableIntStateOf(0) }
    var left by remember { mutableIntStateOf(0) }
    var running by remember { mutableStateOf(false) }

    // Écran allumé pendant le décompte.
    val activity = ctx as? ComponentActivity
    DisposableEffect(running) {
        if (running) activity?.window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose { activity?.window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    }
    LaunchedEffect(running, total) {
        while (running && left > 0) {
            delay(1000)
            left -= 1
            if (left in 1..3) vibrate(ctx, 60)
        }
        if (running && left <= 0) {
            vibrate(ctx, 0, longArrayOf(0, 400, 200, 400, 200, 600))
            running = false
        }
    }
    val start = { s: Int ->
        total = s
        left = s
        running = true
    }

    Scaffold(timeText = { TimeText() }) {
        if (running || (total > 0 && left == 0)) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(
                    progress = if (total > 0) left / total.toFloat() else 0f,
                    modifier = Modifier.fillMaxSize().padding(4.dp),
                    startAngle = 290f,
                    endAngle = 250f,
                    strokeWidth = 8.dp,
                    indicatorColor = if (left == 0) Green else Cyan,
                )
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        if (left == 0) "Go ! 💪" else "${left / 60}:${(left % 60).toString().padStart(2, '0')}",
                        fontSize = if (left == 0) 30.sp else 44.sp,
                        fontWeight = FontWeight.Bold,
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                left += 15
                                total += 15
                                running = true
                            },
                            colors = ButtonDefaults.secondaryButtonColors(),
                            modifier = Modifier.size(ButtonDefaults.SmallButtonSize),
                        ) { Text("+15") }
                        Button(
                            onClick = {
                                running = false
                                total = 0
                                left = 0
                            },
                            colors = ButtonDefaults.buttonColors(backgroundColor = Color(0xFFEF4444)),
                            modifier = Modifier.size(ButtonDefaults.SmallButtonSize),
                        ) { Text(if (left == 0) "OK" else "Stop") }
                    }
                }
            }
        } else {
            val presets = listOf(defaultSeconds, 60, 90, 120, 180).distinct()
            val listState = rememberScalingLazyListState()
            ScalingLazyColumn(state = listState, modifier = Modifier.fillMaxSize()) {
                item { Text("Repos", fontWeight = FontWeight.Bold) }
                items(presets) { s ->
                    Chip(
                        onClick = { start(s) },
                        label = { Text(if (s >= 60 && s % 60 == 0) "${s / 60} min" else if (s > 60) "${s / 60} min ${s % 60}" else "$s s") },
                        secondaryLabel = { if (s == defaultSeconds) Text("Ton réglage") },
                        colors = ChipDefaults.chipColors(backgroundColor = Card),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@Composable
fun Sessions(state: WatchState?, onOpen: (Int) -> Unit) {
    val listState = rememberScalingLazyListState()
    Scaffold(timeText = { TimeText() }, positionIndicator = { PositionIndicator(scalingLazyListState = listState) }) {
        ScalingLazyColumn(state = listState, modifier = Modifier.fillMaxSize()) {
            item { Text("Séances", fontWeight = FontWeight.Bold) }
            val list = state?.sessions.orEmpty()
            if (list.isEmpty()) {
                item {
                    Text(
                        "Prépare une séance ou une routine dans FitTracker sur le téléphone.",
                        fontSize = 12.sp,
                        textAlign = TextAlign.Center,
                    )
                }
            }
            items(list.size) { i ->
                val s = list[i]
                Chip(
                    onClick = { onOpen(i) },
                    label = { Text(s.title, maxLines = 2) },
                    secondaryLabel = { Text(if (s.id == "draft") "En préparation" else "${s.exercises.size} exercices") },
                    colors = if (s.id == "draft") ChipDefaults.primaryChipColors() else ChipDefaults.secondaryChipColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
fun SessionDetail(session: WatchSession?) {
    val listState = rememberScalingLazyListState()
    Scaffold(timeText = { TimeText() }, positionIndicator = { PositionIndicator(scalingLazyListState = listState) }) {
        ScalingLazyColumn(state = listState, modifier = Modifier.fillMaxSize()) {
            item { Text(session?.title ?: "Séance", fontWeight = FontWeight.Bold, textAlign = TextAlign.Center) }
            session?.exercises?.let { exs ->
                items(exs.size) { i ->
                    val e = exs[i]
                    val first = e.sets.firstOrNull()
                    val scheme = buildString {
                        append("${e.sets.size} × ")
                        when {
                            first?.min != null -> append("${fmtKg(first.min)} min")
                            first?.reps != null -> append("${first.reps}")
                            else -> append("—")
                        }
                        first?.kg?.let { append(" · ${fmtKg(it)} kg") }
                    }
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .padding(vertical = 2.dp),
                    ) {
                        Text("${i + 1}. ${e.name}", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                        Text(scheme, color = Cyan, fontSize = 13.sp)
                    }
                }
            }
        }
    }
}

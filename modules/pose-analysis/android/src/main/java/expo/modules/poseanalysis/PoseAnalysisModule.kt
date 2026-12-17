package expo.modules.poseanalysis

import android.graphics.Bitmap
import android.graphics.Matrix
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.pose.PoseDetection
import com.google.mlkit.vision.pose.accurate.AccuratePoseDetectorOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Analyse de mouvement sur l'appareil (hors-ligne) : extrait les images d'une vidéo à cadence fixe,
 * les enregistre en JPEG (pour la relecture image par image) et détecte les 33 points du corps
 * avec ML Kit Pose Detection (mode flux : le suivi d'une image à l'autre stabilise les points).
 * Toute l'interprétation (répétitions, angles, vitesse, score) est faite côté JavaScript.
 */
class PoseAnalysisModule : Module() {
  private val cancelled = AtomicBoolean(false)

  override fun definition() = ModuleDefinition {
    Name("PoseAnalysis")
    Events("onProgress")

    // Caméra en direct avec détection de pose (séance guidée, analyse en temps réel).
    View(PoseCameraView::class) {
      Events("onPose", "onReady", "onMountError")
      Prop("facing") { view: PoseCameraView, facing: String? ->
        view.front = facing != "back"
      }
      Prop("fast") { view: PoseCameraView, fast: Boolean? ->
        view.fast = fast ?: false
      }
      Prop("active") { view: PoseCameraView, active: Boolean? ->
        view.active = active ?: true
      }
      OnViewDestroys { view: PoseCameraView ->
        view.release()
      }
    }

    Function("cancel") { ->
      cancelled.set(true)
    }

    AsyncFunction("analyzeVideo") { uriString: String, options: Map<String, Any?>, promise: Promise ->
      cancelled.set(false)
      Thread {
        try {
          promise.resolve(run(uriString, options))
        } catch (e: CodedException) {
          promise.reject(e)
        } catch (e: Throwable) {
          promise.reject(CodedException("POSE_ERROR", e.message ?: "Erreur d'analyse", e))
        }
      }.start()
    }
  }

  private fun num(options: Map<String, Any?>, key: String, def: Double): Double =
    (options[key] as? Number)?.toDouble() ?: def

  private fun run(uriString: String, options: Map<String, Any?>): Map<String, Any> {
    val context = appContext.reactContext ?: throw CodedException("NO_CONTEXT", "Contexte Android indisponible", null)
    val fps = num(options, "fps", 10.0).coerceIn(2.0, 30.0)
    val maxSide = num(options, "maxSide", 640.0).toInt().coerceIn(240, 1280)
    val maxDurationMs = num(options, "maxDurationMs", 60000.0).toLong()
    val outDir = File(context.cacheDir, "formcheck/" + System.currentTimeMillis())
    outDir.mkdirs()
    // Les analyses précédentes ne servent plus : on ne garde que la dernière.
    outDir.parentFile?.listFiles()?.forEach { if (it != outDir) it.deleteRecursively() }

    val retriever = MediaMetadataRetriever()
    val detector = PoseDetection.getClient(
      AccuratePoseDetectorOptions.Builder().setDetectorMode(AccuratePoseDetectorOptions.STREAM_MODE).build()
    )
    try {
      if (uriString.startsWith("content://") || uriString.startsWith("file://")) {
        retriever.setDataSource(context, Uri.parse(uriString))
      } else {
        retriever.setDataSource(uriString)
      }
      val durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
        ?: throw CodedException("NO_DURATION", "Vidéo illisible", null)
      val rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
      val rawW = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
      val rawH = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
      val portraitExpected = if (rotation % 180 != 0) rawW > rawH else rawH > rawW

      val endMs = minOf(durationMs, maxDurationMs)
      val stepUs = (1_000_000.0 / fps)
      val total = max(1, ((endMs * 1000) / stepUs).toInt())
      val frames = ArrayList<Map<String, Any>>(total)
      var width = 0
      var height = 0

      for (i in 0 until total) {
        if (cancelled.get()) throw CodedException("CANCELLED", "Analyse annulée", null)
        val tUs = (i * stepUs).toLong()
        var bmp: Bitmap? = if (Build.VERSION.SDK_INT >= 27) {
          retriever.getScaledFrameAtTime(tUs, MediaMetadataRetriever.OPTION_CLOSEST, maxSide, maxSide)
        } else {
          retriever.getFrameAtTime(tUs, MediaMetadataRetriever.OPTION_CLOSEST)?.let { scale(it, maxSide) }
        }
        if (bmp == null) continue
        // Selon les versions d'Android, l'image extraite n'est pas toujours tournée comme à l'écran.
        if (rotation != 0 && rawW != rawH && (bmp.height > bmp.width) != portraitExpected) {
          val m = Matrix().apply { postRotate(rotation.toFloat()) }
          bmp = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
        }
        val frame = bmp!!
        width = frame.width
        height = frame.height

        val file = File(outDir, "f_%04d.jpg".format(i))
        FileOutputStream(file).use { frame.compress(Bitmap.CompressFormat.JPEG, 82, it) }

        val pose = Tasks.await(detector.process(InputImage.fromBitmap(frame, 0)))
        val lms = pose.allPoseLandmarks
        val points = ArrayList<Double>(33 * 4)
        if (lms.size >= 33) {
          val sorted = lms.sortedBy { it.landmarkType }
          for (lm in sorted.take(33)) {
            val p = lm.position3D
            points.add(round1(p.x))
            points.add(round1(p.y))
            points.add(round1(p.z))
            points.add((lm.inFrameLikelihood * 100).roundToInt() / 100.0)
          }
        }
        frames.add(
          mapOf(
            "t" to (tUs / 1000.0),
            "uri" to Uri.fromFile(file).toString(),
            "points" to points
          )
        )
        frame.recycle()
        sendEvent("onProgress", mapOf("done" to (i + 1), "total" to total))
      }
      if (frames.isEmpty()) throw CodedException("NO_FRAMES", "Aucune image n'a pu être lue dans cette vidéo", null)
      return mapOf(
        "width" to width,
        "height" to height,
        "durationMs" to endMs.toDouble(),
        "fps" to fps,
        "frames" to frames
      )
    } finally {
      try { retriever.release() } catch (_: Throwable) {}
      try { detector.close() } catch (_: Throwable) {}
    }
  }

  private fun round1(v: Float): Double = (v * 10).roundToInt() / 10.0

  private fun scale(b: Bitmap, maxSide: Int): Bitmap {
    val s = maxSide.toFloat() / max(b.width, b.height)
    if (s >= 1f) return b
    return Bitmap.createScaledBitmap(b, (b.width * s).roundToInt(), (b.height * s).roundToInt(), true)
  }
}

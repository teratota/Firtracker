package expo.modules.poseanalysis

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.SystemClock
import android.util.Log
import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.pose.PoseDetection
import com.google.mlkit.vision.pose.PoseDetector
import com.google.mlkit.vision.pose.accurate.AccuratePoseDetectorOptions
import com.google.mlkit.vision.pose.defaults.PoseDetectorOptions
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.roundToInt

/**
 * Caméra en direct avec détection de pose (ML Kit, hors-ligne) : aperçu plein cadre (FIT_CENTER)
 * et, pour chaque image analysée, les 33 points du corps dans le repère de l'image affichée
 * (déjà retournée et, pour la caméra frontale, en miroir comme l'aperçu).
 * L'interprétation (répétitions, contrôles, conseils) est faite côté JavaScript.
 */
@SuppressLint("ViewConstructor")
class PoseCameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onPose by EventDispatcher()
  private val onReady by EventDispatcher()
  private val onMountError by EventDispatcher()

  private val previewView = PreviewView(context).apply {
    scaleType = PreviewView.ScaleType.FIT_CENTER
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
  }
  private var executor: ExecutorService? = null
  private var detector: PoseDetector? = null
  private var provider: ProcessCameraProvider? = null
  private var preview: Preview? = null
  private var analysis: ImageAnalysis? = null
  private val busy = AtomicBoolean(false)
  private var startedAt = 0L
  private var bound = false
  private var released = false

  var front = true
    set(value) {
      if (field != value) {
        field = value
        if (bound) bindCamera()
      }
    }
  /**
   * Mode rapide (combat réel) : modèle ML Kit « base », plus léger (~30 images/s sur un téléphone
   * récent) et image analysée plus petite, au prix d'un peu de précision.
   */
  var fast = false
    set(value) {
      if (field != value) {
        field = value
        try { detector?.close() } catch (_: Throwable) {}
        detector = null
        if (bound) bindCamera()
      }
    }
  var active = true
    set(value) {
      if (field != value) {
        field = value
        if (value) bindCamera() else unbindCamera()
      }
    }

  init {
    addView(previewView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (active && !bound) bindCamera()
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    unbindCamera()
  }

  // React Native ne fait pas la mise en page des vues Android enfants (PreviewView) : ExpoView s'en charge.
  override val shouldUseAndroidLayout = true

  private fun bindCamera() {
    if (released) return
    val owner = appContext.currentActivity as? LifecycleOwner
    if (owner == null) {
      onMountError(mapOf("message" to "Activité indisponible"))
      return
    }
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      try {
        if (released || !active) return@addListener
        val cameraProvider = future.get()
        provider = cameraProvider
        if (executor == null) executor = Executors.newSingleThreadExecutor()
        if (detector == null) {
          detector = if (fast) {
            PoseDetection.getClient(
              PoseDetectorOptions.Builder().setDetectorMode(PoseDetectorOptions.STREAM_MODE).build()
            )
          } else {
            PoseDetection.getClient(
              AccuratePoseDetectorOptions.Builder().setDetectorMode(AccuratePoseDetectorOptions.STREAM_MODE).build()
            )
          }
        }
        preview?.let { cameraProvider.unbind(it) }
        analysis?.let { cameraProvider.unbind(it) }

        val newPreview = Preview.Builder().build().also { it.setSurfaceProvider(previewView.surfaceProvider) }
        val newAnalysis = ImageAnalysis.Builder()
          .setResolutionSelector(
            ResolutionSelector.Builder()
              .setResolutionStrategy(
                ResolutionStrategy(if (fast) Size(640, 480) else Size(1280, 720), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER)
              )
              .build()
          )
          .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
          .build()
        newAnalysis.setAnalyzer(executor!!) { proxy -> analyze(proxy) }
        val selector = if (front) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
        cameraProvider.bindToLifecycle(owner, selector, newPreview, newAnalysis)
        preview = newPreview
        analysis = newAnalysis
        bound = true
        startedAt = SystemClock.elapsedRealtime()
        onReady(mapOf("front" to front))
      } catch (e: Throwable) {
        Log.e("PoseCameraView", "Caméra indisponible", e)
        onMountError(mapOf("message" to (e.message ?: "Caméra indisponible")))
      }
    }, ContextCompat.getMainExecutor(context))
  }

  private fun unbindCamera() {
    bound = false
    val p = provider ?: return
    try {
      analysis?.clearAnalyzer()
      preview?.let { p.unbind(it) }
      analysis?.let { p.unbind(it) }
    } catch (_: Throwable) {}
    preview = null
    analysis = null
  }

  fun release() {
    released = true
    unbindCamera()
    try { detector?.close() } catch (_: Throwable) {}
    detector = null
    executor?.shutdown()
    executor = null
  }

  private fun analyze(proxy: ImageProxy) {
    val det = detector
    if (det == null || !busy.compareAndSet(false, true)) {
      proxy.close()
      return
    }
    val t0 = SystemClock.elapsedRealtime()
    val t = (t0 - startedAt).toDouble()
    val rotation = proxy.imageInfo.rotationDegrees
    val mirror = front
    var bmp: Bitmap
    try {
      bmp = proxy.toBitmap()
    } catch (e: Throwable) {
      busy.set(false)
      proxy.close()
      return
    }
    proxy.close()
    // Image droite. La détection se fait sur l'image non inversée (sinon ML Kit confond gauche et
    // droite) ; pour la caméra frontale, seules les abscisses sont ensuite inversées, comme l'aperçu.
    if (rotation != 0) {
      val m = Matrix()
      m.postRotate(rotation.toFloat())
      val rotated = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
      if (rotated != bmp) bmp.recycle()
      bmp = rotated
    }
    val w = bmp.width
    val h = bmp.height
    det.process(InputImage.fromBitmap(bmp, 0))
      .addOnSuccessListener { pose ->
        val lms = pose.allPoseLandmarks
        val points = ArrayList<Double>(33 * 4)
        if (lms.size >= 33) {
          for (lm in lms.sortedBy { it.landmarkType }.take(33)) {
            val p = lm.position3D
            val x = if (mirror) w - p.x else p.x
            points.add((x * 10).roundToInt() / 10.0)
            points.add((p.y * 10).roundToInt() / 10.0)
            points.add((p.z * 10).roundToInt() / 10.0)
            points.add((lm.inFrameLikelihood * 100).roundToInt() / 100.0)
          }
        }
        // Durée image → points (conversion + détection), pour mesurer le délai en mode combat.
        val proc = (SystemClock.elapsedRealtime() - t0).toDouble()
        post { onPose(mapOf("t" to t, "width" to w, "height" to h, "points" to points, "proc" to proc)) }
      }
      .addOnCompleteListener {
        bmp.recycle()
        busy.set(false)
      }
  }
}

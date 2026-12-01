package expo.modules.labelocr

import android.graphics.Rect
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * OCR sur l'appareil (ML Kit, hors-ligne) : renvoie chaque mot reconnu avec sa position,
 * pour pouvoir reconstituer les lignes d'un tableau nutritionnel côté JavaScript.
 */
class LabelOcrModule : Module() {
  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  private fun box(r: Rect?): Map<String, Int> =
    if (r == null) mapOf("left" to 0, "top" to 0, "right" to 0, "bottom" to 0)
    else mapOf("left" to r.left, "top" to r.top, "right" to r.right, "bottom" to r.bottom)

  override fun definition() = ModuleDefinition {
    Name("LabelOcr")

    AsyncFunction("recognize") { uriString: String, promise: Promise ->
      try {
        val context = appContext.reactContext ?: throw Exception("Contexte Android indisponible")
        val uri = when {
          uriString.startsWith("content://") || uriString.startsWith("file://") -> Uri.parse(uriString)
          else -> Uri.fromFile(File(uriString))
        }
        val image = InputImage.fromFilePath(context, uri)
        recognizer.process(image)
          .addOnSuccessListener { result ->
            val words = mutableListOf<Map<String, Any>>()
            val lines = mutableListOf<Map<String, Any>>()
            val angles = mutableListOf<Float>()
            for (block in result.textBlocks) {
              for (line in block.lines) {
                lines.add(mapOf("text" to line.text, "angle" to line.angle) + box(line.boundingBox))
                if (line.elements.size >= 2) angles.add(line.angle)
                for (el in line.elements) {
                  words.add(mapOf("text" to el.text) + box(el.boundingBox))
                }
              }
            }
            promise.resolve(
              mapOf(
                "text" to result.text,
                "width" to image.width,
                "height" to image.height,
                "angle" to (if (angles.isEmpty()) 0f else angles.sorted()[angles.size / 2]),
                "lines" to lines,
                "words" to words
              )
            )
          }
          .addOnFailureListener { e -> promise.reject(CodedException("OCR_FAILED", e.message ?: "Échec OCR", e)) }
      } catch (e: Exception) {
        promise.reject(CodedException("OCR_ERROR", e.message ?: "Erreur OCR", e))
      }
    }
  }
}

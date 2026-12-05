package de.tutao.tutanota.pulse

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import de.tutao.tutanota.R
import de.tutao.tutashared.ipc.MobileSystemFacade
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume

/**
 * Pulse for Tuta is an unofficial client: before a link to one of Tuta's websites opens, the user is told that the app
 * links to Tuta like the official one does, but isn't made by Tuta.
 */
object TutaLinkNotice {
	private val TUTA_DOMAINS = listOf("tuta.com", "tutanota.com", "tutanota.de", "tuta.io", "tutao.de")
	private val PULSE_EMBER = 0xFFB4245C.toInt()

	fun isTutaLink(url: String): Boolean {
		val uri = Uri.parse(url)
		if (uri.scheme != "https" && uri.scheme != "http") return false
		val host = uri.host?.lowercase() ?: return false
		return TUTA_DOMAINS.any { host == it || host.endsWith(".$it") }
	}

	/**
	 * For links the WebView would open externally.
	 * @return true if it was a Tuta link, which is then opened after the user confirmed
	 */
	fun interceptTutaLink(activity: Activity, url: String): Boolean {
		if (!isTutaLink(url)) return false
		show(activity, url) { confirmed ->
			if (confirmed) {
				try {
					activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
				} catch (e: ActivityNotFoundException) {
					Toast.makeText(activity, "Could not open link: $url", Toast.LENGTH_SHORT).show()
				}
			}
		}
		return true
	}

	/** Asks before [MobileSystemFacade.openLink] opens a Tuta link. */
	fun wrap(activity: Activity, facade: MobileSystemFacade): MobileSystemFacade = object : MobileSystemFacade by facade {
		override suspend fun openLink(uri: String): Boolean {
			if (isTutaLink(uri) && !confirm(activity, uri)) {
				// the user decided against it, which is not an error
				return true
			}
			return facade.openLink(uri)
		}
	}

	private suspend fun confirm(activity: Activity, url: String): Boolean = withContext(Dispatchers.Main) {
		suspendCancellableCoroutine { continuation -> show(activity, url) { continuation.resume(it) } }
	}

	private fun show(activity: Activity, url: String, onResult: (Boolean) -> Unit) {
		activity.runOnUiThread {
			var answered = false
			val answer = { confirmed: Boolean ->
				if (!answered) {
					answered = true
					onResult(confirmed)
				}
			}
			AlertDialog.Builder(activity)
				.setTitle(R.string.pulse_tuta_link_title)
				.setMessage(activity.getString(R.string.pulse_tuta_link_message, Uri.parse(url).host))
				.setPositiveButton(R.string.pulse_tuta_link_open) { _, _ -> answer(true) }
				.setNegativeButton(android.R.string.cancel) { _, _ -> answer(false) }
				.setOnDismissListener { answer(false) }
				.show()
				.apply {
					getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(PULSE_EMBER)
					getButton(AlertDialog.BUTTON_NEGATIVE).setTextColor(PULSE_EMBER)
				}
		}
	}
}

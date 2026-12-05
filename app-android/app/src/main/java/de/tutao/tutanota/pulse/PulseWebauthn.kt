package de.tutao.tutanota.pulse

import android.content.Intent
import android.net.Uri

/**
 * Security keys are checked on Tuta's website (app.tuta.com) in a browser tab, which then hands the result back to the
 * app. The website only accepts callbacks to Tuta's own package names, so the package-bound intent callback can't
 * reach Pulse. Pulse asks for the plain `tutanota://{result}` callback instead, which the website also accepts, and
 * turns the result back into the intent the app already handles.
 */
object PulseWebauthn {
	private const val CALLBACK = "tutanota://{result}"

	/** Every result is base64 of a JSON object starting with `{"type":"`; the manifest filters on this prefix too. */
	private const val RESULT_PREFIX = "tutanota://eyJ0eXBlIjoi"

	/** Replaces the callback in the URL that opens the security key page. */
	fun withPulseCallback(uri: Uri): Uri {
		if (uri.getQueryParameter("cbUrl") == null) return uri
		val builder = uri.buildUpon().clearQuery()
		for (name in uri.queryParameterNames) {
			for (value in uri.getQueryParameters(name)) {
				builder.appendQueryParameter(name, if (name == "cbUrl") CALLBACK else value)
			}
		}
		return builder.build()
	}

	/** Rewrites a `tutanota://<result>` callback into the `tutanota://webauthn` intent with a "result" extra. */
	fun normalizeResultIntent(intent: Intent) {
		val data = intent.dataString ?: return
		if (!data.startsWith(RESULT_PREFIX)) return
		val result = Uri.decode(data.removePrefix("tutanota://"))
		intent.data = Uri.parse("tutanota://webauthn")
		intent.putExtra("result", result)
	}
}

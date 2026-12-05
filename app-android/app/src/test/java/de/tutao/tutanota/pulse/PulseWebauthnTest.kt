package de.tutao.tutanota.pulse

import android.content.Intent
import android.net.Uri
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class PulseWebauthnTest {
	@Test
	fun replacesOnlyTheCallback() {
		val original = Uri.parse("https://app.tuta.com/webauthnmobile").buildUpon()
			.appendQueryParameter("action", "sign")
			.appendQueryParameter("cbUrl", "intent://webauthn/#Intent;scheme=tutanota;package=io.github.jamescullum.pulsefortuta;S.result={result};end")
			.appendQueryParameter("challenge", "{\"challenge\":{\"data\":[1,2]},\"domain\":\"https://app.tuta.com\"}")
			.build()
		val rewritten = PulseWebauthn.withPulseCallback(original)
		assertEquals("tutanota://{result}", rewritten.getQueryParameter("cbUrl"))
		assertEquals("sign", rewritten.getQueryParameter("action"))
		assertEquals(original.getQueryParameter("challenge"), rewritten.getQueryParameter("challenge"))
		assertEquals(original.path, rewritten.path)
		assertEquals(listOf("action", "cbUrl", "challenge"), rewritten.queryParameterNames.toList())
	}

	@Test
	fun turnsTheCallbackIntoTheWebauthnIntent() {
		val result = "eyJ0eXBlIjoic3VjY2VzcyJ9+/a=="
		val intent = Intent(Intent.ACTION_VIEW, Uri.parse("tutanota://$result"))
		PulseWebauthn.normalizeResultIntent(intent)
		assertEquals("webauthn", intent.data?.host)
		assertEquals("tutanota", intent.data?.scheme)
		assertEquals(result, intent.getStringExtra("result"))
	}

	@Test
	fun leavesOtherIntentsAlone() {
		val intent = Intent(Intent.ACTION_VIEW, Uri.parse("tutanota://app"))
		PulseWebauthn.normalizeResultIntent(intent)
		assertEquals("tutanota://app", intent.dataString)
		assertNull(intent.getStringExtra("result"))
	}
}

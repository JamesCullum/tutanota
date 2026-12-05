package de.tutao.tutanota.pulse

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class TutaLinkNoticeTest {
	@Test
	fun recognizesTutaWebsites() {
		assertTrue(TutaLinkNotice.isTutaLink("https://tuta.com/support"))
		assertTrue(TutaLinkNotice.isTutaLink("https://app.tuta.com/signup"))
		assertTrue(TutaLinkNotice.isTutaLink("http://TUTANOTA.COM/faq"))
		assertTrue(TutaLinkNotice.isTutaLink("https://mail.tutanota.de"))
	}

	@Test
	fun ignoresOtherLinks() {
		assertFalse(TutaLinkNotice.isTutaLink("https://example.com/?ref=tuta.com"))
		assertFalse(TutaLinkNotice.isTutaLink("https://nottuta.com"))
		assertFalse(TutaLinkNotice.isTutaLink("https://tuta.com.evil.example"))
		assertFalse(TutaLinkNotice.isTutaLink("mailto:hello@tutao.de"))
		assertFalse(TutaLinkNotice.isTutaLink("https://github.com/JamesCullum/tutanota"))
	}
}

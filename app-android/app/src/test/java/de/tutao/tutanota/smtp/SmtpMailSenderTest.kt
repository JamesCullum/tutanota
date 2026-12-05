package de.tutao.tutanota.smtp

import android.util.Base64
import androidx.test.core.app.ApplicationProvider
import jakarta.mail.Session
import jakarta.mail.internet.MimeMessage
import jakarta.mail.internet.MimeMultipart
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.ConscryptMode
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.PrintWriter
import java.net.ServerSocket
import java.util.Properties
import kotlin.concurrent.thread

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
@ConscryptMode(ConscryptMode.Mode.OFF)
class SmtpMailSenderTest {
	private lateinit var server: FakeSmtpServer
	private lateinit var sender: SmtpMailSender
	private lateinit var account: SmtpAccount

	@Before
	fun setUp() {
		server = FakeSmtpServer()
		// the fake server speaks plain SMTP, the production settings require TLS
		sender = SmtpMailSender(
			ApplicationProvider.getApplicationContext(),
			mapOf("mail.smtp.starttls.enable" to "false", "mail.smtp.starttls.required" to "false"),
		)
		account = SmtpAccount("id", "me@web.de", "Jörg Müller", "127.0.0.1", server.port, SmtpSecurity.STARTTLS, "me@web.de")
	}

	@After
	fun tearDown() {
		server.close()
	}

	private fun mail(attachments: List<SmtpAttachment> = emptyList(), html: String? = "<p>Hallo <b>Welt</b></p>") = SmtpMail(
		accountId = "id",
		to = listOf(SmtpAddress("to@example.com", "Änne")),
		cc = listOf(SmtpAddress("cc@example.com")),
		bcc = listOf(SmtpAddress("me@tuta.com")),
		subject = "Grüße",
		html = html,
		text = "Hallo Welt",
		inReplyTo = "abc@example.com",
		attachments = attachments,
	)

	private fun received(): MimeMessage {
		val data = server.received.single()
		return MimeMessage(Session.getInstance(Properties()), data.data.byteInputStream())
	}

	@Test
	fun sendsWithSmtpSenderAndHiddenBcc() = runTest {
		sender.send(account, "secret", mail())

		val transaction = server.received.single()
		assertEquals("<me@web.de>", transaction.mailFrom)
		assertEquals(listOf("<to@example.com>", "<cc@example.com>", "<me@tuta.com>"), transaction.recipients)
		assertEquals("me@web.de\u0000me@web.de\u0000secret", String(Base64.decode(transaction.authPlain, Base64.DEFAULT)))

		val message = received()
		assertEquals("Jörg Müller <me@web.de>", message.from.single().toString().let { jakarta.mail.internet.MimeUtility.decodeText(it) })
		assertEquals("Grüße", message.subject)
		assertNull("BCC must not be visible", message.getHeader("Bcc"))
		assertEquals("<abc@example.com>", message.getHeader("In-Reply-To").single())
		assertTrue(message.messageID.endsWith("@web.de>"))

		val alternative = message.content as MimeMultipart
		assertTrue(alternative.contentType.startsWith("multipart/alternative"))
		assertEquals("Hallo Welt", alternative.getBodyPart(0).content)
		assertEquals("<p>Hallo <b>Welt</b></p>", alternative.getBodyPart(1).content)
	}

	@Test
	fun sendsPlainTextOnly() = runTest {
		sender.send(account, "secret", mail(html = null))

		val message = received()
		assertTrue(message.contentType.startsWith("text/plain"))
		assertEquals("Hallo Welt", (message.content as String).trim())
	}

	@Test
	fun sendsAttachmentsAndInlineImages() = runTest {
		val image = SmtpAttachment("bild.png", "image/png", cid = "img1", inline = true, data = Base64.encodeToString(byteArrayOf(1, 2, 3), Base64.NO_WRAP))
		val file = SmtpAttachment("Bericht ä.pdf", "application/pdf", data = Base64.encodeToString(byteArrayOf(4, 5), Base64.NO_WRAP))
		sender.send(account, "secret", mail(listOf(image, file), html = "<img src=\"cid:img1\">"))

		val mixed = received().content as MimeMultipart
		assertTrue(mixed.contentType.startsWith("multipart/mixed"))
		val alternative = mixed.getBodyPart(0).content as MimeMultipart
		val related = alternative.getBodyPart(1).content as MimeMultipart
		assertTrue(related.contentType.startsWith("multipart/related"))
		assertEquals("<img1>", (related.getBodyPart(1) as jakarta.mail.internet.MimeBodyPart).contentID)
		assertEquals("Bericht ä.pdf", mixed.getBodyPart(1).fileName)
		assertEquals(listOf<Byte>(4, 5), mixed.getBodyPart(1).inputStream.readBytes().toList())
	}

	@Test
	fun reportsFailedLogin() = runTest {
		server.rejectAuth = true
		try {
			sender.test(account, "wrong")
			fail("expected an exception")
		} catch (e: SmtpException) {
			assertTrue(e.message!!.startsWith("smtp:auth:"))
		}
	}

	@Test
	fun reportsUnreachableServer() = runTest {
		server.close()
		try {
			sender.test(account, "secret")
			fail("expected an exception")
		} catch (e: SmtpException) {
			assertTrue(e.message, e.message!!.startsWith("smtp:connect:"))
		}
	}
}

/** Just enough SMTP to accept one mail at a time. */
private class FakeSmtpServer : AutoCloseable {
	class Transaction(val authPlain: String?, val mailFrom: String, val recipients: List<String>, val data: String)

	private val socket = ServerSocket(0)
	val port: Int = socket.localPort
	val received = mutableListOf<Transaction>()

	@Volatile
	var rejectAuth = false

	init {
		thread(isDaemon = true) {
			while (!socket.isClosed) {
				val client = try {
					socket.accept()
				} catch (e: Exception) {
					return@thread
				}
				client.use { handle(BufferedReader(InputStreamReader(it.getInputStream())), PrintWriter(it.getOutputStream(), true)) }
			}
		}
	}

	private fun handle(input: BufferedReader, output: PrintWriter) {
		fun reply(line: String) = output.print("$line\r\n").also { output.flush() }
		reply("220 fake ESMTP")
		var auth: String? = null
		var from = ""
		val recipients = mutableListOf<String>()
		while (true) {
			val line = input.readLine() ?: return
			val command = line.uppercase()
			when {
				command.startsWith("EHLO") -> {
					reply("250-fake")
					reply("250 AUTH PLAIN")
				}

				command.startsWith("AUTH PLAIN") -> {
					val credentials = line.substringAfter("AUTH PLAIN").trim().ifEmpty {
						reply("334 ")
						input.readLine()
					}
					if (rejectAuth) {
						reply("535 5.7.8 Authentication credentials invalid")
					} else {
						auth = credentials
						reply("235 2.7.0 Authentication successful")
					}
				}

				command.startsWith("MAIL FROM:") -> {
					from = line.substringAfter(":").substringBefore(" ").trim()
					reply("250 OK")
				}

				command.startsWith("RCPT TO:") -> {
					recipients.add(line.substringAfter(":").trim())
					reply("250 OK")
				}

				command == "DATA" -> {
					reply("354 go ahead")
					val data = StringBuilder()
					while (true) {
						val dataLine = input.readLine() ?: return
						if (dataLine == ".") break
						data.append(dataLine.removePrefix(".")).append("\r\n")
					}
					synchronized(received) { received.add(Transaction(auth, from, recipients.toList(), data.toString())) }
					reply("250 OK queued")
				}

				command == "QUIT" -> {
					reply("221 bye")
					return
				}

				else -> reply("250 OK")
			}
		}
	}

	override fun close() = socket.close()
}

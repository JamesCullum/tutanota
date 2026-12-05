package de.tutao.tutanota.smtp

import android.content.Context
import android.util.Base64
import androidx.core.net.toUri
import jakarta.activation.DataHandler
import jakarta.mail.AuthenticationFailedException
import jakarta.mail.Message
import jakarta.mail.MessagingException
import jakarta.mail.SendFailedException
import jakarta.mail.Session
import jakarta.mail.Transport
import jakarta.mail.internet.InternetAddress
import jakarta.mail.internet.MimeBodyPart
import jakarta.mail.internet.MimeMessage
import jakarta.mail.internet.MimeMultipart
import jakarta.mail.util.ByteArrayDataSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.net.UnknownHostException
import java.util.Date
import java.util.Properties
import javax.net.ssl.SSLException

/** Builds a MIME message and sends it through the user's SMTP server. */
class SmtpMailSender(
	private val context: Context,
	/** applied last, for tests */
	private val propertyOverrides: Map<String, String> = emptyMap(),
) {

	/** Connects and authenticates without sending anything. */
	suspend fun test(account: SmtpAccount, password: String) = withContext(Dispatchers.IO) {
		mapErrors {
			val transport = createSession(account).getTransport("smtp")
			try {
				transport.connect(account.host, account.port, account.username, password)
			} finally {
				transport.close()
			}
		}
	}

	suspend fun send(account: SmtpAccount, password: String, mail: SmtpMail) = withContext(Dispatchers.IO) {
		mapErrors {
			val session = createSession(account)
			val message = buildMessage(session, account, mail)
			val transport = session.getTransport("smtp")
			try {
				transport.connect(account.host, account.port, account.username, password)
				transport.sendMessage(message, message.allRecipients)
			} finally {
				transport.close()
			}
		}
	}

	private fun createSession(account: SmtpAccount): Session {
		val props = Properties()
		props["mail.smtp.host"] = account.host
		props["mail.smtp.port"] = account.port.toString()
		props["mail.smtp.auth"] = "true"
		when (account.security) {
			SmtpSecurity.SSL -> props["mail.smtp.ssl.enable"] = "true"
			SmtpSecurity.STARTTLS -> {
				props["mail.smtp.starttls.enable"] = "true"
				props["mail.smtp.starttls.required"] = "true"
			}
		}
		props["mail.smtp.ssl.checkserveridentity"] = "true"
		props["mail.smtp.connectiontimeout"] = TIMEOUT_MS
		props["mail.smtp.timeout"] = TIMEOUT_MS
		props["mail.smtp.writetimeout"] = TIMEOUT_MS
		// the device has no meaningful host name, announce an address literal like other mail apps do
		props["mail.smtp.localhost"] = "[127.0.0.1]"
		// used for the domain part of the Message-ID
		props["mail.from"] = account.address
		props.putAll(propertyOverrides)
		return Session.getInstance(props)
	}

	private fun buildMessage(session: Session, account: SmtpAccount, mail: SmtpMail): MimeMessage {
		val message = MimeMessage(session)
		message.setFrom(InternetAddress(account.address, account.name.ifBlank { null }, CHARSET))
		message.setRecipients(Message.RecipientType.TO, mail.to.map(::toInternetAddress).toTypedArray())
		message.setRecipients(Message.RecipientType.CC, mail.cc.map(::toInternetAddress).toTypedArray())
		message.setRecipients(Message.RecipientType.BCC, mail.bcc.map(::toInternetAddress).toTypedArray())
		message.setSubject(mail.subject, CHARSET)
		message.sentDate = Date()
		mail.inReplyTo?.let { normalizeMessageId(it) }?.let {
			message.setHeader("In-Reply-To", it)
			message.setHeader("References", it)
		}

		val inline = mail.attachments.filter { it.inline && it.cid != null }
		val regular = mail.attachments - inline.toSet()

		// text/plain, or multipart/alternative with the html part (multipart/related when there are inline images)
		val body: MimeMultipart? = mail.html?.let { html ->
			val htmlPart = if (inline.isEmpty()) {
				textPart(html, "html")
			} else {
				val related = MimeMultipart("related")
				related.addBodyPart(textPart(html, "html"))
				inline.forEach { related.addBodyPart(attachmentPart(it)) }
				MimeBodyPart().apply { setContent(related) }
			}
			MimeMultipart("alternative").apply {
				addBodyPart(textPart(mail.text, "plain"))
				addBodyPart(htmlPart)
			}
		}

		if (regular.isEmpty()) {
			if (body == null) message.setText(mail.text, CHARSET, "plain") else message.setContent(body)
		} else {
			val mixed = MimeMultipart("mixed")
			mixed.addBodyPart(if (body == null) textPart(mail.text, "plain") else MimeBodyPart().apply { setContent(body) })
			regular.forEach { mixed.addBodyPart(attachmentPart(it)) }
			message.setContent(mixed)
		}
		message.saveChanges()
		return message
	}

	private fun textPart(text: String, subtype: String) = MimeBodyPart().apply { setText(text, CHARSET, subtype) }

	private fun attachmentPart(attachment: SmtpAttachment): MimeBodyPart {
		val bytes = when {
			attachment.data != null -> Base64.decode(attachment.data, Base64.DEFAULT)
			attachment.location != null -> readLocation(attachment.location)
			else -> throw SmtpException("attachment", attachment.name)
		}
		return MimeBodyPart().apply {
			dataHandler = DataHandler(ByteArrayDataSource(bytes, attachment.mimeType.ifBlank { "application/octet-stream" }))
			fileName = attachment.name
			if (attachment.inline && attachment.cid != null) {
				disposition = MimeBodyPart.INLINE
				contentID = "<${attachment.cid}>"
			} else {
				disposition = MimeBodyPart.ATTACHMENT
			}
		}
	}

	private fun readLocation(location: String): ByteArray {
		val uri = location.toUri()
		return if (uri.scheme == null) {
			File(location).readBytes()
		} else {
			context.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: throw SmtpException("attachment", location)
		}
	}

	private fun toInternetAddress(address: SmtpAddress) = InternetAddress(address.address, address.name.ifBlank { null }, CHARSET)

	private fun normalizeMessageId(id: String): String? {
		val trimmed = id.trim()
		if (trimmed.isEmpty()) return null
		return if (trimmed.startsWith("<")) trimmed else "<$trimmed>"
	}

	private inline fun <T> mapErrors(block: () -> T): T {
		try {
			return block()
		} catch (e: SmtpException) {
			throw e
		} catch (e: AuthenticationFailedException) {
			throw SmtpException("auth", e.message, e)
		} catch (e: SendFailedException) {
			val invalid = listOfNotNull(e.invalidAddresses, e.validUnsentAddresses).flatMap { it.toList() }.joinToString(", ")
			throw SmtpException("recipients", if (invalid.isEmpty()) e.message else invalid, e)
		} catch (e: MessagingException) {
			throw when (val cause = rootCause(e)) {
				is SSLException -> SmtpException("tls", cause.message, e)
				is UnknownHostException -> SmtpException("connect", cause.message, e)
				is IOException -> SmtpException("connect", cause.message, e)
				else -> SmtpException("server", e.message, e)
			}
		}
	}

	private fun rootCause(e: Throwable): Throwable {
		var current = e
		while (true) {
			val next = (current as? MessagingException)?.nextException ?: current.cause
			if (next == null || next === current) return current
			current = next
		}
	}

	companion object {
		private const val CHARSET = "UTF-8"
		private const val TIMEOUT_MS = "30000"
	}
}

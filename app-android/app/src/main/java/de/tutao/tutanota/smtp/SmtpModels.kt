package de.tutao.tutanota.smtp

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class SmtpSecurity {
	@SerialName("ssl")
	SSL,

	@SerialName("starttls")
	STARTTLS,
}

/** An external SMTP account. The password is stored separately and never leaves the native side. */
@Serializable
data class SmtpAccount(
	val id: String,
	val address: String,
	val name: String,
	val host: String,
	val port: Int,
	val security: SmtpSecurity,
	val username: String,
)

@Serializable
data class SmtpAddress(
	val address: String,
	val name: String = "",
)

/** Either [data] (base64) or [location] (a file path or URI readable by the app) is set. */
@Serializable
data class SmtpAttachment(
	val name: String,
	val mimeType: String,
	val cid: String? = null,
	val inline: Boolean = false,
	val data: String? = null,
	val location: String? = null,
)

@Serializable
data class SmtpMail(
	val accountId: String,
	val to: List<SmtpAddress>,
	val cc: List<SmtpAddress>,
	val bcc: List<SmtpAddress>,
	val subject: String,
	/** null for plain text mails */
	val html: String?,
	val text: String,
	val inReplyTo: String? = null,
	val attachments: List<SmtpAttachment> = emptyList(),
)

/** The message is parsed by the web side: "smtp:<code>:<detail>". */
class SmtpException(code: String, detail: String?, cause: Throwable? = null) : Exception("smtp:$code:${detail ?: ""}", cause)

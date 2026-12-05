package de.tutao.tutanota.smtp

import android.content.Context
import kotlinx.serialization.json.Json

/**
 * Native side of the SMTP sending feature, called from the web side with the facade name [NAME].
 * Arguments and results are JSON, like for the generated IPC facades.
 */
class SmtpFacade(context: Context) {
	private val store = SmtpAccountStore(context)
	private val sender = SmtpMailSender(context)
	private val json = Json { ignoreUnknownKeys = true }

	/** the entry for RemoteBridge's extra facades */
	fun asExtraFacade(): Pair<String, suspend (String, List<String>) -> String> = NAME to ::dispatch

	suspend fun dispatch(method: String, args: List<String>): String {
		return when (method) {
			"listAccounts" -> json.encodeToString(store.list())
			"saveAccount" -> {
				val account: SmtpAccount = json.decodeFromString(args[0])
				val password: String? = json.decodeFromString(args[1])
				// only store accounts that work
				sender.test(account, password ?: store.password(account.id))
				store.save(account, password)
				"null"
			}

			"deleteAccount" -> {
				store.delete(json.decodeFromString(args[0]))
				"null"
			}

			"send" -> {
				val mail: SmtpMail = json.decodeFromString(args[0])
				val account = store.get(mail.accountId) ?: throw SmtpException("unknownAccount", mail.accountId)
				sender.send(account, store.password(account.id), mail)
				"null"
			}

			else -> throw Error("unknown method for $NAME: $method")
		}
	}

	companion object {
		const val NAME = "SmtpFacade"
	}
}

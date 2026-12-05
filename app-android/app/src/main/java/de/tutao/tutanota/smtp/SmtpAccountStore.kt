package de.tutao.tutanota.smtp

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Stores the SMTP accounts in the app's private preferences. Passwords are encrypted with a key that never leaves the
 * Android Keystore.
 */
class SmtpAccountStore(context: Context) {
	private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
	private val json = Json { ignoreUnknownKeys = true }

	@Serializable
	private data class StoredAccount(val account: SmtpAccount, val encryptedPassword: String)

	@Synchronized
	fun list(): List<SmtpAccount> = load().map { it.account }

	@Synchronized
	fun get(id: String): SmtpAccount? = load().find { it.account.id == id }?.account

	@Synchronized
	fun password(id: String): String {
		val stored = load().find { it.account.id == id } ?: throw SmtpException("unknownAccount", id)
		return try {
			decrypt(stored.encryptedPassword)
		} catch (e: Exception) {
			// e.g. the keystore key was removed together with the screen lock
			throw SmtpException("passwordUnreadable", e.message, e)
		}
	}

	/** Adds or replaces the account. A null [password] keeps the stored one. */
	@Synchronized
	fun save(account: SmtpAccount, password: String?) {
		val accounts = load().toMutableList()
		val index = accounts.indexOfFirst { it.account.id == account.id }
		val encryptedPassword = when {
			password != null -> encrypt(password)
			index >= 0 -> accounts[index].encryptedPassword
			else -> throw SmtpException("passwordMissing", null)
		}
		val stored = StoredAccount(account, encryptedPassword)
		if (index >= 0) accounts[index] = stored else accounts.add(stored)
		write(accounts)
	}

	@Synchronized
	fun delete(id: String) {
		write(load().filter { it.account.id != id })
	}

	private fun load(): List<StoredAccount> {
		val raw = prefs.getString(KEY_ACCOUNTS, null) ?: return emptyList()
		return json.decodeFromString(raw)
	}

	private fun write(accounts: List<StoredAccount>) {
		prefs.edit().putString(KEY_ACCOUNTS, json.encodeToString(accounts)).apply()
	}

	private fun key(): SecretKey {
		val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
		(keyStore.getKey(KEY_ALIAS, null) as SecretKey?)?.let { return it }
		val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
		generator.init(
			KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
				.setBlockModes(KeyProperties.BLOCK_MODE_GCM)
				.setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
				.setKeySize(256)
				.build()
		)
		return generator.generateKey()
	}

	private fun encrypt(plain: String): String {
		val cipher = Cipher.getInstance(TRANSFORMATION)
		cipher.init(Cipher.ENCRYPT_MODE, key())
		val encrypted = cipher.iv + cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
		return Base64.encodeToString(encrypted, Base64.NO_WRAP)
	}

	private fun decrypt(encoded: String): String {
		val bytes = Base64.decode(encoded, Base64.NO_WRAP)
		val cipher = Cipher.getInstance(TRANSFORMATION)
		cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, IV_LENGTH))
		return String(cipher.doFinal(bytes, IV_LENGTH, bytes.size - IV_LENGTH), Charsets.UTF_8)
	}

	companion object {
		private const val PREFS_NAME = "smtp_accounts"
		private const val KEY_ACCOUNTS = "accounts"
		private const val ANDROID_KEYSTORE = "AndroidKeyStore"
		private const val KEY_ALIAS = "SmtpAccountPasswords"
		private const val TRANSFORMATION = "AES/GCM/NoPadding"
		private const val IV_LENGTH = 12
	}
}

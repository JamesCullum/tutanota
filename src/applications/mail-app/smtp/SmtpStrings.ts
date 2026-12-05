import { lang, Translation } from "../../../ui/utils/LanguageViewModel"

// Kept out of the translation files so updating from upstream does not conflict.
const strings = {
	group: { de: "SMTP", en: "SMTP" },
	accounts: { de: "Absender über SMTP", en: "Senders via SMTP" },
	settingsInfo: {
		de: "Adressen anderer Anbieter, z. B. web.de oder GMX, als Absender verwenden. Diese Mails werden direkt über den Server des Anbieters verschickt, mit deiner Tuta-Adresse in BCC, damit sie auch bei Tuta ankommen. Nur auf diesem Gerät.",
		en: "Use addresses of other providers, e.g. web.de or GMX, as sender. These mails are sent directly through the provider's server, with your Tuta address in BCC so they also arrive in Tuta. On this device only.",
	},
	add: { de: "Konto hinzufügen", en: "Add account" },
	edit: { de: "Bearbeiten", en: "Edit" },
	delete: { de: "Löschen", en: "Delete" },
	deleteConfirm: { de: "SMTP-Konto {address} löschen?", en: "Delete the SMTP account {address}?" },
	addTitle: { de: "SMTP-Konto hinzufügen", en: "Add SMTP account" },
	editTitle: { de: "SMTP-Konto bearbeiten", en: "Edit SMTP account" },
	address: { de: "E-Mail-Adresse", en: "Email address" },
	name: { de: "Anzeigename", en: "Display name" },
	host: { de: "SMTP-Server", en: "SMTP server" },
	port: { de: "Port", en: "Port" },
	security: { de: "Verschlüsselung", en: "Encryption" },
	ssl: { de: "SSL/TLS", en: "SSL/TLS" },
	starttls: { de: "STARTTLS", en: "STARTTLS" },
	username: { de: "Benutzername", en: "Username" },
	password: { de: "Passwort", en: "Password" },
	passwordKeep: { de: "Leer lassen, um das gespeicherte Passwort zu behalten.", en: "Leave empty to keep the stored password." },
	unitedInternetHint: {
		de: "Bei web.de und GMX muss in den Einstellungen des Postfachs „POP3/IMAP Abruf“ aktiviert sein.",
		en: "web.de and GMX require “POP3/IMAP access” to be enabled in the mailbox settings.",
	},
	storedOnDevice: {
		de: "Die Zugangsdaten bleiben verschlüsselt auf diesem Gerät und werden nicht an Tuta übertragen.",
		en: "The credentials stay encrypted on this device and are not sent to Tuta.",
	},
	checking: { de: "Verbindung wird geprüft…", en: "Checking connection…" },
	sending: { de: "Wird über SMTP gesendet…", en: "Sending via SMTP…" },
	invalidAccount: { de: "Bitte Adresse, Server, Port und Benutzername ausfüllen.", en: "Please fill in address, server, port and username." },
	passwordRequired: { de: "Bitte das Passwort eingeben.", en: "Please enter the password." },
	noConfidential: {
		de: "Vertrauliche (Ende-zu-Ende-verschlüsselte) Mails können nicht über SMTP gesendet werden. Bitte die Vertraulichkeit ausschalten oder einen Tuta-Absender wählen.",
		en: "Confidential (end-to-end encrypted) mails can't be sent via SMTP. Please turn off confidentiality or choose a Tuta sender.",
	},
	noSendLater: {
		de: "Geplanter Versand ist über SMTP nicht möglich.",
		en: "Scheduled sending isn't available via SMTP.",
	},
	error_auth: {
		de: "Anmeldung am SMTP-Server fehlgeschlagen. Bitte Benutzername und Passwort prüfen.",
		en: "Login to the SMTP server failed. Please check username and password.",
	},
	error_connect: {
		de: "Der SMTP-Server ist nicht erreichbar. Bitte Server, Port und Internetverbindung prüfen.",
		en: "Can't reach the SMTP server. Please check server, port and your connection.",
	},
	error_tls: {
		de: "Die verschlüsselte Verbindung zum SMTP-Server ist fehlgeschlagen. Bitte Port und Verschlüsselung prüfen.",
		en: "The encrypted connection to the SMTP server failed. Please check port and encryption.",
	},
	error_recipients: { de: "Der SMTP-Server hat Empfänger abgelehnt:", en: "The SMTP server rejected recipients:" },
	error_server: { de: "Der SMTP-Server hat die Mail abgelehnt:", en: "The SMTP server rejected the mail:" },
	error_unknownAccount: { de: "Das SMTP-Konto existiert nicht mehr.", en: "The SMTP account no longer exists." },
	error_passwordUnreadable: {
		de: "Das gespeicherte SMTP-Passwort kann nicht mehr gelesen werden. Bitte das Konto bearbeiten und das Passwort neu eingeben.",
		en: "The stored SMTP password can no longer be read. Please edit the account and enter the password again.",
	},
	error_passwordMissing: { de: "Bitte das Passwort eingeben.", en: "Please enter the password." },
	error_attachment: { de: "Ein Anhang konnte nicht gelesen werden:", en: "An attachment couldn't be read:" },
	error_unknown: { de: "SMTP-Fehler:", en: "SMTP error:" },
} satisfies Record<string, { de: string; en: string }>

export type SmtpStringKey = keyof typeof strings

export function smtpText(key: SmtpStringKey, replacements: Record<string, string> = {}): string {
	const entry = strings[key]
	let text = lang.code.startsWith("de") ? entry.de : entry.en
	for (const [placeholder, value] of Object.entries(replacements)) {
		text = text.replace(`{${placeholder}}`, value)
	}
	return text
}

export function smtpTranslation(key: SmtpStringKey, replacements: Record<string, string> = {}): Translation {
	return lang.makeTranslation(`smtp_${key}`, () => smtpText(key, replacements))
}

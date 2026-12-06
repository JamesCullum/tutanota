import { lang, Translation, TranslationKey } from "../../../ui/utils/LanguageViewModel"
import { pulseKey } from "../../common/gui/pulse/PulseTranslations"

// Texts that Tuta already translates are reused, the others live in src/ui/translations/pulse_<code>.ts as "smtp_<key>".
const tutaKeys = {
	add: "addAccount_action",
	address: "mailAddress_label",
	password: "password_label",
	username: "username_label",
} satisfies Record<string, TranslationKey>

const ownKeys = [
	"accounts",
	"settingsInfo",
	"deleteConfirm",
	"addTitle",
	"editTitle",
	"name",
	"host",
	"port",
	"security",
	"passwordKeep",
	"unitedInternetHint",
	"storedOnDevice",
	"checking",
	"sending",
	"invalidAccount",
	"passwordRequired",
	"noConfidential",
	"noSendLater",
	"error_auth",
	"error_connect",
	"error_tls",
	"error_recipients",
	"error_server",
	"error_unknownAccount",
	"error_passwordUnreadable",
	"error_attachment",
	"error_unknown",
] as const

// a missing password while sending gets the same text as a missing one while editing
const sameAs = { error_passwordMissing: "passwordRequired" } satisfies Record<string, (typeof ownKeys)[number]>

const fixed = { group: "SMTP", ssl: "SSL/TLS", starttls: "STARTTLS" }

export type SmtpStringKey = keyof typeof tutaKeys | (typeof ownKeys)[number] | keyof typeof sameAs | keyof typeof fixed

export function smtpText(key: SmtpStringKey, replacements: Record<string, string> = {}): string {
	if (key in fixed) return fixed[key as keyof typeof fixed]
	const translationKey = key in tutaKeys ? tutaKeys[key as keyof typeof tutaKeys] : pulseKey(`smtp_${sameAs[key as keyof typeof sameAs] ?? key}`)
	const placeholders = Object.fromEntries(Object.entries(replacements).map(([placeholder, value]) => [`{${placeholder}}`, value]))
	return lang.get(translationKey, placeholders)
}

export function smtpTranslation(key: SmtpStringKey, replacements: Record<string, string> = {}): Translation {
	return lang.makeTranslation(`smtp_${key}`, () => smtpText(key, replacements))
}

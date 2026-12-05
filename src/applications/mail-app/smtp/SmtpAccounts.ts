import { EnvProviderSingleton } from "@tutao/app-env"
import m from "mithril"
import { mailLocator } from "../mailLocator.js"
import { smtpText, SmtpStringKey } from "./SmtpStrings.js"

export type SmtpSecurity = "ssl" | "starttls"

/** Mirrors SmtpModels.kt. The password is never returned by the native side. */
export interface SmtpAccount {
	id: string
	address: string
	name: string
	host: string
	port: number
	security: SmtpSecurity
	username: string
}

export interface SmtpAddress {
	address: string
	name: string
}

export interface SmtpAttachment {
	name: string
	mimeType: string
	cid: string | null
	inline: boolean
	/** base64 */
	data: string | null
	location: string | null
}

export interface SmtpMail {
	accountId: string
	to: SmtpAddress[]
	cc: SmtpAddress[]
	bcc: SmtpAddress[]
	subject: string
	html: string | null
	text: string
	inReplyTo: string | null
	attachments: SmtpAttachment[]
}

/** Sending happens natively, which is only implemented in the Android app. */
export function isSmtpSendingAvailable(): boolean {
	return EnvProviderSingleton.envProvider.isAndroidApp()
}

function invoke(method: string, ...args: unknown[]): Promise<any> {
	return mailLocator.native.invokeNative("ipc", ["SmtpFacade", method, ...args])
}

let cachedAccounts: SmtpAccount[] | null = null
let loading: Promise<void> | null = null

/** The accounts known so far; loads them in the background and redraws once they're there. */
export function getCachedSmtpAccounts(): readonly SmtpAccount[] {
	if (cachedAccounts == null && loading == null) {
		loading = loadSmtpAccounts()
			.then(() => m.redraw())
			.catch((e) => console.log("could not load SMTP accounts", e))
			.finally(() => (loading = null))
	}
	return cachedAccounts ?? []
}

export async function loadSmtpAccounts(): Promise<readonly SmtpAccount[]> {
	cachedAccounts = await invoke("listAccounts")
	return cachedAccounts ?? []
}

/** Checks the connection and stores the account. A null password keeps the stored one. */
export async function saveSmtpAccount(account: SmtpAccount, password: string | null): Promise<void> {
	await invoke("saveAccount", account, password)
	await loadSmtpAccounts()
}

export async function deleteSmtpAccount(id: string): Promise<void> {
	await invoke("deleteAccount", id)
	await loadSmtpAccounts()
}

export async function sendSmtpMail(mail: SmtpMail): Promise<void> {
	await invoke("send", mail)
}

/** Turns an error from the native side ("smtp:<code>:<detail>") into a message for the user. */
export function smtpErrorMessage(e: unknown): string {
	const message = e instanceof Error ? e.message : String(e)
	const match = /smtp:([A-Za-z]+):([\s\S]*)/.exec(message)
	if (match == null) {
		return `${smtpText("error_unknown")} ${message}`
	}
	const [, code, detail] = match
	const key = `error_${code}` as SmtpStringKey
	const known = ["error_auth", "error_connect", "error_tls", "error_unknownAccount", "error_passwordUnreadable", "error_passwordMissing"]
	if (known.includes(key)) {
		return smtpText(key)
	}
	const prefix = ["error_recipients", "error_server", "error_attachment"].includes(key) ? smtpText(key) : smtpText("error_unknown")
	return `${prefix} ${detail.trim()}`.trim()
}

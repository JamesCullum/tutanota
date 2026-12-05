import m, { Children, Component } from "mithril"
import { Dialog } from "../../../ui/base/Dialog"
import { TextField } from "../../../ui/base/TextField"
import { LegacyTextFieldType } from "../../../ui/base/LegacyTextField"
import { DropDownSelector } from "../../../ui/base/DropDownSelector"
import { Button, ButtonType } from "../../../ui/base/Button"
import { showProgressDialog } from "../../../ui/dialogs/ProgressDialog"
import { lang } from "../../../ui/utils/LanguageViewModel"
import { deleteSmtpAccount, isSmtpSendingAvailable, loadSmtpAccounts, saveSmtpAccount, SmtpAccount, smtpErrorMessage, SmtpSecurity } from "./SmtpAccounts.js"
import { smtpText, smtpTranslation } from "./SmtpStrings.js"

/** Known providers so the user usually only has to enter address and password. */
const PROVIDER_PRESETS: ReadonlyArray<{ domains: readonly string[]; host: string; port: number; security: SmtpSecurity }> = [
	{ domains: ["web.de"], host: "smtp.web.de", port: 587, security: "starttls" },
	{ domains: ["gmx.de", "gmx.net", "gmx.at", "gmx.ch"], host: "mail.gmx.net", port: 587, security: "starttls" },
	{ domains: ["gmail.com", "googlemail.com"], host: "smtp.gmail.com", port: 465, security: "ssl" },
	{
		domains: ["outlook.com", "outlook.de", "hotmail.com", "hotmail.de", "live.com", "live.de"],
		host: "smtp-mail.outlook.com",
		port: 587,
		security: "starttls",
	},
	{ domains: ["t-online.de"], host: "securesmtp.t-online.de", port: 465, security: "ssl" },
	{ domains: ["posteo.de", "posteo.net"], host: "posteo.de", port: 465, security: "ssl" },
	{ domains: ["mailbox.org"], host: "smtp.mailbox.org", port: 465, security: "ssl" },
]

const UNITED_INTERNET_HOSTS = ["smtp.web.de", "mail.gmx.net"]

/**
 * The SMTP accounts in the mail settings, below the own sender addresses, with options to add, edit and delete them.
 * Only rendered in the Android app, where sending through SMTP is implemented.
 */
export function renderSmtpAccountsSettings(): Children {
	if (!isSmtpSendingAvailable()) return null
	return m(SmtpAccountsSettings)
}

class SmtpAccountsSettings implements Component {
	private accounts: readonly SmtpAccount[] = []

	oninit() {
		void this.refresh()
	}

	private async refresh() {
		this.accounts = await loadSmtpAccounts()
		m.redraw()
	}

	view(): Children {
		return m("#smtpaccounts", [
			m(".h4.mt-32", smtpText("accounts")),
			m(".small.mt-8", smtpText("settingsInfo")),
			this.accounts.map((account) => this.renderAccount(account)),
			m(
				".flex.justify-end.mt-8",
				m(Button, {
					label: smtpTranslation("add"),
					type: ButtonType.Secondary,
					click: () => showSmtpAccountEditDialog(null, () => this.refresh()),
				}),
			),
		])
	}

	private renderAccount(account: SmtpAccount): Children {
		return m(".flex.items-center.justify-between.pt-8.pb-8.border-bottom", [
			m(".flex.col.text-ellipsis", [
				m(".text-ellipsis", account.name ? `${account.name} <${account.address}>` : account.address),
				m(".small.text-ellipsis", `${account.host}:${account.port}`),
			]),
			m(".flex.flex-no-shrink", [
				m(Button, {
					label: "edit_action",
					type: ButtonType.Secondary,
					click: () => showSmtpAccountEditDialog(account, () => this.refresh()),
				}),
				m(Button, {
					label: "delete_action",
					type: ButtonType.Secondary,
					click: async () => {
						if (await Dialog.confirm(smtpTranslation("deleteConfirm", { address: account.address }), "delete_action")) {
							await deleteSmtpAccount(account.id)
							await this.refresh()
						}
					},
				}),
			]),
		])
	}
}

/** Add ([existing] is null) or edit an account. The account is only stored once the server accepted the login. */
export function showSmtpAccountEditDialog(existing: SmtpAccount | null, onSaved: () => unknown): void {
	let address = existing?.address ?? ""
	let name = existing?.name ?? ""
	let host = existing?.host ?? ""
	let port = existing ? String(existing.port) : ""
	let security: SmtpSecurity = existing?.security ?? "starttls"
	let username = existing?.username ?? ""
	let password = ""
	// once the user edits the server settings, the presets don't overwrite them anymore
	let serverEdited = existing != null
	let usernameEdited = existing != null

	const applyPreset = () => {
		if (!usernameEdited) username = address.trim()
		if (serverEdited) return
		const domain = address.trim().toLowerCase().split("@")[1] ?? ""
		const preset = PROVIDER_PRESETS.find((p) => p.domains.includes(domain))
		if (preset) {
			host = preset.host
			port = String(preset.port)
			security = preset.security
		}
	}

	Dialog.showActionDialog({
		title: smtpTranslation(existing ? "editTitle" : "addTitle"),
		okActionTextId: "save_action",
		child: () =>
			m(".flex.col", [
				m(TextField, {
					label: smtpTranslation("address"),
					value: address,
					type: LegacyTextFieldType.Email,
					oninput: (value) => {
						address = value
						applyPreset()
					},
				}),
				m(TextField, { label: smtpTranslation("name"), value: name, oninput: (value) => (name = value) }),
				m(TextField, {
					label: smtpTranslation("host"),
					value: host,
					type: LegacyTextFieldType.Url,
					oninput: (value) => {
						host = value
						serverEdited = true
					},
					helpLabel: UNITED_INTERNET_HOSTS.includes(host.trim().toLowerCase()) ? () => smtpText("unitedInternetHint") : null,
				}),
				m(TextField, {
					label: smtpTranslation("port"),
					value: port,
					type: LegacyTextFieldType.Number,
					oninput: (value) => {
						port = value
						serverEdited = true
					},
				}),
				m(DropDownSelector<SmtpSecurity>, {
					label: smtpTranslation("security"),
					items: [
						{ name: smtpText("starttls"), value: "starttls" },
						{ name: smtpText("ssl"), value: "ssl" },
					],
					selectedValue: security,
					selectionChangedHandler: (value: SmtpSecurity) => {
						security = value
						serverEdited = true
					},
				}),
				m(TextField, {
					label: smtpTranslation("username"),
					value: username,
					oninput: (value) => {
						username = value
						usernameEdited = true
					},
				}),
				m(TextField, {
					label: smtpTranslation("password"),
					value: password,
					type: LegacyTextFieldType.Password,
					oninput: (value) => (password = value),
					helpLabel: existing ? () => smtpText("passwordKeep") : null,
				}),
				m(".small.pt-8", smtpText("storedOnDevice")),
			]),
		okAction: async (dialog: Dialog) => {
			const portNumber = Number(port)
			if (!address.includes("@") || host.trim() === "" || !Number.isInteger(portNumber) || portNumber <= 0 || username.trim() === "") {
				await Dialog.message(smtpTranslation("invalidAccount"))
				return
			}
			if (existing == null && password === "") {
				await Dialog.message(smtpTranslation("passwordRequired"))
				return
			}
			const account: SmtpAccount = {
				id: existing?.id ?? newAccountId(),
				address: address.trim(),
				name: name.trim(),
				host: host.trim(),
				port: portNumber,
				security,
				username: username.trim(),
			}
			try {
				await showProgressDialog(smtpTranslation("checking"), saveSmtpAccount(account, password === "" ? null : password))
			} catch (e) {
				await Dialog.message(lang.makeTranslation("smtp_error", smtpErrorMessage(e)))
				return
			}
			dialog.close()
			onSaved()
		},
	})
}

function newAccountId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")
}

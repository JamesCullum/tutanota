import m from "mithril"
import { Dialog } from "../../../ui/base/Dialog"
import { DropDownSelectorAttrs } from "../../../ui/base/DropDownSelector"
import { showProgressDialog } from "../../../ui/dialogs/ProgressDialog"
import { lang } from "../../../ui/utils/LanguageViewModel"
import { promiseMap, uint8ArrayToBase64 } from "../../../platform-kit/utils"
import { Attachment, isDataFile, isFileReference, MailSetKind } from "../../../entities/tutanota/Utils"
import { SendMailModel } from "../../common/mailFunctionality/SendMailModel.js"
import { getMailAddressDisplayText, RecipientField } from "../../common/mailFunctionality/SharedMailUtils.js"
import { mailLocator } from "../mailLocator.js"
import { getCachedSmtpAccounts, isSmtpSendingAvailable, sendSmtpMail, SmtpAccount, SmtpAddress, SmtpAttachment, smtpErrorMessage } from "./SmtpAccounts.js"
import { smtpText, smtpTranslation } from "./SmtpStrings.js"

const SMTP_VALUE_PREFIX = "smtp:"

interface SmtpSelection {
	account: SmtpAccount
	/** the Tuta address that was added to BCC so the sent mail also lands in Tuta; the user may remove it */
	autoBcc: string | null
}

const selections = new WeakMap<SendMailModel, SmtpSelection>()

/**
 * Adds the SMTP accounts to the editor's sender selector. Selecting one keeps the Tuta sender for the draft but sends
 * through SMTP, with the Tuta address in BCC.
 */
export function withSmtpSenders(model: SendMailModel, showBcc: () => unknown, attrs: DropDownSelectorAttrs<string>): DropDownSelectorAttrs<string> {
	if (!isSmtpSendingAvailable()) return attrs
	const selection = selections.get(model)
	const group = smtpText("group")
	return {
		...attrs,
		items: [...attrs.items, ...getCachedSmtpAccounts().map((account) => ({ name: account.address, value: SMTP_VALUE_PREFIX + account.id, group }))],
		selectedValue: selection ? SMTP_VALUE_PREFIX + selection.account.id : attrs.selectedValue,
		selectedValueDisplay: selection ? getMailAddressDisplayText(selection.account.name, selection.account.address, false) : attrs.selectedValueDisplay,
		selectionChangedHandler: async (value: string) => {
			if (value.startsWith(SMTP_VALUE_PREFIX)) {
				const account = getCachedSmtpAccounts().find((a) => SMTP_VALUE_PREFIX + a.id === value)
				if (account) {
					await selectSmtpSender(model, account)
					showBcc()
				}
			} else {
				await deselectSmtpSender(model)
				await attrs.selectionChangedHandler?.(value)
			}
			m.redraw()
		},
	}
}

async function selectSmtpSender(model: SendMailModel, account: SmtpAccount) {
	const previous = selections.get(model)
	let autoBcc = previous?.autoBcc ?? null
	if (previous == null) {
		const tutaAddress = model.getSender()
		if (model.getRecipient(RecipientField.BCC, tutaAddress) == null) {
			await model.addRecipient(RecipientField.BCC, { address: tutaAddress })
			autoBcc = tutaAddress
		}
	}
	selections.set(model, { account, autoBcc })
	// end-to-end encryption needs Tuta's servers
	model.setConfidential(false)
}

async function deselectSmtpSender(model: SendMailModel) {
	const selection = selections.get(model)
	if (selection == null) return
	selections.delete(model)
	if (selection.autoBcc != null) {
		model.removeRecipientByAddress(selection.autoBcc, [RecipientField.BCC])
	}
}

/**
 * Sends the mail through SMTP if an SMTP sender is selected.
 * @return null if no SMTP sender is selected, otherwise whether the mail was sent
 */
export async function sendViaSmtpIfSelected(model: SendMailModel): Promise<boolean | null> {
	const selection = selections.get(model)
	if (selection == null) return null

	if (model.allRecipients().length === 0) {
		await Dialog.message("noRecipients_msg")
		return false
	}
	if (model.isConfidential()) {
		await Dialog.message(smtpTranslation("noConfidential"))
		return false
	}
	if (model.getSendAtDate() != null) {
		await Dialog.message(smtpTranslation("noSendLater"))
		return false
	}
	if (model.getSubject().length === 0 && !(await Dialog.confirm("noSubject_msg"))) {
		return false
	}

	try {
		await showProgressDialog(smtpTranslation("sending"), send(model, selection.account))
	} catch (e) {
		await Dialog.message(lang.makeTranslation("smtp_error", smtpErrorMessage(e)))
		return false
	}

	try {
		await cleanUpAfterSending(model)
	} catch (e) {
		// the mail is sent, a leftover draft is not worth bothering the user with
		console.log("could not clean up after sending via SMTP", e)
	}
	return true
}

async function send(model: SendMailModel, account: SmtpAccount) {
	// SendMailModel keeps these private, but sending must match what Tuta would send
	const html: string = await model["getSanitizedBody"]()
	const previousMessageId: string | null = model["previousMessageId"]
	const plainTextOnly = model.isPlainTextMail()

	const toAddresses = (field: RecipientField): SmtpAddress[] => model.getRecipientList(field).map(({ address, name }) => ({ address, name: name ?? "" }))
	const attachments = await promiseMap(model.getAttachments(), (attachment) => toSmtpAttachment(attachment, html), { concurrency: 2 })

	await sendSmtpMail({
		accountId: account.id,
		to: toAddresses(RecipientField.TO),
		cc: toAddresses(RecipientField.CC),
		bcc: toAddresses(RecipientField.BCC),
		subject: model.getSubject(),
		html: plainTextOnly ? null : html,
		text: htmlToPlainText(html),
		inReplyTo: previousMessageId,
		attachments: attachments.filter((a) => !plainTextOnly || !a.inline),
	})
}

async function toSmtpAttachment(attachment: Attachment, html: string): Promise<SmtpAttachment> {
	const cid = attachment.cid ?? null
	const base = {
		name: attachment.name,
		mimeType: attachment.mimeType ?? "application/octet-stream",
		cid,
		inline: cid != null && html.includes(`cid:${cid}`),
	}
	if (isFileReference(attachment)) {
		return { ...base, data: null, location: attachment.location }
	}
	const dataFile = isDataFile(attachment) ? attachment : await mailLocator.fileController.getAsDataFile(attachment)
	return { ...base, data: uint8ArrayToBase64(dataFile.data), location: null }
}

/** The sent mail reaches Tuta through the BCC copy, so the draft is not needed anymore. */
async function cleanUpAfterSending(model: SendMailModel) {
	selections.delete(model)
	// wait for a running autosave so it doesn't recreate the draft
	while (model.isSaving()) {
		await model["currentSavePromise"]
	}
	await model.clearLocalAutosave()
	const draft = model.getDraft()
	if (draft != null) {
		await model.mailFacade.simpleMoveMails([draft._id], MailSetKind.TRASH)
		await model.mailFacade.deleteMails([draft._id], null)
	}
	await model.updatePreviousMail()
}

const BLOCK_TAGS = new Set(["P", "DIV", "LI", "TR", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "TABLE", "UL", "OL"])

/** A readable text version of the html body for the text/plain part. */
export function htmlToPlainText(html: string): string {
	const doc = new DOMParser().parseFromString(html, "text/html")
	let text = ""
	const walk = (node: Node) => {
		if (node.nodeType === Node.TEXT_NODE) {
			text += (node.textContent ?? "").replace(/\s+/g, " ")
			return
		}
		if (!(node instanceof Element)) return
		if (node.tagName === "BR") {
			text += "\n"
			return
		}
		if (node.tagName === "STYLE" || node.tagName === "SCRIPT") return
		const isBlock = BLOCK_TAGS.has(node.tagName)
		if (isBlock && text !== "" && !text.endsWith("\n")) text += "\n"
		if (node.tagName === "BLOCKQUOTE") {
			const before = text
			text = ""
			for (const child of Array.from(node.childNodes)) walk(child)
			text =
				before +
				text
					.trim()
					.split("\n")
					.map((line) => `> ${line}`)
					.join("\n") +
				"\n"
			return
		}
		for (const child of Array.from(node.childNodes)) walk(child)
		if (node.tagName === "A") {
			const href = node.getAttribute("href")
			if (href && !href.startsWith("mailto:") && href !== node.textContent?.trim()) text += ` <${href}>`
		}
		if (isBlock && !text.endsWith("\n")) text += "\n"
	}
	for (const child of Array.from(doc.body.childNodes)) walk(child)
	return text
		.split("\n")
		.map((line) => line.trimEnd())
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim()
}

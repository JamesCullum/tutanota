import { uint8ArrayToString } from "@tutao/utils"
import { DataFile } from "../../../../entities/tutanota/Utils"
import { copyToClipboard } from "../../../../ui/utils/ClipboardUtils"
import { WindowFacadeSingleton } from "../../misc/WindowFacade"
import { PULSE_SOURCE_URL } from "./PulseBranding"

// Pulse for Tuta: error reports are about this unofficial client, so they don't go to Tuta. Instead, a prefilled issue
// opens on GitHub, which the user checks before submitting.

/** A constant rather than a plain return, so the hooks in ErrorReporter leave Tuta's code reachable for the compiler. */
export const PULSE_REPORTS_ERRORS_ON_GITHUB: boolean = true

/** GitHub refuses overly long URLs, so the body is cut to this many encoded characters. */
const MAX_ENCODED_BODY = 6000

export async function reportErrorOnGithub(content: { subject: string; message: string; logs: ReadonlyArray<DataFile> }): Promise<void> {
	if (content.logs.length > 0) {
		// logs are far too long for a URL, the user can paste them into the issue
		await copyToClipboard(content.logs.map((log) => `--- ${log.name} ---\n${uint8ArrayToString("utf-8", log.data)}`).join("\n\n"))
	}
	WindowFacadeSingleton.windowFacade.openLink(githubIssueUrl(content.subject, content.message))
}

/** @param asCode whether the message goes into a code block, as for error messages */
export function githubIssueUrl(subject: string, message: string, asCode: boolean = true): string {
	const format = (text: string) => (asCode ? "```\n" + text + "\n```" : text)
	let text = message.trim()
	let body = encodeURIComponent(format(text))
	while (body.length > MAX_ENCODED_BODY) {
		text = text.slice(0, Math.floor(text.length * 0.9))
		body = encodeURIComponent(format(text + "\n…"))
	}
	return `${PULSE_SOURCE_URL}/issues/new?title=${encodeURIComponent(subject)}&body=${body}`
}

import { SectionButtonAttrs } from "../../../../ui/base/buttons/SectionButton"
import { Icons } from "../../../../ui/base/icons/Icons"
import { theme } from "../../../../ui/theme"
import { WindowFacadeSingleton } from "../../misc/WindowFacade"
import { PULSE_SOURCE_URL } from "./PulseBranding"
import { githubIssueUrl } from "./PulseErrorReport"
import { pulseKey } from "./PulseTranslations"

// Pulse for Tuta: questions about the Tuta account (plan, billing, login, mailbox) stay with Tuta's support, while
// problems with the app and ideas for it go to Pulse's issues on GitHub. Tuta's texts around support are reworded to
// say which is which, see the pulse_<code>.ts translations.

/** A constant rather than a plain return, so the hooks leave Tuta's code reachable for the compiler. */
export const PULSE_APP_FEEDBACK_ON_GITHUB: boolean = true

/** The entry for app problems and ideas, shown above Tuta's support topics. */
export function pulseAppSupportSection(): SectionButtonAttrs {
	return {
		leftIcon: { icon: Icons.LogoGithub, title: "emptyString_msg", fill: theme.primary },
		text: pulseKey("pulse_supportAppSection"),
		rightIcon: { icon: Icons.OpenOutline, title: "open_action" },
		onclick: () => WindowFacadeSingleton.windowFacade.openLink(`${PULSE_SOURCE_URL}/issues`),
	}
}

/** Opens a prefilled issue with feedback about the app, which the user checks before submitting. */
export function openAppFeedbackIssue(feedback: string) {
	WindowFacadeSingleton.windowFacade.openLink(githubIssueUrl("Feedback", feedback, false))
}

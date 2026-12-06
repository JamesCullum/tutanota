import m, { Children } from "mithril"
import { lang } from "../../../../ui/utils/LanguageViewModel"
import { ExternalLink } from "../../../../ui/base/ExternalLink"
import { pulseKey } from "./PulseTranslations"

// Pulse for Tuta: an unofficial, alternative client for Tuta Mail. Kept out of Tuta's files so updates don't conflict.

export const PULSE_NAME = "Pulse for Tuta"
export const PULSE_SOURCE_URL = "https://github.com/JamesCullum/tutanota"

/** Where Pulse is rated, instead of the official app's store page. */
export const PULSE_PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=io.github.jamescullum.pulsefortuta"
/** Opens Pulse's listing in the Play Store app for updates, instead of the official app's. */
export const PULSE_PLAY_STORE_APP_URL = "market://details?id=io.github.jamescullum.pulsefortuta"

export type PulseTextKey = "loginNotice" | "aboutText" | "source" | "basedOn"

/** Texts live in src/ui/translations/pulse_<code>.ts, see PulseTranslations. */
export function pulseText(key: PulseTextKey): string {
	return lang.get(pulseKey(`pulse_${key}`))
}

function pulseIcon(size: number): Children {
	return m("img", { src: "/images/pulse-icon.svg", alt: "", width: size, height: size, style: { flexShrink: "0" } })
}

/** Shown above the login form so it's clear from the start that this is not the official app. */
export function renderPulseLoginNotice(): Children {
	return m(
		".flex.items-center.gap-16.border-radius-12.mb-16",
		{
			style: {
				padding: "12px 16px",
				background: "rgba(232, 69, 127, 0.1)",
				borderLeft: "4px solid #B4245C",
			},
		},
		[pulseIcon(40), m(".small", { style: { lineHeight: "1.4" } }, pulseText("loginNotice"))],
	)
}

/** The top of the About dialog: what this app is, before Tuta's own "Powered by" section. */
export function renderPulseAbout(): Children {
	return m(".flex.col.items-center.mt-16", [
		pulseIcon(72),
		m(".h4.mt-8", PULSE_NAME),
		m("p.center.small.mlr-12", pulseText("aboutText")),
		m(ExternalLink, { href: PULSE_SOURCE_URL, text: pulseText("source"), isCompanySite: false, class: "mlr-12" }),
		m("p.center.small.mt-16", `${pulseText("basedOn")}:`),
	])
}

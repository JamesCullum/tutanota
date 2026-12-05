import m, { Children } from "mithril"
import { lang } from "../../../../ui/utils/LanguageViewModel"
import { ExternalLink } from "../../../../ui/base/ExternalLink"

// Pulse for Tuta: an unofficial, alternative client for Tuta Mail. Kept out of Tuta's files so updates don't conflict.

export const PULSE_NAME = "Pulse for Tuta"
export const PULSE_SOURCE_URL = "https://github.com/JamesCullum/tutanota"

const strings = {
	loginNotice: {
		de: "Pulse for Tuta ist ein inoffizieller, alternativer Client für Tuta Mail mit zusätzlichen Funktionen. Du meldest dich mit deinem normalen Tuta-Konto an, deine Mails bleiben wie gewohnt Ende-zu-Ende-verschlüsselt bei Tuta. Die App wird nicht von Tuta (Tutao GmbH) entwickelt oder unterstützt.",
		en: "Pulse for Tuta is an unofficial, alternative client for Tuta Mail with extra features. You log in with your regular Tuta account, and your mails stay end-to-end encrypted at Tuta as usual. The app is not made or supported by Tuta (Tutao GmbH).",
	},
	aboutText: {
		de: "Ein inoffizieller, alternativer Client für Tuta Mail. Er basiert auf der offiziellen Tuta-App und ergänzt sie um zusätzliche Funktionen. Pulse for Tuta wird nicht von Tuta (Tutao GmbH) entwickelt oder unterstützt; bei Fragen zur App bitte nicht an den Tuta-Support wenden.",
		en: "An unofficial, alternative client for Tuta Mail. It is based on the official Tuta app and adds extra features. Pulse for Tuta is not made or supported by Tuta (Tutao GmbH); please don't contact Tuta's support about this app.",
	},
	source: { de: "Quellcode und Updates", en: "Source code and updates" },
	basedOn: { de: "Basiert auf Tuta Mail", en: "Based on Tuta Mail" },
} satisfies Record<string, { de: string; en: string }>

export function pulseText(key: keyof typeof strings): string {
	return lang.code.startsWith("de") ? strings[key].de : strings[key].en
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

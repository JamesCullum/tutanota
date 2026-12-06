// @bundleInto:boot

import type { LanguageCode, LanguageViewModel, TranslationKey } from "../../../../ui/utils/LanguageViewModel"

// Pulse for Tuta: own texts, translated like Tuta's into every language the app offers. They live in
// src/ui/translations/pulse_<code>.ts (each language is its own lazily loaded chunk, like Tuta's) and are merged into
// Tuta's translations whenever the language changes. Some of them replace Tuta's texts that would present this app as
// Tuta's own, e.g. "Welcome to Tuta!". It's in the boot bundle because the app installs it before Tuta loads any language.

type PulseTranslations = { default: Record<string, string> }

const pulseTranslationImportMap: Record<Exclude<LanguageCode, "en_gb">, () => Promise<PulseTranslations>> = {
	ar: () => import("../../../../ui/translations/pulse_ar.js"),
	be: () => import("../../../../ui/translations/pulse_be.js"),
	bg: () => import("../../../../ui/translations/pulse_bg.js"),
	ca: () => import("../../../../ui/translations/pulse_ca.js"),
	cs: () => import("../../../../ui/translations/pulse_cs.js"),
	da: () => import("../../../../ui/translations/pulse_da.js"),
	de: () => import("../../../../ui/translations/pulse_de.js"),
	de_sie: () => import("../../../../ui/translations/pulse_de_sie.js"),
	el: () => import("../../../../ui/translations/pulse_el.js"),
	en: () => import("../../../../ui/translations/pulse_en.js"),
	es: () => import("../../../../ui/translations/pulse_es.js"),
	et: () => import("../../../../ui/translations/pulse_et.js"),
	fa_ir: () => import("../../../../ui/translations/pulse_fa_ir.js"),
	fi: () => import("../../../../ui/translations/pulse_fi.js"),
	fr: () => import("../../../../ui/translations/pulse_fr.js"),
	gl: () => import("../../../../ui/translations/pulse_gl.js"),
	he: () => import("../../../../ui/translations/pulse_he.js"),
	hi: () => import("../../../../ui/translations/pulse_hi.js"),
	hr: () => import("../../../../ui/translations/pulse_hr.js"),
	hu: () => import("../../../../ui/translations/pulse_hu.js"),
	id: () => import("../../../../ui/translations/pulse_id.js"),
	it: () => import("../../../../ui/translations/pulse_it.js"),
	ja: () => import("../../../../ui/translations/pulse_ja.js"),
	ko: () => import("../../../../ui/translations/pulse_ko.js"),
	lt: () => import("../../../../ui/translations/pulse_lt.js"),
	lv: () => import("../../../../ui/translations/pulse_lv.js"),
	nl: () => import("../../../../ui/translations/pulse_nl.js"),
	no: () => import("../../../../ui/translations/pulse_no.js"),
	pl: () => import("../../../../ui/translations/pulse_pl.js"),
	pt_br: () => import("../../../../ui/translations/pulse_pt_br.js"),
	pt_pt: () => import("../../../../ui/translations/pulse_pt_pt.js"),
	ro: () => import("../../../../ui/translations/pulse_ro.js"),
	ru: () => import("../../../../ui/translations/pulse_ru.js"),
	si: () => import("../../../../ui/translations/pulse_si.js"),
	sk: () => import("../../../../ui/translations/pulse_sk.js"),
	sl: () => import("../../../../ui/translations/pulse_sl.js"),
	sr_cyrl: () => import("../../../../ui/translations/pulse_sr_cyrl.js"),
	sv: () => import("../../../../ui/translations/pulse_sv.js"),
	tr: () => import("../../../../ui/translations/pulse_tr.js"),
	uk: () => import("../../../../ui/translations/pulse_uk.js"),
	vi: () => import("../../../../ui/translations/pulse_vi.js"),
	zh: () => import("../../../../ui/translations/pulse_zh.js"),
	zh_hant: () => import("../../../../ui/translations/pulse_zh_hant.js"),
}

/** Call once before {@link LanguageViewModel.init}. */
export function installPulseTranslations(lang: LanguageViewModel) {
	const setLanguage = lang.setLanguage.bind(lang)
	lang.setLanguage = async (language) => {
		await setLanguage(language)
		await mergePulseTranslations(lang)
	}
}

async function mergePulseTranslations(lang: LanguageViewModel) {
	// English is Tuta's fallback for missing keys, so it's ours as well
	Object.assign(lang.fallback.keys, (await pulseTranslationImportMap.en()).default)
	const code = lang.code.startsWith("en") ? "en" : (lang.code as keyof typeof pulseTranslationImportMap)
	const translations = await pulseTranslationImportMap[code]?.()
	if (translations) {
		Object.assign(lang.translations.keys, translations.default)
	}
}

/** Looks up one of Pulse's own keys, which Tuta's generated {@link TranslationKey} type doesn't know. */
export function pulseKey(key: string): TranslationKey {
	return key as TranslationKey
}

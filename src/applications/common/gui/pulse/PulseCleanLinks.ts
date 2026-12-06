import { base64ToUint8Array, base64UrlToBase64, utf8Uint8ArrayToString } from "@tutao/utils"

// Pulse for Tuta: removes tracking from the links in a mail when it is displayed. Click trackers that carry their
// destination in the URL are replaced by that destination, and known tracking parameters are removed. All of it happens
// on the device without any request, so trackers that only have an opaque id (e.g. Mailchimp, SendGrid) stay as they are.
//
// Left alone on purpose: affiliate networks and tags, because cashback depends on them.

/** Matches a domain and its subdomains. "name.*" stands for any country's domain, e.g. amazon.de and amazon.co.uk. */
function site(...domains: string[]): RegExp {
	const alternatives = domains.map((domain) => domain.replace(/\./g, "\\.").replace("\\.*", "\\.[a-z]{2,3}(?:\\.[a-z]{2})?"))
	return new RegExp(`(?:^|\\.)(?:${alternatives.join("|")})$`)
}

/** Matches whole parameter names. */
function names(...patterns: string[]): RegExp {
	return new RegExp(`^(?:${patterns.join("|")})$`, "i")
}

/** Tracking parameters that mean the same on every site. */
const TRACKING_PARAMS = names(
	// campaign tags of web analytics: Google, Matomo, Adobe, AT Internet, Webtrekk/Mapp, Oracle, Acoustic
	"(?:utm|mtm|itm|otm|hmb|piwik|matomo)_.+",
	"pk_(?:campaign|cid|content|keyword|kwd|medium|source)",
	"at_(?:campaign|medium|creation|emailtype|link|recipient_.+|send_date|custom\\d+)|xtor",
	"s_cid|wt_z?mc|wt\\.z?mc(?:_id)?|wtrid|wmc|emcs_t|cmpid|cm_(?:mmc.*|ite|cat|pla|lm)|_openstat|tracking_source",
	"elq(?:track(?:id)?|aid|at|cst|csid|campaignid)?|sp(?:mailingid|userid|jobid|reportid)|sfmc_.+|et_rid",
	"ga_(?:source|medium|campaign|content|term)|_ga|_gl",
	// click ids of ad networks: Google, Facebook/Instagram, Microsoft, X, TikTok, LinkedIn, Pinterest, Snapchat, Yandex
	"gclid|gclsrc|dclid|gbraid|wbraid|gad_(?:source|campaignid)|srsltid|fbclid|fb_(?:action_ids|action_types|source|ref)",
	"igsh(?:id)?|msclkid|twclid|__twitter_impression|ttclid|li_fat_id|epik|sccid|ys?clid|rb_clickid|wickedid",
	"_branch_(?:match_id|referrer)|guce_.+|guccounter",
	// recipient and mailing ids of newsletter services: Mailchimp, HubSpot, Marketo, Klaviyo, MailerLite, Kit, Drip, ...
	"mc_(?:cid|eid|tc)|_hsenc|_hsmi|__hs(?:sc|tc|fp)|hsctatracking|hsa_.+|mkt_tok|_ke|_kx|ml_subscriber(?:_hash)?",
	"ck_subscriber_id|__s|vero_(?:id|conv)|oly_(?:anon|enc)_id|_bta_(?:tid|c)|trk_(?:contact|msg|module|sid)|dm_i|bsft_.+",
	"inf_contact_key|ss_(?:email_id|campaign_id|campaign_name|campaign_sent_date)|nr_email_referer",
)

/** Tracking parameters that are only safe to remove on certain sites. */
const SITE_PARAMS: ReadonlyArray<[RegExp, RegExp]> = [
	[
		site("amazon.*", "amazon.com.*"),
		names("ref_?", "p[fd]_rd_.+", "qid", "srs?", "sprefix", "crid", "dib(?:_tag)?", "content-id", "social_share", "refrid", "spia", "cv_ct_.+", "aaxitk"),
	],
	[
		site("facebook.com", "messenger.com"),
		names(
			...["aref", "medium", "mid", "n_m", "bcode", "lloc", "rms", "ref", "fref", "hc_.+", "refsrc", "ref_type", "ref_notif_type", "ref_component"],
			...["ref_page", "acontext", "notif_id", "notif_t", "eid", "mibextid", "rdid", "share_url", "paipv", "eav", "sfnsn", "__tn__", "__(?:xts|cft)__.*"],
		),
	],
	[site("instagram.com", "threads.net", "threads.com"), names("ig_mid", "xmt", "__pwa")],
	[site("twitter.com", "x.com"), names("s", "t", "cn", "cxt", "refsrc", "ref_src", "ref_url")],
	[site("youtube.com", "youtu.be"), names("si", "pp", "feature", "embeds_.+", "source_ve_path")],
	[
		site("linkedin.com"),
		names("trk", "trkemail", "trkinfo", "trackingid", "refid", "lipi", "licu", "lici", "midtoken", "midsig", "eid", "origin", "original_referer"),
	],
	[site("ebay.*", "ebay.com.*"), names("_trkparms", "_trksid", "emsid", "euid", "osub", "segname", "crd", "bu", "sojtags")],
	[site("aliexpress.*", "alibaba.com", "taobao.com"), names("spm", "scm.*", "algo_.+", "pvid", "btsid", "ws_ab_test", "gps-id")],
	[site("reddit.com"), names("correlation_id", "ref_(?:campaign|source)", "share_id", "rdt", "\\$deep_link", "\\$3p", "\\$original_url")],
	[site("tiktok.com"), names("_r", "_t", "_d", "u_code", "preview_pb", "share_.+", "sender_.+", "sec_user_id", "timestamp", "user_id")],
	[site("netflix.com"), names("trackid", "trkid", "tctx", "lnktrk")],
	[site("spotify.com"), names("si")],
	[site("etsy.com"), names("click_key", "click_sum", "ref", "frs")],
	[site("substack.com"), names("r", "isfreemail", "triedredirect")],
	[site("medium.com"), names("source")],
	[site("microsoft.com", "msn.com"), names("ocid", "cvid")],
]

/** Redirects with the destination in a parameter: site, path, names of the parameter. */
const PARAM_REDIRECTS: ReadonlyArray<[RegExp, RegExp, string[]]> = [
	[site("facebook.com", "messenger.com", "instagram.com", "threads.net", "threads.com"), /^\/(?:l\.php)?$/, ["u"]],
	[site("google.*", "google.com.*"), /^\/url$/, ["url", "q"]],
	[site("google.*", "google.com.*", "googleadservices.com", "doubleclick.net"), /\/aclk$/, ["adurl"]],
	[site("clickserve.dartsearch.net"), /^\/link\/click$/, ["ds_dest_url"]],
	[site("youtube.com"), /^\/redirect$/, ["q"]],
	[site("youtube.com"), /^\/attribution_link$/, ["u"]],
	[site("amazon.*", "amazon.com.*"), /^\/gp\/[rf]\.html$/, ["U"]],
	[site("amazon.*", "amazon.com.*"), /^\/sspa\/click$/, ["url"]],
	[site("linkedin.com"), /^\/(?:redir\/redirect|safety\/go)\/?$/, ["url"]],
	[site("out.reddit.com", "click.redditmail.com"), /^/, ["url"]],
	[site("steamcommunity.com"), /^\/linkfilter\/?$/, ["u", "url"]],
	[site("slack-redir.net"), /^\/link$/, ["url"]],
	[site("t.umblr.com"), /^\/redirect$/, ["z"]],
	[site("vk.com"), /^\/away\.php$/, ["to"]],
	[site("duckduckgo.com"), /^\/l\/$/, ["uddg"]],
	[site("gate.sc", "exactag.com", "mailtrack.io"), /^/, ["url"]],
	[site("track.adform.net"), /^\/C\//, ["ckurl"]],
	// link scanners of company mail servers, they contain the recipient's address
	[site("safelinks.protection.outlook.com"), /^\/$/, ["url"]],
]

/** Redirects with the destination in the path. Senders use them with their own domains, so only the path is checked. */
const PATH_REDIRECTS: ReadonlyArray<[RegExp, (match: RegExpMatchArray) => string | null]> = [
	// Amazon SES (awstrack.me) and AWS-based services: /L0/https:%2F%2Fexample.com%2F/1/<id>/<signature>
	[/^\/C?L0\/(https?(?::|%3A)[^/]+)\//i, ([, target]) => decodeURIComponent(target)],
	// Mailjet: /lnk/<id>/<n>/<signature>/<base64>
	[/^\/lnk\/.+\/(aHR0c[\w-]+=*)$/, ([, target]) => decodeBase64(target)],
	// Sailthru: /click/<id>/<base64>/<signature>
	[/^\/click\/[\d.]+\/(aHR0c[\w-]+=*)\//, ([, target]) => decodeBase64(target)],
	// Customer.io: /e/c/<base64 of {"href": …}>/<signature>
	[/^\/e\/c\/(eyJ[\w-]+=*)\//, ([, data]) => JSON.parse(decodeBase64(data)).href],
	// Substack: /redirect/2/<base64 of {"e": …}>.<signature>
	[/^\/redirect\/2\/(eyJ[\w-]+=*)/, ([, data]) => JSON.parse(decodeBase64(data)).e],
]

/** Links to unsubscribe may need the recipient's id, and removing parameters would break signed links. */
const KEEP_PARAMS = /unsub|opt-?out|abmeld|abbestell|desinscri|desabonn|disiscri|[?&](?:x-amz-)?(?:signature|sig|hmac)=/i

/** Some trackers are nested, e.g. a newsletter service's link to an ad redirect. */
const MAX_REDIRECTS = 5

/**
 * Removes tracking from the given links in place.
 * @return the links as they were before, for the phishing check: it compares them to reported links
 */
export function cleanLinks(links: ReadonlyArray<HTMLElement>): Array<HTMLElement> {
	return links.map((link) => {
		const href = link.getAttribute("href")
		const cleaned = href && cleanUrl(href)
		if (!cleaned || cleaned === href) return link
		const original = link.cloneNode(true) as HTMLElement
		link.setAttribute("href", cleaned)
		return original
	})
}

export function cleanUrl(href: string): string {
	let cleaned = href.trim()
	if (!/^https?:\/\//i.test(cleaned)) return href
	try {
		for (let i = 0; i < MAX_REDIRECTS; i++) {
			const target = redirectTarget(new URL(cleaned))
			if (target == null) break
			cleaned = target
		}
		return removeTrackingParams(cleaned)
	} catch (e) {
		// not a valid URL, leave it to the browser
		return href
	}
}

function redirectTarget(url: URL): string | null {
	try {
		const target = findRedirectTarget(url)
		if (typeof target !== "string") return null
		// a few sites redirect to their own pages with just the path
		const absolute = /^\/(?!\/)/.test(target) ? url.origin + target : target
		return /^https?:\/\//i.test(absolute) && new URL(absolute).hostname.includes(".") ? absolute : null
	} catch (e) {
		// looks like a tracker we know but isn't, so it stays
		return null
	}
}

function findRedirectTarget(url: URL): string | null {
	for (const [hosts, path, params] of PARAM_REDIRECTS) {
		if (hosts.test(url.hostname) && path.test(url.pathname)) {
			const target = params.map((name) => getParam(url, name)).find((value) => value != null)
			if (target != null) return target
		}
	}
	for (const [path, decode] of PATH_REDIRECTS) {
		const match = url.pathname.match(path)
		if (match) return decode(match)
	}
	// Mandrill: ?p=<base64 of {"p": "{\"url\": …}"}>
	if (site("mandrillapp.com").test(url.hostname) && url.pathname.startsWith("/track/click")) {
		return JSON.parse(JSON.parse(decodeBase64(getParam(url, "p") ?? "")).p).url
	}
	// Postmark: /3s/example.com%2Fpath/<id>/…, the "s" stands for https
	const postmark = site("click.pstmrk.it").test(url.hostname) && url.pathname.match(/^\/\d(s?)[a-z]*\/([^/]+)\//)
	if (postmark) {
		return `http${postmark[1]}://${decodeURIComponent(postmark[2])}`
	}
	// Proofpoint: v3 has the plain URL between underscores unless it had special characters, which are cut out as "*"
	const proofpoint = site("urldefense.com", "urldefense.proofpoint.com").test(url.hostname) && url.href.match(/\/v3\/__(https?:\/\/[^*]+?)__;/)
	if (proofpoint) {
		return proofpoint[1]
	}
	return null
}

/** Unlike URLSearchParams, this keeps a "+" in the destination. */
function getParam(url: URL, name: string): string | null {
	const param = url.search
		.slice(1)
		.split("&")
		.find((p) => p.startsWith(`${name}=`))
	return param == null ? null : decodeURIComponent(param.slice(name.length + 1))
}

function decodeBase64(encoded: string): string {
	return utf8Uint8ArrayToString(base64ToUint8Array(base64UrlToBase64(encoded.replace(/=+$/, ""))))
}

/** Works on the string so that everything that stays is left exactly as the sender wrote it. */
function removeTrackingParams(href: string): string {
	if (KEEP_PARAMS.test(href)) return href
	const { hostname } = new URL(href)
	const siteParams = SITE_PARAMS.filter(([hosts]) => hosts.test(hostname)).map(([_, params]) => params)

	const isTracking = (param: string) => {
		// some senders escape "&" twice
		const name = param
			.split("=")[0]
			.replace(/^(?:amp;)+/, "")
			.replace(/%24/g, "$")
		return param.includes("=") && (TRACKING_PARAMS.test(name) || siteParams.some((p) => p.test(name)))
	}
	/** @param part the query or fragment, including the leading "?" or "#" */
	const clean = (part: string) => {
		const params = part.slice(1).split("&")
		const kept = params.filter((param) => !isTracking(param))
		if (kept.length === params.length) return part
		return kept.length > 0 ? part[0] + kept.join("&") : ""
	}

	const [, base, query = "", fragment = ""] = href.match(/^([^?#]*)(\?[^#]*)?(#.*)?$/s)!
	const cleanBase = site("amazon.*", "amazon.com.*").test(hostname) ? base.replace(/\/ref=[^/]*/, "") : base
	return cleanBase + clean(query) + clean(fragment)
}

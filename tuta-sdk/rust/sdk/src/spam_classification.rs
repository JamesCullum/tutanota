mod farmhash;
pub mod filter;
mod html_entities;
pub mod model;
pub mod preprocess;

use preprocess::extract_server_classifiers;

pub const SERVER_CLASSIFIERS_TO_TRUST: &[i64] = &[27, 5, 6, 34, 4, 28, 23, 14, 26, 2, 8, 22];

// these take priority over the sender checks
const CUSTOMER_SPAM_RULES_CLASSIFIER: i64 = 5;
const UNDISCLOSED_CLASSIFIER22: i64 = 22;

const PHISHING_STATUS_SUSPICIOUS: i64 = 1;

mod inbox_rule_type {
	pub const FROM_EQUALS: &str = "0";
	pub const RECIPIENT_TO_EQUALS: &str = "1";
	pub const RECIPIENT_CC_EQUALS: &str = "2";
	pub const RECIPIENT_BCC_EQUALS: &str = "3";
	pub const SUBJECT_CONTAINS: &str = "4";
	pub const MAIL_HEADER_CONTAINS: &str = "5";
	pub const RECIPIENT_ANY_EQUALS: &str = "6";
	pub const HAS_ATTACHMENT: &str = "7";
	pub const HAS_NO_ATTACHMENT: &str = "8";
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SourceFolder {
	Inbox,
	Spam,
	Other,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum MailFromSelf {
	#[default]
	No,
	Authenticated,
	Spoofed,
}

#[derive(Debug, Clone, Copy, Default)]
pub struct SenderTrust {
	pub is_contact: bool,
	pub from_self: MailFromSelf,
	pub is_tuta_team: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum RuleMatch {
	Match,
	NoMatch,
	Unknown,
}

pub struct InboxRuleCheck {
	pub matches: RuleMatch,
	pub exclude_from_spam_filter: bool,
}

pub struct NewMailFacts<'a> {
	pub source_folder: SourceFolder,
	pub phishing_status: i64,
	pub server_classification_data: Option<&'a str>,
	pub sender_trust: SenderTrust,
	pub details_authenticated: bool,
	pub strict_spam_filter: bool,
	pub inbox_rules: Vec<InboxRuleCheck>,
	pub model_says_spam: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SpamDecisionReason {
	NotInInboxOrSpam,
	ExcludedByInboxRule,
	Phishing,
	TrustedSender,
	SpoofedSender,
	StrictSpamFilter,
	TrustedServerClassifier,
	ClientModel,
	NoModel,
}

// mirrors SpamClassificationHandler.getSkipClientClassificationReason and ProcessInboxHandler.handleIncomingMail
pub fn decide(facts: &NewMailFacts) -> (bool, SpamDecisionReason) {
	if facts.source_folder == SourceFolder::Other {
		return (false, SpamDecisionReason::NotInInboxOrSpam);
	}
	let in_spam = facts.source_folder == SourceFolder::Spam;
	let server_classifier = facts.server_classification_data.and_then(|data| {
		extract_server_classifiers(data)
			.into_iter()
			.next()
			.flatten()
	});
	let trust = &facts.sender_trust;

	// inbox rules are only consulted when the mail ends up in the inbox or was classified by the model
	if facts.phishing_status == PHISHING_STATUS_SUSPICIOUS {
		return (true, SpamDecisionReason::Phishing);
	}
	if matches!(
		server_classifier,
		Some(CUSTOMER_SPAM_RULES_CLASSIFIER | UNDISCLOSED_CLASSIFIER22)
	) {
		return (in_spam, SpamDecisionReason::TrustedServerClassifier);
	}
	if trust.from_self == MailFromSelf::Authenticated || trust.is_contact || trust.is_tuta_team {
		return (false, SpamDecisionReason::TrustedSender);
	}
	if trust.from_self == MailFromSelf::Spoofed {
		return (true, SpamDecisionReason::SpoofedSender);
	}
	if facts.strict_spam_filter && !facts.details_authenticated {
		return (true, SpamDecisionReason::StrictSpamFilter);
	}
	if server_classifier.is_some_and(|c| SERVER_CLASSIFIERS_TO_TRUST.contains(&c)) {
		return (in_spam, SpamDecisionReason::TrustedServerClassifier);
	}

	// InboxRuleHandler applies the first matching rule; an unknown excluding rule is assumed to match
	for rule in &facts.inbox_rules {
		match (&rule.matches, rule.exclude_from_spam_filter) {
			(RuleMatch::Match | RuleMatch::Unknown, true) => {
				return (false, SpamDecisionReason::ExcludedByInboxRule)
			},
			(RuleMatch::Match, false) => break,
			_ => continue,
		}
	}

	let reason = if facts.model_says_spam.is_some() {
		SpamDecisionReason::ClientModel
	} else {
		SpamDecisionReason::NoModel
	};
	(facts.model_says_spam.unwrap_or(false), reason)
}

fn is_regular_expression(value: &str) -> bool {
	if value.len() < 2 || !value.starts_with('/') {
		return false;
	}
	if value.ends_with('/') {
		return true;
	}
	// /^\/.*\/(?!.*(.)\1)[gimsuy]+$/
	match value.rfind('/') {
		Some(i) if i > 0 => {
			let flags = &value[i + 1..];
			!flags.is_empty()
				&& flags.chars().all(|c| "gimsuy".contains(c))
				&& !flags.as_bytes().windows(2).any(|w| w[0] == w[1])
		},
		_ => false,
	}
}

fn check_email_addresses<'a>(
	addresses: impl IntoIterator<Item = &'a str>,
	value: &str,
) -> RuleMatch {
	if is_regular_expression(value) {
		return RuleMatch::Unknown;
	}
	let value_is_domain = !value.contains('@');
	let matched = addresses.into_iter().any(|address| {
		let clean = address.trim().to_lowercase();
		if value_is_domain {
			clean.split('@').nth(1) == Some(value)
		} else {
			clean == value
		}
	});
	if matched {
		RuleMatch::Match
	} else {
		RuleMatch::NoMatch
	}
}

fn check_contains(text: &str, value: &str) -> RuleMatch {
	if text.contains(value) {
		RuleMatch::Match
	} else if is_regular_expression(value) {
		RuleMatch::Unknown
	} else {
		RuleMatch::NoMatch
	}
}

pub struct InboxRuleSubject<'a> {
	pub from: Vec<&'a str>,
	pub to: Vec<&'a str>,
	pub cc: Vec<&'a str>,
	pub bcc: Vec<&'a str>,
	pub subject: &'a str,
	pub headers: Option<&'a str>,
	pub has_attachments: bool,
}

pub fn check_inbox_rule(rule_type: &str, value: &str, mail: &InboxRuleSubject) -> RuleMatch {
	match rule_type {
		inbox_rule_type::FROM_EQUALS => check_email_addresses(mail.from.iter().copied(), value),
		inbox_rule_type::RECIPIENT_TO_EQUALS => {
			check_email_addresses(mail.to.iter().copied(), value)
		},
		inbox_rule_type::RECIPIENT_CC_EQUALS => {
			check_email_addresses(mail.cc.iter().copied(), value)
		},
		inbox_rule_type::RECIPIENT_BCC_EQUALS => {
			check_email_addresses(mail.bcc.iter().copied(), value)
		},
		inbox_rule_type::RECIPIENT_ANY_EQUALS => check_email_addresses(
			mail.to.iter().chain(&mail.cc).chain(&mail.bcc).copied(),
			value,
		),
		inbox_rule_type::SUBJECT_CONTAINS => check_contains(mail.subject, value),
		inbox_rule_type::MAIL_HEADER_CONTAINS => match mail.headers {
			Some(headers) => check_contains(headers, value),
			None => RuleMatch::NoMatch,
		},
		inbox_rule_type::HAS_ATTACHMENT => bool_match(mail.has_attachments),
		inbox_rule_type::HAS_NO_ATTACHMENT => bool_match(!mail.has_attachments),
		_ => RuleMatch::NoMatch,
	}
}

fn bool_match(matches: bool) -> RuleMatch {
	if matches {
		RuleMatch::Match
	} else {
		RuleMatch::NoMatch
	}
}

/// an expanded inbox rule matches if all of its conditions match, see ExpandedInboxRuleHandler
pub fn check_expanded_inbox_rule<'r>(
	conditions: impl IntoIterator<Item = (&'r str, &'r str)>,
	mail: &InboxRuleSubject,
) -> RuleMatch {
	let mut result = None;
	for (rule_type, value) in conditions {
		match check_inbox_rule(rule_type, value, mail) {
			RuleMatch::NoMatch => return RuleMatch::NoMatch,
			RuleMatch::Unknown => result = Some(RuleMatch::Unknown),
			RuleMatch::Match => {
				result.get_or_insert(RuleMatch::Match);
			},
		}
	}
	result.unwrap_or(RuleMatch::NoMatch)
}

#[cfg(test)]
mod tests {
	use super::*;

	fn facts() -> NewMailFacts<'static> {
		NewMailFacts {
			source_folder: SourceFolder::Inbox,
			phishing_status: 0,
			server_classification_data: None,
			sender_trust: SenderTrust::default(),
			details_authenticated: true,
			strict_spam_filter: false,
			inbox_rules: vec![],
			model_says_spam: Some(true),
		}
	}

	#[test]
	fn model_spam_in_inbox_is_spam() {
		assert_eq!(decide(&facts()), (true, SpamDecisionReason::ClientModel));
	}

	#[test]
	fn model_ham_is_not_spam() {
		let f = NewMailFacts {
			model_says_spam: Some(false),
			..facts()
		};
		assert_eq!(decide(&f), (false, SpamDecisionReason::ClientModel));
	}

	#[test]
	fn no_model_is_not_spam_even_in_spam_folder() {
		let f = NewMailFacts {
			model_says_spam: None,
			source_folder: SourceFolder::Spam,
			..facts()
		};
		assert_eq!(decide(&f), (false, SpamDecisionReason::NoModel));
	}

	#[test]
	fn trusted_sender_wins_over_model() {
		for trust in [
			SenderTrust {
				is_contact: true,
				..Default::default()
			},
			SenderTrust {
				from_self: MailFromSelf::Authenticated,
				..Default::default()
			},
			SenderTrust {
				is_tuta_team: true,
				..Default::default()
			},
		] {
			let f = NewMailFacts {
				sender_trust: trust,
				..facts()
			};
			assert_eq!(decide(&f), (false, SpamDecisionReason::TrustedSender));
		}
	}

	#[test]
	fn phishing_is_spam_even_from_contact() {
		let f = NewMailFacts {
			phishing_status: 1,
			model_says_spam: Some(false),
			sender_trust: SenderTrust {
				is_contact: true,
				..Default::default()
			},
			..facts()
		};
		assert_eq!(decide(&f), (true, SpamDecisionReason::Phishing));
	}

	#[test]
	fn spoofed_self_is_spam() {
		let f = NewMailFacts {
			sender_trust: SenderTrust {
				from_self: MailFromSelf::Spoofed,
				..Default::default()
			},
			model_says_spam: Some(false),
			..facts()
		};
		assert_eq!(decide(&f), (true, SpamDecisionReason::SpoofedSender));
	}

	#[test]
	fn strict_filter_moves_unauthenticated_mails_unless_trusted() {
		let f = NewMailFacts {
			strict_spam_filter: true,
			details_authenticated: false,
			model_says_spam: Some(false),
			..facts()
		};
		assert_eq!(decide(&f), (true, SpamDecisionReason::StrictSpamFilter));
		let f = NewMailFacts {
			sender_trust: SenderTrust {
				is_tuta_team: true,
				..Default::default()
			},
			..f
		};
		assert_eq!(decide(&f), (false, SpamDecisionReason::TrustedSender));
		let f = NewMailFacts {
			strict_spam_filter: true,
			model_says_spam: Some(false),
			..facts()
		};
		assert_eq!(decide(&f), (false, SpamDecisionReason::ClientModel));
	}

	#[test]
	fn priority_server_classifiers_win_over_trusted_sender() {
		for data in ["1,5", "1,22:0,3"] {
			let f = NewMailFacts {
				server_classification_data: Some(data),
				source_folder: SourceFolder::Spam,
				sender_trust: SenderTrust {
					is_contact: true,
					..Default::default()
				},
				..facts()
			};
			assert_eq!(
				decide(&f),
				(true, SpamDecisionReason::TrustedServerClassifier)
			);
		}
	}

	#[test]
	fn spam_verdicts_ignore_excluding_inbox_rules() {
		let f = NewMailFacts {
			phishing_status: 1,
			inbox_rules: vec![InboxRuleCheck {
				matches: RuleMatch::Match,
				exclude_from_spam_filter: true,
			}],
			..facts()
		};
		assert_eq!(decide(&f), (true, SpamDecisionReason::Phishing));
	}

	#[test]
	fn trusted_server_classifier_keeps_folder() {
		let f = NewMailFacts {
			server_classification_data: Some("0,6:1,3"),
			..facts()
		};
		assert_eq!(
			decide(&f),
			(false, SpamDecisionReason::TrustedServerClassifier)
		);
		let f = NewMailFacts {
			server_classification_data: Some("1,6"),
			source_folder: SourceFolder::Spam,
			model_says_spam: Some(false),
			..facts()
		};
		assert_eq!(
			decide(&f),
			(true, SpamDecisionReason::TrustedServerClassifier)
		);
		// only the first server classifier counts
		for data in ["1,3", "0,3:1,6"] {
			let f = NewMailFacts {
				server_classification_data: Some(data),
				..facts()
			};
			assert_eq!(decide(&f), (true, SpamDecisionReason::ClientModel));
		}
	}

	#[test]
	fn other_folders_are_never_spam() {
		let f = NewMailFacts {
			source_folder: SourceFolder::Other,
			phishing_status: 1,
			..facts()
		};
		assert_eq!(decide(&f), (false, SpamDecisionReason::NotInInboxOrSpam));
	}

	#[test]
	fn inbox_rules_first_match_wins_and_unknown_fails_open() {
		let rule = |matches, exclude| InboxRuleCheck {
			matches,
			exclude_from_spam_filter: exclude,
		};
		let f = NewMailFacts {
			inbox_rules: vec![rule(RuleMatch::Match, false), rule(RuleMatch::Match, true)],
			..facts()
		};
		assert_eq!(decide(&f).0, true);
		let f = NewMailFacts {
			inbox_rules: vec![
				rule(RuleMatch::NoMatch, false),
				rule(RuleMatch::Match, true),
			],
			..facts()
		};
		assert_eq!(decide(&f), (false, SpamDecisionReason::ExcludedByInboxRule));
		let f = NewMailFacts {
			inbox_rules: vec![rule(RuleMatch::Unknown, true)],
			..facts()
		};
		assert_eq!(decide(&f), (false, SpamDecisionReason::ExcludedByInboxRule));
		let f = NewMailFacts {
			inbox_rules: vec![
				rule(RuleMatch::Unknown, false),
				rule(RuleMatch::Match, true),
			],
			..facts()
		};
		assert_eq!(decide(&f), (false, SpamDecisionReason::ExcludedByInboxRule));
	}

	#[test]
	fn inbox_rule_matching() {
		let mail = InboxRuleSubject {
			from: vec!["Shop@Example.com"],
			to: vec!["me@tuta.com"],
			cc: vec![],
			bcc: vec![],
			subject: "Your Order",
			headers: Some("X-Foo: bar"),
			has_attachments: false,
		};
		assert_eq!(
			check_inbox_rule("0", "shop@example.com", &mail),
			RuleMatch::Match
		);
		assert_eq!(
			check_inbox_rule("0", "example.com", &mail),
			RuleMatch::Match
		);
		assert_eq!(
			check_inbox_rule("0", "other.com", &mail),
			RuleMatch::NoMatch
		);
		assert_eq!(check_inbox_rule("0", "/shop/", &mail), RuleMatch::Unknown);
		assert_eq!(
			check_inbox_rule("1", "me@tuta.com", &mail),
			RuleMatch::Match
		);
		assert_eq!(
			check_inbox_rule("2", "me@tuta.com", &mail),
			RuleMatch::NoMatch
		);
		assert_eq!(check_inbox_rule("4", "Order", &mail), RuleMatch::Match);
		assert_eq!(check_inbox_rule("4", "order", &mail), RuleMatch::NoMatch);
		assert_eq!(check_inbox_rule("4", "/order/i", &mail), RuleMatch::Unknown);
		assert_eq!(check_inbox_rule("5", "X-Foo", &mail), RuleMatch::Match);
		assert_eq!(
			check_inbox_rule("6", "me@tuta.com", &mail),
			RuleMatch::Match
		);
		assert_eq!(check_inbox_rule("7", "", &mail), RuleMatch::NoMatch);
		assert_eq!(check_inbox_rule("8", "", &mail), RuleMatch::Match);
		assert_eq!(check_inbox_rule("9", "", &mail), RuleMatch::NoMatch);

		let expanded = |conditions: &[(&'static str, &'static str)]| {
			check_expanded_inbox_rule(conditions.iter().copied(), &mail)
		};
		assert_eq!(expanded(&[]), RuleMatch::NoMatch);
		assert_eq!(
			expanded(&[("0", "example.com"), ("4", "Order")]),
			RuleMatch::Match
		);
		assert_eq!(
			expanded(&[("0", "example.com"), ("4", "Invoice")]),
			RuleMatch::NoMatch
		);
		assert_eq!(
			expanded(&[("0", "/shop/"), ("4", "Order")]),
			RuleMatch::Unknown
		);
		assert_eq!(
			expanded(&[("0", "/shop/"), ("4", "Invoice")]),
			RuleMatch::NoMatch
		);
	}

	#[test]
	fn regular_expression_detection() {
		assert!(is_regular_expression("/abc/"));
		assert!(is_regular_expression("/abc/gi"));
		assert!(!is_regular_expression("/abc/gg"));
		assert!(!is_regular_expression("abc"));
		assert!(!is_regular_expression("/abc"));
	}
}

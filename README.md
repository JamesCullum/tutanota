<div align="center">
	<img src="resources/images/pulse-icon.svg" alt="Pulse for Tuta logo" width="128">
	<h1>Pulse for Tuta</h1>
	<p><b>An alternative Android client for your Tuta Mail account, with the features you've been missing.</b></p>
	<p>
		<a href="https://github.com/JamesCullum/tutanota/releases/latest"><b>Download the latest APK</b></a>
		·
		Android
		·
		Updated daily
	</p>
</div>

Pulse for Tuta is an unofficial client for Tuta Mail. It's built from the official Tuta Android app and adds a handful
of extra features on top. Log in with your existing Tuta account: your mails, contacts and settings stay at Tuta,
end-to-end encrypted exactly as before, and everything keeps working with Tuta's own apps.

Every day, a build checks for new official Tuta releases, adds the Pulse features on top and publishes the result. You
get Tuta's updates within a day, with the extras included. The [release notes](https://github.com/JamesCullum/tutanota/releases)
include Tuta's own changelog, so you can see what's new in each version.

## Features

### 🔕 Quiet spam

Tuta's spam filter moves junk out of your inbox, but your phone still buzzes for it first. Pulse runs the same spam
check before the notification appears, so mails that are about to land in spam don't ring at all. Your inbox rules,
contacts and Tuta's stricter spam setting are all respected.

### 🔍 Search your whole mailbox

On free accounts, the official app only searches the last 28 days, even though it already keeps your entire mailbox on
the device. Pulse lets you search all of it, as far back as you like.

### 📤 Send through your other mail accounts

Have an address at web.de, GMX, Gmail, Outlook or another provider? Add it under **Settings → Email → Senders via
SMTP** and pick it as the sender when you write a mail. Pulse sends it directly through that provider, from that
address, while you keep writing in the app you're used to.

- A copy goes to your own Tuta address in BCC, so the conversation stays in your Tuta mailbox. You can remove it for
  any mail.
- Server settings for common providers fill in automatically. Usually you only enter the address and password.
- Your SMTP password stays encrypted on your phone and is never sent to Tuta.

### 🧹 Links without tracking

Newsletters and shops put tracking into almost every link. Pulse cleans the links in a mail when you open it, right on
your phone:

- Tracking parameters are removed, for example `utm_source`, `fbclid` and `gclid`, as well as the ones Amazon, eBay,
  LinkedIn, YouTube and others use.
- Click trackers are skipped where the link contains its real destination, for example those of Google, Facebook,
  Amazon, Mailjet and Outlook Safe Links. Some services only put a random ID in the link; those can't be skipped.
- Unsubscribe links keep their parameters and affiliate links stay as they are, so signing off and cashback still work.

### 📱 Side by side with the official app

Pulse has its own name, icon and app ID, so you can keep the official Tuta app installed next to it.

## Install

1. Download the APK from the [latest release](https://github.com/JamesCullum/tutanota/releases/latest).
2. Install it and log in with your Tuta account.

Updates install over each other. Each release lists the official Tuta version it's based on and what changed in it, and a
`SHA256SUMS` file lets you check the download.

## How it works

Pulse keeps its changes small and separate from Tuta's code, so each official release can be patched automatically. The
build starts from the official release tag, applies the Pulse changes and runs their tests, then publishes the APK. You
can follow every step in the [build workflow](.github/workflows/build.yml) and see each change in the
[commit history](https://github.com/JamesCullum/tutanota/commits/patched).

## Good to know

- Pulse for Tuta is an unofficial community project. It is not made, endorsed or supported by Tuta (Tutao GmbH). Please
  don't contact Tuta's support about Pulse; open an issue here instead.
- If Pulse runs into an error, its error report opens as a prefilled issue here, which you can check before
  submitting. Reports don't go to Tuta.
- Pulse's own texts are translated into every language the Tuta app offers.
- Like the official app, Pulse links to Tuta's website in a few places, for example for help pages or your plan. Pulse
  tells you each time before such a link opens.
- Tuta and Tuta Mail are trademarks of Tutao GmbH. They're used here only to say which service Pulse works with.
- Pulse is free software under the [GNU GPL v3](LICENSE.txt), like the Tuta app it's built from. Tuta's source code is
  at [tutao/tutanota](https://github.com/tutao/tutanota).

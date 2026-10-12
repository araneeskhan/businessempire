// ─────────────────────────────────────────────────────────────────────────────
// LEGAL DOCUMENTS — Privacy Policy & Terms of Service, rendered in-app.
//
// These used to be external links (`PRIVACY_URL`/`TERMS_URL` in
// SettingsScreen.tsx) pointed at `https://example.com/...` — a placeholder
// that was never replaced, so tapping either row sent the player to IANA's
// reserved example domain. Rendering the real text in-app (LegalDocumentScreen)
// means there is no external host to go stale or 404, and it works offline.
//
// Content is data here and dumb in the screen on purpose — same split as every
// other catalog in `src/data/` — so updating a clause is a text edit, never a
// layout change.
//
// ⚠️ This is drafted to accurately describe what the app in THIS REPO actually
// does (Supabase auth + optional cloud save, a public leaderboard keyed to a
// chosen username, AsyncStorage local persistence, Sentry crash reporting,
// consent-gated aggregate gameplay analytics, LevelPlay-mediated ads
// (which collect the device Advertising ID — see §1), no in-app purchases for
// real money, a fictional crime-satire setting). It is not a substitute for
// review by a lawyer
// licensed in the developer's jurisdiction before shipping to app stores —
// COMPANY_NAME, jurisdiction/governing law, and the support email below are
// the fields most likely to need a real value swapped in.
// ─────────────────────────────────────────────────────────────────────────────

export const COMPANY_NAME = 'Business Empire';
/**
 * ⚠️ THIS ADDRESS MUST ACTUALLY RECEIVE MAIL, AND ONE HERE DID NOT.
 *
 * It shipped as `support@businessempire.game` — a domain that was never
 * registered. No MX, no A record, so every message bounced: Play's own
 * reviewer contact, every support request, and §11's route for GDPR
 * data-subject requests, which an EU-established developer is obliged to
 * answer. A plausible-looking address on a domain nobody owns is worse than
 * an obviously personal one, because nothing about it looks wrong.
 *
 * `scripts/preflight.mjs` now resolves this domain and HARD-FAILS a release
 * build if it cannot accept mail, so the same thing cannot ship twice. If this
 * ever moves to a real branded domain, change it here only — the in-app
 * Settings row, both legal documents and the generated pages under `docs/` all
 * read this constant, and `npm run build:legal` republishes the hosted copies.
 */
export const SUPPORT_EMAIL = 'bachashai@gmail.com';
export const LEGAL_LAST_UPDATED = 'October 11, 2026';
/**
 * The developer is established in France — which is also the identity the Play
 * Console account is verified under, and those two must not disagree.
 *
 * ⚠️ Being EU-established is not just a word in §13. It makes GDPR apply to
 * this app directly (not merely to EU *players*), and §13's consumer-protection
 * carve-out is load-bearing rather than boilerplate: French and EU consumer law
 * gives a consumer the right to sue in their own local court regardless of what
 * a contract says, so a clause claiming otherwise is void, not merely ignored.
 */
export const GOVERNING_LAW = 'France';

export interface LegalSection {
  heading: string;
  /** One or more paragraphs. A bare string with no bullets. */
  body: string[];
  /** Optional bullet list rendered after `body`. */
  bullets?: string[];
}

export interface LegalDoc {
  title: string;
  intro: string[];
  sections: LegalSection[];
}

// ─────────────────────────────────────────────────────────────────────────────
// PRIVACY POLICY
// ─────────────────────────────────────────────────────────────────────────────
export const PRIVACY_POLICY: LegalDoc = {
  title: 'Privacy Policy',
  intro: [
    `This Privacy Policy explains how ${COMPANY_NAME} ("the Game", "we", "us", or "our") collects, uses, stores, and protects information when you play Business Empire (the "Game"), a mobile and web idle-tycoon game. It applies to every version of the Game distributed through any app store or web build.`,
    'We built the Game so that you can play the entire single-player experience without ever creating an account. Cloud save, the leaderboard, Community, and cross-device sync are account features you choose to use. What we collect depends on those choices.',
  ],
  sections: [
    {
      heading: '1. Information We Collect',
      body: [
        'We collect information in three ways: information you provide directly, information generated automatically by gameplay, and information collected automatically by the technical services the Game relies on.',
      ],
      bullets: [
        'Account information — if you create an account or sign in with Google, we (via our backend provider, Supabase) receive your email address, a hashed password or OAuth token, and the display username you choose. If you play as a Guest, none of this is collected and no account is created.',
        'Save data — your progress (in-game currency, properties, upgrades, prestige level, achievements, and similar game state) is stored locally on your device at all times. If you enable cloud save, an encrypted copy of this same save data is also stored on our backend so you can restore it on another device.',
        'Public leaderboard data — if you opt into the leaderboard, your chosen username and in-game net worth are visible to other players. We do not display your email address, real name, or any other account information on the leaderboard.',
        'Community identity — signed-in accounts appear in the player directory with their username, public player code, empire name, avatar and account join date. Guests do not have a public player identity. Email addresses, authentication IDs and private save data are not shown in the directory.',
        'Friends and messages — we store friend requests, friendships, blocks, reports and messages for account-based Community features. Messages are available to the conversation participants, not to the public directory. Players can block or report abusive contact.',
        'Diagnostic and crash data — we use Sentry, a third-party crash-reporting service, to automatically capture technical details (device model, OS version, app version, and the state of the app) when the Game crashes or encounters an error, so we can fix it. We configure Sentry not to collect personally identifiable information by default.',
        'Gameplay analytics — with analytics enabled in Settings, signed-in players can submit limited gameplay event and category counts to our Supabase backend. Aggregate records contain no names, messages, financial balances or player IDs. A separate private submission budget uses your account ID and a time window to limit excessive requests. Guests do not submit gameplay analytics. You can disable analytics at any time in Settings.',
        'Advertising data — the Game uses Unity LevelPlay mediation with ironSource Ads and Unity Ads for optional rewarded videos, occasional interstitials at level-up breaks, and a banner in the Gold Coins screen. When you open an advertising feature, these services may collect your device\'s Advertising ID (when available), IP address, device and app information, and ad-interaction data to deliver and measure ads and prevent fraud. Before initialization, we deny advertising consent, signal an opt-out of data sale or sharing, and request non-behavioral Unity ads; this does not eliminate all technical data collection. We do not send your email, profile name, empire name or game balances to the ad SDK. Rewarded videos are optional and every reward they accelerate is reachable without watching one. Interstitials never determine whether you receive your level-up reward. You can reset or delete your Advertising ID in Android Settings → Privacy → Ads. Unity describes its processing at https://unity.com/legal/game-player-and-app-user-privacy-policy.',
        'Device permissions — if you enable notifications, we schedule local, on-device reminders (for example, "your offline earnings are about to cap"). These notifications are generated entirely on your device and are never sent through a remote push server, and no data about you leaves your device to create them.',
      ],
    },
    {
      heading: '2. How We Use Information',
      body: ['We use the information described above only for the following purposes:'],
      bullets: [
        'To operate the features you choose to use — creating your account, saving and restoring progress across devices, displaying the leaderboard, and providing player discovery, friends and chats.',
        'To maintain and improve the Game — diagnosing crashes, fixing bugs, and understanding which features are popular or confusing so we can improve them.',
        'To communicate with you — responding to support requests you send us, and delivering the local, on-device reminders described above if you enable them.',
        'To keep the Game and its community fair and safe — for example, detecting abuse of the username system or the leaderboard.',
        'To show and measure the optional ads that fund the Game — selecting an ad, confirming you actually watched it before a reward is granted, enforcing the daily limits on how many rewards can be earned, and preventing ad fraud.',
      ],
    },
    {
      heading: '3. Legal Basis for Processing (EEA / UK Users)',
      body: [
        'If you are located in the European Economic Area or the United Kingdom, we process your information on the following legal bases: performance of a contract (to provide the account and cloud-save features you request), legitimate interests (to maintain, secure, and improve the Game), and consent (for optional features such as analytics and notifications, which you can withdraw at any time from Settings).',
      ],
    },
    {
      heading: '4. Data Sharing and Third Parties',
      body: [
        'We do not sell your personal information, and we do not share it with third parties for their own marketing purposes. We use a small number of service providers to operate the Game, and each of them processes data on our behalf, under their own privacy and security commitments:',
      ],
      bullets: [
        'Supabase — provides authentication and database hosting for accounts, cloud saves, the leaderboard and Community.',
        'Sentry — provides crash and error reporting so we can identify and fix technical problems.',
        'Unity LevelPlay, ironSource Ads and Unity Ads — mediate and serve rewarded videos, interstitial ads and a banner to support the Game. Their player privacy policy is available at https://unity.com/legal/game-player-and-app-user-privacy-policy.',
        'Your device\'s app store (Google Play or a web browser) — processes basic install and update information under its own privacy policy, entirely outside our control.',
      ],
    },
    {
      heading: '5. Data Retention',
      body: [
        'Local save data remains on your device until you uninstall the Game or clear its storage yourself. Cloud save data, account information, leaderboard entries and Community data are retained while your account remains active. If you delete your account (available from Settings → Account → Delete Account), the account, cloud save and associated Community records are removed, except where limited records must be retained for legal, security or fraud-prevention purposes.',
        'Crash and diagnostic data is retained by our crash-reporting provider for a limited rolling window (typically 90 days) before automatic deletion.',
      ],
    },
    {
      heading: '6. Your Rights and Choices',
      body: [
        'You have meaningful control over your own data at every point, without needing to contact us for most of it:',
      ],
      bullets: [
        'Play without an account. Guest mode gives you the complete single-player game with nothing sent to our servers.',
        'Turn off analytics and notifications at any time from Settings — these toggles take effect immediately.',
        'Delete your account and all associated cloud data at any time from Settings → Account, without needing to email support.',
        'Request a copy of the personal data we hold about you, or ask us to correct it, by contacting us at the email address in Section 11.',
        'Depending on your jurisdiction (including the EEA, UK, and California), you may have additional rights such as data portability, objection to processing, or lodging a complaint with a supervisory authority. We will honor legitimate requests to the extent required by applicable law.',
      ],
    },
    {
      heading: '7. Children\'s Privacy',
      body: [
        `${COMPANY_NAME} is a satirical business-simulation game rated for a general audience, but its crime-themed setting and fictional depictions of illicit activity mean it is not directed at, marketed to, or intended for use by children under 13 (or the applicable minimum age in your region). We do not knowingly collect personal information from children under that age. If you believe a child has provided us with personal information, please contact us at the email address in Section 11 and we will delete it promptly.`,
      ],
    },
    {
      heading: '8. Data Security',
      body: [
        'We use industry-standard technical and organizational measures to protect your information, including encrypted network connections (TLS) between the Game and our backend, encrypted storage of authentication credentials, and access controls limiting who can view account data. No method of electronic storage or transmission is ever 100% secure, and we cannot guarantee absolute security — but we treat safeguarding your data as a core responsibility, not an afterthought.',
      ],
    },
    {
      heading: '9. International Data Transfers',
      body: [
        'Our service providers may process and store data on servers located outside your country of residence, including in the United States. Where this occurs, we rely on our providers\' standard contractual safeguards and industry-standard security practices to protect your information consistently with this Policy, regardless of where it is processed.',
      ],
    },
    {
      heading: '10. Changes to This Policy',
      body: [
        `We may update this Privacy Policy from time to time to reflect changes in the Game, our practices, or legal requirements. If we make material changes, we will update the "Last Updated" date below and, where appropriate, notify you in-app. Continuing to use the Game after an update constitutes acceptance of the revised Policy.`,
      ],
    },
    {
      heading: '11. Contact Us',
      body: [
        `If you have questions about this Privacy Policy, want to exercise any of the rights described in Section 6, or want to report a concern, contact us at ${SUPPORT_EMAIL}. We aim to respond to all legitimate privacy requests within 30 days.`,
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// TERMS OF SERVICE
// ─────────────────────────────────────────────────────────────────────────────
export const TERMS_OF_SERVICE: LegalDoc = {
  title: 'Terms of Service',
  intro: [
    `These Terms of Service ("Terms") are a legal agreement between you and ${COMPANY_NAME} ("we", "us", or "our") governing your access to and use of Business Empire (the "Game"). By downloading, installing, accessing, or playing the Game, you agree to be bound by these Terms. If you do not agree, please do not use the Game.`,
  ],
  sections: [
    {
      heading: '1. Eligibility',
      body: [
        'You must be at least 13 years old (or the minimum age of digital consent in your country, if higher) to create an account or use the cloud-save and leaderboard features of the Game. Anyone may play the single-player, Guest-mode portion of the Game where local law and app-store policy permit, subject to any age rating applied by the distributing app store.',
      ],
    },
    {
      heading: '2. Fictional Content Disclaimer',
      body: [
        'Business Empire is a work of satire and fiction. It depicts a fictional criminal underworld, fictional businesses, fictional law-enforcement and legal systems, and fictional characters engaging in fictional illegal activity purely as game mechanics (for example: "crimes," "heists," "money laundering," and similar systems) for entertainment purposes only.',
        'Nothing in the Game is instructional, is intended to depict real people, organizations, or events, or should be read as an endorsement, encouragement, or how-to guide for any unlawful activity in the real world. All in-game currency, businesses, and property are entirely virtual and have no cash value, are not redeemable for real money or any other item of value, and exist only within the Game.',
      ],
    },
    {
      heading: '3. Accounts',
      body: [
        'You are not required to create an account to play the Game — a Guest mode is available with the full single-player experience. If you choose to create an account (including via email/password or a third-party sign-in provider), you are responsible for maintaining the confidentiality of your credentials and for all activity that occurs under your account. You agree to provide accurate information and to notify us promptly of any unauthorized use of your account.',
        'We reserve the right to suspend or terminate any account that we reasonably believe is being used in violation of these Terms, including abuse of the username system, the leaderboard, or any exploit of the Game\'s systems.',
      ],
    },
    {
      heading: '4. License to Use the Game',
      body: [
        `Subject to your compliance with these Terms, ${COMPANY_NAME} grants you a limited, non-exclusive, non-transferable, revocable license to download, install, and use the Game on a device you own or control, for your personal, non-commercial entertainment. This license does not grant you any ownership interest in the Game, its software, or any of its content.`,
      ],
      bullets: [
        'You may not copy, modify, distribute, sell, lease, reverse-engineer, or decompile the Game, in whole or in part, except to the extent expressly permitted by applicable law notwithstanding this restriction.',
        'You may not use the Game to violate any applicable law, to harass or harm another player, or to interfere with the normal operation of the Game or its backend services.',
        'You may not use automation, bots, scripts, memory editing, or other tools to gain an unfair advantage, manipulate the leaderboard, or otherwise cheat.',
      ],
    },
    {
      heading: '5. Virtual Items and In-Game Currency',
      body: [
        'The Game may include virtual currency, virtual property, and other virtual items that exist only within the Game (collectively, "Virtual Items"). Virtual Items have no monetary value, are not real currency or property of any kind, cannot be exchanged for real money, goods, or services, and are not transferable outside the Game. We may add, modify, or remove any Virtual Item, and may reset, rebalance, or wipe game progress (for example, as part of the Game\'s own "Prestige" or "Reset Progress" features, which you may choose to trigger yourself) at any time, without liability to you.',
        'As of this version, the Game does not sell Virtual Items or offer any in-app purchase for real money. If this changes in a future update, additional terms governing purchases will be presented to you before you are asked to pay anything, and your local app store\'s payment terms will also apply.',
      ],
    },
    {
      heading: '6. User Conduct',
      body: ['When choosing a username, interacting with the leaderboard or Community, or contacting support, you agree not to:'],
      bullets: [
        'Impersonate any person or entity, or misrepresent your affiliation with any person or entity.',
        'Choose a username or submit any content that is unlawful, harassing, hateful, sexually explicit, or otherwise objectionable.',
        'Attempt to gain unauthorized access to any account, system, or network connected to the Game.',
        'Exploit a bug or unintended behavior for personal advantage instead of reporting it to us.',
      ],
    },
    {
      heading: '7. Intellectual Property',
      body: [
        `The Game, including its software, design, artwork, text, and all other content (excluding third-party open-source components used under their own licenses), is owned by ${COMPANY_NAME} or its licensors and is protected by copyright, trademark, and other intellectual property laws. Except for the limited license granted in Section 4, no rights are transferred to you.`,
      ],
    },
    {
      heading: '8. Third-Party Services',
      body: [
        'The Game relies on third-party services (including Supabase for backend infrastructure and Sentry for crash reporting) to operate certain features. Your use of those features is also subject to the applicable third party\'s own terms, to the extent they apply to end users. We are not responsible for the availability or performance of third-party services outside our control.',
      ],
    },
    {
      heading: '9. Disclaimer of Warranties',
      body: [
        'THE GAME IS PROVIDED "AS IS" AND "AS AVAILABLE," WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED, OR STATUTORY, INCLUDING WITHOUT LIMITATION IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE GAME WILL BE UNINTERRUPTED, ERROR-FREE, OR THAT ANY SAVED PROGRESS WILL NEVER BE LOST, ALTHOUGH WE TAKE REASONABLE STEPS TO PREVENT DATA LOSS.',
      ],
    },
    {
      heading: '10. Limitation of Liability',
      body: [
        `TO THE MAXIMUM EXTENT PERMITTED BY LAW, ${COMPANY_NAME.toUpperCase()} SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF DATA, PROGRESS, OR VIRTUAL ITEMS, ARISING OUT OF OR RELATED TO YOUR USE OF THE GAME, EVEN IF WE HAVE BEEN ADVISED OF THE POSSIBILITY OF SUCH DAMAGES. OUR TOTAL LIABILITY FOR ANY CLAIM ARISING FROM THESE TERMS OR THE GAME SHALL NOT EXCEED THE GREATER OF (A) THE AMOUNT YOU PAID US IN THE 12 MONTHS BEFORE THE CLAIM AROSE, OR (B) TEN U.S. DOLLARS ($10), AS THE GAME IS FREE TO PLAY AS OF THIS VERSION. SOME JURISDICTIONS DO NOT ALLOW THE EXCLUSION OR LIMITATION OF CERTAIN DAMAGES, SO SOME OF THE ABOVE LIMITATIONS MAY NOT APPLY TO YOU.`,
      ],
    },
    {
      heading: '11. Termination',
      body: [
        'You may stop using the Game and delete your account at any time from Settings → Account. We may suspend or terminate your access to the Game or any account at any time, with or without notice, if we reasonably believe you have violated these Terms, engaged in fraud or abuse, or if we discontinue the Game entirely. Sections of these Terms that by their nature should survive termination (including Sections 5, 7, 9, 10, and 13) will survive.',
      ],
    },
    {
      heading: '12. Changes to the Game and These Terms',
      body: [
        `We may update, modify, or discontinue any feature of the Game, and may update these Terms, at any time. If we make material changes to these Terms, we will update the "Last Updated" date below and, where appropriate, notify you in-app before the changes take effect. Your continued use of the Game after a change takes effect constitutes your acceptance of the revised Terms.`,
      ],
    },
    {
      heading: '13. Governing Law and Disputes',
      body: [
        `These Terms are governed by the laws of ${GOVERNING_LAW}, without regard to its conflict-of-law principles. Any dispute arising from these Terms or the Game will be resolved in the courts of that jurisdiction, except where applicable consumer-protection law grants you the right to bring a claim in your own local courts, which this section does not override.`,
      ],
    },
    {
      heading: '14. Contact Us',
      body: [
        `Questions about these Terms can be sent to ${SUPPORT_EMAIL}.`,
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// ACCOUNT DELETION
//
// ⚠️ THIS IS A SEPARATE, MANDATORY PLAY STORE REQUIREMENT, NOT A DUPLICATE OF
// THE PRIVACY POLICY. Google requires a publicly reachable URL that explains
// account deletion and can be used by somebody who has ALREADY UNINSTALLED the
// app — which is precisely the person who cannot reach Settings → Account.
// A policy paragraph saying "delete it in Settings" does not satisfy it, and
// neither does the in-app flow on its own, however complete that flow is.
//
// Every claim below is checked against the code that actually runs:
//   · `authStore.deleteAccount()` calls the `delete-account` Edge Function
//   · `supabase/functions/delete-account/index.ts` deletes `game_saves` and
//     `profiles`, then deletes the auth user via the service-role admin API
//   · `season_scores` carries `references auth.users(id) on delete cascade`,
//     so it goes with the auth user rather than needing its own statement
//   · `clearLocalData()` removes `business-empire-v2`, `onboarding_done`
//     and the guest flag from the device
// If any of those change, this document is wrong and must change with them.
// ─────────────────────────────────────────────────────────────────────────────
export const ACCOUNT_DELETION: LegalDoc = {
  title: 'Delete Your Account',
  intro: [
    `This page explains how to delete your ${COMPANY_NAME} account and what happens to your data when you do. You can request deletion whether or not the Game is still installed on your device.`,
    'Most players never create an account at all. If you have only ever played as a guest, there is no account on our servers to delete — your progress lives solely on your device, and uninstalling the Game removes it.',
  ],
  sections: [
    {
      heading: '1. Deleting from inside the Game',
      body: [
        'If the Game is installed and you are signed in, this is the fastest route and takes effect immediately:',
      ],
      bullets: [
        'Open the Game and go to Settings (the gear icon in the Dashboard header).',
        'Scroll to the Account section.',
        'Tap Delete Account.',
        'Confirm twice. The second prompt is a final warning — there is no undo after it.',
      ],
    },
    {
      heading: '2. Deleting if you have already uninstalled the Game',
      body: [
        `Email ${SUPPORT_EMAIL} from the address you used to sign up, with the subject line "Delete my account". We use the sending address to identify the account, so the request must come from that address — we cannot action a deletion request for an account we cannot verify you own.`,
        'We will confirm by reply once the deletion is complete. We aim to action these within 30 days of receiving the request, and in practice much sooner.',
      ],
    },
    {
      heading: '3. What is deleted',
      body: [
        'Deleting your account removes all of the following permanently. This is not a deactivation or a hidden archive — the rows are deleted, and we cannot restore them afterwards, including at your own request.',
      ],
      bullets: [
        'Your account record, including your email address and password credentials.',
        'Your cloud save — every piece of game progress synced from any device.',
        'Your profile and chosen username.',
        'Your leaderboard entry, so your username stops appearing on any public board.',
        'Your public player code, friend relationships, message history, blocks and reports associated with your account.',
        'Your season ladder scores and any ranking history attached to them.',
      ],
    },
    {
      heading: '4. What is deleted separately, on your device',
      body: [
        'Your local save is stored on the device itself and is not the same thing as your cloud save. Deleting your account from inside the Game also erases the local save on that device. Deleting by email does not — we have no way to reach your device.',
        'To remove local data yourself, uninstall the Game, or clear its storage from your device settings. If you are playing as a guest, this is the only data that exists and removing it is complete deletion.',
      ],
    },
    {
      heading: '5. What may be retained, and why',
      body: [
        'We may retain a limited amount of information after deletion where the law requires it, or where it is necessary to keep the Game secure — for example, records needed to prevent fraud and abuse, and server logs that rotate on their own schedule. Retained records are kept only for as long as that purpose requires and are never used to rebuild your account or your progress.',
        'Crash reports are collected without any account identifier attached, so they are not linked to you and cannot be located and removed by reference to your account.',
      ],
    },
    {
      heading: '6. Questions',
      body: [
        `If anything on this page is unclear, or a deletion request has not been actioned, contact ${SUPPORT_EMAIL}. This is the same address used for the data-protection rights described in our Privacy Policy.`,
      ],
    },
  ],
};

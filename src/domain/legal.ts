// The Privacy and Terms text: LegalPage renders it, and vite.config.ts writes it into the crawler-visible HTML.
// Every sentence describes what the code does. When data collection, visibility, export, deletion or a third party changes,
// change this text and `updated` in the same commit.
import type { TextSection } from './about';

interface LegalDoc {
  title: string;
  intro: string;
  updated: string;
  sections: TextSection[];
  /** Shown under the last section. Plain links: another site or a static file, never an app route. */
  links: [text: string, href: string][];
}

const contact: LegalDoc['links'][number] = ['Contact FrogType on GitHub', 'https://github.com/abbas-4/FrogType/issues'];

export const privacy: LegalDoc = {
  title: 'Privacy',
  intro:
    'What FrogType stores about you, why, who can see it, and how to remove it. You can type without an account, and FrogType has no ads, analytics or tracking code.',
  updated: '25 December 2026',
  sections: [
    {
      title: 'Who runs FrogType',
      paragraphs: [
        'FrogType is an independent project run by one person, not a company. That person decides how the data described here is used. The source code is public, so anyone can check what this page says.',
      ],
    },
    {
      title: 'Without an account',
      paragraphs: [
        "Your tests, statistics, achievements, lesson progress, custom texts and settings are saved in your browser's local storage. They are not uploaded. If you later create an account, you are asked whether to import your guest tests into it.",
        'Your browser still contacts the servers to load pages, show leaderboards and public profiles, and check whether a username is free. After some tests it also fetches the leaderboard to show where your speed would place. Your result is not sent with that request.',
      ],
    },
    {
      title: 'With an account',
      paragraphs: ['This is sent to the server and stored there, unless noted:'],
      features: [
        ['Account details', 'Your email address, username and password. The password is stored only as a hash. An avatar and a short bio are optional.'],
        [
          'Typing results',
          'For each valid test: the date, mode, options, speed, accuracy and duration, your speed during the test, how often you typed and missed each character, and the letter pairs you got wrong. This includes zen and custom tests, but not the text itself.',
        ],
        ['Progress', 'XP, achievements, lesson and daily challenge results, and leaderboard entries.'],
        ['Friends', 'Friend requests you send and receive, and whether they were accepted.'],
        [
          'Ranked tests',
          'The keys you press and their timing, used to recalculate your score and not saved with your result. The passage the server gave you is kept until a later ranked test clears it.',
        ],
        ['Abuse limits', 'How often your account recently did certain things, such as submitting tests.'],
      ],
    },
    {
      title: 'Why it is used',
      paragraphs: [
        'To provide the account you asked for: signing you in, saving your results and syncing them between devices. An email address, username and password are required for that (legal basis: contract).',
        'To run public leaderboards and profiles, keep the service secure and prevent cheating (legal basis: legitimate interests in a fair and working service). You can object to being shown publicly at any time with the switches in Settings.',
        'Ranked tests are checked automatically, and a result that fails the check is not ranked. No automated decision with legal or similarly significant effects is made about you. Your data is not sold or shared for advertising.',
      ],
    },
    {
      title: 'What other people can see',
      paragraphs: [
        'New accounts start with a public profile and a place on the leaderboards. Anyone can see these without signing in. You can turn off either one in Settings → Privacy; they are separate, so a private profile does not take you off the leaderboards.',
      ],
      features: [
        ['Public profile', 'Username, avatar, bio, join date, XP, achievements, streak, best speed, average accuracy and number of tests.'],
        ['Leaderboards', 'Username, speed, accuracy, test type, duration and date.'],
        ['Friends', 'People you send a request to, or accept one from, see your username even if your profile is private.'],
        ['Username check', 'Anyone can check whether a username is taken.'],
      ],
    },
    {
      title: 'Copies of public pages',
      paragraphs: [
        'The public leaderboard page is cached, so a change can take about 15 minutes to show there. Search engines and other people may keep copies of anything that was public.',
      ],
    },
    {
      title: 'Services that handle data',
      paragraphs: ['These services may process data in countries other than yours.'],
      features: [
        ['Supabase', 'Stores accounts and the data listed above, and handles sign-in. It receives your IP address and browser details when your browser contacts it, and may log them.'],
        ['Vercel', 'Serves the website. It receives your IP address, browser details and the address of each page you open, and may log them.'],
        ['Email', 'Account emails, such as confirmation and password reset links, are sent through Supabase or an email service connected to it.'],
        [
          'Cloudflare Turnstile',
          'Only when bot protection is switched on: account forms then load Turnstile, which receives your IP address and browser details to tell people from bots.',
        ],
        ['Ko-fi and GitHub', 'Separate sites with their own privacy policies. They are contacted only if you follow a link to them.'],
      ],
    },
    {
      title: 'What is kept in your browser',
      paragraphs: [
        'FrogType sets no cookies of its own. It uses browser storage for the features below, and never to follow you across other sites. It does not respond to Do Not Track signals, because there is no such tracking to turn off.',
      ],
      features: [
        ['Settings', 'Your theme, font and test options.'],
        ['Progress', 'Your tests, XP, achievements, lessons and custom texts, separately for guests and for each account used in this browser.'],
        ['Sign-in', 'Your session. If you turn off “Keep me signed in”, it ends when you close the tab.'],
        ['Small markers', 'Whether an account was used here, whether to keep you signed in, whether you answered the import question, and when you last opened Achievements.'],
      ],
    },
    {
      title: 'Clearing this browser',
      paragraphs: [
        "Signing out ends your session. If “Keep me signed in” was off, it also removes that account's history from this browser, unless some of it is not saved to your account yet or you have saved custom texts. Otherwise the history stays. To remove everything, for example on a shared computer, clear this site's data in your browser's settings.",
      ],
    },
    {
      title: 'How long data is kept',
      paragraphs: [
        'Account data is kept until you delete your account. It does not expire by itself. Deleting your account removes it and the data listed above from the database straight away. Supabase and Vercel may keep backups and logs for a time that they set.',
      ],
    },
    {
      title: 'Your choices and rights',
      features: [
        ['See and correct', 'Change your username, avatar and bio on your profile, and your email address and password in Settings.'],
        ['Download', 'Settings → Data gives you a JSON file with your profile, tests, XP, achievements, lesson, daily and leaderboard records, and friends list.'],
        ['Delete', 'Settings → Data permanently deletes your account.'],
        ['Hide', 'Settings → Privacy turns off your public profile and your leaderboard listing.'],
      ],
      paragraphs: [
        'Depending on where you live, the law may give you more rights, such as asking for a copy, correction or deletion of your data, limiting or objecting to its use, and complaining to your data protection authority.',
      ],
    },
    {
      title: 'Children',
      paragraphs: [
        'FrogType is made for a general audience. You must be at least 13 to create an account. If you think a younger child has one, get in touch and it will be deleted.',
      ],
    },
    {
      title: 'Changes and contact',
      paragraphs: [
        'Changes to this page are posted here with a new date. For questions or requests about your data, open an issue on GitHub. Issues are public, so leave out your email address and other personal details.',
      ],
    },
  ],
  links: [contact],
};

export const terms: LegalDoc = {
  title: 'Terms',
  intro: 'The rules for using FrogType. By creating an account you agree to them. If you type as a guest, please follow them too.',
  updated: '25 December 2026',
  sections: [
    {
      title: 'The service',
      paragraphs: ['FrogType is a free typing test and practice site. It is an independent project run by one person, not a company.'],
    },
    {
      title: 'Your account',
      paragraphs: [
        'You must be at least 13 to create an account. If the law where you live says you are too young to agree to these terms yourself, ask a parent or guardian to agree for you.',
        'Use an email address you control and keep your password to yourself. Choose a username that does not impersonate or insult anyone.',
      ],
    },
    {
      title: 'Fair use',
      paragraphs: [
        "Do not disrupt or attack the site, try to reach other people's data, or submit results made by software or edited scores. Do not use your username or bio for abuse, advertising, anything illegal, or someone else's private information.",
      ],
    },
    {
      title: 'What you add',
      paragraphs: [
        'Your username, avatar choice, bio and results stay yours. You allow FrogType to store them and show them as the Privacy page describes, until you hide or delete them.',
      ],
    },
    {
      title: 'Your results on the leaderboards',
      paragraphs: [
        'Your result can rank only after the server has checked it. That check cannot prove that a person typed it. Results that break these terms may be removed.',
      ],
    },
    {
      title: 'Ending your account',
      paragraphs: [
        'You can delete your account at any time in Settings. An account that breaks these terms may be suspended or removed. If you think that was a mistake, get in touch.',
      ],
    },
    {
      title: 'No guarantees',
      paragraphs: [
        'FrogType is free and provided as it is. It can contain mistakes, be unavailable, lose data, change or close, so download a copy of any results you want to keep. No particular improvement in your typing is promised.',
        'As far as the law allows, the person who runs FrogType is not liable for losses from using this free service. Nothing here limits liability that the law does not allow to be limited, such as for fraud, or for death or injury caused by negligence. Nothing here takes away your rights as a consumer.',
      ],
    },
    {
      title: 'Supporting FrogType',
      paragraphs: [
        'Support through Ko-fi is voluntary and goes to the person who runs FrogType. It is not a donation to a charity, and it does not unlock anything on the site. Ko-fi handles the payment under its own terms.',
      ],
    },
    {
      title: 'Open source',
      paragraphs: ["FrogType's source code is available under the MIT License. It uses open-source software and a font whose licences are linked below."],
    },
    {
      title: 'Changes and contact',
      paragraphs: [
        'Changes to these terms are posted here with a new date and apply from then on. If you do not agree with a change, you can stop using FrogType and delete your account. Questions are welcome on GitHub, where issues are public.',
      ],
    },
  ],
  links: [contact, ['Third-party licences', '/third-party-licenses.txt']],
};

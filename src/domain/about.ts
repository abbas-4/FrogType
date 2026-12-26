// One copy of the About text: AboutPage renders it, and vite.config.ts writes it into the crawler-visible HTML.
export const aboutIntro =
  'FrogType is an independent project. It started as the typing test I wanted to use myself: quick to open, quiet while you type, and honest about how you did.';

/** Files in public/images. PNG with a solid background: Google Images does not index the inline SVG logo in the header. */
export const aboutLogo = {
  src: '/images/frogtype-logo.png',
  alt: 'FrogType logo: the word FrogType, with a green frog as the T and its pink tongue as the stem',
  width: 1200,
  height: 428,
};

/** Screenshots of the real pages, 1200x630. Retake them when those pages change. The leaderboard one uses sample players so no real user is in it. */
export const aboutShots: { path: string; name: string; src: string; alt: string; caption: string }[] = [
  {
    path: '',
    name: 'Typing test',
    src: '/images/frogtype-typing-test.png',
    alt: 'FrogType typing test in progress, with the timer, live WPM and accuracy above the words',
    caption: 'Only the words and the timer stay in focus while you type.',
  },
  {
    path: 'lessons',
    name: 'Typing lessons',
    src: '/images/frogtype-typing-lessons.png',
    alt: 'FrogType typing lessons page, with beginner and home row lessons next to the daily challenge',
    caption: 'Lessons are grouped by level, with the next one marked.',
  },
  {
    path: 'lessons/daily',
    name: 'Daily challenge',
    src: '/images/frogtype-daily-typing-challenge.png',
    alt: 'FrogType daily typing challenge, with the target speed and accuracy above the passage',
    caption: 'One passage a day, with its own target speed and accuracy.',
  },
  {
    path: 'leaderboards',
    name: 'Leaderboards',
    src: '/images/frogtype-typing-leaderboard.png',
    alt: 'FrogType leaderboard for the 60-second typing test, listing sample players by WPM and accuracy',
    caption: 'A board for each test mode, global or friends only. The players shown here are sample data.',
  },
];

export interface TextSection {
  title: string;
  paragraphs?: string[];
  features?: [string, string][];
}

export const aboutSections: TextSection[] = [
  {
    title: "What it's for",
    paragraphs: [
      "FrogType is built to help you get faster, more accurate and more consistent at the keyboard, and more confident while you're at it. Short, regular practice adds up, and the site tries to make that easy to come back to.",
    ],
  },
  {
    title: 'What you can do',
    features: [
      ['Typing tests', 'Timed tests of 15, 30, 60 or 120 seconds, word-count tests, zen mode for typing with no target, and custom text. Add punctuation or numbers when you want more of a challenge.'],
      ['Lessons', 'A path from the home row up to speed training, plus a drill built from the keys you miss most.'],
      ['Daily challenge', 'A new challenge each day, the same for everyone.'],
      ['Statistics', 'Your speed, accuracy and consistency over time, with your recent tests kept in your history.'],
      ['Achievements', 'Milestones and levels that mark real progress. They stay in the background while you type.'],
      ['Leaderboards and profiles', 'Compare timed results with other typists and keep a public profile. These need a free account.'],
    ],
  },
  {
    title: "How it's built",
    paragraphs: [
      'The words are the focus. Menus fade out once you start typing, results show what matters, and nothing pops up mid-test. Progression is there if you like it, but it never gets in the way of practice.',
    ],
  },
  {
    title: 'Open to everyone',
    paragraphs: [
      "You don't need an account to type. Tests, lessons, stats and achievements all work as a guest, with your progress saved in this browser. An account is only needed to sync between devices, keep a public profile, add friends and appear on leaderboards.",
      'The site is built to work with a keyboard alone. Settings include a light theme, a choice of fonts and caret styles, and reduced motion, which also follows your system preference.',
    ],
  },
];

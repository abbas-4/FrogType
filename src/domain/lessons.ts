export interface Lesson {
  id: string;
  category: string;
  title: string;
  description: string;
  text: string;
  targetWpm: number;
  targetAccuracy: number;
  /** keys this lesson trains, used for recommendations */
  keys: string;
  /** how to type it: fingers, technique and what to watch for; shown on the lesson page and in its prerendered HTML */
  guidance: string;
}

export interface LessonCategory {
  id: string;
  title: string;
}

export const categories: LessonCategory[] = [
  { id: 'beginner', title: 'Beginner fundamentals' },
  { id: 'home', title: 'Home row' },
  { id: 'top', title: 'Top row' },
  { id: 'bottom', title: 'Bottom row' },
  { id: 'fingers', title: 'Finger placement' },
  { id: 'combos', title: 'Common combinations' },
  { id: 'difficult', title: 'Difficult words' },
  { id: 'accuracy', title: 'Accuracy training' },
  { id: 'speed', title: 'Speed training' },
  { id: 'advanced', title: 'Advanced practice' },
];

const L = (
  id: string,
  category: string,
  title: string,
  description: string,
  text: string,
  targetWpm: number,
  targetAccuracy: number,
  keys: string,
  guidance: string,
): Lesson => ({ id, category, title, description, text, targetWpm, targetAccuracy, keys, guidance });

export const lessons: Lesson[] = [
  L('beginner-1', 'beginner', 'First keys: F and J', 'Find the bumps on F and J. Keep your eyes on the screen.', 'f j f j ff jj fj jf fff jjj fjf jfj f j fj jf ffj jjf fjfj jfjf', 10, 90, 'fj',
    'Rest your left index finger on F and your right index finger on J; the small raised bumps on those keys let you find them without looking. Press each key with the finger resting on it and tap the space bar with your thumb. Keep every keystroke even before you think about speed.'),
  L('beginner-2', 'beginner', 'Index fingers', 'Add G and H by stretching your index fingers.', 'fg hj gh fgf hjh gfg jhj fghj jhgf gh hg fg hj ghgh fgfg hjhj', 12, 90, 'fghj',
    'No finger rests on G or H. Stretch the left index finger one key right from F to press G, and the right index finger one key left from J to press H, then go straight back to F and J. Keep your other fingers resting on the home row while you reach.'),
  L('beginner-3', 'beginner', 'First words', 'Short real words with the keys you know.', 'had has dash gash flag half hall glad lash sash jag shag hag gal', 15, 90, 'fghjasdl',
    'These words use only the keys you have learned so far. Read each word, then type it as one movement instead of letter by letter. If you make a mistake, keep going rather than looking down at the keyboard.'),
  L('home-1', 'home', 'Left hand home', 'A S D F only. Return to home after every key.', 'asdf fdsa sad dad fad add as ad sass dads fads asdf sad fad dad', 15, 92, 'asdf',
    'Your left fingers rest on A S D F: little finger on A, ring finger on S, middle finger on D and index finger on F. Each finger presses only its own key, so your hand should hardly move. Keep your wrists level and relaxed, and bring every finger back to its home key after each press.'),
  L('home-2', 'home', 'Right hand home', 'J K L ; only.', 'jkl; ;lkj jk kl l; jkl lkj kj lk ;l jj kk ll jkl; ;lkj', 15, 92, 'jkl;',
    'Your right fingers rest on J K L ;: index finger on J, middle finger on K, ring finger on L and little finger on the semicolon. The ring and little fingers are the weakest, so expect L and ; to feel slower at first. Keep a steady rhythm and return each finger to its home key after every press.'),
  L('home-3', 'home', 'Full home row', 'Real words using only the home row.', 'flask salad glass shall falls lads hash alas flash gala jade fall ask dash lass all', 20, 93, 'asdfghjkl',
    'Both hands now work together on the home row, with each index finger also reaching sideways for G or H. Rest all eight fingers on A S D F and J K L ; before you start. Words like flask and salad switch between hands often, which builds an even rhythm on both sides.'),
  L('top-1', 'top', 'Reaching up: E and I', 'Middle fingers reach up and come back.', 'die lie kid lid side hide ideas dial idle slide field shield', 18, 92, 'ei',
    'E belongs to the left middle finger and I to the right middle finger. Reach up and slightly forward from D or K, press the key, and bring the finger straight back to the home row. The other fingers stay resting on their home keys while the middle finger moves.'),
  L('top-2', 'top', 'R, T, U, Y', 'Index fingers reach to the top row.', 'try truly rush hurt tray dusty yard rusty tray study duty fruity', 20, 92, 'rtuy',
    'The left index finger presses R and T, and the right index finger presses U and Y. R and U sit just above F and J, while T and Y need a longer reach up and in toward the centre of the keyboard. Return to F or J after each reach so the next key lands in the right place.'),
  L('top-3', 'top', 'Whole top row', 'Q W E R T Y U I O P in real words.', 'quiet power trip poetry writer pretty tower equity wipe query outpour', 22, 93, 'qwertyuiop',
    'Each top-row key belongs to the finger below it: Q to the left little finger, W to the left ring finger, E to the left middle finger, R and T to the left index finger, Y and U to the right index finger, I to the right middle finger, O to the right ring finger and P to the right little finger. Reach up from your home key and come straight back. Get each word right before you try to type it faster.'),
  L('bottom-1', 'bottom', 'C, V, N, M', 'Index and middle fingers reach down.', 'van can man mine vine calm cave name moon clean manic venom', 18, 92, 'cvnm',
    'Reach down and slightly in from the home row: the left middle finger presses C, the left index finger presses V, and the right index finger presses N and M. Curl the finger rather than moving your whole hand, then return to D, F or J. Keep your eyes on the screen, even if the first attempts feel slow.'),
  L('bottom-2', 'bottom', 'Z, X, B', 'The awkward corners.', 'zebra box buzz oxen bronze maze exam blaze zinc axle fizz boxer', 18, 92, 'zxb',
    'Z is pressed by the left little finger and X by the left ring finger, reaching down from A and S. B belongs to the left index finger, a long reach down and to the right from F. It is tempting to press B with the right hand; keep it on the left so both hands stay in position.'),
  L('fingers-1', 'fingers', 'Pinky power', 'Pinkies cover Q A Z P ; and more.', 'quaz paz zap quip aqua pizza plaza quasar papa zappa quiz', 16, 90, 'qazp',
    'The little fingers cover the outer keys: Q, A and Z on the left, P and the semicolon on the right. They are the shortest and weakest fingers, so press firmly without tensing your hand. Keep your wrists still and let the little finger make the reach on its own.'),
  L('fingers-2', 'fingers', 'Ring fingers', 'W S X O L — the weakest fingers need work.', 'slow owls woos lows sows wool solo loss show slosh swollen', 18, 92, 'wsxol',
    'The ring fingers press W, S and X on the left, and O and L on the right. They tend to move together with the middle finger, which makes them less precise. Type these words slowly and check that each key is pressed by the ring finger, not a neighbour.'),
  L('combos-1', 'combos', 'th, he, in, er', 'The most common English bigrams.', 'the there then other inner winter thinner either herein thin tether', 25, 94, 'theinr',
    'Th, he, in and er are among the most frequent letter pairs in English, so typing them smoothly speeds up almost everything you write. Practise each pair as one quick motion instead of two separate keystrokes. When a pair uses both hands, as th does, start moving the second finger while the first key is still going down.'),
  L('combos-2', 'combos', 'ing, ion, and, ent', 'Common trigrams that come up everywhere.', 'going nation and sent being motion hand intent doing station brand moment', 25, 94, 'ingoaet',
    'Clusters like ing, ion, and and ent appear in a huge number of English words, so learning them as one flowing movement saves time in every sentence. Watch the hand changes: in ing, the right hand types i and n before the left index finger reaches for g. Repeat the line until those changes feel automatic.'),
  L('difficult-1', 'difficult', 'Tricky spellings', 'Commonly misspelled words.', 'necessary separate rhythm definitely occurrence accommodate privilege threshold', 25, 92, 'nscrythdl',
    'These words are often misspelled, so accuracy matters more than speed here. Read each word fully before you start typing it, and watch the double letters in necessary, occurrence and accommodate. Slow down until you can type the whole line without a mistake.'),
  L('difficult-2', 'difficult', 'Long words', 'Stamina for longer words.', 'infrastructure characteristic correspondence sophisticated straightforward', 25, 92, 'aeiorst',
    'Long words test stamina and concentration more than reach. Break each one into familiar chunks, such as infra, struc and ture, and keep the same steady pace from the first letter to the last. If you lose your place, finish the word carefully instead of rushing to the end.'),
  L('accuracy-1', 'accuracy', 'Precision drill', 'Target 98% accuracy. Speed does not matter here.', 'the quick brown fox jumps over the lazy dog while seven wizards quietly box', 20, 98, 'abcdefghijklmnopqrstuvwxyz',
    'This lesson is about accuracy alone: aim for 98% or better and ignore your speed. The sentence uses every letter of the alphabet, so every finger gets work. Type at a pace where you are sure of each key; speed comes back once your accuracy is consistent.'),
  L('accuracy-2', 'accuracy', 'Similar shapes', 'Words that are easy to swap.', 'form from quite quiet then than affect effect lose loose were where', 22, 97, 'fromqitehnalsw',
    'These word pairs are easy to swap: form and from, quite and quiet, then and than, affect and effect, lose and loose. Your fingers tend to follow the more familiar spelling, so read each word before you type it. Slowing down slightly is the quickest way to stop the swaps.'),
  L('speed-1', 'speed', 'Short word sprint', 'Short words, push the tempo.', 'it is to be or in on at we he do go so no up as an me my by of if us am', 45, 92, 'itbeoranwhdgsmyfu',
    'Short, common words are the easiest place to build speed. Type each word as a single burst and keep the space bar in the same rhythm as the letters. Push a little faster than feels comfortable, and accept a few mistakes while you find the new pace.'),
  L('speed-2', 'speed', 'Common word flow', 'Very common words in a natural flow.', 'the and that have for not with you this but his from they say her she will one all would there their what', 50, 93, 'thaenrsoiwlyu',
    'These are some of the most common words in English, and fast typists type them almost without thinking. Aim for an even flow from word to word rather than bursts and pauses. Read a word or two ahead so your fingers never have to wait.'),
  L('advanced-1', 'advanced', 'Capitals and punctuation', 'Shift keys and punctuation in real sentences.', 'Hello, world. Are you ready? Yes! Let us begin: type fast, type well; then rest.', 35, 94, ',.?!:;',
    'Press Shift with the hand that is not typing the letter: right Shift for capitals typed with the left hand, left Shift for capitals typed with the right hand. The comma belongs to the right middle finger, the full stop to the right ring finger, and the question mark is Shift with the slash key under the right little finger. Treat each punctuation mark as part of the word before it and type it without a pause.'),
  L('advanced-2', 'advanced', 'Numbers and symbols', 'The number row and common symbols.', 'In 2024 we sold 135 units at $12.50 each, a 7% rise over 2023 (98 units).', 30, 93, '0123456789$%()',
    'Number keys follow the same finger columns as the letters below them, so 3 is the left middle finger, 8 is the right middle finger, and so on. Reach up two rows and come back to the home row each time. Symbols such as $, % and ( are the number key with Shift, pressed by the hand that is not typing the number.'),
];

export function getLesson(id: string): Lesson | undefined {
  return lessons.find((l) => l.id === id);
}

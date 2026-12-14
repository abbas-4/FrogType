import { fingerName, keyForChar } from './keyboard';

export interface Lesson {
  id: string;
  category: string;
  title: string;
  description: string;
  text: string;
  targetWpm: number;
  targetAccuracy: number;
  /** keys this lesson introduces or drills: used for recommendations, and no lesson may use a key before one lists it. Empty for mixed reviews. */
  keys: string;
}

export type Level = 'Beginner' | 'Intermediate' | 'Advanced';

export interface LessonCategory {
  id: string;
  title: string;
  level: Level;
}

/** In course order; `lessons` below follows the same order, so Next walks the page top to bottom. */
export const categories: LessonCategory[] = [
  { id: 'beginner', title: 'Beginner fundamentals', level: 'Beginner' },
  { id: 'home', title: 'Home row', level: 'Beginner' },
  { id: 'top', title: 'Top row', level: 'Beginner' },
  { id: 'bottom', title: 'Bottom row', level: 'Beginner' },
  { id: 'fingers', title: 'Finger placement', level: 'Beginner' },
  { id: 'hands', title: 'Left and right hands', level: 'Beginner' },
  { id: 'words', title: 'Common words', level: 'Intermediate' },
  { id: 'combos', title: 'Common combinations', level: 'Intermediate' },
  { id: 'caps', title: 'Capital letters', level: 'Intermediate' },
  { id: 'sentences', title: 'Sentences', level: 'Intermediate' },
  { id: 'punctuation', title: 'Punctuation', level: 'Intermediate' },
  { id: 'numbers', title: 'Numbers', level: 'Intermediate' },
  { id: 'symbols', title: 'Symbols', level: 'Intermediate' },
  { id: 'paragraphs', title: 'Paragraphs', level: 'Advanced' },
  { id: 'difficult', title: 'Difficult words', level: 'Advanced' },
  { id: 'accuracy', title: 'Accuracy training', level: 'Advanced' },
  { id: 'speed', title: 'Speed training', level: 'Advanced' },
  { id: 'advanced', title: 'Advanced practice', level: 'Advanced' },
  { id: 'realworld', title: 'Real-world typing', level: 'Advanced' },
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
): Lesson => ({ id, category, title, description, text, targetWpm, targetAccuracy, keys });

export const lessons: Lesson[] = [
  // ---------------------------------------------------------------- Beginner: one finger pair at a time
  L('beginner-1', 'beginner', 'First keys: F and J', 'Find the bumps on F and J. Keep your eyes on the screen.', 'f j f j ff jj fj jf fff jjj fjf jfj f j fj jf ffj jjf fjfj jfjf', 10, 90, 'fj'),
  L('beginner-4', 'beginner', 'D and K', 'Middle fingers join in on D and K.', 'd k d k dd kk dk kd ddd kkk dkd kdk fd jk df kj fdf jkj dfj kjd fjdk kdjf dd kk fj dk jf kd', 10, 90, 'dk'),
  L('beginner-5', 'beginner', 'S and L', 'Ring fingers take S and L.', 's l s l ss ll sl ls sss lll sls lsl sd lk ds kl sdf lkj fds jkl sf lj sdfs lkjl fsd jlk sl ls', 11, 90, 'sl'),
  L('beginner-6', 'beginner', 'A and semicolon', 'Little fingers complete the home position.', 'a ; a ; aa ;; a; ;a aaa ;;; as ;l sa l; ad ;k fa ;j asdf jkl; fdsa ;lkj ask; lad; sad; all; fall; flask; salad;', 12, 90, 'a;'),
  L('beginner-2', 'beginner', 'Index fingers', 'Add G and H by stretching your index fingers.', 'fg hj gh fgf hjh gfg jhj fghj jhgf gh hg fg hj ghgh fgfg hjhj', 12, 90, 'fghj'),
  L('beginner-3', 'beginner', 'First words', 'Short real words with the keys you know.', 'had has dash gash flag half hall glad lash sash jag shag hag gal', 15, 90, 'fghjasdl'),

  // ---------------------------------------------------------------- Home row
  L('home-1', 'home', 'Left hand home', 'A S D F only. Return to home after every key.', 'asdf fdsa sad dad fad add as ad sass dads fads asdf sad fad dad', 15, 92, 'asdf'),
  L('home-2', 'home', 'Right hand home', 'J K L ; only.', 'jkl; ;lkj jk kl l; jkl lkj kj lk ;l jj kk ll jkl; ;lkj', 15, 92, 'jkl;'),
  L('home-3', 'home', 'Full home row', 'Real words using only the home row.', 'flask salad glass shall falls lads hash alas flash gala flags fall ask dash lass all', 20, 93, 'asdfghjkl'),
  L('home-4', 'home', 'Home row phrases', 'Short phrases that switch between hands.', 'a glad lad; a sad dad; all flasks; a half glass; ask dad; shall all lads dash; a flag falls; dad has a flask; a lass asks dad; glass jags; all hall fads', 18, 92, ''),
  L('home-5', 'home', 'Home row review', 'Every home row key, at a steady pace.', 'asdf jkl; fdsa ;lkj gfh hjg alfalfa flasks shall halls slash gaff lass; a dad asks; all lads fall; dash as a flag falls; a glass has a sash; salads; jags; hash; dads ask all lads', 20, 93, ''),

  // ---------------------------------------------------------------- Top row
  L('top-1', 'top', 'Reaching up: E and I', 'Middle fingers reach up and come back.', 'die lie kid lid side hide ideas dial idle slide field shield', 18, 92, 'ei'),
  L('top-2', 'top', 'R, T, U, Y', 'Index fingers reach to the top row.', 'try truly rush hurt tray dusty yard rusty tray study duty fruity', 20, 92, 'rtuy'),
  L('top-4', 'top', 'W and O', 'Ring fingers reach up to W and O.', 'sws lol sws lol ws ol wo ow wow sow low owl two how who row slow grow show worry tower world follow widow yellow; how slow the old owl flew; who wrote two words', 18, 92, 'wo'),
  L('top-5', 'top', 'Q and P', 'Little fingers reach up to Q and P.', 'aqa ;p; aqa ;p; qa pa aq ap quit quite quote equal squad pique paper happy pepper proper upper pool soup quiet; put up; keep quiet; pass the pepper please', 18, 92, 'qp'),
  L('top-3', 'top', 'Whole top row', 'Q W E R T Y U I O P in real words.', 'quiet power trip poetry writer pretty tower equity wipe query outpour', 22, 93, 'qwertyuiop'),
  L('top-6', 'top', 'Top row review', 'Home and top rows together in full phrases.', 'the quiet tutor wrote a story; our first party is at four; the weary poet sat at the quay; three fresh pears are ripe; it is a pretty sight at dusk; a trustworthy tutor asked us to read it aloud; keep at it day after day', 22, 93, ''),

  // ---------------------------------------------------------------- Bottom row
  L('bottom-1', 'bottom', 'C, V, N, M', 'Index and middle fingers reach down.', 'van can man mine vine calm cave name moon clean manic venom', 18, 92, 'cvnm'),
  L('bottom-2', 'bottom', 'Z, X, B', 'The awkward corners.', 'zebra box buzz oxen bronze maze exam blaze zinc axle fizz boxer', 18, 92, 'zxb'),
  L('bottom-3', 'bottom', 'Comma and full stop', 'Your first punctuation marks.', 'k,k l.l k,k l.l ,k .l yes, no. one, two, three. we came, we saw, we left. look left, then right. it is late, so we rest. pack a bag, a map and a coat. stop. think. then type.', 18, 92, ',.'),
  L('bottom-4', 'bottom', 'Bottom row review', 'Every bottom row key in real words.', 'zxcvbnm mnbvcxz zebra cabin number mixer bounce brave zombie climb vacuum maximum cobweb, combine, embryo. a brave zebra came back. move the box next to the van. bring me a cozy blanket.', 20, 92, ''),
  L('bottom-5', 'bottom', 'Every letter', 'Sentences that together use the whole alphabet.', 'six lazy frogs jumped over a quiet brook. we packed twelve boxes with juicy melons. the vivid quilt hung by the zinc window. bright jazz music kept every guest awake. quick hands make light work of a long text.', 20, 93, ''),

  // ---------------------------------------------------------------- Finger placement
  L('fingers-1', 'fingers', 'Pinky power', 'Pinkies cover Q A Z P ; and more.', 'quaz paz zap quip aqua pizza plaza quasar papa zappa quiz', 16, 90, 'qazp'),
  L('fingers-2', 'fingers', 'Ring fingers', 'W S X O L — the weakest fingers need work.', 'slow owls woos lows sows wool solo loss show slosh swollen', 18, 92, 'wsxol'),
  L('fingers-3', 'fingers', 'Middle fingers', 'E D C and I K comma: the middle-finger columns.', 'ded kik dec kik, ced ik, deed kick dice cede iced decide ideal cicada edict. decide on a kind deed. the kid iced a cake. i kicked the dice.', 20, 92, 'edcik,'),
  L('fingers-4', 'fingers', 'Index finger reaches', 'The index fingers cover twelve keys between them.', 'frf juj ftf jyj fvf jmj fbf jnj fgf jhj tug hunt buy myth very grub hymn thumb vegetable brunt. the bright youth hung up the rug. try to buy a new hymn book. my gym buddy hunts for new tunes.', 20, 92, 'rtfgvbyuhjnm'),
  L('fingers-5', 'fingers', 'Same-finger jumps', 'Two keys in a row on one finger: the hardest pairs to type smoothly.', 'ed de ce ec ki ik un nu my ym ju hy rt tr gr ft lo ol sw ws aq za. decide cedar myth hunt jump lobby rhythm brought. the cedar deck needs more care. my uncle hums a funny hymn. the brave swan swam in the cold lake.', 20, 92, 'edunmy'),

  // ---------------------------------------------------------------- Left and right hands
  L('hands-1', 'hands', 'Left hand words', 'Words typed entirely with the left hand.', 'were fast card great street saw water dress extra grass stage trace secret reward garage average carefree scattered desserts. we were fast. a great career. dad sees a red car. eat a sweet date. star gazers saw a vast area.', 20, 92, ''),
  L('hands-2', 'hands', 'Right hand words', 'Words typed entirely with the right hand.', 'only union hook milk look join jump ink lily holy puppy onion hymn polo noun plum nylon poppy yolk unlock minimum opinion pumpkin lollipop monopoly. my pink pumpkin. oh no, my yolk. i only look up.', 20, 92, ''),
  L('hands-3', 'hands', 'Alternating hands', 'Words that switch hands on almost every letter.', 'the and for they with when both wish down city girl eight visit handle island formal social laugh signal height element problem. the girl and the city both wish to visit the island. they laugh when the signal is down. eight social problems, handled for them.', 24, 93, ''),
  L('hands-4', 'hands', 'Beginner checkpoint', 'Every letter, the comma and the full stop, before moving on.', 'you now know every letter key, the comma and the full stop. this short passage checks how well you can use them all. keep your eyes on the screen, your wrists level and your fingers close to home. if you can pass at this pace, you are ready for capitals and real sentences.', 22, 93, ''),

  // ---------------------------------------------------------------- Intermediate: common words
  L('words-1', 'words', 'The most common words', 'Short words that make up a large share of everyday writing.', 'the of and to in is you that it he was for on are as with his they at be this have from or one had by but not what all were we when your can said there use each which she do how their if will up', 25, 93, ''),
  L('words-2', 'words', 'Everyday nouns', 'Common naming words with a wider spread of letters.', 'time year people way day thing life child world school state family student group country problem hand part place case week company system question work number night point home water room area money story fact month book eye job word business side kind head house', 26, 93, ''),
  L('words-3', 'words', 'Action words', 'Common verbs, including -ed and -ing endings.', 'go going went make making made take taking took see seeing saw come came give gave find found think thought tell told work worked call called try tried ask asked need needed feel felt leave left keep kept begin began help helped turn turned start started show showed hear heard play played move moved live lived', 26, 93, ''),
  L('words-4', 'words', 'Describing words', 'Common adjectives and adverbs.', 'good new first last long great little own other old right big high different small large next early young important few public bad same able quickly slowly quietly really always never often almost already together nearly simply clearly easily happily', 27, 93, ''),
  L('words-5', 'words', 'Longer common words', 'Familiar words of eight letters or more.', 'something understand everything different important community information development experience education possible available interesting yesterday discussion environment relationship opportunity particularly temperature neighbourhood organisation', 26, 92, ''),

  // ---------------------------------------------------------------- Common combinations
  L('combos-1', 'combos', 'th, he, in, er', 'The most common English bigrams.', 'the there then other inner winter thinner either herein thin tether', 25, 94, 'theinr'),
  L('combos-2', 'combos', 'ing, ion, and, ent', 'Common trigrams that come up everywhere.', 'going nation and sent being motion hand intent doing station brand moment', 25, 94, 'ingoaet'),
  L('combos-3', 'combos', 'Double letters', 'Repeated letters: tap the same key twice, cleanly.', 'ee oo ll ss tt ff pp rr mm nn cc dd gg zz. see too all less little off apple carry summer dinner accept address bigger puzzle coffee balloon committee success tomorrow millennium. the little puppy will need a good bottle of water.', 25, 94, ''),
  L('combos-4', 'combos', 'Vowel pairs', 'ea, ou, ai, ie, oo and other vowel combinations.', 'ea ou ai ie oo ee oa ui au ei. each great ready sound house through rain again piece field book choose boat road fruit build cause because receive their eight. our team will read about a quiet beach before the boat leaves.', 25, 94, 'aeiou'),
  L('combos-5', 'combos', 'Prefixes and suffixes', 'Word beginnings and endings you will type thousands of times.', 're un dis pre ly ness ment able tion ful. redo undo dislike preview quickly kindness payment readable action helpful. rewrite unhappy disagree prepare slowly darkness movement suitable station careful. unfair treatment is not acceptable.', 26, 94, ''),
  L('combos-6', 'combos', 'Consonant clusters', 'str, spr, thr, ght, sch and other tight letter groups.', 'str spr thr ght sch scr nk ck. strong spring three night school screen thank black street spread throw bright scheme scratch think quick strength twelfth. the strong wind blew through the bright street at night.', 25, 93, ''),

  // ---------------------------------------------------------------- Capital letters
  L('caps-1', 'caps', 'Right Shift', 'Capitals for letters typed with the left hand.', 'A S D F G Q W E R T Z X C V B Ada Sam Dev Fred Greta Quinn Will Emma Rosa Tara Zoe Xavier Carl Vera Ben. Rosa reads at dawn. Tara swims fast. Carl went west. Emma and Ben drew a map.', 22, 93, 'ASDFGQWERTZXCVB'),
  L('caps-2', 'caps', 'Left Shift', 'Capitals for letters typed with the right hand.', 'Y U I O P H J K L N M Yara Uma Ivan Omar Paul Hana Jack Kim Leo Nina Maya. Omar plays piano. Leo jogs at noon. Kim and Maya hiked up the hill. I hope June is warm.', 22, 93, 'YUIOPHJKLNM'),
  L('caps-3', 'caps', 'Names and places', 'Proper nouns that mix both Shift keys.', 'London Paris Tokyo Cairo Lima Oslo Delhi Sydney Toronto Nairobi Monday Friday January October. Anna flew from Oslo to Lima on a Tuesday in March. The River Nile flows north into the sea. Kofi and Mei met in Toronto last October.', 24, 93, ''),
  L('caps-4', 'caps', 'All caps and abbreviations', 'Short runs of capitals, and when to use Caps Lock.', 'USA UK EU UN FAQ PDF USB DIY CEO ASAP. Please reply ASAP. The PDF is on the USB drive. Read the FAQ first. The CEO will visit the EU office. Use Caps Lock for long runs of capitals.', 22, 93, ''),

  // ---------------------------------------------------------------- Sentences
  L('sentences-1', 'sentences', 'Short sentences', 'Simple sentences with a capital and a full stop.', 'The sun is up. We walk to the park. A dog runs by. She reads a book. The tea is hot. He fixed the old bike. Birds sing at dawn. I like the rain. They won the game. It is time to go.', 25, 94, ''),
  L('sentences-2', 'sentences', 'Everyday sentences', 'Practical sentences about daily life.', 'I left my keys on the kitchen table. The bus was late again this morning, so I walked. Please water the plants before you leave. We are meeting at the library after lunch. My sister baked bread for the whole street. Remember to charge your phone tonight.', 27, 94, ''),
  L('sentences-3', 'sentences', 'Sentences with rhythm', 'Sentences built from words that alternate between hands.', 'The girl and the man wish to visit the island. Eight rich men paid for the social. She did turn right, so they also did. Both of them work for the city. He got a big dish of fish and a map of the land. The firm got half of the profit.', 30, 94, ''),
  L('sentences-4', 'sentences', 'Longer sentences', 'Sentences with several clauses, joined by commas.', 'When the storm finally passed, the whole village came outside to look at the damage, and neighbours helped each other clear the roads. Although the train was crowded, she found a seat by the window and watched the hills roll past. If you practise for ten minutes every day, your speed will rise faster than you expect.', 28, 94, ''),

  // ---------------------------------------------------------------- Punctuation
  L('punctuation-1', 'punctuation', 'Commas and full stops', 'Lists, pauses and sentence endings.', 'Bring pens, paper, scissors and glue. First, check the oven. Then, if it is hot, add the tray. We visited Rome, Madrid, Lisbon and Athens. Yes, I agree. No, thank you. The meeting, which started late, ran until six.', 26, 94, ',.'),
  L('punctuation-2', 'punctuation', 'Questions and exclamations', 'Question marks and exclamation marks, both with Shift.', 'Who is there? What time is it? Where did you park? Stop! Watch out! Well done! Are you ready? Yes! Can you hear the rain? How wonderful! Did you finish the report? Not yet!', 25, 93, '?!'),
  L('punctuation-3', 'punctuation', 'Apostrophes', 'Contractions and possessives.', "don't can't won't it's I'm you're we'll they've she'd. It's Sam's turn. Don't touch the cat's food. We'll meet at Ana's house. I'm sure they're right. The children's books are on the teachers' desk.", 25, 94, "'"),
  L('punctuation-4', 'punctuation', 'Quotation marks', 'Quoting speech with double quotation marks.', '"Hello," she said. "Are you coming?" He replied, "Not today." "Wait!" called Tom. The sign read "Closed." "I think," said Lee, "that we should go."', 24, 93, '"'),
  L('punctuation-5', 'punctuation', 'Colons and semicolons', 'Introducing lists and joining related sentences.', 'You need three things: time, patience and practice. The rule is simple: be kind. It rained all day; we stayed inside. She loves maths; he prefers art. Pack the essentials: water, a map and a torch. The train was late; however, we arrived on time.', 25, 94, ':;'),
  L('punctuation-6', 'punctuation', 'Hyphens and dashes', 'Compound words and breaks in a sentence.', 'well-known up-to-date self-taught long-term part-time mother-in-law. It was a last-minute change. The team - tired but happy - went home. She is a world-class runner. Use a two-step plan - think first, then type.', 24, 93, '-'),
  L('punctuation-7', 'punctuation', 'Punctuation review', 'A passage that uses every mark so far.', `"Is everyone here?" asked Priya. Nobody answered; the room was silent. She checked her list: Omar, Lin, Grace and Theo. "Well," she said, "let's start without them!" It was a last-minute decision, but it worked. By the end, everyone's ideas were on the board.`, 26, 94, ''),

  // ---------------------------------------------------------------- Numbers
  L('numbers-1', 'numbers', 'Numbers 1 to 5', 'The left hand reaches up to the number row.', 'a1a s2s d3d f4f f5f 1 2 3 4 5 12 23 34 45 51 123 345 54321 11 22 33 44 55 135 241 Buy 3 cakes, 2 cups and 5 eggs. We saw 4 cats and 1 bird. Turn to page 25, line 14. Gate 3 opens at 5.', 18, 93, '12345'),
  L('numbers-2', 'numbers', 'Numbers 6 to 0', 'The right hand takes 6, 7, 8, 9 and 0.', 'j6j j7j k8k l9l ;0; 6 7 8 9 0 67 78 89 90 06 678 890 9876 60 70 80 90 100 Room 708 is on floor 7. The film runs for 96 minutes. We need 80 chairs and 9 tables. Call 6 people by 10.', 18, 93, '67890'),
  L('numbers-3', 'numbers', 'Number row review', 'Every digit, mixed in longer numbers.', '10 20 30 40 50 60 70 80 90 1234 5678 9012 3456 7890 2468 1357 1029 3847 5610 74 38 92 61 05. The code is 4719. Flight 263 leaves from gate 58. There were 1,250 runners and 980 finished.', 20, 93, '0123456789'),
  L('numbers-4', 'numbers', 'Dates and times', 'Numbers with colons and hyphens.', 'Monday 3 June at 9:30. The train leaves at 14:45 and arrives at 17:10. Her birthday is 21 August 1998. The form is due on 2025-11-30. Lunch runs from 12:00 to 13:15. The shop opens at 8:00 on Saturdays.', 22, 93, ''),
  L('numbers-5', 'numbers', 'Numbers in sentences', 'Quantities, measurements and scores in everyday writing.', 'The recipe needs 250 grams of flour and 3 eggs. Our team won 4-2 after 90 minutes. The library has 12,500 books on 6 floors. Mount Everest is 8,849 metres high. Add 15 minutes if the oven runs cool. I ran 5 km in 27 minutes.', 24, 93, ''),

  // ---------------------------------------------------------------- Symbols
  L('symbols-1', 'symbols', '@ # $ %', 'Shift with 2, 3, 4 and 5.', '@ # $ % @@ ## $$ %% @#$% 2@ 3# 4$ 5% $5 $20 $45.99 50% 75% #1 #42 name@example.com Save 25% today. The ticket costs $35. Reply to info@example.org. We finished #3 in the league.', 20, 92, '@#$%'),
  L('symbols-2', 'symbols', '^ & * ( )', 'Shift with 6, 7, 8, 9 and 0.', '^ & * ( ) && ** () (( )) 6^ 7& 8* 9( 0) 2^3 5*4 (yes) (no) (see page 9) salt & pepper *note* (optional) Bring a coat (it may rain). Smith & Sons opens at 9. The total (before tax) is 48. Multiply 7 * 6 to get 42.', 20, 92, '^&*()'),
  L('symbols-3', 'symbols', '- _ = +', 'Hyphen, underscore, equals and plus.', '- _ = + -- __ == ++ -_ =+ 2+2=4 10-3=7 x=5 y+1 user_name first_name file_v2 a+b=c 50-50 +44 = -1 The score is 3-1. Set total_cost = price + tax. Use snake_case for file names.', 20, 92, '_=+'),
  L('symbols-4', 'symbols', 'Brackets and braces', '[ ] { } for lists, code and notes.', '[ ] { } [] {} [[ ]] {{ }} [1] [2] [a] {x} {name} list[0] items[3] {key: value} [draft] Set config = {debug: true}. Read arr[2] and arr[5]. Fill in {date} and {time}. The note says [to be confirmed].', 18, 92, '[]{}'),
  L('symbols-5', 'symbols', 'Slashes and other symbols', '/ \\ | < > ` ~ and where to find them.', '/ \\ | < > ` ~ // \\\\ || <> ~/ and/or yes/no 1/2 3/4 a<b c>d x|y C:\\temp `code` <tag> 5 < 9 and 8 > 3. Save it in ~/notes/today. Choose A/B or C. Type `ls` in the terminal.', 18, 92, '/\\|<>`~'),
  L('symbols-6', 'symbols', 'Symbols in context', 'Emails, prices, hashtags and formulas as they really appear.', 'Email sales@example.com for a quote. Prices: $12.99, $7.50 and $120. Save 30% today! Tag your photos #sunset. Formula: (a + b) * 2 = c. Visit example.org/help for details. Score: 3/4 (75%). Ref #A-1042 & #B-77.', 22, 93, ''),
  L('symbols-7', 'symbols', 'Intermediate checkpoint', 'Capitals, punctuation, numbers and symbols in one passage.', `On 14 May, the Riverside Club met at 7:30 pm. "We raised $1,240 this year," said Ana, "which is 25% more than last year!" The next goals: a new website, 3 workshops and a summer fair. Questions? Email club@example.org or call (020) 555-0188.`, 25, 94, ''),

  // ---------------------------------------------------------------- Advanced: paragraphs
  L('paragraphs-1', 'paragraphs', 'A first paragraph', 'Five plain sentences in one block of text.', 'Learning to type well is a lot like learning to ride a bike. At first, every movement takes thought, and progress feels slow. Then, almost without noticing, your hands begin to find the keys on their own. The trick is to practise a little every day rather than a lot once a week. Small, steady sessions build habits that last.', 28, 94, ''),
  L('paragraphs-2', 'paragraphs', 'Describing a place', 'A descriptive passage full of everyday vocabulary.', "The market opens just after sunrise, when the air is still cool. Stall holders unload crates of oranges, peppers and fresh herbs, and the smell of baking bread drifts from a van at the corner. By nine o'clock the narrow street is crowded with shoppers, dogs and children, all moving at different speeds. Somewhere a radio plays an old song, and nobody seems to be in a hurry.", 30, 94, ''),
  L('paragraphs-3', 'paragraphs', 'A short story', 'A small piece of fiction with dialogue.', `Mira found the key under a loose stone by the gate. It was small, brass and cold, with a tag that read "Shed." She had lived in the house for a year and had never seen a shed. "Grandad," she called, "what does this open?" He looked up from his crossword, smiled slowly and said, "Follow the path past the apple trees, and you'll see."`, 30, 94, ''),
  L('paragraphs-4', 'paragraphs', 'Explaining an idea', 'A clear, factual explanation.', 'Why is the sky blue? Sunlight looks white, but it is really a mix of every colour. As it passes through the air, it meets tiny gas molecules, which scatter short wavelengths, like blue, much more strongly than long ones, like red. That scattered blue light reaches our eyes from every part of the sky. At sunset, light travels through far more air, so most of the blue is scattered away and the reds and oranges remain.', 32, 94, ''),
  L('paragraphs-5', 'paragraphs', 'A short history', 'Where the keyboard layout came from.', 'The QWERTY layout was designed for typewriters in the 1870s, long before computers existed. One popular explanation is that it separated common letter pairs so that the metal arms inside the machine would jam less often. The layout spread with the first successful typewriters, and once millions of people had learned it, changing it became almost impossible. Today it sits on phones and laptops, a design that has outlived the machines it was made for.', 32, 94, ''),
  L('paragraphs-6', 'paragraphs', 'Making an argument', 'A persuasive paragraph with linking words.', 'Some people argue that typing is no longer worth learning, since we can talk to our devices instead. However, speaking is not always practical: offices are shared, trains are noisy, and many tasks, such as editing a document or writing code, still need precise text. Furthermore, touch typing frees your attention for the ideas themselves rather than the keys. In short, it remains one of the most useful skills a person can build.', 34, 95, ''),
  L('paragraphs-7', 'paragraphs', 'Long passage', 'An extended passage to build stamina.', 'Every frog begins life in the water. In spring, a female lays a mass of jelly-covered eggs, known as spawn, among the reeds at the edge of a pond. After a week or two, tiny tadpoles wriggle free. At first they have no legs at all; they breathe through gills and feed on algae, swimming with a long, flat tail. Over the following weeks, the changes come quickly. Back legs appear first, then front legs, while the gills give way to lungs. The tail shrinks as the body absorbs it, and the young frog climbs out onto land for the first time. The whole journey, from egg to froglet, usually takes a few months, though it varies with the species and the temperature of the water. It is a remarkable change, and it happens quietly in ponds all over the world each year.', 35, 95, ''),

  // ---------------------------------------------------------------- Difficult words
  L('difficult-1', 'difficult', 'Tricky spellings', 'Commonly misspelled words.', 'necessary separate rhythm definitely occurrence accommodate privilege threshold', 25, 92, 'nscrythdl'),
  L('difficult-2', 'difficult', 'Long words', 'Stamina for longer words.', 'infrastructure characteristic correspondence sophisticated straightforward', 25, 92, 'aeiorst'),
  L('difficult-3', 'difficult', 'Awkward letter patterns', 'Words that twist your fingers or defy their sound.', 'rhythm lymph sphinx strengths twelfths awkward squirrel knowledge yacht queue colonel Wednesday hierarchy bureaucracy archaeology mischievous conscientious onomatopoeia', 24, 93, ''),
  L('difficult-4', 'difficult', 'Science and technology words', 'Technical vocabulary from science and computing.', 'photosynthesis chromosome electromagnetic hypothesis thermodynamics algorithm bandwidth encryption cryptography semiconductor biodiversity mitochondria wavelength synchronisation neuroscience astrophysics microprocessor', 25, 93, ''),
  L('difficult-5', 'difficult', 'Business vocabulary', 'Formal words from emails, reports and contracts.', 'acknowledgement accommodation correspondence reimbursement questionnaire entrepreneur liaison miscellaneous negotiable procurement stakeholder confidentiality amendment jurisdiction preliminary subsequently', 25, 93, ''),

  // ---------------------------------------------------------------- Accuracy training
  L('accuracy-1', 'accuracy', 'Precision drill', 'Target 98% accuracy. Speed does not matter here.', 'the quick brown fox jumps over the lazy dog while seven wizards quietly box', 20, 98, 'abcdefghijklmnopqrstuvwxyz'),
  L('accuracy-2', 'accuracy', 'Similar shapes', 'Words that are easy to swap.', 'form from quite quiet then than affect effect lose loose were where', 22, 97, 'fromqitehnalsw'),
  L('accuracy-3', 'accuracy', 'Mixed case precision', 'Capitals in unusual places. Aim for 97%.', "PhD BSc MSc pH kWh GHz mRNA DNA eBook MacLeod O'Neill McKay DeLuca. The pH level was 7.2. Dr MacLeod has a PhD in biology. The heater uses 2 kWh a day. Ask Ms O'Neill about the eBook.", 22, 97, ''),
  L('accuracy-4', 'accuracy', 'Codes and serial numbers', 'Letters and digits with no words to guide you.', 'AX7-K29 QZ4-8PL 77B-3MW HT0-91R ZK-5520 X9Y8Z7 B4C3D2 1A2B3C 0O0O 1l1l 5S5S 8B8B. Order ref: PX-4471-K. Serial: 3F9-2QL-77A. Batch 0B8-61Z. Code: K7M2-W9X4.', 18, 97, ''),
  L('accuracy-5', 'accuracy', 'Accuracy marathon', 'A long passage at 98% accuracy.', 'Accuracy is not about never making mistakes; it is about noticing them early and keeping them rare. Fast typists who make frequent errors spend much of their time going back to fix them, and the corrections cost far more than the seconds they saved. A careful typist, on the other hand, keeps a steady pace and rarely needs the Backspace key. Over a long document, that steady pace wins. So relax your hands, read a few words ahead, and let speed grow from accuracy rather than the other way around.', 28, 98, ''),

  // ---------------------------------------------------------------- Speed training
  L('speed-1', 'speed', 'Short word sprint', 'Short words, push the tempo.', 'it is to be or in on at we he do go so no up as an me my by of if us am', 45, 92, 'itbeoranwhdgsmyfu'),
  L('speed-2', 'speed', 'Common word flow', 'Very common words in a natural flow.', 'the and that have for not with you this but his from they say her she will one all would there their what', 50, 93, 'thaenrsoiwlyu'),
  L('speed-3', 'speed', 'Common phrases', 'Two- and three-word phrases that flow together.', 'of the in the to the on the and the it is at the for the to be in a I think you know as well as a lot of one of the at the end of the same time in order to there is a it was the first time out of the more than', 50, 93, ''),
  L('speed-4', 'speed', 'Sentence sprints', 'Short, easy sentences to push your top speed.', 'I can do it. We go out at six. She is here now. It was a good day. They ran to the car. He saw it too. Let me know. We are on our way. This is the one. All of us can go.', 50, 93, ''),
  L('speed-5', 'speed', 'Endurance run', 'A long, easy passage: hold your top speed all the way.', 'The best way to get faster is to type a lot of easy text at a pace that is just a little too quick for you. At first it will feel messy, but your hands will adapt, and the new speed will start to feel normal. Then you can raise the bar again. It is a slow climb, but it works for almost everyone who sticks with it. Keep your eyes on the words, keep your hands light, and keep going to the very end.', 45, 93, ''),

  // ---------------------------------------------------------------- Advanced practice
  L('advanced-1', 'advanced', 'Capitals and punctuation', 'Shift keys and punctuation in real sentences.', 'Hello, world. Are you ready? Yes! Let us begin: type fast, type well; then rest.', 35, 94, ',.?!:;'),
  L('advanced-2', 'advanced', 'Numbers and symbols', 'The number row and common symbols.', 'In 2024 we sold 135 units at $12.50 each, a 7% rise over 2023 (98 units).', 30, 93, '0123456789$%()'),
  L('advanced-3', 'advanced', 'Dialogue', 'A conversation full of quotation marks and contractions.', `"Did you lock the door?" asked Sam. "I think so," Jo replied, "but I'm not sure." "You're never sure!" Sam laughed. "Fine, I'll check," said Jo, already halfway down the stairs. "And while you're there, could you grab my coat?" "Anything else, your majesty?"`, 32, 94, ''),
  L('advanced-4', 'advanced', 'Dense numbers and symbols', 'Reports, statistics and formulas.', 'Q3 revenue rose 12.5% to $4.82m (up from $4.28m). Costs: rent $18,400; staff $96,250; other $7,915. Margin = (revenue - costs) / revenue. Target for Q4: +8% & 2,500 new users. Ratio 3:2, error +/- 0.5%.', 28, 94, ''),
  L('advanced-5', 'advanced', 'Mixed review', 'Everything at once: words, capitals, punctuation, numbers and symbols.', `By 6:45 am, the bakery on Elm Street already had a queue. "Two loaves, please, and a dozen rolls," said the first customer, handing over $9.60. The owner, who'd been up since 3:00, smiled. Last year she sold 41,000 loaves (about 112 a day) and she hopes to beat that by 10% this year!`, 32, 95, ''),

  // ---------------------------------------------------------------- Real-world typing
  L('realworld-1', 'realworld', 'Writing an email', 'A short, polite work email.', 'Hi Jordan, Thanks for sending the draft over this morning. I have read it through and left a few comments in the margin, mostly small wording changes. Could we talk on Thursday at 2 pm to go over the budget section? Let me know if another time suits you better. Best wishes, Alex', 32, 95, ''),
  L('realworld-2', 'realworld', 'Addresses and contact details', 'Names, addresses, postcodes and phone numbers.', 'Ms Priya Shah, Flat 3, 18 Harbour Road, Kingsport KP4 2LX. Tel: +44 20 7946 0123. Email: priya.shah@example.com. Mr Tom Reyes, 450 Maple Avenue, Suite 210, Riverton, OH 45001. Phone: (555) 010-4477.', 26, 95, ''),
  L('realworld-3', 'realworld', 'Data entry', 'Product codes, quantities and prices, like a spreadsheet.', 'SKU-1042 Blue mug 12 $8.50 SKU-1043 Green mug 6 $8.50 SKU-2210 Teapot 4 $24.00 SKU-3307 Tea towel 20 $5.25 SKU-4415 Sugar bowl 9 $11.75 Total items: 51. Total value: $459.75.', 26, 96, ''),
  L('realworld-4', 'realworld', 'Meeting notes', 'Quick, abbreviated notes with numbered points.', 'Team meeting - 12 March. Present: Kai, Rosa, Ben, Lena. 1) Launch moved to 4 April (design needs 1 more week). 2) Budget approved: $15k for ads. 3) Rosa to send the survey by Friday. Next meeting: Tues 10:00, room 2B. Action: Ben to update the plan.', 30, 94, ''),
  L('realworld-5', 'realworld', 'Web addresses and file paths', 'URLs, folders and file names.', 'https://example.com example.com/about example.org/help/faq docs/report_v2.pdf ~/projects/notes.txt C:\\Users\\sam\\notes ftp://example.net example.com/?q=mugs Open docs/report_v2.pdf and save a copy to ~/backup/2025.', 24, 95, ''),
  L('realworld-6', 'realworld', 'Writing code', 'A few lines of code with brackets, operators and quotes.', 'const total = price * qty; if (total > 100) { discount = 0.1; } for (let i = 0; i < 10; i++) { sum += i; } print("Hello, world!"); items = [1, 2, 3]; user = {name: "Ada", age: 36};', 22, 95, ''),
  L('realworld-7', 'realworld', 'A formal letter', 'The opening and body of a formal letter.', 'Dear Ms Okafor, I am writing to apply for the position of Office Coordinator, as advertised on your website on 3 February. I have four years of experience in administration, including managing schedules, preparing reports and handling correspondence. I would welcome the opportunity to discuss my application with you. Yours sincerely, Daniel Brooks', 32, 95, ''),
  L('realworld-8', 'realworld', 'Final checkpoint', 'A complete passage that tests every skill in the course.', "Congratulations: you've reached the final lesson! Since your first keys, F and J, you have learned all 26 letters, capitals, punctuation, numbers and symbols (even [brackets] and {braces}). Keep practising for 10-15 minutes a day, aim for 95% accuracy, and your speed will keep rising. Well done, and happy typing!", 35, 95, ''),
];

export function getLesson(id: string): Lesson | undefined {
  return lessons.find((l) => l.id === id);
}

/** The keys a lesson introduces, each with the finger that types it ("J: right index finger"); shown on the lesson page and in its prerendered HTML. */
export function keyFingers(lesson: Lesson): string[] {
  return [...lesson.keys].map((ch) => {
    const t = keyForChar(ch)!; // lessons-curriculum.test checks every lesson key is on the layout
    return `${ch.toUpperCase()}: ${fingerName(t.key.finger)}${t.shift ? ' with Shift' : ''}`;
  });
}

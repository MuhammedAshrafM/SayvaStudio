/**
 * Sample data for the visual prototype. None of it is real, none of it is
 * read from or written to a `.sayva` file, and no sign description here has
 * been reviewed by a linguist.
 *
 * The shapes carry only fields the Domain Model names. They are not domain
 * types and must not become them: this file is deleted with the prototype.
 */

/** `LocalizedText`: the base locale is required, every other one optional. */
export type Text = { en: string; ar?: string };

export const PROJECTS_FOLDER = 'D:\\Sayva\\Projects';

export type ProjectFixture = { id: string; name: string; ago: string; empty?: boolean };

export const PROJECTS: ProjectFixture[] = [
  { id: 'everyday-signs', name: 'Everyday Signs', ago: '2h ago' },
  { id: 'classroom', name: 'Classroom Starter Kit', ago: 'yesterday' },
  { id: 'blank', name: 'Hospital Phrases', ago: '3d ago', empty: true },
  {
    id: 'long',
    name: 'Community centre evening classes, autumn term, shared draft for all four teachers',
    ago: '2w ago',
  },
  { id: 'numbers', name: 'Numbers and Time', ago: '5w ago' },
];

export const PROJECT_NAME = 'Everyday Signs';

export type EntityState = 'Draft' | 'Active' | 'Deprecated' | 'Published' | 'Hidden' | 'Archived';

export type LocaleFixture = { code: string; name: string };

export const LOCALES: LocaleFixture[] = [
  { code: 'en-US', name: 'English (United States)' },
  { code: 'ar-SA', name: 'Arabic (Saudi Arabia)' },
  { code: 'ar-EG', name: 'Arabic (Egypt)' },
  { code: 'en-GB', name: 'English (United Kingdom)' },
  { code: 'fr-FR', name: 'French (France)' },
];

export type LanguageFixture = {
  id: string;
  code: string;
  name: string;
  state: EntityState;
  locales: string[];
  courses: number;
  signs: number;
  pack: string | null;
  updated: string;
};

export const LANGUAGES: LanguageFixture[] = [
  {
    id: 'arsl',
    code: 'arsl',
    name: 'Arabic Sign Language',
    state: 'Active',
    locales: ['en-US', 'ar-SA'],
    courses: 3,
    signs: 18,
    pack: '1.4.0',
    updated: '2h ago',
  },
  {
    id: 'bsl',
    code: 'bsl',
    name: 'British Sign Language',
    state: 'Draft',
    locales: ['en-GB'],
    courses: 0,
    signs: 0,
    pack: null,
    updated: '3d ago',
  },
  {
    id: 'asl',
    code: 'asl',
    name: 'American Sign Language',
    state: 'Archived',
    locales: ['en-US'],
    courses: 1,
    signs: 9,
    pack: '0.3.0',
    updated: '4mo ago',
  },
];

export type Art =
  | 'wave'
  | 'sunrise'
  | 'dusk'
  | 'moon'
  | 'card'
  | 'stall'
  | 'numbers'
  | 'badge'
  | 'calendar'
  | 'people';

export type AssetFixture = {
  id: string;
  type: 'Image' | 'Audio';
  file: string;
  mime: string;
  /** Pixels for an image, seconds for audio. */
  measure: string;
  checksum: string;
  alt: string;
  art?: Art;
  updated: string;
};

export const ASSETS: AssetFixture[] = [
  {
    id: 'peace-greeting',
    type: 'Image',
    file: 'peace-greeting.png',
    mime: 'image/png',
    measure: '1200 × 900',
    checksum: '9f2c…a41d',
    alt: 'A raised open hand, used as the greeting illustration.',
    art: 'wave',
    updated: '2h ago',
  },
  {
    id: 'sunrise',
    type: 'Image',
    file: 'sunrise.png',
    mime: 'image/png',
    measure: '1600 × 1200',
    checksum: '17be…0c92',
    alt: 'The sun rising over a flat horizon.',
    art: 'sunrise',
    updated: '2h ago',
  },
  {
    id: 'good-morning-audio',
    type: 'Audio',
    file: 'good-morning-ar.mp3',
    mime: 'audio/mpeg',
    measure: '0:03',
    checksum: 'c80a…77f1',
    alt: 'A voice says “good morning” in Arabic.',
    updated: '2h ago',
  },
  {
    id: 'dusk',
    type: 'Image',
    file: 'evening-street.png',
    mime: 'image/png',
    measure: '1600 × 1200',
    checksum: '5d31…e6b8',
    alt: 'A street at dusk with one lit window.',
    art: 'dusk',
    updated: '1d ago',
  },
  {
    id: 'moon',
    type: 'Image',
    file: 'night-moon.png',
    mime: 'image/png',
    measure: '1600 × 1200',
    checksum: 'a7f4…1932',
    alt: 'A crescent moon and two stars.',
    art: 'moon',
    updated: '1d ago',
  },
  {
    id: 'thank-you-card',
    type: 'Image',
    file: 'thank-you-card.png',
    mime: 'image/png',
    measure: '1200 × 900',
    checksum: '02d9…b5c0',
    alt: 'A folded card with a heart on the front.',
    art: 'card',
    updated: '3d ago',
  },
  {
    id: 'thank-you-audio',
    type: 'Audio',
    file: 'thank-you-ar.mp3',
    mime: 'audio/mpeg',
    measure: '0:02',
    checksum: 'e15b…4a07',
    alt: 'A voice says “thank you” in Arabic.',
    updated: '3d ago',
  },
  {
    id: 'name-badge',
    type: 'Image',
    file: 'name-badge.png',
    mime: 'image/png',
    measure: '1000 × 1000',
    checksum: '6c7e…d218',
    alt: 'A blank name badge on a cord.',
    art: 'badge',
    updated: '5d ago',
  },
  {
    id: 'numbers',
    type: 'Image',
    file: 'numbers-1-to-3.png',
    mime: 'image/png',
    measure: '1500 × 900',
    checksum: 'bb40…93ae',
    alt: 'The numerals one, two and three.',
    art: 'numbers',
    updated: '1w ago',
  },
  {
    id: 'calendar',
    type: 'Image',
    file: 'week-calendar.png',
    mime: 'image/png',
    measure: '1500 × 900',
    checksum: '38a1…5fd6',
    alt: 'A calendar page with seven columns.',
    art: 'calendar',
    updated: '1w ago',
  },
  {
    id: 'market-stall',
    type: 'Image',
    file: 'market-stall.png',
    mime: 'image/png',
    measure: '1600 × 1200',
    checksum: 'f093…2be4',
    alt: 'A market stall under a striped awning.',
    art: 'stall',
    updated: '2w ago',
  },
  {
    id: 'cover',
    type: 'Image',
    file: 'arsl-cover.png',
    mime: 'image/png',
    measure: '2000 × 1200',
    checksum: '71cd…8e05',
    alt: 'Three people standing together.',
    art: 'people',
    updated: '3w ago',
  },
  {
    id: 'old-badge',
    type: 'Image',
    file: 'name-badge-old-version-before-the-spring-redesign.png',
    mime: 'image/png',
    measure: '800 × 800',
    checksum: '4e66…c170',
    alt: 'An earlier drawing of the name badge.',
    art: 'badge',
    updated: '2mo ago',
  },
  {
    id: 'intro-draft',
    type: 'Audio',
    file: 'intro-draft.mp3',
    mime: 'audio/mpeg',
    measure: '0:14',
    checksum: '8d5f…7b39',
    alt: 'A spoken introduction, first draft.',
    updated: '2mo ago',
  },
];

export type SignFixture = {
  id: string;
  label: string;
  name: Text;
  description: Text;
  state: 'Draft' | 'Active' | 'Deprecated';
  asset: string | null;
  updated: string;
};

const sign = (
  id: string,
  label: string,
  en: string,
  ar: string | undefined,
  state: SignFixture['state'],
  asset: string | null,
  updated: string,
  description: Text = { en: '' },
): SignFixture => ({ id, label, name: { en, ar }, description, state, asset, updated });

export const SIGNS: SignFixture[] = [
  sign(
    'peace',
    'AS-SALAAMU-ALAYKUM',
    'Peace be upon you',
    'السلام عليكم',
    'Active',
    'peace-greeting',
    '2h ago',
    {
      en: 'The right hand moves outward from the front, palm open, and ends at shoulder height.',
      ar: 'اليد اليمنى تتحرك من الجبهة إلى الخارج، الكف مفتوح، وتنتهي عند مستوى الكتف.',
    },
  ),
  sign('morning', 'SABAH-AL-KHAYR', 'Good morning', 'صباح الخير', 'Active', 'sunrise', '2h ago'),
  sign('evening', 'MASA-AL-KHAYR', 'Good evening', 'مساء الخير', 'Active', 'dusk', '1d ago'),
  sign('night', 'TUSBIH-ALA-KHAYR', 'Good night', 'تصبح على خير', 'Draft', null, '1d ago'),
  sign('how-are-you', 'KAYFA-HALUK', 'How are you', 'كيف حالك', 'Active', null, '3d ago'),
  sign(
    'welcome',
    'AHLAN-WA-SAHLAN',
    'Welcome',
    'أهلاً وسهلاً',
    'Active',
    'peace-greeting',
    '4d ago',
  ),
  sign('thanks', 'SHUKRAN', 'Thank you', 'شكراً', 'Active', 'thank-you-card', '3d ago'),
  sign('please', 'MIN-FADLIK', 'Please', 'من فضلك', 'Active', null, '5d ago'),
  sign('excuse-me', 'AFWAN', 'Excuse me', 'عفواً', 'Active', null, '5d ago'),
  sign('sorry', 'ASIF', 'Sorry', 'آسف', 'Draft', null, '1w ago'),
  sign('goodbye', 'MAA-AS-SALAMA', 'Goodbye', 'مع السلامة', 'Active', null, '1w ago'),
  sign('tomorrow', 'ARAKA-GHADAN', 'See you tomorrow', 'أراك غداً', 'Draft', null, '1w ago'),
  sign('my-name', 'ISMI', 'My name is', 'اسمي', 'Active', 'name-badge', '5d ago'),
  sign('one', 'WAHID', 'One', 'واحد', 'Active', 'numbers', '1w ago'),
  sign('two', 'ITHNAN', 'Two', 'اثنان', 'Active', 'numbers', '1w ago'),
  sign('three', 'THALATHA', 'Three', 'ثلاثة', 'Draft', 'numbers', '1w ago'),
  sign('how-much', 'KAM', 'How much', undefined, 'Active', 'market-stall', '2w ago'),
  sign('hello-old', 'MARHABA-1', 'Hello (earlier form)', 'مرحبا', 'Deprecated', null, '2mo ago'),
];

export type Question =
  | { id: string; kind: 'Sign recognition'; prompt: Text; sign: string | null }
  | {
      id: string;
      kind: 'Multiple choice';
      prompt: Text;
      options: { id: string; text: Text }[];
      correct: string | null;
    }
  | {
      id: string;
      kind: 'Image selection';
      prompt: Text;
      options: { id: string; asset: string }[];
      correct: string | null;
    };

export type Block =
  | { id: string; kind: 'Tip'; text: Text }
  | { id: string; kind: 'Media'; asset: string; caption?: Text }
  | { id: string; kind: 'Vocabulary'; signs: string[]; note?: Text }
  | {
      id: string;
      kind: 'Exercise';
      passingScore: number | null;
      shuffle: boolean;
      questions: Question[];
    };

export type LessonFixture = {
  id: string;
  title: Text;
  description: Text;
  state: 'Draft' | 'Published';
  updated: string;
  blocks: Block[];
};

export type CategoryFixture = { id: string; title: Text; description: Text; lessons: string[] };

export type CourseFixture = {
  id: string;
  title: Text;
  description: Text;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  minutes: number;
  state: 'Draft' | 'Published' | 'Hidden';
  updated: string;
  categories: CategoryFixture[];
};

const GREETING_QUESTIONS: Question[] = [
  {
    id: 'q1',
    kind: 'Sign recognition',
    prompt: { en: 'Show the sign for “Peace be upon you”.', ar: 'أدِّ إشارة «السلام عليكم».' },
    sign: 'peace',
  },
  {
    id: 'q2',
    kind: 'Multiple choice',
    prompt: { en: 'Which greeting fits the start of the day?', ar: 'أي تحية تناسب بداية اليوم؟' },
    options: [
      { id: 'a', text: { en: 'Good evening', ar: 'مساء الخير' } },
      { id: 'b', text: { en: 'Good morning', ar: 'صباح الخير' } },
      { id: 'c', text: { en: 'Goodbye', ar: 'مع السلامة' } },
    ],
    correct: 'b',
  },
  {
    id: 'q3',
    kind: 'Image selection',
    prompt: { en: 'Choose the picture for “Good morning”.', ar: 'اختر صورة «صباح الخير».' },
    options: [
      { id: 'a', asset: 'sunrise' },
      { id: 'b', asset: 'moon' },
      { id: 'c', asset: 'market-stall' },
    ],
    correct: 'a',
  },
];

export const LESSONS: LessonFixture[] = [
  {
    id: 'saying-hello',
    title: { en: 'Saying hello', ar: 'إلقاء التحية' },
    description: { en: 'The first greeting learners need, and when to use it.' },
    state: 'Published',
    updated: '2h ago',
    blocks: [
      {
        id: 'b1',
        kind: 'Tip',
        text: {
          en: 'Look at the person before you start to sign. Eye contact tells them the greeting is for them.',
        },
      },
      {
        id: 'b2',
        kind: 'Media',
        asset: 'peace-greeting',
        caption: { en: 'Start with an open hand.', ar: 'ابدأ بيد مفتوحة.' },
      },
      {
        id: 'b3',
        kind: 'Vocabulary',
        signs: ['peace', 'morning', 'welcome'],
        note: {
          en: 'Practise each greeting twice before moving on.',
          ar: 'تدرّب على كل تحية مرتين.',
        },
      },
      {
        id: 'b4',
        kind: 'Exercise',
        passingScore: 60,
        shuffle: true,
        questions: GREETING_QUESTIONS,
      },
    ],
  },
  {
    id: 'morning-night',
    title: { en: 'Good morning, good night', ar: 'صباح الخير، تصبح على خير' },
    description: { en: 'Greetings that depend on the time of day.' },
    state: 'Published',
    updated: '1d ago',
    blocks: [
      { id: 'b1', kind: 'Media', asset: 'sunrise', caption: { en: 'Morning', ar: 'الصباح' } },
      { id: 'b2', kind: 'Vocabulary', signs: ['morning', 'evening', 'night'] },
      { id: 'b3', kind: 'Media', asset: 'good-morning-audio' },
      {
        id: 'b4',
        kind: 'Exercise',
        passingScore: null,
        shuffle: false,
        questions: [GREETING_QUESTIONS[1]!],
      },
    ],
  },
  {
    id: 'how-are-you',
    title: { en: 'How are you?', ar: 'كيف حالك؟' },
    description: { en: 'Ask the question and give a short answer.' },
    state: 'Draft',
    updated: '3d ago',
    blocks: [
      { id: 'b1', kind: 'Vocabulary', signs: ['how-are-you', 'thanks'] },
      {
        id: 'b2',
        kind: 'Exercise',
        passingScore: null,
        shuffle: false,
        questions: [
          {
            id: 'q1',
            kind: 'Sign recognition',
            prompt: { en: 'Show the sign for “How are you”.', ar: 'أدِّ إشارة «كيف حالك».' },
            sign: 'how-are-you',
          },
        ],
      },
    ],
  },
  {
    id: 'please-thanks',
    title: { en: 'Please and thank you' },
    description: { en: 'Two words that fit almost any conversation.' },
    state: 'Published',
    updated: '3d ago',
    blocks: [
      { id: 'b1', kind: 'Vocabulary', signs: ['please', 'thanks', 'excuse-me'] },
      { id: 'b2', kind: 'Media', asset: 'missing', caption: { en: 'Giving thanks', ar: 'الشكر' } },
      { id: 'b3', kind: 'Media', asset: 'thank-you-audio' },
      { id: 'b4', kind: 'Exercise', passingScore: null, shuffle: false, questions: [] },
    ],
  },
  {
    id: 'saying-sorry',
    title: { en: 'Saying sorry', ar: 'الاعتذار' },
    description: { en: 'A short apology, and how to accept one.' },
    state: 'Draft',
    updated: '1w ago',
    blocks: [{ id: 'b1', kind: 'Vocabulary', signs: ['sorry', 'excuse-me'] }],
  },
  {
    id: 'my-name',
    title: { en: 'My name is', ar: 'اسمي' },
    description: { en: 'Introduce yourself.' },
    state: 'Draft',
    updated: '5d ago',
    blocks: [
      { id: 'b1', kind: 'Media', asset: 'name-badge' },
      { id: 'b2', kind: 'Vocabulary', signs: ['my-name'] },
    ],
  },
  {
    id: 'one-to-three',
    title: { en: 'One to three', ar: 'من واحد إلى ثلاثة' },
    description: { en: 'Count to three on one hand.' },
    state: 'Draft',
    updated: '1w ago',
    blocks: [
      { id: 'b1', kind: 'Media', asset: 'numbers' },
      { id: 'b2', kind: 'Vocabulary', signs: ['one', 'two', 'three'] },
    ],
  },
  {
    id: 'days',
    title: { en: 'Days of the week' },
    description: { en: 'Name the day.' },
    state: 'Draft',
    updated: '1w ago',
    blocks: [{ id: 'b1', kind: 'Media', asset: 'calendar' }],
  },
  {
    id: 'asking-price',
    title: { en: 'Asking the price', ar: 'السؤال عن السعر' },
    description: { en: 'Ask how much something costs.' },
    state: 'Published',
    updated: '2w ago',
    blocks: [
      { id: 'b1', kind: 'Media', asset: 'market-stall' },
      { id: 'b2', kind: 'Vocabulary', signs: ['how-much', 'please'] },
      {
        id: 'b3',
        kind: 'Exercise',
        passingScore: null,
        shuffle: false,
        questions: [GREETING_QUESTIONS[0]!],
      },
    ],
  },
];

export const COURSES: CourseFixture[] = [
  {
    id: 'first-conversations',
    title: { en: 'First conversations', ar: 'المحادثات الأولى' },
    description: { en: 'Greet someone, be polite and say who you are.' },
    difficulty: 'Beginner',
    minutes: 45,
    state: 'Published',
    updated: '2h ago',
    categories: [
      {
        id: 'greetings',
        title: { en: 'Greetings', ar: 'التحيات' },
        description: { en: 'Hello and goodbye at any time of day.' },
        lessons: ['saying-hello', 'morning-night', 'how-are-you'],
      },
      {
        id: 'courtesy',
        title: { en: 'Courtesy', ar: 'المجاملة' },
        description: { en: 'Please, thank you and sorry.' },
        lessons: ['please-thanks', 'saying-sorry'],
      },
      {
        id: 'introductions',
        title: { en: 'Introductions', ar: 'التعارف' },
        description: { en: 'Names and first questions.' },
        lessons: ['my-name'],
      },
    ],
  },
  {
    id: 'numbers-time',
    title: { en: 'Numbers and time', ar: 'الأرقام والوقت' },
    description: { en: 'Count, and name the days of the week.' },
    difficulty: 'Beginner',
    minutes: 30,
    state: 'Draft',
    updated: '1w ago',
    categories: [
      {
        id: 'counting',
        title: { en: 'Counting', ar: 'العد' },
        description: { en: 'The first numbers.' },
        lessons: ['one-to-three'],
      },
      {
        id: 'week',
        title: { en: 'The week' },
        description: { en: 'Days and simple dates.' },
        lessons: ['days'],
      },
    ],
  },
  {
    id: 'market',
    title: { en: 'At the market', ar: 'في السوق' },
    description: { en: 'Prices, amounts and polite requests.' },
    difficulty: 'Intermediate',
    minutes: 40,
    state: 'Hidden',
    updated: '2w ago',
    categories: [
      {
        id: 'prices',
        title: { en: 'Prices', ar: 'الأسعار' },
        description: { en: 'Ask and answer about cost.' },
        lessons: ['asking-price'],
      },
    ],
  },
];

export type IssueFixture = {
  id: string;
  severity: 'Error' | 'Warning';
  rule: string;
  where: string;
  detail: string;
  fix: string;
  action: string;
  target: { to: string; id?: string; state?: string };
};

export const ISSUES: IssueFixture[] = [
  {
    id: 'inactive-sign',
    severity: 'Error',
    rule: 'Lessons use active signs only',
    where: 'Good morning, good night · block 2',
    detail: 'This published lesson teaches “Good night”, which is still a draft.',
    fix: 'Finish the sign and make it active, or take it out of the lesson.',
    action: 'Open the sign',
    target: { to: 'vocabulary/sign', id: 'night', state: 'draft' },
  },
  {
    id: 'missing-asset',
    severity: 'Error',
    rule: 'Every reference leads somewhere',
    where: 'Please and thank you · block 2',
    detail: 'The media block points to an asset that is not in the library.',
    fix: 'Choose another asset, or remove the block.',
    action: 'Open the lesson',
    target: { to: 'lesson', id: 'please-thanks' },
  },
  {
    id: 'no-question',
    severity: 'Error',
    rule: 'Published lessons are complete',
    where: 'Please and thank you · block 4',
    detail: 'The exercise has no questions. A published lesson needs at least one.',
    fix: 'Add a question to the exercise.',
    action: 'Open the quiz',
    target: { to: 'lesson/quiz', id: 'please-thanks', state: 'empty' },
  },
  {
    id: 'ar-title',
    severity: 'Warning',
    rule: 'Text is translated',
    where: 'Please and thank you · title',
    detail: 'There is no ar-SA text. Learners using Arabic will see the English title.',
    fix: 'Add the Arabic title.',
    action: 'Open the lesson',
    target: { to: 'lesson', id: 'please-thanks' },
  },
  {
    id: 'ar-sign',
    severity: 'Warning',
    rule: 'Text is translated',
    where: 'How much · display name',
    detail: 'There is no ar-SA text. Learners using Arabic will see the English name.',
    fix: 'Add the Arabic display name.',
    action: 'Open the sign',
    target: { to: 'vocabulary/sign', id: 'how-much' },
  },
];

/** The nine checks v1 defines: Domain Model section 7 and Pack Specification PS-05. */
export const CHECKS: { name: string; explains: string }[] = [
  {
    name: 'Every reference leads somewhere',
    explains: 'No lesson or sign points to missing content.',
  },
  {
    name: 'Published lessons are complete',
    explains: 'Each has content and at least one question.',
  },
  { name: 'Lessons use active signs only', explains: 'No draft or deprecated sign is taught.' },
  { name: 'Text is translated', explains: 'A gap is a warning; learners see the base locale.' },
  { name: 'IDs are unique', explains: 'No two items share an ID.' },
  { name: 'Everything has one parent', explains: 'No course, category or lesson is orphaned.' },
  { name: 'Order is clear', explains: 'No two items share a position.' },
  { name: 'Assets in use are protected', explains: 'No referenced asset was deleted.' },
  { name: 'The pack is self-contained', explains: 'Only the assets this language uses go in.' },
];

export const PACKS = [
  { version: '1.4.0', built: 'Dec 12, 2026', why: 'One lesson added', current: true },
  { version: '1.3.1', built: 'Nov 28, 2026', why: 'Two lessons edited', current: false },
  { version: '1.3.0', built: 'Nov 20, 2026', why: 'One course added', current: false },
];

export const TRACE_ID = 'b7c1f0e2-94';

/* Lookups. Each returns what a screen needs to show, never throws. */

export const assetById = (id: string | null) => ASSETS.find((asset) => asset.id === id);
export const signById = (id: string | null) => SIGNS.find((entry) => entry.id === id);
export const lessonById = (id: string | null) => LESSONS.find((lesson) => lesson.id === id);
export const courseById = (id: string | null) => COURSES.find((course) => course.id === id);

export function categoryById(id: string | null) {
  for (const course of COURSES) {
    const category = course.categories.find((candidate) => candidate.id === id);
    if (category) return { course, category };
  }
  return undefined;
}

export function placeOfLesson(id: string) {
  for (const course of COURSES) {
    const category = course.categories.find((candidate) => candidate.lessons.includes(id));
    if (category) return { course, category };
  }
  return undefined;
}

export const lessonsOf = (course: CourseFixture) =>
  course.categories.flatMap((category) => category.lessons);

/** Lessons that teach or test a sign. */
export const lessonsUsingSign = (id: string) =>
  LESSONS.filter((lesson) =>
    lesson.blocks.some(
      (block) =>
        (block.kind === 'Vocabulary' && block.signs.includes(id)) ||
        (block.kind === 'Exercise' &&
          block.questions.some(
            (question) => question.kind === 'Sign recognition' && question.sign === id,
          )),
    ),
  );

export type AssetUse = { type: string; name: string; to: string; id: string };

export function usesOfAsset(id: string): AssetUse[] {
  const signs = SIGNS.filter((entry) => entry.asset === id).map((entry) => ({
    type: 'Sign',
    name: entry.name.en,
    to: 'vocabulary/sign',
    id: entry.id,
  }));
  const lessons = LESSONS.filter((lesson) =>
    lesson.blocks.some(
      (block) =>
        (block.kind === 'Media' && block.asset === id) ||
        (block.kind === 'Exercise' &&
          block.questions.some(
            (question) =>
              question.kind === 'Image selection' &&
              question.options.some((option) => option.asset === id),
          )),
    ),
  ).map((lesson) => ({ type: 'Lesson', name: lesson.title.en, to: 'lesson', id: lesson.id }));
  const cover =
    id === 'cover'
      ? [{ type: 'Language', name: 'Arabic Sign Language', to: 'language/settings', id: 'arsl' }]
      : [];
  return [...cover, ...signs, ...lessons];
}

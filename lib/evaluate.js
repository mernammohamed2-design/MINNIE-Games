'use strict';
/**
 * PRIVATE answer evaluator for the Minnie Game.
 * This file runs ONLY on the server (api/submit.js). It is never served to browsers.
 *
 * Pipeline per answer:
 *   1. Text normalization (Arabic digits, alef/yaa/taa-marbuta variants, diacritics,
 *      tatweel, repeated letters, punctuation/separators, Arabic prefixes like ال / و / لل)
 *   2. Predefined synonym lists (Arabic + English + transliterations) per concept
 *   3. Fuzzy spelling match (Damerau-Levenshtein, threshold depends on word length)
 *   4. Concept counting, so duplicates are never counted twice
 * No LLM is used, so unrelated answers cannot be accepted "by similarity".
 */

// ---------------------------------------------------------------- normalization

function normalize(input) {
  let s = String(input == null ? '' : input).slice(0, 700);
  s = s.normalize('NFKC');
  s = s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  s = s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  s = s.toLowerCase();
  s = s.replace(/[ً-ٰٟـ]/g, ''); // diacritics + tatweel
  s = s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىیئ]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ک/g, 'ك')
    .replace(/پ/g, 'ب')
    .replace(/ڤ/g, 'ف')
    .replace(/ء/g, '');
  s = s.replace(/(.)\1{2,}/gu, '$1'); // "كرووووت" -> "كروت"
  s = s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return s;
}

const PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و'];

function stripPrefix(tok) {
  if (!/^[؀-ۿ]+$/.test(tok)) return tok;
  for (const p of PREFIXES) {
    if (tok.startsWith(p) && tok.length - p.length >= 3) return tok.slice(p.length);
  }
  return tok;
}

function tokenize(normalized) {
  return normalized.split(' ').filter(Boolean).map(stripPrefix);
}

// ------------------------------------------------------------------ fuzzy match

// Damerau-Levenshtein (optimal string alignment): a transposition counts as 1 edit.
function editDistance(a, b) {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (!al) return bl;
  if (!bl) return al;
  const d = [];
  for (let i = 0; i <= al; i++) {
    d[i] = [i];
  }
  for (let j = 0; j <= bl; j++) d[0][j] = j;
  for (let i = 1; i <= al; i++) {
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[al][bl];
}

function maxEdits(len) {
  if (len >= 10) return 2;
  if (len >= 7) return 1;
  return 0; // short words must match exactly (prevents e.g. كراسه ~ كراسي)
}

// A synonym starting with "=" is matched exactly (no fuzzy).
function compileSynonym(raw) {
  const exact = raw.startsWith('=');
  const text = exact ? raw.slice(1) : raw;
  const tokens = tokenize(normalize(text));
  return { tokens, compact: tokens.join(''), exact };
}

function compileConcept(def) {
  return { id: def.id, label: def.label, syn: def.syn.map(compileSynonym) };
}

function conceptHit(tokens, concept) {
  for (const syn of concept.syn) {
    const n = syn.tokens.length;
    if (!n) continue;
    const limit = syn.exact ? 0 : maxEdits(syn.compact.length);
    for (let k = 1; k <= n + 1; k++) {
      for (let i = 0; i + k <= tokens.length; i++) {
        const w = tokens.slice(i, i + k).join('');
        if (w === syn.compact) return true;
        if (limit > 0 && Math.abs(w.length - syn.compact.length) <= limit && editDistance(w, syn.compact) <= limit) {
          return true;
        }
      }
    }
  }
  return false;
}

function matchedConcepts(text, concepts, preStrip) {
  let norm = normalize(text);
  if (preStrip) norm = norm.replace(preStrip, ' ');
  const tokens = tokenize(norm);
  return concepts.filter((c) => conceptHit(tokens, c));
}

// --------------------------------------------------------------- concept tables

const MAGAZINE = {
  id: 'magazine',
  label: 'Magazine',
  syn: ['magazine', 'magazines', 'magazin', 'magzine', 'مجله', 'مجلات', 'ماجازين', 'ماجزين', 'ماجازينه'],
};

const CARDS = {
  id: 'cards',
  label: 'Cards',
  syn: ['cards', 'card', 'greeting card', 'كروت', 'كارت', 'كاردز', 'كارتات', 'كارد', 'بطاقه', 'بطاقات'],
};

const Q2_CONCEPTS = [
  {
    id: 'bookbox',
    label: 'Book Box',
    syn: ['book box', 'bookbox', 'books box', 'بوك بوكس', 'بوكس بوك', 'بوكس بوكس', '=بوت بوك', '=بوكس', '=بوكسات'],
  },
  MAGAZINE,
  {
    id: 'redbull',
    label: 'Red Bull',
    syn: ['red bull', 'redbull', 'ريد بول', 'ريد بل', 'ريدبول'],
  },
  {
    id: 'aivideos',
    label: 'AI Videos',
    syn: [
      '=ai', 'ai video', 'ai videos', 'a i videos', 'artificial intelligence', 'ai reels',
      'فيديوهات ai', 'فيديو ai', 'فيديوهات ايه اي', 'فيديوهات اي اي', 'فيديو ايه اي',
      'ذكا اصطناعي', 'ذكا صناعي', 'الذكا الاصطناعي', 'فيديوهات ذكا', 'فيديو ذكا',
    ],
  },
  {
    id: 'giveaways',
    label: 'Giveaways',
    syn: ['giveaways', 'giveaway', 'give away', 'give aways', 'جيف اواي', 'جيفاواي', 'جيف اوي', 'توزيعات', 'توزيعه', 'توزيع'],
  },
  {
    id: 'radio',
    label: 'Radio Medallion',
    syn: [
      'radio medallion', 'radio medalion', 'medallion radio', 'radio medal', '=radio', 'medallion',
      'راديو', 'راديو ميداليه', 'راديو ميدليه', 'ميداليه', 'ميدليه', 'ميداليا',
    ],
  },
  {
    id: 'senior',
    label: 'Senior Sticks',
    syn: [
      'senior sticks', 'senior stick', '=senior', '=seniors', '=sinior', '=senyor', '=sticks', '=stick',
      'سينيور ستيكس', 'سينيور ستيك', 'سنيور ستيكس', 'سينيور ستكس', 'سينيور', 'سنيور', 'ستيكس', 'ستكس', 'ستيك',
    ],
  },
  CARDS,
];

const NOTEBOOK = {
  id: 'notebook',
  label: 'Notebook',
  syn: [
    'notebook', 'notebooks', 'note book', 'note books', 'notepad', 'note pad', 'notbook', 'notebok',
    '=note', '=notes', 'نوت بوك', 'نوتبوك', 'نوت بوكس', 'نوتس', 'نوت', 'كراسه', 'كراسات', 'كراس', 'كراريس', 'دفتر', 'دفاتر',
  ],
};

// "coloring book" is a DIFFERENT product from a notebook, so strip it before Q3 matching.
const COLORING_PHRASE =
  /(?:كراسه|كراسات|كراس|كراريس|دفتر|دفاتر|كتاب|كتب)\s+(?:ال)?تلوين|colou?ring\s*books?/g;

const Q4_CONCEPTS = [
  {
    id: 'coloring',
    label: 'Coloring Book',
    syn: [
      'coloring book', 'colouring book', 'coloringbook', 'coloring books', 'color book', 'coloring', 'colouring',
      'كراسه تلوين', 'كراسات تلوين', 'كراسه التلوين', 'كتاب تلوين', 'دفتر تلوين', 'كلرينج بوك', 'كولورينج بوك',
      'تلوين', 'كراسه', 'كراسات',
    ],
  },
  MAGAZINE,
  {
    id: 'chocolate',
    label: 'Chocolate',
    syn: [
      'chocolate', 'chocolates', 'chocolat', 'choco', 'chocolata',
      'شوكولاته', 'شوكولا', 'شيكولاته', 'شيكولا', 'شوكلاته', 'شكولاته', 'شكلاته', 'شوكلاتا', 'شوكلت', 'شوكولاتات',
    ],
  },
  CARDS,
];

const Q5_CONCEPT = {
  id: 'engagement',
  label: 'Engagement',
  syn: [
    'engagement', 'engagment', 'engagament', 'engagement party', 'engagement design', 'engaged',
    'خطوبه', 'خطبه', 'خطوبتي', 'خطوبتها', 'خطوبتك', 'خطوبات', 'حفله خطوبه', 'تصميم خطوبه',
    'تصميم للخطوبه', 'للخطوبه', 'لخطوبه',
  ],
};

// Q6 (PRIVATE, never shown to players): the concept behind the name "Minnie Design" = Minnie Mouse.
// Anything clearly related to that concept is accepted (Minnie, Mouse, Mickey, Disney, cartoon...), in Arabic or English.
const Q6_CONCEPT = {
  id: 'concept',
  label: 'Minnie Mouse concept',
  syn: [
    'minnie', 'minnie mouse', 'minni', 'minie', 'mini mouse', 'minnie mous', 'mouse', 'mickey', 'micky', 'mickey mouse',
    'disney', 'walt disney', 'cartoon', 'cartoon character', 'disney character',
    'ميني', 'ميني ماوس', 'ميني موس', 'ميني ماوز', 'ميني الفارة', 'ميني فارة', 'ماوس', 'موس', 'ماوز',
    'ميكي', 'ميكي ماوس', 'ميكي موس', 'ميكى', 'ديزني', 'ديزنى', 'دزني', 'كارتون', 'شخصيه كرتونيه', 'شخصية كرتونية',
    'فار', 'فارة', 'الفارة', 'فأر', 'فأرة', 'الفأر',
  ],
};

const C = {
  q6: compileConcept(Q6_CONCEPT),
  q2: Q2_CONCEPTS.map(compileConcept),
  q3: compileConcept(NOTEBOOK),
  q4: Q4_CONCEPTS.map(compileConcept),
  q5: compileConcept(Q5_CONCEPT),
};

// ---------------------------------------------------------------------- Q1 date

const AUGUST_WORDS = [
  'august', 'aug', 'augest', 'agust', 'augst', 'augus',
  'اغسطس', 'اغسطص', 'اغسطش', 'اغسطوس', 'اب',
].map((w) => normalize(w));

function evalQ1(text) {
  let s = normalize(text);
  s = s.replace(/(\d)(\p{L})/gu, '$1 $2').replace(/(\p{L})(\d)/gu, '$1 $2');
  const nums = (s.match(/\d+/g) || []).map((n) => parseInt(n, 10));
  if (!nums.includes(2025)) return { correct: false, detail: 'Year 2025 not found' };
  const tokens = s.split(' ').filter(Boolean);
  const hasWord = tokens.some((t) => {
    if (/^\d+$/.test(t)) return false;
    return AUGUST_WORDS.some((w) => t === w || (w.length >= 5 && editDistance(t, w) <= 1));
  });
  if (hasWord) return { correct: true, detail: 'August + 2025' };
  const others = nums.filter((n, i) => !(n === 2025 && i === nums.indexOf(2025)));
  const yearIdx = nums.indexOf(2025);
  if (nums.length === 2 && others[0] === 8) return { correct: true, detail: 'Month 8 + 2025' };
  if (nums.length === 3 && (yearIdx === 0 || yearIdx === 2) && nums[1] === 8) {
    return { correct: true, detail: 'Date with month 8 + 2025' };
  }
  return { correct: false, detail: 'Month is not August' };
}

// ------------------------------------------------------------------- evaluators

function evalQ2(text) {
  const hits = matchedConcepts(text, C.q2);
  return {
    correct: hits.length >= 5,
    detail: `${hits.length}/8 unique items found (need 5): ${hits.map((h) => h.label).join(', ') || 'none'}`,
  };
}

function evalQ3(text) {
  const hits = matchedConcepts(text, [C.q3], COLORING_PHRASE);
  if (!hits.length) return { correct: false, detail: 'Notebook not found' };
  // Anti "list everything" guard: naming 4+ other Minnie items is not an answer to "most requested product".
  const others = matchedConcepts(text, C.q2);
  if (others.length >= 4) return { correct: false, detail: 'Listed many unrelated items (guess-all guard)' };
  return { correct: true, detail: 'Notebook' };
}

function evalQ4(text) {
  const hits = matchedConcepts(text, C.q4);
  const missing = C.q4.filter((c) => !hits.includes(c)).map((c) => c.label);
  return {
    correct: hits.length === 4,
    detail: hits.length === 4 ? 'All 4 items found' : `${hits.length}/4 found. Missing: ${missing.join(', ')}`,
  };
}

function evalQ5(text) {
  const hit = matchedConcepts(text, [C.q5]).length > 0;
  return { correct: hit, detail: hit ? 'Engagement' : 'Engagement not found' };
}

function evalQ6(text) {
  const hit = matchedConcepts(text, [C.q6]).length > 0;
  return { correct: hit, detail: hit ? 'Minnie Mouse concept found' : 'Minnie Mouse concept not found' };
}

function evaluate(answers) {
  const a = Array.from({ length: 6 }, (_, i) => String((answers && answers[i]) || ''));
  const per = [evalQ1(a[0]), evalQ2(a[1]), evalQ3(a[2]), evalQ4(a[3]), evalQ5(a[4]), evalQ6(a[5])];
  const score = per.filter((p) => p.correct).length;
  return { perQuestion: per, score, total: per.length, winner: score === per.length };
}

module.exports = { evaluate, normalize, editDistance, tokenize };

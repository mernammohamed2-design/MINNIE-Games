'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { evaluate } = require('../lib/evaluate');

const q = (i, text) => {
  const answers = ['', '', '', '', '', ''];
  answers[i] = text;
  return evaluate(answers).perQuestion[i].correct;
};

// ---------------------------------------------------------------- Q1: August 2025
test('Q1 accepts every August 2025 variation', () => {
  const ok = [
    'August 2025', 'august 2025', 'Aug 2025', 'August of 2025', 'Augest 2025', 'aug2025',
    '8/2025', '08/2025', '8-2025', '08-2025', '2025/8', '٢٠٢٥/٨', '٨/٢٠٢٥',
    'أغسطس ٢٠٢٥', 'اغسطس ٢٠٢٥', 'اغسطس 2025', 'شهر ٨ سنة ٢٠٢٥', 'شهر 8 سنة 2025',
    '8th month of 2025', 'بدات في اغسطس 2025', '15 August 2025', '15/8/2025', '2025/08/15',
    'it started in August, 2025!',
  ];
  for (const t of ok) assert.ok(q(0, t), `should accept: ${t}`);
});

test('Q1 rejects wrong dates and junk', () => {
  const bad = [
    '', 'September 2025', 'July 2025', 'August 2024', '2025', 'August', '9/2025', '12/2025',
    '8/2024', '18/9/2025', '8/9/2025', 'سبتمبر ٢٠٢٥', 'يوليو 2025', 'hello', '2025 2025', '80/2025',
  ];
  for (const t of bad) assert.ok(!q(0, t), `should reject: ${t}`);
});

// ---------------------------------------------------------------- Q2: >= 5 of 8
test('Q2 accepts 5, 6, 7 and 8 unique items (English, Arabic, mixed)', () => {
  const ok = [
    'book box, magazine, red bull, ai videos, giveaways', // exactly 5
    'مجلة، كروت، ريد بول، توزيعات، راديو', // exactly 5
    'Book Box, Magazine, Red Bull, AI Videos, Giveaways, Radio Medallion, Senior Sticks, Cards',
    'book box, magazine, red bull, ai videos, giveaways, cards',
    'بوك بوكس، مجلة، ريد بول، فيديوهات AI، توزيعات، كروت',
    'بوكس بوك مجله ريد بول فيديوهات ذكاء اصطناعي توزيعات راديو الميدالية سينيور ستيكس كروت',
    'مجلة و ريد بول و توزيعات و كروت و راديو الميدلية و سينيور ستيكس',
    'cards; giveaways; red bull; magazine; bookbox; radio medallion',
    'Magazine\nCards\nRedbull\nGiveaways\nSenior Sticks\nRadio',
    'المجلة والكروت وريد بول والتوزيعات وسينيور ستيكس وفيديوهات الذكاء الاصطناعي',
    'magazin, red bull, giveaway, card, senior stick, radio medalion',
    'بوت بوك، مجلة، ريد بول، توزيعات، كروت، راديو الميدالية',
  ];
  for (const t of ok) assert.ok(q(1, t), `should accept: ${t}`);
});

test('Q2 rejects fewer than 5 unique items, duplicates and unrelated text', () => {
  const bad = [
    '',
    'book box, magazine, red bull, ai videos', // only 4
    'مجلة، كروت، ريد بول، توزيعات', // only 4
    'magazine magazine magazine مجلة مجلة cards cards كروت red bull ريد بول', // duplicates -> 3
    'notebook, sticker, pen, pencil, bag, mug, cup, bottle',
    'قلم كراسة شنطة كوب ميدالية ستيكر',
    'I love Minnie Design so much, they make beautiful things',
    'bull, red, box, book, ai',
  ];
  for (const t of bad) assert.ok(!q(1, t), `should reject: ${t}`);
});

// ---------------------------------------------------------------- Q3: notebook
test('Q3 accepts notebook equivalents', () => {
  const ok = [
    'Notebook', 'Note Book', 'Notebooks', 'Notepad', 'notebok', 'notbook', 'نوت بوك', 'نوتبوك',
    'النوت بوك', 'كراسة', 'كراسات', 'دفتر', 'دفاتر', 'الدفتر', 'النوتبوك', 'ال notebook',
    'the notebook!', 'اكتر حاجه النوت بوك طبعا',
  ];
  for (const t of ok) assert.ok(q(2, t), `should accept: ${t}`);
});

test('Q3 rejects other products, coloring book and list-everything answers', () => {
  const bad = [
    '', 'magazine', 'كروت', 'كراسي', 'book box', 'ستيكر', 'كراسة تلوين', 'coloring book', 'كتاب تلوين',
    'chocolate', 'بوك',
    'book box, magazine, red bull, giveaways, cards, notebook', // guess-all guard
  ];
  for (const t of bad) assert.ok(!q(2, t), `should reject: ${t}`);
});

// ---------------------------------------------------------------- Q4: all 4
test('Q4 accepts all four items in any order / language / spelling', () => {
  const ok = [
    'coloring book, magazine, chocolate, card',
    'Card, Chocolate, Magazine, Coloring Book',
    'كراسة تلوين ومجلة وشوكولاتة وكارت',
    'كارت، شوكولاته، مجله، كراسة تلوين',
    'مجلة شيكولاتة كارت كراسة',
    'colouring book + magazin + chocolat + cards',
    'كراسة تلوين و magazine و شوكولاتة و card',
    'تلوين، مجلة، شوكلاته، كروت',
  ];
  for (const t of ok) assert.ok(q(3, t), `should accept: ${t}`);
});

test('Q4 rejects when any item is missing', () => {
  const bad = [
    '', 'coloring book, magazine, chocolate', 'مجلة وكارت وشوكولاتة', 'كراسة تلوين ومجلة وكارت',
    'chocolate, card, coloring book, pen', 'book box, red bull, cards, radio', 'magazine magazine magazine card',
  ];
  for (const t of bad) assert.ok(!q(3, t), `should reject: ${t}`);
});

// ---------------------------------------------------------------- Q5: engagement
test('Q5 accepts engagement equivalents', () => {
  const ok = [
    'Engagement', 'engagement party', 'Engagement Design', 'engagment', 'خطوبة', 'خطوبه', 'حفلة خطوبة',
    'تصميم خطوبة', 'تصميم للخطوبة', 'الخطوبة', 'للخطوبه', 'كانت خطوبة', 'خطوبتي',
  ];
  for (const t of ok) assert.ok(q(4, t), `should accept: ${t}`);
});

test('Q5 rejects other occasions and junk', () => {
  const bad = ['', 'wedding', 'فرح', 'birthday', 'عيد ميلاد', 'تخرج', 'graduation', 'كتب كتاب', 'hello world', 'اي مناسبة'];
  for (const t of bad) assert.ok(!q(4, t), `should reject: ${t}`);
});

// ---------------------------------------------------------------- Q6: Minnie Mouse concept
test('Q6 accepts anything related to the Minnie Mouse concept (Arabic / English)', () => {
  const ok = [
    'Minnie Mouse', 'minnie mouse', 'MINNIE MOUSE', 'ميني ماوس', 'ميني موس', 'ميني', 'ماوس', 'Mouse',
    'الاسم جاي من ميني ماوس', 'because of Minnie Mouse', 'Mickey', 'ميكي', 'Disney', 'ديزني', 'كارتون', 'الفارة ميني',
  ];
  for (const t of ok) assert.ok(q(5, t), `should accept: ${t}`);
});

test('Q6 rejects unrelated answers', () => {
  const bad = ['', 'hello', 'تصميم', 'design', 'ورد', 'christmas', 'بنت', 'اسم حلو'];
  for (const t of bad) assert.ok(!q(5, t), `should reject: ${t}`);
});

// ---------------------------------------------------------------- all scores 0..6
const RIGHT = [
  'اغسطس ٢٠٢٥',
  'book box, magazine, red bull, ai videos, giveaways, radio medallion',
  'نوت بوك',
  'كراسة تلوين، مجلة، شوكولاتة، كارت',
  'خطوبة',
  'ميني ماوس',
];
const WRONG = ['September 2024', 'pen, pencil', 'magazine', 'chocolate', 'wedding', 'hello'];

test('Every score from 0/6 to 6/6 is reachable and exact', () => {
  for (let target = 0; target <= 6; target++) {
    const answers = RIGHT.map((r, i) => (i < target ? r : WRONG[i]));
    const res = evaluate(answers);
    assert.strictEqual(res.score, target, `target ${target}`);
    assert.strictEqual(res.winner, target === 6);
  }
});

test('Every combination of right/wrong (64 cases) scores correctly', () => {
  for (let mask = 0; mask < 64; mask++) {
    const answers = RIGHT.map((r, i) => (mask & (1 << i) ? r : WRONG[i]));
    const expected = [0, 1, 2, 3, 4, 5].filter((i) => mask & (1 << i)).length;
    assert.strictEqual(evaluate(answers).score, expected, `mask ${mask}`);
  }
});

test('Empty / missing / hostile input never throws and scores 0', () => {
  assert.strictEqual(evaluate([]).score, 0);
  assert.strictEqual(evaluate(['', '', '', '', '', '']).score, 0);
  assert.strictEqual(evaluate(null).score, 0);
  assert.strictEqual(evaluate(['<script>alert(1)</script>', '😀😀😀', '١٢٣', ' ', 'a'.repeat(100000), '']).score, 0);
});

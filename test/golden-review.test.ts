import assert from 'node:assert/strict';
import { test } from 'node:test';

import { REVIEW_ADDITIONS, REVIEW_REPLACEMENTS, withReviewReplacements as replaceText, withoutReviewAdditions as removeAdditions } from './golden-review.ts';

import type { ReviewAddition, ReviewReplacement } from './golden-review.ts';

const ADDITIONS: readonly ReviewAddition[] = [{ kind: 'where-to-start', why: 'Test: a complete section' }];
const REPLACEMENTS: readonly ReviewReplacement[] = [{ why: 'Test: clarify a method', before: 'A former method line.', after: 'A clarified method line.' }];
const withoutReviewAdditions = (review: string, additions = ADDITIONS) => removeAdditions(review, additions);
const withReviewReplacements = (review: string, replacements = REPLACEMENTS) => replaceText(review, replacements);

const row = (name: string, top: string, under: string, minimum: string, source = '`foreground` (set by the theme)') => `| ${name}<br>Editor: **1.00:1**, minimum 3:1<br>${minimum} | \`${top}\` ${source}<br>\`${under}\` \`background\` (set by the theme) |`;
const rows = [
  row('`Token: class selected`, `Semantic: type selected`', '#101010', '#101010', 'project rule'),
  row('`Terminal ANSI BrightBlack`', '#101010', '#101010', 'project rule'),
  row('`gitDecoration.ignoredResourceForeground / sideBar.background`', '#101010', '#101010', 'project rule'),
  row('`Focus indicator`', '#202020', '#202020', 'WCAG 1.4.11', '`focusBorder` (set by the theme), transparent (`#FFF0`) over `#202020`'),
  row('`Cursor`', '#202020', '#212121', 'WCAG 1.4.11'),
].join('\n');

const start = `
## Where to start

5 of the 6 contrast ratios below the applied minimum have two identical colors: the text or the element cannot be seen against what the audit puts behind it.

- **Text:** \`Token: class selected\`, \`Semantic: type selected\`, \`Terminal ANSI BrightBlack\`, \`gitDecoration.ignoredResourceForeground / sideBar.background\`, shown in \`#101010\`.
- **Borders, icons and indicators:** \`Focus indicator\` (fully transparent color), shown in \`#202020\`.

For the keys and rules that several results share, see [before changing a color](#before-changing).
`;

const before = `# Synthetic review

## At a glance

Six failed contrasts.

## What already works well

An existing observation.

## Contrast opportunities

### Theme-defined colors (6)

| Check and measure | Text or element, then what is behind it |
| --- | --- |
${rows}

### Before changing a color

An existing shared key.

## Color distinction observations

An existing pair.
`;
const after = before.replace('\n## What already works well\n', `${start}\n## What already works well\n`)
  .replace('\n### Before changing a color\n', '\n<a id="before-changing"></a>\n\n### Before changing a color\n');

test('the review additions have their own declaration, separate from row notes', () => {
  assert.deepEqual(REVIEW_ADDITIONS, []);
  assert.equal(removeAdditions(after), after);
  assert.deepEqual(ADDITIONS.map(({ kind }) => kind), ['where-to-start']);
  assert.equal(withoutReviewAdditions(after, []), after);
  assert.throws(() => withoutReviewAdditions(after, [...ADDITIONS, ...ADDITIONS]), /declaration/);
  assert.throws(() => withoutReviewAdditions(after, [{ kind: 'where-to-start', why: '' }]), /declaration/);
});

test('only the declared section and anchor are removed after their contents match the complete tables', () => {
  assert.equal(withoutReviewAdditions(after), before);
  // The wording does not prescribe an order among labels of the same kind and color.
  assert.equal(withoutReviewAdditions(after.replace('`Token: class selected`, `Semantic: type selected`, `Terminal ANSI BrightBlack`', '`Terminal ANSI BrightBlack`, `Semantic: type selected`, `Token: class selected`')), before);
});

test('transparent source colors are recognized in short and long hex, in either case', () => {
  for (const color of ['#abc0', '#ABC0', '#123abc00', '#123ABC00', '#123aBc00']) {
    assert.equal(withoutReviewAdditions(after.replace('#FFF0', color)), before.replace('#FFF0', color), color);
  }
});

test('the review control rejects errors in the new section and keeps unrelated differences visible', () => {
  const mutations: readonly [string, string][] = [
    ['count', after.replace('5 of the 6 contrast ratios below', '4 of the 6 contrast ratios below')],
    ['missing result', after.replace('`Token: class selected`, `Semantic: type selected`, `Terminal ANSI BrightBlack`, ', '')],
    ['wrong color', after.replace('shown in `#101010`', 'shown in `#303030`')],
    ['missing transparency', after.replace('`Focus indicator` (fully transparent color)', '`Focus indicator`')],
    ['invented transparency', after.replace('`Terminal ANSI BrightBlack`, `gitDecoration.', '`Terminal ANSI BrightBlack` (fully transparent color), `gitDecoration.')],
    ['wrong kind', after.replace('- **Text:**', '- **Borders, icons and indicators:**')],
    ['wrong link', after.replace('](#before-changing)', '](#other-theme-before-changing)')],
    ['missing anchor', after.replace('<a id="before-changing"></a>\n\n', '')],
    ['duplicate anchor', after.replace('<a id="before-changing"></a>', '<a id="before-changing"></a>\n<a id="before-changing"></a>')],
    ['missing section', before],
    ['duplicate section', after.replace(start, `${start}${start}`)],
    ['extra content', after.replace('5 of the 6 contrast ratios below', 'Undeclared recommendation.\n\n5 of the 6 contrast ratios below')],
    ['wrong place', after.replace(start, '').replace('\n## Contrast opportunities\n', `${start}\n## Contrast opportunities\n`)],
    ['extra color group', after.replace('shown in `#101010`.', 'shown in `#101010`; `Cursor`, shown in `#101010`.')],
    ['changed existing observation', after.replace('An existing observation.', 'Changed existing observation.')],
    ['removed existing pair', after.replace('An existing pair.\n', '')],
    ['changed measure', after.replace('**1.00:1**', '**1.01:1**')],
  ];
  for (const [name, changed] of mutations) {
    let accepted = false;
    try { accepted = withoutReviewAdditions(changed) === before; } catch { /* Invalid additions fail before comparison. */ }
    assert.equal(accepted, false, name);
  }
});

test('the review control handles no failed contrast, one unequal pair, and a section without shared keys', () => {
  const empty = before.replace(rows, '').replace('\n### Before changing a color\n\nAn existing shared key.\n', '');
  assert.equal(withoutReviewAdditions(empty), empty);
  assert.throws(() => withoutReviewAdditions(empty.replace('\n## What already works well\n', `${start}\n## What already works well\n`)), /without a failed contrast/);
  const single = empty.replace('| --- | --- |', `| --- | --- |\n${row('`Editor: text / background`', '#101010', '#111111', 'WCAG 1.4.3')}`);
  const sentence = '\n## Where to start\n\nNone of the 1 contrast ratio below the applied minimum has two identical colors.\n';
  assert.equal(withoutReviewAdditions(single.replace('\n## What already works well\n', `${sentence}\n## What already works well\n`)), single);
});

test('common review text has one exact declaration, for both golden scenarios and any comparison input', () => {
  assert.deepEqual(REVIEW_REPLACEMENTS, []);
  const change = REPLACEMENTS[0];
  assert.ok(change);
  assert.equal(replaceText(change.before), change.before);
  const reference = `Other text.\n${change.before}\nMore text.\n`;
  const expected = `Other text.\n${change.after}\nMore text.\n`;
  assert.equal(withReviewReplacements(reference), expected);
  assert.equal(withReviewReplacements('', []), '');
  assert.equal(withReviewReplacements(''), '');
  assert.equal(withReviewReplacements(reference, []), reference);
  for (const wrong of ['', change.before + ' Changed.', change.after, `${change.before}\n${change.before}`]) {
    assert.throws(() => withReviewReplacements(`Other text.\n${wrong}\nMore text.\n`), /exactly once/);
  }
  for (const invalid of [{ ...change, why: '' }, { ...change, before: '' }, { ...change, after: change.before }, { ...change, after: `${change.after}\nExtra line.` }]) {
    assert.throws(() => withReviewReplacements(reference, [invalid]), /invalid declaration/);
  }
  assert.throws(() => withReviewReplacements(reference, [...REPLACEMENTS, ...REPLACEMENTS]), /exactly once/);
  for (const changed of [expected.replace('Other text.', 'Changed text.'), expected.replace(change.after, change.after + ' Extra.'), expected.replace(change.after, change.before), expected + 'Undeclared recommendation.\n']) {
    assert.notEqual(changed, withReviewReplacements(reference));
  }
});

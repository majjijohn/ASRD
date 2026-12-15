import assert from 'node:assert/strict';
import test from 'node:test';
import { pickText, translations } from '../src/i18n.js';

test('Telugu and English translations provide fallback safely', () => {
  assert.equal(pickText('te', 'Paderu', 'పాడేరు'), 'పాడేరు');
  assert.equal(pickText('te', 'Paderu', ''), 'Paderu');
  assert.equal(pickText('en', 'Paderu', 'పాడేరు'), 'Paderu');
  assert.ok(translations.en.statusLabels.verified);
  assert.ok(translations.te.statusLabels.verified);
});

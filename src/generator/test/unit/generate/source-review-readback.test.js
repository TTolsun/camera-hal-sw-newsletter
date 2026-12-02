const assert = require('node:assert/strict');
const test = require('node:test');
const { readBackPublicArticles } = require('../../../quality/source-review-readback');

const KEYS = ['condition', 'observable', 'decision_rule', 'headline_effect', 'takeaway_effect'];

function row(index, body = '정상 출력에서는 마지막 이벤트 번호가 첫 입력 번호보다 큽니다.') {
  return {
    source_only_anchors: [{ description: 'PRIVATE_SOURCE_CRITERION' }],
    source_documents: [{ text: 'PRIVATE_SOURCE_DOCUMENT' }],
    public_article: { internal_note: 'PRIVATE_INTERNAL_FIELD' },
    public_passages: [
      { id: `${index}:headline:0`, text: '출력 이벤트 처리 기준을 변경합니다.' },
      { id: `${index}:body_markdown:0`, text: body }
    ]
  };
}

function result(input) {
  const [headline, body] = input.public_passages;
  return {
    article_digest: input.article_digest,
    observations: {
      ...Object.fromEntries(KEYS.map(key => [key, { status: 'not_found', passage_id: '', quote: '' }])),
      decision_rule: { status: 'found', passage_id: body.id, quote: body.text },
      headline_effect: { status: 'found', passage_id: headline.id, quote: headline.text }
    }
  };
}

test('reads eligible articles in one public-only batch and reuses only exact article digests', async () => {
  const cache = new Map();
  const batches = [];
  const submit = async (prompt, user, schema) => {
    assert.doesNotMatch(prompt + user, /PRIVATE_/);
    assert.deepEqual(schema.properties.articles.items.properties.observations.required, KEYS);
    const inputs = JSON.parse(user);
    batches.push(inputs.length);
    for (const input of inputs) {
      assert.deepEqual(Object.keys(input), ['article_digest', 'public_passages']);
      assert.match(input.article_digest, /^[a-f\d]{64}$/);
      assert.deepEqual(Object.keys(input.public_passages[0]), ['id', 'field', 'text']);
    }
    return { articles: inputs.map(result).reverse() };
  };
  const first = row(0);
  const second = row(1);
  const ineligible = { ...row(2), source_only_anchors: [] };
  const results = await readBackPublicArticles([first, second, ineligible], submit, cache);
  assert.deepEqual(batches, [2]);
  assert.equal(results[0].observations.decision_rule.passage_id, '0:body_markdown:0');
  assert.equal(results[1].observations.headline_effect.passage_id, '1:headline:0');
  assert.equal(results[0].observations.takeaway_effect, null);
  assert.equal(results[2], null);
  const changed = row(1, '정상 출력에서는 저장된 타임스탬프가 입력 기준보다 큽니다.');
  const next = await readBackPublicArticles([first, changed, ineligible], submit, cache);
  assert.deepEqual(batches, [2, 1]);
  assert.deepEqual(next[0], results[0]);
  assert.notEqual(next[1].article_digest, results[1].article_digest);
  await readBackPublicArticles([ineligible], submit, cache);
  assert.deepEqual(batches, [2, 1]);
});

test('rejects forged, cross-article and wrong-field quotes, missing decisions and duplicate digests', async () => {
  for (const falsify of [
    ([first]) => { first.observations.decision_rule.quote = '이 원고에는 없는 단언입니다.'; },
    ([first, second]) => { first.observations.decision_rule = second.observations.decision_rule; },
    ([first]) => { first.observations.headline_effect = first.observations.decision_rule; },
    ([first]) => { delete first.observations.observable; },
    ([first]) => { first.observations.observable.quote = '누락으로 표시했지만 값이 들어 있습니다.'; },
    (results) => { results.push(results[0]); }
  ]) {
    const cache = new Map();
    const results = await readBackPublicArticles([row(0), row(1)], async (_, user) => {
      const articles = JSON.parse(user).map(result);
      falsify(articles);
      return { articles };
    }, cache);
    assert.equal(results[0], null);
    assert.ok(results[1]);
    assert.equal(cache.size, 1);
  }
});

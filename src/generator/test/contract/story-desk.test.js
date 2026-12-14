'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { deskSources, planStories, writingPlans, editDraft, writeStories, finishStories, styleExample } = require('../../editor/story-desk');
const { editorialPlanPrompt } = require('../../reporter/newsletter-prompts');

function capsule(url) {
  return { url, title: '제목', allowed_claim_evidence: [{ text: 'SOURCE_ONLY' }] };
}

function section(url) {
  return { sources: [{ url }], claims: [{ evidence_id: 'test' }], public_article: {
    headline: '제목', lead: '화면이 멈췄습니다.', body_markdown: '첫 문단입니다.\n\n둘째 문단입니다.',
    camera_hal_takeaway: '프레임을 대조하세요.', source_links: [{ url }], story_contract_version: 2
  } };
}

function mock(log, review = () => 'keep') {
  return async (phase, system, prompt) => {
    const rows = JSON.parse(prompt);
    log.push({ phase, rows, system });
    const articles = rows.map(({ id, article }) => {
      switch (phase) {
        case 'analysis': return { id, example: 'DEMO-' + id, observation: 'OBS', mechanism: 'MECH', limits: 'LIMITS' };
        case 'plan': return { id, openingLine: 'FIRST-' + id, premise: 'PREMISE', spoken: 'SPOKEN', question: 'QUESTION', answer: 'KEY_ONLY' };
        case 'write': return { id, ...section(id).public_article };
        case 'open': return { id, opening: 'clear', impression: 'IMPRESSION', curiosity: 'CURIOSITY' };
        case 'read': return { id, scene: '화면이 멈췄습니다.', entry: 'lead', hurdle: '화면', explanation: '첫 문단입니다.',
          answer: 'READER', discovery: '발견', passage: '둘째 문단입니다.',
          understanding: 'clear', payoff: 'specific', friction: '없음' };
        case 'technical': return { id, risk: 'RISK', evidence: 'EVIDENCE', instruction: '수치 확인' };
        case 'compare': return { id, focus: 'preserved', verdict: review(id), reason: '판단 근거', support: 'supported',
          accuracy: '25', depth: '23', relevance: '19', clarity: '13', interest: '12' };
        default: return { ...article, id, headline: phase + id, plainExplanation: 'INTERNAL_ONLY', claims: [], source_links: [], url: 'incorrect' };
      }
    });
    return { articles: articles.reverse() };
  };
}

test('story desk binds sources by URL, protects locked sections and keeps both readers independent', async () => {
  const log = [];
  const locked = section('locked');
  const sources = deskSources(['a', 'locked', 'b', 'duplicate', 'duplicate'].map(capsule).concat([{ url: 'no' }]), [locked]);
  assert.deepEqual(sources.map(s => s.url), ['a', 'b']);
  let first = true;
  const call = mock(log, id => {
    if (first && id === 'story-2') {
      first = false;
      return 'revise';
    }
    return 'keep';
  });
  const plans = await planStories(call, sources);
  const draft = { sections: [section('b'), locked, section('a')] };
  const result = await editDraft(call, sources, plans, draft);
  assert.equal(result.sections[1], locked);
  assert.equal(result.sections[0].public_article.headline, 'revisestory-2');
  assert.equal(result.sections[2].public_article.headline, 'chiefstory-0');
  assert.equal(result.sections[0].claims, draft.sections[0].claims);
  assert.equal(result.sections[0].public_article.source_links, draft.sections[0].public_article.source_links);
  assert.equal(draft.sections[0].public_article.headline, '제목');
  assert.deepEqual(log.map(l => l.phase),
    ['analysis', 'plan', 'technical', 'chief', 'open', 'read', 'compare', 'revise', 'open', 'read', 'compare']);
  assert.equal(log.find(l => l.phase === 'chief').rows[0].finding.risk, 'RISK');
  for (const item of log.filter(l => ['open', 'read'].includes(l.phase))) {
    assert.doesNotMatch(JSON.stringify(item.rows), /SOURCE_ONLY|KEY_ONLY|QUESTION|PREMISE|SPOKEN|DEMO-|FIRST-|IMPRESSION|CURIOSITY|MECH|source_links|RISK|EVIDENCE|styleExample/);
    for (const row of item.rows) {
      const keys = ['id', 'headline', 'lead'];
      if (item.phase === 'read') keys.push('body_markdown', 'camera_hal_takeaway');
      assert.deepEqual(Object.keys(row).sort(), keys.sort());
    }
  }
  assert.deepEqual(log.find(l => l.phase === 'revise').rows.map(r => r.id), ['story-2']);
  assert.ok(log.at(-1).rows[0].reading.answer === 'READER');
});

test('narrative plans follow story IDs through editing without priming the independent checks', async () => {
  const log = [];
  const call = mock(log, () => 'revise');
  const sources = deskSources(['a', 'b'].map(capsule), []);
  const plans = (await planStories(call, sources)).map(plan => ({
    ...plan, premise: 'premise-' + plan.id, spoken: 'spoken-' + plan.id
  })).reverse();
  assert.deepEqual(writingPlans(sources, plans).map(row => [row.url, row.plan.spoken]),
    [['a', 'spoken-story-0'], ['b', 'spoken-story-1']]);
  const drafts = await writeStories(call, sources, plans);
  await finishStories(call, sources, plans, drafts);
  for (const { phase, rows } of log) {
    for (const row of rows) {
      if (['write', 'chief', 'revise'].includes(phase)) {
        assert.deepEqual(row.plan, { example: 'DEMO-' + row.id, openingLine: 'FIRST-' + row.id,
          question: 'QUESTION', premise: 'premise-' + row.id, spoken: 'spoken-' + row.id });
      } else {
        assert.equal(row.plan, undefined);
      }
      if (phase === 'compare') assert.equal(row.expected, 'KEY_ONLY');
      else assert.doesNotMatch(JSON.stringify(row), /KEY_ONLY/);
    }
  }
});

test('both writing passes use the skills, and a still disputed revision cannot replace a draft', async () => {
  const log = [];
  const call = mock(log, () => 'revise');
  const sources = deskSources([capsule('a')], []);
  const plans = await planStories(call, sources);
  const stories = await writeStories(call, sources, plans);
  const result = await finishStories(call, sources, plans, stories);
  assert.equal(result.articles.length, 0);
  for (const { phase, system } of log) {
    if (['write', 'chief', 'revise'].includes(phase)) {
      assert.match(system, /camera-sw-story-desk: 집필과 교정[\s\S]+camera-sw-writing:[\s\S]+humanizer:/);
    } else assert.doesNotMatch(system, /camera-sw-writing:|humanizer:/);
    if (phase === 'analysis') assert.match(system, /camera-sw-story-desk: 원문 취재/);
    if (phase === 'technical' || phase === 'compare') assert.match(system, /camera-sw-story-desk: 기술 검토/);
    if (phase === 'open' || phase === 'read') assert.doesNotMatch(system, /camera-sw-story-desk:/);
  }
  assert.match(editorialPlanPrompt(), /고객마다 달라질 정책/);
});

test('editing examples are relevant, optional, and absent from the independent reviewers', async () => {
  const sources = deskSources([{ ...capsule('a'), title: 'Session close callback' }], []);
  const example = styleExample(sources[0]);
  assert.match(example.lesson, /기다리는지/);
  assert.equal(styleExample({ title: 'unrelated' }), undefined);
  const log = [];
  const call = mock(log);
  const plans = await planStories(call, sources);
  const drafts = await writeStories(call, sources, plans);
  const result = await finishStories(call, sources, plans, drafts);
  assert.equal(result.reviews[0].total, 92);
  assert.equal(result.articles.length, 1);
  for (const { phase, rows } of log) {
    assert.deepEqual(rows[0].styleExample, ['write', 'chief'].includes(phase) ? example : undefined);
  }
});

test('even a perfect score cannot clear a source discrepancy and invalid scores are rejected', async () => {
  const sources = deskSources([capsule('a')], []);
  const normal = mock([]);
  const plans = await planStories(normal, sources);
  const drafts = await writeStories(normal, sources, plans);
  const score = accuracy => async (...args) => {
    const response = await normal(...args);
    if (args[0] === 'compare') Object.assign(response.articles[0], {
      accuracy, depth: '25', relevance: '20', clarity: '15', interest: '15', support: 'unsupported'
    });
    return response;
  };
  const result = await finishStories(score('25'), sources, plans, drafts);
  assert.equal(result.reviews[0].total, 100);
  assert.equal(result.finalReviews[0].verdict, 'revise');
  assert.equal(result.articles.length, 0);
  await assert.rejects(finishStories(score('26'), sources, plans, drafts), /Invalid editorial score/);
});

test('perfect scores cannot override reader failures and only disputed articles are rewritten and reread', async () => {
  const sources = deskSources(['a', 'b', 'c', 'd', 'e'].map(capsule), []);
  const log = [];
  const normal = mock(log);
  const plans = await planStories(normal, sources);
  const drafts = await writeStories(normal, sources, plans);
  let revised = false;
  const result = await finishStories(async (...args) => {
    const response = await normal(...args);
    const phase = args[0];
    if (phase === 'revise') revised = true;
    for (const row of response.articles) {
      if (phase === 'compare') Object.assign(row, { depth: '25', relevance: '20', clarity: '15', interest: '15' });
      if (phase === 'open' && row.id === 'story-1' && !revised) {
        Object.assign(row, { opening: 'unclear_scene', impression: '누가 사진을 찍는지 모르겠다' });
      }
      if (phase === 'read') {
        if (row.id === 'story-2') Object.assign(row, { understanding: 'missing_link', friction: '태그의 역할이 빠짐' });
        if (row.id === 'story-3' && !revised) row.payoff = 'mixed_topics';
        if (row.id === 'story-4') row.passage = '없는 본문 인용';
      }
    }
    return response;
  }, sources, plans, drafts);
  assert.ok(result.reviews.every(r => r.total === 100));
  const fixes = log.find(l => l.phase === 'revise').rows;
  assert.deepEqual(fixes.map(r => r.id), sources.slice(1).map(s => s.id));
  assert.match(fixes[0].feedback, /누가 사진을 찍는지/);
  assert.match(fixes[1].feedback, /태그의 역할/);
  assert.match(fixes[2].feedback, /mixed_topics/);
  assert.match(fixes[3].feedback, /구절을 찾지 못함/);
  for (const entry of log.slice(-3)) assert.deepEqual(entry.rows.map(r => r.id), fixes.map(r => r.id));
  assert.deepEqual(result.articles.map(r => r.id), ['story-0', 'story-1', 'story-3']);
});

test('an article that loses the source example is revised even if both readers report clear prose', async () => {
  const log = [];
  const normal = mock(log);
  const sources = deskSources([capsule('a')], []);
  const plans = await planStories(normal, sources);
  const drafts = await writeStories(normal, sources, plans);
  const result = await finishStories(async (...args) => {
    const response = await normal(...args);
    if (args[0] === 'compare') response.articles[0].focus = 'lost';
    return response;
  }, sources, plans, drafts);
  const correction = log.find(l => l.phase === 'revise').rows[0];
  assert.equal(correction.plan.example, 'DEMO-story-0');
  assert.match(correction.feedback, /원문 사례/);
  assert.equal(result.articles.length, 0);
});

test('invalid reader categories cannot silently count as a positive review', async () => {
  const normal = mock([]);
  const sources = deskSources([capsule('a')], []);
  const plans = await planStories(normal, sources);
  const drafts = await writeStories(normal, sources, plans);
  await assert.rejects(finishStories(async (...args) => {
    const response = await normal(...args);
    if (args[0] === 'open') response.articles[0].opening = 'maybe';
    return response;
  }, sources, plans, drafts), /Invalid reader verdict/);
});

test('readers must locate an explanation in the copy and flag the use case buried after the lead', async () => {
  const log = [];
  const normal = mock(log);
  const sources = deskSources(['a', 'b', 'c', 'd'].map(capsule), []);
  const plans = await planStories(normal, sources);
  const drafts = await writeStories(normal, sources, plans);
  const result = await finishStories(async (...args) => {
    const response = await normal(...args);
    if (args[0] === 'read') {
      for (const row of response.articles) {
        if (row.id === 'story-0') row.explanation = '없음';
        if (row.id === 'story-1') row.explanation = '원고에 없는 그럴듯한 설명';
        if (row.id === 'story-2') row.explanation = row.hurdle;
        if (row.id === 'story-3') Object.assign(row, { entry: 'buried_scene', scene: '둘째 문단입니다.' });
      }
    }
    return response;
  }, sources, plans, drafts);
  assert.equal(result.articles.length, 0);
  const revision = log.find(step => step.phase === 'revise');
  assert.deepEqual(revision.rows.filter(row => row.unexplained).map(row => [row.id, row.unexplained]),
    [['story-0', '화면'], ['story-1', '화면'], ['story-2', '화면']]);
  assert.doesNotMatch(JSON.stringify(log.filter(step => ['read', 'compare'].includes(step.phase))), /INTERNAL_ONLY/);
  assert.match(result.finalReviews[0].reason, /화면/);
  assert.match(result.finalReviews[3].reason, /둘째 문단/);
});

test('missing or duplicate responses fail closed and empty batches make no request', async () => {
  const broken = async () => ({ articles: [{ id: 'a' }, { id: 'a' }] });
  await assert.rejects(planStories(broken, [{ id: 'a' }, { id: 'b' }]), /coverage/);
  await assert.rejects(planStories(async () => ({ articles: [{ id: 'a' }] }), [{ id: 'a' }]), /Missing/);
  assert.deepEqual(await planStories(broken, []), []);
});

test('a partial answer gets one request for the missing id only', async () => {
  const log = [];
  const normal = mock(log);
  const plans = await planStories(async (...args) => {
    const result = await normal(...args);
    if (log.length === 1) result.articles.pop();
    return result;
  }, [{ id: 'a' }, { id: 'b' }]);
  assert.deepEqual(log.map(entry => entry.rows.map(row => row.id)), [['a', 'b'], ['a'], ['a', 'b']]);
  assert.deepEqual(plans.map(p => p.id), ['a', 'b']);
});

test('a missing guide or invalid markdown discards the proposed edit before normal validation', async () => {
  const sources = deskSources([capsule('a')], []);
  const draft = { sections: [section('a')] };
  draft.sections[0].public_article.body_markdown += '\n\n### 실무 체크리스트\n\n비교합니다.';
  const normal = mock([]);
  const plans = await planStories(normal, sources);
  for (const replacement of ['문단 하나.\n\n문단 둘.', '<div>본문</div>']) {
    const result = await editDraft(async (...args) => {
      const out = await normal(...args);
      if (args[0] === 'chief') out.articles[0].body_markdown = replacement;
      return out;
    }, sources, plans, draft);
    assert.equal(result.sections[0], draft.sections[0]);
  }
});

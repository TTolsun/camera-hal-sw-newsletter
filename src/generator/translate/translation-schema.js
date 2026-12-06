'use strict';

const { sectionKey, referenceKey, translationSourceHash } = require('../render/apply-translation');
const { hasKoreanText } = require('../../shared/common/korean-text');

// Project only display prose; identity and metadata cannot be authored by the model.
function translationInput(issue, sourceText) {
  const referenceTitles = (issue.references || []).filter(source => source.url && hasKoreanText(source.title));
  return {
    schemaVersion: 1,
    weekly_key: issue.weekly_key,
    source_hash: translationSourceHash(sourceText),
    title: issue.title,
    summary: issue.summary,
    ...(referenceTitles.length ? { reference_titles: Object.fromEntries(referenceTitles.map(source => [source.url, source.title])) } : {}),
    sections: (issue.sections || []).map(section => {
      const article = section.public_article || {};
      return {
        id: sectionKey(section),
        headline: article.headline || section.headline,
        body_markdown: article.body_markdown || (article.body_paragraphs || []).join('\n\n'),
        why_it_matters: article.camera_hal_takeaway,
        ...(article.lead ? { lead: article.lead } : {}),
        ...(article.source_subtitle ? { source_subtitle: article.source_subtitle } : {}),
        ...(section.imageAlt ? { image_alt: section.imageAlt } : {}),
        ...((section.sources || []).some(source => source.title) ? {
          source_titles: Object.fromEntries(section.sources.filter(source => source.title).map(source => [source.url, source.title]))
        } : {})
      };
    }),
    watch_points: issue.watch_points || [],
    reference_articles: (issue.reference_articles || []).map(article => ({
      id: referenceKey(article), title: article.title, ...(article.note ? { note: article.note } : {})
    }))
  };
}

// The model sees only this article's title IDs. Keep the URL-keyed overlay on disk.
function modelTranslationInput(input) {
  if (!input.sections.some(item => item.source_titles)) return input;
  return {
    ...input,
    sections: input.sections.map((item, index) => ({
      ...item,
      source_titles: Object.values(item.source_titles || {}).map((title, offset) => ({
        id: `s${index + 1}_t${offset + 1}`, title
      }))
    }))
  };
}

// Small response schema. Per-item keys and immutable values are checked after decoding.
function translationSchema(input) {
  const string = { type: 'STRING' };
  const object = properties => ({ type: 'OBJECT', properties, required: Object.keys(properties) });
  const section = {
    id: string, headline: string, body_markdown: string, why_it_matters: string
  };
  // A shared array schema cannot require a field only on selected items. Require the union of
  // source prose keys; null represents absence on an individual item, never omitted translation.
  for (const field of ['lead', 'source_subtitle', 'image_alt']) {
    if (input.sections.some(item => Object.hasOwn(item, field))) section[field] = { ...string, nullable: true };
  }
  if (input.sections.some(item => item.source_titles)) {
    section.source_titles = { type: 'ARRAY', items: object({ id: string, title: string }) };
  }
  const reference = { id: string, title: string };
  if (input.reference_articles.some(item => Object.hasOwn(item, 'note'))) reference.note = { ...string, nullable: true };
  return object({
    schemaVersion: { type: 'INTEGER' }, weekly_key: string, source_hash: string,
    title: string, summary: string,
    ...(input.reference_titles ? { reference_titles: object(Object.fromEntries(Object.keys(input.reference_titles).map(url => [url, string]))) } : {}),
    sections: { type: 'ARRAY', items: object(section) },
    watch_points: { type: 'ARRAY', items: string },
    reference_articles: { type: 'ARRAY', items: object(reference) }
  });
}

// 원문 문자열에 백틱이 하나도 없으면 번역문의 백틱은 내용이 아니라 모델이 덧붙인 서식이다. 프롬프트가 금지해도
// 모델이 식별자에 백틱을 붙였으므로(2026-W47), 코드 펜스 줄과 인라인 백틱 문자만 걷어 내고 안의 텍스트는 둔다.
// 식별 필드(id)는 번역 대상 산문이 아니므로 건드리지 않는다. 백틱으로 감싼 id는 구조 오류로 실패해야 한다.
// 원문에 백틱이 있던 문자열은 "기존 코드는 그대로 보존" 계약에 따라 건드리지 않는다.
function stripAddedBackticks(source, target) {
  if (typeof target === 'string') {
    if (typeof source !== 'string' || source.includes('`')) return target;
    const unfenced = target.replace(/^[ \t]*`{3,}[^\n`]*$\n?/gm, '');
    return (unfenced === target ? target : unfenced.trim()).replace(/`/g, '');
  }
  if (Array.isArray(target)) {
    return target.map((value, index) => stripAddedBackticks(Array.isArray(source) ? source[index] : undefined, value));
  }
  if (target && typeof target === 'object') {
    return Object.fromEntries(Object.entries(target).map(([key, value]) => [key, key === 'id' ? value : stripAddedBackticks(source?.[key], value)]));
  }
  return target;
}

function normalizeTranslationResponse(response, input) {
  const result = structuredClone(response);
  const requested = modelTranslationInput(input);
  if (Array.isArray(result?.sections)) {
    for (const item of result.sections) {
      const index = input.sections.findIndex(source => source.id === item?.id);
      if (index < 0) throw new Error('Unknown or duplicate translation ID: sections');
      if (!Object.hasOwn(requested.sections[index], 'source_titles') && !Object.hasOwn(item, 'source_titles')) continue;
      if (!Array.isArray(item.source_titles)) throw new Error(`Invalid source_titles for ${item.id}: expected an array of title IDs and titles.`);
      const expected = requested.sections[index].source_titles || [];
      const urls = Object.keys(input.sections[index].source_titles || {});
      if (item.source_titles.length !== expected.length || item.source_titles.some((entry, i) =>
        entry?.id !== expected[i].id || typeof entry.title !== 'string' || Object.keys(entry).length !== 2
      )) throw new Error(`Invalid source_titles for ${item.id}: copy exactly the supplied title IDs in order.`);
      item.source_titles = Object.fromEntries(item.source_titles.map((entry, i) => [urls[i], entry.title]));
    }
  }
  // sections와 reference_articles는 응답 순서가 아니라 id로 원문 항목과 짝을 짓는다.
  for (const group of ['sections', 'reference_articles']) {
    if (!Array.isArray(result?.[group])) continue;
    result[group] = result[group].map(item => stripAddedBackticks(input[group].find(source => source.id === item?.id), item));
  }
  for (const field of ['title', 'summary', 'watch_points', 'reference_titles']) {
    if (Object.hasOwn(result || {}, field)) result[field] = stripAddedBackticks(input[field], result[field]);
  }
  for (const [group, fields] of [['sections', ['lead', 'source_subtitle', 'image_alt']], ['reference_articles', ['note']]]) {
    if (!Array.isArray(result?.[group])) continue;
    for (const item of result[group]) {
      const original = input[group].find(source => source.id === item?.id);
      if (!original) continue;
      for (const field of fields) {
        if (!Object.hasOwn(original, field) && item[field] === null) delete item[field];
      }
    }
  }
  return result;
}

module.exports = { translationInput, modelTranslationInput, translationSchema, normalizeTranslationResponse };

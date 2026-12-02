const { GoogleGenAI } = require('@google/genai');
const { TOKENS_PER_MILLION, number, roundUsd } = require('../llm-cost');
const {
  configuredModelsForGroup,
  isGeminiProModel
} = require('../model-policy');
const { isFreeTierQuotaExhausted } = require('../llm-errors');

const PRICING_SOURCE_URL = 'https://ai.google.dev/gemini-api/docs/pricing';
const PRICE_TABLE = [
  // Official Standard paid-tier rates, checked 2026-10-15 at PRICING_SOURCE_URL.
  // The introductory rates expire after December 31, 2026 (UTC).
  {
    match: /^gemini-3\.8-flash$/i,
    effectiveBefore: '2027-01-01T00:00:00Z',
    inputUsdPerMillion: 0.75,
    outputUsdPerMillion: 3.75,
    cachedInputUsdPerMillion: 0.075
  },
  {
    match: /^gemini-3\.8-flash$/i,
    inputUsdPerMillion: 1.5,
    outputUsdPerMillion: 7.5,
    cachedInputUsdPerMillion: 0.15
  },
  {
    match: /^gemini-3\.5-flash$/i,
    inputUsdPerMillion: 1.5,
    outputUsdPerMillion: 9,
    cachedInputUsdPerMillion: 0.15
  },
  // Official Standard paid-tier rates, checked 2026-11-30 at PRICING_SOURCE_URL.
  {
    match: /^gemini-3\.5-flash-lite$/i,
    inputUsdPerMillion: 0.3,
    outputUsdPerMillion: 2.5,
    cachedInputUsdPerMillion: 0.03
  },
  {
    match: /^gemini-2\.5-flash-lite\b/i,
    inputUsdPerMillion: 0.1,
    outputUsdPerMillion: 0.4,
    cachedInputUsdPerMillion: 0.01
  },
  {
    match: /^gemini-2\.5-flash\b/i,
    inputUsdPerMillion: 0.3,
    outputUsdPerMillion: 2.5,
    cachedInputUsdPerMillion: 0.03
  },
  {
    match: /^gemini-2\.0-flash\b/i,
    inputUsdPerMillion: 0.1,
    outputUsdPerMillion: 0.4,
    cachedInputUsdPerMillion: 0.025
  }
];

function findPricing(model, promptTokens = 0, asOf = new Date()) {
  const modelName = String(model || '').trim();
  const timestamp = new Date(asOf).getTime();
  if (!Number.isFinite(timestamp)) throw new RangeError('Invalid Gemini pricing date');
  const pricing = PRICE_TABLE.find(item => item.match.test(modelName) &&
    (!item.effectiveBefore || timestamp < Date.parse(item.effectiveBefore)));
  if (!pricing) return null;
  const largePrompt = pricing.largePromptThresholdTokens &&
    number(promptTokens) > pricing.largePromptThresholdTokens;
  return {
    input_usd_per_million: largePrompt && pricing.inputUsdPerMillionLargePrompt
      ? pricing.inputUsdPerMillionLargePrompt
      : pricing.inputUsdPerMillion,
    output_usd_per_million: largePrompt && pricing.outputUsdPerMillionLargePrompt
      ? pricing.outputUsdPerMillionLargePrompt
      : pricing.outputUsdPerMillion,
    cached_input_usd_per_million: largePrompt && pricing.cachedInputUsdPerMillionLargePrompt
      ? pricing.cachedInputUsdPerMillionLargePrompt
      : pricing.cachedInputUsdPerMillion,
    large_prompt_threshold_tokens: pricing.largePromptThresholdTokens || null,
    large_prompt_applied: Boolean(largePrompt)
  };
}

function firstNumber(source, names) {
  for (const name of names) {
    const raw = source?.[name];
    if (typeof raw !== 'number' && !(typeof raw === 'string' && raw.trim())) continue;
    const value = Number(raw);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return null;
}

function usageMetadataFromResponse(response) {
  const metadata = response?.usageMetadata || response?.usage_metadata || null;
  const promptTokens = firstNumber(metadata, ['promptTokenCount', 'prompt_token_count']);
  const outputTokens = firstNumber(metadata, ['candidatesTokenCount', 'candidateTokenCount', 'candidates_token_count', 'candidate_token_count']);
  const thinkingTokens = firstNumber(metadata, ['thoughtsTokenCount', 'thinkingTokenCount', 'thoughts_token_count', 'thinking_token_count']);
  const cachedTokens = firstNumber(metadata, ['cachedContentTokenCount', 'cached_content_token_count']);
  const totalTokens = firstNumber(metadata, ['totalTokenCount', 'total_token_count']);
  const countedTokens = (promptTokens ?? 0) + (outputTokens ?? 0) + (thinkingTokens ?? 0);
  const hasBillableCounters = promptTokens !== null && outputTokens !== null;
  // Gemini may omit a zero counter. Infer zero only when the reported total confirms it.
  const confirmsOmittedZero = (promptTokens !== null || outputTokens !== null) && totalTokens === countedTokens;
  return {
    usage_metadata_present: [promptTokens, outputTokens, thinkingTokens, cachedTokens, totalTokens].some(value => value !== null),
    billing_usage_present: (hasBillableCounters || confirmsOmittedZero) &&
      (totalTokens === null || totalTokens === countedTokens) && (cachedTokens ?? 0) <= (promptTokens ?? 0),
    prompt_tokens: promptTokens ?? 0,
    output_tokens: outputTokens ?? 0,
    thinking_tokens: thinkingTokens ?? 0,
    cached_tokens: cachedTokens ?? 0,
    total_tokens: totalTokens ?? countedTokens
  };
}

function estimateCallCost(model, usage, asOf = new Date()) {
  const tokens = {
    prompt_tokens: number(usage?.prompt_tokens),
    output_tokens: number(usage?.output_tokens),
    thinking_tokens: number(usage?.thinking_tokens),
    cached_tokens: number(usage?.cached_tokens),
    total_tokens: number(usage?.total_tokens)
  };
  const pricing = findPricing(model, tokens.prompt_tokens, asOf);
  const billableInputTokens = Math.max(0, tokens.prompt_tokens - tokens.cached_tokens);
  const billableOutputTokens = tokens.output_tokens + tokens.thinking_tokens;
  if (usage?.billing_usage_present === false) {
    return {
      ...tokens,
      billable_input_tokens: null,
      billable_output_tokens: null,
      estimated_cost_usd: null,
      pricing_usd_per_million: null,
      pricing_source: PRICING_SOURCE_URL,
      pricing_warning: usage.usage_metadata_present ? `Incomplete Gemini billing token counts for model ${model || 'unknown'}.` : ''
    };
  }
  if (!pricing) {
    return {
      ...tokens,
      billable_input_tokens: billableInputTokens,
      billable_output_tokens: billableOutputTokens,
      estimated_cost_usd: null,
      pricing_usd_per_million: null,
      pricing_source: PRICING_SOURCE_URL,
      pricing_warning: `No local Gemini pricing entry for model ${model || 'unknown'}.`
    };
  }
  const estimatedCost =
    (billableInputTokens * pricing.input_usd_per_million +
      tokens.cached_tokens * pricing.cached_input_usd_per_million +
      billableOutputTokens * pricing.output_usd_per_million) / TOKENS_PER_MILLION;
  return {
    ...tokens,
    billable_input_tokens: billableInputTokens,
    billable_output_tokens: billableOutputTokens,
    estimated_cost_usd: roundUsd(estimatedCost),
    pricing_usd_per_million: pricing,
    pricing_source: PRICING_SOURCE_URL,
    pricing_warning: ''
  };
}

const FLASH_LITE_MIN_THINKING_BUDGET = 512;
const MAX_THINKING_BUDGET = 24576;

// Gemini 모델 패밀리별 thinking 설정 방식이 다르다.
// - 3.x(gemini-3.x): thinkingLevel(LOW/MEDIUM/HIGH)만 허용, thinkingBudget 동봉 금지(보내면 400).
// - flash-lite: thinkingBudget 512~24576만 유효(0 불가, 기본 off).
// - 그 외(2.5/2.0-flash, 미상): thinkingBudget 그대로(0=off 허용).
function geminiThinkingFamily(model) {
  const name = String(model || '').trim().toLowerCase();
  if (/^gemini-3/.test(name)) return 'thinking_level';
  if (/^gemini-2\.5-flash-lite\b/.test(name)) return 'budget_positive';
  return 'budget';
}

// 단계별 thinkingBudget 의도를 3.x의 thinkingLevel로 번역한다.
function budgetToThinkingLevel(budget) {
  const value = Number.isInteger(budget) ? budget : 0;
  if (value <= 512) return 'LOW';
  if (value <= 2048) return 'MEDIUM';
  return 'HIGH';
}

// stage catalog의 sampling profile을 이 provider의 config field로 옮긴다(#981).
// catalog는 provider의 config 모양을 몰라야 하고, provider에는 stage 예외 분기가 없어야 한다.
// 이 표 두 개가 그 경계다.
const TEMPERATURE_FIELD_BY_PROFILE = Object.freeze({
  default: 'geminiTemperatureDefault',
  sourceDiscovery: 'geminiTemperatureSourceDiscovery',
  reporter: 'geminiTemperatureReporter',
  editor: 'geminiTemperatureEditor',
  factcheck: 'geminiTemperatureFactcheck',
  repair: 'geminiTemperatureRepair',
  judge: 'geminiTemperatureJudge'
});

const THINKING_FIELD_BY_PROFILE = Object.freeze({
  reporter: 'geminiThinkingBudgetReporter',
  editor: 'geminiThinkingBudgetEditor',
  repair: 'geminiThinkingBudgetRepair',
  factcheck: 'geminiThinkingBudgetFactcheck',
  judge: 'geminiThinkingBudgetJudge'
});

const THINKING_PROFILE_DISABLED = 'disabled';

function temperatureForSampling(sampling, config) {
  const field = TEMPERATURE_FIELD_BY_PROFILE[sampling && sampling.temperatureProfile];
  if (!field) {
    throw new Error(`unknown_temperature_profile: ${String(sampling && sampling.temperatureProfile)}`);
  }
  return config[field];
}

function thinkingBudgetForSampling(sampling, config) {
  const profile = sampling && sampling.thinkingProfile;
  if (profile === THINKING_PROFILE_DISABLED) return 0;
  const field = THINKING_FIELD_BY_PROFILE[profile];
  if (!field) {
    throw new Error(`unknown_thinking_profile: ${String(profile)}`);
  }
  return config[field];
}

function thinkingConfigForSampling(sampling, config, model) {
  return thinkingConfigForBudget(thinkingBudgetForSampling(sampling, config), model);
}

function thinkingConfigForBudget(requested, model) {
  const family = geminiThinkingFamily(model);

  if (family === 'thinking_level') {
    const thinkingLevel = budgetToThinkingLevel(requested);
    // 3.x 요청에는 budget 숫자가 들어가지 않으므로 applied budget은 없다(#1204).
    return {
      requested,
      applied: null,
      note: `gemini 3.x: thinkingBudget ${requested} -> thinkingLevel=${thinkingLevel}`,
      mode: 'thinking_level',
      thinkingLevel
    };
  }

  if (family === 'budget_positive') {
    if (!Number.isInteger(requested) || requested <= 0) {
      return {
        requested,
        applied: 0,
        note: 'flash-lite: thinkingBudget 0 -> thinkingConfig 생략',
        mode: 'omit'
      };
    }
    if (requested < FLASH_LITE_MIN_THINKING_BUDGET) {
      return {
        requested,
        applied: FLASH_LITE_MIN_THINKING_BUDGET,
        note: `flash-lite: thinkingBudget ${requested} -> ${FLASH_LITE_MIN_THINKING_BUDGET} 클램프`,
        mode: 'budget'
      };
    }
    if (requested > MAX_THINKING_BUDGET) {
      return {
        requested,
        applied: MAX_THINKING_BUDGET,
        note: `flash-lite: thinkingBudget ${requested} -> ${MAX_THINKING_BUDGET} 클램프`,
        mode: 'budget'
      };
    }
    return { requested, applied: requested, note: '', mode: 'budget' };
  }

  // 2.5/2.0-flash 및 미상: budget 그대로(0=off 허용), 유효 상한만 클램프.
  if (Number.isInteger(requested) && requested > MAX_THINKING_BUDGET) {
    return {
      requested,
      applied: MAX_THINKING_BUDGET,
      note: `thinkingBudget ${requested} -> ${MAX_THINKING_BUDGET} 클램프`,
      mode: 'budget'
    };
  }
  return { requested, applied: requested, note: '', mode: 'budget' };
}

function schemaConfig(responseSchema, temperature) {
  return {
    responseMimeType: 'application/json',
    responseSchema,
    temperature
  };
}

function apiVersionForModel() {
  if (process.env.GEMINI_API_VERSION) return process.env.GEMINI_API_VERSION;
  return undefined;
}

function buildGeminiRequest({ model, sampling, systemInstruction, prompt, responseSchema, config }) {
  const thinkingBudget = thinkingConfigForSampling(sampling, config, model);
  const requestConfig = {
    systemInstruction,
    ...schemaConfig(responseSchema, temperatureForSampling(sampling, config))
  };
  if (thinkingBudget.mode === 'thinking_level') {
    requestConfig.thinkingConfig = { thinkingLevel: thinkingBudget.thinkingLevel };
  } else if (thinkingBudget.mode === 'budget' && Number.isInteger(thinkingBudget.applied)) {
    requestConfig.thinkingConfig = { thinkingBudget: thinkingBudget.applied };
  }
  return {
    request: {
      model,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: requestConfig
    },
    thinkingBudget
  };
}

function createModelContext({ modelName, apiKey, config, options }) {
  const apiVersion = apiVersionForModel(modelName);
  const ClientCtor = options.GoogleGenAI || GoogleGenAI;
  const ai = options.ai || new ClientCtor(apiVersion ? { apiKey, apiVersion } : { apiKey });
  return {
    ai,
    apiVersion,
    requestState: null,
    modelName,
    config
  };
}

module.exports = {
  id: 'gemini',
  displayName: 'Gemini',
  pricingSource: PRICING_SOURCE_URL,

  buildRequest(args) {
    return buildGeminiRequest(args);
  },

  configuredModelsForGroup,

  createModelContext,

  describeModelContext(context) {
    return `(apiVersion ${context.apiVersion || 'sdk-default'})`;
  },

  estimateCallCost,

  findPricing,

  getApiKey({ options, env }) {
    return options.apiKey || env.GEMINI_API_KEY;
  },

  isProModel: isGeminiProModel,

  missingCredentialMessage: 'Missing GEMINI_API_KEY. Add it in GitHub repository Settings > Secrets and variables > Actions.',

  proPolicySummary() {
    return { status: 'disabled' };
  },

  async execute({ context, request }) {
    return context.ai.models.generateContent(request);
  },

  textFromResponse(response) {
    return typeof response?.text === 'function' ? response.text() : response?.text;
  },

  modelVersionFromResponse(response) {
    const version = response?.modelVersion ?? response?.model_version;
    return typeof version === 'string' ? version.trim() || null : null;
  },

  temperatureForSampling,
  thinkingBudgetForSampling,
  thinkingConfigForSampling,

  budgetToThinkingLevel,
  geminiThinkingFamily,

  usageMetadataFromResponse,

  warnModelSelection(stage, modelName) {
    if (isGeminiProModel(modelName)) {
      console.warn(`[${stage}] Gemini Pro model selected despite disabled policy: ${modelName}.`);
    }
  },

  shouldStopRetriesAfter(error, retryableStatuses) {
    return isFreeTierQuotaExhausted(error, retryableStatuses);
  }
};

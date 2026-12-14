'use strict';

const { AsyncLocalStorage } = require('node:async_hooks');
const { createStageStatusTracker } = require('../select/stage-status-tracker');
const { withLlmDiagnostics } = require('../../shared/llm/llm-diagnostics');

function createGenerationRun() {
  return {
    date: '',
    retryHistory: [],
    proseTrace: null,
    currentQualityAttempt: 0,
    qualityReport: null,
    factCheck: null,
    shortlistReport: null,
    selectedInputs: [],
    lastKnownValidEditor: null,
    lastKnownValidReporter: null,
    lastKnownValidFactCheck: null,
    lastKnownValidQualityReport: null,
    lastKnownValidAttempt: 0,
    editorSemanticValidation: null,
    editorPublicArticleJudge: null,
    editorDeskAdvisory: [],
    repairAttempted: false,
    repairSucceeded: false,
    candidateInput: null,
    stageTracker: createStageStatusTracker()
  };
}

const runs = new AsyncLocalStorage();
// Standalone helpers (including recovery tools) can still run outside main().
const generationRunState = createGenerationRun();

function currentGenerationRun() {
  return runs.getStore() || generationRunState;
}

function withGenerationRun(work) {
  const run = createGenerationRun();
  return runs.run(run, () => withLlmDiagnostics(diagnostics => work(run, diagnostics)));
}

module.exports = { generationRunState, currentGenerationRun, withGenerationRun };

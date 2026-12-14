'use strict';

const path = require('node:path');
const { writeJson } = require('../../shared/common/common');
const { repairEditorOutputContract, serializeEditorValidationError } = require('../editor/editor-output-contract');

function diagnosticFileNames(attempt, phase = 'attempt') {
  if (phase === 'repair') {
    return {
      invalid: `editor-invalid-repair-attempt-${attempt}.json`,
      error: `editor-validation-error-repair-attempt-${attempt}.json`
    };
  }
  return {
    invalid: `editor-invalid-attempt-${attempt}.json`,
    error: `editor-validation-error-attempt-${attempt}.json`
  };
}

function writeEditorValidationDiagnostics({
  newsroomDir,
  attempt,
  phase = 'attempt',
  output,
  error,
  extra = {}
}) {
  const names = diagnosticFileNames(attempt, phase);
  const invalidOutput = output === undefined
    ? { unavailable: true }
    : output;
  writeJson(path.join(newsroomDir, names.invalid), invalidOutput);
  writeJson(path.join(newsroomDir, names.error), serializeEditorValidationError(error, extra));
  return names;
}

function repairEditorWithDiagnostics({ newsroomDir, ...options }) {
  return repairEditorOutputContract({
    ...options,
    onInvalid: newsroomDir ? failure => writeEditorValidationDiagnostics({ newsroomDir, ...failure }) : undefined
  });
}

module.exports = { repairEditorWithDiagnostics };

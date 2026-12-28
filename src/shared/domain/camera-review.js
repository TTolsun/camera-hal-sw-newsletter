'use strict';

// Require both an observable mismatch and the mechanism that produced it.
// A field name, a retry or a configuration change by itself is not a fault.
function handoffEvidence(problem) {
  const keys = new Set(problem.match(/\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b/g) || []);
  const request = /\b(?:capture requests?|CaptureRequests?|repeating requests?|Request\.parameters)\b/i.test(problem);
  const session = /\b(?:sessionParameters|session parameters|setSessionParameters)\b/i.test(problem);
  const conflict = keys.size >= 2 && request &&
    /\b(?:conflicting|incompatible|inconsistent|invalid) (?:\([^)]{1,150}\) )?(?:capture )?(?:requests?|controls?|settings?|combinations?)\b/i.test(problem) &&
    /\b(?:emitted|wrote|submitted|sent|updated)\b/i.test(problem) &&
    /\b(?:prioritizes|reissues|separately|out of order|previous request|prior repeating)\b/i.test(problem);
  const lostOverride = keys.size && session && request &&
    /\b(?:clobber\w*|overwr(?:it|ot)\w*|ignor\w*|discard\w*)\b.{0,90}\b(?:overrides?|options?|parameters?)\b/i.test(problem) &&
    /\b(?:merg\w*|precedence|applied)\b/i.test(problem);
  const retryMismatch = /\b(?:retr(?:y|ies|ied|ying)|reattempt\w*)\b/i.test(problem) &&
    /\b(?:timestamp|frame number|sequence id)s?\b/i.test(problem) &&
    /(?:\b(?:mismatch\w*|discard\w*|unmatched|out of order)\b|!=)/i.test(problem) &&
    /\b(?:onCapture\w+|capture result|image reader|ImageReader|MetadataImageReader)\b/i.test(problem) &&
    /\b(?:hangs?|hung|stalls?|stuck|never completes?|blocked indefinitely)\b/i.test(problem);
  if (conflict) return ['control_conflict', 'competing_updates'];
  if (lostOverride) return ['override_lost', 'competing_updates'];
  if (retryMismatch) return ['retry_result_mismatch'];
  return [];
}

// Evidence for ordering within a policy bucket. Never change source admission,
// freshness, cooldown or the minimum score based on these signals.
function cameraReview(item) {
  if (item.gerrit_change_status !== 'MERGED' || !item.has_dated_evidence ||
      item.reliability !== 'official' || item.relevance_bucket !== 'direct_aosp_camera') return [];
  const body = item.gerrit_commit_body || String(item.behavior_change || '').split('Commit message: ')[1] || '';
  if (!body) return [];
  const title = String(item.title || '').split(' - ')[0];
  if (/\b(?:skills?|agent|harness|governance)\b/i.test(title)) {
    return /\b(?:probes?|sign-off|verification)\b/i.test(body) ? ['verification_workflow'] : [];
  }
  if (/\b(?:unit tests?|test suite|test fixture|test rule)\b/i.test(title)) return [];
  // Look for the problem in the author's description before implementation
  // notes, test cleanups and trailers. Include the rest for counterexamples.
  const problem = body.split(/(?: Tests?:| To support the )/)[0].slice(0, 650);
  const handoff = handoffEvidence(problem.split(/\b(?:Changes|Test|Bug|Relnote):/i)[0]);
  if (!handoff.length && (!/\b(?:camera\w*|HAL|capture|stream\w*|surface\w*|output\w*|metadata|buffer\w*|session\w*|frame\w*|encoder|request\w*|RAW\w*)\b/i.test(problem) ||
      !/\b(?:fail\w*|crash\w*|stale|unsupported|not support\w*|timeout|timed out|hang\w*|deadlock\w*|stall\w*|lost|loss|incorrect\w*|wrong|dropped|ignored|overwrit\w*|0 bytes|exception|fatal|error\w*|abort)\b/i.test(problem + ' ' + title))) return [];
  const signals = ['camera_failure'];
  if (/\b(?:when|if|after|before|without|while|whenever|unless|only|despite|instead|even)\b/i.test(problem)) signals.push('trigger');
  if (/\b(?:\w+::\w+|[A-Z]\w*Exception|[A-Z][A-Z0-9]*_[A-Z0-9_]+|[a-z]\w*[A-Z]\w*(?=\()|\d+ bytes|API \d+)\b/.test(body)) signals.push('observable');
  if (/\b(?:logical|physical|deferred|multi-resolution|reopen\w*|active|inactive|previous|prior|other stream|different|switch\w*)\b/i.test(body)) signals.push('state_transition');
  if (/\b(?:unlike|whereas|doesn't happen|only when|even when|otherwise|yet|in contrast|however)\b/i.test(body)) signals.push('counterexample');
  if (/\b(?:provider crashes|no frame reaches|session creation (?:to )?fail\w*|fail\w* to (?:configure|register|open)|stuck in|deadlock\w*|receive stale|data corruption|never complet\w*)\b/i.test(body)) signals.push('blocked_operation');
  if (/\b(?:HAL|provider|physical camera|Camera2|configureStreams|capture session|encoder surface)\b/i.test(body)) signals.push('interface_boundary');
  if (handoff.length) {
    signals.push(...handoff, 'interface_boundary');
    if (/\bduring\b/i.test(problem)) signals.push('trigger');
    if (/\b(?:transition\w*|rebind\w*)\b/i.test(problem)) signals.push('state_transition');
    if (/\b(?:diverg\w*|unlike|whereas)\b/i.test(problem)) signals.push('counterexample');
    if (handoff.includes('retry_result_mismatch')) signals.push('blocked_operation');
  }
  return [...new Set(signals)];
}

// Rank visible failures with a trigger and a concrete boundary ahead of
// incidental mentions. Apply only after all eligibility checks.
function reviewPriority(signals = []) {
  if (!signals.includes('camera_failure')) return 0;
  const impact = signals.includes('blocked_operation') || signals.includes('control_conflict') ||
    signals.includes('override_lost');
  return signals.length + (impact && signals.includes('interface_boundary') ? 3 : 0);
}

module.exports = { cameraReview, reviewPriority };

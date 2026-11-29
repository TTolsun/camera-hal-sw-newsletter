// Match the changed files, never HAL symptoms discussed in a commit message.
const PROJECT_PATHS = {
  'platform/frameworks/support': [['camerax', /^camera\//]],
  'platform/frameworks/base': [['camera2_framework', /(?:^|\/)android\/hardware\/camera2\//]],
  'platform/frameworks/av': [['camera_service', /^services\/camera\/libcameraservice\//]],
  'platform/hardware/interfaces': [
    ['hal_interface', /^camera\/(device|provider|common|metadata)\/.*\.(aidl|hal)$/],
    ['hal_implementation', /^camera\/(device|provider|common)\/(?:aidl|[\d.]+)\/default\//]
  ],
  'platform/hardware/google/camera': [['hal_implementation', /^common\/hal\//]]
};

function cameraChangeLayers(project, files) {
  const rules = PROJECT_PATHS[project] || [];
  const layers = new Set();
  for (const file of files) {
    const rule = rules.find(([, pathPattern]) => pathPattern.test(file));
    if (!rule) continue;
    const [layer] = rule;
    const platformTest = layer !== 'camerax' && /(?:^|\/)(?:tests?|testutils|vts)\//i.test(file);
    layers.add(platformTest ? 'platform_camera_test' : layer);
  }
  return [...layers].sort();
}

function sourceCameraLayers(candidate = {}) {
  if (Array.isArray(candidate.camera_change_layers) && candidate.camera_change_layers.length) return candidate.camera_change_layers;
  if (['androidx-gerrit-camera-changes', 'camerax-release-notes'].includes(candidate.source_id)) return ['camerax'];
  let url;
  try { url = new URL(candidate.source_candidate_url || candidate.url); } catch { return []; }
  if (url.hostname === 'developer.android.com' && /^\/jetpack\/androidx\/releases\/camera\/?$/.test(url.pathname)) return ['camerax'];
  if ((url.hostname === 'android-review.googlesource.com' && url.pathname.startsWith('/c/platform/frameworks/support/+/')) ||
      (url.hostname === 'android.googlesource.com' && /^\/(?:platform\/frameworks\/support|superprojects\/androidx)\/\+\//.test(url.pathname)) ||
      (url.hostname === 'github.com' && url.pathname.startsWith('/androidx/androidx/commit/'))) return ['androidx'];
  return [];
}

module.exports = { cameraChangeLayers, sourceCameraLayers };

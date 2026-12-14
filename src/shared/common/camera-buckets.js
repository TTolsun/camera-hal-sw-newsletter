'use strict';

const BUCKETS = Object.freeze({
  DIRECT_AOSP_CAMERA: 'direct_aosp_camera',
  CAMERA_DRIVER_IMAGE_PIPELINE: 'camera_driver_image_pipeline',
  CPP_AI_TOOLING_FALLBACK: 'cpp_ai_tooling_fallback',
  ANDROID: 'android',
  GENERIC_TECH_WATCHLIST: 'generic_tech_watchlist'
});

// 구성 판정에서만 쓰는 실효 버킷. relevance_bucket 은 android 하나지만, 호당 1건 제한이
// 걸리는 보조 등급은 그대로 유지해야 한다.
const ANDROID_SUPPORTING = 'android_supporting';

module.exports = { BUCKETS, ANDROID_SUPPORTING };

(function initSiteIntro() {
  'use strict';

  const script = document.currentScript;
  const root = new URL('../../', script.src);
  const main = document.getElementById('main-content');
  if (!main) return;

  // A back/forward cache restore reuses the document without running this script again.
  window.addEventListener('pageshow', event => {
    if (event.persisted) playIntro();
  });
  playIntro();

  function playIntro() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const english = document.documentElement.lang === 'en';
    // The intro sits inside the page instead of covering it, so readers can scroll past it at any time.
    const banner = document.createElement('section');
    banner.className = 'site-intro content-wrap';
    banner.setAttribute('aria-label', english ? 'Camera SW Newsletter intro' : 'Camera SW Newsletter 인트로');
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('aria-hidden', 'true');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'site-intro-skip';
    close.setAttribute('aria-label', english ? 'Skip intro' : '인트로 건너뛰기');
    close.textContent = english ? 'Skip' : '건너뛰기';
    banner.append(video, close);

    let finished = false;
    const loadingTimer = window.setTimeout(dismiss, 4000);

    function dismiss() {
      if (finished) return;
      finished = true;
      window.clearTimeout(loadingTimer);
      video.pause();
      banner.classList.add('is-leaving');
      window.setTimeout(() => {
        banner.remove();
        video.removeAttribute('src');
        video.load();
      }, 500);
    }

    close.addEventListener('click', dismiss);
    video.addEventListener('error', dismiss);
    video.addEventListener('playing', () => {
      window.clearTimeout(loadingTimer);
      banner.classList.add('is-playing');
    }, { once: true });
    // The last frame (title over the sea) stays as the page banner until the reader closes it.
    video.addEventListener('ended', () => {
      close.setAttribute('aria-label', english ? 'Close intro' : '인트로 닫기');
      close.textContent = english ? 'Close' : '닫기';
    });
    main.prepend(banner);
    video.src = new URL('assets/video/camera-hal-intro.mp4', root).href;
    video.play().catch(dismiss);
    window.addEventListener('pagehide', () => {
      window.clearTimeout(loadingTimer);
      video.pause();
      banner.remove();
    }, { once: true });
  }
})();

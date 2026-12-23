// TvActivity evaluates this function with the bundled stylesheet and device capabilities.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function installTv(css, lite, speech) {
  if (window.top !== window || location.origin !== 'https://zzzstream.vercel.app' || window.ZzzTv) return;

  // On low-RAM TV boxes (e.g. Amlogic 1GB RAM), reading back 1080p OMX hardware video frames via
  // canvas drawImage(video) every 650ms stalls Chrome_InProcGpu and drops frames continuously.
  // Throwing SecurityError triggers sponsorVisualMatcher's silent fallback while keeping HLS
  // playlist-based sponsor skipping fully intact.
  if (lite && typeof CanvasRenderingContext2D !== 'undefined' && typeof HTMLVideoElement !== 'undefined') {
    const origDrawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function patchedDrawImage(source) {
      if (source instanceof HTMLVideoElement) {
        throw new DOMException('Canvas video readback disabled on low-RAM TV', 'SecurityError');
      }
      return origDrawImage.apply(this, arguments);
    };
  }

  const one = (selector, parent = document) => parent.querySelector(selector);
  const all = (selector, parent = document) => Array.from(parent.querySelectorAll(selector));
  const host = action => window.ZzzTvHost?.postMessage(action);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const rail = '.streamx-sidebar';
  const rows = '.streamx-continue-row, .streamx-tv-grid, .streamx-source-chips';
  const targets = 'a[href],button:enabled,input:enabled:not([type=hidden]),select:enabled,textarea:enabled,[data-tv-focusable=true]';
  const search = () => one('form[role=search] input');
  const isWatch = () => location.pathname.startsWith('/xem-phim/');
  const route = () => location.pathname + location.search;
  const stackKey = 'zzzstream:tv-history:2';
  const panels = '.streamx-settings-panel,.streamx-resume-panel:not([data-dismissed]),.streamx-next-panel:not([data-dismissed])';
  let root, player, video, settings, resume, nextPanel, main, style, sheetInstalled;
  let hideTimer, resumeTimer, scanFrame, pendingRestore, pendingEpisode, shortcut, restoreTimer, videoLoadTimer;
  let homeNotified = false;
  let current = route();
  let lastSeek = 0;
  let lastNavRepeat = 0;
  let held = 0;
  let exitPending = false;
  let bypassEscape = false;
  let historyStack = [];
  try { historyStack = JSON.parse(sessionStorage.getItem(stackKey) || '[]'); } catch { /* Storage disabled */ }

  function persist() {
    try { sessionStorage.setItem(stackKey, JSON.stringify(historyStack.slice(-60))); } catch { /* In-memory history */ }
  }

  function button(text, className, action) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = className;
    item.textContent = text;
    item.addEventListener('click', action);
    return item;
  }

  function visible(item) {
    if (!item || !item.isConnected || item.closest('[hidden],[inert],[data-dismissed]')) return false;
    if (!item.getClientRects().length) return false;
    const computed = getComputedStyle(item);
    return computed.visibility === 'visible' && (computed.opacity !== '0' || item.matches('input[type=range]'));
  }

  function beginVideoLoading() {
    if (!root) root = document.documentElement;
    root.setAttribute('data-video-loading', '');
    clearTimeout(videoLoadTimer);
    videoLoadTimer = setTimeout(() => {
      root?.removeAttribute('data-video-loading');
      root?.removeAttribute('data-opening');
    }, 8500);
  }

  function endVideoLoading() {
    clearTimeout(videoLoadTimer);
    videoLoadTimer = 0;
    root?.removeAttribute('data-video-loading');
    root?.removeAttribute('data-opening');
  }

  function notifyHomeReady() {
    if (homeNotified) return;
    homeNotified = true;
    requestAnimationFrame(() => requestAnimationFrame(() => host('home_ready')));
  }

  function enhanceRowImages(container) {
    const scope = container || document;
    const imgs = scope.querySelectorAll('.streamx-continue-row img, .streamx-tv-grid img');
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i];
      if (img.decoding !== 'async') img.decoding = 'async';
      if (lite && img.loading === 'lazy' && img.closest('section:nth-of-type(n+3)') && img.fetchPriority !== 'low') {
        img.fetchPriority = 'low';
      }
    }
  }

  function preloadAdjacent(item, direction = 1) {
    const row = item?.closest(rows);
    if (!row) return;
    const card = item.closest('.movie-card-3d, a, button');
    if (!card || card.parentElement !== row) return;
    let cursor = direction < 0 ? card.previousElementSibling : card.nextElementSibling;
    for (let step = 0; step < 3 && cursor; step++) {
      const img = cursor.querySelector('img');
      if (img) {
        if (img.decoding !== 'async') img.decoding = 'async';
        if (img.loading === 'lazy' && !img.complete) img.loading = 'eager';
      }
      cursor = direction < 0 ? cursor.previousElementSibling : cursor.nextElementSibling;
    }
    const opposite = direction < 0 ? card.nextElementSibling : card.previousElementSibling;
    const backImg = opposite?.querySelector('img');
    if (backImg && backImg.loading === 'lazy' && !backImg.complete) backImg.loading = 'eager';
  }

  function focus(item, scroll = true, direction = 1) {
    if (!item || !item.isConnected) return;
    item.focus({ preventScroll: true });
    preloadAdjacent(item, direction);
    if (!scroll || item === player) return;
    const behavior = reduced.matches || lite ? 'auto' : 'smooth';
    const row = item.closest(rows);
    let scrollRowDelta = 0;
    let scrollPageDelta = 0;
    if (row && row.scrollWidth > row.clientWidth) {
      const bounds = row.getBoundingClientRect();
      const rect = item.getBoundingClientRect();
      const padding = Math.max(12, rect.width * .06);
      if (rect.left < bounds.left + padding || rect.right > bounds.right - padding) {
        scrollRowDelta = rect.left + rect.width / 2 - bounds.left - bounds.width / 2;
      }
    }
    const insidePanel = item.closest('.streamx-settings-panel,.streamx-episodes,.streamx-search-suggestions,.streamx-sidebar');
    const inHero = item.closest('.zzz-hero-spotlight');
    const inNavbar = item.closest('.streamx-navbar');
    if ((inHero || inNavbar) && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior });
      return;
    }
    if (!insidePanel && !item.closest('.streamx-player,header') && !root.hasAttribute('data-cinema')) {
      const rect = item.getBoundingClientRect();
      const navbar = one('.streamx-navbar');
      const navPos = navbar ? getComputedStyle(navbar).position : '';
      const navBottom = (navPos === 'fixed' || navPos === 'sticky')
        ? Math.max(0, navbar.getBoundingClientRect().bottom)
        : 0;
      const top = navBottom > 0 ? navBottom + 16 : Math.max(16, innerHeight * 0.04);
      const bottom = innerHeight * .95 - 12;
      if (rect.top + window.scrollY < innerHeight * 0.48 && window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior });
        return;
      }
      scrollPageDelta = rect.top < top ? rect.top - top : Math.max(0, rect.bottom - bottom);
    }
    if (scrollRowDelta) row.scrollBy({ left: scrollRowDelta, behavior });
    if (insidePanel) {
      item.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior });
    } else if (scrollPageDelta) {
      window.scrollBy({ top: scrollPageDelta, behavior });
    }
  }

  function focusFrontCard(previousCard, tries = 8) {
    const front = one('.zzz-c3d-card[data-front="true"]');
    if (front && (front !== previousCard || tries <= 0)) {
      focus(front, false);
      return;
    }
    if (tries > 0) requestAnimationFrame(() => focusFrontCard(previousCard, tries - 1));
  }

  // "Xem tiếp" can appear above an existing row after the first playback.
  function rowKey(row, index) {
    return row.closest('section')?.getAttribute('aria-labelledby') || String(index);
  }

  function snapshot(item) {
    const matches = all(targets);
    const href = item?.getAttribute('href');
    const peers = href ? matches.filter(el => el.getAttribute('href') === href) : matches;
    const offsets = Object.fromEntries(all(rows).map((row, i) => [rowKey(row, i), row.scrollLeft]));
    const rowTop = item?.closest(rows)?.getBoundingClientRect().top;
    return { url: route(), key: window.navigation?.currentEntry?.key, href, index: peers.indexOf(item),
      top: scrollY, rowTop, offsets, direct: shortcut === route() };
  }

  function restore(state) {
    const matches = all(targets).filter(item => !state.href || item.getAttribute('href') === state.href);
    const target = matches[state.index] || matches[0];
    if (!target || !visible(target)) return false;
    all(rows).forEach((row, i) => { row.scrollLeft = state.offsets?.[rowKey(row, i)] || 0; });
    const row = target.closest(rows);
    const top = row && Number.isFinite(state.rowTop)
      ? scrollY + row.getBoundingClientRect().top - state.rowTop
      : state.top;
    window.scrollTo(0, top);
    focus(target, false);
    return true;
  }

  function remember(item) {
    const state = snapshot(item);
    if (historyStack[historyStack.length - 1]?.url === state.url) historyStack.pop();
    historyStack.push(state);
    if (historyStack.length > 60) historyStack.shift();
    persist();
  }

  function leaveVideo() {
    if (!video) return;
    video.pause();
    // TrackedPlayer flushes local progress and its existing sync beacon on pagehide.
    window.dispatchEvent(new Event('pagehide'));
  }

  function previous() {
    if (exitPending) return;
    exitPending = true;
    pendingRestore = null;
    pendingEpisode = 0;
    shortcut = null;
    endVideoLoading();
    leaveVideo();
    let count = 0;
    while (historyStack.length) {
      const state = historyStack.pop();
      count++;
      if (!isWatch() || (!state.url.startsWith('/xem-phim/') && !state.direct)) {
        pendingRestore = state;
        break;
      }
    }
    persist();
    // Next.js can replace intermediate entries. Navigate by browser entry when available.
    const entry = pendingRestore?.key && window.navigation?.entries().find(item => item.key === pendingRestore.key);
    if (entry && entry.index < window.navigation.currentEntry.index) history.go(entry.index - window.navigation.currentEntry.index);
    else if (pendingRestore && history.length > count) history.go(-count);
    else if (pendingRestore) location.replace(pendingRestore.url);
    else if (history.length > 1) history.back();
    else location.replace('/');
    setTimeout(() => { exitPending = false; }, 900);
  }

  function showControls() {
    if (!player) return;
    player.dataset.tvControls = 'on';
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!one(panels) && !root.hasAttribute('data-episodes') && !video?.paused) hideControls();
    }, 4000);
  }

  function hideControls() {
    clearTimeout(hideTimer);
    if (!player) return;
    player.dataset.tvControls = 'off';
    focus(player, false);
  }

  function dismiss(panel) {
    if (!panel) return;
    panel.dataset.dismissed = '';
    if (panel.contains(document.activeElement)) focus(player, false);
    if (panel === resume) clearTimeout(resumeTimer);
  }

  function closePopup() {
    const updateDismiss = one('[data-zzz-update-modal] [data-update-dismiss]');
    if (updateDismiss) {
      updateDismiss.click();
      return true;
    }
    if (root.hasAttribute('data-episodes')) {
      root.removeAttribute('data-episodes');
      focus(one('.tv-episodes') || player || one('.streamx-embedded-frame iframe'), false);
    } else if (one('.streamx-settings-panel')) {
      const trigger = one('.streamx-settings > button');
      trigger?.click();
      focus(trigger, false);
    } else if (one('.streamx-resume-panel:not([data-dismissed])')) {
      dismiss(resume);
    } else if (one('.streamx-next-panel:not([data-dismissed])')) {
      one('button', nextPanel)?.click();
      dismiss(nextPanel);
    } else if (one('.streamx-search-suggestions')) {
      const input = search();
      // Bypass capture-phase onKey so Escape reaches SmartSearch instead of recursing into back().
      bypassEscape = true;
      try {
        input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      } finally {
        bypassEscape = false;
      }
      if (input) focus(input, false);
      return true;
    } else return false;
    showControls();
    return true;
  }

  function back() {
    if (!root) return 'fallback';
    if (current !== route() || (player && !player.isConnected)) syncRoute();
    if (closePopup()) return 'handled';
    if (location.pathname === '/') return 'home';
    if (player?.dataset.tvControls === 'on') hideControls();
    else previous();
    return 'handled';
  }

  function play() {
    if (video?.paused) video.play().catch(showControls);
  }

  function seek(direction, repeat) {
    if (!video || !Number.isFinite(video.duration)) return;
    const now = performance.now();
    if (!repeat) held = 0;
    else if (now - lastSeek < 160) return;
    lastSeek = now;
    const step = held >= 8 ? 60 : held >= 3 ? 30 : 10;
    held++;
    dismiss(resume);
    // Use the existing player's key handler so manual seeks cancel pending resume and show feedback.
    const key = direction > 0 ? 'MediaFastForward' : 'MediaRewind';
    if (step === 10 && player) {
      player.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    } else {
      video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + direction * step));
    }
    showControls();
    focus(one('.streamx-seek input:enabled') || player, false);
  }

  function episodes() {
    if (!one('.streamx-episodes')) return;
    root.setAttribute('data-episodes', '');
    focus(one('.streamx-episode-grid [aria-current]') || one('.streamx-episode-grid a') || one('.streamx-episodes select'));
  }

  function changeEpisode(direction) {
    const active = one('.streamx-episode-grid [aria-current]');
    const next = direction > 0 ? active?.nextElementSibling : active?.previousElementSibling;
    if (next) return next.click();
    const pages = one('.streamx-episodes select');
    if (active && pages && pages.options[pages.selectedIndex + direction]) {
      pendingEpisode = direction;
      pages.selectedIndex += direction;
      pages.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (direction > 0 && one('.streamx-next-panel a')) one('.streamx-next-panel a').click();
    else episodes();
  }

  function keyboard() {
    if (isWatch()) return;
    focus(search());
    host('keyboard');
  }

  function voice(term) {
    const input = search();
    if (!input || isWatch() || !term.trim()) return;
    focus(input);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, term.trim());
    input.dispatchEvent(new Event('input', { bubbles: true }));
    requestAnimationFrame(() => input.form?.requestSubmit());
  }

  function remote(action, repeat) {
    if (!root) return;
    if (current !== route() || (player && !player.isConnected)) syncRoute();
    if (action === 'keyboard') return keyboard();
    if (action === 'stop' && isWatch()) return previous();
    if (action === 'next' || action === 'previous') return changeEpisode(action === 'next' ? 1 : -1);
    if (action === 'menu') {
      if (closePopup()) return;
      if (player) {
        showControls();
        one('.streamx-settings > button')?.click();
      } else if (isWatch()) episodes();
      else focus(one('.streamx-sidebar-link[aria-current]') || one('.streamx-sidebar-link'));
      return;
    }
    if (!video) return;
    if (action === 'forward' || action === 'rewind') return seek(action === 'forward' ? 1 : -1, repeat);
    dismiss(resume);
    showControls();
    if (action === 'play') play();
    else if (action === 'pause') video.pause();
    else if (action === 'toggle') one('.streamx-playback-inline-play')?.click();
  }

  function bindPlayer(frame) {
    clearTimeout(hideTimer);
    clearTimeout(resumeTimer);
    player = frame;
    video = frame && one('video', frame);
    resume = settings = nextPanel = null;
    root.removeAttribute('data-episodes');
    const embedded = one('.streamx-embedded-frame');
    root.toggleAttribute('data-embedded', !!embedded);
    root.toggleAttribute('data-cinema', !!(frame || embedded));
    host(embedded ? 'awake' : 'sleep');
    if (!frame) {
      if (embedded) {
        focus(one('iframe', embedded), false);
        requestAnimationFrame(endVideoLoading);
      } else if (one('.streamx-watch-error')) {
        endVideoLoading();
      }
      return;
    }
    focus(frame, false);
    showControls();
    const actions = one('.streamx-playback-right', frame);
    if (actions && !one('.tv-episodes', actions)) actions.prepend(button('Tập phim', 'tv-episodes', episodes));
    one('button[aria-label="Toàn màn hình"]', frame)?.setAttribute('aria-label', 'Thoát toàn màn hình');
    if (video) {
      const revealPlayer = () => {
        if (player === frame) endVideoLoading();
      };
      if (!video.paused) host('awake');
      if (video.readyState >= 2) {
        revealPlayer();
      } else {
        video.addEventListener('loadeddata', revealPlayer, { once: true });
        video.addEventListener('playing', revealPlayer, { once: true });
        video.addEventListener('error', revealPlayer, { once: true });
        clearTimeout(videoLoadTimer);
        videoLoadTimer = setTimeout(revealPlayer, 4500);
      }
      if (video.readyState >= 3) play();
      else video.addEventListener('canplay', () => {
        if (player === frame && !document.hidden) {
          revealPlayer();
          play();
        }
      }, { once: true });
    } else {
      endVideoLoading();
    }
  }

  function syncPanels() {
    const menu = one('.streamx-settings-panel');
    if (menu !== settings) {
      settings = menu;
      if (menu) focus(one(targets, menu));
      showControls();
    }
    const panel = one('.streamx-resume-panel');
    if (panel !== resume) {
      clearTimeout(resumeTimer);
      resume = panel;
      if (panel) {
        const restart = one('button', panel);
        if (restart && !one('.tv-resume', panel)) {
          const proceed = button('Tiếp tục', 'tv-resume', () => {
            dismiss(panel);
            play();
            hideControls();
          });
          restart.before(proceed);
          restart.addEventListener('click', () => { dismiss(panel); play(); hideControls(); }, { once: true });
          if (!menu) focus(proceed, false);
        }
        resumeTimer = setTimeout(() => {
          dismiss(panel);
          if (!settings && !root.hasAttribute('data-episodes') && !video?.paused) hideControls();
        }, 6000);
      }
    }
    const next = one('.streamx-next-panel');
    if (next !== nextPanel || (next && one('button', next) && !next.dataset.countdown)) {
      nextPanel = next;
      if (next && one('button', next)) {
        next.dataset.countdown = 'on';
        next.removeAttribute('data-dismissed');
      }
      if (next && !menu && !root.hasAttribute('data-episodes') && !one('.streamx-resume-panel:not([data-dismissed])')) {
        focus(one('a', next), false);
      }
    }
  }

  function directional(items, active, key) {
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const sign = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
    const a = active.getBoundingClientRect();
    const acx = (a.left + a.right) / 2;
    const acy = (a.top + a.bottom) / 2;
    // Batch all candidate layout reads once to avoid interleaved reflows during rapid key presses.
    const rects = new Array(items.length);
    for (let i = 0; i < items.length; i++) {
      rects[i] = items[i].getBoundingClientRect();
    }
    let score = Infinity;
    let winner;
    for (let i = 0; i < items.length; i++) {
      const candidate = items[i];
      if (candidate === active || candidate.contains(active)) continue;
      const b = rects[i];
      const dx = (b.left + b.right) / 2 - acx;
      const dy = (b.top + b.bottom) / 2 - acy;
      const distance = sign * (horizontal ? dx : dy);
      if (distance < 5) continue;
      const overlap = horizontal
        ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        : Math.min(a.right, b.right) - Math.max(a.left, b.left);
      if (horizontal && overlap < 0) continue;
      const cost = distance + Math.abs(horizontal ? dy : dx) * (overlap > 0 ? .5 : 3);
      if (cost < score) {
        winner = candidate;
        score = cost;
      }
    }
    return winner;
  }

  function navigate(key, active, repeat) {
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const scope = one('[data-zzz-update-modal]')
      || (root.hasAttribute('data-episodes') ? one(lastEmbed ? '.streamx-watch-page' : '.streamx-episodes')
        : one('.streamx-settings-panel') || one('.streamx-resume-panel:not([data-dismissed])'));
    const resumeScope = one('.streamx-resume-panel:not([data-dismissed])');
    if (player && scope && scope === resumeScope && (key === 'ArrowUp' || key === 'ArrowDown')) {
      showControls();
      if (key === 'ArrowUp') {
        const backBtn = one('.streamx-playback-heading a', player);
        if (backBtn) { focus(backBtn, false); return; }
      } else {
        dismiss(resumeScope);
        const seekBar = one('.streamx-seek input:enabled', player);
        focus(seekBar || one('.streamx-playback-inline-play', player), false);
        return;
      }
    }
    if (player && !scope) {
      if (horizontal && (active === player || active.closest('.streamx-seek') || player.dataset.tvControls === 'off')) {
        seek(key === 'ArrowRight' ? 1 : -1, repeat);
        return;
      }
      showControls();
      if (active === player || !player.contains(active)) {
        const seekBar = one('.streamx-seek input:enabled');
        focus((key === 'ArrowUp' && seekBar) || one('.streamx-playback-inline-play'), false);
        return;
      }
      // Keep horizontal navigation on the button row, even if a scaled focus ring
      // overlaps the full-width seek input or the volume popover.
      const toolbar = active.closest('.streamx-playback-actions');
      if (horizontal && toolbar) {
        const buttons = all('button:enabled', toolbar).filter(visible);
        const next = buttons.indexOf(active) + (key === 'ArrowRight' ? 1 : -1);
        if (buttons[next]) focus(buttons[next], false);
        return;
      }
      if (key === 'ArrowUp' && toolbar && one('.streamx-seek input:enabled')) {
        focus(one('.streamx-seek input:enabled'), false);
        return;
      }
      if (key === 'ArrowUp' && active.closest('.streamx-seek')) {
        const resumeBtn = one('.streamx-resume-panel:not([data-dismissed]) button', player);
        const backBtn = one('.streamx-playback-heading a', player);
        if (resumeBtn) { focus(resumeBtn, false); return; }
        if (backBtn) { focus(backBtn, false); return; }
      }
      if (key === 'ArrowDown' && active.closest('.streamx-seek')) {
        focus(one('.streamx-playback-inline-play'), false);
        return;
      }
    }
    const row = active.closest(rows);
    if (!scope && !player && active.matches('.zzz-c3d-card')) {
      if (horizontal) {
        const selector = key === 'ArrowLeft'
          ? '.zzz-c3d-arrow[aria-label="Cảnh trước"]'
          : '.zzz-c3d-arrow[aria-label="Cảnh tiếp theo"]';
        one(selector)?.click();
        focusFrontCard(active);
        return;
      }
      if (key === 'ArrowUp') {
        const watchBtn = one('.zzz-hero-meta a');
        if (watchBtn) { focus(watchBtn); return; }
      }
    }
    if (!scope && !player && active.closest('.zzz-c3d-controls') && key === 'ArrowUp') {
      const frontCard = one('.zzz-c3d-card[data-front="true"]');
      const watchBtn = one('.zzz-hero-meta a');
      if (frontCard) { focus(frontCard); return; }
      if (watchBtn) { focus(watchBtn); return; }
    }
    const area = scope || (horizontal && row) || (root.hasAttribute('data-cinema') && player) || document;
    // Allow logical D-pad flow: side menu -> banner buttons -> carousel card/controls -> "Xem tiếp" row.
    const options = all(targets, area).filter(visible);
    const inRail = active.closest(rail);
    const content = options.filter(option => !option.closest(rail));
    if (inRail && key === 'ArrowRight') {
      const searchInput = search();
      const safeReturn = sidebarReturn && visible(sidebarReturn) ? sidebarReturn : null;
      const fallback =
        one('.zzz-hero-meta a[href], .zzz-hero-spotlight a[href]') ||
        content.find(item => item.closest('main')) ||
        (searchInput && visible(searchInput) ? searchInput : null) ||
        content[0];
      if (fallback || safeReturn) focus(safeReturn || fallback);
      return;
    }
    if (active === document.body || !options.includes(active)) {
      focus(content.find(item => item.closest('main')) || content[0]);
      return;
    }
    const choices = inRail ? options.filter(option => option.closest(rail)) : content;
    let target = directional(choices, active, key);
    if (!target && !scope && !player && key === 'ArrowLeft' && !inRail) {
      sidebarReturn = active;
      target = one('.streamx-sidebar-link[aria-current]') || one('.streamx-sidebar-link');
    }
    if (!target && scope && key === 'ArrowUp' && scope === settings) closePopup();
    if (!target && !scope && !player && !inRail && key === 'ArrowUp' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: reduced.matches || lite ? 'auto' : 'smooth' });
      return;
    }
    if (target) focus(target, true, key === 'ArrowLeft' ? -1 : 1);
  }

  let sidebarReturn;
  function onKey(event) {
    if (!root || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const active = document.activeElement || document.body;
    clearTimeout(restoreTimer);
    const { key, repeat } = event;
    const text = active.matches('input:not([type=range]):not([type=checkbox]),textarea');
    if (key === 'Escape' && bypassEscape) return;
    if (key === 'Escape' || key === 'BrowserBack' || (key === 'Backspace' && !text)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!repeat) back();
      return;
    }
    if (key.startsWith('Arrow')) {
      if (text && (key === 'ArrowLeft' || key === 'ArrowRight') &&
          (active.selectionStart !== (key === 'ArrowLeft' ? 0 : active.value.length))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // Keep single taps instantaneous; rate-limit held repeats so low-end TV boxes never queue reflows.
      if (repeat && !player) {
        const now = performance.now();
        if (now - lastNavRepeat < 80) return;
        lastNavRepeat = now;
      } else if (!repeat) {
        lastNavRepeat = performance.now();
      }
      navigate(key, active, repeat);
      return;
    }
    if (!['Enter', 'Select', 'Accept'].includes(key) && event.keyCode !== 23) return;
    if (active.matches('select')) return;
    if (text && (active.value || !window.ZzzTvHost)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (repeat) return;
    if (text) host('keyboard');
    else if (player && (active === player || active.closest('.streamx-seek') || active === document.body)) {
      remote('toggle');
    } else if (active.matches(targets)) {
      if (player) showControls();
      active.click();
    } else if (player) remote('toggle');
    else focus(one('main a[href],main button:enabled') || search());
  }

  function clicked(event) {
    clearTimeout(restoreTimer);
    const el = event.target.closest('a[href],button');
    if (!el) return;
    if (el.matches('.streamx-playback-heading a')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      previous();
      return;
    }
    if (el.matches('.streamx-playback-right > button[aria-label*="toàn màn hình" i]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      root.toggleAttribute('data-cinema');
      const full = root.hasAttribute('data-cinema');
      el.setAttribute('aria-label', full ? 'Thoát toàn màn hình' : 'Toàn màn hình');
      if (full) focus(player, false);
      else {
        showControls();
        frameIntoView();
      }
      return;
    }
    if (el.matches('.zzz-c3d-card[data-front="true"]')) {
      const heroLink = one('.zzz-hero-meta a[href]');
      if (heroLink) {
        remember(el);
        shortcut = heroLink.pathname + heroLink.search;
        beginVideoLoading();
      }
      return;
    }
    if (!el.matches('a') || el.origin !== location.origin || el.href === location.href) return;
    remember(el);
    if (el === one('.zzz-hero-spotlight a')) {
      shortcut = el.pathname + el.search;
      beginVideoLoading();
    } else if (el.pathname.startsWith('/xem-phim/')) {
      beginVideoLoading();
    }
    if (isWatch()) leaveVideo();
  }

  function syncRoute() {
    ensureTheme();
    if (route() !== current) {
      current = route();
      exitPending = false;
      if (shortcut && current !== shortcut) {
        shortcut = null;
        root.removeAttribute('data-opening');
      }
      root.removeAttribute('data-episodes');
      if (!isWatch()) {
        root.removeAttribute('data-cinema');
        root.removeAttribute('data-embedded');
        if (!shortcut) endVideoLoading();
        if (player || lastEmbed) {
          lastEmbed = null;
          bindPlayer(null);
        }
      } else {
        root.setAttribute('data-cinema', '');
      }
      sidebarReturn = null;
      main = null;
    }
    const page = all('main:not([aria-busy=true])').find(visible);
    if (!page) return;
    const frame = one('.streamx-player', page);
    const embedded = one('.streamx-embedded-frame', page);
    if (frame !== player || embedded !== lastEmbed) {
      lastEmbed = embedded;
      bindPlayer(frame);
    }
    if (frame) syncPanels();
    if (pendingEpisode) {
      const links = all('.streamx-episode-grid a');
      if (links.length && !one('.streamx-episode-grid [aria-current]')) {
        const target = pendingEpisode > 0 ? links[0] : links[links.length - 1];
        pendingEpisode = 0;
        target.click();
      }
    }
    if (page !== main) {
      main = page;
      if (shortcut === current && !isWatch()) {
        const watch = one('a[href^="/xem-phim/"]', page);
        if (watch) {
          watch.click();
          return;
        }
        shortcut = null;
        endVideoLoading();
      }
      if (isWatch() && one('.streamx-watch-error', page)) {
        endVideoLoading();
      }
      if (!frame && !embedded && !one('[data-zzz-update-modal]')) {
        if (!reduced.matches && !lite) {
          page.style.willChange = 'opacity';
          const fade = page.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
          const clearHint = () => { page.style.willChange = ''; };
          fade.onfinish = clearHint;
          fade.oncancel = clearHint;
        }
        const searchInput = search();
        const initial = location.pathname === '/tim-kiem' && !location.search && searchInput && visible(searchInput)
          ? searchInput
          : one('.zzz-hero-spotlight a', page) || all(targets, page).find(visible) || (searchInput && visible(searchInput) ? searchInput : null);
        if (initial) focus(initial, false);
      }
      enhanceRowImages(page);
      notifyHomeReady();
      for (const alert of all('.streamx-home-main [role=alert]')) {
        if (!one('.tv-retry', alert)) alert.append(button('Thử lại', 'tv-retry', () => location.reload()));
      }
    }
    if (pendingRestore?.url === current && restore(pendingRestore)) {
      const state = pendingRestore;
      pendingRestore = null;
      clearTimeout(restoreTimer);
      restoreTimer = setTimeout(() => {
        if (state.url === route() && main === page) restore(state);
      }, 350);
    }
    const form = one('form[role=search]');
    const donateHost = one('.streamx-navbar .max-w-xl') || form?.parentElement;
    if (donateHost && !one('.tv-donate', donateHost)) {
      const donate = document.createElement('span');
      donate.className = 'tv-donate';
      donate.textContent = 'Donate: 1040503884 | VCB | DINH VAN TIN';
      if (form && form.parentElement === donateHost) form.after(donate);
      else donateHost.append(donate);
    }
  }

  let lastEmbed;
  function frameIntoView() {
    player?.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'auto' : 'smooth' });
  }
  function schedule() {
    if (scanFrame) return;
    scanFrame = requestAnimationFrame(() => {
      scanFrame = 0;
      syncRoute();
    });
  }

  const observer = new MutationObserver(changes => {
    for (let i = 0; i < changes.length; i++) {
      const change = changes[i];
      const target = change.target;
      if (target && target.nodeType === 1 && target.closest('.streamx-playback-time,.streamx-seek-tooltip,.streamx-seek')) {
        continue;
      }
      if (root?.hasAttribute('data-cinema') && player?.dataset.tvControls === 'off' && target && target.nodeType === 1 && target.closest('.streamx-playback-controls')) {
        continue;
      }
      const added = change.addedNodes;
      for (let j = 0; j < added.length; j++) {
        if (added[j].nodeType === 1) { schedule(); return; }
      }
      const removed = change.removedNodes;
      for (let j = 0; j < removed.length; j++) {
        if (removed[j].nodeType === 1) { schedule(); return; }
      }
    }
  });

  function applySheet() {
    if (sheetInstalled) return;
    sheetInstalled = true;
    // Apply TV stylesheet at document-start so legacy web UI never flashes before DOMContentLoaded.
    if (document.adoptedStyleSheets && CSSStyleSheet.prototype.replaceSync) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    } else {
      style = document.createElement('style');
      style.textContent = css;
      (document.head || document.documentElement)?.append(style);
    }
  }

  function ensureTheme() {
    root = document.documentElement;
    if (!root) return;
    root.classList.add('is-tv', 'dark');
    root.setAttribute('data-zzz-tv', '');
    root.toggleAttribute('data-tv-search-page', location.pathname === '/tim-kiem');
    root.toggleAttribute('data-lite', lite || navigator.hardwareConcurrency <= 2);
    if (style && !style.isConnected) (document.head || root).append(style);
  }

  function init() {
    applySheet();
    ensureTheme();
    if (isWatch()) {
      root.setAttribute('data-cinema', '');
      beginVideoLoading();
    }
    observer.observe(document, { subtree: true, childList: true });
    schedule();
  }

  // Apply TV theme immediately at document-start (before First Paint), then start observer on DOM ready.
  applySheet();
  ensureTheme();
  if (isWatch() && root) {
    root.setAttribute('data-cinema', '');
    beginVideoLoading();
  }

  window.ZzzTv = { back, remote, keyboard, voice, pause: leaveVideo };
  for (const event of ['playing', 'pause', 'ended']) {
    document.addEventListener(event, e => {
      if (e.target === video) host(event === 'playing' ? 'awake' : 'sleep');
    }, true);
  }
  document.addEventListener('submit', event => {
    if (event.target.matches('form[role=search]')) remember(search());
  }, true);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('click', clicked, true);
  window.addEventListener('popstate', schedule);
  window.navigation?.addEventListener('currententrychange', schedule);
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      observer.observe(document, { subtree: true, childList: true });
      if (player || lastEmbed) host('awake');
      schedule();
    }
  });
  window.addEventListener('pagehide', event => {
    if (!event.isTrusted) return;
    observer.disconnect();
    cancelAnimationFrame(scanFrame);
    scanFrame = 0;
    clearTimeout(hideTimer);
    clearTimeout(resumeTimer);
    clearTimeout(restoreTimer);
    clearTimeout(videoLoadTimer);
    host('sleep');
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
}

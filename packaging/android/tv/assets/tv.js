// TvActivity evaluates this function with the bundled stylesheet and device capabilities.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function installTv(css, lite, speech) {
  if (window.top !== window || location.origin !== 'https://zzzstream.vercel.app' || window.ZzzTv) return;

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
  let root, player, video, settings, resume, nextPanel, main, style;
  let hideTimer, resumeTimer, scanFrame, pendingRestore, pendingEpisode, shortcut, restoreTimer;
  let current = route();
  let lastSeek = 0;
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
    if (!item?.getClientRects().length || item.closest('[hidden],[inert],[data-dismissed]')) return false;
    const style = getComputedStyle(item);
    return style.visibility === 'visible' && (style.opacity !== '0' || item.matches('input[type=range]'));
  }

  function focus(item, scroll = true) {
    if (!item || !item.isConnected) return;
    item.focus({ preventScroll: true });
    if (!scroll || item === player) return;
    const behavior = reduced.matches || lite ? 'auto' : 'smooth';
    const row = item.closest(rows);
    if (row && row.scrollWidth > row.clientWidth) {
      const bounds = row.getBoundingClientRect();
      const rect = item.getBoundingClientRect();
      const padding = Math.max(12, rect.width * .06);
      if (rect.left < bounds.left + padding || rect.right > bounds.right - padding) {
        row.scrollBy({ left: rect.left + rect.width / 2 - bounds.left - bounds.width / 2, behavior });
      }
    }
    if (item.closest('.streamx-settings-panel,.streamx-episodes,.streamx-search-suggestions,.streamx-sidebar')) {
      item.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior });
    } else if (!item.closest('.streamx-player,header') && !root.hasAttribute('data-cinema')) {
      const rect = item.getBoundingClientRect();
      const top = (one('.streamx-navbar')?.getBoundingClientRect().bottom || 0) + 16;
      const bottom = innerHeight * .95 - 12;
      const offset = rect.top < top ? rect.top - top : Math.max(0, rect.bottom - bottom);
      if (offset) window.scrollBy({ top: offset, behavior });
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
      if (embedded) focus(one('iframe', embedded), false);
      return;
    }
    focus(frame, false);
    showControls();
    const actions = one('.streamx-playback-right', frame);
    if (actions && !one('.tv-episodes', actions)) actions.prepend(button('Tập phim', 'tv-episodes', episodes));
    one('button[aria-label="Toàn màn hình"]', frame)?.setAttribute('aria-label', 'Thoát toàn màn hình');
    if (video) {
      if (!video.paused) host('awake');
      if (video.readyState >= 3) play();
      else video.addEventListener('canplay', () => {
        if (player === frame && !document.hidden) play();
      }, { once: true });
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
    let score = Infinity;
    let winner;
    for (const candidate of items) {
      if (candidate === active || candidate.contains(active)) continue;
      const b = candidate.getBoundingClientRect();
      const dx = (b.left + b.right - a.left - a.right) / 2;
      const dy = (b.top + b.bottom - a.top - a.bottom) / 2;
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
    const area = scope || (horizontal && row) || (root.hasAttribute('data-cinema') && player) || document;
    // Skip redundant tiny carousel arrow/dot buttons during D-pad navigation; arrows rotate directly on the 3D card.
    const options = all(targets, area)
      .filter(visible)
      .filter(option => option === active || !option.closest('.zzz-c3d-controls'));
    const inRail = active.closest(rail);
    const content = options.filter(option => !option.closest(rail));
    if (inRail && key === 'ArrowRight') {
      focus(sidebarReturn?.isConnected ? sidebarReturn : search() || content[0]);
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
    if (target) focus(target);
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
        root.setAttribute('data-opening', '');
        setTimeout(() => { shortcut = null; root.removeAttribute('data-opening'); }, 10000);
      }
      return;
    }
    if (!el.matches('a') || el.origin !== location.origin || el.href === location.href) return;
    remember(el);
    if (el === one('.zzz-hero-spotlight a')) {
      shortcut = el.pathname + el.search;
      root.setAttribute('data-opening', '');
      setTimeout(() => { shortcut = null; root.removeAttribute('data-opening'); }, 10000);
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
        root.removeAttribute('data-opening');
      }
      if (!frame && !embedded && !one('[data-zzz-update-modal]')) {
        if (!reduced.matches) page.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
        const initial = location.pathname === '/tim-kiem' && !location.search ? search()
          : one('.zzz-hero-spotlight a', page) || all(targets, page).find(visible) || search();
        if (initial) focus(initial, false);
      }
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
    if (speech && form && !one('.tv-voice', form.parentElement)) {
      form.after(button('Giọng nói', 'tv-voice', () => host('voice')));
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
    if (changes.some(change => Array.from(change.addedNodes).some(node => node.nodeType === 1)
      || Array.from(change.removedNodes).some(node => node.nodeType === 1))) schedule();
  });

  function ensureTheme() {
    root = document.documentElement;
    root.classList.add('is-tv', 'dark');
    root.setAttribute('data-zzz-tv', '');
    root.toggleAttribute('data-lite', lite || navigator.hardwareConcurrency <= 2);
    if (style && !style.isConnected) document.head.append(style);
  }

  function init() {
    // Keep the TV sheet independent of Next.js head reconciliation and route changes.
    if (document.adoptedStyleSheets && CSSStyleSheet.prototype.replaceSync) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    } else {
      style = document.createElement('style');
      style.textContent = css;
    }
    ensureTheme();
    observer.observe(document, { subtree: true, childList: true });
    schedule();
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
    host('sleep');
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
}

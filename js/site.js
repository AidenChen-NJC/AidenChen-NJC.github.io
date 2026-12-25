/*
 * Project Hub — V1 site logic
 * Single-concern handlers, no overlapping transforms per element.
 *  - Preloader (fonts + window load gate)
 *  - Reveal-on-scroll
 *  - Top scroll progress bar
 *  - Article contents (side list / top bar) + previous/next
 *  - Projects horizontal pin-scroll
 */
(function() {
  'use strict';

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* === Preloader === */
  (async function gate() {
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    if (document.readyState !== 'complete') {
      await new Promise(r => window.addEventListener('load', r, { once: true }));
    }
    requestAnimationFrame(() => {
      document.body.classList.add('ready');
      const pl = document.getElementById('preload');
      if (pl) { pl.classList.add('gone'); setTimeout(() => pl.remove(), 700); }
    });
  })();

  /* === Reveal on scroll === */
  const revealIO = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); revealIO.unobserve(en.target); }
    });
  }, { threshold: 0.05 });
  document.querySelectorAll('.reveal, [data-stagger]').forEach(el => revealIO.observe(el));

  /* === Top scroll progress === */
  const progress = document.querySelector('.progress');
  function updateProgress() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? (window.scrollY / max) : 0;
    if (progress) progress.style.setProperty('--p', p.toFixed(4));
  }

  /* === RAF-batched scroll handler === */
  let scrollRaf = 0;
  function onScroll() {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      updateProgress();
    });
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  /* === Theme toggle ===
     FOUC script in <head> resolves the theme before paint:
       sessionStorage.theme wins; else the OS setting (prefers-color-scheme).
     First visit does NOT write storage, so the page tracks the OS setting
     (live) until the user explicitly toggles. On toggle, the choice is
     persisted in sessionStorage (tab-scoped); closing the tab or opening a
     new one resets to the OS setting. */
  const THEME_COLOR_DARK  = '#08070A';
  const THEME_COLOR_LIGHT = '#F0EBE3';

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function applyTheme(theme, btn, meta) {
    if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    if (meta) meta.setAttribute('content', theme === 'light' ? THEME_COLOR_LIGHT : THEME_COLOR_DARK);
    if (btn) btn.setAttribute('aria-label', theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
  }

  const themeBtn  = document.getElementById('theme-toggle');
  const themeMeta = document.getElementById('theme-color-meta');
  if (themeBtn) {
    applyTheme(currentTheme(), themeBtn, themeMeta);
    themeBtn.addEventListener('click', () => {
      const next = currentTheme() === 'light' ? 'dark' : 'light';
      applyTheme(next, themeBtn, themeMeta);
      try { sessionStorage.setItem('theme', next); } catch (e) {}
    });
    const mq = window.matchMedia && matchMedia('(prefers-color-scheme: light)');
    if (mq) mq.addEventListener('change', (e) => {
      let stored = null;
      try { stored = sessionStorage.getItem('theme'); } catch (err) {}
      if (!stored) applyTheme(e.matches ? 'light' : 'dark', themeBtn, themeMeta);
    });
  }


  /* === Article: contents + previous/next ===
     Contents list is built from the article's h2s (2+ only). Sits in
     the left gutter when there is room, otherwise collapses to a top bar.
     Previous/next is read from the home page's #writing list, so that list
     stays the single source of post order. */
  const proses = Array.from(document.querySelectorAll('.prose-essay'));
  if (proses.length) {
    const side = document.createElement('nav');
    side.id = 'toc-side';
    side.setAttribute('aria-label', 'Contents');
    const bar = document.createElement('nav');
    bar.id = 'toc-bar';
    bar.setAttribute('aria-label', 'Contents');
    bar.innerHTML = '<button class="toc-bar-head" type="button"><span class="toc-bar-num"></span><span class="toc-bar-cur"></span><span class="toc-bar-chev" aria-hidden="true">▾</span></button><ol></ol>';
    document.body.append(side, bar);

    let heads = [];
    const zh = document.documentElement.lang.startsWith('zh');
    const visibleProse = () => proses.find(p => p.offsetParent !== null) || proses[0];

    function buildToc() {
      const prose = visibleProse();
      heads = Array.from(prose.querySelectorAll('h2'));
      heads.forEach((h, i) => { if (!h.id) h.id = 'sec-' + (i + 1); });
      const links = heads.map(h => `<a href="#${h.id}">${h.textContent}</a>`);
      side.innerHTML = `<div class="toc-label">${zh ? '目錄' : 'Contents'}</div>` + links.join('');
      bar.querySelector('ol').innerHTML = links.map(l => `<li>${l}</li>`).join('');
      updateToc();
    }

    function updateToc() {
      const prose = visibleProse();
      const r = prose.getBoundingClientRect();
      const enough = heads.length >= 2;
      const roomy = r.left >= 220 + 48;
      const inBody = r.top < window.innerHeight * 0.5 && r.bottom > 200;
      side.style.left = Math.max(16, r.left - 220 - 48) + 'px';
      side.classList.toggle('on', enough && roomy && inBody);
      bar.classList.toggle('on', enough && !roomy && inBody);
      if (!bar.classList.contains('on')) bar.classList.remove('open');

      let idx = 0;
      heads.forEach((h, i) => { if (h.getBoundingClientRect().top < 140) idx = i; });
      const cur = heads[idx];
      if (!cur) return;
      document.querySelectorAll('#toc-side a, #toc-bar a').forEach(a => {
        a.classList.toggle('active', a.getAttribute('href') === '#' + cur.id);
      });
      bar.querySelector('.toc-bar-num').textContent = String(idx + 1).padStart(2, '0');
      bar.querySelector('.toc-bar-cur').textContent = cur.textContent;
    }

    bar.querySelector('.toc-bar-head').addEventListener('click', () => bar.classList.toggle('open'));
    document.addEventListener('click', e => {
      const a = e.target.closest('#toc-side a, #toc-bar a');
      if (!a) return;
      e.preventDefault();
      const h = document.getElementById(a.getAttribute('href').slice(1));
      bar.classList.remove('open');
      if (h) window.scrollTo({ top: h.getBoundingClientRect().top + window.scrollY - 80, behavior: reduced ? 'auto' : 'smooth' });
    });
    window.addEventListener('scroll', updateToc, { passive: true });
    window.addEventListener('resize', updateToc, { passive: true });
    buildToc();

    fetch('/')
      .then(r => r.ok ? r.text() : Promise.reject(new Error('home ' + r.status)))
      .then(html => {
        const home = new DOMParser().parseFromString(html, 'text/html');
        const rows = Array.from(home.querySelectorAll('#writing a.dim-row')).map(a => ({
          href: a.getAttribute('href'),
          title: a.querySelector('h3') ? a.querySelector('h3').innerHTML : '',
        }));
        const i = rows.findIndex(r => r.href === location.pathname);
        if (i < 0) return;
        const older = rows[i + 1], newer = rows[i - 1];
        const card = (r, cls, en, zhk) => r
          ? `<a class="${cls}" href="${r.href}"><div class="endnav-k">${zh ? zhk : en}</div><div class="endnav-t">${r.title}</div></a>`
          : '<span></span>';
        const nav = document.createElement('nav');
        nav.id = 'endnav';
        nav.setAttribute('aria-label', 'More writing');
        nav.innerHTML = card(older, 'endnav-prev', '← Previous', '← 上一篇') + card(newer, 'endnav-next', 'Next →', '下一篇 →');
        const hrs = document.querySelectorAll('article > hr');
        const lastHr = hrs[hrs.length - 1];
        if (lastHr) lastHr.parentNode.insertBefore(nav, lastHr);
      })
      .catch(err => console.error('endnav:', err));
  }

  // ---------- Home: essay folders, ten at a time ----------
  const folderBar = document.querySelector('.essay-folders');
  if (folderBar) {
    const PAGE = 10;
    const list = document.querySelector('#writing .dim-list');
    let folder = '', shown = PAGE;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'essay-more';
    more.textContent = '···';
    list.append(more);

    const matching = f => Array.from(list.querySelectorAll('a.dim-row')).filter(a => !f || a.dataset.folder === f);
    const draw = () => {
      const rows = matching(folder);
      const visible = new Set(rows.slice(0, shown));
      let first = true;
      list.querySelectorAll('a.dim-row').forEach(a => {
        a.hidden = !visible.has(a);
        const line = a.previousElementSibling; // divider above the row
        if (line) line.hidden = a.hidden || first;
        if (!a.hidden) first = false;
      });
      more.hidden = rows.length <= shown;
      more.setAttribute('aria-label', `Show more essays, ${rows.length - shown} left`);
      folderBar.querySelectorAll('[data-folder]').forEach(b => {
        const n = matching(b.dataset.folder).length;
        const count = b.querySelector('small') || b.appendChild(document.createElement('small'));
        count.textContent = n;
        b.hidden = !n && !window.WRITER; // readers never see an empty folder
        b.setAttribute('aria-pressed', b.dataset.folder === folder);
      });
    };
    folderBar.addEventListener('click', e => {
      const b = e.target.closest('[data-folder]');
      if (!b) return;
      folder = b.dataset.folder;
      shown = PAGE;
      draw();
    });
    more.addEventListener('click', () => {
      const next = matching(folder)[shown];
      shown += PAGE;
      draw();
      next.focus({ preventScroll: true });
    });
    window.redrawEssays = draw; // the local writer calls this after moving essays
    draw();
  }
})();

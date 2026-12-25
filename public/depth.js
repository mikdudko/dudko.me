// Counts what people do on the page and how deep they look into it. It goes to two places:
// - Umami, always. It sets no cookies.
// - Google Analytics, only after a yes in the cookie card, because it does set them. Its tag is in the head of the page
//   but starts silent: until someone answers it stores and sends nothing, and what happened so far waits in memory.
//   A no throws it away.
// Links and buttons opt in with data-track="event-name" plus data-track-<detail>="value"; app.js calls track() for
// the rest. Depth itself (scrolling, time, sections, how many of the interactive objects were tried) is worked out
// here. If this file is blocked, app.js just doesn't count anything.
(() => {
  const GA_ID = 'G-48ZSLQDF1J';
  const TAG_ID = 'GTM-P8QS2G75';
  const ANSWER_KEY = 'md-cookies';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const lang = document.documentElement.lang;
  const stored = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  // The same switch leaves your own visits out of both: localStorage.setItem('umami.disabled', 1)
  const optedOut = Boolean(stored('umami.disabled'));
  // localStorage.setItem('md-debug', 1) marks your events for DebugView in Google Analytics, on any address.
  const debug = Boolean(stored('md-debug'));
  const live = /^(www\.)?dudko\.me$/.test(location.hostname);

  // Umami's script loads on its own time, so what happens before that waits for it.
  let early = [];
  const toUmami = (name, details) => {
    if (window.umami) window.umami.track(name, details);
    else if (early) early.push([name, details]);
  };
  window.addEventListener('load', () => {
    let tries = 0;
    const flush = setInterval(() => {
      tries += 1;
      if (!window.umami && tries < 10) return;
      clearInterval(flush);
      if (window.umami) early.forEach(event => window.umami.track(...event));
      early = null;
    }, 500);
  });

  // Google wants names with underscores, and gets a few shared details instead of a different one for every event:
  // these are the ones registered in the property (Admin > Custom definitions).
  const DETAIL = {
    card: 'item', block: 'item', object: 'item', form: 'item', to: 'item', via: 'item',
    type: 'choice', kind: 'choice', topics: 'choice', where: 'place', from: 'place',
    n: 'number', features: 'number', lang: 'page_lang',
  };
  const dataLayer = window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  let google = 'waiting'; // for an answer; then 'on' or 'off'
  let held = [];
  const toGoogle = (name, details) => {
    const own = debug ? { debug_mode: true } : {};
    Object.keys(details).forEach(key => { own[DETAIL[key] || key] = details[key]; });
    gtag('event', name === 'lead' ? 'generate_lead' : name.replace(/-/g, '_'), own);
  };
  // The tag starts locked in the head of the page. It runs after this file, so for someone who said yes earlier the lock
  // is open before the tag looks at it. Once the tag is running, it has to be told.
  const tagRuns = () => Boolean(window.google_tag_manager && window.google_tag_manager[TAG_ID]);
  const allowGoogle = allowed => {
    const consent = { analytics_storage: allowed ? 'granted' : 'denied' };
    window[`ga-disable-${GA_ID}`] = !allowed;
    if (tagRuns()) gtag('consent', 'update', consent);
    else dataLayer.filter(c => c[0] === 'consent' && c[1] === 'default').forEach(c => Object.assign(c[2], consent));
  };
  const stopGoogle = () => {
    if (google === 'on') allowGoogle(false);
    google = 'off';
    held = [];
    document.cookie.split('; ').map(c => c.split('=')[0]).filter(name => name.startsWith('_ga')).forEach(name => {
      ['', '; domain=.dudko.me'].forEach(domain => { document.cookie = `${name}=; Max-Age=0; path=/${domain}`; });
    });
  };
  let pageCounted = false;
  const startGoogle = () => {
    if (optedOut || (!live && !debug)) { stopGoogle(); return; }
    google = 'on';
    allowGoogle(true);
    // The tag counts the page itself when it starts. If it was still locked then, the page is counted from here.
    if (tagRuns() && !pageCounted) toGoogle('page_view', {});
    pageCounted = true;
    held.forEach(event => toGoogle(...event));
    held = [];
  };

  // ---- depth

  // Every interactive object on the page, by the events it sends. Trying a new one is the best sign of curiosity.
  const OBJECT = {
    'journey-open': 'cards', 'timeline-drag': 'timeline', 'timeline-play': 'timeline', hint: 'capsule',
    'nodly-game-start': 'game', 'shelf-pick': 'box', 'shelf-throw': 'box', 'shelf-shake': 'box',
    'carousel-swipe': 'photos', 'clicker-tap': 'clicker', 'egg-found': 'hidden-capsules',
    'fail-open': 'fuckups', 'fails-show-all': 'fuckups',
  };
  const FORM = { 'test-send': 'test', 'pitch-send': 'pitch', 'follow-email': 'follow' };
  const SECTIONS = ['me', 'journey', 'why', 'life', 'contact'].map(id => document.getElementById(id)).filter(Boolean);
  const objects = new Set();
  const spent = {}; // active seconds in each section
  let percent = 0;
  let active = 0;
  let lead = false;
  // The section in the middle of the screen. Contact is shorter than a screen, so the end of the page counts as Contact.
  const here = () => {
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) return 'contact';
    const reached = SECTIONS.filter(section => section.getBoundingClientRect().top <= window.innerHeight / 2);
    return reached.length ? reached.pop().id : 'me';
  };
  // Racing past a section isn't reading it, so it takes three seconds there to count.
  const sectionsRead = () => Object.values(spent).filter(seconds => seconds >= 3).length;
  // Three steps, each sent once, so they read as a funnel: how many looked, explored, and went deep.
  const LEVELS = [
    ['depth-looked', () => percent >= 50 || active >= 30],
    ['depth-explored', () => sectionsRead() >= 4 || objects.size >= 2],
    ['depth-deep', () => objects.size >= 4 || (objects.size >= 2 && active >= 120) || lead],
  ];
  const checkLevels = () => {
    let reached = -1;
    LEVELS.forEach(([, passed], i) => { if (passed()) reached = i; });
    LEVELS.slice(0, reached + 1).forEach(([name]) => trackOnce(name));
  };
  const noteDepth = (name, data) => {
    const object = OBJECT[name];
    if (object && !objects.has(object)) {
      objects.add(object);
      track('object-used', { object, n: objects.size });
    }
    const contact = FORM[name] && data.result === 'sent';
    if (contact) lead = true;
    checkLevels();
    // After the steps above, because the funnel reads events in the order they happened and this is its last one.
    if (contact) track('lead', { form: FORM[name], kind: data.kind || data.type || data.topics });
  };

  const track = (name, data = {}) => {
    if (optedOut) return;
    // Every event carries the page's language, so English and Russian can be compared on any of them.
    const details = { lang, ...data };
    try {
      toUmami(name, details);
      if (google === 'on') toGoogle(name, details);
      else if (google === 'waiting') held.push([name, details]);
    } catch (e) {}
    noteDepth(name, data);
  };
  // Once per visit: some controls get used dozens of times, and every event counts against the plan.
  const sent = new Set();
  const trackOnce = (name, data, key = name) => {
    if (sent.has(key)) return;
    sent.add(key);
    track(name, data);
  };
  window.visit = { track, trackOnce };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-track]');
    if (el) {
      const data = {};
      Object.keys(el.dataset).forEach(key => {
        if (key.length > 5 && key.startsWith('track')) data[key.slice(5).toLowerCase()] = el.dataset[key];
      });
      track(el.dataset.track, data);
      return;
    }
    // Safety net for links nobody tagged: anything leaving the site still shows up, by destination.
    const a = e.target.closest('a[href]');
    if (!a || a.protocol === 'javascript:') return;
    if (a.protocol === 'mailto:' || a.protocol === 'tel:') track('outbound', { to: a.protocol.slice(0, -1) });
    else if (a.host && a.host !== location.host) track('outbound', { to: a.host.replace(/^www\./, '') });
  });

  // How far down. Someone who arrives on dudko.me/#nodly starts halfway, so only their own scrolling counts.
  let ownScroll = false;
  let lastSign = Date.now();
  ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(type => window.addEventListener(type, () => {
    ownScroll = true;
    lastSign = Date.now();
  }, { passive: true }));
  window.addEventListener('pointermove', () => { lastSign = Date.now(); }, { passive: true });
  window.addEventListener('scroll', () => {
    lastSign = Date.now();
    if (!ownScroll) return;
    const seen = Math.min(100, Math.round((window.scrollY + window.innerHeight) / document.documentElement.scrollHeight * 100));
    if (seen <= percent) return;
    percent = seen;
    [25, 50, 75, 100].filter(step => seen >= step).forEach(step => trackOnce('scroll-depth', { percent: step }, `scroll-${step}`));
    checkLevels();
  }, { passive: true });

  // Active seconds: the tab is in front, and the visitor did something in the last 20 seconds.
  setInterval(() => {
    if (document.hidden || Date.now() - lastSign > 20000) return;
    const section = here();
    active += 1;
    spent[section] = (spent[section] || 0) + 1;
    if (spent[section] === 10 || spent[section] === 30) track('section-time', { section, seconds: spent[section] });
    checkLevels();
  }, 1000);

  // A block is seen once half of it, or half a screen of it, has stayed in view for a second.
  if ('IntersectionObserver' in window) {
    const BLOCKS = {
      timeline: '#timeline', teaser: '#stage', 'test-form': '#test', game: '#nodly-game', pitch: '#pitch-form',
      fuckups: '.fails', box: '#shelf', crew: '.crew-photo', photos: '#carousel', clicker: '.clicker', follow: '#follow',
    };
    const timers = {};
    const blocks = new IntersectionObserver(entries => entries.forEach(entry => {
      const name = Object.keys(BLOCKS).find(key => entry.target.matches(BLOCKS[key]));
      const enough = entry.intersectionRatio >= .5 || entry.intersectionRect.height >= window.innerHeight / 2;
      if (!enough) {
        clearTimeout(timers[name]);
        timers[name] = 0;
      } else if (!timers[name]) {
        timers[name] = setTimeout(() => {
          blocks.unobserve(entry.target);
          track('block-view', { block: name });
        }, 1000);
      }
    }), { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
    Object.values(BLOCKS).forEach(sel => { const el = $(sel); if (el) blocks.observe(el); });
  }

  // A summary each time they leave or switch tabs: where they stopped, and the active seconds and objects since the
  // last summary. People come and go, so only what's new is sent, and the totals add up.
  const told = { active: 0, objects: 0 };
  const leave = () => {
    if (active === told.active && objects.size === told.objects) return;
    track('page-leave', { section: here(), active_seconds: active - told.active, objects_used: objects.size - told.objects });
    told.active = active;
    told.objects = objects.size;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
  window.addEventListener('pagehide', leave);

  // ---- the cookie card: asked once per browser, a yes and a no weigh the same, and "cookies" in the footer asks again
  const card = $('#ask');
  const again = $('#ask-again');
  const known = stored(ANSWER_KEY);
  let reopened = false;
  const mark = value => $$('[data-answer]', card).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.answer === value)));
  const answer = value => {
    try { localStorage.setItem(ANSWER_KEY, value); } catch (e) {}
    mark(value);
    card.hidden = true;
    if (reopened) again.focus({ preventScroll: true });
    if (value === 'yes') startGoogle();
    else stopGoogle();
    // Umami hears about a no as well, so it's clear what share of visitors Google Analytics never shows.
    track('cookie-answer', { result: value });
  };
  if (optedOut || navigator.globalPrivacyControl) stopGoogle(); // the browser already said no
  else if (known === 'yes') startGoogle();
  else if (known === 'no') stopGoogle();
  else window.addEventListener('load', () => setTimeout(() => { if (google === 'waiting') card.hidden = false; }, 2500));
  if (known) mark(known);
  card.addEventListener('click', e => {
    const button = e.target.closest('[data-answer]');
    if (button) answer(button.dataset.answer);
  });
  again.addEventListener('click', () => {
    reopened = true;
    card.hidden = false;
    $('[data-answer]', card).focus();
  });
})();

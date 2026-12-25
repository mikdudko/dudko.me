// Shared by the English (/) and Russian (/ru/) pages. All visible copy lives in the HTML,
// including the email subjects (data-* attributes), so this file holds no text of its own.
(() => {
  const EMAIL = 'dudko.mikalai@gmail.com';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const mailto = (subject, body) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  // Analytics (Umami, loaded by its own script tag; a no-op when it's blocked or not loaded).
  // Links and buttons opt in with data-track="event-name" plus data-track-<prop>="value";
  // events that need values known only at click time call track() directly below.
  // Every event carries the page language, so EN and RU can be compared on one event.
  const track = (name, data) => {
    try {
      if (window.umami) window.umami.track(name, { lang: document.documentElement.lang, ...data });
    } catch (e) {}
  };
  // Track something once per visit: some controls get used dozens of times and every event counts against the plan.
  const tracked = new Set();
  const trackOnce = (name, data) => {
    if (tracked.has(name)) return;
    tracked.add(name);
    track(name, data);
  };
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

  // Copy email buttons: the label flips to its "done" text for a moment.
  const copyText = text => {
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove();
    };
    // The Clipboard API can still refuse (no focus, denied permission), so fall back instead of failing silently.
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(fallback);
    fallback();
    return Promise.resolve();
  };
  const copyButton = (btn, getText) => {
    let timer;
    btn.addEventListener('click', () => {
      copyText(getText()).finally(() => {
        btn.textContent = btn.dataset.done;
        clearTimeout(timer);
        timer = setTimeout(() => { btn.textContent = btn.dataset.label; }, 1800);
      });
    });
  };
  $$('[data-copy-email]').forEach(btn => copyButton(btn, () => EMAIL));

  // Journey wallet: one card open at a time, its article shown next to it.
  const slots = $$('.w-slot');
  const fitOpenSlot = animate => {
    const slot = $('.w-slot.is-open');
    if (!slot) return;
    if (!animate) slot.style.transition = 'none';
    slot.style.height = slot.firstElementChild.offsetHeight + 16 + 'px';
    if (!animate) {
      void slot.offsetHeight;
      slot.style.transition = '';
    }
  };
  const lanes = $$('.tl-lane');
  const articleOf = slot => $('#' + slot.firstElementChild.getAttribute('aria-controls'));
  const markLane = () => {
    const id = articleOf($('.w-slot.is-open')).id;
    lanes.forEach(l => l.setAttribute('aria-pressed', String(id === 'p-' + l.dataset.card)));
  };
  const openCard = (slot, animate) => {
    slots.forEach(s => {
      const on = s === slot;
      if (!animate) s.style.transition = 'none';
      s.classList.toggle('is-open', on);
      s.style.height = '';
      s.firstElementChild.setAttribute('aria-expanded', String(on));
      articleOf(s).hidden = !on;
    });
    if (slot.dataset.hash === 'nodly') document.dispatchEvent(new Event('nodly-open'));
    fitOpenSlot(animate);
    if (!animate) slots.forEach(s => { void s.offsetHeight; s.style.transition = ''; });
    markLane();
  };
  // Opens a card and brings it into view. On one column the article sits below the wallet, so the scroll
  // waits for the wallet to finish moving; someone arriving from a link lands on it at once instead.
  const showCard = (slot, target, instant) => {
    const narrow = window.innerWidth < 900;
    const to = target || (narrow ? articleOf(slot) : $('.journey-grid'));
    openCard(slot, !instant);
    if (instant) to.scrollIntoView({ behavior: 'instant', block: 'start' });
    else setTimeout(() => to.scrollIntoView({ behavior: 'smooth', block: 'start' }), narrow ? 460 : 60);
    return to;
  };
  slots.forEach(slot => slot.firstElementChild.addEventListener('click', () => {
    if (window.innerWidth < 900) showCard(slot);
    else openCard(slot, true);
  }));
  lanes.forEach(lane => lane.addEventListener('click', () => showCard(slots.find(s => articleOf(s).id === 'p-' + lane.dataset.card))));
  // dudko.me/#next, /#nodly and /#nodly-game open the right card, from outside and from links on the page.
  const goTo = (hash, instant) => {
    const target = hash.length > 1 && document.getElementById(hash.slice(1));
    const slot = slots.find(s => '#' + s.dataset.hash === hash) || (target && slots.find(s => articleOf(s).contains(target)));
    return slot ? showCard(slot, target, instant) : null;
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || !goTo(a.getAttribute('href'))) return;
    e.preventDefault();
    history.pushState(null, '', a.getAttribute('href'));
  });
  window.addEventListener('hashchange', () => goTo(location.hash));
  // On a slow connection the fonts arrive after that and push everything around, so someone coming from a link
  // is held on their card until the page settles or they do something.
  window.addEventListener('load', () => {
    const to = goTo(location.hash, true);
    if (!to || !('ResizeObserver' in window)) return;
    const hold = new ResizeObserver(() => to.scrollIntoView({ behavior: 'instant', block: 'start' }));
    const letGo = () => hold.disconnect();
    hold.observe(document.body);
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, letGo, { once: true, passive: true }));
    setTimeout(letGo, 6000);
  });
  markLane();
  let fitQueued = false;
  window.addEventListener('resize', () => {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(() => { fitQueued = false; fitOpenSlot(false); });
  }, { passive: true });
  fitOpenSlot(false);
  if (document.fonts) document.fonts.ready.then(() => fitOpenSlot(false));

  // Timeline: one lane per card on a shared scale of months. Dates live in the HTML (data-from / data-to,
  // both months included); a lane without data-to runs on to the current month, so the page never goes stale.
  const pageLang = document.documentElement.lang;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const inWarsaw = (lang, options) => new Intl.DateTimeFormat(lang, { timeZone: 'Europe/Warsaw', ...options });
  const warsawDate = when => inWarsaw('en-CA').format(new Date(when));
  const monthIndex = date => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  const monthName = index => {
    const d = new Date(Date.UTC(Math.floor(index / 12), index % 12, 1));
    const m = new Intl.DateTimeFormat(pageLang, { month: 'long', timeZone: 'UTC' }).format(d);
    return `${m.toLowerCase()} ${d.getUTCFullYear()}`;
  };
  const tl = $('#timeline');
  const range = $('#tl-range');
  const playBtn = $('#tl-play');
  const tlStart = monthIndex(tl.dataset.start);
  const tlNow = monthIndex(warsawDate(Date.now())) - tlStart;
  const months = tlNow + 4; // three months of future, for the bars that are still going
  const story = $$('#tl-story li').map(el => ({ el, at: monthIndex(el.dataset.at) - tlStart }));
  tl.style.setProperty('--n', months);
  tl.style.setProperty('--now', tlNow);
  range.max = tlNow;
  lanes.forEach(l => {
    const to = l.dataset.to ? monthIndex(l.dataset.to) - tlStart + 1 : tlNow + 1;
    l.style.setProperty('--from', monthIndex(l.dataset.from) - tlStart);
    l.style.setProperty('--to', to);
  });
  for (let m = 0; m <= tlNow; m += 1) {
    if ((tlStart + m) % 12) continue;
    const y = document.createElement('span');
    y.textContent = (tlStart + m) / 12;
    y.style.setProperty('--at', m);
    $('#tl-years').appendChild(y);
  }
  $('.tl-now').style.setProperty('--at', tlNow + 1);
  // Early in a year its label would run into "now" or the handwritten note, so it steps aside while they're there.
  const tidyYears = () => {
    const busy = [$('.tl-now'), ...(tl.matches('.touched, .playing') ? [] : [$('.tl-note')])].map(el => el.getBoundingClientRect());
    $$('#tl-years span:not(.tl-now)').forEach(y => {
      const r = y.getBoundingClientRect();
      y.style.visibility = busy.some(b => r.left < b.right + 6 && r.right > b.left - 6) ? 'hidden' : '';
    });
  };
  if (document.fonts) document.fonts.ready.then(() => tidyYears());
  window.addEventListener('resize', tidyYears, { passive: true });
  const tlEgg = $('.egg-tl');
  const eggAt = monthIndex(tlEgg.dataset.at) - tlStart;
  tlEgg.style.setProperty('--at', eggAt);
  let month = tlNow;
  const showMonth = m => {
    month = Math.max(0, Math.min(tlNow, m));
    tl.style.setProperty('--p', month + 1);
    range.value = month;
    const name = monthName(tlStart + month);
    const line = story.filter(s => s.at <= month).pop();
    $('#tl-month').textContent = name;
    story.forEach(s => s.el.classList.toggle('on', s === line));
    range.setAttribute('aria-valuetext', `${name}: ${line.el.lastChild.textContent}`);
    lanes.forEach(l => l.classList.toggle('done', Boolean(l.dataset.to) && month >= monthIndex(l.dataset.to) - tlStart));
    tl.classList.toggle('egg-near', Math.abs(month - eggAt) <= 1);
  };
  // Two speeds: a quick sweep the first time the timeline is seen, and "Play the story", which stops on every line.
  let playing;
  const playLabel = $('span:last-child', playBtn);
  const playText = playLabel.textContent;
  const stopPlaying = () => {
    clearTimeout(playing);
    playing = null;
    tl.classList.remove('playing');
    tidyYears();
    playLabel.textContent = playText;
    $('.ms', playBtn).textContent = 'play_arrow';
  };
  const playFrom = (m, reading) => {
    showMonth(m);
    if (month >= tlNow) { stopPlaying(); return; }
    playing = setTimeout(() => playFrom(m + 1, reading), reading && story.some(s => s.at === m) ? 2100 : 70);
  };
  playBtn.addEventListener('click', () => {
    if (playing) { stopPlaying(); return; }
    tl.classList.add('playing');
    playLabel.textContent = playBtn.dataset.stop;
    $('.ms', playBtn).textContent = 'stop';
    playFrom(0, true);
  });
  // Dragging follows the finger exactly and settles on the month when it lets go.
  const dragTo = e => {
    const box = $('.tl-chart').getBoundingClientRect();
    tl.style.setProperty('--p', Math.max(1, Math.min(tlNow + 1, (e.clientX - box.left) / box.width * months)));
  };
  range.addEventListener('pointerdown', e => { stopPlaying(); tl.classList.add('dragging', 'touched'); tidyYears(); dragTo(e); trackOnce('timeline-drag'); });
  range.addEventListener('pointermove', e => { if (tl.classList.contains('dragging')) dragTo(e); });
  ['pointerup', 'pointercancel', 'blur'].forEach(ev => range.addEventListener(ev, () => { tl.classList.remove('dragging'); showMonth(month); }));
  range.addEventListener('input', () => {
    stopPlaying();
    const p = tl.style.getPropertyValue('--p');
    showMonth(Number(range.value));
    if (tl.classList.contains('dragging')) tl.style.setProperty('--p', p);
    trackOnce('timeline-drag');
  });
  showMonth(tlNow);
  if (!calm && 'IntersectionObserver' in window && !location.hash) {
    const seen = new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting) return;
      seen.disconnect();
      tl.classList.add('playing');
      playFrom(0, false);
    }, { threshold: .55 });
    seen.observe(tl);
  }

  // The time in Warsaw, next to the city.
  const clock = inWarsaw(pageLang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const tick = () => { $('#warsaw-time').textContent = ` · ${clock.format(new Date())}`; };
  tick();
  setInterval(tick, 10000);

  // The new project: every tap opens the capsule on the next hint, and after the last one it starts over.
  const stage = $('#stage');
  const hints = $$('.hint', stage);
  const stageLabel = $('#stage-label');
  const idleLabel = stageLabel.textContent;
  let hint = 0;
  $('#cap').addEventListener('click', () => {
    hint = (hint + 1) % hints.length;
    hints.forEach((h, i) => h.classList.toggle('on', i === hint));
    stageLabel.textContent = hint ? stage.dataset.hint.replace('{n}', hint).replace('{total}', hints.length - 1) : idleLabel;
    // Snap shut first, so the next hint pops out of it again.
    stage.classList.remove('open');
    if (hint) setTimeout(() => stage.classList.add('open'), calm ? 0 : 140);
    if (hint && !tracked.has(`hint-${hint}`)) {
      tracked.add(`hint-${hint}`);
      track('hint', { n: hint });
    }
  });

  // 2 years of Nodly in 20 seconds. Building a feature always works and moves the calendar three months on;
  // selling finds an excuse three times and then gives in. Both endings are in the HTML.
  const game = $('#nodly-game');
  const list = key => game.dataset[key].split(' | ');
  const gameStart = monthIndex(game.dataset.start);
  const gameEnd = monthIndex(game.dataset.end);
  const say = $('#game-say');
  const ask = say.textContent;
  const sell = $('#game-sell');
  const sellText = sell.textContent;
  let gameMonth, features, excuses;
  // The backlog falls and piles up (pile.js). It loads when the Nodly card opens; until then, or if the
  // visitor prefers less motion, the tags just line up.
  const pileBox = $('#game-pile');
  let pile = null;
  const loadPile = () => {
    if (!pile) pile = calm ? Promise.resolve(null) : import('/pile.js').then(m => m.createPile(pileBox)).catch(() => null);
    return pile;
  };
  const withPile = fn => { if (pile) pile.then(p => { if (p) fn(p); }); };
  const gameOver = ending => {
    say.hidden = true;
    $(`#game-${ending}`).hidden = false;
    $('#game-build').hidden = sell.hidden = true;
    $('#game-again').hidden = false;
    $('#game-stamp').hidden = ending !== 'lost';
    game.classList.toggle('won', ending === 'won');
    if (ending === 'won') $('#game-traction').textContent = $('#game-traction').dataset.won;
    withPile(p => (ending === 'won' ? p.empty() : setTimeout(() => p.jolt(), 160)));
    track('nodly-game', { result: ending, features });
  };
  const resetGame = () => {
    gameMonth = gameStart;
    features = excuses = 0;
    game.classList.remove('won');
    withPile(p => p.clear());
    pileBox.replaceChildren();
    $('#game-month').textContent = monthName(gameMonth);
    $('#game-features').textContent = $('#game-traction').textContent = 0;
    say.textContent = ask;
    say.hidden = $('#game-build').hidden = sell.hidden = false;
    $('#game-lost').hidden = $('#game-won').hidden = $('#game-again').hidden = $('#game-stamp').hidden = true;
    sell.textContent = sellText;
    sell.style.transform = '';
  };
  $('#game-build').addEventListener('click', () => {
    trackOnce('nodly-game-start');
    const chip = document.createElement('span');
    chip.textContent = list('chips')[features % list('chips').length];
    loadPile().then(p => (p ? p.drop(chip) : pileBox.appendChild(chip)));
    say.textContent = list('after')[features % list('after').length];
    features += 1;
    gameMonth = Math.min(gameEnd, gameMonth + 3);
    $('#game-month').textContent = monthName(gameMonth);
    $('#game-features').textContent = features;
    sell.textContent = sellText;
    if (gameMonth === gameEnd) {
      $('.game-n').textContent = features;
      gameOver('lost');
    }
  });
  const dodge = () => {
    const [x, y] = [[-26, -12], [30, 8], [-8, 14]][excuses % 3];
    if (!calm) sell.style.transform = `translate(${x}px, ${y}px) rotate(${x > 0 ? 3 : -3}deg)`;
    sell.textContent = list('no')[excuses];
    excuses += 1;
    trackOnce('nodly-game-start');
  };
  // With a mouse the button runs before it's pressed; on touch and keyboard each press gets an excuse.
  sell.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && excuses < 3) dodge(); });
  sell.addEventListener('click', () => {
    if (excuses < 3) { dodge(); return; }
    $('.game-m').textContent = monthName(gameMonth);
    gameOver('won');
  });
  document.addEventListener('nodly-open', () => setTimeout(loadPile, 300), { once: true });
  $('#game-again').addEventListener('click', () => { resetGame(); $('#game-build').focus({ preventScroll: true }); });
  resetGame();

  // POST to the form API in src/worker.js. Anything but a 2xx counts as a failure, so callers can fall back.
  const postForm = (path, data) => fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...data, lang: document.documentElement.lang }),
  }).then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); });

  // Pitch form: Send posts the pitch to the API, which emails it to me. If that fails, the visitor
  // gets three ways to send it themselves: their email app, Gmail in the browser, or copying the text.
  const pitchForm = $('#pitch-form');
  const chips = $$('.chip', pitchForm);
  const pitchText = $('#pitch-text');
  const pitchContact = $('#pitch-contact');
  const sendBtn = $('.send', pitchForm);
  const pitchMessage = () => {
    const chip = chips.find(c => c.getAttribute('aria-pressed') === 'true') || chips[0];
    const contact = pitchContact.value.trim();
    return {
      type: chip.dataset.type,
      subject: `${$('#pitch-is').textContent.trim()} ${chip.textContent.trim()}`,
      body: pitchText.value.trim() + (contact ? `\n\n${pitchForm.dataset.contactLabel} ${contact}` : ''),
    };
  };
  const setFallbackLinks = () => {
    const { subject, body } = pitchMessage();
    $('#pitch-mailto').href = mailto(subject, body);
    $('#pitch-gmail').href = `https://mail.google.com/mail/?view=cm&fs=1&to=${EMAIL}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  chips.forEach(chip => chip.addEventListener('click', () => {
    chips.forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
    pitchText.placeholder = chip.dataset.ph;
  }));
  // A contact is required: without one I have no way to reply. No second Send while one is in flight.
  let pitchSending = false;
  const pitchReady = () => !pitchSending && pitchText.value.trim().length >= 3 && pitchContact.value.trim().length >= 3;
  // Also run on load and on back/forward: a browser that restores typed text fires no input event.
  const syncSend = () => { sendBtn.disabled = !pitchReady(); };
  pitchText.addEventListener('input', syncSend);
  pitchContact.addEventListener('input', syncSend);
  // Starting to type is the top of the pitch funnel: compare pitch-start with pitch-send.
  [pitchText, pitchContact].forEach(field => field.addEventListener('input', () => trackOnce('pitch-start', { type: pitchMessage().type })));
  window.addEventListener('pageshow', syncSend);
  syncSend();
  pitchForm.addEventListener('submit', e => {
    e.preventDefault();
    if (!pitchReady()) return;
    const { type } = pitchMessage();
    pitchSending = true;
    syncSend();
    postForm('/api/pitch', { type, text: pitchText.value.trim(), contact: pitchContact.value.trim(), website: $('.hp', pitchForm).value })
      .then(() => {
        track('pitch-send', { type, result: 'sent' });
        pitchText.value = '';
        $('#pitch-note').hidden = false;
        $('#pitch-fallback').hidden = true;
        pitchForm.hidden = true;
        $('#pitch-done').hidden = false;
      })
      .catch(() => {
        track('pitch-send', { type, result: 'failed' });
        setFallbackLinks();
        $('#pitch-note').hidden = true;
        $('#pitch-fallback').hidden = false;
      })
      .finally(() => { pitchSending = false; syncSend(); });
  });
  // The pitch can be edited after a failed Send, so the fallbacks read the form again when used.
  $$('#pitch-mailto, #pitch-gmail').forEach(a => a.addEventListener('click', setFallbackLinks));
  copyButton($('#pitch-copy'), () => {
    const { subject, body } = pitchMessage();
    return `${subject}\n\n${body}`;
  });
  $('#pitch-again').addEventListener('click', () => {
    $('#pitch-done').hidden = true;
    pitchForm.hidden = false;
    pitchText.focus();
  });

  // Testers for the new project: "I want to test it" needs a contact, "I know someone" also asks who.
  const testForm = $('#test-form');
  const testKinds = $$('.chip', testForm);
  const testWho = $('#test-who');
  const testContact = $('#test-contact');
  const testSend = $('.send', testForm);
  const testSendText = testSend.textContent;
  const refers = () => testKinds[1].getAttribute('aria-pressed') === 'true';
  let testSending = false;
  const testReady = () => !testSending && testContact.value.trim().length >= 3 && (!refers() || testWho.value.trim().length >= 2);
  const syncTest = () => { testSend.disabled = !testReady(); };
  testKinds.forEach(kind => kind.addEventListener('click', () => {
    testKinds.forEach(k => k.setAttribute('aria-pressed', String(k === kind)));
    testWho.hidden = !refers();
    testSend.textContent = refers() ? testSend.dataset.refer : testSendText;
    $('#test-note').hidden = refers();
    $('#test-note-refer').hidden = !refers();
    $('#test-fail').hidden = true;
    (refers() ? testWho : testContact).focus({ preventScroll: true });
    syncTest();
  }));
  [testWho, testContact].forEach(field => field.addEventListener('input', () => { syncTest(); trackOnce('test-start'); }));
  window.addEventListener('pageshow', syncTest);
  syncTest();
  testForm.addEventListener('submit', e => {
    e.preventDefault();
    if (!testReady()) return;
    const kind = refers() ? 'refer' : 'test';
    testSending = true;
    syncTest();
    postForm('/api/test', { kind, who: refers() ? testWho.value.trim() : '', contact: testContact.value.trim(), website: $('.hp', testForm).value })
      .then(() => {
        track('test-send', { kind, result: 'sent' });
        testForm.hidden = true;
        $(kind === 'refer' ? '#test-done-refer' : '#test-done').hidden = false;
      })
      .catch(() => {
        track('test-send', { kind, result: 'failed' });
        const subject = kind === 'refer' ? testForm.dataset.subjectRefer : testForm.dataset.subject;
        $('#test-mailto').href = mailto(subject, [testWho.value.trim(), testContact.value.trim()].filter(Boolean).join('\n\n'));
        $('#test-note').hidden = $('#test-note-refer').hidden = true;
        $('#test-fail').hidden = false;
      })
      .finally(() => { testSending = false; syncTest(); });
  });

  // Fuckup log: accordion rows, first three shown until "Show all".
  $$('.fail-btn').forEach(btn => btn.addEventListener('click', () => {
    const lesson = $('#' + btn.getAttribute('aria-controls'));
    const open = lesson.hidden;
    $$('.fail-btn').forEach(b => {
      b.setAttribute('aria-expanded', 'false');
      $('#' + b.getAttribute('aria-controls')).hidden = true;
    });
    lesson.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) track('fail-open', { n: btn.getAttribute('aria-controls').replace('fl-', '') });
  }));
  const failsToggle = $('#fails-toggle');
  failsToggle.addEventListener('click', () => {
    const showAll = failsToggle.getAttribute('aria-expanded') !== 'true';
    $$('[data-extra]').forEach(row => { row.hidden = !showAll; });
    failsToggle.setAttribute('aria-expanded', String(showAll));
    failsToggle.textContent = showAll ? failsToggle.dataset.less : failsToggle.dataset.more;
    if (showAll) track('fails-show-all');
  });

  // My people: a pile of prints. Drag or tap the top one and it goes to the back; arrow keys work too.
  const carousel = $('#carousel');
  const photos = $$('.life-photo', carousel);
  const dots = $$('#photo-dots span');
  let order = photos.map((_, i) => i);
  const stackPhotos = () => {
    order.forEach((i, depth) => photos[i].style.setProperty('--depth', depth));
    dots.forEach((d, i) => d.classList.toggle('on', i === order[0]));
    $('#photo-pos').textContent = `${order[0] + 1} / ${photos.length}`;
  };
  const moveTo = (photo, x, y) => {
    photo.style.setProperty('--x', `${x}px`);
    photo.style.setProperty('--y', `${y}px`);
    photo.style.setProperty('--turn', `${x / 14}deg`);
  };
  // Off to the side first, then in again underneath the others.
  const flick = side => {
    const photo = photos[order[0]];
    moveTo(photo, side * photo.offsetWidth * 1.05, -14);
    trackOnce('carousel-swipe');
    setTimeout(() => {
      order = [...order.slice(1), order[0]];
      stackPhotos();
      moveTo(photo, 0, 0);
    }, calm ? 0 : 210);
  };
  const flickBack = () => {
    order = [order[order.length - 1], ...order.slice(0, -1)];
    stackPhotos();
  };
  let photoDrag = null;
  carousel.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('.egg')) return;
    photoDrag = { x: e.clientX, y: e.clientY, dx: 0, photo: photos[order[0]] };
    photoDrag.photo.classList.add('dragging');
    carousel.setPointerCapture(e.pointerId);
  });
  carousel.addEventListener('pointermove', e => {
    if (!photoDrag) return;
    photoDrag.dx = e.clientX - photoDrag.x;
    moveTo(photoDrag.photo, photoDrag.dx, (e.clientY - photoDrag.y) * .4);
  });
  const dropPhoto = cancelled => {
    if (!photoDrag) return;
    const { dx, photo } = photoDrag;
    photoDrag = null;
    photo.classList.remove('dragging');
    if (!cancelled && (Math.abs(dx) > 56 || Math.abs(dx) < 4)) flick(dx < 0 ? -1 : 1);
    else moveTo(photo, 0, 0);
  };
  carousel.addEventListener('pointerup', () => dropPhoto(false));
  carousel.addEventListener('pointercancel', () => dropPhoto(true));
  carousel.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || (e.target === carousel && (e.key === 'Enter' || e.key === ' '))) flick(1);
    else if (e.key === 'ArrowLeft') flickBack();
    else return;
    e.preventDefault();
  });
  carousel.classList.add('stacked');
  stackPhotos();

  // Hidden capsules: found ones are remembered in this browser only. All five earn a coffee invitation,
  // which opens the pitch form with "a coffee" picked.
  const eggs = $$('.egg');
  const eggsNote = $('#eggs');
  const EGGS_KEY = 'md-eggs';
  let foundEggs = [];
  try { foundEggs = (localStorage.getItem(EGGS_KEY) || '').split(',').filter(Boolean); } catch (e) {}
  eggs.forEach(egg => { egg.hidden = foundEggs.includes(egg.dataset.egg); });
  let eggsTimer;
  eggs.forEach(egg => egg.addEventListener('click', e => {
    e.stopPropagation();
    if (foundEggs.includes(egg.dataset.egg)) return;
    foundEggs.push(egg.dataset.egg);
    try { localStorage.setItem(EGGS_KEY, foundEggs.join(',')); } catch (err) {}
    egg.classList.add('found');
    setTimeout(() => { egg.hidden = true; }, 400);
    const all = foundEggs.length === eggs.length;
    $('#eggs-text').textContent = (all ? eggsNote.dataset.all : eggsNote.dataset.more).replace('{n}', foundEggs.length).replace('{total}', eggs.length);
    $('#eggs-go').hidden = !all;
    eggsNote.hidden = false;
    clearTimeout(eggsTimer);
    eggsTimer = setTimeout(() => { eggsNote.hidden = true; }, all ? 15000 : 3200);
    track('egg-found', { n: foundEggs.length });
  }));
  $('#eggs-go').addEventListener('click', () => {
    chips.find(c => c.dataset.type === 'coffee').click();
    eggsNote.hidden = true;
    setTimeout(() => pitchText.focus({ preventScroll: true }), 700);
  });

  // Fuckup clicker: the visitor's own count, kept in their browser only.
  const clkCount = $('#clk-count');
  const CLK_KEY = 'md-clicks';
  let clicks = 0;
  try { clicks = parseInt(localStorage.getItem(CLK_KEY), 10) || 0; } catch (e) {}
  clkCount.textContent = clicks;
  $('#clk-btn').addEventListener('click', () => {
    clicks += 1;
    clkCount.textContent = clicks;
    try { localStorage.setItem(CLK_KEY, String(clicks)); } catch (e) {}
    trackOnce('clicker-tap');
  });

  // Follow: no newsletter service yet. The form emails me the address and the picked topics and
  // I add people by hand; if that fails, the visitor gets a prefilled email link instead.
  const switches = $$('.switch');
  const followForm = $('#follow-form');
  const followEmail = $('#follow-email');
  const followBtn = $('.follow-btn', followForm);
  const pickedTopics = () => switches.filter(s => s.getAttribute('aria-checked') === 'true');
  // Same check as the API, so a typo is caught here rather than coming back as a failed send.
  let followSending = false;
  const followReady = () => !followSending && pickedTopics().length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(followEmail.value.trim());
  const syncFollow = () => { followBtn.disabled = !followReady(); };
  switches.forEach(s => s.addEventListener('click', () => {
    s.setAttribute('aria-checked', String(s.getAttribute('aria-checked') !== 'true'));
    syncFollow();
  }));
  followEmail.addEventListener('input', syncFollow);
  followEmail.addEventListener('input', () => trackOnce('follow-start'));
  window.addEventListener('pageshow', syncFollow);
  syncFollow();
  followForm.addEventListener('submit', e => {
    e.preventDefault();
    if (!followReady()) return;
    const picked = pickedTopics();
    const ids = picked.map(s => s.dataset.id).join(',');
    followSending = true;
    syncFollow();
    postForm('/api/follow', { email: followEmail.value.trim(), topics: picked.map(s => s.dataset.id), website: $('.hp', followForm).value })
      .then(() => {
        track('follow-email', { topics: ids, result: 'sent' });
        followForm.hidden = true;
        $('#follow-done').hidden = false;
      })
      .catch(() => {
        track('follow-email', { topics: ids, result: 'failed' });
        const topics = picked.map(s => s.dataset.topic).join(', ');
        $('#follow-mailto').href = mailto(followForm.dataset.subject.replace('{topics}', topics), followForm.dataset.body.replace('{topics}', topics));
        $('#follow-fail').hidden = false;
      })
      .finally(() => { followSending = false; syncFollow(); });
  });

  // Things I shipped: the tags drop into the box when it comes into view, then they can be grabbed, thrown,
  // shaken and tapped. A tap (not the end of a throw) swaps the headline for that thing's story.
  const shelfBox = $('#shelf-box');
  const things = $$('.thing', shelfBox);
  const shelfLink = $('#shelf-link');
  let grabbedAt = [0, 0];
  shelfBox.addEventListener('pointerdown', e => { grabbedAt = [e.clientX, e.clientY]; });
  things.forEach(thing => {
    thing.setAttribute('aria-pressed', 'false');
    thing.addEventListener('click', e => {
      // e.detail is 0 when the click came from the keyboard.
      if (e.detail && Math.hypot(e.clientX - grabbedAt[0], e.clientY - grabbedAt[1]) > 6) { trackOnce('shelf-throw'); return; }
      things.forEach(other => other.setAttribute('aria-pressed', String(other === thing)));
      $('#shelf-title').textContent = thing.textContent;
      $('#shelf-story').textContent = thing.dataset.story;
      const { link = '', linkText = '' } = thing.dataset;
      shelfLink.hidden = !link;
      shelfLink.textContent = linkText;
      shelfLink.href = link || '#';
      shelfLink.target = link.startsWith('#') ? '' : '_blank';
      shelfLink.rel = 'noopener';
      track('shelf-pick', { item: things.indexOf(thing) + 1 });
    });
  });
  let shelfPile = null;
  const fillShelf = () => import('/pile.js').then(m => {
    shelfPile = m.createPile(shelfBox);
    shelfBox.classList.remove('waiting');
    things.forEach(thing => thing.remove());
    things.forEach((thing, i) => setTimeout(() => shelfPile.drop(thing), i * 130));
  }).catch(() => shelfBox.classList.remove('waiting'));
  $('#shelf-shake').hidden = calm;
  $('#shelf-shake').addEventListener('click', () => { if (shelfPile) shelfPile.jolt(2.1); });
  if (!calm && 'IntersectionObserver' in window) {
    shelfBox.classList.add('waiting');
    const near = new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting) return;
      near.disconnect();
      fillShelf();
    }, { threshold: .35 });
    near.observe(shelfBox);
  }

  // Dock: highlight the section in the middle of the viewport. Reaching a section for the
  // first time also counts as a section-view, which shows how far down people read.
  const dockLinks = $$('.dock a');
  const sectionsSeen = new Set(['me']);
  const setActive = id => {
    dockLinks.forEach(a => a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + id)));
    if (sectionsSeen.has(id)) return;
    sectionsSeen.add(id);
    track('section-view', { section: id });
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) setActive(entry.target.id);
    }), { rootMargin: '-45% 0px -50% 0px' });
    dockLinks.forEach(a => { const el = $(a.getAttribute('href')); if (el) io.observe(el); });
  }
  // Contact is shorter than the viewport, so its middle never reaches the band above; the page bottom counts as Contact.
  window.addEventListener('scroll', () => {
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) setActive('contact');
  }, { passive: true });
})();

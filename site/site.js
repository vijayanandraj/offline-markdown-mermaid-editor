/* Fits the top of the page to the visitor, then plays the videos and lists their steps. Without this script the page still works: the list links to the video files. */
(function () {
  'use strict';
  /* "I'm a…": changes the headline, the words, and the page on show. Each answer has its own address, such as #teachers, so a link can open on it. */
  const who = [...document.querySelectorAll('[data-who]')], what = document.getElementById('what');
  function answer(id, { quiet = false } = {}) {
    const picked = who.find(button => button.dataset.who === id); id = picked ? id : '';
    for (const button of who) button.setAttribute('aria-pressed', String(button === picked));
    what.textContent = picked ? picked.dataset.what : 'writing'; document.getElementById('needs').textContent = picked ? 'need' : 'needs';
    document.getElementById('iam').textContent = !picked ? 'I’m a…' : /^[aeiou]/.test(picked.textContent) ? 'I’m an' : 'I’m a';
    for (const words of document.querySelectorAll('[data-for]')) words.hidden = words.dataset.for !== id;
    for (const page of document.querySelectorAll('[data-page]')) page.hidden = page.dataset.page !== (id || 'teachers');
    if (!quiet) for (const part of [what, document.querySelector('[data-for]:not([hidden])')]) { part.classList.remove('changed'); void part.offsetWidth; part.classList.add('changed'); }
  }
  for (const button of who) button.addEventListener('click', () => {
    const id = button.getAttribute('aria-pressed') === 'true' ? '' : button.dataset.who; answer(id); history.replaceState(null, '', id ? '#' + id : location.pathname + location.search);
  });
  const asked = () => who.some(button => '#' + button.dataset.who === location.hash);
  if (asked()) answer(location.hash.slice(1), { quiet:true });
  addEventListener('hashchange', () => { if (asked()) answer(location.hash.slice(1)); });
  /* Fetches the other pages once someone reaches for the question, so that they are there when it is answered. */
  document.getElementById('who').addEventListener('pointerenter', () => { for (const page of document.querySelectorAll('[data-page]')) page.loading = 'eager'; }, { once:true });

  /* Each video's length in seconds, and when each step starts. */
  const VIDEOS = {
    start:{ seconds:40.3, steps:[[2.4, 'Click any text and write'], [7.1, 'Select words to make them bold'], [14.3, 'Press / to see everything you can insert'], [18.8, 'Press buttons to build a formula'], [24.3, 'Molecules, tables, and diagrams work the same way'], [33.9, 'It saves on your device as you go']] },
    formulas:{ seconds:35.6, steps:[[2.4, 'Choose Formula'], [4.6, 'Type, and press buttons for the shapes'], [10.3, 'Tab moves to the next part'], [14.5, 'Click a formula on the page to change it'], [19.1, 'Physics has its own buttons, units, and constants'], [26.3, 'So does chemistry']] },
    molecules:{ seconds:28.6, steps:[[2.4, 'Choose Molecule'], [4.7, 'Drag a ring onto the page'], [8, 'Press the round + to add a bond'], [10.8, 'Add another, then press O to make it oxygen'], [13.8, 'Click a bond, then press 2 to make it double'], [16.7, 'Or drop a whole group onto an atom'], [20.5, 'The formula and mass are worked out for you']] },
    tables:{ seconds:27.1, steps:[[2.4, 'Choose Table'], [4.4, 'Type, and press Tab for the next cell'], [10.2, 'Paste cells straight from Excel or Google Sheets'], [12.6, 'Click a column, then sort by it'], [16.9, 'Line up the numbers'], [20.6, 'Click the table whenever you need to change it']] },
    diagrams:{ seconds:35.4, steps:[[2.4, 'Open Diagrams and choose a kind'], [6.2, 'Double-click a box to rename it'], [19.1, 'Drop a shape on an arrow to put it in between'], [25.3, 'Everything moves to make room'], [27.2, 'Pick a colour']] },
    exams:{ seconds:34.9, steps:[[2.4, 'Start from a template under Documents'], [7.4, 'Click a question to change it'], [11, 'Set its marks. The total adds itself up'], [16.5, 'Drag the working space to the size you need'], [22.7, 'Add questions; the numbers look after themselves']] },
    share:{ seconds:26.4, steps:[[2.4, 'Export has everything for sharing'], [4.7, 'Word keeps equations you can edit there'], [7.3, 'Print, or save as a PDF'], [9.8, 'A read-only link holds the document inside it'], [14.1, 'Or keep it as an ordinary Markdown file'], [18.6, 'Everything you write is kept under Documents']] }
  };
  const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const player = document.getElementById('player'), list = document.getElementById('playlist'), steps = document.getElementById('steps');
  let current = 'start';

  /* Someone who has written here before goes back to their documents rather than being sold the editor. */
  try { if (JSON.parse(localStorage.getItem('offline-markdown-editor-library-v1') || '[]').length) for (const link of document.querySelectorAll('[data-open]')) link.textContent = 'Continue writing'; } catch (_) { /* storage is off */ }

  function showSteps() {
    steps.replaceChildren(...VIDEOS[current].steps.map(([at, text]) => {
      const item = document.createElement('li'), button = document.createElement('button'), time = document.createElement('time'); button.type = 'button'; time.textContent = clock(at); button.append(time, text);
      button.addEventListener('click', () => seek(at)); item.append(button); return item;
    }));
  }
  function seek(at) {
    const go = () => { player.currentTime = at; player.play().catch(() => {}); };
    if (player.readyState >= 1) go(); else { player.addEventListener('loadedmetadata', go, { once:true }); player.preload = 'auto'; player.load(); }
  }
  function choose(link) {
    current = link.dataset.video; const name = link.querySelector('b').firstChild.textContent;
    for (const other of list.querySelectorAll('a')) other === link ? other.setAttribute('aria-current', 'true') : other.removeAttribute('aria-current');
    document.getElementById('nowTitle').textContent = name; player.poster = `media/${current}.jpg`; player.setAttribute('aria-label', `Video: ${name}`); player.src = link.href; showSteps(); player.play().catch(() => {});
    if (player.getBoundingClientRect().top < 0 || player.getBoundingClientRect().bottom > innerHeight) player.scrollIntoView({ block:'center' });
  }
  list.addEventListener('click', event => { const link = event.target.closest('a[data-video]'); if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return; event.preventDefault(); choose(link); });
  player.addEventListener('timeupdate', () => { const at = VIDEOS[current].steps.findLastIndex(([start]) => player.currentTime >= start - .2); [...steps.querySelectorAll('button')].forEach((button, i) => i === at ? button.setAttribute('aria-current', 'step') : button.removeAttribute('aria-current')); });
  /* A large play button over the video, until it is first played. */
  {
    const video = player, stage = document.createElement('div'), button = document.createElement('button'); stage.className = 'stage'; button.className = 'play'; button.type = 'button'; button.setAttribute('aria-label', 'Play the video');
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 3v18l15-9z"/></svg>'; video.before(stage); stage.append(video, button);
    button.addEventListener('click', () => { video.play().catch(() => {}); video.focus({ preventScroll:true }); }); video.addEventListener('play', () => { button.hidden = true; });
  }
  for (const link of list.querySelectorAll('a')) { const time = document.createElement('i'); time.textContent = clock(VIDEOS[link.dataset.video].seconds); link.querySelector('b').append(' ', time); }
  showSteps();
})();

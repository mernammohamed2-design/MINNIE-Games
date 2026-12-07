'use strict';
/* Minnie Game, front end.
   NOTE: this file contains NO answers and NO scoring logic. Scoring happens on the server (/api/submit). */
(function () {
  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The 6 official Arabic questions.
  const QUESTIONS = [
    'minnie design بدات امتي ?',
    'قول اكتر من ٥ حاجات minnie مميزه بيها؟',
    'إيه أكتر منتج الناس بتطلبه؟',
    'Birthday packaging عباره عن ايه ؟',
    'إيه أول مناسبة عملت Minnie ليها تصميم؟',
    'إيه الكونسبت وراء اسم MINNIE DESIGN ؟',
  ];
  const TOTAL = QUESTIONS.length;

  // ------------------------------------------------------------------ state
  const KEY = 'minnieGameV1';
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12) + '0000');
  let state = load() || fresh();
  function fresh() {
    return { submissionId: uid(), startedAt: Date.now(), name: '', instagram: '', phone: '', opt: ['', ''], answers: Array(TOTAL).fill(''), step: 'welcome', qi: 0, result: null };
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (!s) return null;
      // A finished game (result received) never comes back: refreshing starts again from the first page.
      if (s.result || s.step === 'results' || s.step === 'thanks') { localStorage.removeItem(KEY); return null; }
      if (!Array.isArray(s.answers)) s.answers = [];
      while (s.answers.length < TOTAL) s.answers.push('');
      s.answers = s.answers.slice(0, TOTAL);
      if (!Array.isArray(s.opt)) s.opt = ['', ''];
      return s;
    } catch (e) { return null; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } }

  // ------------------------------------------------------------ decorations
  (function decorate() {
    const lights = $('lights');
    const colors = ['#ff3b6b', '#ffd45e', '#fff', '#ff8fb1', '#ffb03b'];
    const n = Math.min(26, Math.ceil(window.innerWidth / 34));
    for (let i = 0; i < n; i++) {
      const b = document.createElement('i');
      const c = colors[i % colors.length];
      b.style.background = c; b.style.color = c; b.style.animationDelay = (i % 5) * 0.35 + 's';
      lights.appendChild(b);
    }
    if (reduceMotion) return;
    const snow = $('snow');
    const chars = ['❄', '❅', '❆', '✦', '❄'];
    const count = window.innerWidth < 600 ? 22 : 38;
    for (let i = 0; i < count; i++) {
      const f = document.createElement('span');
      f.className = 'flake';
      f.textContent = chars[i % chars.length];
      f.style.left = Math.random() * 100 + '%';
      f.style.fontSize = 10 + Math.random() * 18 + 'px';
      f.style.opacity = 0.5 + Math.random() * 0.5;
      f.style.animationDuration = 9 + Math.random() * 10 + 's';
      f.style.animationDelay = -Math.random() * 16 + 's';
      f.style.setProperty('--dx', Math.random() * 80 - 40 + 'px');
      snow.appendChild(f);
    }
  })();

  // -------------------------------------------------------------- music
  const music = (function () {
    const btn = $('musicBtn');
    let mode = null; // 'file' | 'synth'
    let audio = null, ctx = null, master = null, timer = null;
    let playing = false;
    let userMuted = localStorage.getItem('minnieMusic') === 'off';

    function ui() {
      btn.classList.toggle('on', playing);
      btn.setAttribute('aria-pressed', String(playing));
      $('musicIcon').textContent = playing ? '🔊' : '🔇';
      $('musicLabel').textContent = playing ? 'MUSIC ON' : 'MUSIC OFF';
    }

    async function detect() {
      if (mode) return mode;
      try {
        const r = await fetch('assets/music.mp3', { method: 'HEAD', cache: 'no-store' });
        const type = r.headers.get('content-type') || '';
        mode = r.ok && !type.includes('text/html') ? 'file' : 'synth';
      } catch (e) { mode = 'synth'; }
      return mode;
    }

    // Soft music-box "Jingle Bells" (public domain) used only if assets/music.mp3 is missing.
    const N = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0 };
    const line1 = [['E', 1], ['E', 1], ['E', 2], ['E', 1], ['E', 1], ['E', 2], ['E', 1], ['G', 1], ['C', 1.5], ['D', 0.5], ['E', 4]];
    const line2 = [['F', 1], ['F', 1], ['F', 1.5], ['F', 0.5], ['F', 1], ['E', 1], ['E', 1], ['E', 0.5], ['E', 0.5], ['E', 1], ['D', 1], ['D', 1], ['E', 1], ['D', 2], ['G', 2]];
    const line3 = [['F', 1], ['F', 1], ['F', 1], ['F', 1], ['F', 1], ['E', 1], ['E', 1], ['E', 0.5], ['E', 0.5], ['G', 1], ['G', 1], ['F', 1], ['D', 1], ['C', 4]];
    const song = [].concat(line1, line2, line1, line3);

    function ring(t, freq, dur) {
      [[1, 0.5], [2, 0.18], [3.01, 0.07]].forEach(([mult, vol], i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = freq * mult;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + dur + 0.05);
      });
    }
    function scheduleLoop() {
      const beat = 0.52;
      let t = ctx.currentTime + 0.1;
      song.forEach(([n, b]) => { ring(t, N[n], Math.max(0.5, b * beat * 1.6)); t += b * beat; });
      timer = setTimeout(scheduleLoop, (t - ctx.currentTime + 1.2) * 1000);
    }

    async function start() {
      if (playing) return true;
      await detect();
      try {
        if (mode === 'file') {
          if (!audio) { audio = new Audio('assets/music.mp3'); audio.loop = true; audio.volume = 0.35; }
          await audio.play();
        } else {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return false;
          if (!ctx) { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.16; master.connect(ctx.destination); }
          await ctx.resume();
          if (ctx.state !== 'running') return false;
          clearTimeout(timer); scheduleLoop();
        }
        playing = true; ui(); return true;
      } catch (e) { playing = false; ui(); return false; } // autoplay blocked: wait for a tap
    }
    function stop() {
      if (mode === 'file' && audio) audio.pause();
      if (mode === 'synth' && ctx) { clearTimeout(timer); ctx.suspend(); }
      playing = false; ui();
    }

    btn.addEventListener('click', async () => {
      if (playing) { userMuted = true; localStorage.setItem('minnieMusic', 'off'); stop(); }
      else { userMuted = false; localStorage.removeItem('minnieMusic'); await start(); }
    });
    // Autoplay is usually blocked; the first tap anywhere starts the music (unless the visitor muted it).
    const firstTap = (e) => {
      if (e.target.closest && e.target.closest('#musicBtn')) return;
      if (!userMuted && !playing) start();
      if (playing || userMuted) document.removeEventListener('pointerdown', firstTap, true);
    };
    document.addEventListener('pointerdown', firstTap, true);
    ui();
    if (!userMuted) start();
    return { start, get muted() { return userMuted; } };
  })();

  // ---------------------------------------------------------- navigation
  const screens = ['welcome', 'info', 'optional', 'quiz', 'ready', 'results', 'thanks'];
  function show(id) {
    screens.forEach((s) => $(s).classList.toggle('active', s === id));
    state.step = id; save();
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    if (id === 'thanks') startHearts();
  }

  // ------------------------------------------------------------ welcome
  $('playBtn').addEventListener('click', () => { music.start(); show('info'); });

  // --------------------------------------------------------- info form
  const IG = /^[A-Za-z0-9._]{1,30}$/;
  function cleanInsta(v) {
    return v.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@+/, '');
  }
  function setErr(inputId, errId, msg) {
    $(errId).textContent = msg || '';
    $(inputId).classList.toggle('invalid', !!msg);
    $(inputId).setAttribute('aria-invalid', msg ? 'true' : 'false');
  }
  $('fName').value = state.name; $('fInsta').value = state.instagram; $('fPhone').value = state.phone;
  $('opt1').value = state.opt[0]; $('opt2').value = state.opt[1];

  $('infoForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('fName').value.trim().replace(/\s+/g, ' ');
    const insta = cleanInsta($('fInsta').value);
    const phone = $('fPhone').value.trim();
    let bad = null;
    setErr('fName', 'eName', name.length < 2 ? 'Please enter your full name.' : '');
    if (name.length < 2) bad = bad || 'fName';
    setErr('fInsta', 'eInsta', !insta ? 'Please enter your Instagram username.' : !IG.test(insta) ? 'Use letters, numbers, dots or underscores only.' : '');
    if (!insta || !IG.test(insta)) bad = bad || 'fInsta';
    const phoneBad = phone && !/^[+\d\s()\-.]{5,25}$/.test(phone);
    setErr('fPhone', 'ePhone', phoneBad ? 'Please enter a valid phone number or leave it empty.' : '');
    if (phoneBad) bad = bad || 'fPhone';
    if (bad) { $(bad).focus(); return; }
    state.name = name; state.instagram = insta; state.phone = phone;
    show('optional');
  });

  // ------------------------------------------------- optional questions
  $('optContinue').addEventListener('click', () => {
    state.opt = [$('opt1').value.trim(), $('opt2').value.trim()];
    state.qi = 0; renderQ(); show('quiz');
  });

  // --------------------------------------------------- official quiz
  function renderQ() {
    const i = state.qi;
    $('qCount').textContent = `Question ${i + 1} of ${TOTAL}`;
    $('qPct').textContent = `${i + 1}/${TOTAL}`;
    $('progressFill').style.width = ((i + 1) / TOTAL) * 100 + '%';
    $('progress').setAttribute('aria-valuenow', String(i + 1));
    $('qText').textContent = QUESTIONS[i];
    $('qAnswer').value = state.answers[i] || '';
    $('qNext').textContent = i === TOTAL - 1 ? 'FINISH' : 'NEXT';
    const card = $('quiz').querySelector('.card');
    card.style.animation = 'none'; void card.offsetWidth; card.style.animation = 'in .45s cubic-bezier(.2,.8,.2,1) both';
    setTimeout(() => $('qAnswer').focus({ preventScroll: true }), 350);
  }
  function stash() { state.answers[state.qi] = $('qAnswer').value.trim(); save(); }
  $('qNext').addEventListener('click', () => {
    stash();
    if (state.qi < TOTAL - 1) { state.qi++; renderQ(); save(); } else { show('ready'); }
  });
  $('qBack').addEventListener('click', () => {
    stash();
    if (state.qi > 0) { state.qi--; renderQ(); save(); } else { show('optional'); }
  });

  // -------------------------------------------------------- submission
  let sending = false;
  async function submit() {
    if (sending) return; // blocks double taps
    sending = true;
    $('resultsBtn').disabled = true;
    $('sendError').hidden = true;
    $('sending').hidden = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          submissionId: state.submissionId,
          startedAt: state.startedAt,
          name: state.name, instagram: state.instagram, phone: state.phone,
          optional: state.opt, answers: state.answers,
          website: $('hpField').value, // honeypot
        }),
      });
      let data = null;
      try { data = await res.json(); } catch (e) { /* non-JSON */ }
      if (res.ok && data && data.ok) {
        state.result = { score: data.score, winner: !!data.winner };
        save();
        renderResults(); show('results');
        if (state.result.winner) fireConfetti();
        return;
      }
      throw new Error((data && data.error) || 'Something went wrong while sending your answers.');
    } catch (err) {
      const msg = err.name === 'AbortError'
        ? 'The connection timed out. Your answers are safe on this device, please try again.'
        : err instanceof TypeError
          ? 'We could not reach the server. Please check your internet connection and try again. Your answers are safe on this device.'
          : err.message;
      const box = $('sendError');
      box.textContent = msg;
      box.hidden = false;
      $('resultsBtn').textContent = 'TRY AGAIN';
    } finally {
      clearTimeout(timer);
      $('sending').hidden = true;
      $('resultsBtn').disabled = false;
      sending = false;
    }
  }
  $('resultsBtn').addEventListener('click', submit);

  // ----------------------------------------------------------- results
  function renderResults() {
    const { score, winner } = state.result;
    const p = $('resultPortrait');
    $('scoreBadge').textContent = `YOUR SCORE: ${score}/${TOTAL}`;
    const T = (a, b, c, d, e) => {
      $('moodBubble').textContent = a; $('resTitle').textContent = b; $('resSub').textContent = c;
      $('resText1').textContent = d; $('resText2').textContent = e;
    };
    if (winner) {
      p.dataset.mood = 'win';
      T('🎉', 'OMG! YOU DID IT! 🎉', 'CONGRATULATIONS!', 'You got all ' + TOTAL + ' answers right!', 'We’ll contact you soon! Keep an eye on your messages.');
    } else {
      p.dataset.mood = 's' + score;
      const bubble = { 5: '😊', 4: '🙂', 3: '😕', 2: '😢', 1: '🥺', 0: '😭' }[score];
      const thanks = score === 0
        ? 'Thank you for playing and supporting Minnie Design!'
        : 'Thank you so much for your interest in Minnie Design!';
      T(bubble, 'GOOD LUCK NEXT TIME! 💗', '', thanks, 'But Minnie will personally review your answers. If the evaluation was incorrect, we will contact you!');
    }
    $('resSub').hidden = !$('resSub').textContent;
  }
  $('okBtn').addEventListener('click', () => show('thanks'));

  // ---------------------------------------------------------- confetti
  function fireConfetti() {
    if (reduceMotion) return;
    const cv = $('confetti'), c = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const resize = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize();
    const cols = ['#ff5c8a', '#d6213f', '#ffd45e', '#ffffff', '#ff8fb1', '#f6dc8c'];
    const parts = [];
    const burst = (n) => {
      for (let i = 0; i < n; i++) {
        parts.push({
          x: Math.random() * innerWidth, y: -20 - Math.random() * 200,
          vx: Math.random() * 4 - 2, vy: 2 + Math.random() * 4,
          s: 6 + Math.random() * 8, r: Math.random() * 6, vr: Math.random() * 0.3 - 0.15,
          c: cols[(Math.random() * cols.length) | 0], heart: Math.random() < 0.25,
        });
      }
    };
    burst(140);
    const t1 = setTimeout(() => burst(100), 1800), t2 = setTimeout(() => burst(100), 3800);
    const end = performance.now() + 9000;
    (function frame(now) {
      c.clearRect(0, 0, innerWidth, innerHeight);
      parts.forEach((p) => {
        p.x += p.vx + Math.sin(p.y / 40); p.y += p.vy; p.r += p.vr; p.vy += 0.015;
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.c;
        if (p.heart) { c.font = p.s * 2 + 'px serif'; c.fillText('♥', 0, 0); } else c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        c.restore();
      });
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].y > innerHeight + 30) parts.splice(i, 1);
      if (now < end || parts.length) requestAnimationFrame(frame);
      else { c.clearRect(0, 0, innerWidth, innerHeight); clearTimeout(t1); clearTimeout(t2); }
    })(performance.now());
  }

  // ------------------------------------------------------------ hearts
  let heartsStarted = false;
  function startHearts() {
    if (heartsStarted || reduceMotion) return;
    heartsStarted = true;
    const wrap = $('hearts');
    const icons = ['💗', '💕', '💖', '✨', '🎀', '❤️'];
    for (let i = 0; i < 28; i++) {
      const h = document.createElement('span');
      h.textContent = icons[i % icons.length];
      h.style.left = Math.random() * 100 + '%';
      h.style.fontSize = 14 + Math.random() * 22 + 'px';
      h.style.animationDuration = 7 + Math.random() * 7 + 's';
      h.style.animationDelay = -Math.random() * 10 + 's';
      h.style.setProperty('--dx', Math.random() * 100 - 50 + 'px');
      wrap.appendChild(h);
    }
    fireHeartBurst();
  }
  function fireHeartBurst() {
    // short sparkle/confetti finale reusing the confetti canvas
    fireConfetti();
  }

  // ------------------------------------------------------------ restore
  (function restore() {
    if (state.step === 'quiz') { renderQ(); show('quiz'); }
    else if (state.step === 'ready') show('ready');
    else if (state.step === 'optional') show('optional');
    else if (state.step === 'info') show('info');
    else show('welcome');
  })();
})();

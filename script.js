const MOTOS_GIST_URL = 'https://gist.githubusercontent.com/Enzomlgg/12e8e553ee70636114f00b4a98d12a48//raw/MHM.json';

(() => {
  'use strict';

  const $  = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = matchMedia('(hover: hover) and (pointer: fine)');
  const canObserve = !reduce && 'IntersectionObserver' in window;
  const EASE = 'cubic-bezier(.22, 1, .36, 1)';
  const dur = (ms) => (reduce ? 0 : ms);

  const root = document.documentElement;
  const topbar = $('.topbar');
  const fab = $('.wa-fab');

  const animateIn = (el, keyframes, opts) =>
    el.animate(keyframes, { easing: EASE, fill: 'both', ...opts });

  const riseFrames = (y) => [
    { opacity: 0, transform: `translateY(${y}px)` },
    { opacity: 1, transform: 'translateY(0)' },
  ];

  // Dispara o callback uma única vez quando cada elemento entra na tela
  function observeOnce(els, threshold, onEnter) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        onEnter(en.target);
      });
    }, { threshold });
    els.forEach((el) => io.observe(el));
  }

  /* ---------------------------------------------------------
     1. Animação de entrada
     --------------------------------------------------------- */
  function intro() {
    if (!reduce) {
      animateIn(topbar,
        [{ transform: 'translateY(-100%)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
        { duration: 900, delay: 200 });

      animateIn($('.hero__bg img'),
        [{ transform: 'scale(1.16)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
        { duration: 2000 });

      $$('.hero__title .line > span').forEach((span, i) => {
        animateIn(span,
          [{ transform: 'translateY(105%)' }, { transform: 'translateY(0)' }],
          { duration: 1000, delay: 450 + i * 130 });
      });

      animateIn($('.hero .lead'), riseFrames(18), { duration: 800, delay: 1000 });
      animateIn($('.hero .actions'), riseFrames(18), { duration: 800, delay: 1150 });
      animateIn($('.team-wrap'), riseFrames(48), { duration: 1100, delay: 1400 });
    }
    root.classList.remove('intro-pending');
  }

  /* ---------------------------------------------------------
     2. Topbar, indicador do menu e navegação suave
     --------------------------------------------------------- */
  const nav = $('.nav');
  const links = $$('.nav a');
  const indicator = $('.nav__indicator');
  const sections = links.map((a) => $(a.getAttribute('href')));
  let activeLink = null;
  let indicatorPos = null;

  function moveIndicator(link, animate = true) {
    const nr = nav.getBoundingClientRect();
    const lr = link.getBoundingClientRect();
    const to = { transform: `translateX(${lr.left - nr.left}px)`, width: `${lr.width}px` };

    if (animate && indicatorPos && !reduce) {
      indicator.animate([indicatorPos, to], { duration: 560, easing: EASE });
    }
    Object.assign(indicator.style, to);
    indicator.classList.add('is-ready');
    indicatorPos = to;
  }

  function setActive(link) {
    activeLink = link;
    links.forEach((a) => {
      const on = a === link;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    moveIndicator(link, true);
  }

  function onScroll() {
    const y = window.scrollY;
    topbar.classList.toggle('is-scrolled', y > 30);
    fab.classList.toggle('is-on', y > window.innerHeight * 0.6);

    const offset = topbar.offsetHeight + 120;
    let current = sections[0];
    sections.forEach((s) => { if (s.offsetTop - offset <= y) current = s; });

    if (window.innerHeight + y >= document.documentElement.scrollHeight - 4) {
      current = sections[sections.length - 1];
    }

    const link = links[sections.indexOf(current)];
    if (link !== activeLink) setActive(link);

    parallaxBg();
  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { onScroll(); ticking = false; });
  }, { passive: true });

  let scrollToken = 0;
  function smoothScrollTo(targetY, ms = 1100) {
    const start = window.scrollY;
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    const end = Math.max(0, Math.min(targetY, maxY));
    const dist = end - start;
    const token = ++scrollToken;

    if (reduce || Math.abs(dist) < 2) { window.scrollTo(0, end); return; }

    const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    let t0 = null;

    const step = (ts) => {
      if (token !== scrollToken) return;
      if (t0 === null) t0 = ts;
      const p = Math.min((ts - t0) / ms, 1);
      window.scrollTo(0, start + dist * ease(p));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Se a pessoa assume o controle, a rolagem automática é cancelada
  ['wheel', 'touchstart', 'keydown'].forEach((evt) =>
    window.addEventListener(evt, () => { scrollToken++; }, { passive: true }));

  $$('[data-scroll]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = $(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      smoothScrollTo(target.id === 'inicio' ? 0 : target.offsetTop - 60 + 1);
      history.replaceState(null, '', a.getAttribute('href'));
    });
  });

  /* ---------------------------------------------------------
     3. Cards da equipe: expandir ao passar o mouse / clicar
     --------------------------------------------------------- */
  const team = $('.team');
  const cards = $$('.card', team);
  const stackMQ = matchMedia('(max-width: 760px)');
  let active = null;
  let lastPointer = 'mouse';

  const sizeProp = () => (stackMQ.matches ? 'height' : 'width');
  const teamGap = () => parseFloat(getComputedStyle(team).columnGap) || 0;
  const collapsedW = () => Math.max(230, team.clientWidth * 0.3);
  const openW = () => team.clientWidth - teamGap() - collapsedW();

  function sizeOf(card, act) {
    if (stackMQ.matches) return !act ? 112 : card === act ? 300 : 96;
    if (!act) return (team.clientWidth - teamGap()) / 2;
    return card === act ? openW() : collapsedW();
  }

  function stopAnims(card) {
    card._anims.forEach((a) => a.cancel());
    card._anims = [];
  }

  function reveal(card) {
    stopAnims(card);
    card._idleAnim?.cancel();
    card._token++;
    card.classList.add('is-open');

    const idle  = $('.card__idle', card);
    const photo = $('.card__photo', card);
    const img   = $('img', photo);

    const add = (el, keyframes, opts) => {
      const a = animateIn(el, keyframes, opts);
      card._anims.push(a);
    };

    card._idleAnim = idle.animate(
      [{ opacity: 0.55, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.6)' }],
      { duration: dur(320), easing: EASE, fill: 'forwards' });

    add(photo, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
      { duration: dur(900), delay: dur(140) });
    add(img, [{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
      { duration: dur(1200), delay: dur(140) });
    $$('.card__text > *', card).forEach((el, i) => add(el,
      [{ opacity: 0, transform: 'translateX(28px)' }, { opacity: 1, transform: 'translateX(0)' }],
      { duration: dur(650), delay: dur(300 + i * 100) }));
  }

  function conceal(card) {
    const open = $('.card__open', card);
    const idle = $('.card__idle', card);
    const token = ++card._token;

    const fade = open.animate([{ opacity: 1 }, { opacity: 0 }],
      { duration: dur(220), easing: 'ease-out', fill: 'forwards' });

    card._idleAnim?.cancel();
    card._idleAnim = idle.animate(
      [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 0.55, transform: 'scale(1)' }],
      { duration: dur(520), delay: dur(120), easing: EASE, fill: 'backwards' });

    fade.onfinish = () => {
      fade.cancel();
      if (card._token !== token || card === active) return;
      stopAnims(card);
      card.classList.remove('is-open');
    };
  }

  function openCard(next) {
    if (next === active) return;
    const prev = active;
    active = next;

    const prop = sizeProp();
    const from = cards.map((c) => c.getBoundingClientRect()[prop]);

    cards.forEach((c, i) => {
      c._sizeAnim?.cancel();
      const to = sizeOf(c, active);
      c.style[prop] = `${to}px`;
      if (!reduce && Math.abs(from[i] - to) > 0.5) {
        c._sizeAnim = c.animate(
          [{ [prop]: `${from[i]}px` }, { [prop]: `${to}px` }],
          { duration: 760, easing: EASE });
      }
      c.setAttribute('aria-expanded', String(c === active));
      c.classList.toggle('is-dim', !!active && c !== active);
    });

    if (prev) conceal(prev);
    if (active) reveal(active);
  }

  function relayoutTeam() {
    team.style.setProperty('--open-w', stackMQ.matches ? '100%' : `${openW()}px`);
    const prop = sizeProp();
    const other = prop === 'width' ? 'height' : 'width';
    cards.forEach((c) => {
      c._sizeAnim?.cancel();
      c.style[other] = '';
      c.style[prop] = `${sizeOf(c, active)}px`;
    });
  }

  cards.forEach((card) => {
    card._anims = [];
    card._token = 0;

    card.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; });
    card.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') openCard(card);
    });
    card.addEventListener('click', () => {
      if (lastPointer === 'mouse' && canHover.matches) { openCard(card); return; }
      openCard(active === card ? null : card);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openCard(active === card ? null : card);
      } else if (e.key === 'Escape') {
        openCard(null);
      }
    });
  });

  team.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') openCard(null);
  });

  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && active && !team.contains(e.target)) openCard(null);
  });

  stackMQ.addEventListener('change', relayoutTeam);

  /* ---------------------------------------------------------
     4. Paralaxe leve do fundo do hero (apenas com mouse)
     --------------------------------------------------------- */
  const heroBg = $('.hero__bg');
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = null;

  function tick() {
    cx += (tx - cx) * 0.06;
    cy += (ty - cy) * 0.06;
    heroBg.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
    const moving = Math.abs(tx - cx) > 0.05 || Math.abs(ty - cy) > 0.05;
    raf = moving ? requestAnimationFrame(tick) : null;
  }

  if (!reduce && canHover.matches) {
    $('.hero').addEventListener('pointermove', (e) => {
      tx = -((e.clientX / window.innerWidth) - 0.5) * 28;
      ty = -((e.clientY / window.innerHeight) - 0.5) * 20;
      if (!raf) raf = requestAnimationFrame(tick);
    });
  }

  /* ---------------------------------------------------------
     5. Motos atendidas: carrossel automático (motos.json) + quadro
     --------------------------------------------------------- */
  const fleet     = $('.fleet');
  const viewport  = $('.fleet__viewport');
  const track     = $('#fleetTrack');
  const modal     = $('#motoModal');
  const mPanel    = $('.moto-modal__panel', modal);
  const mBackdrop = $('.moto-modal__backdrop', modal);
  const mPhoto    = $('.moto-modal__photo', modal);
  const mImg      = $('#mmFoto');
  const SPEED = 42;                                   // px por segundo

  let motos = [];
  let setW = 0, offset = 0, speedNow = 1, lastTs = null;
  let hoverPause = false, focusPause = false, modalOpen = false;
  let lastTrigger = null, modalAnims = [];

  const imgUrl = (src) => encodeURI(src);             // a pasta "Serviços" tem acento
  const altOf = (m) => (m.modelo ? `${m.nome}, ${m.modelo}` : m.nome);

  function mk(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  function buildItem(m, i, clone) {
    const li = mk('li', 'moto');
    li.dataset.i = i;
    li.tabIndex = clone ? -1 : 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-label', `Ver detalhes: ${m.nome}`);
    if (clone) li.setAttribute('aria-hidden', 'true');

    const img = mk('img', 'moto__img');
    img.src = imgUrl(m.foto);
    img.alt = clone ? '' : altOf(m);
    img.loading = 'lazy';
    img.draggable = false;

    const more = mk('span', 'moto__more');
    more.innerHTML = '<i class="bi bi-plus-lg" aria-hidden="true"></i> Ver detalhes';

    const cap = mk('div', 'moto__cap');
    cap.append(
      mk('h3', '', m.nome),
      mk('p', '', [m.modelo, m.ano].filter(Boolean).join(' · ')),
      mk('p', 'moto__svc', m.servico));

    li.append(img, more, cap, mk('span', 'moto__bar'));
    return li;
  }

  function buildFleet() {
    track.replaceChildren();
    track.style.transform = '';
    motos.forEach((m, i) => track.append(buildItem(m, i, false)));

    if (reduce) {                                     // sem movimento: faixa rolável
      viewport.style.overflowX = 'auto';
      viewport.style.webkitMaskImage = viewport.style.maskImage = 'none';
      setW = 0;
      return;
    }

    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    setW = track.getBoundingClientRect().width + gap;

    const copies = Math.ceil(window.innerWidth / setW) + 1;
    for (let c = 0; c < copies; c++) motos.forEach((m, i) => track.append(buildItem(m, i, true)));
    offset %= setW;
  }

  function loop(ts) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min((ts - lastTs) / 1000, 0.1);
    lastTs = ts;

    const target = (hoverPause || focusPause || modalOpen) ? 0 : 1;
    speedNow += (target - speedNow) * Math.min(1, dt * 6);

    if (setW && speedNow > 0.001) {
      offset = (offset + SPEED * speedNow * dt) % setW;
      track.style.transform = `translate3d(${-offset.toFixed(2)}px, 0, 0)`;
    }
    requestAnimationFrame(loop);
  }

  /* ----- Quadro ----- */
  const focusables = () => $$('button, a[href]', modal);

  function fillModal(m) {
    $('#mmNome').textContent = m.nome;
    const rows = { '#mmModelo': m.modelo, '#mmAno': m.ano, '#mmServico': m.servico };
    Object.entries(rows).forEach(([sel, val]) => {
      const dd = $(sel);
      dd.textContent = val || '';
      dd.parentElement.hidden = !val;
    });
    $('#mmDetalhes').textContent = m.detalhes || '';
    mImg.src = imgUrl(m.foto);
    mImg.alt = altOf(m);
  }

  function openMoto(m, trigger) {
    if (modalOpen || !m) return;
    modalOpen = true;
    lastTrigger = trigger;
    fillModal(m);

    modal.hidden = false;
    document.body.classList.add('modal-open');

    modalAnims.forEach((a) => a.cancel());
    modalAnims = [];
    const add = (el, keyframes, opts) => modalAnims.push(animateIn(el, keyframes, opts));

    add(mBackdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: dur(450) });
    add(mPanel,
      [{ opacity: 0, transform: 'translateY(34px) scale(.97)' }, { opacity: 1, transform: 'none' }],
      { duration: dur(700) });
    add(mPhoto, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
      { duration: dur(900), delay: dur(120) });
    add(mImg, [{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
      { duration: dur(1200), delay: dur(120) });
    $$('.moto-modal__info > *', modal).forEach((el, i) =>
      add(el, [{ opacity: 0, transform: 'translateX(28px)' }, { opacity: 1, transform: 'translateX(0)' }],
        { duration: dur(650), delay: dur(300 + i * 90) }));

    $('.moto-modal__close', modal).focus({ preventScroll: true });
  }

  function closeMoto() {
    if (!modalOpen) return;
    modalOpen = false;

    const fade = modal.animate([{ opacity: 1 }, { opacity: 0 }],
      { duration: dur(260), easing: 'ease-out', fill: 'forwards' });
    fade.onfinish = () => {
      fade.cancel();
      if (modalOpen) return;
      modalAnims.forEach((a) => a.cancel());
      modalAnims = [];
      modal.hidden = true;
      document.body.classList.remove('modal-open');
      lastTrigger?.focus({ preventScroll: true });
    };
  }

  modal.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeMoto(); });
  document.addEventListener('keydown', (e) => {
    if (!modalOpen) return;
    if (e.key === 'Escape') { closeMoto(); return; }
    if (e.key === 'Tab') {
      const f = focusables();
      const a = document.activeElement;
      if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  /* ----- Interações do carrossel ----- */
  function bindFleet() {
    const itemOf = (e) => e.target.closest('.moto');
    const openFrom = (li) => li && openMoto(motos[li.dataset.i], li);

    track.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hoverPause = true; });
    track.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hoverPause = false; });

    track.addEventListener('click', (e) => openFrom(itemOf(e)));
    track.addEventListener('keydown', (e) => {
      const li = itemOf(e);
      if (li && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        openFrom(li);
      }
    });
    track.addEventListener('focusin',  () => { focusPause = true; });
    track.addEventListener('focusout', () => { focusPause = false; });
  }

  async function initFleet() {
    try {
      const url = `${MOTOS_GIST_URL}?t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      motos = ((await res.json()).motos || []).filter((m) => m.foto && m.nome);
    } catch (err) {
      console.warn('Carrossel: não foi possível carregar motos.json do Gist.', err);
      return;
    }
    if (!motos.length) return;

    const parts = [$('.fleet__head'), viewport];
    if (canObserve) parts.forEach((el) => el.classList.add('rise-pending'));

    fleet.hidden = false;
    buildFleet();
    bindFleet();
    parallaxBg();
    if (!reduce) requestAnimationFrame(loop);

    if (canObserve) {
      observeOnce(parts, 0.15, (el) => {
        const a = animateIn(el, riseFrames(40), { duration: 1100 });
        a.finished.then(() => { el.classList.remove('rise-pending'); a.cancel(); });
      });
    }
  }

  /* ---------------------------------------------------------
     6. Serviços: linhas se desenham ao entrar na tela
     --------------------------------------------------------- */
  function revealRow(row) {
    const parts = [
      [$('.svc__line', row), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 900 }],
      [$('.svc__icon', row), [{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'translateX(0)' }],
        { duration: 700, delay: 150 }],
      [$('.svc__body', row), riseFrames(12), { duration: 800, delay: 230 }],
    ];
    const anims = parts.map(([el, kf, opts]) => animateIn(el, kf, opts));

    Promise.all(anims.map((a) => a.finished)).then(() => {
      row.classList.remove('is-hidden');
      anims.forEach((a) => a.cancel());
    });
  }

  if (canObserve) {
    const rows = $$('.svc');
    rows.forEach((r) => r.classList.add('is-hidden'));
    observeOnce(rows, 0.35, revealRow);
  }

  /* ---------------------------------------------------------
     7. Contador "15+ anos"
     --------------------------------------------------------- */
  if (canObserve) {
    const easeOut = (t) => 1 - Math.pow(1 - t, 4);

    observeOnce($$('[data-count]'), 0.8, (el) => {
      const end = Number(el.dataset.count);
      const ms = 1600;
      let t0 = null;

      const step = (ts) => {
        if (t0 === null) t0 = ts;
        const p = Math.min((ts - t0) / ms, 1);
        el.textContent = Math.round(end * easeOut(p));
        if (p < 1) requestAnimationFrame(step);
      };
      el.textContent = '0';
      requestAnimationFrame(step);
    });
  }

  /* ---------------------------------------------------------
     8. Fotos de fundo das seções: entrada + paralaxe leve
     --------------------------------------------------------- */
  const secBgs = $$('.has-bg > .sec-bg');

  function parallaxBg() {
    if (reduce) return;
    const vh = window.innerHeight;
    secBgs.forEach((bg) => {
      const r = bg.parentElement.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      const shift = Math.max(-36, Math.min(36, (r.top + r.height / 2 - vh / 2) * -0.07));
      bg.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
    });
  }

  if (canObserve) {
    secBgs.forEach((bg) => bg.classList.add('bg-pending'));
    observeOnce(secBgs.map((bg) => bg.parentElement), 0.08, (section) => {
      const bg = $('.sec-bg', section);
      const a = animateIn($('img', bg),
        [{ opacity: 0, transform: 'scale(1.16)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 1800 });
      a.finished.then(() => { bg.classList.remove('bg-pending'); a.cancel(); });
    });
  }

  /* ---------------------------------------------------------
     9. Inicialização
     --------------------------------------------------------- */
  $('#year').textContent = new Date().getFullYear();

  initFleet();
  relayoutTeam();
  onScroll();
  moveIndicator(activeLink || links[0], false);
  intro();

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      relayoutTeam();
      if (activeLink) moveIndicator(activeLink, false);
      if (motos.length) buildFleet();
    }, 120);
  });

  document.fonts?.ready.then(() => activeLink && moveIndicator(activeLink, false));
})();
/* ==========================================================
   MHM Pro Racing – interações e animações (Web Animations API)
   ========================================================== */
(() => {
  'use strict';

  const $  = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = matchMedia('(hover: hover) and (pointer: fine)');
  const EASE = 'cubic-bezier(.22, 1, .36, 1)';
  const dur = (ms) => (reduce ? 0 : ms);

  const root = document.documentElement;
  const topbar = $('.topbar');

  /* ---------------------------------------------------------
     1. Animação de entrada (uma sequência só, no topo da página)
     --------------------------------------------------------- */
  function intro() {
    if (reduce) { root.classList.remove('intro-pending'); return; }

    const play = (el, keyframes, opts) =>
      el && el.animate(keyframes, { easing: EASE, fill: 'both', ...opts });

    play(topbar,
      [{ transform: 'translateY(-100%)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
      { duration: 900, delay: 200 });

    play($('.hero__bg img'),
      [{ transform: 'scale(1.16)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 2000 });

    $$('.hero__title .line > span').forEach((span, i) => {
      play(span,
        [{ transform: 'translateY(105%)', opacity: 1 }, { transform: 'translateY(0)', opacity: 1 }],
        { duration: 1000, delay: 450 + i * 130 });
    });

    const rise = (el, y, duration, delay) => play(el,
      [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'translateY(0)' }],
      { duration, delay });

    rise($('.hero .lead'), 18, 800, 1000);
    rise($('.hero .actions'), 18, 800, 1150);
    rise($('.team-wrap'), 48, 1100, 1250);

    // As animações já seguram o estado inicial (fill: both), então dá para liberar o CSS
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

    const offset = topbar.offsetHeight + 120;
    let current = sections[0];
    sections.forEach((s) => { if (s.offsetTop - offset <= y) current = s; });

    // Chegou ao fim da página: Contato (rodapé) fica ativo
    if (window.innerHeight + y >= document.documentElement.scrollHeight - 4) {
      current = sections[sections.length - 1];
    }

    const link = links[sections.indexOf(current)];
    if (link !== activeLink) setActive(link);
  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { onScroll(); ticking = false; });
  }, { passive: true });

  // Rolagem suave própria (curva easeInOutCubic)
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
      if (token !== scrollToken) return;           // cancelado
      if (t0 === null) t0 = ts;
      const p = Math.min((ts - t0) / ms, 1);
      window.scrollTo(0, start + dist * ease(p));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // O usuário assume o controle: cancela a rolagem automática
  ['wheel', 'touchstart', 'keydown'].forEach((evt) =>
    window.addEventListener(evt, () => { scrollToken++; }, { passive: true }));

  $$('[data-scroll]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = $(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      const isTop = target.id === 'inicio';
      smoothScrollTo(isTop ? 0 : target.offsetTop - 60 + 1);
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

  function sizeOf(card, act) {
    if (stackMQ.matches) {
      if (!act) return 112;
      return card === act ? 300 : 96;
    }
    const W = team.clientWidth;
    const gap = parseFloat(getComputedStyle(team).columnGap) || 0;
    if (!act) return (W - gap) / 2;
    const collapsed = Math.max(230, W * 0.3);
    return card === act ? W - gap - collapsed : collapsed;
  }

  function stopAnims(card) {
    (card._anims || []).forEach((a) => a.cancel());
    card._anims = [];
  }

  function reveal(card) {
    stopAnims(card);
    card._idleAnim?.cancel();
    card._token = (card._token || 0) + 1;
    card.classList.add('is-open');

    const idle  = $('.card__idle', card);
    const photo = $('.card__photo', card);
    const img   = $('img', photo);
    const items = $$('.card__text > *', card);

    const add = (el, keyframes, opts) => {
      const a = el.animate(keyframes, { easing: EASE, fill: 'both', ...opts });
      card._anims.push(a);
      return a;
    };

    card._idleAnim = idle.animate(
      [{ opacity: 0.55, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.6)' }],
      { duration: dur(320), easing: EASE, fill: 'forwards' });

    add(photo, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
      { duration: dur(900), delay: dur(140) });
    add(img, [{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
      { duration: dur(1200), delay: dur(140) });
    items.forEach((el, i) => add(el,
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
      if (card._token !== token || card === active) return;   // reaberto no meio do caminho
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

  function layoutOpenWidth() {
    if (stackMQ.matches) { team.style.setProperty('--open-w', '100%'); return; }
    const W = team.clientWidth;
    const gap = parseFloat(getComputedStyle(team).columnGap) || 0;
    team.style.setProperty('--open-w', `${W - gap - Math.max(230, W * 0.3)}px`);
  }

  function relayout() {
    layoutOpenWidth();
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
      // Mouse: abre pelo hover. Toque: alterna ao tocar.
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

  // Toque fora dos cards recolhe
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && active && !team.contains(e.target)) openCard(null);
  });

  stackMQ.addEventListener('change', relayout);

  /* ---------------------------------------------------------
     4. Paralaxe leve do fundo (apenas com mouse)
     --------------------------------------------------------- */
  const bgWrap = $('.hero__bg');
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = null;

  function tick() {
    cx += (tx - cx) * 0.06;
    cy += (ty - cy) * 0.06;
    bgWrap.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
    if (Math.abs(tx - cx) > 0.05 || Math.abs(ty - cy) > 0.05) raf = requestAnimationFrame(tick);
    else raf = null;
  }

  if (!reduce && canHover.matches) {
    $('.hero').addEventListener('pointermove', (e) => {
      tx = -((e.clientX / window.innerWidth) - 0.5) * 28;
      ty = -((e.clientY / window.innerHeight) - 0.5) * 20;
      if (!raf) raf = requestAnimationFrame(tick);
    });
  }

  /* ---------------------------------------------------------
     5. Serviços: linhas se desenham ao entrar na tela
     --------------------------------------------------------- */
  function revealRow(row) {
    const line = $('.svc__line', row);
    const icon = $('.svc__icon', row);
    const body = $('.svc__body', row);
    const opts = { easing: EASE, fill: 'both' };

    const anims = [
      line.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { ...opts, duration: 900 }),
      icon.animate([{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'translateX(0)' }],
        { ...opts, duration: 700, delay: 150 }),
      body.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { ...opts, duration: 800, delay: 230 }),
    ];

    Promise.all(anims.map((a) => a.finished)).then(() => {
      row.classList.remove('is-hidden');
      anims.forEach((a) => a.cancel());
    });
  }

  const rows = $$('.svc');
  if (!reduce && 'IntersectionObserver' in window) {
    rows.forEach((r) => r.classList.add('is-hidden'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        revealRow(en.target);
      });
    }, { threshold: 0.35 });
    rows.forEach((r) => io.observe(r));
  }

  /* ---------------------------------------------------------
     6. Inicialização
     --------------------------------------------------------- */
  $('#year').textContent = new Date().getFullYear();

  relayout();
  onScroll();
  moveIndicator(activeLink || links[0], false);
  intro();

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      relayout();
      if (activeLink) moveIndicator(activeLink, false);
    }, 80);
  });

  // Fontes carregadas mudam a largura dos links: reposiciona o indicador
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => activeLink && moveIndicator(activeLink, false));
  }
})();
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
  const fab = $('.wa-fab');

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
    rise($('.showcase'), 48, 1100, 1250);
    rise($('.team-wrap'), 48, 1100, 1400);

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
    if (fab) fab.classList.toggle('is-on', y > window.innerHeight * 0.6);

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
     3b. Carrossel de serviços (servicos.json) + janela de detalhes
     --------------------------------------------------------- */
  const showcase = $('.showcase');
  let modalOpen = false;
  let resumeAt = 0;

  async function initShowcase() {
    const viewport = $('.carousel', showcase);
    const track = $('.carousel__track', showcase);
    const msg = $('.showcase__msg', showcase);

    const showMsg = (text) => {
      viewport.hidden = true;
      $$('.showcase__ctrl', showcase).forEach((c) => { c.hidden = true; });
      msg.textContent = text;
      msg.hidden = false;
    };

    let items = [];
    try {
      const res = await fetch('servicos.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      items = Array.isArray(data) ? data : (data.servicos || []);
    } catch (err) {
      showMsg('Não foi possível carregar o servicos.json. Se você abriu o arquivo direto no navegador, use um servidor local (por exemplo, a extensão Live Server do VS Code).');
      return;
    }
    if (!items.length) { showMsg('Nenhuma moto cadastrada ainda.'); return; }

    const SPEED = 42;                       // px por segundo
    let cardW = 300, gap = 18, setW = 0;
    let x = 0, tween = null, speedF = 1;
    let hover = false, focused = false, dragging = false, visible = false;
    let raf = null, lastTs = 0, suppressClick = false;

    /* ----- montagem dos cards ----- */
    const imgSrc = (item) => encodeURI(item.imagem || '');

    function makeCard(item, index, clone) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'svc-card';
      btn.dataset.index = String(index);
      btn.setAttribute('aria-label', `Ver detalhes: ${item.nome || 'moto'}`);
      if (clone) { btn.tabIndex = -1; btn.setAttribute('aria-hidden', 'true'); }

      const wrap = document.createElement('span');
      wrap.className = 'svc-card__img';
      const img = document.createElement('img');
      img.src = imgSrc(item);
      img.alt = '';
      img.loading = 'lazy';
      img.draggable = false;
      img.addEventListener('error', () => wrap.classList.add('is-empty'));
      const ph = document.createElement('i');
      ph.className = 'bi bi-image';
      ph.setAttribute('aria-hidden', 'true');
      wrap.append(img, ph);

      const cap = document.createElement('span');
      cap.className = 'svc-card__cap';
      const name = document.createElement('strong');
      name.textContent = item.nome || 'Moto';
      const brand = document.createElement('small');
      brand.textContent = item.fabricante || '';
      cap.append(name, brand);

      const open = document.createElement('span');
      open.className = 'svc-card__open';
      open.innerHTML = '<i class="bi bi-arrows-angle-expand" aria-hidden="true"></i>';

      btn.append(wrap, cap, open);
      btn.addEventListener('click', () => {
        if (suppressClick) return;
        openModal(index, btn);
      });
      return btn;
    }

    function measure() {
      const cs = getComputedStyle(viewport);
      cardW = parseFloat(cs.getPropertyValue('--card-w')) || 300;
      gap = parseFloat(cs.getPropertyValue('--card-gap')) || 18;
      setW = items.length * (cardW + gap);
    }

    function wrap() {
      if (reduce) return 0;
      let shift = 0;
      while (x <= -setW) { x += setW; shift += setW; }
      while (x > 0) { x -= setW; shift -= setW; }
      return shift;
    }
    const apply = () => { track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`; };

    function build() {
      measure();
      track.textContent = '';
      viewport.classList.toggle('is-static', reduce);
      const sets = reduce ? 1 : Math.ceil(viewport.clientWidth / setW) + 1;
      for (let s = 0; s < sets; s++) {
        items.forEach((it, i) => track.append(makeCard(it, i, s > 0)));
      }
      if (reduce) { track.style.transform = 'none'; return; }
      wrap();
      apply();
    }

    /* ----- movimento ----- */
    const easeOut = (t) => 1 - Math.pow(1 - t, 3);

    function frame(ts) {
      const dt = Math.min((ts - lastTs) / 1000 || 0, 0.05);
      lastTs = ts;

      if (!dragging) {
        const paused = hover || focused || modalOpen || ts < resumeAt || document.hidden;
        speedF += ((paused ? 0 : 1) - speedF) * Math.min(1, dt * 5);

        if (tween) {
          const p = Math.min((ts - tween.t0) / tween.ms, 1);
          x = tween.from + (tween.to - tween.from) * easeOut(p);
          if (p >= 1) tween = null;
        } else {
          x -= SPEED * speedF * dt;
        }
        const shift = wrap();
        if (shift && tween) { tween.from += shift; tween.to += shift; }
        apply();
      }
      raf = requestAnimationFrame(frame);
    }

    function start() { if (!raf && !reduce) { lastTs = performance.now(); raf = requestAnimationFrame(frame); } }
    function stop() { if (raf) { cancelAnimationFrame(raf); raf = null; } }

    function nudge(dir) {                   // dir: 1 = próxima, -1 = anterior
      const step = cardW + gap;
      if (reduce) { viewport.scrollBy({ left: dir * step }); return; }
      const base = tween ? tween.to : x;
      tween = { from: x, to: base - dir * step, t0: performance.now(), ms: 750 };
      resumeAt = performance.now() + 1500;
    }

    $('[data-carousel-prev]', showcase).addEventListener('click', () => nudge(-1));
    $('[data-carousel-next]', showcase).addEventListener('click', () => nudge(1));

    /* ----- arrastar ----- */
    let startX = 0, startOff = 0, moved = false, pid = null;

    viewport.addEventListener('pointerdown', (e) => {
      if (reduce || (e.pointerType === 'mouse' && e.button !== 0)) return;
      dragging = true; moved = false; pid = e.pointerId;
      startX = e.clientX; startOff = x; tween = null;
    });
    viewport.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== pid) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 6) {
        moved = true;
        viewport.classList.add('is-dragging');
        try { viewport.setPointerCapture(pid); } catch (_) { /* ignora */ }
      }
      if (moved) { x = startOff + dx; wrap(); apply(); }
    });
    const endDrag = (e) => {
      if (!dragging || e.pointerId !== pid) return;
      dragging = false;
      viewport.classList.remove('is-dragging');
      if (moved) { suppressClick = true; setTimeout(() => { suppressClick = false; }, 0); }
      resumeAt = performance.now() + 1800;
    };
    viewport.addEventListener('pointerup', endDrag);
    viewport.addEventListener('pointercancel', endDrag);

    viewport.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hover = true; });
    viewport.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hover = false; });
    showcase.addEventListener('focusin', () => { focused = true; });
    showcase.addEventListener('focusout', () => { focused = false; });

    /* ----- janela de detalhes ----- */
    const modal = $('#svc-modal');
    const panel = $('.modal__panel', modal);
    const backdrop = $('.modal__backdrop', modal);
    const mImg = $('.modal__media img', modal);
    const mTitle = $('#svc-modal-title', modal);
    const closeBtn = $('.modal__close', modal);
    let current = 0, lastFocus = null;

    function setField(key, value) {
      const el = $(`[data-f="${key}"]`, modal);
      const has = value !== null && value !== undefined && String(value).trim() !== '';
      el.textContent = has ? String(value) : 'A definir';
      el.classList.toggle('is-empty', !has);
    }

    function fill(item) {
      mTitle.textContent = item.nome || 'Moto';
      mImg.src = imgSrc(item);
      mImg.alt = item.nome || '';
      setField('fabricante', item.fabricante);
      setField('ano', item.ano);
      setField('servico', item.servico);
    }

    function openModal(index, fromEl) {
      current = index;
      lastFocus = document.activeElement;
      fill(items[index]);
      modal.hidden = false;
      modalOpen = true;
      document.body.style.overflow = 'hidden';

      const pr = panel.getBoundingClientRect();
      const cr = fromEl.getBoundingClientRect();
      const ox = cr.left + cr.width / 2 - pr.left;
      const oy = cr.top + cr.height / 2 - pr.top;
      panel.style.transformOrigin = `${ox}px ${oy}px`;

      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur(450), easing: 'ease-out', fill: 'backwards' });
      panel.animate(
        [{ opacity: 0, transform: 'scale(.35)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: dur(650), easing: EASE, fill: 'backwards' });
      $('.modal__media', modal).animate(
        [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
        { duration: dur(850), delay: dur(150), easing: EASE, fill: 'backwards' });
      $$('.modal__info > *', modal).forEach((el, i) => el.animate(
        [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
        { duration: dur(600), delay: dur(300 + i * 90), easing: EASE, fill: 'backwards' }));

      $('[data-modal-prev]', modal).hidden = items.length < 2;
      $('[data-modal-next]', modal).hidden = items.length < 2;
      closeBtn.focus({ preventScroll: true });
    }

    function closeModal() {
      if (modal.hidden) return;
      const a = panel.animate(
        [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.94) translateY(14px)' }],
        { duration: dur(280), easing: 'ease-in', fill: 'forwards' });
      const b = backdrop.animate([{ opacity: 1 }, { opacity: 0 }],
        { duration: dur(280), easing: 'ease-in', fill: 'forwards' });
      a.onfinish = () => {
        modal.hidden = true;
        a.cancel(); b.cancel();
        document.body.style.overflow = '';
        modalOpen = false;
        resumeAt = performance.now() + 600;
        if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
      };
    }

    function step(dir) {
      current = (current + dir + items.length) % items.length;
      fill(items[current]);
      mImg.animate(
        [{ opacity: 0, transform: `translateX(${dir * 40}px) scale(1.04)` }, { opacity: 1, transform: 'none' }],
        { duration: dur(650), easing: EASE });
      $$('.modal__info > *', modal).forEach((el, i) => el.animate(
        [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
        { duration: dur(500), delay: dur(i * 60), easing: EASE, fill: 'backwards' }));
    }

    $$('[data-close]', modal).forEach((el) => el.addEventListener('click', closeModal));
    $('[data-modal-prev]', modal).addEventListener('click', () => step(-1));
    $('[data-modal-next]', modal).addEventListener('click', () => step(1));

    document.addEventListener('keydown', (e) => {
      if (modal.hidden) return;
      if (e.key === 'Escape') closeModal();
      else if (e.key === 'ArrowRight' && items.length > 1) step(1);
      else if (e.key === 'ArrowLeft' && items.length > 1) step(-1);
      else if (e.key === 'Tab') {
        const f = $$('button:not([hidden])', panel);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    /* ----- início ----- */
    build();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) start(); else stop();
      }, { threshold: 0.05 }).observe(viewport);
    } else {
      start();
    }

    let rt;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => { tween = null; build(); }, 120);
    });
  }

  if (showcase) initShowcase();

  /* ---------------------------------------------------------
     3c. Perguntas frequentes (acordeão) e revelação em cascata
     --------------------------------------------------------- */
  $$('.faq__q').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq__item');
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      item.classList.toggle('is-open', !open);
    });
  });

  const revealEls = $$('[data-reveal]');
  if (!reduce && 'IntersectionObserver' in window && revealEls.length) {
    revealEls.forEach((el) => { el.style.opacity = '0'; });
    const ro = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        ro.unobserve(en.target);
        const el = en.target;
        const siblings = [...el.parentElement.children].filter((c) => c.hasAttribute('data-reveal'));
        const delay = siblings.indexOf(el) * 110;
        const a = el.animate(
          [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'translateY(0)' }],
          { duration: 800, delay, easing: EASE, fill: 'both' });
        a.finished.then(() => { el.style.opacity = ''; a.cancel(); });
      });
    }, { threshold: 0.25 });
    revealEls.forEach((el) => ro.observe(el));
  }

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
     5b. Contador "15+ anos" ao entrar na tela
     --------------------------------------------------------- */
  const counters = $$('[data-count]');
  if (!reduce && 'IntersectionObserver' in window) {
    const ease = (t) => 1 - Math.pow(1 - t, 4);
    const co = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        co.unobserve(en.target);
        const el = en.target;
        const end = Number(el.dataset.count);
        const ms = 1600;
        let t0 = null;
        const step = (ts) => {
          if (t0 === null) t0 = ts;
          const p = Math.min((ts - t0) / ms, 1);
          el.textContent = Math.round(end * ease(p));
          if (p < 1) requestAnimationFrame(step);
        };
        el.textContent = '0';
        requestAnimationFrame(step);
      });
    }, { threshold: 0.8 });
    counters.forEach((el) => co.observe(el));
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

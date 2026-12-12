/* ==========================================================
   Painel MHM – adicionar, editar, excluir e reordenar motos
   Salva direto no repositório do GitHub (servicos.json + fotos),
   usando a API do GitHub com um token pessoal.
   ========================================================== */
(() => {
  'use strict';

  const DATA_PATH = 'servicos.json';
  const IMG_DIR = 'images/Serviços';
  const MAX_W = 1600;          // largura máxima da foto (px)
  const QUALITY = 0.82;        // qualidade JPEG
  const STORE_KEY = 'mhm-admin-config';

  const $ = (sel, ctx = document) => ctx.querySelector(sel);

  let cfg = null;              // { owner, repo, branch, token }
  let data = { servicos: [] };
  let sha = null;              // versão atual do servicos.json
  let editingIndex = -1;       // -1 = nova moto
  let pendingBlob = null;      // foto nova (já reduzida)

  /* ---------- utilidades ---------- */
  const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');

  const bytesToB64 = (bytes) => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(s);
  };
  const textToB64 = (t) => bytesToB64(new TextEncoder().encode(t));
  const b64ToText = (b64) => {
    const bin = atob(b64.replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  };

  const slugify = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'moto';

  const rawUrl = (path) =>
    `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${encodeURIComponent(cfg.branch)}/${encPath(path)}`;

  let toastTimer;
  function toast(msg, kind = 'ok') {
    const el = $('#toast');
    el.textContent = msg;
    el.className = `toast is-${kind}`;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, kind === 'error' ? 7000 : 3500);
  }

  function busy(on, text = 'Salvando...') {
    $('#busy-text').textContent = text;
    $('#busy').hidden = !on;
  }

  function friendly(err) {
    if (err.status === 401) return 'Token inválido ou expirado. Gere outro e conecte de novo.';
    if (err.status === 403) return 'Sem permissão. Confira se o token tem "Contents: Read and write" neste repositório.';
    if (err.status === 404) return 'Repositório, branch ou arquivo não encontrado. Confira usuário, repositório e branch.';
    if (err.status === 409 || err.status === 422) return 'O arquivo mudou no GitHub enquanto você editava. Clique em "Atualizar" e tente de novo.';
    if (err instanceof TypeError) return 'Sem conexão com o GitHub. Verifique a internet.';
    return err.message || 'Algo deu errado.';
  }

  /* ---------- API do GitHub ---------- */
  async function gh(path, { method = 'GET', body } = {}) {
    const url = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${encPath(path)}` +
      (method === 'GET' ? `?ref=${encodeURIComponent(cfg.branch)}` : '');
    const res = await fetch(url, {
      method,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const err = new Error(`GitHub ${res.status}`);
      err.status = res.status;
      try { err.detail = (await res.json()).message; } catch (_) { /* sem corpo */ }
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  async function loadData() {
    try {
      const f = await gh(DATA_PATH);
      sha = f.sha;
      const parsed = JSON.parse(b64ToText(f.content));
      data = Array.isArray(parsed) ? { servicos: parsed } : parsed;
    } catch (err) {
      if (err.status !== 404) throw err;
      // Primeiro uso: o arquivo ainda não existe, será criado ao salvar
      sha = null;
      data = { servicos: [] };
    }
    if (!Array.isArray(data.servicos)) data.servicos = [];
  }

  async function saveData(message) {
    const res = await gh(DATA_PATH, {
      method: 'PUT',
      body: {
        message,
        content: textToB64(JSON.stringify(data, null, 2) + '\n'),
        branch: cfg.branch,
        ...(sha ? { sha } : {}),
      },
    });
    sha = res.content.sha;
  }

  async function uploadImage(blob, nome) {
    const path = `${IMG_DIR}/${slugify(nome)}-${Date.now().toString(36)}.jpg`;
    const content = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1]);
      r.onerror = () => reject(new Error('Não foi possível ler a foto.'));
      r.readAsDataURL(blob);
    });
    await gh(path, { method: 'PUT', body: { message: `Adicionar foto: ${nome}`, content, branch: cfg.branch } });
    return path;
  }

  async function deleteImageIfUnused(path) {
    if (!path || !path.startsWith(`${IMG_DIR}/`)) return;                 // só apaga fotos desta pasta
    if (data.servicos.some((s) => s.imagem === path)) return;             // ainda em uso
    try {
      const f = await gh(path);
      await gh(path, { method: 'DELETE', body: { message: `Remover foto: ${path.split('/').pop()}`, sha: f.sha, branch: cfg.branch } });
    } catch (err) {
      if (err.status !== 404) console.warn('Não foi possível apagar a foto antiga:', err);
    }
  }

  /* ---------- foto: reduz antes de enviar ---------- */
  async function shrinkImage(file) {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_W / bmp.width);
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    return new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível processar a foto.'))), 'image/jpeg', QUALITY));
  }

  /* ---------- lista ---------- */
  function render() {
    const list = $('#list');
    list.textContent = '';
    $('#empty').hidden = data.servicos.length > 0;
    $('#repo-info').textContent = `${cfg.owner}/${cfg.repo} · ${data.servicos.length} ${data.servicos.length === 1 ? 'moto' : 'motos'}`;

    data.servicos.forEach((s, i) => {
      const li = document.createElement('li');
      li.className = 'item';

      const imgBox = document.createElement('div');
      imgBox.className = 'item__img';
      if (s.imagem) {
        const img = document.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.src = rawUrl(s.imagem);
        img.addEventListener('error', () => { imgBox.innerHTML = '<i class="bi bi-image"></i>'; });
        imgBox.append(img);
      } else {
        imgBox.innerHTML = '<i class="bi bi-image"></i>';
      }

      const info = document.createElement('div');
      const h3 = document.createElement('h3');
      h3.textContent = s.nome || 'Sem nome';
      const meta = document.createElement('p');
      meta.textContent = [s.fabricante, s.ano].filter(Boolean).join(' · ') || 'Fabricante e ano a definir';
      info.append(h3, meta);

      const btns = document.createElement('div');
      btns.className = 'item__btns';
      const mk = (icon, label, fn, disabled = false) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'icon-btn';
        b.title = label;
        b.setAttribute('aria-label', `${label}: ${s.nome || 'moto'}`);
        b.innerHTML = `<i class="bi bi-${icon}" aria-hidden="true"></i>`;
        b.disabled = disabled;
        b.addEventListener('click', fn);
        return b;
      };
      btns.append(
        mk('arrow-up', 'Subir', () => move(i, -1), i === 0),
        mk('arrow-down', 'Descer', () => move(i, 1), i === data.servicos.length - 1),
        mk('pencil', 'Editar', () => openEditor(i)),
        mk('trash3', 'Excluir', () => remove(i)),
      );

      li.append(imgBox, info, btns);
      list.append(li);
    });
  }

  /* ---------- ações que gravam no GitHub ---------- */
  async function withSave(text, fn) {
    const backup = structuredClone(data);
    busy(true, text);
    try {
      await fn();
      render();
      return true;
    } catch (err) {
      data = backup;
      render();
      toast(friendly(err), 'error');
      return false;
    } finally {
      busy(false);
    }
  }

  async function move(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= data.servicos.length) return;
    const nome = data.servicos[i].nome;
    const ok = await withSave('Salvando a nova ordem...', async () => {
      [data.servicos[i], data.servicos[j]] = [data.servicos[j], data.servicos[i]];
      await saveData(`Reordenar: ${nome}`);
    });
    if (ok) toast('Ordem atualizada.');
  }

  async function remove(i) {
    const s = data.servicos[i];
    if (!confirm(`Excluir "${s.nome}"? A foto também será apagada do repositório.`)) return;
    const ok = await withSave('Excluindo...', async () => {
      data.servicos.splice(i, 1);
      await saveData(`Excluir moto: ${s.nome}`);
      await deleteImageIfUnused(s.imagem);
    });
    if (ok) toast('Moto excluída.');
  }

  /* ---------- editor ---------- */
  const dlg = $('#editor');
  const form = $('#form-moto');

  function setPreview(src) {
    const box = $('#photo-preview');
    box.textContent = '';
    if (src) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = src;
      box.append(img);
    } else {
      box.innerHTML = '<i class="bi bi-image" aria-hidden="true"></i>';
    }
  }

  function openEditor(index) {
    editingIndex = index;
    pendingBlob = null;
    form.reset();
    const s = index >= 0 ? data.servicos[index] : null;
    $('#editor-title').textContent = s ? 'Editar moto' : 'Adicionar moto';
    form.nome.value = s?.nome || '';
    form.fabricante.value = s?.fabricante || '';
    form.ano.value = s?.ano || '';
    form.servico.value = s?.servico || '';
    setPreview(s?.imagem ? rawUrl(s.imagem) : '');
    $('#photo-label').textContent = s?.imagem ? 'Trocar foto' : 'Escolher foto';
    dlg.showModal();
    form.nome.focus();
  }

  $('#photo-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      pendingBlob = await shrinkImage(file);
      setPreview(URL.createObjectURL(pendingBlob));
      $('#photo-label').textContent = 'Trocar foto';
    } catch (err) {
      pendingBlob = null;
      toast(err.message || 'Não foi possível usar essa foto.', 'error');
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = form.nome.value.trim();
    const editing = editingIndex >= 0;
    const current = editing ? data.servicos[editingIndex] : null;

    if (!nome) return;
    if (!pendingBlob && !current?.imagem) { toast('Escolha uma foto para a moto.', 'error'); return; }

    let oldImage = null;
    const ok = await withSave('Salvando no GitHub...', async () => {
      let imagem = current?.imagem || '';
      if (pendingBlob) {
        const path = await uploadImage(pendingBlob, nome);
        if (current?.imagem) oldImage = current.imagem;
        imagem = path;
      }
      const id = current?.id || `${slugify(nome)}-${Date.now().toString(36)}`;
      const item = {
        id,
        nome,
        fabricante: form.fabricante.value.trim(),
        ano: form.ano.value.trim(),
        servico: form.servico.value.trim(),
        imagem,
      };
      if (editing) data.servicos[editingIndex] = item;
      else data.servicos.unshift(item);            // novas motos aparecem primeiro
      await saveData(`${editing ? 'Editar' : 'Adicionar'} moto: ${nome}`);
      if (oldImage && oldImage !== imagem) await deleteImageIfUnused(oldImage);
    });

    if (ok) {
      dlg.close();
      toast(editing ? 'Moto atualizada.' : 'Moto adicionada.');
    }
  });

  $('#btn-cancel').addEventListener('click', () => dlg.close());
  $('#btn-add').addEventListener('click', () => openEditor(-1));
  $('#btn-reload').addEventListener('click', async () => {
    busy(true, 'Atualizando...');
    try { await loadData(); render(); toast('Lista atualizada.'); }
    catch (err) { toast(friendly(err), 'error'); }
    finally { busy(false); }
  });

  /* ---------- conexão ---------- */
  function showApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#btn-logout').hidden = false;
    render();
  }

  function showLogin() {
    $('#login').hidden = false;
    $('#app').hidden = true;
    $('#btn-logout').hidden = true;
  }

  async function connect(config, remember) {
    cfg = config;
    busy(true, 'Conectando...');
    try {
      await loadData();
      const store = remember ? localStorage : sessionStorage;
      localStorage.removeItem(STORE_KEY);
      sessionStorage.removeItem(STORE_KEY);
      store.setItem(STORE_KEY, JSON.stringify(cfg));
      showApp();
      return true;
    } catch (err) {
      cfg = null;
      toast(friendly(err), 'error');
      return false;
    } finally {
      busy(false);
    }
  }

  $('#form-login').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    connect({
      owner: f.owner.value.trim(),
      repo: f.repo.value.trim(),
      branch: f.branch.value.trim() || 'main',
      token: f.token.value.trim(),
    }, f.remember.checked);
  });

  $('#btn-logout').addEventListener('click', () => {
    localStorage.removeItem(STORE_KEY);
    sessionStorage.removeItem(STORE_KEY);
    cfg = null;
    $('#form-login').token.value = '';
    showLogin();
  });

  // Reconecta sozinho se já houver dados salvos neste navegador
  const saved = localStorage.getItem(STORE_KEY) || sessionStorage.getItem(STORE_KEY);
  if (saved) {
    try {
      const c = JSON.parse(saved);
      const f = $('#form-login');
      f.owner.value = c.owner; f.repo.value = c.repo; f.branch.value = c.branch;
      connect(c, !!localStorage.getItem(STORE_KEY));
    } catch (_) { showLogin(); }
  }
})();

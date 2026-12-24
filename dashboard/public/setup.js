(() => {
  const SECTION_TITLES = {
    quick: 'Quick Setup 1-Klik',
    security: 'Keamanan & AutoMod',
    verify: 'Verifikasi 2.0',
    welcome: 'Welcome & Leave',
    engagement: 'Starboard, Drop & Menfess',
    ticket_voice: 'Tiket & Temp Voice',
  };

  const state = {
    user: null,
    guilds: [],
    activeGuildId: null,
    guildData: null,
    originalConfig: {},
    dirty: {},
    activeSection: 'quick',
    toastTimer: null,
  };

  const $ = (id) => document.getElementById(id);

  function showToast(message, type = 'success') {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.className = `toast is-${type}`;
    el.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 4000);
  }

  function applyTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('setup_studio_theme', next);
    const btn = $('theme-toggle-btn');
    if (btn) btn.textContent = next === 'dark' ? 'Tema: Gelap' : 'Tema: Terang';
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Permintaan gagal (${res.status})`);
    }
    return data;
  }

  function setDrawerOpen(open) {
    const sidebar = $('sidebar');
    const backdrop = $('drawer-backdrop');
    if (!sidebar || !backdrop) return;
    sidebar.classList.toggle('is-open', open);
    backdrop.hidden = !open;
  }

  function switchSection(sectionKey) {
    state.activeSection = sectionKey;
    $('section-title').textContent = SECTION_TITLES[sectionKey] || 'Pengaturan Server';
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.section === sectionKey);
    });
    document.querySelectorAll('.panel-section').forEach((sec) => {
      sec.classList.toggle('is-visible', sec.dataset.panel === sectionKey);
    });
    setDrawerOpen(false);
  }

  function setViewState(view, errorMsg = '') {
    $('state-loading').hidden = view !== 'loading';
    $('state-empty').hidden = view !== 'empty';
    $('state-error').hidden = view !== 'error';
    $('sections-wrap').hidden = view !== 'ready';
    if (view === 'error') {
      $('state-error-msg').textContent = errorMsg || 'Gagal mengambil data server.';
    }
  }

  function updateSaveBar() {
    const count = Object.keys(state.dirty).length;
    $('dirty-count').textContent = String(count);
    $('save-bar').hidden = count === 0;
  }

  function fillSelect(selectEl, items, prefix, selectedVal) {
    selectEl.innerHTML = '';
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = 'Belum dipilih';
    selectEl.appendChild(emptyOpt);

    for (const item of items || []) {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = `${prefix}${item.name}`;
      if (item.id === selectedVal) opt.selected = true;
      selectEl.appendChild(opt);
    }
  }

  function populateForm(guildData) {
    const cfg = guildData.config || {};
    const textChannels = guildData.channels?.text || guildData.textChannels || [];
    const voiceChannels = guildData.channels?.voice || guildData.voiceChannels || [];
    const categories = guildData.channels?.categories || guildData.categories || [];
    const roles = guildData.roles || [];

    state.originalConfig = { ...cfg };
    state.dirty = {};
    updateSaveBar();

    document.querySelectorAll('.js-text-channel-select').forEach((el) => {
      const key = el.dataset.key;
      fillSelect(el, textChannels, '#', key ? cfg[key] : '');
    });
    document.querySelectorAll('.js-voice-channel-select').forEach((el) => {
      const key = el.dataset.key;
      fillSelect(el, voiceChannels, '🔊 ', key ? cfg[key] : '');
    });
    document.querySelectorAll('.js-category-select').forEach((el) => {
      const key = el.dataset.key;
      fillSelect(el, categories, '📁 ', key ? cfg[key] : '');
    });
    document.querySelectorAll('.js-role-select').forEach((el) => {
      const key = el.dataset.key;
      fillSelect(el, roles, '@', key ? cfg[key] : '');
    });

    document.querySelectorAll('[data-key]').forEach((el) => {
      const key = el.dataset.key;
      if (el.type === 'checkbox') {
        el.checked = Boolean(cfg[key]);
      } else if (el.tagName === 'SELECT') {
        el.value = cfg[key] ?? '';
      } else {
        el.value = cfg[key] !== undefined && cfg[key] !== null ? String(cfg[key]) : '';
      }
    });

    const firstDropChan = Array.isArray(cfg.chatDropChannels) && cfg.chatDropChannels[0] ? cfg.chatDropChannels[0] : '';
    const targetDropSel = $('cfg-chatDropTargetChannel');
    if (targetDropSel) targetDropSel.value = firstDropChan;
    const dropChanSel = $('spawn-drop-channel');
    if (dropChanSel && firstDropChan) dropChanSel.value = firstDropChan;
  }

  async function loadGuild(guildId) {
    if (!guildId) return;
    state.activeGuildId = guildId;
    setViewState('loading');
    $('quick-setup-result').hidden = true;

    try {
      const data = await apiJson(`/api/guild/${encodeURIComponent(guildId)}`);
      state.guildData = data;
      const guildSummary = state.guilds.find((g) => g.id === guildId);
      $('active-guild-meta').textContent = guildSummary
        ? `${guildSummary.name} | ${guildSummary.memberCount} anggota`
        : `Server ID ${guildId}`;
      populateForm(data);
      setViewState('ready');
    } catch (err) {
      setViewState('error', err.message);
    }
  }

  async function loadBotStatus() {
    try {
      const status = await apiJson('/api/status');
      const authStrip = $('auth-bot-status');
      if (authStrip) {
        authStrip.classList.toggle('is-online', Boolean(status.online));
        authStrip.lastElementChild.textContent = status.online
          ? `${status.tag} Online | ${status.guildsCount} server | Ping ${status.ping}ms`
          : 'Bot sedang offline';
      }
      if ($('sidebar-bot-name')) $('sidebar-bot-name').textContent = status.tag || 'Setup Studio';
      if ($('sidebar-bot-ping')) $('sidebar-bot-ping').textContent = status.online ? `Online | ${status.ping}ms` : 'Offline';
    } catch (_) {
      if ($('sidebar-bot-ping')) $('sidebar-bot-ping').textContent = 'Status tidak tersedia';
    }
  }

  async function saveChanges() {
    if (!state.activeGuildId || Object.keys(state.dirty).length === 0) return;
    const saveBtn = $('save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Menyimpan...';

    try {
      const res = await apiJson(`/api/guild/${encodeURIComponent(state.activeGuildId)}/config`, {
        method: 'POST',
        body: JSON.stringify(state.dirty),
      });
      const mergedCfg = { ...state.originalConfig, ...(res.config || state.dirty) };
      state.originalConfig = mergedCfg;
      if (state.guildData) state.guildData.config = mergedCfg;
      state.dirty = {};
      updateSaveBar();
      showToast(res.message || 'Konfigurasi berhasil disimpan!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Simpan Perubahan';
    }
  }

  async function runQuickPreset(presetKey, btnEl) {
    if (!state.activeGuildId) return;
    const origText = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = 'Menjalankan...';

    try {
      const res = await apiJson(`/api/guild/${encodeURIComponent(state.activeGuildId)}/quick-setup`, {
        method: 'POST',
        body: JSON.stringify({ preset: presetKey }),
      });

      const listEl = $('quick-result-list');
      listEl.innerHTML = '';
      $('quick-result-title').textContent = res.message || 'Quick Setup berhasil diterapkan';

      for (const line of res.enabledFeatures || []) {
        const li = document.createElement('li');
        li.textContent = line.replace(/\*\*/g, '');
        listEl.appendChild(li);
      }
      $('quick-setup-result').hidden = false;
      showToast(res.message || 'Quick Setup selesai!', 'success');
      await loadGuild(state.activeGuildId);
      $('quick-setup-result').hidden = false;
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = origText;
    }
  }

  function bindEvents() {
    $('theme-toggle-btn')?.addEventListener('click', toggleTheme);
    $('auth-theme-btn')?.addEventListener('click', toggleTheme);

    $('open-drawer-btn')?.addEventListener('click', () => setDrawerOpen(true));
    $('close-drawer-btn')?.addEventListener('click', () => setDrawerOpen(false));
    $('drawer-backdrop')?.addEventListener('click', () => setDrawerOpen(false));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    });

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchSection(btn.dataset.section));
    });

    $('guild-select')?.addEventListener('change', (e) => {
      loadGuild(e.target.value);
    });

    $('reload-guild-btn')?.addEventListener('click', () => {
      if (state.activeGuildId) loadGuild(state.activeGuildId);
    });

    $('empty-retry-btn')?.addEventListener('click', bootstrap);
    $('error-retry-btn')?.addEventListener('click', () => {
      if (state.activeGuildId) loadGuild(state.activeGuildId);
      else bootstrap();
    });

    // Track dirty state across all config inputs
    document.querySelectorAll('[data-key]').forEach((el) => {
      const eventName = el.type === 'text' || el.type === 'number' ? 'input' : 'change';
      el.addEventListener(eventName, () => {
        const key = el.dataset.key;
        let val;
        if (el.type === 'checkbox') val = el.checked;
        else if (el.dataset.type === 'number') val = el.value === '' ? 0 : Number(el.value);
        else val = el.value || null;

        state.dirty[key] = val;
        updateSaveBar();
      });
    });

    $('save-btn')?.addEventListener('click', saveChanges);
    $('discard-btn')?.addEventListener('click', () => {
      if (state.guildData) {
        populateForm(state.guildData);
        showToast('Perubahan dibatalkan.', 'success');
      }
    });

    document.querySelectorAll('.js-quick-preset').forEach((btn) => {
      btn.addEventListener('click', () => runQuickPreset(btn.dataset.preset, btn));
    });

    $('deploy-verify-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        if (Object.keys(state.dirty).length > 0) await saveChanges();
        const res = await apiJson(`/api/guild/${encodeURIComponent(state.activeGuildId)}/deploy-verify`, {
          method: 'POST',
          body: JSON.stringify({ channelId: $('cfg-verifyChannel').value || undefined }),
        });
        showToast(res.message || 'Panel Verifikasi berhasil dikirim!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    $('deploy-confession-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        if (Object.keys(state.dirty).length > 0) await saveChanges();
        const res = await apiJson(`/api/guild/${encodeURIComponent(state.activeGuildId)}/deploy-confession`, {
          method: 'POST',
          body: JSON.stringify({ channelId: $('cfg-confessionChannel').value || undefined }),
        });
        showToast(res.message || 'Panel Menfess berhasil dikirim!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.querySelectorAll('.js-drop-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const interval = Number(btn.dataset.interval);
        const cooldown = Number(btn.dataset.cooldown);
        $('cfg-chatDropInterval').value = String(interval);
        $('cfg-chatDropCooldownSec').value = String(cooldown);
        state.dirty.chatDropInterval = interval;
        state.dirty.chatDropCooldownSec = cooldown;
        state.dirty.chatDropEnabled = true;
        $('cfg-chatDropEnabled').checked = true;
        updateSaveBar();
        showToast('Preset frekuensi Chat Drop diterapkan. Klik Simpan Perubahan.', 'success');
      });
    });

    $('cfg-chatDropTargetChannel')?.addEventListener('change', (e) => {
      const val = e.target.value;
      state.dirty.chatDropChannels = val ? [val] : [];
      updateSaveBar();
    });

    $('spawn-chatdrop-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const res = await apiJson(`/api/guild/${encodeURIComponent(state.activeGuildId)}/spawn-chatdrop`, {
          method: 'POST',
          body: JSON.stringify({
            channelId: $('spawn-drop-channel').value || undefined,
            mode: $('spawn-drop-mode').value || undefined,
          }),
        });
        showToast(res.message || 'Peti harta karun berhasil dijatuhkan!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    $('logout-btn')?.addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
      window.location.reload();
    });
  }

  async function bootstrap() {
    applyTheme(localStorage.getItem('setup_studio_theme') || 'dark');
    loadBotStatus();

    try {
      const auth = await apiJson('/api/auth/me');
      if (!auth?.authenticated) {
        $('auth-screen').hidden = false;
        $('app-shell').hidden = true;
        return;
      }

      state.user = auth.user;
      $('user-name').textContent = auth.user?.username || 'Admin';
      $('auth-screen').hidden = true;
      $('app-shell').hidden = false;

      setViewState('loading');
      const guilds = await apiJson('/api/guilds');
      state.guilds = Array.isArray(guilds) ? guilds : [];

      if (state.guilds.length === 0) {
        $('active-guild-meta').textContent = 'Tidak ada server';
        setViewState('empty');
        return;
      }

      const sel = $('guild-select');
      sel.innerHTML = '';
      for (const g of state.guilds) {
        const opt = document.createElement('option');
        opt.value = g.id;
        opt.textContent = g.name;
        sel.appendChild(opt);
      }

      await loadGuild(state.guilds[0].id);
    } catch (err) {
      $('auth-screen').hidden = false;
      $('app-shell').hidden = true;
    }
  }

  bindEvents();
  bootstrap();
})();

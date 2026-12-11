/**
 * BOTDISCORD MODERN WEB DASHBOARD - CLIENT APP SCRIPT
 * Handles real-time metrics, guild switching, config saving,
 * live Discord embed simulator & editor, templates, and role permissions.
 */

// State
let currentGuildId = null;
let currentGuildData = null;
let botStatus = null;
let embedEditorMode = 'new'; // 'new' | 'edit'

// DOM Elements - Metrics & Header
const serverSelect = document.getElementById('server-select');
const topBotName = document.getElementById('top-bot-name');
const topPing = document.getElementById('top-ping');
const topRam = document.getElementById('top-ram');
const topUptime = document.getElementById('top-uptime');

// Discord OAuth2 Auth Elements
const btnDiscordLogin = document.getElementById('btn-discord-login');
const userProfileBadge = document.getElementById('user-profile-badge');
const userAvatarImg = document.getElementById('user-avatar-img');
const userUsername = document.getElementById('user-username');
const btnLogout = document.getElementById('btn-logout');

const sidebarGuildCard = document.getElementById('sidebar-guild-card');
const guildAvatar = document.getElementById('guild-avatar');
const guildName = document.getElementById('guild-name');
const guildMembers = document.getElementById('guild-members');

const cardGuildsCount = document.getElementById('card-guilds-count');
const cardMembersCount = document.getElementById('card-members-count');
const cardPing = document.getElementById('card-ping');
const cardRam = document.getElementById('card-ram');

const badgeVerifyStatus = document.getElementById('badge-verify-status');
const badgeSecurityStatus = document.getElementById('badge-security-status');
const badgeVoiceStatus = document.getElementById('badge-voice-status');

const navItems = document.querySelectorAll('.nav-item');
const tabPanels = document.querySelectorAll('.tab-panel');
const btnRefreshData = document.getElementById('btn-refresh-data');
const toastContainer = document.getElementById('toast-container');

// Forms & Action Buttons
const formVerify = document.getElementById('form-verify');
const btnDeployVerify = document.getElementById('btn-deploy-verify');
const formSecurity = document.getElementById('form-security');
const formVoice = document.getElementById('form-voice');
const btnSendEmbed = document.getElementById('btn-send-embed');
const btnUpdateEmbed = document.getElementById('btn-update-embed');

// Embed Simulator Elements
const modeTabNew = document.getElementById('mode-tab-new');
const modeTabEdit = document.getElementById('mode-tab-edit');
const editMessageBox = document.getElementById('edit-message-box');
const embedEditMsgId = document.getElementById('embed-edit-msg-id');
const btnFetchMessage = document.getElementById('btn-fetch-message');
const btnQuickLoadVerify = document.getElementById('btn-quick-load-verify');
const embedTemplateSelect = document.getElementById('embed-template-select');

const embedTargetChannel = document.getElementById('embed-target-channel');
const embedTitle = document.getElementById('embed-title');
const embedColor = document.getElementById('embed-color');
const embedColorText = document.getElementById('embed-color-text');
const embedDesc = document.getElementById('embed-desc');
const embedAuthor = document.getElementById('embed-author');
const embedFooter = document.getElementById('embed-footer');
const embedThumbnail = document.getElementById('embed-thumbnail');
const embedImage = document.getElementById('embed-image');

// Simulator DOM
const previewChanName = document.getElementById('preview-chan-name');
const simBotName = document.getElementById('sim-bot-name');
const simAvatar = document.getElementById('sim-avatar');
const simEmbedCard = document.getElementById('sim-embed-card');
const simAuthorText = document.getElementById('sim-author-text');
const simTitleText = document.getElementById('sim-title-text');
const simDescText = document.getElementById('sim-desc-text');
const simFooterText = document.getElementById('sim-footer-text');
const simThumbnailImg = document.getElementById('sim-thumbnail-img');
const simBannerImg = document.getElementById('sim-banner-img');

// Roles Table
const rolesTableBody = document.getElementById('roles-table-body');

// ====================================================================
// INITIALIZATION
// ====================================================================
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initEmbedSimulator();
  initFormSubmissions();
  initStudioEvents();
  initNewFeatureListeners();

  // Modern Ergonomic Dashboard Enhancements
  initSpotlightSearch();
  initFloatingSaveBar();
  initPaletteSwatches();
  initTagPills();
  initQuickPresets();
  initMobileSidebar();
  initReactionRolesWebModule();
  initActivityWebModule();
  initDashboardMvpModules();
  initMilestone7DashboardModules();

  // Load Auth Status, Bot Status & Guilds
  (async () => {
    await checkAuthStatus();
    fetchBotStatus();
    fetchGuilds();
  })();

  // Periodic status update every 5 seconds
  setInterval(fetchBotStatus, 5000);

  // Manual Refresh
  if (btnRefreshData) {
    btnRefreshData.addEventListener('click', () => {
      fetchBotStatus();
      if (currentGuildId) loadGuildDetails(currentGuildId);
      showToast('Data berhasil diperbarui!', 'success');
    });
  }
});

// ====================================================================
// CENTRALIZED API CLIENT
// ====================================================================
class ApiClient {
  static async request(url, options = {}) {
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    };

    if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
      config.body = JSON.stringify(config.body);
    }

    try {
      const res = await fetch(url, config);

      if (res.status === 401) {
        showToast('Sesi Anda telah berakhir. Silakan login kembali.', 'error');
        if (btnDiscordLogin) btnDiscordLogin.classList.remove('hidden');
        if (userProfileBadge) userProfileBadge.classList.add('hidden');
        throw new Error('Unauthorized');
      }

      if (!res.ok) {
        let errorMsg = `HTTP Error ${res.status}`;
        try {
          const errData = await res.json();
          errorMsg = errData.error || errData.message || errorMsg;
        } catch (_) {
          const text = await res.text();
          if (text) errorMsg = text;
        }
        throw new Error(errorMsg);
      }

      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        return await res.json();
      }
      return await res.text();
    } catch (err) {
      console.error(`[ApiClient Error] ${options.method || 'GET'} ${url}:`, err);
      throw err;
    }
  }

  static get(url, options = {}) {
    return this.request(url, { ...options, method: 'GET' });
  }

  static post(url, body, options = {}) {
    return this.request(url, { ...options, method: 'POST', body });
  }

  static put(url, body, options = {}) {
    return this.request(url, { ...options, method: 'PUT', body });
  }

  static delete(url, options = {}) {
    return this.request(url, { ...options, method: 'DELETE' });
  }
}
window.ApiClient = ApiClient;

// ====================================================================
// DISCORD OAUTH2 AUTH STATUS
// ====================================================================
async function checkAuthStatus() {
  try {
    const res = await fetch('/api/auth/me');
    if (!res.ok) return false;
    const data = await res.json();
    if (data.authenticated && data.user) {
      if (btnDiscordLogin) btnDiscordLogin.classList.add('hidden');
      if (userProfileBadge) userProfileBadge.classList.remove('hidden');
      if (userAvatarImg) userAvatarImg.src = data.user.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png';
      if (userUsername) userUsername.textContent = data.user.username;
      if (btnLogout) {
        btnLogout.onclick = async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          window.location.reload();
        };
      }
      return true;
    } else {
      if (btnDiscordLogin) btnDiscordLogin.classList.remove('hidden');
      if (userProfileBadge) userProfileBadge.classList.add('hidden');
      return false;
    }
  } catch (err) {
    console.error('Check auth error:', err);
    return false;
  }
}

// ====================================================================
// TOAST NOTIFICATIONS (SVG ICONS & ACCESSIBLE)
// ====================================================================
function showToast(message, type = 'info') {
  if (!toastContainer) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const iconName = type === 'success' ? 'check' : type === 'error' ? 'alertCircle' : 'info';
  const iconHtml = window.AppIcons
    ? window.AppIcons.render(iconName, 18)
    : (type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ');

  toast.innerHTML = `
    <span class="toast-icon">${iconHtml}</span>
    <span class="toast-text">${message}</span>
  `;

  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(30px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ====================================================================
// NAVIGATION & TAB SWITCHING
// ====================================================================
function initNavigation() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      const targetTab = item.getAttribute('data-tab');
      switchTab(targetTab);
    });
  });
}

function switchTab(tabName) {
  const allNavs = document.querySelectorAll('.nav-item');
  const allPanels = document.querySelectorAll('.tab-panel');
  allNavs.forEach(item => {
    item.classList.toggle('active', item.getAttribute('data-tab') === tabName);
  });

  allPanels.forEach(panel => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });

  if (tabName === 'activity') {
    loadActivityData();
  }

  if (tabName === 'health-backup') {
    loadHealthAndBackupData(currentGuildId);
  }

  if (currentGuildId) {
    if (tabName === 'overview') loadGuildOverview(currentGuildId);
    if (tabName === 'modules') loadGuildModules(currentGuildId);
    if (tabName === 'channels-roles') loadChannelsRoles(currentGuildId);
    if (tabName === 'tickets') loadTickets(currentGuildId);
    if (tabName === 'giveaways') loadGiveaways(currentGuildId);
    if (tabName === 'suggestions') loadSuggestions(currentGuildId);
    if (tabName === 'announcements') updateAnnouncementSimulator();
    if (tabName === 'reactionroles') loadReactionRolesList(currentGuildId);
    if (tabName === 'embed') {
      if (typeof loadStudioTemplates === 'function') loadStudioTemplates(currentGuildId);
    }
    if (tabName === 'leveling') loadLevelingData(currentGuildId);
    if (tabName === 'automation') loadAutomationData(currentGuildId);
    if (tabName === 'analytics') loadAnalyticsData(currentGuildId);
  }

  // Dynamically populate any newly visible SVG icons
  if (window.AppIcons && typeof window.AppIcons.replacePlaceholders === 'function') {
    window.AppIcons.replacePlaceholders();
  }
}

// ====================================================================
// BOT STATUS & METRICS
// ====================================================================
async function fetchBotStatus() {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) throw new Error('Gagal memuat status bot');
    const data = await res.json();
    botStatus = data;

    if (topBotName) topBotName.textContent = data.tag ? data.tag.split('#')[0] : 'BotDiscord';
    if (simBotName) simBotName.textContent = data.tag ? data.tag.split('#')[0] : 'BotDiscord';
    if (topPing) topPing.textContent = `${data.ping}ms`;
    if (topRam) topRam.textContent = `${data.ramMb} MB`;
    if (topUptime) topUptime.textContent = data.uptime;

    if (cardGuildsCount) cardGuildsCount.textContent = data.guildsCount;
    if (cardMembersCount) cardMembersCount.textContent = data.totalMembers;
    if (cardPing) cardPing.textContent = `${data.ping}ms`;
    if (cardRam) cardRam.textContent = `${data.ramMb} MB`;

    if (data.avatar && simAvatar) {
      simAvatar.style.backgroundImage = `url('${data.avatar}')`;
      simAvatar.textContent = '';
    }
  } catch (err) {
    console.error('Fetch status error:', err);
  }
}

// ====================================================================
// GUILD LIST & SWITCHING
// ====================================================================
async function fetchGuilds() {
  try {
    const res = await fetch('/api/guilds');
    if (res.status === 401) {
      serverSelect.innerHTML = '<option value="">Silakan Login Discord untuk Mengelola Server</option>';
      return;
    }
    if (!res.ok) throw new Error('Gagal memuat daftar server');
    const guilds = await res.json();

    if (!Array.isArray(guilds) || guilds.length === 0) {
      serverSelect.innerHTML = '<option value="">Tidak ada server yang dapat Anda kelola</option>';
      return;
    }

    serverSelect.innerHTML = '';
    guilds.forEach(g => {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = `${g.name} (${g.memberCount} members)`;
      serverSelect.appendChild(opt);
    });

    // Restore selected guild from localStorage or default to first
    const savedGuildId = localStorage.getItem('botdiscord_active_guild');
    const activeGuild = guilds.find(g => g.id === savedGuildId) || guilds[0];

    serverSelect.value = activeGuild.id;
    currentGuildId = activeGuild.id;
    loadGuildDetails(activeGuild.id);

    serverSelect.onchange = (e) => {
      currentGuildId = e.target.value;
      localStorage.setItem('botdiscord_active_guild', currentGuildId);
      loadGuildDetails(currentGuildId);
    };
  } catch (err) {
    console.error('Fetch guilds error:', err);
    showToast('Gagal memuat daftar server Discord.', 'error');
  }
}

// ====================================================================
// LOAD GUILD DETAILS & POPULATE FORMS
// ====================================================================
async function loadGuildDetails(guildId) {
  if (!guildId) return;

  try {
    const res = await fetch(`/api/guild/${guildId}`);
    if (!res.ok) throw new Error('Gagal mengambil data detail server');
    const data = await res.json();
    currentGuildData = data;

    // Update Sidebar Guild Card
    if (guildName) guildName.textContent = data.name;
    if (guildMembers) guildMembers.textContent = `${data.memberCount} Anggota`;
    if (guildAvatar) {
      if (data.icon) {
        guildAvatar.style.backgroundImage = `url('${data.icon}')`;
        guildAvatar.textContent = '';
      } else {
        guildAvatar.style.backgroundImage = 'none';
        guildAvatar.textContent = data.name.charAt(0).toUpperCase();
      }
    }

    // Populate Channel Selectors
    populateChannelDropdowns(data.channels);

    // Populate Roles Selectors
    populateRoleDropdowns(data.roles);

    // Populate Forms with saved config
    populateSavedConfig(data.config);

    // Render Roles & Permissions Table
    renderRolesTable(data.roles);

    // Load Core Dashboard MVP Data
    loadGuildOverview(guildId);
    loadGuildModules(guildId);
    loadChannelsRoles(guildId);

    // Load New Sub-Systems Data
    loadTickets(guildId);
    loadGiveaways(guildId);
    loadSuggestions(guildId);
    updateAnnouncementSimulator();
    loadReactionRolesList(guildId);
    if (typeof loadStudioTemplates === 'function') loadStudioTemplates(guildId);

  } catch (err) {
    console.error('Load guild details error:', err);
    showToast('Gagal memuat detail konfigurasi server.', 'error');
  }
}

function populateChannelDropdowns(channels) {
  const textChannels = channels.text || [];
  const voiceChannels = channels.voice || [];
  const categories = channels.categories || [];

  // 1. Verify Channel
  const verifyChanSelect = document.getElementById('cfg-verify-channel');
  verifyChanSelect.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
  textChannels.forEach(c => {
    verifyChanSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
  });

  // 2. Exempt Channels (Multiple)
  const exemptSelect = document.getElementById('cfg-exempt-channels');
  exemptSelect.innerHTML = '';
  textChannels.forEach(c => {
    exemptSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
  });

  // 3. Log Channels (Mod, Msg, Voice, Server, Join, Leave, Verify, General)
  const logModSelect = document.getElementById('cfg-log-mod-channel');
  if (logModSelect) {
    logModSelect.innerHTML = '<option value="">Mengikuti Log Umum...</option>';
    textChannels.forEach(c => {
      logModSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  const logMsgSelect = document.getElementById('cfg-log-msg-channel');
  if (logMsgSelect) {
    logMsgSelect.innerHTML = '<option value="">Mengikuti Log Umum...</option>';
    textChannels.forEach(c => {
      logMsgSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  const logVoiceSelect = document.getElementById('cfg-log-voice-channel');
  if (logVoiceSelect) {
    logVoiceSelect.innerHTML = '<option value="">Mengikuti Log Umum...</option>';
    textChannels.forEach(c => {
      logVoiceSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  const logServerSelect = document.getElementById('cfg-log-server-channel');
  if (logServerSelect) {
    logServerSelect.innerHTML = '<option value="">Mengikuti Log Umum...</option>';
    textChannels.forEach(c => {
      logServerSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  const logJoinSelect = document.getElementById('cfg-log-join-channel');
  if (logJoinSelect) {
    logJoinSelect.innerHTML = '<option value="">Mengikuti Log Umum...</option>';
    textChannels.forEach(c => {
      logJoinSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  const logLeaveSelect = document.getElementById('cfg-log-leave-channel');
  if (logLeaveSelect) {
    logLeaveSelect.innerHTML = '<option value="">Mengikuti Log Umum...</option>';
    textChannels.forEach(c => {
      logLeaveSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  const logVerifySelect = document.getElementById('cfg-log-verify-channel');
  if (logVerifySelect) {
    logVerifySelect.innerHTML = '<option value="">Mengikuti Log Umum...</option>';
    textChannels.forEach(c => {
      logVerifySelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  const logChanSelect = document.getElementById('cfg-log-channel');
  if (logChanSelect) {
    logChanSelect.innerHTML = '<option value="">Nonaktifkan Log...</option>';
    textChannels.forEach(c => {
      logChanSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  // 4. Trap Channel
  const trapChanSelect = document.getElementById('cfg-trap-channel');
  trapChanSelect.innerHTML = '<option value="">Nonaktifkan Trap...</option>';
  textChannels.forEach(c => {
    trapChanSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
  });

  // 5. Voice Hub Channel (Voice)
  const voiceHubSelect = document.getElementById('cfg-voice-hub');
  voiceHubSelect.innerHTML = '<option value="">Pilih Saluran Suara...</option>';
  voiceChannels.forEach(c => {
    voiceHubSelect.innerHTML += `<option value="${c.id}">🔊 ${c.name}</option>`;
  });

  // 6. Voice Category
  const voiceCatSelect = document.getElementById('cfg-voice-category');
  voiceCatSelect.innerHTML = '<option value="">Mengikuti Letak Master Hub...</option>';
  categories.forEach(c => {
    voiceCatSelect.innerHTML += `<option value="${c.id}">📁 ${c.name}</option>`;
  });

  // 7. Welcome Channel
  const welcomeChanSelect = document.getElementById('cfg-welcome-channel');
  if (welcomeChanSelect) {
    welcomeChanSelect.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
    textChannels.forEach(c => {
      welcomeChanSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  // 8. Leave Channel
  const leaveChanSelect = document.getElementById('cfg-leave-channel');
  if (leaveChanSelect) {
    leaveChanSelect.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
    textChannels.forEach(c => {
      leaveChanSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  // 9. Embed Target Channel
  if (embedTargetChannel) {
    embedTargetChannel.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
    textChannels.forEach(c => {
      embedTargetChannel.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
    if (textChannels.length > 0) {
      embedTargetChannel.value = textChannels[0].id;
      if (previewChanName) previewChanName.textContent = textChannels[0].name;
    }
  }

  // 10. Ticket Panel Channel & Category
  const ticketChan = document.getElementById('ticket-panel-channel');
  if (ticketChan) {
    ticketChan.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
    textChannels.forEach(c => {
      ticketChan.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  const ticketCat = document.getElementById('ticket-category');
  if (ticketCat) {
    ticketCat.innerHTML = '<option value="">(Opsional) Otomatis / Di Luar Kategori</option>';
    categories.forEach(c => {
      ticketCat.innerHTML += `<option value="${c.id}">📁 ${c.name}</option>`;
    });
  }

  // 11. Giveaway Channel
  const gaChan = document.getElementById('giveaway-channel');
  if (gaChan) {
    gaChan.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
    textChannels.forEach(c => {
      gaChan.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  // 12. Suggestion Channel
  const sugChan = document.getElementById('suggestion-channel-select');
  if (sugChan) {
    sugChan.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
    textChannels.forEach(c => {
      sugChan.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  // 13. Announcement Target Channel
  const annChan = document.getElementById('ann-target-channel');
  if (annChan) {
    annChan.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
    textChannels.forEach(c => {
      annChan.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
    if (textChannels.length > 0) annChan.value = textChannels[0].id;
  }

  // 14. Poll Target Channel
  const pollChan = document.getElementById('poll-target-channel');
  if (pollChan) {
    pollChan.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
    textChannels.forEach(c => {
      pollChan.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
    if (textChannels.length > 0) pollChan.value = textChannels[0].id;
  }

  // 15. Reaction Role Target Channel
  const rrChan = document.getElementById('rr-channel');
  if (rrChan) {
    rrChan.innerHTML = '<option value="">Pilih Saluran Teks...</option>';
    textChannels.forEach(c => {
      rrChan.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
    if (textChannels.length > 0) rrChan.value = textChannels[0].id;
  }

  // 16. Automation Rule Target Channel
  const ruleChan = document.getElementById('rule-channel-select');
  if (ruleChan) {
    ruleChan.innerHTML = '<option value="">Pilih Saluran...</option>';
    textChannels.forEach(c => {
      ruleChan.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }

  // 17. Integration Endpoint Target Channel
  const endpointChan = document.getElementById('endpoint-channel-select');
  if (endpointChan) {
    endpointChan.innerHTML = '<option value="">Pilih Saluran...</option>';
    textChannels.forEach(c => {
      endpointChan.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
    });
  }
}

function populateRoleDropdowns(roles) {
  const verifyRoleSelect = document.getElementById('cfg-verify-role');
  if (verifyRoleSelect) {
    verifyRoleSelect.innerHTML = '<option value="">Pilih Role...</option>';
    roles.forEach(r => {
      verifyRoleSelect.innerHTML += `<option value="${r.id}">@ ${r.name}</option>`;
    });
  }

  const verifyRemoveRoleSelect = document.getElementById('cfg-verify-remove-role');
  if (verifyRemoveRoleSelect) {
    verifyRemoveRoleSelect.innerHTML = '<option value="">Tidak Ada (Hanya Beri Role Hadiah)</option>';
    roles.forEach(r => {
      verifyRemoveRoleSelect.innerHTML += `<option value="${r.id}">@ ${r.name}</option>`;
    });
  }

  const welcomeRoleSelect = document.getElementById('cfg-welcome-auto-role');
  if (welcomeRoleSelect) {
    welcomeRoleSelect.innerHTML = '<option value="">Tidak Ada (Nonaktif)</option>';
    roles.forEach(r => {
      welcomeRoleSelect.innerHTML += `<option value="${r.id}">@ ${r.name}</option>`;
    });
  }

  const ticketStaffRoleSelect = document.getElementById('ticket-staff-role');
  if (ticketStaffRoleSelect) {
    ticketStaffRoleSelect.innerHTML = '<option value="">(Opsional) Administrator Default</option>';
    roles.forEach(r => {
      ticketStaffRoleSelect.innerHTML += `<option value="${r.id}">@ ${r.name}</option>`;
    });
  }

  const annPingSelect = document.getElementById('ann-ping-type');
  if (annPingSelect) {
    annPingSelect.innerHTML = `
      <option value="none">Tanpa Mention</option>
      <option value="everyone">@everyone (Seluruh Member)</option>
      <option value="here">@here (Member Online)</option>
    `;
    roles.forEach(r => {
      annPingSelect.innerHTML += `<option value="${r.id}">@ ${r.name} (Role)</option>`;
    });
  }

  const rrRoleSelect = document.getElementById('rr-add-role-select');
  if (rrRoleSelect) {
    rrRoleSelect.innerHTML = '<option value="">Pilih Role...</option>';
    roles.forEach(r => {
      rrRoleSelect.innerHTML += `<option value="${r.id}" data-name="${r.name}">@ ${r.name}</option>`;
    });
  }

  const newLevelRoleSelect = document.getElementById('new-level-role-select');
  if (newLevelRoleSelect) {
    newLevelRoleSelect.innerHTML = '<option value="">Pilih Peran Discord...</option>';
    roles.forEach(r => {
      newLevelRoleSelect.innerHTML += `<option value="${r.id}">@ ${r.name}</option>`;
    });
  }
}

function populateSavedConfig(cfg) {
  if (!cfg) return;

  // Verification Form
  const verifyChan = document.getElementById('cfg-verify-channel');
  const verifyRole = document.getElementById('cfg-verify-role');
  const verifyMode = document.getElementById('cfg-verify-mode');
  const verifyBtnText = document.getElementById('cfg-verify-btn-text');
  const verifyBtnEmoji = document.getElementById('cfg-verify-btn-emoji');
  const hideChannels = document.getElementById('cfg-hide-channels');
  const exemptChannels = document.getElementById('cfg-exempt-channels');
  const verifyTitle = document.getElementById('cfg-verify-title');
  const verifyDesc = document.getElementById('cfg-verify-desc');
  const verifyColor = document.getElementById('cfg-verify-color');
  const verifyColorText = document.getElementById('cfg-verify-color-text');
  const verifyThumbnail = document.getElementById('cfg-verify-thumbnail');
  const verifyImage = document.getElementById('cfg-verify-image');
  const verifyFooter = document.getElementById('cfg-verify-footer');

  if (verifyChan && cfg.verifyChannel) verifyChan.value = cfg.verifyChannel;
  if (verifyRole && cfg.verifyRole) verifyRole.value = cfg.verifyRole;

  const verifyRemoveRole = document.getElementById('cfg-verify-remove-role');
  if (verifyRemoveRole) verifyRemoveRole.value = cfg.verifyRemoveRole || '';

  const verifyMinAge = document.getElementById('cfg-verify-min-age');
  if (verifyMinAge) verifyMinAge.value = cfg.verifyMinAccountAgeDays !== undefined ? cfg.verifyMinAccountAgeDays : 0;

  const verifyMaxAttempts = document.getElementById('cfg-verify-max-attempts');
  if (verifyMaxAttempts) verifyMaxAttempts.value = cfg.verifyMaxAttempts !== undefined ? cfg.verifyMaxAttempts : 3;

  const verifyDmWelcome = document.getElementById('cfg-verify-dm-welcome');
  if (verifyDmWelcome) verifyDmWelcome.checked = Boolean(cfg.verifyDmWelcome);

  const verifyDmMsg = document.getElementById('cfg-verify-dm-msg');
  if (verifyDmMsg) verifyDmMsg.value = cfg.verifyDmMessage || '';

  if (verifyMode && cfg.verifyMode) verifyMode.value = cfg.verifyMode;
  if (verifyBtnText) verifyBtnText.value = cfg.verifyButtonText || 'Mulai Verifikasi';
  if (verifyBtnEmoji) verifyBtnEmoji.value = cfg.verifyButtonEmoji || '🛡️';
  if (hideChannels) hideChannels.checked = Boolean(cfg.hideChannels);

  if (exemptChannels && Array.isArray(cfg.exemptChannels)) {
    Array.from(exemptChannels.options).forEach(opt => {
      opt.selected = cfg.exemptChannels.includes(opt.value);
    });
  }

  if (verifyTitle) verifyTitle.value = cfg.verifyTitle || '';
  if (verifyDesc) verifyDesc.value = cfg.verifyDesc || '';

  if (verifyColor && cfg.verifyColor) {
    verifyColor.value = cfg.verifyColor;
    if (verifyColorText) verifyColorText.value = cfg.verifyColor;
  }
  if (verifyThumbnail) verifyThumbnail.value = cfg.verifyThumbnail || '';
  if (verifyImage) verifyImage.value = cfg.verifyImage || '';
  if (verifyFooter) verifyFooter.value = cfg.verifyFooter || '';

  // Update Deploy Button Label if message ID exists
  if (btnDeployVerify) {
    if (cfg.verifyMessageId) {
      btnDeployVerify.textContent = '✏️ Perbarui Panel di Discord';
      btnDeployVerify.title = `Panel sudah aktif (ID: ${cfg.verifyMessageId}). Klik untuk memperbarui teks & tampilan langsung!`;
    } else {
      btnDeployVerify.textContent = '🚀 Pasang Panel ke Discord';
    }
  }

  // Security Form
  const antiInvite = document.getElementById('cfg-anti-invite');
  const antiSpam = document.getElementById('cfg-anti-spam');
  const antiRaid = document.getElementById('cfg-anti-raid');
  const logModChannel = document.getElementById('cfg-log-mod-channel');
  const logMsgChannel = document.getElementById('cfg-log-msg-channel');
  const logVoiceChannel = document.getElementById('cfg-log-voice-channel');
  const logServerChannel = document.getElementById('cfg-log-server-channel');
  const logJoinChannel = document.getElementById('cfg-log-join-channel');
  const logLeaveChannel = document.getElementById('cfg-log-leave-channel');
  const logVerifyChannel = document.getElementById('cfg-log-verify-channel');
  const logChannel = document.getElementById('cfg-log-channel');
  const trapChannel = document.getElementById('cfg-trap-channel');
  const trapEnabled = document.getElementById('cfg-trap-enabled');
  const catLogMsg = document.getElementById('cfg-cat-log-messages');
  const catLogMem = document.getElementById('cfg-cat-log-members');
  const catLogVoice = document.getElementById('cfg-cat-log-voice');
  const catLogServer = document.getElementById('cfg-cat-log-server');

  if (antiInvite) antiInvite.checked = Boolean(cfg.antiInvite);
  if (antiSpam) antiSpam.checked = Boolean(cfg.antiSpam);
  if (antiRaid) antiRaid.checked = Boolean(cfg.antiRaid);
  if (antiMention) antiMention.checked = Boolean(cfg.antiMention);
  if (logModChannel) logModChannel.value = cfg.logModChannel || '';
  if (logMsgChannel) logMsgChannel.value = cfg.logMsgChannel || '';
  if (logVoiceChannel) logVoiceChannel.value = cfg.logVoiceChannel || '';
  if (logServerChannel) logServerChannel.value = cfg.logServerChannel || '';
  if (logJoinChannel) logJoinChannel.value = cfg.logJoinChannel || '';
  if (logLeaveChannel) logLeaveChannel.value = cfg.logLeaveChannel || '';
  if (logVerifyChannel) logVerifyChannel.value = cfg.logVerifyChannel || '';
  if (logChannel && cfg.logChannel) logChannel.value = cfg.logChannel;
  if (trapChannel && cfg.trapChannel) trapChannel.value = cfg.trapChannel;
  if (trapEnabled) trapEnabled.checked = Boolean(cfg.trapEnabled);

  // Kategori Log Checkboxes
  const cats = cfg.logCategories || {};
  if (catLogMsg) catLogMsg.checked = cats.messages !== false;
  if (catLogMem) catLogMem.checked = cats.members !== false;
  if (catLogVoice) catLogVoice.checked = Boolean(cats.voice);
  if (catLogServer) catLogServer.checked = cats.server !== false;

  // Voice Form
  const voiceEnabled = document.getElementById('cfg-voice-enabled');
  const voiceHub = document.getElementById('cfg-voice-hub');
  const voiceCategory = document.getElementById('cfg-voice-category');
  const voicePanelTitle = document.getElementById('cfg-voice-panel-title');
  const voicePanelColor = document.getElementById('cfg-voice-panel-color');
  const voicePanelColorText = document.getElementById('cfg-voice-panel-color-text');
  const voicePanelFooter = document.getElementById('cfg-voice-panel-footer');

  if (voiceEnabled) voiceEnabled.checked = Boolean(cfg.voiceEnabled);
  if (voiceHub && cfg.voiceHubChannel) voiceHub.value = cfg.voiceHubChannel;
  if (voiceCategory && cfg.voiceCategory) voiceCategory.value = cfg.voiceCategory;
  if (voicePanelTitle) voicePanelTitle.value = cfg.voicePanelTitle || '';
  if (voicePanelColor && cfg.voicePanelColor) {
    voicePanelColor.value = cfg.voicePanelColor;
    if (voicePanelColorText) voicePanelColorText.value = cfg.voicePanelColor;
  }
  if (voicePanelFooter) voicePanelFooter.value = cfg.voicePanelFooter || '';

  // Welcome Form
  const welcomeEnabled = document.getElementById('cfg-welcome-enabled');
  const welcomeChan = document.getElementById('cfg-welcome-channel');
  const welcomeAutoRole = document.getElementById('cfg-welcome-auto-role');
  const welcomeDmEnabled = document.getElementById('cfg-welcome-dm-enabled');
  const welcomeTitle = document.getElementById('cfg-welcome-title');
  const welcomeSubtitle = document.getElementById('cfg-welcome-subtitle');
  const welcomeCard = document.getElementById('cfg-welcome-card-enabled');
  const welcomeFont = document.getElementById('cfg-welcome-font');
  const welcomeBgPreset = document.getElementById('cfg-welcome-bg-preset');
  const welcomeCustomBg = document.getElementById('cfg-welcome-custom-bg');
  const welcomeLayout = document.getElementById('cfg-welcome-layout');
  const welcomeColor = document.getElementById('cfg-welcome-color');
  const welcomeColorText = document.getElementById('cfg-welcome-color-text');
  const welcomeMessage = document.getElementById('cfg-welcome-message');

  if (welcomeEnabled) welcomeEnabled.checked = Boolean(cfg.welcomeEnabled);
  if (welcomeChan && cfg.welcomeChannel) welcomeChan.value = cfg.welcomeChannel;
  if (welcomeAutoRole && cfg.welcomeAutoRole) welcomeAutoRole.value = cfg.welcomeAutoRole;
  if (welcomeDmEnabled) welcomeDmEnabled.checked = Boolean(cfg.welcomeDmEnabled);
  if (welcomeTitle) welcomeTitle.value = cfg.welcomeTitle || 'SELAMAT DATANG!';
  if (welcomeSubtitle) welcomeSubtitle.value = cfg.welcomeSubtitle || '';
  if (welcomeCard) welcomeCard.checked = cfg.welcomeCardEnabled !== false;

  if (welcomeFont) {
    welcomeFont.value = cfg.welcomeFont || 'modern';
    setActiveChip('#welcome-font-chips', 'data-font', cfg.welcomeFont || 'modern');
  }

  if (welcomeBgPreset) {
    welcomeBgPreset.value = cfg.welcomeBgPreset || 'galaxy';
    setActiveChip('#welcome-bg-chips', 'data-bg', cfg.welcomeBgPreset || 'galaxy');
  }

  if (welcomeCustomBg) {
    welcomeCustomBg.value = cfg.welcomeCustomBg || '';
    const welcomePreview = document.getElementById('welcome-upload-preview');
    const welcomeThumb = document.getElementById('welcome-thumb-img');
    const welcomeFilename = document.getElementById('welcome-filename-text');
    if (cfg.welcomeCustomBg && welcomePreview && welcomeThumb) {
      welcomeThumb.src = cfg.welcomeCustomBg;
      if (welcomeFilename) welcomeFilename.textContent = cfg.welcomeCustomBg.split('/').pop() || 'custom_bg.png';
      welcomePreview.style.display = 'flex';
    } else if (welcomePreview) {
      welcomePreview.style.display = 'none';
    }
  }

  if (welcomeLayout) {
    welcomeLayout.value = cfg.welcomeLayout || 'modern_left';
    setActiveChip('#welcome-layout-chips', 'data-layout', cfg.welcomeLayout || 'modern_left');
  }

  if (welcomeColor && cfg.welcomeColor) {
    welcomeColor.value = cfg.welcomeColor;
    if (welcomeColorText) welcomeColorText.value = cfg.welcomeColor;
  }
  if (welcomeMessage) welcomeMessage.value = cfg.welcomeMessage || 'Selamat datang {user} di server **{server}**! 🎉';

  // Leave Form
  const leaveEnabled = document.getElementById('cfg-leave-enabled');
  const leaveChan = document.getElementById('cfg-leave-channel');
  const leaveTitle = document.getElementById('cfg-leave-title');
  const leaveSubtitle = document.getElementById('cfg-leave-subtitle');
  const leaveCard = document.getElementById('cfg-leave-card-enabled');
  const leaveFont = document.getElementById('cfg-leave-font');
  const leaveBgPreset = document.getElementById('cfg-leave-bg-preset');
  const leaveCustomBg = document.getElementById('cfg-leave-custom-bg');
  const leaveLayout = document.getElementById('cfg-leave-layout');
  const leaveColor = document.getElementById('cfg-leave-color');
  const leaveColorText = document.getElementById('cfg-leave-color-text');
  const leaveMessage = document.getElementById('cfg-leave-message');

  if (leaveEnabled) leaveEnabled.checked = Boolean(cfg.leaveEnabled);
  if (leaveChan && cfg.leaveChannel) leaveChan.value = cfg.leaveChannel;
  if (leaveTitle) leaveTitle.value = cfg.leaveTitle || 'SAMPAI JUMPA!';
  if (leaveSubtitle) leaveSubtitle.value = cfg.leaveSubtitle || '';
  if (leaveCard) leaveCard.checked = cfg.leaveCardEnabled !== false;

  if (leaveFont) {
    leaveFont.value = cfg.leaveFont || 'modern';
    setActiveChip('#leave-font-chips', 'data-font', cfg.leaveFont || 'modern');
  }

  if (leaveBgPreset) {
    leaveBgPreset.value = cfg.leaveBgPreset || 'midnight';
    setActiveChip('#leave-bg-chips', 'data-bg', cfg.leaveBgPreset || 'midnight');
  }

  if (leaveCustomBg) {
    leaveCustomBg.value = cfg.leaveCustomBg || '';
    const leavePreview = document.getElementById('leave-upload-preview');
    const leaveThumb = document.getElementById('leave-thumb-img');
    const leaveFilename = document.getElementById('leave-filename-text');
    if (cfg.leaveCustomBg && leavePreview && leaveThumb) {
      leaveThumb.src = cfg.leaveCustomBg;
      if (leaveFilename) leaveFilename.textContent = cfg.leaveCustomBg.split('/').pop() || 'custom_bg.png';
      leavePreview.style.display = 'flex';
    } else if (leavePreview) {
      leavePreview.style.display = 'none';
    }
  }

  if (leaveLayout) {
    leaveLayout.value = cfg.leaveLayout || 'modern_left';
    setActiveChip('#leave-layout-chips', 'data-layout', cfg.leaveLayout || 'modern_left');
  }

  if (leaveColor && cfg.leaveColor) {
    leaveColor.value = cfg.leaveColor;
    if (leaveColorText) leaveColorText.value = cfg.leaveColor;
  }
  if (leaveMessage) leaveMessage.value = cfg.leaveMessage || 'Selamat tinggal **{username}**, semoga harimu menyenangkan! 👋';

  // Update Overview Status Badges
  updateOverviewBadges(cfg);
}

function setActiveChip(containerSelector, dataAttr, targetVal) {
  const container = document.querySelector(containerSelector);
  if (!container) return;
  const chips = container.querySelectorAll(`[${dataAttr}]`);
  chips.forEach(c => {
    c.classList.toggle('active', c.getAttribute(dataAttr) === targetVal);
  });
}

function updateOverviewBadges(cfg) {
  // Verify Status Badge
  const isVerifyActive = Boolean(cfg.verifyChannel && cfg.verifyRole);
  if (badgeVerifyStatus) {
    badgeVerifyStatus.textContent = isVerifyActive ? 'AKTIF' : 'NONAKTIF';
    badgeVerifyStatus.className = `module-badge ${isVerifyActive ? 'active' : 'inactive'}`;
  }

  // Security Status Badge
  const isSecurityActive = Boolean(cfg.antiInvite || cfg.antiSpam || cfg.antiRaid || cfg.antiMention || cfg.trapEnabled);
  if (badgeSecurityStatus) {
    badgeSecurityStatus.textContent = isSecurityActive ? 'AKTIF' : 'NONAKTIF';
    badgeSecurityStatus.className = `module-badge ${isSecurityActive ? 'active' : 'inactive'}`;
  }

  // Voice Status Badge
  const isVoiceActive = Boolean(cfg.voiceEnabled && cfg.voiceHubChannel);
  if (badgeVoiceStatus) {
    badgeVoiceStatus.textContent = isVoiceActive ? 'AKTIF' : 'NONAKTIF';
    badgeVoiceStatus.className = `module-badge ${isVoiceActive ? 'active' : 'inactive'}`;
  }

  // Welcome Status Badge
  const badgeWelcomeStatus = document.getElementById('badge-welcome-status');
  const isWelcomeActive = Boolean(cfg.welcomeEnabled && cfg.welcomeChannel);
  if (badgeWelcomeStatus) {
    badgeWelcomeStatus.textContent = isWelcomeActive ? 'AKTIF' : 'NONAKTIF';
    badgeWelcomeStatus.className = `module-badge ${isWelcomeActive ? 'active' : 'inactive'}`;
  }

  // Leave Status Badge
  const badgeLeaveStatus = document.getElementById('badge-leave-status');
  const isLeaveActive = Boolean(cfg.leaveEnabled && cfg.leaveChannel);
  if (badgeLeaveStatus) {
    badgeLeaveStatus.textContent = isLeaveActive ? 'AKTIF' : 'NONAKTIF';
    badgeLeaveStatus.className = `module-badge ${isLeaveActive ? 'active' : 'inactive'}`;
  }

  // Ticket Status Badge
  const badgeTicketStatus = document.getElementById('badge-ticket-status');
  const isTicketActive = Boolean(cfg.ticketPanelChannel);
  if (badgeTicketStatus) {
    badgeTicketStatus.textContent = isTicketActive ? 'AKTIF' : 'SIAP';
    badgeTicketStatus.className = `module-badge ${isTicketActive ? 'active' : 'inactive'}`;
  }

  // Suggestion Status Badge
  const badgeSuggestionStatus = document.getElementById('badge-suggestion-status');
  const isSuggestionActive = Boolean(cfg.suggestionChannel);
  if (badgeSuggestionStatus) {
    badgeSuggestionStatus.textContent = isSuggestionActive ? 'AKTIF' : 'SIAP';
    badgeSuggestionStatus.className = `module-badge ${isSuggestionActive ? 'active' : 'inactive'}`;
  }

  // Giveaway Status Badge
  const badgeGiveawayStatus = document.getElementById('badge-giveaway-status');
  if (badgeGiveawayStatus) {
    badgeGiveawayStatus.textContent = 'AKTIF';
    badgeGiveawayStatus.className = 'module-badge active';
  }

  // Announcement Status Badge
  const badgeAnnStatus = document.getElementById('badge-announcement-status');
  if (badgeAnnStatus) {
    badgeAnnStatus.textContent = 'AKTIF';
    badgeAnnStatus.className = 'module-badge active';
  }

  // Sidebar module status indicators
  const dotTickets = document.getElementById('nav-dot-tickets');
  if (dotTickets) dotTickets.classList.toggle('active', isTicketActive);

  const dotSuggestions = document.getElementById('nav-dot-suggestions');
  if (dotSuggestions) dotSuggestions.classList.toggle('active', isSuggestionActive);

  const dotWelcome = document.getElementById('nav-dot-welcome');
  if (dotWelcome) dotWelcome.classList.toggle('active', isWelcomeActive);

  const dotLeave = document.getElementById('nav-dot-leave');
  if (dotLeave) dotLeave.classList.toggle('active', isLeaveActive);

  const dotVerify = document.getElementById('nav-dot-verify');
  if (dotVerify) dotVerify.classList.toggle('active', isVerifyActive);

  const dotSecurity = document.getElementById('nav-dot-security');
  if (dotSecurity) dotSecurity.classList.toggle('active', isSecurityActive);

  const dotVoice = document.getElementById('nav-dot-voice');
  if (dotVoice) dotVoice.classList.toggle('active', isVoiceActive);
}

// ====================================================================
// ROLES & PERMISSIONS TABLE
// ====================================================================
function renderRolesTable(roles) {
  if (!rolesTableBody) return;

  if (!Array.isArray(roles) || roles.length === 0) {
    rolesTableBody.innerHTML = '<tr><td colspan="7" class="table-loading">Tidak ada role khusus ditemukan.</td></tr>';
    return;
  }

  rolesTableBody.innerHTML = '';
  roles.forEach(r => {
    const tr = document.createElement('tr');
    const colorHex = r.color === '#000000' ? '#99aab5' : r.color;

    tr.innerHTML = `
      <td><strong>#${r.position}</strong></td>
      <td>
        <span class="role-tag-pill">
          <span class="role-color-dot" style="background-color: ${colorHex};"></span>
          <span>${r.name}</span>
        </span>
      </td>
      <td>${r.memberCount} member</td>
      <td><span class="perm-badge ${r.permissions.admin ? 'yes' : 'no'}">${r.permissions.admin ? 'YA' : 'TIDAK'}</span></td>
      <td><span class="perm-badge ${r.permissions.manageGuild ? 'yes' : 'no'}">${r.permissions.manageGuild ? 'YA' : 'TIDAK'}</span></td>
      <td><span class="perm-badge ${r.permissions.manageMessages ? 'yes' : 'no'}">${r.permissions.manageMessages ? 'YA' : 'TIDAK'}</span></td>
      <td><span class="perm-badge ${r.permissions.kickMembers || r.permissions.banMembers ? 'yes' : 'no'}">${r.permissions.kickMembers || r.permissions.banMembers ? 'YA' : 'TIDAK'}</span></td>
    `;
    rolesTableBody.appendChild(tr);
  });
}

// ====================================================================
// EMBED SIMULATOR, TEMPLATES & LIVE EDITOR
// ====================================================================
function initEmbedSimulator() {
  if (!embedTitle || !embedDesc || !embedColor || !simEmbedCard) return;

  // 1. Color Pickers Sync
  const syncColor = (colorInput, textInput, callback) => {
    if (!colorInput || !textInput) return;
    colorInput.addEventListener('input', () => {
      textInput.value = colorInput.value;
      if (callback) callback();
    });
    textInput.addEventListener('input', () => {
      if (/^#[0-9A-Fa-f]{6}$/.test(textInput.value)) {
        colorInput.value = textInput.value;
        if (callback) callback();
      }
    });
  };

  syncColor(embedColor, embedColorText, updatePreview);
  syncColor(
    document.getElementById('cfg-verify-color'),
    document.getElementById('cfg-verify-color-text')
  );
  syncColor(
    document.getElementById('cfg-voice-panel-color'),
    document.getElementById('cfg-voice-panel-color-text')
  );
  syncColor(
    document.getElementById('cfg-welcome-color'),
    document.getElementById('cfg-welcome-color-text')
  );
  syncColor(
    document.getElementById('cfg-leave-color'),
    document.getElementById('cfg-leave-color-text')
  );

  // Setup Chips Click Listeners for Welcome & Leave
  setupChipsListener('#welcome-bg-chips', 'data-bg', '#cfg-welcome-bg-preset');
  setupChipsListener('#leave-bg-chips', 'data-bg', '#cfg-leave-bg-preset');
  setupChipsListener('#welcome-layout-chips', 'data-layout', '#cfg-welcome-layout');
  setupChipsListener('#leave-layout-chips', 'data-layout', '#cfg-leave-layout');
  setupChipsListener('#welcome-font-chips', 'data-font', '#cfg-welcome-font');
  setupChipsListener('#leave-font-chips', 'data-font', '#cfg-leave-font');

  function setupChipsListener(containerSelector, dataAttr, hiddenInputSelector) {
    const container = document.querySelector(containerSelector);
    const hiddenInput = document.querySelector(hiddenInputSelector);
    if (!container || !hiddenInput) return;

    container.addEventListener('click', (e) => {
      const chip = e.target.closest(`[${dataAttr}]`);
      if (!chip) return;
      container.querySelectorAll(`[${dataAttr}]`).forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      hiddenInput.value = chip.getAttribute(dataAttr);
    });
  }

  // Setup Image Uploader with Drag & Drop and Instant Preview
  function setupImageUploader(dropzoneId, fileInputId, previewBoxId, thumbImgId, filenameTextId, removeBtnId, urlInputId) {
    const dropzone = document.getElementById(dropzoneId);
    const fileInput = document.getElementById(fileInputId);
    const previewBox = document.getElementById(previewBoxId);
    const thumbImg = document.getElementById(thumbImgId);
    const filenameText = document.getElementById(filenameTextId);
    const removeBtn = document.getElementById(removeBtnId);
    const urlInput = document.getElementById(urlInputId);

    if (!dropzone || !fileInput || !previewBox || !thumbImg || !removeBtn || !urlInput) return;

    dropzone.addEventListener('click', () => fileInput.click());

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });

    ['dragleave', 'dragend'].forEach(type => {
      dropzone.addEventListener(type, () => dropzone.classList.remove('dragover'));
    });

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleFile(e.dataTransfer.files[0]);
      }
    });

    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files.length > 0) {
        handleFile(fileInput.files[0]);
      }
    });

    removeBtn.addEventListener('click', () => {
      fileInput.value = '';
      urlInput.value = '';
      previewBox.style.display = 'none';
      showToast('Gambar kustom dihapus.', 'info');
    });

    urlInput.addEventListener('input', () => {
      const val = urlInput.value.trim();
      if (val && (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/uploads/') || val.startsWith('uploads/'))) {
        thumbImg.src = val;
        filenameText.textContent = val.split('/').pop() || 'custom_bg.png';
        previewBox.style.display = 'flex';
      } else if (!val) {
        previewBox.style.display = 'none';
      }
    });

    // Helper kompresi gambar di browser agar cepat dan mencegah file payload terlalu besar
    function optimizeImage(imgFile) {
      return new Promise((resolve) => {
        if (imgFile.type === 'image/svg+xml' || imgFile.size < 150 * 1024) {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(imgFile);
          return;
        }

        const reader = new FileReader();
        reader.onerror = () => resolve(null);
        reader.onload = (e) => {
          const img = new Image();
          img.onerror = () => resolve(e.target.result); // Fallback ke data URL asli jika decode gagal
          img.onload = () => {
            try {
              const maxWidth = 1700; // 2x resolusi kartu Discord 850px untuk ketajaman retina
              const maxHeight = 1000;
              let width = img.naturalWidth || img.width;
              let height = img.naturalHeight || img.height;

              let scale = 1;
              if (width > maxWidth) {
                scale = maxWidth / width;
              }
              if (height * scale > maxHeight) {
                scale = Math.min(scale, maxHeight / height);
              }

              const canvas = document.createElement('canvas');
              canvas.width = Math.max(1, Math.round(width * scale));
              canvas.height = Math.max(1, Math.round(height * scale));

              const ctx = canvas.getContext('2d');
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

              const compressedData = canvas.toDataURL('image/jpeg', 0.92);
              resolve(compressedData);
            } catch (err) {
              console.warn('[IMAGE OPTIMIZE] Fallback ke gambar asli:', err);
              resolve(e.target.result);
            }
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(imgFile);
      });
    }

    async function handleFile(file) {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      if (!file.type.startsWith('image/')) {
        return showToast('Format file tidak didukung! Harap unggah file gambar.', 'error');
      }

      showToast('Mengoptimalkan & mengunggah gambar...', 'info');

      try {
        const base64Data = await optimizeImage(file);
        if (!base64Data) {
          return showToast('Gagal memproses file gambar.', 'error');
        }

        const res = await fetch(`/api/guild/${currentGuildId}/upload-bg`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64Data,
            filename: file.name,
          }),
        });
        const result = await res.json();

        if (result.success && result.url) {
          urlInput.value = result.url;
          thumbImg.src = result.url;
          filenameText.textContent = file.name;
          previewBox.style.display = 'flex';
          showToast('Gambar kustom berhasil diunggah tanpa distorsi!', 'success');
        } else {
          showToast(result.error || 'Gagal mengunggah gambar.', 'error');
        }
      } catch (err) {
        console.error('[UPLOAD ERROR]', err);
        showToast('Terjadi kesalahan saat mengunggah file.', 'error');
      }
    }
  }

  setupImageUploader(
    'welcome-dropzone',
    'welcome-file-input',
    'welcome-upload-preview',
    'welcome-thumb-img',
    'welcome-filename-text',
    'btn-remove-welcome-bg',
    'cfg-welcome-custom-bg'
  );

  setupImageUploader(
    'leave-dropzone',
    'leave-file-input',
    'leave-upload-preview',
    'leave-thumb-img',
    'leave-filename-text',
    'btn-remove-leave-bg',
    'cfg-leave-custom-bg'
  );

  // Universal Message & Embed Studio DOM references
  const modeTabTemplates = document.getElementById('mode-tab-templates');
  const studioTemplatePickerBox = document.getElementById('studio-template-picker-box');
  const studioTemplateSelect = document.getElementById('studio-template-select');
  const studioCatPills = document.getElementById('studio-cat-pills');
  const studioTemplateActions = document.getElementById('studio-template-actions');
  const studioAdhocActions = document.getElementById('studio-adhoc-actions');
  const adhocTemplateSelectGroup = document.getElementById('adhoc-template-select-group');
  const adhocChannelSelectGroup = document.getElementById('adhoc-channel-select-group');
  const embedOuterContent = document.getElementById('embed-outer-content');
  const studioPlaceholderChips = document.getElementById('studio-placeholder-chips');
  const studioFieldsList = document.getElementById('studio-fields-list');
  const btnAddStudioField = document.getElementById('btn-add-studio-field');
  const fieldsCountBadge = document.getElementById('fields-count-badge');
  const btnStudioSave = document.getElementById('btn-studio-save');
  const btnStudioReset = document.getElementById('btn-studio-reset');
  const btnStudioVersions = document.getElementById('btn-studio-versions');
  const btnStudioTestSend = document.getElementById('btn-studio-test-send');
  const studioTplCategory = document.getElementById('studio-tpl-category');
  const studioTplName = document.getElementById('studio-tpl-name');
  const studioTplBadge = document.getElementById('studio-tpl-badge');
  const studioTplDesc = document.getElementById('studio-tpl-desc');
  const studioTplEnabled = document.getElementById('studio-tpl-enabled');
  const studioVersionNum = document.getElementById('studio-version-num');
  const simOuterContent = document.getElementById('sim-outer-content');
  const simFieldsContainer = document.getElementById('sim-fields-container');
  const cntTitle = document.getElementById('cnt-title');
  const cntDesc = document.getElementById('cnt-desc');
  const cntTotal = document.getElementById('cnt-total');
  const cntStatus = document.getElementById('cnt-status');

  // Modals
  const modalTemplateVersions = document.getElementById('modal-template-versions');
  const modalTestSend = document.getElementById('modal-test-send');
  const modalVersionsList = document.getElementById('modal-versions-list');
  const btnCloseVersionsModal = document.getElementById('btn-close-versions-modal');
  const btnCancelVersionsModal = document.getElementById('btn-cancel-versions-modal');
  const btnCloseTestSendModal = document.getElementById('btn-close-test-send-modal');
  const btnCancelTestSendModal = document.getElementById('btn-cancel-test-send-modal');
  const btnConfirmTestSend = document.getElementById('btn-confirm-test-send');
  const testSendChannelSelect = document.getElementById('test-send-channel-select');

  // State
  window.__allStudioTemplates = [];
  window.__currentStudioKey = 'WELCOME_JOIN';
  window.__studioFields = [];
  window.__lastFocusedInput = embedDesc;

  // Track focused field for placeholder insertion
  [embedOuterContent, embedTitle, embedDesc, embedAuthor, embedFooter].forEach((el) => {
    if (el) el.addEventListener('focus', () => { window.__lastFocusedInput = el; });
  });

  // 2. Real-time Simulator Update & Boundaries Check (Discord API v10)
  function updatePreview() {
    const hex = embedColor ? (embedColor.value || '#5865F2') : '#5865F2';
    if (simEmbedCard) simEmbedCard.style.borderLeftColor = hex;

    // Outer Message Content
    const outerVal = embedOuterContent ? embedOuterContent.value.trim() : '';
    if (simOuterContent) {
      if (outerVal) {
        simOuterContent.textContent = outerVal;
        simOuterContent.style.display = 'block';
      } else {
        simOuterContent.style.display = 'none';
      }
    }

    // Title
    const titleVal = embedTitle ? embedTitle.value.trim() : '';
    if (simTitleText) simTitleText.textContent = titleVal || 'Judul Embed';

    // Description
    const descVal = embedDesc ? embedDesc.value.trim() : '';
    if (simDescText) simDescText.textContent = descVal || 'Deskripsi pesan akan tampil di sini...';

    // Author
    if (embedAuthor && embedAuthor.value.trim() && simAuthorText) {
      simAuthorText.style.display = 'block';
      simAuthorText.textContent = embedAuthor.value.trim();
    } else if (simAuthorText) {
      simAuthorText.style.display = 'none';
    }

    // Footer
    if (embedFooter && embedFooter.value.trim() && simFooterText) {
      simFooterText.textContent = embedFooter.value.trim();
    } else if (simFooterText) {
      simFooterText.textContent = 'BotDiscord';
    }

    // Thumbnail URL
    if (embedThumbnail && embedThumbnail.value.trim() && simThumbnailImg) {
      let tUrl = embedThumbnail.value.trim();
      if (tUrl === '{userAvatar}') tUrl = 'https://cdn.discordapp.com/embed/avatars/0.png';
      if (tUrl === '{serverIcon}') tUrl = (currentGuildData && currentGuildData.icon) || 'https://cdn.discordapp.com/embed/avatars/1.png';
      simThumbnailImg.src = tUrl;
      simThumbnailImg.style.display = 'block';
      simThumbnailImg.onerror = () => { simThumbnailImg.style.display = 'none'; };
    } else if (simThumbnailImg) {
      simThumbnailImg.style.display = 'none';
    }

    // Banner Image URL
    if (embedImage && embedImage.value.trim() && simBannerImg) {
      simBannerImg.src = embedImage.value.trim();
      simBannerImg.style.display = 'block';
      simBannerImg.onerror = () => { simBannerImg.style.display = 'none'; };
    } else if (simBannerImg) {
      simBannerImg.style.display = 'none';
    }

    // Render Fields in Simulator
    if (simFieldsContainer) {
      simFieldsContainer.innerHTML = '';
      const fields = window.__studioFields || [];
      fields.forEach((f) => {
        if (!f.name && !f.value) return;
        const item = document.createElement('div');
        item.className = 'sim-field-item' + (f.inline ? '' : ' full-width');
        item.innerHTML = `<span class="sim-field-name">${escapeHtml(f.name || '-')}</span><span class="sim-field-val">${escapeHtml(f.value || '-')}</span>`;
        simFieldsContainer.appendChild(item);
      });
    }

    // Character Counter & Boundaries Check (Discord v10)
    const tLen = (embedTitle?.value || '').length;
    const dLen = (embedDesc?.value || '').length;
    const aLen = (embedAuthor?.value || '').length;
    const fLen = (embedFooter?.value || '').length;
    const fields = window.__studioFields || [];
    const fieldsChars = fields.reduce((sum, f) => sum + (f.name || '').length + (f.value || '').length, 0);
    const totalChars = tLen + dLen + aLen + fLen + fieldsChars;

    if (cntTitle) cntTitle.textContent = tLen;
    if (cntDesc) cntDesc.textContent = dLen;
    if (cntTotal) cntTotal.textContent = totalChars;
    if (fieldsCountBadge) fieldsCountBadge.textContent = fields.length;

    const isValid = tLen <= 256 && dLen <= 4096 && aLen <= 256 && fLen <= 2048 && fields.length <= 25 && totalChars <= 6000;
    if (cntStatus) {
      if (isValid) {
        cntStatus.className = 'cnt-valid';
        cntStatus.textContent = '✅ Sesuai Batas Discord API v10';
      } else {
        cntStatus.className = 'cnt-invalid';
        cntStatus.textContent = '⚠️ Melebihi Batas Karakter Discord!';
      }
    }
  }

  embedTitle.addEventListener('input', updatePreview);
  embedDesc.addEventListener('input', updatePreview);
  embedAuthor.addEventListener('input', updatePreview);
  embedFooter.addEventListener('input', updatePreview);
  if (embedOuterContent) embedOuterContent.addEventListener('input', updatePreview);
  if (embedThumbnail) embedThumbnail.addEventListener('input', updatePreview);
  if (embedImage) embedImage.addEventListener('input', updatePreview);

  // Quick tag buttons for thumbnail
  document.querySelectorAll('.mini-tag-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-target');
      const val = btn.getAttribute('data-val');
      const input = document.getElementById(targetId);
      if (input && val) {
        input.value = val;
        updatePreview();
      }
    });
  });

  if (embedTargetChannel) {
    embedTargetChannel.addEventListener('change', () => {
      const selectedOpt = embedTargetChannel.options[embedTargetChannel.selectedIndex];
      if (selectedOpt && previewChanName) {
        previewChanName.textContent = selectedOpt.textContent.replace('# ', '');
      }
    });
  }

  // 3. Mode Switcher (Templates Studio vs New Ad-hoc vs Edit Existing)
  if (modeTabTemplates) modeTabTemplates.addEventListener('click', () => setEmbedMode('templates'));
  if (modeTabNew) modeTabNew.addEventListener('click', () => setEmbedMode('new'));
  if (modeTabEdit) modeTabEdit.addEventListener('click', () => setEmbedMode('edit'));

  function setEmbedMode(mode) {
    embedEditorMode = mode;
    if (modeTabTemplates) modeTabTemplates.classList.toggle('active', mode === 'templates');
    if (modeTabNew) modeTabNew.classList.toggle('active', mode === 'new');
    if (modeTabEdit) modeTabEdit.classList.toggle('active', mode === 'edit');

    if (mode === 'templates') {
      if (studioTemplatePickerBox) studioTemplatePickerBox.style.display = 'block';
      if (studioTemplateActions) studioTemplateActions.style.display = 'flex';
      if (studioAdhocActions) studioAdhocActions.style.display = 'none';
      if (adhocTemplateSelectGroup) adhocTemplateSelectGroup.style.display = 'none';
      if (adhocChannelSelectGroup) adhocChannelSelectGroup.style.display = 'none';
      if (editMessageBox) editMessageBox.style.display = 'none';
      if (currentGuildId && (!window.__allStudioTemplates || window.__allStudioTemplates.length === 0)) {
        loadStudioTemplates(currentGuildId);
      }
    } else if (mode === 'edit') {
      if (studioTemplatePickerBox) studioTemplatePickerBox.style.display = 'none';
      if (studioTemplateActions) studioTemplateActions.style.display = 'none';
      if (studioAdhocActions) studioAdhocActions.style.display = 'flex';
      if (btnSendEmbed) btnSendEmbed.style.display = 'none';
      if (btnUpdateEmbed) btnUpdateEmbed.style.display = 'inline-flex';
      if (adhocTemplateSelectGroup) adhocTemplateSelectGroup.style.display = 'none';
      if (adhocChannelSelectGroup) adhocChannelSelectGroup.style.display = 'block';
      if (editMessageBox) editMessageBox.style.display = 'flex';
    } else {
      // mode === 'new'
      if (studioTemplatePickerBox) studioTemplatePickerBox.style.display = 'none';
      if (studioTemplateActions) studioTemplateActions.style.display = 'none';
      if (studioAdhocActions) studioAdhocActions.style.display = 'flex';
      if (btnSendEmbed) btnSendEmbed.style.display = 'inline-flex';
      if (btnUpdateEmbed) btnUpdateEmbed.style.display = 'none';
      if (adhocTemplateSelectGroup) adhocTemplateSelectGroup.style.display = 'block';
      if (adhocChannelSelectGroup) adhocChannelSelectGroup.style.display = 'block';
      if (editMessageBox) editMessageBox.style.display = 'none';
    }

    updatePreview();
  }

  // ==============================================================
  // UNIVERSAL TEMPLATE STUDIO CONTROLLER
  // ==============================================================

  window.loadStudioTemplates = async function(guildId) {
    if (!guildId) return;
    try {
      const res = await fetch(`/api/guild/${guildId}/templates`);
      const data = await res.json();
      if (!data.success) return;

      window.__allStudioTemplates = data.templates;
      renderStudioTemplateDropdown('ALL');

      if (!window.__currentStudioKey && data.templates.length > 0) {
        window.__currentStudioKey = data.templates[0].key;
      }
      if (window.__currentStudioKey) {
        selectStudioTemplate(window.__currentStudioKey);
      }
    } catch (err) {
      console.error('Failed to load studio templates:', err);
    }
  };

  function renderStudioTemplateDropdown(category = 'ALL') {
    if (!studioTemplateSelect) return;
    studioTemplateSelect.innerHTML = '';

    const list = (window.__allStudioTemplates || []).filter(t => category === 'ALL' || t.category === category);
    list.forEach(t => {
      const badge = t.isCustom ? `[Kustom v${t.currentVersion || 1}]` : '[Bawaan]';
      const opt = document.createElement('option');
      opt.value = t.key;
      opt.textContent = `[${t.category}] ${t.name} ${badge}`;
      if (t.key === window.__currentStudioKey) opt.selected = true;
      studioTemplateSelect.appendChild(opt);
    });
  }

  // Category filter pills
  if (studioCatPills) {
    studioCatPills.addEventListener('click', (e) => {
      const pill = e.target.closest('.cat-pill');
      if (!pill) return;
      studioCatPills.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      const cat = pill.getAttribute('data-cat') || 'ALL';
      renderStudioTemplateDropdown(cat);
      if (studioTemplateSelect && studioTemplateSelect.options.length > 0) {
        studioTemplateSelect.selectedIndex = 0;
        selectStudioTemplate(studioTemplateSelect.value);
      }
    });
  }

  if (studioTemplateSelect) {
    studioTemplateSelect.addEventListener('change', () => {
      selectStudioTemplate(studioTemplateSelect.value);
    });
  }

  async function selectStudioTemplate(key) {
    if (!currentGuildId || !key) return;
    window.__currentStudioKey = key;

    try {
      const res = await fetch(`/api/guild/${currentGuildId}/templates/${key}`);
      const data = await res.json();
      if (!data.success) return;

      const tpl = data.template;
      window.__activeStudioTemplate = tpl;

      if (studioTplCategory) studioTplCategory.textContent = tpl.category;
      if (studioTplName) studioTplName.textContent = tpl.name;
      if (studioTplDesc) studioTplDesc.textContent = tpl.description || 'Template pesan otomatis bot.';
      if (studioTplBadge) {
        studioTplBadge.textContent = tpl.isCustom ? `Kustom (v${tpl.currentVersion || 1})` : 'Bawaan Bot';
        studioTplBadge.className = tpl.isCustom ? 'badge badge-warning' : 'badge badge-success';
      }
      if (studioTplEnabled) studioTplEnabled.checked = tpl.enabled !== false;
      if (studioVersionNum) studioVersionNum.textContent = tpl.currentVersion || 1;

      if (embedOuterContent) embedOuterContent.value = tpl.content || '';
      if (embedTitle) embedTitle.value = tpl.embed?.title || '';
      if (embedDesc) embedDesc.value = tpl.embed?.description || '';
      if (embedColor) embedColor.value = tpl.embed?.color || '#5865F2';
      if (embedColorText) embedColorText.value = tpl.embed?.color || '#5865F2';
      if (embedAuthor) embedAuthor.value = tpl.embed?.author?.name || tpl.embed?.author || '';
      if (embedFooter) embedFooter.value = tpl.embed?.footer?.text || tpl.embed?.footer || '';
      if (embedThumbnail) embedThumbnail.value = tpl.embed?.thumbnail || '';
      if (embedImage) embedImage.value = tpl.embed?.image || '';

      window.__studioFields = (tpl.embed?.fields || []).map(f => ({
        name: f.name || '',
        value: f.value || '',
        inline: Boolean(f.inline),
      }));
      renderStudioFields();
      renderPlaceholderChips(data.placeholders || []);
      updatePreview();
    } catch (err) {
      console.error('Failed to select studio template:', err);
    }
  }

  function renderPlaceholderChips(placeholders) {
    if (!studioPlaceholderChips) return;
    studioPlaceholderChips.innerHTML = '';
    placeholders.forEach((p) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'placeholder-chip';
      chip.textContent = p.tag;
      chip.title = `${p.tag}: ${p.desc}`;
      chip.addEventListener('click', (e) => {
        e.preventDefault();
        insertPlaceholderAtCursor(p.tag);
      });
      studioPlaceholderChips.appendChild(chip);
    });
  }

  function insertPlaceholderAtCursor(tag) {
    const input = window.__lastFocusedInput || embedDesc;
    if (!input) return;

    if (input.selectionStart || input.selectionStart === 0) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      input.value = input.value.substring(0, start) + tag + input.value.substring(end, input.value.length);
      input.selectionStart = start + tag.length;
      input.selectionEnd = start + tag.length;
    } else {
      input.value += (input.value ? ' ' : '') + tag;
    }
    input.focus();
    updatePreview();
  }

  function renderStudioFields() {
    if (!studioFieldsList) return;
    studioFieldsList.innerHTML = '';

    const fields = window.__studioFields || [];
    fields.forEach((field, idx) => {
      const card = document.createElement('div');
      card.className = 'field-item-row';
      card.innerHTML = `
        <div class="field-item-header">
          <strong style="font-size: 0.82rem; color: var(--text-main);">Field #${idx + 1}</strong>
          <div style="display: flex; align-items: center; gap: 8px;">
            <label style="font-size: 0.78rem; display: flex; align-items: center; gap: 4px; cursor: pointer;">
              <input type="checkbox" class="field-inline-toggle" ${field.inline ? 'checked' : ''}>
              Inline (Sejajar)
            </label>
            <button type="button" class="btn btn-secondary btn-sm btn-del-field" style="color: #EF4444; padding: 2px 8px;">✕</button>
          </div>
        </div>
        <div class="field-item-inputs">
          <input type="text" class="form-input field-name-input" placeholder="Nama Field (maks 256)" value="${escapeHtml(field.name || '')}">
          <input type="text" class="form-input field-val-input" placeholder="Nilai Field (maks 1024)" value="${escapeHtml(field.value || '')}">
        </div>
      `;

      const inlineToggle = card.querySelector('.field-inline-toggle');
      const nameInput = card.querySelector('.field-name-input');
      const valInput = card.querySelector('.field-val-input');
      const delBtn = card.querySelector('.btn-del-field');

      inlineToggle.addEventListener('change', () => {
        field.inline = inlineToggle.checked;
        updatePreview();
      });

      nameInput.addEventListener('input', () => {
        field.name = nameInput.value;
        updatePreview();
      });
      nameInput.addEventListener('focus', () => { window.__lastFocusedInput = nameInput; });

      valInput.addEventListener('input', () => {
        field.value = valInput.value;
        updatePreview();
      });
      valInput.addEventListener('focus', () => { window.__lastFocusedInput = valInput; });

      delBtn.addEventListener('click', () => {
        window.__studioFields.splice(idx, 1);
        renderStudioFields();
        updatePreview();
      });

      studioFieldsList.appendChild(card);
    });

    if (fieldsCountBadge) fieldsCountBadge.textContent = fields.length;
  }

  if (btnAddStudioField) {
    btnAddStudioField.addEventListener('click', () => {
      if ((window.__studioFields || []).length >= 25) {
        return showToast('Maksimal 25 field sesuai batas resmi Discord!', 'error');
      }
      window.__studioFields.push({ name: 'Judul Field Baru', value: 'Isi detail field...', inline: true });
      renderStudioFields();
      updatePreview();
    });
  }

  // Save Template Action
  if (btnStudioSave) {
    btnStudioSave.addEventListener('click', async () => {
      if (!currentGuildId || !window.__currentStudioKey) return;

      const payload = {
        content: embedOuterContent?.value || '',
        embed: {
          title: embedTitle?.value || '',
          description: embedDesc?.value || '',
          color: embedColor?.value || '#5865F2',
          author: embedAuthor?.value ? { name: embedAuthor.value } : undefined,
          footer: embedFooter?.value ? { text: embedFooter.value } : undefined,
          thumbnail: embedThumbnail?.value || undefined,
          image: embedImage?.value || undefined,
          fields: (window.__studioFields || []).filter(f => f.name && f.value),
        },
        enabled: studioTplEnabled ? studioTplEnabled.checked : true,
      };

      btnStudioSave.disabled = true;
      btnStudioSave.textContent = '⏳ Menyimpan...';

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/templates/${window.__currentStudioKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await res.json();

        if (res.ok && result.success) {
          showToast(`Template '${window.__currentStudioKey}' berhasil disimpan sebagai Versi #${result.versionNumber}!`, 'success');
          loadStudioTemplates(currentGuildId);
        } else {
          showToast(result.error || 'Gagal menyimpan template.', 'error');
        }
      } catch (err) {
        showToast('Terjadi kesalahan jaringan saat menyimpan template.', 'error');
      } finally {
        btnStudioSave.disabled = false;
        btnStudioSave.textContent = '💾 Simpan Kustomisasi';
      }
    });
  }

  // Reset to Default Action
  if (btnStudioReset) {
    btnStudioReset.addEventListener('click', async () => {
      if (!currentGuildId || !window.__currentStudioKey) return;
      if (!confirm(`Apakah Anda yakin ingin me-reset template '${window.__currentStudioKey}' kembali ke bawaan bot? Kustomisasi sebelumnya akan dihapus.`)) {
        return;
      }

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/templates/${window.__currentStudioKey}`, {
          method: 'DELETE',
        });
        const result = await res.json();
        if (res.ok && result.success) {
          showToast(result.message, 'success');
          loadStudioTemplates(currentGuildId);
        } else {
          showToast(result.error || 'Gagal me-reset template.', 'error');
        }
      } catch (err) {
        showToast('Terjadi kesalahan saat me-reset template.', 'error');
      }
    });
  }

  // Version History & Rollback Modal
  if (btnStudioVersions) {
    btnStudioVersions.addEventListener('click', async () => {
      if (!currentGuildId || !window.__currentStudioKey) return;

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/templates/${window.__currentStudioKey}/versions`);
        const data = await res.json();

        if (modalVersionsList) {
          modalVersionsList.innerHTML = '';
          const versions = data.versions || [];
          if (versions.length === 0) {
            modalVersionsList.innerHTML = '<p class="modal-sub">Belum ada riwayat kustomisasi untuk template ini (masih default bawaan bot).</p>';
          } else {
            versions.forEach((v) => {
              const card = document.createElement('div');
              card.className = 'version-item-card';
              const dateStr = new Date(v.createdAt).toLocaleString('id-ID');
              card.innerHTML = `
                <div class="version-item-info">
                  <strong>Versi #${v.versionNumber}</strong>
                  <div class="version-item-meta">${escapeHtml(v.changeNote || 'Pembaruan template')} • ${dateStr}</div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm btn-do-rollback" data-ver="${v.versionNumber}">⏪ Rollback</button>
              `;

              const rollbackBtn = card.querySelector('.btn-do-rollback');
              rollbackBtn.addEventListener('click', async () => {
                const targetVer = rollbackBtn.getAttribute('data-ver');
                if (!confirm(`Rollback template ke Versi #${targetVer}?`)) return;

                try {
                  const rRes = await fetch(`/api/guild/${currentGuildId}/templates/${window.__currentStudioKey}/rollback`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ versionNumber: targetVer }),
                  });
                  const rData = await rRes.json();
                  if (rRes.ok && rData.success) {
                    showToast(rData.message, 'success');
                    if (modalTemplateVersions) modalTemplateVersions.style.display = 'none';
                    loadStudioTemplates(currentGuildId);
                  } else {
                    showToast(rData.error || 'Gagal rollback.', 'error');
                  }
                } catch (_) {
                  showToast('Gagal rollback template.', 'error');
                }
              });

              modalVersionsList.appendChild(card);
            });
          }
        }

        if (modalTemplateVersions) modalTemplateVersions.style.display = 'flex';
      } catch (err) {
        showToast('Gagal mengambil riwayat versi template.', 'error');
      }
    });
  }

  if (btnCloseVersionsModal) btnCloseVersionsModal.addEventListener('click', () => { if (modalTemplateVersions) modalTemplateVersions.style.display = 'none'; });
  if (btnCancelVersionsModal) btnCancelVersionsModal.addEventListener('click', () => { if (modalTemplateVersions) modalTemplateVersions.style.display = 'none'; });

  // Test Send Modal
  if (btnStudioTestSend) {
    btnStudioTestSend.addEventListener('click', () => {
      if (!currentGuildData || !currentGuildData.channels) {
        return showToast('Pilih server terlebih dahulu.', 'error');
      }

      if (testSendChannelSelect) {
        testSendChannelSelect.innerHTML = '<option value="">Pilih saluran tujuan...</option>';
        const textChans = currentGuildData.channels.text || [];
        textChans.forEach(c => {
          testSendChannelSelect.innerHTML += `<option value="${c.id}"># ${c.name}</option>`;
        });
      }

      if (modalTestSend) modalTestSend.style.display = 'flex';
    });
  }

  if (btnCloseTestSendModal) btnCloseTestSendModal.addEventListener('click', () => { if (modalTestSend) modalTestSend.style.display = 'none'; });
  if (btnCancelTestSendModal) btnCancelTestSendModal.addEventListener('click', () => { if (modalTestSend) modalTestSend.style.display = 'none'; });

  if (btnConfirmTestSend) {
    btnConfirmTestSend.addEventListener('click', async () => {
      const channelId = testSendChannelSelect ? testSendChannelSelect.value : '';
      if (!channelId) return showToast('Pilih saluran tujuan pengiriman!', 'error');

      const draftPayload = {
        content: embedOuterContent?.value || '',
        embed: {
          title: embedTitle?.value || '',
          description: embedDesc?.value || '',
          color: embedColor?.value || '#5865F2',
          author: embedAuthor?.value ? { name: embedAuthor.value } : undefined,
          footer: embedFooter?.value ? { text: embedFooter.value } : undefined,
          thumbnail: embedThumbnail?.value || undefined,
          image: embedImage?.value || undefined,
          fields: (window.__studioFields || []).filter(f => f.name && f.value),
        },
      };

      btnConfirmTestSend.disabled = true;
      btnConfirmTestSend.textContent = '⏳ Mengirim...';

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/templates/${window.__currentStudioKey}/test-send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channelId, draftPayload }),
        });
        const result = await res.json();

        if (res.ok && result.success) {
          showToast(result.message, 'success');
          if (modalTestSend) modalTestSend.style.display = 'none';
        } else {
          showToast(result.error || 'Gagal mengirim pesan uji coba.', 'error');
        }
      } catch (err) {
        showToast('Terjadi kesalahan saat mengirim uji coba.', 'error');
      } finally {
        btnConfirmTestSend.disabled = false;
        btnConfirmTestSend.textContent = '🚀 Kirim Uji Coba Sekarang';
      }
    });
  }

  // 4. Quick Load Verify Message Button
  if (btnQuickLoadVerify) {
    btnQuickLoadVerify.addEventListener('click', () => {
      if (!currentGuildData || !currentGuildData.config || !currentGuildData.config.verifyMessageId) {
        return showToast('Panel verifikasi belum terpasang di Discord.', 'error');
      }
      const verifyChanId = currentGuildData.config.verifyChannel;
      const verifyMsgId = currentGuildData.config.verifyMessageId;

      if (embedTargetChannel && verifyChanId) embedTargetChannel.value = verifyChanId;
      if (embedEditMsgId) embedEditMsgId.value = verifyMsgId;

      fetchDiscordMessage(verifyChanId, verifyMsgId);
    });
  }

  // 5. Fetch Message Button
  if (btnFetchMessage) {
    btnFetchMessage.addEventListener('click', () => {
      const channelId = embedTargetChannel ? embedTargetChannel.value : '';
      const messageId = embedEditMsgId ? embedEditMsgId.value.trim() : '';

      if (!channelId) return showToast('Pilih saluran tempat pesan berada!', 'error');
      if (!messageId) return showToast('Masukkan Message ID pesan yang ingin diambil!', 'error');

      fetchDiscordMessage(channelId, messageId);
    });
  }

  // 6. Template Preset Selector
  if (embedTemplateSelect) {
    embedTemplateSelect.addEventListener('change', () => {
      const val = embedTemplateSelect.value;
      loadEmbedPreset(val);
      updatePreview();
    });
  }

  function loadEmbedPreset(preset) {
    const serverName = currentGuildData ? currentGuildData.name : 'Server Komunitas';
    switch (preset) {
      case 'verify':
        embedTitle.value = `🛡️ Verifikasi Keamanan • ${serverName}`;
        embedColor.value = '#5865F2';
        embedDesc.value = `Selamat datang di **${serverName}**!\n\nUntuk menjaga kenyamanan bersama dan mencegah bot spam, silakan selesaikan proses verifikasi singkat untuk membuka akses ke seluruh channel server.\n\nKlik tombol di bawah untuk memulai!`;
        embedAuthor.value = 'Sistem Keamanan Server';
        embedFooter.value = `${serverName} • Verifikasi Otomatis`;
        break;

      case 'voice':
        embedTitle.value = `🎙️ Kontrol Voice Chat Pribadi`;
        embedColor.value = '#10B981';
        embedDesc.value = `Selamat datang di ruang voice pribadi Anda!\n\nFitur yang tersedia:\n• Kunci / Buka Room\n• Sembunyikan Room dari member lain\n• Atur Kuota Pengguna (User Limit)\n• Izin / Blokir Member Tertentu\n\nGunakan tombol kontrol privat Anda untuk mengatur ruangan.`;
        embedAuthor.value = 'Voice Manager';
        embedFooter.value = 'Sistem Voice Sementara • Otomatis Hapus Saat Kosong';
        break;

      case 'rules':
        embedTitle.value = `📜 Peraturan Resmi Komunitas • ${serverName}`;
        embedColor.value = '#F59E0B';
        embedDesc.value = `Harap patuhi peraturan berikut agar server tetap aman dan menyenangkan bagi semua:\n\n1. Bersikap sopan dan saling menghargai antar anggota.\n2. Dilarang mengirim spam, pesan berantai, atau flooding teks.\n3. Dilarang menyebarkan link invite server lain tanpa izin.\n4. Tidak diperkenankan melakukan transaksi ilegal atau mencurigakan.\n5. Patuhi instruksi tim moderator dan admin.`;
        embedAuthor.value = `Tim Pengelola ${serverName}`;
        embedFooter.value = 'Pelanggaran akan dikenakan sanksi peringatan hingga ban permanen.';
        break;

      case 'welcome':
        embedTitle.value = `👋 Selamat Datang di ${serverName}!`;
        embedColor.value = '#06B6D4';
        embedDesc.value = `Halo dan selamat bergabung!\n\nKami sangat senang memiliki Anda di sini. Jangan lupa untuk:\n• Membaca saluran peraturan\n• Mengambil role minat Anda\n• Menyapa teman-teman baru di ruang obrolan umum!\n\nSemoga betah dan selamat bersenang-senang! 🎉`;
        embedAuthor.value = serverName;
        embedFooter.value = 'Selamat bergabung bersama kami!';
        break;

      case 'announcement':
        embedTitle.value = `📢 Pengumuman Penting • Pembaruan Server`;
        embedColor.value = '#F43F5E';
        embedDesc.value = `Perhatian kepada seluruh anggota **${serverName}**!\n\nKami baru saja melakukan pembaruan pada sistem server untuk memberikan pengalaman yang lebih baik, cepat, dan aman.\n\nSilakan simak informasi lengkapnya dan jangan ragu untuk bertanya kepada staff jika memiliki kendala. Terima kasih!`;
        embedAuthor.value = 'Pengumuman Resmi';
        embedFooter.value = `${serverName} Official Notice`;
        break;
    }
  }

  // Initial preview render
  updatePreview();
}

// Fetch Message Helper
async function fetchDiscordMessage(channelId, messageId) {
  if (!currentGuildId) return;

  const btnFetch = document.getElementById('btn-fetch-message');
  if (btnFetch) {
    btnFetch.disabled = true;
    btnFetch.textContent = '⏳ Mengambil...';
  }

  try {
    const res = await fetch(`/api/guild/${currentGuildId}/message/${channelId}/${messageId}`);
    const data = await res.json();

    if (!res.ok || !data.success) {
      showToast(data.error || 'Pesan tidak ditemukan.', 'error');
      return;
    }

    if (!data.hasEmbed || !data.embed) {
      showToast('Pesan ditemukan, namun tidak memiliki embed.', 'info');
      return;
    }

    // Populate Embed fields
    const e = data.embed;
    if (embedTitle) embedTitle.value = e.title || '';
    if (embedDesc) embedDesc.value = e.description || '';
    if (embedColor) {
      embedColor.value = e.color || '#5865F2';
      if (embedColorText) embedColorText.value = e.color || '#5865F2';
    }
    if (embedAuthor) embedAuthor.value = e.authorName || '';
    if (embedFooter) embedFooter.value = e.footer || '';
    if (embedThumbnail) embedThumbnail.value = e.thumbnailUrl || '';
    if (embedImage) embedImage.value = e.imageUrl || '';

    // Trigger input event to re-render preview
    embedTitle.dispatchEvent(new Event('input'));

    showToast(`Pesan dari saluran #${data.channelName} berhasil dimuat ke editor!`, 'success');
  } catch (err) {
    console.error('Fetch message error:', err);
    showToast('Terjadi kesalahan saat mengambil pesan Discord.', 'error');
  } finally {
    if (btnFetch) {
      btnFetch.disabled = false;
      btnFetch.textContent = '📥 Ambil Data Pesan';
    }
  }
}

// ====================================================================
// FORM SUBMISSIONS & API CALLS
// ====================================================================
function initFormSubmissions() {
  // 1. Save Verification Settings
  if (formVerify) {
    formVerify.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const exemptSelect = document.getElementById('cfg-exempt-channels');
      const selectedExempts = Array.from(exemptSelect.selectedOptions).map(o => o.value);

      const payload = {
        verifyChannel: document.getElementById('cfg-verify-channel').value || null,
        verifyRole: document.getElementById('cfg-verify-role').value || null,
        verifyRemoveRole: document.getElementById('cfg-verify-remove-role')?.value || null,
        verifyMode: document.getElementById('cfg-verify-mode').value || 'image',
        verifyMinAccountAgeDays: parseInt(document.getElementById('cfg-verify-min-age')?.value, 10) || 0,
        verifyMaxAttempts: parseInt(document.getElementById('cfg-verify-max-attempts')?.value, 10) || 3,
        verifyDmWelcome: Boolean(document.getElementById('cfg-verify-dm-welcome')?.checked),
        verifyDmMessage: document.getElementById('cfg-verify-dm-msg')?.value.trim() || null,
        verifyButtonText: document.getElementById('cfg-verify-btn-text').value.trim() || 'Mulai Verifikasi',
        verifyButtonEmoji: document.getElementById('cfg-verify-btn-emoji').value.trim() || '🛡️',
        hideChannels: document.getElementById('cfg-hide-channels').checked,
        exemptChannels: selectedExempts,
        verifyTitle: document.getElementById('cfg-verify-title').value.trim(),
        verifyDesc: document.getElementById('cfg-verify-desc').value.trim(),
        verifyColor: document.getElementById('cfg-verify-color').value || '#5865F2',
        verifyThumbnail: document.getElementById('cfg-verify-thumbnail').value.trim() || null,
        verifyImage: document.getElementById('cfg-verify-image').value.trim() || null,
        verifyFooter: document.getElementById('cfg-verify-footer').value.trim() || null,
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/config`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (result.success) {
          showToast('Konfigurasi panel verifikasi berhasil disimpan!', 'success');
          hideFloatingSaveBar();
          loadGuildDetails(currentGuildId);
        } else {
          showToast(result.error || 'Gagal menyimpan pengaturan', 'error');
        }
      } catch (err) {
        console.error('Save verify error:', err);
        showToast('Terjadi kesalahan koneksi server.', 'error');
      }
    });
  }

  // 2. Deploy or In-Place Update Verification Panel on Discord
  if (btnDeployVerify) {
    btnDeployVerify.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const channelId = document.getElementById('cfg-verify-channel').value;
      if (!channelId) {
        return showToast('Pilih Saluran Verifikasi terlebih dahulu!', 'error');
      }

      btnDeployVerify.disabled = true;
      btnDeployVerify.textContent = '⏳ Menyinkronkan Panel...';

      try {
        const payload = {
          channelId: channelId,
          title: document.getElementById('cfg-verify-title').value.trim(),
          desc: document.getElementById('cfg-verify-desc').value.trim(),
          buttonText: document.getElementById('cfg-verify-btn-text').value.trim() || 'Mulai Verifikasi',
          buttonEmoji: document.getElementById('cfg-verify-btn-emoji').value.trim() || '🛡️',
          color: document.getElementById('cfg-verify-color').value || '#5865F2',
          thumbnail: document.getElementById('cfg-verify-thumbnail').value.trim() || null,
          image: document.getElementById('cfg-verify-image').value.trim() || null,
          footer: document.getElementById('cfg-verify-footer').value.trim() || null,
        };

        const res = await fetch(`/api/guild/${currentGuildId}/deploy-verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();

        if (result.success) {
          showToast(result.message || 'Panel verifikasi berhasil dipasang/diperbarui di Discord!', 'success');
          loadGuildDetails(currentGuildId);
        } else {
          showToast(result.error || 'Gagal memasang panel verifikasi', 'error');
        }
      } catch (err) {
        console.error('Deploy error:', err);
        showToast('Terjadi kesalahan saat deploy panel.', 'error');
      } finally {
        btnDeployVerify.disabled = false;
        btnDeployVerify.textContent = '✏️ Perbarui Panel di Discord';
      }
    });
  }

  // 3. Save Security & Audit Settings
  if (formSecurity) {
    formSecurity.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const payload = {
        antiInvite: document.getElementById('cfg-anti-invite').checked,
        antiSpam: document.getElementById('cfg-anti-spam').checked,
        antiRaid: document.getElementById('cfg-anti-raid').checked,
        antiMention: document.getElementById('cfg-anti-mention').checked,
        logModChannel: document.getElementById('cfg-log-mod-channel')?.value || null,
        logMsgChannel: document.getElementById('cfg-log-msg-channel')?.value || null,
        logVoiceChannel: document.getElementById('cfg-log-voice-channel')?.value || null,
        logServerChannel: document.getElementById('cfg-log-server-channel')?.value || null,
        logJoinChannel: document.getElementById('cfg-log-join-channel')?.value || null,
        logLeaveChannel: document.getElementById('cfg-log-leave-channel')?.value || null,
        logVerifyChannel: document.getElementById('cfg-log-verify-channel')?.value || null,
        logChannel: document.getElementById('cfg-log-channel')?.value || null,
        trapChannel: document.getElementById('cfg-trap-channel')?.value || null,
        trapEnabled: document.getElementById('cfg-trap-enabled')?.checked || false,
        logCategories: {
          messages: document.getElementById('cfg-cat-log-messages')?.checked ?? true,
          members: document.getElementById('cfg-cat-log-members')?.checked ?? true,
          voice: document.getElementById('cfg-cat-log-voice')?.checked ?? false,
          server: document.getElementById('cfg-cat-log-server')?.checked ?? true,
          moderation: true,
        },
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/config`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (result.success) {
          showToast('Konfigurasi Keamanan & Audit berhasil disimpan!', 'success');
          hideFloatingSaveBar();
          loadGuildDetails(currentGuildId);
        } else {
          showToast(result.error || 'Gagal menyimpan konfigurasi', 'error');
        }
      } catch (err) {
        console.error('Save security error:', err);
        showToast('Terjadi kesalahan koneksi server.', 'error');
      }
    });
  }

  // 4. Save Voice Chat Settings & Panel Customizations
  if (formVoice) {
    formVoice.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const payload = {
        voiceEnabled: document.getElementById('cfg-voice-enabled').checked,
        voiceHubChannel: document.getElementById('cfg-voice-hub').value || null,
        voiceCategory: document.getElementById('cfg-voice-category').value || null,
        voicePanelTitle: document.getElementById('cfg-voice-panel-title').value.trim() || null,
        voicePanelColor: document.getElementById('cfg-voice-panel-color').value || '#5865F2',
        voicePanelFooter: document.getElementById('cfg-voice-panel-footer').value.trim() || null,
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/config`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (result.success) {
          showToast('Pengaturan Voice Chat Pribadi & Panel berhasil disimpan!', 'success');
          hideFloatingSaveBar();
          loadGuildDetails(currentGuildId);
        } else {
          showToast(result.error || 'Gagal menyimpan pengaturan', 'error');
        }
      } catch (err) {
        console.error('Save voice error:', err);
        showToast('Terjadi kesalahan koneksi server.', 'error');
      }
    });
  }

  // 5. Save Welcome Settings
  const formWelcome = document.getElementById('form-welcome');
  const btnSaveWelcomeTop = document.getElementById('btn-save-welcome-top');
  const btnSaveWelcome = document.getElementById('btn-save-welcome');

  const saveWelcomeConfig = async (e) => {
    if (e) e.preventDefault();
    if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

    const payload = {
      welcomeEnabled: document.getElementById('cfg-welcome-enabled').checked,
      welcomeChannel: document.getElementById('cfg-welcome-channel').value || null,
      welcomeAutoRole: document.getElementById('cfg-welcome-auto-role').value || null,
      welcomeDmEnabled: document.getElementById('cfg-welcome-dm-enabled').checked,
      welcomeTitle: document.getElementById('cfg-welcome-title').value.trim() || 'SELAMAT DATANG!',
      welcomeSubtitle: document.getElementById('cfg-welcome-subtitle').value.trim() || '',
      welcomeCardEnabled: document.getElementById('cfg-welcome-card-enabled').checked,
      welcomeFont: document.getElementById('cfg-welcome-font').value || 'modern',
      welcomeBgPreset: document.getElementById('cfg-welcome-bg-preset').value || 'galaxy',
      welcomeCustomBg: document.getElementById('cfg-welcome-custom-bg').value.trim() || null,
      welcomeLayout: document.getElementById('cfg-welcome-layout').value || 'modern_left',
      welcomeColor: document.getElementById('cfg-welcome-color').value || '#5865F2',
      welcomeMessage: document.getElementById('cfg-welcome-message').value.trim() || 'Selamat datang {user} di server **{server}**! 🎉',
    };

    try {
      const res = await fetch(`/api/guild/${currentGuildId}/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await res.json();
      if (result.success) {
        showToast('Pengaturan Sambutan (Welcome) berhasil disimpan!', 'success');
        hideFloatingSaveBar();
        loadGuildDetails(currentGuildId);
      } else {
        showToast(result.error || 'Gagal menyimpan pengaturan sambutan', 'error');
      }
    } catch (err) {
      console.error('Save welcome error:', err);
      showToast('Terjadi kesalahan saat menyimpan pengaturan sambutan.', 'error');
    }
  };

  if (formWelcome) formWelcome.addEventListener('submit', saveWelcomeConfig);
  if (btnSaveWelcomeTop) btnSaveWelcomeTop.addEventListener('click', saveWelcomeConfig);
  if (btnSaveWelcome) btnSaveWelcome.addEventListener('click', saveWelcomeConfig);

  // 6. Save Leave Settings
  const formLeave = document.getElementById('form-leave');
  const btnSaveLeaveTop = document.getElementById('btn-save-leave-top');
  const btnSaveLeave = document.getElementById('btn-save-leave');

  const saveLeaveConfig = async (e) => {
    if (e) e.preventDefault();
    if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

    const payload = {
      leaveEnabled: document.getElementById('cfg-leave-enabled').checked,
      leaveChannel: document.getElementById('cfg-leave-channel').value || null,
      leaveTitle: document.getElementById('cfg-leave-title').value.trim() || 'SAMPAI JUMPA!',
      leaveSubtitle: document.getElementById('cfg-leave-subtitle').value.trim() || '',
      leaveCardEnabled: document.getElementById('cfg-leave-card-enabled').checked,
      leaveFont: document.getElementById('cfg-leave-font').value || 'modern',
      leaveBgPreset: document.getElementById('cfg-leave-bg-preset').value || 'midnight',
      leaveCustomBg: document.getElementById('cfg-leave-custom-bg').value.trim() || null,
      leaveLayout: document.getElementById('cfg-leave-layout').value || 'modern_left',
      leaveColor: document.getElementById('cfg-leave-color').value || '#F43F5E',
      leaveMessage: document.getElementById('cfg-leave-message').value.trim() || 'Selamat tinggal **{username}**, semoga harimu menyenangkan! 👋',
    };

    try {
      const res = await fetch(`/api/guild/${currentGuildId}/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await res.json();
      if (result.success) {
        showToast('Pengaturan Perpisahan (Leave) berhasil disimpan!', 'success');
        hideFloatingSaveBar();
        loadGuildDetails(currentGuildId);
      } else {
        showToast(result.error || 'Gagal menyimpan pengaturan perpisahan', 'error');
      }
    } catch (err) {
      console.error('Save leave error:', err);
      showToast('Terjadi kesalahan saat menyimpan pengaturan perpisahan.', 'error');
    }
  };

  if (formLeave) formLeave.addEventListener('submit', saveLeaveConfig);
  if (btnSaveLeaveTop) btnSaveLeaveTop.addEventListener('click', saveLeaveConfig);
  if (btnSaveLeave) btnSaveLeave.addEventListener('click', saveLeaveConfig);

  // 7. Test Welcome Card Button
  const btnTestWelcome = document.getElementById('btn-test-welcome');
  if (btnTestWelcome) {
    btnTestWelcome.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const channelId = document.getElementById('cfg-welcome-channel').value;
      if (!channelId) {
        return showToast('Pilih Saluran Sambutan terlebih dahulu!', 'error');
      }

      btnTestWelcome.disabled = true;
      btnTestWelcome.textContent = '⏳ Mengirim Uji Coba...';

      const payload = {
        channelId: channelId,
        title: document.getElementById('cfg-welcome-title').value.trim(),
        subtitle: document.getElementById('cfg-welcome-subtitle').value.trim(),
        fontPreset: document.getElementById('cfg-welcome-font').value || 'modern',
        bgPreset: document.getElementById('cfg-welcome-bg-preset').value,
        customBgUrl: document.getElementById('cfg-welcome-custom-bg').value.trim(),
        layout: document.getElementById('cfg-welcome-layout').value,
        color: document.getElementById('cfg-welcome-color').value,
        message: document.getElementById('cfg-welcome-message').value.trim(),
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/test-welcome`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await res.json();

        if (result.success) {
          showToast(result.message || 'Kartu sambutan berhasil dikirimkan ke Discord!', 'success');
        } else {
          showToast(result.error || 'Gagal mengirim kartu sambutan', 'error');
        }
      } catch (err) {
        console.error('Test welcome error:', err);
        showToast('Terjadi kesalahan saat menguji sambutan.', 'error');
      } finally {
        btnTestWelcome.disabled = false;
        btnTestWelcome.textContent = '🧪 Uji Coba Kirim Welcome Card';
      }
    });
  }

  // 8. Test Leave Card Button
  const btnTestLeave = document.getElementById('btn-test-leave');
  if (btnTestLeave) {
    btnTestLeave.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const channelId = document.getElementById('cfg-leave-channel').value || document.getElementById('cfg-welcome-channel').value;
      if (!channelId) {
        return showToast('Pilih Saluran Perpisahan terlebih dahulu!', 'error');
      }

      btnTestLeave.disabled = true;
      btnTestLeave.textContent = '⏳ Mengirim Uji Coba...';

      const payload = {
        channelId: channelId,
        title: document.getElementById('cfg-leave-title').value.trim(),
        subtitle: document.getElementById('cfg-leave-subtitle').value.trim(),
        fontPreset: document.getElementById('cfg-leave-font').value || 'modern',
        bgPreset: document.getElementById('cfg-leave-bg-preset').value,
        customBgUrl: document.getElementById('cfg-leave-custom-bg').value.trim(),
        layout: document.getElementById('cfg-leave-layout').value,
        color: document.getElementById('cfg-leave-color').value,
        message: document.getElementById('cfg-leave-message').value.trim(),
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/test-leave`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await res.json();

        if (result.success) {
          showToast(result.message || 'Kartu perpisahan berhasil dikirimkan ke Discord!', 'success');
        } else {
          showToast(result.error || 'Gagal mengirim kartu perpisahan', 'error');
        }
      } catch (err) {
        console.error('Test leave error:', err);
        showToast('Terjadi kesalahan saat menguji perpisahan.', 'error');
      } finally {
        btnTestLeave.disabled = false;
        btnTestLeave.textContent = '🧪 Uji Coba Kirim Leave Card';
      }
    });
  }

  // Setup Log Test Buttons
  function setupLogTestButton(btnId, selectId, endpoint, logTypeLabel) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const select = document.getElementById(selectId);
      const fallbackSelect = document.getElementById('cfg-log-channel');
      const channelId = select?.value || fallbackSelect?.value;

      if (!channelId) {
        return showToast(`Pilih Saluran untuk ${logTypeLabel} terlebih dahulu!`, 'error');
      }

      const origText = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳...';

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channelId }),
        });
        const result = await res.json();
        if (result.success) {
          showToast(result.message || `Simulasi ${logTypeLabel} berhasil dikirim!`, 'success');
        } else {
          showToast(result.error || `Gagal mengirim tes ${logTypeLabel}`, 'error');
        }
      } catch (err) {
        console.error(`Test ${endpoint} error:`, err);
        showToast('Terjadi kesalahan saat menguji saluran log.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = origText;
      }
    });
  }

  setupLogTestButton('btn-test-log-mod', 'cfg-log-mod-channel', 'test-log-mod', 'Log Moderasi');
  setupLogTestButton('btn-test-log-msg', 'cfg-log-msg-channel', 'test-log-msg', 'Log Pesan');
  setupLogTestButton('btn-test-log-voice', 'cfg-log-voice-channel', 'test-log-voice', 'Log Voice');
  setupLogTestButton('btn-test-log-server', 'cfg-log-server-channel', 'test-log-server', 'Log Server');
  setupLogTestButton('btn-test-log-join', 'cfg-log-join-channel', 'test-log-join', 'Log Masuk');
  setupLogTestButton('btn-test-log-leave', 'cfg-log-leave-channel', 'test-log-leave', 'Log Keluar');
  setupLogTestButton('btn-test-log-verify', 'cfg-log-verify-channel', 'test-log-verify', 'Log Verifikasi');
  setupLogTestButton('btn-test-log-general', 'cfg-log-channel', 'test-log-general', 'Log Umum');

  // 8. Send Brand New Custom Embed to Discord
  if (btnSendEmbed) {
    btnSendEmbed.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const targetChannelId = embedTargetChannel.value;
      if (!targetChannelId) {
        return showToast('Silakan pilih saluran tujuan embed!', 'error');
      }

      btnSendEmbed.disabled = true;
      btnSendEmbed.textContent = '⏳ Mengirim Embed...';

      const payload = {
        channelId: targetChannelId,
        title: embedTitle.value.trim(),
        description: embedDesc.value.trim(),
        color: embedColor.value || '#5865F2',
        authorName: embedAuthor ? embedAuthor.value.trim() : '',
        footer: embedFooter ? embedFooter.value.trim() : '',
        thumbnailUrl: embedThumbnail ? embedThumbnail.value.trim() : '',
        imageUrl: embedImage ? embedImage.value.trim() : '',
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/send-embed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();

        if (result.success) {
          showToast(result.message || 'Pesan embed baru berhasil dikirim ke Discord!', 'success');
        } else {
          showToast(result.error || 'Gagal mengirim pesan embed', 'error');
        }
      } catch (err) {
        console.error('Send embed error:', err);
        showToast('Terjadi kesalahan saat mengirim embed.', 'error');
      } finally {
        btnSendEmbed.disabled = false;
        btnSendEmbed.textContent = '🚀 Kirim Embed Baru';
      }
    });
  }

  // 6. Update Existing Message Embed on Discord
  if (btnUpdateEmbed) {
    btnUpdateEmbed.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const targetChannelId = embedTargetChannel ? embedTargetChannel.value : '';
      const messageId = embedEditMsgId ? embedEditMsgId.value.trim() : '';

      if (!targetChannelId) return showToast('Pilih saluran tempat pesan berada!', 'error');
      if (!messageId) return showToast('Masukkan ID pesan yang ingin diedit!', 'error');

      btnUpdateEmbed.disabled = true;
      btnUpdateEmbed.textContent = '⏳ Memperbarui di Discord...';

      const payload = {
        channelId: targetChannelId,
        messageId: messageId,
        title: embedTitle.value.trim(),
        description: embedDesc.value.trim(),
        color: embedColor.value || '#5865F2',
        authorName: embedAuthor ? embedAuthor.value.trim() : '',
        footer: embedFooter ? embedFooter.value.trim() : '',
        thumbnailUrl: embedThumbnail ? embedThumbnail.value.trim() : '',
        imageUrl: embedImage ? embedImage.value.trim() : '',
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/edit-embed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();

        if (result.success) {
          showToast(result.message || 'Embed pesan di Discord berhasil diperbarui secara langsung!', 'success');
        } else {
          showToast(result.error || 'Gagal mengedit pesan di Discord', 'error');
        }
      } catch (err) {
        console.error('Update embed error:', err);
        showToast('Terjadi kesalahan saat mengupdate embed.', 'error');
      } finally {
        btnUpdateEmbed.disabled = false;
        btnUpdateEmbed.textContent = '💾 Perbarui Pesan di Discord';
      }
    });
  }
}

// ====================================================================
// SUB-SYSTEM: SUPPORT TICKETS
// ====================================================================
let currentTicketsList = [];
let ticketActiveFilter = 'all';

async function loadTickets(guildId) {
  if (!guildId) return;
  const tbody = document.getElementById('tickets-table-body');
  if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="table-loading">Memuat tiket...</td></tr>';

  try {
    const res = await fetch(`/api/guild/${guildId}/tickets`);
    const data = await res.json();
    if (!data.success) return;

    currentTicketsList = data.tickets || [];

    // Update Quick Stats
    const totalCount = currentTicketsList.length;
    const openCount = currentTicketsList.filter(t => t.status !== 'closed').length;
    const closedCount = currentTicketsList.filter(t => t.status === 'closed').length;

    const elTotal = document.getElementById('ticket-stat-total');
    const elOpen = document.getElementById('ticket-stat-open');
    const elClosed = document.getElementById('ticket-stat-closed');
    if (elTotal) elTotal.textContent = totalCount;
    if (elOpen) elOpen.textContent = openCount;
    if (elClosed) elClosed.textContent = closedCount;

    // Update inputs with saved config
    if (data.config) {
      const panelChan = document.getElementById('ticket-panel-channel');
      const catSelect = document.getElementById('ticket-category');
      const staffSelect = document.getElementById('ticket-staff-role');
      if (panelChan && data.config.ticketPanelChannel) panelChan.value = data.config.ticketPanelChannel;
      if (catSelect && data.config.ticketCategory) catSelect.value = data.config.ticketCategory;
      if (staffSelect && data.config.ticketStaffRole) staffSelect.value = data.config.ticketStaffRole;
    }

    renderTicketsTable(currentTicketsList, ticketActiveFilter);
  } catch (err) {
    console.error('Error loading tickets:', err);
    if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="table-loading text-rose">Gagal memuat tiket server.</td></tr>';
  }
}

function renderTicketsTable(tickets, filter = 'all') {
  const tbody = document.getElementById('tickets-table-body');
  if (!tbody) return;

  let filtered = tickets;
  if (filter === 'open') {
    filtered = tickets.filter(t => t.status !== 'closed');
  } else if (filter === 'closed') {
    filtered = tickets.filter(t => t.status === 'closed');
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="table-loading">Tidak ada tiket ${filter === 'all' ? '' : filter} untuk ditampilkan.</td></tr>`;
    return;
  }

  const categoryNames = {
    general: '🎫 Bantuan Umum',
    report: '🚨 Laporan Pelanggaran',
    partner: '🤝 Kerjasama',
  };

  tbody.innerHTML = filtered.map(t => {
    const isClosed = t.status === 'closed';
    const statusBadge = isClosed
      ? '<span class="badge-status badge-closed">🔒 Ditutup</span>'
      : '<span class="badge-status badge-open">🟢 Terbuka</span>';

    const dateStr = t.createdAt ? new Date(t.createdAt).toLocaleDateString('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }) : '-';

    const catName = categoryNames[t.category] || t.category || 'Umum';

    return `
      <tr>
        <td><strong>#${t.ticketNumber || (t.channelId ? t.channelId.slice(-4) : '0000')}</strong></td>
        <td><code>${t.userId || '-'}</code></td>
        <td><span class="sug-category-tag">${catName}</span></td>
        <td>${t.subject || t.reason || 'Tiket Pelayanan'}</td>
        <td class="text-subtle">${dateStr}</td>
        <td>${statusBadge}</td>
      </tr>
    `;
  }).join('');
}

// ====================================================================
// SUB-SYSTEM: GIVEAWAY HUB
// ====================================================================
let currentGiveawaysList = [];

async function loadGiveaways(guildId) {
  if (!guildId) return;
  const container = document.getElementById('giveaway-stream');
  if (container) container.innerHTML = '<div class="empty-state"><span class="empty-icon">⏳</span><p>Memuat giveaway server...</p></div>';

  try {
    const res = await fetch(`/api/guild/${guildId}/giveaways`);
    const data = await res.json();
    if (!data.success) return;

    currentGiveawaysList = data.giveaways || [];
    renderGiveaways(currentGiveawaysList);
  } catch (err) {
    console.error('Error loading giveaways:', err);
    if (container) container.innerHTML = '<div class="empty-state text-rose"><p>Gagal memuat data giveaway.</p></div>';
  }
}

function renderGiveaways(giveaways) {
  const container = document.getElementById('giveaway-stream');
  if (!container) return;

  if (!Array.isArray(giveaways) || giveaways.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon" data-icon="giveaways" data-icon-size="32"></span>
        <p>Belum ada giveaway yang dibuat di server ini.</p>
      </div>
    `;
    if (window.AppIcons) window.AppIcons.replacePlaceholders(container);
    return;
  }

  container.innerHTML = giveaways.map(g => {
    const isEnded = Boolean(g.ended || Date.now() >= g.endsAt);
    const endsDate = new Date(g.endsAt);
    const endsFormatted = endsDate.toLocaleDateString('id-ID', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    });

    const statusBadge = isEnded
      ? '<span class="badge-status badge-closed">Selesai</span>'
      : '<span class="badge-status badge-open">Berlangsung</span>';

    const participantsCount = Array.isArray(g.participants) ? g.participants.length : 0;
    const winnersStr = (Array.isArray(g.winners) && g.winners.length > 0)
      ? g.winners.map(w => `<span class="badge-status badge-accepted">&lt;@${w}&gt;</span>`).join(' ')
      : '*(Belum diundi)*';

    return `
      <div class="giveaway-card ${isEnded ? 'ended-card' : 'active-card'}">
        <div class="giveaway-card-header">
          <h4 class="giveaway-card-title">${escapeHtml(g.prize)}</h4>
          ${statusBadge}
        </div>
        <div class="giveaway-meta-row">
          <div class="giveaway-meta-item">
            <span data-icon="usersAlt" data-icon-size="14"></span>
            <strong>${participantsCount} Peserta</strong>
          </div>
          <div class="giveaway-meta-item">
            <span data-icon="award" data-icon-size="14"></span>
            <span>${g.winnersCount || 1} Kuota Pemenang</span>
          </div>
          <div class="giveaway-meta-item">
            <span data-icon="clock" data-icon-size="14"></span>
            <span>Berakhir: ${endsFormatted}</span>
          </div>
        </div>
        ${g.notes ? `<p class="card-subtitle mb-2" style="font-size: 0.85rem;"><em>${escapeHtml(g.notes)}</em></p>` : ''}
        ${isEnded ? `<div class="mb-3" style="font-size: 0.85rem;"><strong>Pemenang:</strong> ${winnersStr}</div>` : ''}
        <div class="giveaway-card-actions">
          <button type="button" class="btn btn-secondary btn-sm" onclick="rerollGiveawayPrompt('${g.messageId}')">
            ${window.AppIcons ? window.AppIcons.render('refresh', 13) : ''} Reroll Pemenang
          </button>
        </div>
      </div>
    `;
  }).join('');
  if (window.AppIcons) window.AppIcons.replacePlaceholders(container);
}

async function rerollGiveawayPrompt(messageId) {
  if (!currentGuildId || !messageId) return;
  if (!confirm('Apakah Anda yakin ingin memilih ulang (reroll) pemenang untuk giveaway ini? Bot akan mengirim pengumuman pemenang baru ke Discord.')) return;

  try {
    const res = await fetch(`/api/guild/${currentGuildId}/reroll-giveaway`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId })
    });
    const result = await res.json();
    if (result.success) {
      showToast(result.message || 'Pemenang baru berhasil diundi!', 'success');
      loadGiveaways(currentGuildId);
    } else {
      showToast(result.error || 'Gagal reroll pemenang', 'error');
    }
  } catch (err) {
    console.error('Reroll error:', err);
    showToast('Terjadi kesalahan saat reroll.', 'error');
  }
}

// ==========================================
// SUB-SYSTEM: SUGGESTION BOX (KOTAK SARAN)
// ==========================================
let currentSuggestionsList = [];
let suggestionActiveFilter = 'all';

async function loadSuggestions(guildId) {
  if (!guildId) return;
  const container = document.getElementById('suggestion-stream');
  if (container) container.innerHTML = '<div class="empty-state"><span class="empty-icon">⏳</span><p>Memuat saran server...</p></div>';

  try {
    const res = await fetch(`/api/guild/${guildId}/suggestions`);
    const data = await res.json();
    if (!data.success) return;

    currentSuggestionsList = data.suggestions || [];
    if (data.suggestionChannel) {
      const sugChanSelect = document.getElementById('suggestion-channel-select');
      if (sugChanSelect) sugChanSelect.value = data.suggestionChannel;
    }

    renderSuggestions(currentSuggestionsList, suggestionActiveFilter);
  } catch (err) {
    console.error('Error loading suggestions:', err);
    if (container) container.innerHTML = '<div class="empty-state text-rose"><p>Gagal memuat data saran.</p></div>';
  }
}

function renderSuggestions(suggestions, filter = 'all') {
  const container = document.getElementById('suggestion-stream');
  if (!container) return;

  let filtered = suggestions;
  if (filter !== 'all') {
    filtered = suggestions.filter(s => s.status === filter);
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon" data-icon="suggestions" data-icon-size="32"></span>
        <p>Tidak ada saran ${filter === 'all' ? '' : filter} untuk ditampilkan.</p>
      </div>
    `;
    if (window.AppIcons) window.AppIcons.replacePlaceholders(container);
    return;
  }

  container.innerHTML = filtered.map(s => {
    let statusBadge = '<span class="badge-status badge-pending">Menunggu</span>';
    if (s.status === 'accepted') statusBadge = '<span class="badge-status badge-accepted">Disetujui</span>';
    else if (s.status === 'rejected') statusBadge = '<span class="badge-status badge-rejected">Ditolak</span>';
    else if (s.status === 'considered') statusBadge = '<span class="badge-status badge-considered">Dipertimbangkan</span>';

    const upCount = Array.isArray(s.upvotes) ? s.upvotes.length : 0;
    const downCount = Array.isArray(s.downvotes) ? s.downvotes.length : 0;

    const dateStr = s.createdAt ? new Date(s.createdAt).toLocaleDateString('id-ID', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    }) : '-';

    return `
      <div class="suggestion-card" id="sug-card-${s.id}">
        <div class="suggestion-card-header">
          <div class="suggestion-author">
            <span class="sug-category-tag">${escapeHtml(s.category || 'Umum')}</span>
            <span class="text-subtle" style="font-size: 0.82rem;">Oleh ID: <code>${escapeHtml(s.authorId)}</code> • ${dateStr}</span>
          </div>
          <div>${statusBadge}</div>
        </div>

        <h4 class="suggestion-card-title">${escapeHtml(s.title)}</h4>
        <p class="suggestion-card-desc">${escapeHtml(s.description)}</p>

        <div class="suggestion-vote-row">
          <span class="vote-chip up">▲ ${upCount} Setuju</span>
          <span class="vote-chip down">▼ ${downCount} Tidak</span>
        </div>

        ${s.moderatorNote ? `
          <div class="suggestion-mod-note">
            <strong>Catatan Moderator:</strong> ${escapeHtml(s.moderatorNote)}
          </div>
        ` : ''}

        <div class="suggestion-mod-controls">
          <input type="text" id="mod-note-${s.id}" class="sug-note-input" placeholder="Tulis alasan respon staff (opsional)...">
          <button type="button" class="btn btn-secondary btn-sm" onclick="sendSuggestionDecision('${s.id}', 'accepted')">
            ${window.AppIcons ? window.AppIcons.render('check', 13) : ''} Terima
          </button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="sendSuggestionDecision('${s.id}', 'rejected')">
            ${window.AppIcons ? window.AppIcons.render('x', 13) : ''} Tolak
          </button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="sendSuggestionDecision('${s.id}', 'considered')">
            ${window.AppIcons ? window.AppIcons.render('clock', 13) : ''} Pertimbangkan
          </button>
        </div>
      </div>
    `;
  }).join('');
  if (window.AppIcons) window.AppIcons.replacePlaceholders(container);
}

async function sendSuggestionDecision(sugId, status) {
  if (!currentGuildId || !sugId) return;
  const noteInput = document.getElementById(`mod-note-${sugId}`);
  const note = noteInput ? noteInput.value.trim() : '';

  try {
    const res = await fetch(`/api/guild/${currentGuildId}/moderate-suggestion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sugId, status, note })
    });
    const result = await res.json();
    if (result.success) {
      showToast(result.message || 'Keputusan saran berhasil disimpan!', 'success');
      loadSuggestions(currentGuildId);
    } else {
      showToast(result.error || 'Gagal menyimpan keputusan', 'error');
    }
  } catch (err) {
    console.error('Moderation error:', err);
    showToast('Terjadi kesalahan saat memproses keputusan.', 'error');
  }
}

// ==========================================
// SUB-SYSTEM: ANNOUNCEMENT & POLL STUDIO
// ==========================================
function initStudioEvents() {
  const subtabAnn = document.getElementById('subtab-announcement');
  const subtabPoll = document.getElementById('subtab-poll');
  const cardAnn = document.getElementById('studio-announcement-card');
  const cardPoll = document.getElementById('studio-poll-card');
  const pollBtnPreview = document.getElementById('studio-poll-buttons-preview');

  if (subtabAnn && subtabPoll) {
    subtabAnn.addEventListener('click', () => {
      subtabAnn.classList.add('active');
      subtabPoll.classList.remove('active');
      if (cardAnn) cardAnn.style.display = 'block';
      if (cardPoll) cardPoll.style.display = 'none';
      if (pollBtnPreview) pollBtnPreview.style.display = 'none';
      updateAnnouncementSimulator();
    });

    subtabPoll.addEventListener('click', () => {
      subtabPoll.classList.add('active');
      subtabAnn.classList.remove('active');
      if (cardAnn) cardAnn.style.display = 'none';
      if (cardPoll) cardPoll.style.display = 'block';
      if (pollBtnPreview) pollBtnPreview.style.display = 'flex';
      updatePollSimulator();
    });
  }

  // Real-time Inputs for Announcement
  const annInputs = [
    'ann-title', 'ann-content', 'ann-color', 'ann-color-text',
    'ann-footer', 'ann-banner-url', 'ann-thumb-url', 'ann-ping-type', 'ann-target-channel'
  ];

  annInputs.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      if (id === 'ann-color') {
        const text = document.getElementById('ann-color-text');
        if (text) text.value = el.value.toUpperCase();
      } else if (id === 'ann-color-text') {
        const picker = document.getElementById('ann-color');
        if (picker && /^#[0-9A-Fa-f]{6}$/.test(el.value)) picker.value = el.value;
      }
      updateAnnouncementSimulator();
    });
    if (el.tagName === 'SELECT') {
      el.addEventListener('change', updateAnnouncementSimulator);
    }
  });

  // Real-time Inputs for Poll
  const pollInputs = ['poll-question', 'poll-opt-a', 'poll-opt-b', 'poll-opt-c', 'poll-opt-d', 'poll-target-channel'];
  pollInputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', updatePollSimulator);
      if (el.tagName === 'SELECT') el.addEventListener('change', updatePollSimulator);
    }
  });
}

function updateAnnouncementSimulator() {
  const annTitle = document.getElementById('ann-title');
  const annContent = document.getElementById('ann-content');
  const annColor = document.getElementById('ann-color');
  const annFooter = document.getElementById('ann-footer');
  const annBanner = document.getElementById('ann-banner-url');
  const annThumb = document.getElementById('ann-thumb-url');
  const annPing = document.getElementById('ann-ping-type');
  const annTarget = document.getElementById('ann-target-channel');

  const simChan = document.getElementById('studio-preview-channel');
  const simTitle = document.getElementById('studio-title-text');
  const simDesc = document.getElementById('studio-desc-text');
  const simEmbed = document.getElementById('studio-embed-card');
  const simFooter = document.getElementById('studio-footer-text');
  const simThumb = document.getElementById('studio-thumbnail-img');
  const simBanner = document.getElementById('studio-banner-img');
  const simMention = document.getElementById('studio-mention-preview');

  if (annTarget && simChan) {
    const selectedOption = annTarget.options[annTarget.selectedIndex];
    simChan.textContent = selectedOption && selectedOption.value ? selectedOption.textContent.replace(/^#\s*/, '') : 'pengumuman';
  }

  if (simTitle) simTitle.textContent = (annTitle && annTitle.value.trim()) ? `📢 ${annTitle.value.trim()}` : '📢 Judul Pengumuman';
  if (simDesc) simDesc.textContent = (annContent && annContent.value.trim()) ? annContent.value.trim() : 'Isi pengumuman akan ditampilkan di sini secara real-time saat Anda mengetik...';
  if (simEmbed && annColor) simEmbed.style.borderLeftColor = annColor.value || '#5865F2';
  if (simFooter) simFooter.textContent = (annFooter && annFooter.value.trim()) ? annFooter.value.trim() : 'Pengumuman Resmi';

  if (simThumb) {
    if (annThumb && annThumb.value.trim()) {
      simThumb.src = annThumb.value.trim();
      simThumb.style.display = 'block';
    } else {
      simThumb.style.display = 'none';
    }
  }

  if (simBanner) {
    if (annBanner && annBanner.value.trim()) {
      simBanner.src = annBanner.value.trim();
      simBanner.style.display = 'block';
    } else {
      simBanner.style.display = 'none';
    }
  }

  if (simMention && annPing) {
    const val = annPing.value;
    if (val === 'everyone') {
      simMention.textContent = '@everyone';
      simMention.style.display = 'inline-block';
    } else if (val === 'here') {
      simMention.textContent = '@here';
      simMention.style.display = 'inline-block';
    } else if (val && val !== 'none') {
      const selectedRoleOpt = annPing.options[annPing.selectedIndex];
      simMention.textContent = selectedRoleOpt ? selectedRoleOpt.textContent : '@Role';
      simMention.style.display = 'inline-block';
    } else {
      simMention.style.display = 'none';
    }
  }
}

function updatePollSimulator() {
  const pollTarget = document.getElementById('poll-target-channel');
  const pollQuestion = document.getElementById('poll-question');
  const optA = document.getElementById('poll-opt-a');
  const optB = document.getElementById('poll-opt-b');
  const optC = document.getElementById('poll-opt-c');
  const optD = document.getElementById('poll-opt-d');

  const simChan = document.getElementById('studio-preview-channel');
  const simTitle = document.getElementById('studio-title-text');
  const simDesc = document.getElementById('studio-desc-text');
  const simEmbed = document.getElementById('studio-embed-card');
  const simMention = document.getElementById('studio-mention-preview');
  const simThumb = document.getElementById('studio-thumbnail-img');
  const simBanner = document.getElementById('studio-banner-img');

  if (simMention) simMention.style.display = 'none';
  if (simThumb) simThumb.style.display = 'none';
  if (simBanner) simBanner.style.display = 'none';

  if (pollTarget && simChan) {
    const selectedOption = pollTarget.options[pollTarget.selectedIndex];
    simChan.textContent = selectedOption && selectedOption.value ? selectedOption.textContent.replace(/^#\s*/, '') : 'polling';
  }

  if (simTitle) simTitle.textContent = '📊 POLLING KOMUNITAS';
  if (simEmbed) simEmbed.style.borderLeftColor = '#06B6D4';

  const q = (pollQuestion && pollQuestion.value.trim()) ? pollQuestion.value.trim() : 'Pertanyaan Polling Anda?';
  const a = (optA && optA.value.trim()) ? optA.value.trim() : 'Pilihan A';
  const b = (optB && optB.value.trim()) ? optB.value.trim() : 'Pilihan B';
  const c = optC ? optC.value.trim() : '';
  const d = optD ? optD.value.trim() : '';

  let desc = `**${q}**\n\n`;
  desc += `🅰️ **A:** ${a} (0 suara • 0%)\n`;
  desc += `🅱️ **B:** ${b} (0 suara • 0%)\n`;
  if (c) desc += `🇨 **C:** ${c} (0 suara • 0%)\n`;
  if (d) desc += `🇩 **D:** ${d} (0 suara • 0%)\n`;
  desc += `\n> 📊 Total Suara: 0 Pemilih`;

  if (simDesc) simDesc.innerHTML = desc.replace(/\n/g, '<br>');

  const btnC = document.getElementById('sim-btn-c');
  const btnD = document.getElementById('sim-btn-d');
  if (btnC) {
    btnC.style.display = c ? 'inline-flex' : 'none';
    btnC.textContent = `🇨 ${c || 'Opsi C'}`;
  }
  if (btnD) {
    btnD.style.display = d ? 'inline-flex' : 'none';
    btnD.textContent = `🇩 ${d || 'Opsi D'}`;
  }
}

// ====================================================================
// SUB-SYSTEM: NEW FEATURES EVENT LISTENERS & SUBMISSIONS
// ====================================================================
function initNewFeatureListeners() {
  // 1. Deploy Ticket Panel
  const formTicketDeploy = document.getElementById('form-ticket-deploy');
  if (formTicketDeploy) {
    formTicketDeploy.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const channelId = document.getElementById('ticket-panel-channel').value;
      if (!channelId) return showToast('Pilih saluran panel tiket!', 'error');

      const btn = document.getElementById('btn-deploy-ticket-panel');
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Memasang Panel Tiket...';
      }

      const payload = {
        channelId,
        categoryId: document.getElementById('ticket-category')?.value || '',
        staffRoleId: document.getElementById('ticket-staff-role')?.value || '',
        color: document.getElementById('ticket-panel-color')?.value || '#5865F2',
        title: document.getElementById('ticket-panel-title')?.value.trim() || '',
        desc: document.getElementById('ticket-panel-desc')?.value.trim() || '',
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/deploy-ticket-panel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (result.success) {
          showToast(result.message || 'Panel tiket berhasil dipasang ke Discord!', 'success');
          loadTickets(currentGuildId);
        } else {
          showToast(result.error || 'Gagal memasang panel tiket', 'error');
        }
      } catch (err) {
        console.error('Deploy ticket error:', err);
        showToast('Terjadi kesalahan saat memasang panel tiket.', 'error');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🚀 Pasang / Perbarui Panel Tiket di Discord';
        }
      }
    });
  }

  // Refresh Tickets Button
  const btnRefreshTickets = document.getElementById('btn-refresh-tickets');
  if (btnRefreshTickets) {
    btnRefreshTickets.addEventListener('click', () => {
      if (currentGuildId) {
        loadTickets(currentGuildId);
        showToast('Data tiket diperbarui!', 'success');
      }
    });
  }

  // Ticket Filter Chips
  const ticketFilterGroup = document.getElementById('ticket-filter-group');
  if (ticketFilterGroup) {
    ticketFilterGroup.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        ticketFilterGroup.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        ticketActiveFilter = chip.getAttribute('data-filter') || 'all';
        renderTicketsTable(currentTicketsList, ticketActiveFilter);
      });
    });
  }

  // Ticket Color Sync
  const ticketColorInput = document.getElementById('ticket-panel-color');
  const ticketColorText = document.getElementById('ticket-panel-color-text');
  if (ticketColorInput && ticketColorText) {
    ticketColorInput.addEventListener('input', () => {
      ticketColorText.value = ticketColorInput.value.toUpperCase();
    });
    ticketColorText.addEventListener('input', () => {
      if (/^#[0-9A-Fa-f]{6}$/.test(ticketColorText.value)) {
        ticketColorInput.value = ticketColorText.value;
      }
    });
  }

  // 2. Create Giveaway
  const formCreateGiveaway = document.getElementById('form-create-giveaway');
  if (formCreateGiveaway) {
    formCreateGiveaway.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const channelId = document.getElementById('giveaway-channel')?.value;
      const prize = document.getElementById('giveaway-prize')?.value.trim();
      if (!channelId || !prize) return showToast('Saluran dan nama hadiah wajib diisi!', 'error');

      const btn = document.getElementById('btn-launch-giveaway');
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Meluncurkan Giveaway...';
      }

      const payload = {
        channelId,
        prize,
        durationValue: document.getElementById('giveaway-duration-val')?.value || 10,
        durationUnit: document.getElementById('giveaway-duration-unit')?.value || 'm',
        winnersCount: document.getElementById('giveaway-winners')?.value || 1,
        notes: document.getElementById('giveaway-notes')?.value.trim() || '',
        bannerUrl: document.getElementById('giveaway-banner')?.value.trim() || '',
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/create-giveaway`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (result.success) {
          showToast(result.message || 'Giveaway berhasil dimulai di Discord!', 'success');
          formCreateGiveaway.reset();
          loadGiveaways(currentGuildId);
        } else {
          showToast(result.error || 'Gagal membuat giveaway', 'error');
        }
      } catch (err) {
        console.error('Create giveaway error:', err);
        showToast('Terjadi kesalahan saat meluncurkan giveaway.', 'error');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🎁 Luncurkan Giveaway Sekarang';
        }
      }
    });
  }

  // Refresh Giveaways Button
  const btnRefreshGiveaways = document.getElementById('btn-refresh-giveaways');
  if (btnRefreshGiveaways) {
    btnRefreshGiveaways.addEventListener('click', () => {
      if (currentGuildId) {
        loadGiveaways(currentGuildId);
        showToast('Data giveaway diperbarui!', 'success');
      }
    });
  }

  // 3. Deploy Suggestion Panel
  const btnDeploySug = document.getElementById('btn-deploy-suggestion-panel');
  if (btnDeploySug) {
    btnDeploySug.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const channelId = document.getElementById('suggestion-channel-select')?.value;
      if (!channelId) return showToast('Silakan pilih saluran saran terlebih dahulu!', 'error');

      btnDeploySug.disabled = true;
      btnDeploySug.textContent = '⏳ Memasang Panel Saran...';

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/deploy-suggestion-panel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channelId })
        });
        const result = await res.json();
        if (result.success) {
          showToast(result.message || 'Panel saran berhasil dipasang di Discord!', 'success');
          loadSuggestions(currentGuildId);
        } else {
          showToast(result.error || 'Gagal memasang panel saran', 'error');
        }
      } catch (err) {
        console.error('Deploy suggestion error:', err);
        showToast('Terjadi kesalahan saat memasang panel saran.', 'error');
      } finally {
        btnDeploySug.disabled = false;
        btnDeploySug.textContent = '📌 Pasang Panel Kirim Saran di Saluran';
      }
    });
  }

  // Refresh Suggestions Button
  const btnRefreshSuggestions = document.getElementById('btn-refresh-suggestions');
  if (btnRefreshSuggestions) {
    btnRefreshSuggestions.addEventListener('click', () => {
      if (currentGuildId) {
        loadSuggestions(currentGuildId);
        showToast('Data saran diperbarui!', 'success');
      }
    });
  }

  // Suggestion Filter Chips
  const sugFilterGroup = document.getElementById('suggestion-filter-group');
  if (sugFilterGroup) {
    sugFilterGroup.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        sugFilterGroup.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        suggestionActiveFilter = chip.getAttribute('data-filter') || 'all';
        renderSuggestions(currentSuggestionsList, suggestionActiveFilter);
      });
    });
  }

  // 4. Broadcast Announcement
  const formAnnouncement = document.getElementById('form-broadcast-announcement');
  if (formAnnouncement) {
    formAnnouncement.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const channelId = document.getElementById('ann-target-channel')?.value;
      const title = document.getElementById('ann-title')?.value.trim();
      const content = document.getElementById('ann-content')?.value.trim();
      if (!channelId || !title || !content) {
        return showToast('Saluran siaran, judul, dan isi pengumuman wajib diisi!', 'error');
      }

      const btn = document.getElementById('btn-broadcast-announcement');
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Menyiarkan Pengumuman...';
      }

      const payload = {
        channelId,
        title,
        content,
        color: document.getElementById('ann-color')?.value || '#5865F2',
        pingType: document.getElementById('ann-ping-type')?.value || 'none',
        imageUrl: document.getElementById('ann-banner-url')?.value.trim() || '',
        thumbnailUrl: document.getElementById('ann-thumb-url')?.value.trim() || '',
        footer: document.getElementById('ann-footer')?.value.trim() || '',
        pinMessage: Boolean(document.getElementById('ann-pin-checkbox')?.checked),
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/broadcast-announcement`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (result.success) {
          showToast(result.message || 'Pengumuman resmi berhasil disiarkan ke Discord!', 'success');
        } else {
          showToast(result.error || 'Gagal menyiarkan pengumuman', 'error');
        }
      } catch (err) {
        console.error('Broadcast announcement error:', err);
        showToast('Terjadi kesalahan saat menyiarkan pengumuman.', 'error');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🚀 Siarkan Pengumuman Sekarang';
        }
      }
    });
  }

  // 5. Broadcast Poll
  const formPoll = document.getElementById('form-broadcast-poll');
  if (formPoll) {
    formPoll.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

      const channelId = document.getElementById('poll-target-channel')?.value;
      const question = document.getElementById('poll-question')?.value.trim();
      const optA = document.getElementById('poll-opt-a')?.value.trim();
      const optB = document.getElementById('poll-opt-b')?.value.trim();
      if (!channelId || !question || !optA || !optB) {
        return showToast('Saluran, pertanyaan, serta Opsi A dan Opsi B wajib diisi!', 'error');
      }

      const btn = document.getElementById('btn-broadcast-poll');
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Meluncurkan Polling...';
      }

      const payload = {
        channelId,
        question,
        optA,
        optB,
        optC: document.getElementById('poll-opt-c')?.value.trim() || '',
        optD: document.getElementById('poll-opt-d')?.value.trim() || '',
      };

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/broadcast-poll`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (result.success) {
          showToast(result.message || 'Polling komunitas berhasil diluncurkan ke Discord!', 'success');
        } else {
          showToast(result.error || 'Gagal meluncurkan polling', 'error');
        }
      } catch (err) {
        console.error('Broadcast poll error:', err);
        showToast('Terjadi kesalahan saat meluncurkan polling.', 'error');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '📊 Luncurkan Polling ke Discord';
        }
      }
    });
  }
}

// ====================================================================
// MODERN ERGONOMIC ENHANCEMENTS: SPOTLIGHT, PRESETS, SWATCHES & SAVE BAR
// ====================================================================

// 1. Quick Spotlight Command Palette (Ctrl+K)
function initSpotlightSearch() {
  const modal = document.getElementById('spotlight-modal');
  const backdrop = document.getElementById('spotlight-backdrop');
  const closeBtn = document.getElementById('btn-close-spotlight');
  const openBtn = document.getElementById('btn-open-spotlight');
  const input = document.getElementById('spotlight-input');
  const list = document.getElementById('spotlight-list');

  if (!modal || !input || !list) return;

  const SPOTLIGHT_ITEMS = [
    { id: 'overview', icon: '📊', title: 'Ringkasan & Status Server', desc: 'Pantau metrik status bot, ping, RAM, dan status aktif modul.', tab: 'overview', keywords: 'overview ringkasan beranda home ping ram' },
    { id: 'modules', icon: '📦', title: 'Pengaturan & Manajemen Modul', desc: 'Aktifkan atau nonaktifkan modul bot (hot-toggle) secara instan per server.', tab: 'modules', keywords: 'modules modul toggle aktif nonaktif fitur feature plugin' },
    { id: 'channels-roles', icon: '⚙️', title: 'Pengaturan Saluran & Peran', desc: 'Konfigurasikan saluran ModLog, saluran verifikasi, tiket, dan peran staf.', tab: 'channels-roles', keywords: 'channels roles saluran peran modlog modrole adminrole verifyrole ticketstaff' },
    { id: 'verify', icon: '🛡️', title: 'Sistem Verifikasi Member', desc: 'Saluran verifikasi, role terverifikasi, captcha teks, dan mode @everyone lockdown.', tab: 'verify', keywords: 'verify verifikasi captcha role lockdown hide protect' },
    { id: 'security', icon: '🚫', title: 'Keamanan & Audit Log Server', desc: 'Filter anti-link invite, anti-spam cepat, anti-raid, dan saluran log terpisah.', tab: 'security', keywords: 'security keamanan link invite spam raid log trap honeypot' },
    { id: 'voice', icon: '🎙️', title: 'Voice Chat Pribadi (Join-To-Create)', desc: 'Saluran master hub, panel privat lewat DM, kontrol privasi room.', tab: 'voice', keywords: 'voice suara j2c private room hub audio' },
    { id: 'welcome', icon: '🎉', title: 'Sambutan Member Baru (Welcome)', desc: 'Kartu canvas visual, custom background, font stylish, DM welcome, dan auto-role.', tab: 'welcome', keywords: 'welcome sambutan selamat datang canvas banner dm auto role' },
    { id: 'leave', icon: '👋', title: 'Perpisahan Member (Leave)', desc: 'Kartu canvas perpisahan otomatis, layout custom, dan pesan selamat tinggal.', tab: 'leave', keywords: 'leave perpisahan goodbye selamat tinggal canvas' },
    { id: 'tickets', icon: '🎫', title: 'Sistem Tiket Bantuan (Support)', desc: 'Panel tiket interaktif, auto-transcript HTML, role staff bantuan, dan log tiket.', tab: 'tickets', keywords: 'ticket tiket support bantuan cs customer service report' },
    { id: 'giveaways', icon: '🎁', title: 'Sistem Giveaway & Undian', desc: 'Luncurkan giveaway baru dengan tombol klaim interaktif dan live peserta.', tab: 'giveaways', keywords: 'giveaway hadiah undian prize event nitro' },
    { id: 'suggestions', icon: '💡', title: 'Kotak Saran & Ide Komunitas', desc: 'Tampung aspirasi member, pantau voting, dan moderasi saran langsung dari dashboard.', tab: 'suggestions', keywords: 'suggestion saran ide voting aspirasi rekomendasi' },
    { id: 'announcements', icon: '📢', title: 'Studio Siaran Pengumuman & Polling', desc: 'Rancang pengumuman resmi dengan live Discord simulator dan polling interaktif.', tab: 'announcements', keywords: 'announcement siaran broadcast pengumuman poll polling' },
    { id: 'embed', icon: '✨', title: 'Kustomisasi Panel & Embed Live', desc: 'Desain pesan embed baru atau edit panel yang sudah terpasang di Discord secara instan.', tab: 'embed', keywords: 'embed customizer simulator preview pesan custom' },
    { id: 'reactionroles', icon: '🎭', title: 'Sistem Reaction Roles (Tombol, Menu & Emoji)', desc: 'Rancang panel pemilihan role interaktif dengan tombol, dropdown, atau reaksi emoji.', tab: 'reactionroles', keywords: 'reaction role reactionrole rr button role menu emoji' },
    { id: 'roles', icon: '👥', title: 'Hierarki Role & Izin Server', desc: 'Daftar seluruh role server dan hak akses administrasi secara live.', tab: 'roles', keywords: 'roles role izin permission admin administrator' },
    { id: 'activity', icon: '🎮', title: 'Studio Aktivitas & Status Bot (Presence)', desc: 'Atur status online, custom presence, rotasi otomatis, streaming, dan live preview profil Discord.', tab: 'activity', keywords: 'activity status presence bermain streaming online idle dnd rotasi rotate' }
  ];

  let selectedIdx = 0;
  let currentFiltered = [...SPOTLIGHT_ITEMS];

  function openSpotlight() {
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    input.value = '';
    filterAndRender('');
    setTimeout(() => input.focus(), 50);
  }

  function closeSpotlight() {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function filterAndRender(query) {
    const q = query.toLowerCase().trim();
    if (!q) {
      currentFiltered = [...SPOTLIGHT_ITEMS];
    } else {
      currentFiltered = SPOTLIGHT_ITEMS.filter(item => 
        item.title.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
      );
    }

    selectedIdx = 0;
    if (currentFiltered.length === 0) {
      list.innerHTML = `
        <div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 0.9rem;">
          Tidak ada modul atau pengaturan yang cocok dengan "<strong>${query}</strong>".
        </div>
      `;
      return;
    }

    list.innerHTML = currentFiltered.map((item, idx) => `
      <div class="spotlight-item ${idx === 0 ? 'selected' : ''}" data-tab="${item.tab}" data-idx="${idx}">
        <div class="spotlight-item-content">
          <span class="spotlight-item-icon">${item.icon}</span>
          <div>
            <div class="spotlight-item-title">${item.title}</div>
            <div class="spotlight-item-desc">${item.desc}</div>
          </div>
        </div>
        <span class="spotlight-item-badge">Buka Tab</span>
      </div>
    `).join('');

    // Attach click handlers
    list.querySelectorAll('.spotlight-item').forEach(el => {
      el.addEventListener('click', () => {
        const tab = el.getAttribute('data-tab');
        if (tab) {
          switchTab(tab);
          closeSpotlight();
        }
      });
    });
  }

  function updateSelectedUI() {
    const items = list.querySelectorAll('.spotlight-item');
    items.forEach((item, idx) => {
      item.classList.toggle('selected', idx === selectedIdx);
      if (idx === selectedIdx) {
        item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }

  input.addEventListener('input', (e) => {
    filterAndRender(e.target.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentFiltered.length > 0) {
        selectedIdx = (selectedIdx + 1) % currentFiltered.length;
        updateSelectedUI();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentFiltered.length > 0) {
        selectedIdx = (selectedIdx - 1 + currentFiltered.length) % currentFiltered.length;
        updateSelectedUI();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (currentFiltered[selectedIdx]) {
        switchTab(currentFiltered[selectedIdx].tab);
        closeSpotlight();
      }
    } else if (e.key === 'Escape') {
      closeSpotlight();
    }
  });

  if (openBtn) openBtn.addEventListener('click', openSpotlight);
  if (closeBtn) closeBtn.addEventListener('click', closeSpotlight);
  if (backdrop) backdrop.addEventListener('click', closeSpotlight);

  // Global Ctrl+K / Cmd+K listener
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.classList.contains('open')) {
        closeSpotlight();
      } else {
        openSpotlight();
      }
    }
  });
}

// 2. Floating Unsaved Changes Bar & Auto-Save Shortcut
function showFloatingSaveBar() {
  const bar = document.getElementById('floating-save-bar');
  if (bar) {
    bar.classList.add('show');
    bar.setAttribute('aria-hidden', 'false');
  }
}

function hideFloatingSaveBar() {
  const bar = document.getElementById('floating-save-bar');
  if (bar) {
    bar.classList.remove('show');
    bar.setAttribute('aria-hidden', 'true');
  }
}

function initFloatingSaveBar() {
  const bar = document.getElementById('floating-save-bar');
  const btnDiscard = document.getElementById('btn-discard-floating');
  const btnSave = document.getElementById('btn-save-floating');

  if (!bar) return;

  // Track change on all setting forms
  const settingsForms = document.querySelectorAll('.settings-form, #form-verify, #form-security, #form-voice, #form-welcome, #form-leave');
  settingsForms.forEach(form => {
    form.addEventListener('input', () => showFloatingSaveBar());
    form.addEventListener('change', () => showFloatingSaveBar());
  });

  if (btnDiscard) {
    btnDiscard.addEventListener('click', () => {
      if (currentGuildData && currentGuildData.config) {
        populateSavedConfig(currentGuildData.config);
      }
      hideFloatingSaveBar();
      showToast('Perubahan yang belum disimpan telah dibatalkan.', 'info');
    });
  }

  if (btnSave) {
    btnSave.addEventListener('click', () => {
      const activePanel = document.querySelector('.tab-panel.active');
      const form = activePanel ? activePanel.querySelector('form.settings-form, form') : null;
      if (form) {
        if (typeof form.requestSubmit === 'function') {
          form.requestSubmit();
        } else {
          form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
        hideFloatingSaveBar();
      } else {
        showToast('Tidak ada konfigurasi yang dapat disimpan pada tab saat ini.', 'info');
      }
    });
  }

  // Ctrl+S / Cmd+S Global Save Shortcut
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      const activePanel = document.querySelector('.tab-panel.active');
      const form = activePanel ? activePanel.querySelector('form.settings-form, form') : null;
      if (form) {
        if (typeof form.requestSubmit === 'function') {
          form.requestSubmit();
        } else {
          form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
        hideFloatingSaveBar();
      }
    }
  });
}

// 3. Quick Palette Color Swatches
function initPaletteSwatches() {
  document.querySelectorAll('.palette-swatches-row').forEach(row => {
    const targetId = row.getAttribute('data-target');
    if (!targetId) return;

    row.querySelectorAll('.swatch-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const color = btn.getAttribute('data-color');
        if (!color) return;

        const colorInput = document.getElementById(targetId);
        const textInput = document.getElementById(`${targetId}-text`);

        if (colorInput) {
          colorInput.value = color;
          colorInput.dispatchEvent(new Event('input', { bubbles: true }));
          colorInput.dispatchEvent(new Event('change', { bubbles: true }));
        }

        if (textInput) {
          textInput.value = color;
          textInput.dispatchEvent(new Event('input', { bubbles: true }));
        }

        row.querySelectorAll('.swatch-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        showFloatingSaveBar();
      });
    });
  });
}

// 4. Quick Tag Inserter Pills
function initTagPills() {
  document.querySelectorAll('.tag-pills-row').forEach(row => {
    const targetId = row.getAttribute('data-target');
    if (!targetId) return;

    row.querySelectorAll('.tag-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        const insertText = pill.getAttribute('data-insert');
        if (!insertText) return;

        const targetEl = document.getElementById(targetId);
        if (!targetEl) return;

        const start = targetEl.selectionStart !== undefined ? targetEl.selectionStart : targetEl.value.length;
        const end = targetEl.selectionEnd !== undefined ? targetEl.selectionEnd : targetEl.value.length;
        const before = targetEl.value.substring(0, start);
        const after = targetEl.value.substring(end);

        targetEl.value = before + insertText + after;
        const newCursorPos = start + insertText.length;
        targetEl.selectionStart = newCursorPos;
        targetEl.selectionEnd = newCursorPos;

        targetEl.dispatchEvent(new Event('input', { bubbles: true }));
        targetEl.focus();

        showFloatingSaveBar();
        showToast(`Variabel '${insertText}' berhasil disisipkan!`, 'info');
      });
    });
  });
}

// 5. Smart Presets for Security, Verification, and Welcome
function initQuickPresets() {
  document.querySelectorAll('.btn-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      const preset = btn.getAttribute('data-preset');
      if (!preset) return;

      // Verification Presets
      if (preset === 'verify-image') {
        const mode = document.getElementById('cfg-verify-mode');
        const btnText = document.getElementById('cfg-verify-btn-text');
        const btnEmoji = document.getElementById('cfg-verify-btn-emoji');
        const hideCh = document.getElementById('cfg-hide-channels');
        const title = document.getElementById('cfg-verify-title');
        const desc = document.getElementById('cfg-verify-desc');
        const color = document.getElementById('cfg-verify-color');
        const colorText = document.getElementById('cfg-verify-color-text');

        if (mode) mode.value = 'image';
        if (btnText) btnText.value = 'Mulai Verifikasi';
        if (btnEmoji) btnEmoji.value = '🖼️';
        if (hideCh) hideCh.checked = true;
        if (title) title.value = '🖼️ Verifikasi Kode Gambar Captcha';
        if (desc) desc.value = 'Selamat datang! Baca 6 karakter pada gambar canvas anti-bot untuk menyelesaikan verifikasi dan membuka akses ke seluruh channel server.';
        if (color) { color.value = '#5865F2'; color.dispatchEvent(new Event('input')); }
        if (colorText) colorText.value = '#5865F2';

        showFloatingSaveBar();
        showToast('Preset: Canvas Image Captcha berhasil diterapkan!', 'success');
      } else if (preset === 'verify-emoji') {
        const mode = document.getElementById('cfg-verify-mode');
        const btnText = document.getElementById('cfg-verify-btn-text');
        const btnEmoji = document.getElementById('cfg-verify-btn-emoji');
        const hideCh = document.getElementById('cfg-hide-channels');
        const title = document.getElementById('cfg-verify-title');
        const desc = document.getElementById('cfg-verify-desc');
        const color = document.getElementById('cfg-verify-color');
        const colorText = document.getElementById('cfg-verify-color-text');

        if (mode) mode.value = 'emoji';
        if (btnText) btnText.value = 'Verifikasi Simbol';
        if (btnEmoji) btnEmoji.value = '🎯';
        if (hideCh) hideCh.checked = true;
        if (title) title.value = '🎯 Verifikasi Simbol (Emoji Match)';
        if (desc) desc.value = 'Selamat datang! Cukup 1 klik pada tombol simbol yang sesuai untuk memverifikasi akun Anda secara instan dan ramah ponsel.';
        if (color) { color.value = '#06B6D4'; color.dispatchEvent(new Event('input')); }
        if (colorText) colorText.value = '#06B6D4';

        showFloatingSaveBar();
        showToast('Preset: Emoji Match Picker berhasil diterapkan!', 'success');
      } else if (preset === 'verify-text' || preset === 'verify-captcha') {
        const mode = document.getElementById('cfg-verify-mode');
        const btnText = document.getElementById('cfg-verify-btn-text');
        const btnEmoji = document.getElementById('cfg-verify-btn-emoji');
        const hideCh = document.getElementById('cfg-hide-channels');
        const title = document.getElementById('cfg-verify-title');
        const desc = document.getElementById('cfg-verify-desc');
        const color = document.getElementById('cfg-verify-color');
        const colorText = document.getElementById('cfg-verify-color-text');

        if (mode) mode.value = 'text';
        if (btnText) btnText.value = 'Mulai Verifikasi';
        if (btnEmoji) btnEmoji.value = '🔤';
        if (hideCh) hideCh.checked = true;
        if (title) title.value = '🔤 Verifikasi Kode Teks Alfanumerik';
        if (desc) desc.value = 'Selamat datang! Ketik ulang kode keamanan singkat di formulir untuk membuka akses penuh ke seluruh saluran server.';
        if (color) { color.value = '#5865F2'; color.dispatchEvent(new Event('input')); }
        if (colorText) colorText.value = '#5865F2';

        showFloatingSaveBar();
        showToast('Preset: Captcha Teks berhasil diterapkan!', 'success');
      } else if (preset === 'verify-direct') {
        const mode = document.getElementById('cfg-verify-mode');
        const btnText = document.getElementById('cfg-verify-btn-text');
        const btnEmoji = document.getElementById('cfg-verify-btn-emoji');
        const hideCh = document.getElementById('cfg-hide-channels');
        const title = document.getElementById('cfg-verify-title');
        const desc = document.getElementById('cfg-verify-desc');
        const color = document.getElementById('cfg-verify-color');
        const colorText = document.getElementById('cfg-verify-color-text');

        if (mode) mode.value = 'direct';
        if (btnText) btnText.value = 'Verifikasi Sekarang';
        if (btnEmoji) btnEmoji.value = '⚡';
        if (hideCh) hideCh.checked = true;
        if (title) title.value = '⚡ Verifikasi Instan Komunitas';
        if (desc) desc.value = 'Klik tombol di bawah ini satu kali untuk langsung mendapatkan role anggota dan membuka seluruh obrolan server.';
        if (color) { color.value = '#10B981'; color.dispatchEvent(new Event('input')); }
        if (colorText) colorText.value = '#10B981';

        showFloatingSaveBar();
        showToast('Preset: Tombol Instan 1-Klik berhasil diterapkan!', 'success');
      } else if (preset === 'verify-math') {
        const mode = document.getElementById('cfg-verify-mode');
        const btnText = document.getElementById('cfg-verify-btn-text');
        const btnEmoji = document.getElementById('cfg-verify-btn-emoji');
        const hideCh = document.getElementById('cfg-hide-channels');
        const title = document.getElementById('cfg-verify-title');
        const desc = document.getElementById('cfg-verify-desc');
        const color = document.getElementById('cfg-verify-color');
        const colorText = document.getElementById('cfg-verify-color-text');

        if (mode) mode.value = 'math';
        if (btnText) btnText.value = 'Jawab Soal Verifikasi';
        if (btnEmoji) btnEmoji.value = '🔢';
        if (hideCh) hideCh.checked = true;
        if (title) title.value = '🔢 Verifikasi Matematika Anggota';
        if (desc) desc.value = 'Jawab pertanyaan matematika sederhana berikut untuk memverifikasi bahwa akun Anda bukan bot spam otomatis.';
        if (color) { color.value = '#8B5CF6'; color.dispatchEvent(new Event('input')); }
        if (colorText) colorText.value = '#8B5CF6';

        showFloatingSaveBar();
        showToast('Preset: Soal Matematika berhasil diterapkan!', 'success');
      }

      // Security Presets
      if (preset === 'sec-recommended') {
        const antiInvite = document.getElementById('cfg-anti-invite');
        const antiSpam = document.getElementById('cfg-anti-spam');
        const antiRaid = document.getElementById('cfg-anti-raid');
        const antiMention = document.getElementById('cfg-anti-mention');

        if (antiInvite) antiInvite.checked = true;
        if (antiSpam) antiSpam.checked = true;
        if (antiRaid) antiRaid.checked = true;
        if (antiMention) antiMention.checked = false;

        showFloatingSaveBar();
        showToast('Preset Keamanan: "Aman & Nyaman" diterapkan!', 'success');
      } else if (preset === 'sec-casual') {
        const antiInvite = document.getElementById('cfg-anti-invite');
        const antiSpam = document.getElementById('cfg-anti-spam');
        const antiRaid = document.getElementById('cfg-anti-raid');
        const antiMention = document.getElementById('cfg-anti-mention');

        if (antiInvite) antiInvite.checked = false;
        if (antiSpam) antiSpam.checked = true;
        if (antiRaid) antiRaid.checked = false;
        if (antiMention) antiMention.checked = false;

        showFloatingSaveBar();
        showToast('Preset Keamanan: "Komunitas Santai" diterapkan!', 'success');
      } else if (preset === 'sec-strict') {
        const antiInvite = document.getElementById('cfg-anti-invite');
        const antiSpam = document.getElementById('cfg-anti-spam');
        const antiRaid = document.getElementById('cfg-anti-raid');
        const antiMention = document.getElementById('cfg-anti-mention');
        const trapEnabled = document.getElementById('cfg-trap-enabled');

        if (antiInvite) antiInvite.checked = true;
        if (antiSpam) antiSpam.checked = true;
        if (antiRaid) antiRaid.checked = true;
        if (antiMention) antiMention.checked = true;
        if (trapEnabled) trapEnabled.checked = true;

        showFloatingSaveBar();
        showToast('Preset Keamanan: "Mode Siaga / Ketat" diterapkan!', 'success');
      }

      // Welcome Presets
      if (preset === 'welcome-friendly') {
        const title = document.getElementById('cfg-welcome-title');
        const subtitle = document.getElementById('cfg-welcome-subtitle');
        const msg = document.getElementById('cfg-welcome-message');
        const font = document.getElementById('cfg-welcome-font');
        const layout = document.getElementById('cfg-welcome-layout');
        const bg = document.getElementById('cfg-welcome-bg-preset');
        const color = document.getElementById('cfg-welcome-color');
        const colorText = document.getElementById('cfg-welcome-color-text');

        if (title) title.value = 'SELAMAT DATANG!';
        if (subtitle) subtitle.value = 'Senang sekali kamu bisa bergabung bersama kami! 🎉';
        if (msg) msg.value = 'Selamat datang {user} di server **{server}**! Jangan lupa cek info server dan sapa teman-teman lainnya ya! 🎉';
        if (font) { font.value = 'modern'; setActiveChip('#welcome-font-chips', 'data-font', 'modern'); }
        if (layout) { layout.value = 'modern_left'; setActiveChip('#welcome-layout-chips', 'data-layout', 'modern_left'); }
        if (bg) { bg.value = 'galaxy'; setActiveChip('#welcome-bg-chips', 'data-bg', 'galaxy'); }
        if (color) { color.value = '#5865F2'; color.dispatchEvent(new Event('input')); }
        if (colorText) colorText.value = '#5865F2';

        showFloatingSaveBar();
        showToast('Preset Sambutan: "Ramah & Hangat" diterapkan!', 'success');
      } else if (preset === 'welcome-gaming') {
        const title = document.getElementById('cfg-welcome-title');
        const subtitle = document.getElementById('cfg-welcome-subtitle');
        const msg = document.getElementById('cfg-welcome-message');
        const font = document.getElementById('cfg-welcome-font');
        const layout = document.getElementById('cfg-welcome-layout');
        const bg = document.getElementById('cfg-welcome-bg-preset');
        const color = document.getElementById('cfg-welcome-color');
        const colorText = document.getElementById('cfg-welcome-color-text');

        if (title) title.value = 'READY PLAYER ONE!';
        if (subtitle) subtitle.value = 'Selamat bergabung di markas gaming & turnamen! 🎮';
        if (msg) msg.value = '🎮 Let\'s go {user}! Selamat datang di server **{server}**, persiapkan gear-mu untuk mabar seru!';
        if (font) { font.value = 'gaming'; setActiveChip('#welcome-font-chips', 'data-font', 'gaming'); }
        if (layout) { layout.value = 'cyberpunk_hud'; setActiveChip('#welcome-layout-chips', 'data-layout', 'cyberpunk_hud'); }
        if (bg) { bg.value = 'cyberpunk'; setActiveChip('#welcome-bg-chips', 'data-bg', 'cyberpunk'); }
        if (color) { color.value = '#10B981'; color.dispatchEvent(new Event('input')); }
        if (colorText) colorText.value = '#10B981';

        showFloatingSaveBar();
        showToast('Preset Sambutan: "Komunitas Gamer" diterapkan!', 'success');
      } else if (preset === 'welcome-minimal') {
        const title = document.getElementById('cfg-welcome-title');
        const subtitle = document.getElementById('cfg-welcome-subtitle');
        const msg = document.getElementById('cfg-welcome-message');
        const font = document.getElementById('cfg-welcome-font');
        const layout = document.getElementById('cfg-welcome-layout');
        const bg = document.getElementById('cfg-welcome-bg-preset');
        const color = document.getElementById('cfg-welcome-color');
        const colorText = document.getElementById('cfg-welcome-color-text');

        if (title) title.value = 'WELCOME';
        if (subtitle) subtitle.value = 'Enjoy your stay in our server.';
        if (msg) msg.value = 'Halo {user}, selamat datang di **{server}**.';
        if (font) { font.value = 'modern'; setActiveChip('#welcome-font-chips', 'data-font', 'modern'); }
        if (layout) { layout.value = 'minimalist_glass'; setActiveChip('#welcome-layout-chips', 'data-layout', 'minimalist_glass'); }
        if (bg) { bg.value = 'midnight'; setActiveChip('#welcome-bg-chips', 'data-bg', 'midnight'); }
        if (color) { color.value = '#06B6D4'; color.dispatchEvent(new Event('input')); }
        if (colorText) colorText.value = '#06B6D4';

        showFloatingSaveBar();
        showToast('Preset Sambutan: "Modern Minimalis" diterapkan!', 'success');
      }
    });
  });
}

// 6. Mobile Sidebar Responsive Drawer Toggle
function initMobileSidebar() {
  const toggleBtn = document.getElementById('btn-mobile-sidebar');
  const sidebar = document.querySelector('.sidebar');
  if (!toggleBtn || !sidebar) return;

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sidebar.classList.toggle('open');
  });

  // Close when tapping outside
  document.addEventListener('click', (e) => {
    if (sidebar.classList.contains('open') && !sidebar.contains(e.target) && e.target !== toggleBtn) {
      sidebar.classList.remove('open');
    }
  });

  // Close when tapping a navigation tab
  sidebar.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      sidebar.classList.remove('open');
    });
  });
}

// ====================================================================
// 7. ROLE PANELS (REACTION ROLES) WEB DASHBOARD MODULE
// ====================================================================
let stagedRROles = [];
let editingRRPanelId = null;
let cachedRRPanels = [];
let currentRRStep = 1;

function initReactionRolesWebModule() {
  const btnAddItem = document.getElementById('btn-rr-add-role-item');
  const roleSelect = document.getElementById('rr-add-role-select');
  const emojiInput = document.getElementById('rr-add-role-emoji');
  const styleSelect = document.getElementById('rr-add-role-style');
  const labelInput = document.getElementById('rr-add-role-label');
  const descInput = document.getElementById('rr-add-role-desc');
  const groupInput = document.getElementById('rr-add-role-group');
  const successMsgInput = document.getElementById('rr-add-role-success-msg');
  const removeMsgInput = document.getElementById('rr-add-role-remove-msg');
  const valBadge = document.getElementById('rr-role-validation-badge');
  const stagedContainer = document.getElementById('rr-staged-roles-list');
  const formCreateRR = document.getElementById('form-create-rr');
  const btnRefreshRR = document.getElementById('btn-refresh-rr');
  const btnCancelEditRR = document.getElementById('btn-cancel-edit-rr');
  const btnCloseRRBuilder = document.getElementById('btn-close-rr-builder');
  const btnOpenRRCreator = document.getElementById('btn-open-rr-creator');
  const btnSaveDraft = document.getElementById('btn-save-rr-draft');
  const builderContainer = document.getElementById('rr-builder-container');

  // Open Builder for new panel
  if (btnOpenRRCreator) {
    btnOpenRRCreator.addEventListener('click', () => {
      resetRREditForm();
      if (builderContainer) {
        builderContainer.style.display = 'block';
        builderContainer.scrollIntoView({ behavior: 'smooth' });
      }
    });
  }

  // Close Builder
  if (btnCloseRRBuilder) {
    btnCloseRRBuilder.addEventListener('click', () => {
      resetRREditForm();
      if (builderContainer) builderContainer.style.display = 'none';
    });
  }

  if (btnCancelEditRR) {
    btnCancelEditRR.addEventListener('click', () => {
      resetRREditForm();
      if (builderContainer) builderContainer.style.display = 'none';
      showToast('Pembuatan / pengeditan panel ditutup.', 'info');
    });
  }

  // Step Navigation Tabs
  const stepTabs = document.querySelectorAll('.rr-step-tab');
  stepTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const step = parseInt(tab.getAttribute('data-step'), 10) || 1;
      switchRRStep(step);
    });
  });

  // Pre-validate role hierarchy on select change
  if (roleSelect) {
    roleSelect.addEventListener('change', async () => {
      const roleId = roleSelect.value;
      if (!roleId || !currentGuildId) {
        if (valBadge) {
          valBadge.textContent = 'Pilih role untuk cek hierarki';
          valBadge.style.background = 'rgba(255,255,255,0.05)';
          valBadge.style.color = 'var(--text-muted)';
        }
        return;
      }

      const selectedOpt = roleSelect.options[roleSelect.selectedIndex];
      const roleName = selectedOpt?.getAttribute('data-name') || selectedOpt?.textContent.replace('@', '').trim();
      if (labelInput && !labelInput.value) {
        labelInput.value = roleName;
      }

      if (valBadge) {
        valBadge.textContent = '⏳ Memeriksa izin...';
        valBadge.style.background = 'rgba(245,158,11,0.15)';
        valBadge.style.color = '#f59e0b';
      }

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/reaction-roles/validate-role`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roleId })
        });
        const data = await res.json();
        if (data.success && data.manageable) {
          if (valBadge) {
            valBadge.textContent = '✅ Siap (Dapat Dikelola Bot)';
            valBadge.style.background = 'rgba(16,185,129,0.2)';
            valBadge.style.color = '#10b981';
          }
        } else {
          if (valBadge) {
            valBadge.textContent = `⚠️ ${data.reason || 'Hierarki di atas bot'}`;
            valBadge.style.background = 'rgba(239,68,68,0.2)';
            valBadge.style.color = '#f87171';
          }
        }
      } catch (_) {
        if (valBadge) {
          valBadge.textContent = 'ℹ️ Siap';
          valBadge.style.background = 'rgba(255,255,255,0.05)';
          valBadge.style.color = 'var(--text-muted)';
        }
      }
    });
  }

  // Add Role Item button
  if (btnAddItem) {
    btnAddItem.addEventListener('click', () => {
      const selectedOpt = roleSelect.options[roleSelect.selectedIndex];
      if (!selectedOpt || !selectedOpt.value) {
        return showToast('Silakan pilih role Discord terlebih dahulu!', 'error');
      }

      const roleId = selectedOpt.value;
      const roleName = selectedOpt.getAttribute('data-name') || selectedOpt.textContent.replace('@', '').trim();
      const label = labelInput?.value.trim() || roleName;
      const emoji = emojiInput?.value.trim() || '✨';
      const style = styleSelect?.value || 'Primary';
      const description = descInput?.value.trim() || null;
      const exclusiveGroupId = groupInput?.value.trim() || null;
      const customSuccessMsg = successMsgInput?.value.trim() || null;
      const customRemoveMsg = removeMsgInput?.value.trim() || null;

      // Duplicate check
      if (stagedRROles.some((r) => r.roleId === roleId)) {
        return showToast('Role ini sudah ada di dalam panel!', 'info');
      }

      if (stagedRROles.length >= 25) {
        return showToast('Maksimum 25 role per panel sesuai limitasi Discord!', 'error');
      }

      stagedRROles.push({
        roleId,
        roleName,
        label,
        emoji,
        style,
        description,
        exclusiveGroupId,
        customSuccessMsg,
        customRemoveMsg,
        enabled: true,
      });

      // Clear input fields
      if (labelInput) labelInput.value = '';
      if (descInput) descInput.value = '';
      if (groupInput) groupInput.value = '';
      if (successMsgInput) successMsgInput.value = '';
      if (removeMsgInput) removeMsgInput.value = '';

      renderStagedRoles();
      updateDiscordSimulatorPreview();
      showToast(`Role @${roleName} ditambahkan ke panel.`, 'info');
    });
  }

  // Live Simulator input listeners
  const liveInputs = [
    'rr-title', 'rr-desc', 'rr-content', 'rr-color', 'rr-color-text',
    'rr-author-name', 'rr-author-icon', 'rr-footer', 'rr-footer-icon',
    'rr-image-url', 'rr-thumb-url', 'rr-mode', 'rr-type', 'rr-show-timestamp',
    'rr-allow-reset', 'rr-show-role-list'
  ];
  liveInputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', updateDiscordSimulatorPreview);
      el.addEventListener('change', updateDiscordSimulatorPreview);
    }
  });

  // Filter and Search inputs
  ['rr-search-input', 'rr-filter-status', 'rr-filter-mode', 'rr-filter-type'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', applyRRFilters);
  });

  // Save Draft action
  if (btnSaveDraft) {
    btnSaveDraft.addEventListener('click', async (e) => {
      e.preventDefault();
      await submitRolePanel(false);
    });
  }

  // Deploy / Publish form submit
  if (formCreateRR) {
    formCreateRR.addEventListener('submit', async (e) => {
      e.preventDefault();
      await submitRolePanel(true);
    });
  }

  if (btnRefreshRR) {
    btnRefreshRR.addEventListener('click', () => {
      if (currentGuildId) {
        loadReactionRolesList(currentGuildId);
        showToast('Daftar Role Panels diperbarui.', 'info');
      }
    });
  }
}

function switchRRStep(stepNumber) {
  currentRRStep = stepNumber;
  document.querySelectorAll('.rr-step-tab').forEach(tab => {
    const tabStep = parseInt(tab.getAttribute('data-step'), 10) || 1;
    if (tabStep === stepNumber) {
      tab.className = 'btn btn-sm btn-primary rr-step-tab';
    } else {
      tab.className = 'btn btn-sm btn-secondary rr-step-tab';
    }
  });

  for (let i = 1; i <= 4; i++) {
    const pane = document.getElementById(`rr-step-${i}`);
    if (pane) {
      pane.style.display = i === stepNumber ? 'block' : 'none';
    }
  }
}

function renderStagedRoles() {
  const stagedContainer = document.getElementById('rr-staged-roles-list');
  const countEl = document.getElementById('rr-roles-count');
  if (countEl) countEl.textContent = stagedRROles.length;

  if (!stagedContainer) return;
  if (stagedRROles.length === 0) {
    stagedContainer.innerHTML = '<span style="font-size: 0.85rem; color: var(--text-muted);">Belum ada role yang dimasukkan ke draf panel.</span>';
    return;
  }

  stagedContainer.innerHTML = stagedRROles.map((r, idx) => {
    const groupBadge = r.exclusiveGroupId ? `<span style="font-size:0.65rem; background:rgba(245,158,11,0.25); color:#f59e0b; padding:1px 5px; border-radius:3px;">🔒 ${r.exclusiveGroupId}</span>` : '';
    const enabledBadge = r.enabled !== false ? `<span style="font-size:0.65rem; color:#10b981;">● Aktif</span>` : `<span style="font-size:0.65rem; color:#94a3b8;">○ Nonaktif</span>`;
    return `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 6px 12px; background: rgba(255,255,255,0.03); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); font-size: 0.82rem; color: #fff;">
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span style="font-size: 1rem;">${r.emoji || '✨'}</span>
          <strong>@${r.label || r.roleName}</strong>
          <span style="font-size: 0.7rem; color: #a5b4fc; background: rgba(88,101,242,0.2); padding: 1px 6px; border-radius: 3px;">${r.style}</span>
          ${groupBadge}
          ${enabledBadge}
        </div>
        <div style="display: flex; gap: 6px;">
          <button type="button" data-idx="${idx}" class="btn btn-secondary btn-sm btn-toggle-role-status" style="padding: 2px 6px; font-size: 0.72rem;">${r.enabled !== false ? 'Matikan' : 'Aktifkan'}</button>
          <button type="button" data-idx="${idx}" class="btn btn-danger btn-sm btn-remove-staged-rr" style="padding: 2px 6px; font-size: 0.72rem;">✕ Hapus</button>
        </div>
      </div>
    `;
  }).join('');

  stagedContainer.querySelectorAll('.btn-remove-staged-rr').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-idx'));
      stagedRROles.splice(idx, 1);
      renderStagedRoles();
      updateDiscordSimulatorPreview();
    });
  });

  stagedContainer.querySelectorAll('.btn-toggle-role-status').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-idx'));
      if (stagedRROles[idx]) {
        stagedRROles[idx].enabled = stagedRROles[idx].enabled === false ? true : false;
        renderStagedRoles();
        updateDiscordSimulatorPreview();
      }
    });
  });
}

function updateDiscordSimulatorPreview() {
  const previewBox = document.getElementById('preview-embed-box');
  const previewTitle = document.getElementById('preview-embed-title');
  const previewDesc = document.getElementById('preview-embed-desc');
  const previewAuthor = document.getElementById('preview-embed-author');
  const previewFooter = document.getElementById('preview-embed-footer');
  const previewImage = document.getElementById('preview-embed-image');
  const previewFields = document.getElementById('preview-embed-fields');
  const previewComponents = document.getElementById('preview-components-box');
  const previewContent = document.getElementById('preview-public-content');
  const previewModeTag = document.getElementById('preview-mode-tag');

  if (!previewBox) return;

  const title = document.getElementById('rr-title')?.value || 'Ambil Role Server';
  const desc = document.getElementById('rr-desc')?.value || 'Pilih role yang Anda inginkan di bawah ini.';
  const content = document.getElementById('rr-content')?.value || '';
  const color = document.getElementById('rr-color')?.value || '#5865F2';
  const authorName = document.getElementById('rr-author-name')?.value || '';
  const authorIcon = document.getElementById('rr-author-icon')?.value || '';
  const footerText = document.getElementById('rr-footer')?.value || '';
  const footerIcon = document.getElementById('rr-footer-icon')?.value || '';
  const imageUrl = document.getElementById('rr-image-url')?.value || '';
  const mode = document.getElementById('rr-mode')?.value || 'button';
  const type = document.getElementById('rr-type')?.value || 'toggle';
  const showTimestamp = Boolean(document.getElementById('rr-show-timestamp')?.checked);
  const allowReset = Boolean(document.getElementById('rr-allow-reset')?.checked);

  // Border color
  previewBox.style.borderLeftColor = color;

  // Public text above embed
  if (previewContent) {
    if (content.trim()) {
      previewContent.textContent = content.trim();
      previewContent.style.display = 'block';
    } else {
      previewContent.style.display = 'none';
    }
  }

  // Title & Desc
  if (previewTitle) previewTitle.textContent = title;
  if (previewDesc) previewDesc.textContent = desc;

  // Author
  if (previewAuthor) {
    if (authorName.trim()) {
      previewAuthor.innerHTML = `
        ${authorIcon ? `<img src="${authorIcon}" style="width:16px; height:16px; border-radius:50%; object-fit:cover;">` : ''}
        <span>${authorName}</span>
      `;
      previewAuthor.style.display = 'flex';
    } else {
      previewAuthor.style.display = 'none';
    }
  }

  // Footer & Timestamp
  if (previewFooter) {
    const parts = [];
    if (footerText.trim()) {
      parts.push(`${footerIcon ? `<img src="${footerIcon}" style="width:14px; height:14px; border-radius:50%; object-fit:cover;">` : ''} <span>${footerText}</span>`);
    }
    if (showTimestamp) {
      parts.push(`<span>• Hari ini pukul 12:00</span>`);
    }
    if (parts.length > 0) {
      previewFooter.innerHTML = parts.join(' ');
      previewFooter.style.display = 'flex';
    } else {
      previewFooter.style.display = 'none';
    }
  }

  // Banner Image
  if (previewImage) {
    if (imageUrl.trim() && /^https?:\/\/.+/i.test(imageUrl.trim())) {
      previewImage.innerHTML = `<img src="${imageUrl.trim()}" style="width:100%; max-height:220px; object-fit:cover; border-radius:4px;" onerror="this.parentElement.style.display='none';">`;
      previewImage.style.display = 'block';
    } else {
      previewImage.style.display = 'none';
    }
  }

  // Mode tag
  if (previewModeTag) {
    previewModeTag.textContent = mode === 'menu' ? '🔽 Dropdown Menu' : (mode === 'reaction' ? '✨ Reaksi Emoji' : '🔘 Tombol');
  }

  // Fields: Rules & Guide
  if (previewFields) {
    let ruleText = '🔁 Multi-Peran (Bebas)';
    if (type === 'unique') ruleText = '🔒 Single-Role (Eksklusif)';
    else if (type === 'verify') ruleText = '✅ Sekali Ambil (Verifikasi)';
    else if (type === 'remove_only') ruleText = '🚫 Pencabutan Saja';

    let guideText = mode === 'menu' ? 'Pilih dari menu dropdown di bawah' : (mode === 'reaction' ? 'Klik reaksi emoji di bawah' : 'Klik tombol di bawah');

    previewFields.innerHTML = `
      <div style="background: rgba(0,0,0,0.15); padding: 6px 8px; border-radius: 4px;">
        <span style="font-weight: 700; color: #b5bac1; font-size: 0.72rem; display: block; text-transform: uppercase;">Aturan</span>
        <span style="color: #dbdee1;">${ruleText}</span>
      </div>
      <div style="background: rgba(0,0,0,0.15); padding: 6px 8px; border-radius: 4px;">
        <span style="font-weight: 700; color: #b5bac1; font-size: 0.72rem; display: block; text-transform: uppercase;">Petunjuk</span>
        <span style="color: #dbdee1;">${guideText}</span>
      </div>
    `;
  }

  // Components (Buttons / Menu)
  if (previewComponents) {
    const activeRoles = stagedRROles.filter(r => r.enabled !== false);
    if (activeRoles.length === 0) {
      previewComponents.innerHTML = '<span style="font-size:0.75rem; color:#949ba4; font-style:italic;">(Belum ada role aktif untuk komponen)</span>';
      return;
    }

    if (mode === 'button') {
      const styleBgMap = {
        Primary: '#5865F2',
        Success: '#23a55a',
        Secondary: '#4e5058',
        Danger: '#da373c',
      };

      const buttonItems = activeRoles.slice(0, 25).map(r => `
        <button type="button" style="background: ${styleBgMap[r.style] || '#5865F2'}; color: #fff; border: none; border-radius: 3px; padding: 6px 12px; font-size: 0.8rem; font-weight: 500; display: inline-flex; align-items: center; gap: 6px; cursor: default;">
          <span>${r.emoji || '✨'}</span>
          <span>${r.label || r.roleName}</span>
        </button>
      `);

      if (allowReset && activeRoles.length > 1) {
        buttonItems.push(`
          <button type="button" style="background: #4e5058; color: #fff; border: none; border-radius: 3px; padding: 6px 12px; font-size: 0.8rem; font-weight: 500; display: inline-flex; align-items: center; gap: 6px; cursor: default;">
            <span>🔄</span>
            <span>Lepas Semua Peran</span>
          </button>
        `);
      }

      previewComponents.innerHTML = `
        <div style="display: flex; flex-wrap: wrap; gap: 6px;">
          ${buttonItems.join('')}
        </div>
      `;
    } else if (mode === 'menu') {
      const optionsHtml = activeRoles.slice(0, 25).map(r => `
        <option>${r.emoji ? r.emoji + ' ' : ''}${r.label || r.roleName}</option>
      `).join('');

      previewComponents.innerHTML = `
        <div style="background: #2b2d31; border: 1px solid #1e1f22; border-radius: 4px; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; color: #949ba4; font-size: 0.85rem;">
          <span>🔽 Pilih peran yang Anda inginkan di sini...</span>
          <span>▾</span>
        </div>
      `;
    } else if (mode === 'reaction') {
      const reactsHtml = activeRoles.slice(0, 20).map(r => `
        <span style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15); border-radius: 6px; padding: 3px 8px; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 4px;">
          <span>${r.emoji || '✨'}</span>
          <span style="font-size: 0.75rem; color: #dbdee1;">1</span>
        </span>
      `).join(' ');

      previewComponents.innerHTML = `
        <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px;">
          ${reactsHtml}
        </div>
      `;
    }
  }
}

async function submitRolePanel(publishToDiscord = true) {
  if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');

  const channelId = document.getElementById('rr-channel')?.value;
  const name = document.getElementById('rr-name')?.value.trim();
  const title = document.getElementById('rr-title')?.value.trim();
  const desc = document.getElementById('rr-desc')?.value.trim();
  const customContent = document.getElementById('rr-content')?.value.trim() || null;
  const mode = document.getElementById('rr-mode')?.value || 'button';
  const type = document.getElementById('rr-type')?.value || 'toggle';
  const color = document.getElementById('rr-color')?.value || '#5865F2';
  const authorName = document.getElementById('rr-author-name')?.value.trim() || null;
  const authorIconUrl = document.getElementById('rr-author-icon')?.value.trim() || null;
  const footerText = document.getElementById('rr-footer')?.value.trim() || null;
  const footerIconUrl = document.getElementById('rr-footer-icon')?.value.trim() || null;
  const imageUrl = document.getElementById('rr-image-url')?.value.trim() || null;
  const thumbnailUrl = document.getElementById('rr-thumb-url')?.value.trim() || null;
  const showTimestamp = Boolean(document.getElementById('rr-show-timestamp')?.checked);
  const showRoleList = Boolean(document.getElementById('rr-show-role-list')?.checked);
  const allowResetButton = Boolean(document.getElementById('rr-allow-reset')?.checked);
  const maxSelect = parseInt(document.getElementById('rr-max-select')?.value, 10) || null;
  const minSelect = parseInt(document.getElementById('rr-min-select')?.value, 10) || null;
  const dmNotify = Boolean(document.getElementById('rr-dm-notify')?.checked);
  const showMemberCount = Boolean(document.getElementById('rr-show-counter')?.checked);

  if (publishToDiscord && !channelId) {
    switchRRStep(1);
    return showToast('Saluran Discord tujuan wajib dipilih untuk mempublikasikan panel!', 'error');
  }

  if (stagedRROles.length === 0) {
    switchRRStep(2);
    return showToast('Tambahkan minimal 1 role ke dalam panel!', 'error');
  }

  // Extract exclusive groups from roles if any
  const groupMap = new Map();
  stagedRROles.forEach((r) => {
    if (r.exclusiveGroupId) {
      if (!groupMap.has(r.exclusiveGroupId)) {
        groupMap.set(r.exclusiveGroupId, []);
      }
      groupMap.get(r.exclusiveGroupId).push(r.roleId);
    }
  });
  const exclusiveGroups = Array.from(groupMap.entries()).map(([gId, roleIds]) => ({
    id: gId,
    name: gId,
    roleIds,
  }));

  const btnSubmit = document.getElementById('btn-deploy-rr-panel');
  const btnSaveDraft = document.getElementById('btn-save-rr-draft');
  const isEditing = Boolean(editingRRPanelId);

  if (btnSubmit) btnSubmit.disabled = true;
  if (btnSaveDraft) btnSaveDraft.disabled = true;

  try {
    const payload = {
      channelId,
      name: name || title,
      title,
      description: desc,
      customContent,
      mode,
      type,
      color,
      authorName,
      authorIconUrl,
      footerText,
      footerIconUrl,
      imageUrl,
      thumbnailUrl,
      showTimestamp,
      showRoleList,
      allowResetButton,
      maxSelect,
      minSelect,
      dmNotify,
      showMemberCount,
      exclusiveGroups,
      roles: stagedRROles,
      publish: publishToDiscord,
    };

    const endpoint = isEditing
      ? `/api/guild/${currentGuildId}/reaction-roles/${editingRRPanelId}`
      : `/api/guild/${currentGuildId}/reaction-roles`;

    const res = await fetch(endpoint, {
      method: isEditing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const result = await res.json();
    if (result.success) {
      showToast(
        result.message || (isEditing ? 'Panel berhasil diperbarui!' : 'Panel berhasil disimpan!'),
        'success'
      );
      resetRREditForm();
      const builderContainer = document.getElementById('rr-builder-container');
      if (builderContainer) builderContainer.style.display = 'none';
      loadReactionRolesList(currentGuildId);
    } else {
      showToast(result.error || 'Gagal menyimpan panel', 'error');
    }
  } catch (err) {
    console.error('Save RR error:', err);
    showToast('Terjadi kesalahan koneksi saat menyimpan panel.', 'error');
  } finally {
    if (btnSubmit) btnSubmit.disabled = false;
    if (btnSaveDraft) btnSaveDraft.disabled = false;
  }
}

function resetRREditForm() {
  editingRRPanelId = null;
  stagedRROles = [];
  currentRRStep = 1;
  switchRRStep(1);

  const formCreateRR = document.getElementById('form-create-rr');
  if (formCreateRR) {
    if (document.getElementById('rr-name')) document.getElementById('rr-name').value = '';
    document.getElementById('rr-title').value = 'Ambil Role Server';
    document.getElementById('rr-desc').value = 'Pilih role yang Anda inginkan di bawah ini untuk mendapatkan notifikasi dan akses saluran khusus.';
    if (document.getElementById('rr-content')) document.getElementById('rr-content').value = '';
    document.getElementById('rr-mode').value = 'button';
    document.getElementById('rr-type').value = 'toggle';
    document.getElementById('rr-color').value = '#5865F2';
    document.getElementById('rr-color-text').value = '#5865F2';
    if (document.getElementById('rr-author-name')) document.getElementById('rr-author-name').value = '';
    if (document.getElementById('rr-author-icon')) document.getElementById('rr-author-icon').value = '';
    if (document.getElementById('rr-footer')) document.getElementById('rr-footer').value = '';
    if (document.getElementById('rr-footer-icon')) document.getElementById('rr-footer-icon').value = '';
    if (document.getElementById('rr-max-select')) document.getElementById('rr-max-select').value = '';
    if (document.getElementById('rr-min-select')) document.getElementById('rr-min-select').value = '';
    if (document.getElementById('rr-image-url')) document.getElementById('rr-image-url').value = '';
    if (document.getElementById('rr-thumb-url')) document.getElementById('rr-thumb-url').value = '';
    if (document.getElementById('rr-dm-notify')) document.getElementById('rr-dm-notify').checked = false;
    if (document.getElementById('rr-show-counter')) document.getElementById('rr-show-counter').checked = false;
    if (document.getElementById('rr-show-timestamp')) document.getElementById('rr-show-timestamp').checked = true;
    if (document.getElementById('rr-show-role-list')) document.getElementById('rr-show-role-list').checked = false;
    if (document.getElementById('rr-allow-reset')) document.getElementById('rr-allow-reset').checked = true;
  }

  renderStagedRoles();
  updateDiscordSimulatorPreview();

  const formTitle = document.getElementById('rr-form-title');
  if (formTitle) formTitle.textContent = '🛠️ Rancang Role Panel Baru';

  const btnSubmit = document.getElementById('btn-deploy-rr-panel');
  if (btnSubmit) {
    btnSubmit.innerHTML = '<span data-icon="send" data-icon-size="16"></span> Pasang ke Discord Sekarang';
    btnSubmit.className = 'btn btn-primary';
  }
}

async function loadReactionRolesList(guildId) {
  const container = document.getElementById('rr-stream');
  const dotPill = document.getElementById('nav-dot-reactionroles');
  if (!container || !guildId) return;

  try {
    const res = await fetch(`/api/guild/${guildId}/reaction-roles`);
    const data = await res.json();

    if (!res.ok || !data.success) {
      container.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">⚠️</span>
          <p>Gagal memuat daftar panel Role.</p>
        </div>
      `;
      return;
    }

    cachedRRPanels = data.panels || [];

    if (dotPill) {
      dotPill.classList.toggle('active', cachedRRPanels.length > 0);
    }

    applyRRFilters();
  } catch (err) {
    console.error('Load RR error:', err);
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">⚠️</span>
        <p>Terjadi kendala saat memuat data panel role.</p>
      </div>
    `;
  }
}

function applyRRFilters() {
  const container = document.getElementById('rr-stream');
  if (!container) return;

  const searchQuery = document.getElementById('rr-search-input')?.value.toLowerCase().trim() || '';
  const filterStatus = document.getElementById('rr-filter-status')?.value || '';
  const filterMode = document.getElementById('rr-filter-mode')?.value || '';
  const filterType = document.getElementById('rr-filter-type')?.value || '';

  const filtered = cachedRRPanels.filter(p => {
    if (searchQuery) {
      const matchTitle = (p.title || '').toLowerCase().includes(searchQuery);
      const matchName = (p.name || '').toLowerCase().includes(searchQuery);
      const matchChan = (p.channelId || '').includes(searchQuery);
      if (!matchTitle && !matchName && !matchChan) return false;
    }
    if (filterStatus && p.status !== filterStatus) return false;
    if (filterMode && p.mode !== filterMode) return false;
    if (filterType && p.type !== filterType) return false;
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">🎭</span>
        <p>${cachedRRPanels.length === 0 ? 'Belum ada role panel di server ini. Klik tombol "+ Buat Panel Baru" di atas untuk memulai.' : 'Tidak ada panel yang sesuai dengan filter pencarian.'}</p>
      </div>
    `;
    return;
  }

  const modeLabels = {
    button: '🔘 Tombol',
    menu: '🔽 Dropdown Menu',
    reaction: '✨ Reaksi Emoji',
  };

  const typeLabels = {
    toggle: '🔁 Multi-Role',
    unique: '🔒 Single-Role',
    verify: '✅ Verifikasi',
    give_only: '✅ Verifikasi',
    remove_only: '🚫 Pencabutan Saja',
  };

  container.innerHTML = filtered.map((p) => {
    const rolesHTML = (p.roles || []).map(r => `
      <span style="display:inline-flex; align-items:center; gap:4px; font-size:0.75rem; background:rgba(255,255,255,0.06); padding:2px 7px; border-radius:4px; border:1px solid rgba(255,255,255,0.1); color:${r.enabled !== false ? '#fff' : '#94a3b8'};">
        <span>${r.emoji || '✨'}</span>
        <span>@${r.label || r.roleName}</span>
      </span>
    `).join('');

    const badges = [];
    if (p.status === 'active') {
      badges.push(`<span class="badge" style="background:rgba(16,185,129,0.2); color:#10b981; font-size:0.7rem; padding:2px 6px; border-radius:4px;">🟢 Aktif di Saluran</span>`);
    } else if (p.status === 'unpublished') {
      badges.push(`<span class="badge" style="background:rgba(148,163,184,0.2); color:#94a3b8; font-size:0.7rem; padding:2px 6px; border-radius:4px;">⚪ Nonaktif</span>`);
    } else {
      badges.push(`<span class="badge" style="background:rgba(245,158,11,0.2); color:#f59e0b; font-size:0.7rem; padding:2px 6px; border-radius:4px;">🟡 Draf</span>`);
    }

    if (p.maxSelect > 0) badges.push(`<span class="badge" style="background:rgba(245,158,11,0.2); color:#f59e0b; font-size:0.7rem; padding:2px 6px; border-radius:4px;">Maks ${p.maxSelect} Role</span>`);
    if (p.dmNotify) badges.push(`<span class="badge" style="background:rgba(16,185,129,0.2); color:#10b981; font-size:0.7rem; padding:2px 6px; border-radius:4px;">📬 Notif DM</span>`);
    if (p.showMemberCount) badges.push(`<span class="badge" style="background:rgba(6,182,212,0.2); color:#06b6d4; font-size:0.7rem; padding:2px 6px; border-radius:4px;">👥 Live Counter</span>`);
    if (p.exclusiveGroups && p.exclusiveGroups.length > 0) badges.push(`<span class="badge" style="background:rgba(236,72,153,0.2); color:#f472b6; font-size:0.7rem; padding:2px 6px; border-radius:4px;">🔒 ${p.exclusiveGroups.length} Grup Eksklusif</span>`);

    const channelName = p.channelId ? (document.querySelector(`#rr-channel option[value="${p.channelId}"]`)?.textContent.replace('#', '').trim() || p.channelId) : 'Belum Ditentukan';

    return `
      <div class="giveaway-item-card" style="border-left: 4px solid ${p.color || '#5865F2'}; margin-bottom: 12px; padding: 14px 18px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 8px;">
          <div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 4px;">
              <h3 style="font-size: 1rem; font-weight: 700; color: #fff; margin: 0;">${p.name || p.title}</h3>
              ${badges.join(' ')}
            </div>
            <div style="font-size: 0.78rem; color: var(--text-muted); display: flex; flex-wrap: wrap; align-items: center; gap: 6px;">
              <span>Saluran: <strong style="color:#a5b4fc;">#${channelName}</strong></span>
              <span>• Komponen: <strong>${modeLabels[p.mode] || p.mode}</strong></span>
              <span>• Aturan: <strong>${typeLabels[p.type] || p.type}</strong></span>
              <span>• Jumlah Role: <strong>${(p.roles || []).length}</strong></span>
              ${p.messageId ? `<span>• ID Pesan: <code>${p.messageId}</code></span>` : ''}
            </div>
          </div>
          <div style="display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end;">
            ${p.status !== 'active' ? `
              <button type="button" class="btn btn-primary btn-sm btn-publish-rr-panel" data-panel-id="${p.id}" title="Pasang panel ini ke Discord">
                🚀 Terbitkan
              </button>
            ` : `
              <button type="button" class="btn btn-secondary btn-sm btn-publish-rr-panel" data-panel-id="${p.id}" title="Sinkronkan ulang ke pesan Discord">
                🔄 Pasang Ulang
              </button>
              <button type="button" class="btn btn-secondary btn-sm btn-unpublish-rr-panel" data-panel-id="${p.id}" title="Nonaktifkan panel di Discord">
                ⏹️ Nonaktifkan
              </button>
            `}
            <button type="button" class="btn btn-secondary btn-sm btn-edit-rr-panel" data-panel-id="${p.id}" title="Edit konfigurasi panel">
              ✏️ Edit
            </button>
            <button type="button" class="btn btn-secondary btn-sm btn-duplicate-rr-panel" data-panel-id="${p.id}" title="Duplikasi panel ini">
              📋 Duplikasi
            </button>
            <button type="button" class="btn btn-danger btn-sm btn-delete-rr-panel" data-panel-id="${p.id}" title="Hapus panel ini">
              🗑️ Hapus
            </button>
          </div>
        </div>
        <div style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 10px;">
          ${p.description || '-'}
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px;">
          ${rolesHTML || '<span style="font-size:0.75rem; color:var(--text-subtle);">Tidak ada role</span>'}
        </div>
      </div>
    `;
  }).join('');

  // Attach event listeners for actions
  container.querySelectorAll('.btn-edit-rr-panel').forEach(btn => {
    btn.addEventListener('click', () => {
      const panelId = btn.getAttribute('data-panel-id');
      const panel = cachedRRPanels.find(x => x.id === panelId);
      if (!panel) return;

      editingRRPanelId = panel.id;

      const builderContainer = document.getElementById('rr-builder-container');
      if (builderContainer) {
        builderContainer.style.display = 'block';
        builderContainer.scrollIntoView({ behavior: 'smooth' });
      }

      if (document.getElementById('rr-name')) document.getElementById('rr-name').value = panel.name || '';
      if (document.getElementById('rr-title')) document.getElementById('rr-title').value = panel.title || '';
      if (document.getElementById('rr-desc')) document.getElementById('rr-desc').value = panel.description || '';
      if (document.getElementById('rr-content')) document.getElementById('rr-content').value = panel.customContent || '';
      if (document.getElementById('rr-channel') && panel.channelId) document.getElementById('rr-channel').value = panel.channelId;
      if (document.getElementById('rr-mode')) document.getElementById('rr-mode').value = panel.mode || 'button';
      if (document.getElementById('rr-type')) document.getElementById('rr-type').value = panel.type || 'toggle';
      if (document.getElementById('rr-color')) document.getElementById('rr-color').value = panel.color || '#5865F2';
      if (document.getElementById('rr-color-text')) document.getElementById('rr-color-text').value = panel.color || '#5865F2';
      if (document.getElementById('rr-author-name')) document.getElementById('rr-author-name').value = panel.authorName || '';
      if (document.getElementById('rr-author-icon')) document.getElementById('rr-author-icon').value = panel.authorIconUrl || '';
      if (document.getElementById('rr-footer')) document.getElementById('rr-footer').value = panel.footerText || panel.customFooter || '';
      if (document.getElementById('rr-footer-icon')) document.getElementById('rr-footer-icon').value = panel.footerIconUrl || '';
      if (document.getElementById('rr-image-url')) document.getElementById('rr-image-url').value = panel.imageUrl || '';
      if (document.getElementById('rr-thumb-url')) document.getElementById('rr-thumb-url').value = panel.thumbnailUrl || '';
      if (document.getElementById('rr-max-select')) document.getElementById('rr-max-select').value = panel.maxSelect || '';
      if (document.getElementById('rr-min-select')) document.getElementById('rr-min-select').value = panel.minSelect || '';
      if (document.getElementById('rr-show-timestamp')) document.getElementById('rr-show-timestamp').checked = panel.showTimestamp !== false;
      if (document.getElementById('rr-show-role-list')) document.getElementById('rr-show-role-list').checked = Boolean(panel.showRoleList);
      if (document.getElementById('rr-allow-reset')) document.getElementById('rr-allow-reset').checked = panel.allowResetButton !== false;
      if (document.getElementById('rr-dm-notify')) document.getElementById('rr-dm-notify').checked = Boolean(panel.dmNotify);
      if (document.getElementById('rr-show-counter')) document.getElementById('rr-show-counter').checked = Boolean(panel.showMemberCount);

      stagedRROles = JSON.parse(JSON.stringify(panel.roles || []));
      renderStagedRoles();
      updateDiscordSimulatorPreview();
      switchRRStep(1);

      const formTitle = document.getElementById('rr-form-title');
      if (formTitle) formTitle.textContent = `✏️ Edit Panel: ${panel.name || panel.title}`;

      const btnSubmit = document.getElementById('btn-deploy-rr-panel');
      if (btnSubmit) {
        btnSubmit.innerHTML = '<span data-icon="save" data-icon-size="16"></span> Simpan Perubahan & Perbarui Discord';
      }

      showToast(`Memuat data panel "${panel.name || panel.title}".`, 'info');
    });
  });

  // Duplicate button
  container.querySelectorAll('.btn-duplicate-rr-panel').forEach(btn => {
    btn.addEventListener('click', async () => {
      const panelId = btn.getAttribute('data-panel-id');
      if (!panelId) return;

      btn.disabled = true;
      btn.textContent = '⏳ Menyalin...';
      try {
        const res = await fetch(`/api/guild/${currentGuildId}/reaction-roles/${panelId}/duplicate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const result = await res.json();
        if (result.success) {
          showToast('Panel berhasil diduplikasi sebagai draf baru!', 'success');
          loadReactionRolesList(currentGuildId);
        } else {
          showToast(result.error || 'Gagal menduplikasi panel', 'error');
        }
      } catch (err) {
        showToast('Terjadi kesalahan saat menduplikasi panel.', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '📋 Duplikasi';
      }
    });
  });

  // Publish / Republish button
  container.querySelectorAll('.btn-publish-rr-panel').forEach(btn => {
    btn.addEventListener('click', async () => {
      const panelId = btn.getAttribute('data-panel-id');
      if (!panelId) return;

      btn.disabled = true;
      btn.textContent = '⏳ Memproses...';
      try {
        const res = await fetch(`/api/guild/${currentGuildId}/reaction-roles/${panelId}/publish`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const result = await res.json();
        if (result.success) {
          showToast(result.message || 'Panel berhasil dipasang ke Discord!', 'success');
          loadReactionRolesList(currentGuildId);
        } else {
          showToast(result.error || 'Gagal mempublikasikan panel', 'error');
        }
      } catch (err) {
        showToast('Terjadi kesalahan saat mempublikasikan panel.', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '🚀 Terbitkan';
      }
    });
  });

  // Unpublish button
  container.querySelectorAll('.btn-unpublish-rr-panel').forEach(btn => {
    btn.addEventListener('click', async () => {
      const panelId = btn.getAttribute('data-panel-id');
      if (!panelId) return;

      if (!confirm('Apakah Anda ingin menonaktifkan komponen panel ini di Discord?')) return;

      btn.disabled = true;
      btn.textContent = '⏳ Memproses...';
      try {
        const res = await fetch(`/api/guild/${currentGuildId}/reaction-roles/${panelId}/unpublish`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const result = await res.json();
        if (result.success) {
          showToast('Panel berhasil dinonaktifkan (Unpublished)!', 'success');
          loadReactionRolesList(currentGuildId);
        } else {
          showToast(result.error || 'Gagal menonaktifkan panel', 'error');
        }
      } catch (err) {
        showToast('Terjadi kesalahan saat menonaktifkan panel.', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '⏹️ Nonaktifkan';
      }
    });
  });

  // Delete button
  container.querySelectorAll('.btn-delete-rr-panel').forEach(btn => {
    btn.addEventListener('click', async () => {
      const panelId = btn.getAttribute('data-panel-id');
      if (!panelId) return;

      if (!confirm('Apakah Anda yakin ingin menghapus panel role ini beserta pesannya di Discord?')) {
        return;
      }

      btn.disabled = true;
      btn.textContent = '⏳ Menghapus...';
      try {
        const delRes = await fetch(`/api/guild/${currentGuildId}/reaction-roles/${panelId}`, {
          method: 'DELETE',
        });
        const delData = await delRes.json();
        if (delData.success) {
          showToast('Panel role berhasil dihapus!', 'success');
          if (editingRRPanelId === panelId) resetRREditForm();
          loadReactionRolesList(currentGuildId);
        } else {
          showToast(delData.error || 'Gagal menghapus panel', 'error');
          btn.disabled = false;
          btn.innerHTML = '🗑️ Hapus';
        }
      } catch (err) {
        showToast('Terjadi kesalahan saat menghapus panel.', 'error');
        btn.disabled = false;
        btn.innerHTML = '🗑️ Hapus';
      }
    });
  });
}

// ====================================================================
// BOT ACTIVITY & PRESENCE WEB MODULE
// ====================================================================
let activityState = {
  config: null,
  preview: '',
  placeholders: [],
};

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function initActivityWebModule() {
  const statusSelect = document.getElementById('cfg-act-status');
  const typeSelect = document.getElementById('cfg-act-type');
  const nameInput = document.getElementById('cfg-act-name');
  const streamWrap = document.getElementById('wrap-act-stream');
  const intervalSlider = document.getElementById('cfg-act-rotate-interval');
  const intervalLabel = document.getElementById('lbl-act-interval');
  const btnSave = document.getElementById('btn-act-save');
  const btnReset = document.getElementById('btn-act-reset');
  const btnNext = document.getElementById('btn-act-next');
  const btnAddItem = document.getElementById('btn-act-add-item');

  if (!statusSelect) return;

  // Reactivity: Status change
  statusSelect.addEventListener('change', () => {
    updateLiveActivityPreview();
  });

  // Reactivity: Type change
  typeSelect?.addEventListener('change', () => {
    if (streamWrap) {
      streamWrap.style.display = typeSelect.value === 'Streaming' ? 'block' : 'none';
    }
    updateLiveActivityPreview();
  });

  // Reactivity: Name typing
  nameInput?.addEventListener('input', () => {
    updateLiveActivityPreview();
  });

  // Reactivity: Interval slider
  intervalSlider?.addEventListener('input', () => {
    if (intervalLabel) intervalLabel.textContent = `${intervalSlider.value} detik`;
  });

  // Presets click listeners
  document.querySelectorAll('.preset-pill-btn[data-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const presetKey = btn.getAttribute('data-preset');
      if (!presetKey) return;

      try {
        btn.disabled = true;
        const res = await fetch('/api/activity/preset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ presetKey }),
        });
        const data = await res.json();
        btn.disabled = false;
        if (data.success) {
          showToast(`Preset "${btn.textContent.trim()}" berhasil diterapkan!`, 'success');
          loadActivityData();
        } else {
          showToast(data.error || 'Gagal menerapkan preset', 'error');
        }
      } catch (err) {
        btn.disabled = false;
        showToast('Terjadi kesalahan saat memuat preset.', 'error');
      }
    });
  });

  // Next slide button
  btnNext?.addEventListener('click', async () => {
    try {
      btnNext.disabled = true;
      const res = await fetch('/api/activity/next', { method: 'POST' });
      const data = await res.json();
      btnNext.disabled = false;
      if (data.success && data.result) {
        showToast(`Status digeser ke slide #${data.result.index + 1} (${data.result.item.type})`, 'info');
        loadActivityData();
      }
    } catch {
      btnNext.disabled = false;
    }
  });

  // Reset button
  btnReset?.addEventListener('click', async () => {
    if (!confirm('Apakah Anda yakin ingin mereset seluruh pengaturan status bot ke setelan awal default?')) {
      return;
    }
    try {
      btnReset.disabled = true;
      const res = await fetch('/api/activity/reset', { method: 'POST' });
      const data = await res.json();
      btnReset.disabled = false;
      if (data.success) {
        showToast('Status aktivitas bot berhasil direset ke default!', 'success');
        loadActivityData();
      }
    } catch {
      btnReset.disabled = false;
    }
  });

  // Save button
  btnSave?.addEventListener('click', async () => {
    await saveActivityData();
  });

  // Add Item to rotation
  btnAddItem?.addEventListener('click', async () => {
    const type = document.getElementById('new-item-type')?.value || 'Custom';
    const nameEl = document.getElementById('new-item-name');
    const name = nameEl?.value?.trim();

    if (!name) {
      showToast('Harap masukkan teks status yang valid!', 'warning');
      nameEl?.focus();
      return;
    }

    try {
      btnAddItem.disabled = true;
      const res = await fetch('/api/activity/item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, name }),
      });
      const data = await res.json();
      btnAddItem.disabled = false;
      if (data.success) {
        showToast('Status baru berhasil ditambahkan ke rotasi!', 'success');
        if (nameEl) nameEl.value = '';
        loadActivityData();
      } else {
        showToast(data.error || 'Gagal menambahkan status', 'error');
      }
    } catch {
      btnAddItem.disabled = false;
      showToast('Gagal terhubung ke server', 'error');
    }
  });
}

async function loadActivityData() {
  try {
    const res = await fetch('/api/activity');
    if (!res.ok) throw new Error('Gagal memuat data aktivitas');
    const data = await res.json();
    activityState = data;
    renderActivityForm(data);
  } catch (err) {
    console.error('[ACTIVITY LOAD ERROR]', err);
  }
}

function renderActivityForm(data) {
  const cfg = data.config || {};
  const statusSelect = document.getElementById('cfg-act-status');
  const typeSelect = document.getElementById('cfg-act-type');
  const nameInput = document.getElementById('cfg-act-name');
  const streamInput = document.getElementById('cfg-act-stream');
  const streamWrap = document.getElementById('wrap-act-stream');
  const timestampCheckbox = document.getElementById('cfg-act-timestamp');
  const rotateCheckbox = document.getElementById('cfg-act-rotate-enabled');
  const intervalSlider = document.getElementById('cfg-act-rotate-interval');
  const intervalLabel = document.getElementById('lbl-act-interval');
  const rotateModeSelect = document.getElementById('cfg-act-rotate-mode');

  if (statusSelect) statusSelect.value = cfg.status || 'online';
  if (typeSelect) {
    typeSelect.value = cfg.type || 'Custom';
    if (streamWrap) streamWrap.style.display = cfg.type === 'Streaming' ? 'block' : 'none';
  }
  if (nameInput) nameInput.value = cfg.name || '';
  if (streamInput) streamInput.value = cfg.streamingUrl || '';
  if (timestampCheckbox) timestampCheckbox.checked = Boolean(cfg.showTimestamp);
  if (rotateCheckbox) rotateCheckbox.checked = Boolean(cfg.autoRotate);
  if (intervalSlider) {
    intervalSlider.value = cfg.rotateInterval || 25;
    if (intervalLabel) intervalLabel.textContent = `${cfg.rotateInterval || 25} detik`;
  }
  if (rotateModeSelect) rotateModeSelect.value = cfg.rotateMode || 'sequential';

  // Render Stats & Preview
  updateLiveActivityPreview();
  renderRotationTable(cfg.rotateList || []);
  renderPlaceholdersList(data.placeholders || []);
}

function updateLiveActivityPreview() {
  const statusVal = document.getElementById('cfg-act-status')?.value || 'online';
  const typeVal = document.getElementById('cfg-act-type')?.value || 'Custom';
  const nameVal = document.getElementById('cfg-act-name')?.value || '🛡️ Bot Discord';
  const rotateModeVal = document.getElementById('cfg-act-rotate-mode')?.value || 'sequential';

  // Dot
  const dot = document.getElementById('act-preview-status-dot');
  if (dot) {
    dot.className = `act-status-dot ${statusVal}`;
  }

  // Avatar & username from botStatus
  const avatar = document.getElementById('act-preview-avatar');
  const username = document.getElementById('act-preview-username');
  if (avatar && botStatus?.avatar) avatar.src = botStatus.avatar;
  if (username && botStatus?.tag) username.textContent = botStatus.tag.split('#')[0];

  // Type title & Icon
  const typeTitle = document.getElementById('act-preview-type-title');
  const icon = document.getElementById('act-preview-icon');
  const typeEmojis = {
    Custom: '💬',
    Playing: '🎮',
    Streaming: '🟣',
    Listening: '🎧',
    Watching: '📺',
    Competing: '🏆',
  };
  const typeTitles = {
    Custom: 'STATUS KUSTOM',
    Playing: 'BERMAIN GAME',
    Streaming: 'LIVE SIARAN',
    Listening: 'MENDENGARKAN',
    Watching: 'MENONTON',
    Competing: 'BERTANDING',
  };

  if (typeTitle) typeTitle.textContent = typeTitles[typeVal] || 'AKTIVITAS';
  if (icon) icon.textContent = typeEmojis[typeVal] || '💬';

  // Preview evaluated
  const previewText = document.getElementById('act-preview-text');
  if (previewText) {
    let evalText = nameVal;
    if (botStatus) {
      evalText = evalText
        .replace(/{guildCount}|{guilds}|{servers}/gi, (botStatus.guildsCount || 0).toLocaleString('id-ID'))
        .replace(/{memberCount}|{members}|{users}/gi, (botStatus.totalMembers || 0).toLocaleString('id-ID'))
        .replace(/{ping}|{wsPing}/gi, `${botStatus.ping || 0}ms`)
        .replace(/{uptime}/gi, botStatus.uptime || '0s')
        .replace(/{ram}|{memory}/gi, `${botStatus.ramMb || 0} MB`);
    }
    previewText.textContent = evalText;
  }

  // Stats boxes
  const statGuilds = document.getElementById('act-stat-guilds');
  const statMembers = document.getElementById('act-stat-members');
  const statPing = document.getElementById('act-stat-ping');
  const statUptime = document.getElementById('act-stat-uptime');
  const statMode = document.getElementById('act-stat-mode');

  if (statGuilds && botStatus) statGuilds.textContent = botStatus.guildsCount || 0;
  if (statMembers && botStatus) statMembers.textContent = (botStatus.totalMembers || 0).toLocaleString('id-ID');
  if (statPing && botStatus) statPing.textContent = `${botStatus.ping || 0}ms`;
  if (statUptime && botStatus) statUptime.textContent = botStatus.uptime || '0s';
  if (statMode) {
    statMode.textContent =
      rotateModeVal === 'random' ? 'Acak Pintar (Shuffle)' : rotateModeVal === 'adaptive' ? 'Cerdas (Adaptive)' : 'Berurutan';
  }
}

function renderRotationTable(rotateList) {
  const tbody = document.getElementById('act-table-body');
  const countEl = document.getElementById('act-list-count');
  if (countEl) countEl.textContent = rotateList.length;

  if (!tbody) return;
  if (rotateList.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="table-empty">Belum ada item rotasi status. Silakan tambahkan melalui form di bawah.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = rotateList
    .map((item, idx) => {
      const typeEmojis = {
        Custom: '💬',
        Playing: '🎮',
        Streaming: '🟣',
        Listening: '🎧',
        Watching: '📺',
        Competing: '🏆',
      };
      const emoji = typeEmojis[item.type] || '💬';

      let livePreview = item.name;
      if (botStatus) {
        livePreview = livePreview
          .replace(/{guildCount}|{guilds}|{servers}/gi, (botStatus.guildsCount || 0).toLocaleString('id-ID'))
          .replace(/{memberCount}|{members}|{users}/gi, (botStatus.totalMembers || 0).toLocaleString('id-ID'))
          .replace(/{ping}|{wsPing}/gi, `${botStatus.ping || 0}ms`);
      }

      return `
        <tr>
          <td><strong>#${idx + 1}</strong></td>
          <td><span class="badge badge-secondary">${emoji} ${item.type}</span></td>
          <td><code>${escapeHtml(item.name)}</code></td>
          <td style="color: #57F287; font-size: 0.84rem;"><em>"${escapeHtml(livePreview)}"</em></td>
          <td style="text-align: center;">
            <button type="button" class="btn btn-danger btn-sm btn-del-act-item" data-idx="${idx}" title="Hapus Status">${window.AppIcons ? window.AppIcons.render('trash', 14) : '✕'}</button>
          </td>
        </tr>
      `;
    })
    .join('');

  // Attach delete buttons
  tbody.querySelectorAll('.btn-del-act-item').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = btn.getAttribute('data-idx');
      if (idx === null) return;

      if (!confirm(`Hapus status #${Number(idx) + 1} dari daftar rotasi?`)) return;

      try {
        btn.disabled = true;
        const res = await fetch(`/api/activity/item/${idx}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
          showToast('Status berhasil dihapus dari rotasi!', 'success');
          loadActivityData();
        } else {
          showToast(data.error || 'Gagal menghapus status', 'error');
          btn.disabled = false;
        }
      } catch {
        btn.disabled = false;
        showToast('Gagal terhubung ke server', 'error');
      }
    });
  });
}

function renderPlaceholdersList(placeholders) {
  const container = document.getElementById('act-placeholders-container');
  if (!container) return;

  container.innerHTML = placeholders
    .map(
      (p) =>
        `<span class="placeholder-tag" data-tag="${p.key}" title="${p.label} (Contoh: ${p.example})">${p.key}</span>`
    )
    .join('');

  container.querySelectorAll('.placeholder-tag').forEach((tag) => {
    tag.addEventListener('click', () => {
      const tagText = tag.getAttribute('data-tag');
      if (!tagText) return;
      navigator.clipboard.writeText(tagText).then(() => {
        showToast(`Disalin ke clipboard: ${tagText}`, 'info');
      });
    });
  });
}

async function saveActivityData() {
  const status = document.getElementById('cfg-act-status')?.value || 'online';
  const type = document.getElementById('cfg-act-type')?.value || 'Custom';
  const name = document.getElementById('cfg-act-name')?.value || '🛡️ Bot Discord';
  const streamingUrl = document.getElementById('cfg-act-stream')?.value || '';
  const showTimestamp = Boolean(document.getElementById('cfg-act-timestamp')?.checked);
  const autoRotate = Boolean(document.getElementById('cfg-act-rotate-enabled')?.checked);
  const rotateInterval = parseInt(document.getElementById('cfg-act-rotate-interval')?.value || '25', 10);
  const rotateMode = document.getElementById('cfg-act-rotate-mode')?.value || 'sequential';

  const btnSave = document.getElementById('btn-act-save');
  try {
    if (btnSave) {
      btnSave.disabled = true;
      btnSave.textContent = '⏳ Menyimpan...';
    }

    const res = await fetch('/api/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        type,
        name,
        streamingUrl,
        showTimestamp,
        autoRotate,
        rotateInterval,
        rotateMode,
      }),
    });

    const data = await res.json();
    if (btnSave) {
      btnSave.disabled = false;
      btnSave.textContent = '💾 Simpan Perubahan';
    }

    if (data.success) {
      showToast('Pengaturan aktivitas bot berhasil disimpan & langsung aktif!', 'success');
      loadActivityData();
    } else {
      showToast(data.error || 'Gagal menyimpan aktivitas bot', 'error');
    }
  } catch (err) {
    if (btnSave) {
      btnSave.disabled = false;
      btnSave.textContent = '💾 Simpan Perubahan';
    }
    showToast('Terjadi kesalahan koneksi saat menyimpan.', 'error');
  }
}

// ====================================================================
// DASHBOARD MVP: GUILD OVERVIEW, MODULE MANAGER & CHANNELS-ROLES
// ====================================================================

let cachedModules = [];
let currentModuleFilter = 'all';

function initDashboardMvpModules() {
  // 1. Overview audit log refresh
  const btnRefreshAudit = document.getElementById('btn-refresh-audit');
  if (btnRefreshAudit) {
    btnRefreshAudit.addEventListener('click', () => {
      if (currentGuildId) {
        loadGuildOverview(currentGuildId);
        showToast('Memperbarui log audit server...', 'info');
      }
    });
  }

  // 2. Modules tab controls
  const btnRefreshModules = document.getElementById('btn-refresh-modules');
  if (btnRefreshModules) {
    btnRefreshModules.addEventListener('click', () => {
      if (currentGuildId) {
        loadGuildModules(currentGuildId);
        showToast('Memperbarui daftar modul...', 'info');
      }
    });
  }

  const btnRetryModules = document.getElementById('btn-retry-modules');
  if (btnRetryModules) {
    btnRetryModules.addEventListener('click', () => {
      if (currentGuildId) loadGuildModules(currentGuildId);
    });
  }

  const moduleSearchInput = document.getElementById('module-search-input');
  if (moduleSearchInput) {
    moduleSearchInput.addEventListener('input', () => {
      renderFilteredModules();
    });
  }

  const filterPills = document.querySelectorAll('#module-filter-pills .filter-pill');
  filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentModuleFilter = pill.getAttribute('data-filter') || 'all';
      renderFilteredModules();
    });
  });

  // 3. Channels & Roles refresh & form save
  const btnRefreshCR = document.getElementById('btn-refresh-channels-roles');
  if (btnRefreshCR) {
    btnRefreshCR.addEventListener('click', () => {
      if (currentGuildId) {
        loadChannelsRoles(currentGuildId);
        showToast('Memuat ulang konfigurasi saluran dan peran...', 'info');
      }
    });
  }

  const formCR = document.getElementById('form-channels-roles');
  if (formCR) {
    formCR.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu!', 'error');
      await saveChannelsRoles(currentGuildId);
    });
  }
}

// --------------------------------------------------------------------
// A. GUILD OVERVIEW & AUDIT LOGS
// --------------------------------------------------------------------
async function loadGuildOverview(guildId) {
  if (!guildId) return;

  const overviewGuildName = document.getElementById('overview-guild-name');
  const statMembers = document.getElementById('guild-stat-members');
  const statChannels = document.getElementById('guild-stat-channels');
  const statRoles = document.getElementById('guild-stat-roles');
  const statModules = document.getElementById('guild-stat-modules');
  const statCases = document.getElementById('guild-stat-cases');
  const statTickets = document.getElementById('guild-stat-tickets');

  const auditLoading = document.getElementById('audit-loading');
  const auditEmpty = document.getElementById('audit-empty');
  const auditTable = document.getElementById('audit-table');
  const auditTableBody = document.getElementById('audit-table-body');

  try {
    if (auditLoading) auditLoading.classList.remove('hidden');
    if (auditEmpty) auditEmpty.classList.add('hidden');

    const res = await fetch(`/api/guild/${guildId}/overview`);
    if (!res.ok) throw new Error('Gagal memuat ringkasan server');
    const data = await res.json();

    if (overviewGuildName) overviewGuildName.textContent = data.guild?.name || 'Server';
    if (statMembers) statMembers.textContent = data.guild?.memberCount || 0;
    if (statChannels) statChannels.textContent = `${data.stats?.textChannelsCount || 0} Teks / ${data.stats?.voiceChannelsCount || 0} Suara`;
    if (statRoles) statRoles.textContent = data.stats?.rolesCount || 0;
    if (statModules) statModules.textContent = `${data.stats?.activeModulesCount || 0} / ${data.stats?.totalModulesCount || 0}`;
    if (statCases) statCases.textContent = data.stats?.casesCount || 0;
    if (statTickets) statTickets.textContent = data.stats?.ticketsCount || 0;

    // Render Audit Logs
    if (auditLoading) auditLoading.classList.add('hidden');

    const logs = data.recentAuditLogs || [];
    if (logs.length === 0) {
      if (auditEmpty) auditEmpty.classList.remove('hidden');
      if (auditTable) auditTable.classList.add('hidden');
    } else {
      if (auditEmpty) auditEmpty.classList.add('hidden');
      if (auditTable) auditTable.classList.remove('hidden');

      if (auditTableBody) {
        auditTableBody.innerHTML = '';
        logs.forEach(log => {
          const tr = document.createElement('tr');

          // Timestamp
          const timeFormatted = new Date(log.createdAt).toLocaleString('id-ID', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
          });

          // Action badge class
          let badgeClass = 'badge-success';
          if (log.action?.includes('DELETE') || log.action?.includes('BAN') || log.action?.includes('KICK')) {
            badgeClass = 'badge-danger';
          } else if (log.action?.includes('WARN') || log.action?.includes('TIMEOUT') || log.action?.includes('TOGGLE')) {
            badgeClass = 'badge-warning';
          }

          // Details formatted
          let detailsText = '';
          if (log.details && typeof log.details === 'object') {
            const parts = Object.entries(log.details).map(([k, v]) => `${k}: ${v}`);
            detailsText = parts.length > 0 ? parts.join(', ') : '-';
          } else {
            detailsText = String(log.details || '-');
          }

          tr.innerHTML = `
            <td class="audit-time">${timeFormatted}</td>
            <td><span class="audit-actor">👤 ${escapeHtml(log.actorId || 'Sistem')}</span></td>
            <td><span class="audit-badge ${badgeClass}">${escapeHtml(log.action || 'ACTIVITY')}</span></td>
            <td><code class="audit-details-code">${escapeHtml(detailsText)}</code></td>
          `;
          auditTableBody.appendChild(tr);
        });
      }
    }
  } catch (err) {
    console.error('Load guild overview error:', err);
    if (auditLoading) auditLoading.classList.add('hidden');
    if (auditEmpty) {
      auditEmpty.classList.remove('hidden');
      const desc = auditEmpty.querySelector('.empty-desc');
      if (desc) desc.textContent = 'Gagal memuat log audit dari server.';
    }
  }
}

// --------------------------------------------------------------------
// B. MODULE MANAGER (HOT-TOGGLE)
// --------------------------------------------------------------------
async function loadGuildModules(guildId) {
  if (!guildId) return;

  const loadingEl = document.getElementById('modules-loading');
  const errorEl = document.getElementById('modules-error-state');
  const emptyEl = document.getElementById('modules-empty-state');
  const gridEl = document.getElementById('modules-grid');

  try {
    if (loadingEl) loadingEl.classList.remove('hidden');
    if (errorEl) errorEl.classList.add('hidden');
    if (emptyEl) emptyEl.classList.add('hidden');
    if (gridEl) gridEl.innerHTML = '';

    const res = await fetch(`/api/guild/${guildId}/modules`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Gagal memuat daftar modul');
    }

    const data = await res.json();
    cachedModules = data.modules || [];

    if (loadingEl) loadingEl.classList.add('hidden');
    renderFilteredModules();
  } catch (err) {
    console.error('Load modules error:', err);
    if (loadingEl) loadingEl.classList.add('hidden');
    if (errorEl) {
      errorEl.classList.remove('hidden');
      const msg = document.getElementById('modules-error-msg');
      if (msg) msg.textContent = err.message || 'Terjadi kesalahan saat memuat daftar modul server.';
    }
  }
}

function renderFilteredModules() {
  const gridEl = document.getElementById('modules-grid');
  const emptyEl = document.getElementById('modules-empty-state');
  if (!gridEl) return;

  const searchVal = (document.getElementById('module-search-input')?.value || '').toLowerCase().trim();

  const filtered = cachedModules.filter(m => {
    // Filter status
    if (currentModuleFilter === 'enabled' && !m.enabled) return false;
    if (currentModuleFilter === 'disabled' && m.enabled) return false;

    // Search query
    if (searchVal) {
      const nameMatch = (m.name || '').toLowerCase().includes(searchVal);
      const displayMatch = (m.displayName || '').toLowerCase().includes(searchVal);
      const descMatch = (m.description || '').toLowerCase().includes(searchVal);
      const cmdMatch = Array.isArray(m.commands) && m.commands.some(c => (c.name || '').toLowerCase().includes(searchVal));
      return nameMatch || displayMatch || descMatch || cmdMatch;
    }
    return true;
  });

  if (filtered.length === 0) {
    gridEl.innerHTML = '';
    if (emptyEl) emptyEl.classList.remove('hidden');
    return;
  }

  if (emptyEl) emptyEl.classList.add('hidden');
  gridEl.innerHTML = '';

  const moduleIconMap = {
    moderation: 'shield',
    tickets: 'tickets',
    economy: 'award',
    arcade: 'activity',
    security: 'security',
    verification: 'verify',
    welcome: 'welcome',
    leave: 'leave',
    voice: 'voice',
    announcements: 'announcements',
    giveaways: 'giveaways',
    suggestions: 'suggestions',
    reactionroles: 'reactionroles'
  };

  filtered.forEach(mod => {
    const card = document.createElement('div');
    card.className = `mod-card ${mod.enabled ? '' : 'mod-disabled'}`;

    const iconKey = moduleIconMap[mod.name] || 'modules';
    const iconHtml = window.AppIcons ? window.AppIcons.render(iconKey, 20) : '📦';
    const commandsHtml = Array.isArray(mod.commands) && mod.commands.length > 0
      ? mod.commands.map(c => `<span class="mod-cmd-tag">/${escapeHtml(c.name || '')}</span>`).join('')
      : '<span class="text-subtle text-xs">Tidak ada slash command</span>';

    card.innerHTML = `
      <div class="mod-card-header">
        <div class="mod-card-title-group">
          <span class="mod-card-icon">${iconHtml}</span>
          <div>
            <div class="mod-card-name">
              <span>${escapeHtml(mod.displayName || mod.name)}</span>
              <span class="mod-version-pill">v${escapeHtml(mod.version || '1.0.0')}</span>
            </div>
          </div>
        </div>
      </div>
      <p class="mod-card-desc">${escapeHtml(mod.description || 'Modul bot Discord.')}</p>
      <div class="mod-cmd-list">${commandsHtml}</div>
      <div class="mod-card-footer">
        <span class="mod-status-label ${mod.enabled ? 'status-active' : 'status-inactive'}">
          ${mod.enabled ? '● Aktif' : '○ Nonaktif'}
        </span>
        <label class="switch-toggle" title="Aktifkan/Nonaktifkan ${escapeHtml(mod.displayName || mod.name)}">
          <input type="checkbox" class="mod-toggle-cb" data-module="${escapeHtml(mod.name)}" ${mod.enabled ? 'checked' : ''}>
          <span class="switch-slider"></span>
        </label>
      </div>
    `;

    const toggleCb = card.querySelector('.mod-toggle-cb');
    const statusLabel = card.querySelector('.mod-status-label');

    toggleCb.addEventListener('change', async (e) => {
      const willEnable = e.target.checked;
      toggleCb.disabled = true;

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/modules/${encodeURIComponent(mod.name)}/toggle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: willEnable })
        });

        const resData = await res.json();
        if (!res.ok || !resData.success) {
          throw new Error(resData.error || 'Gagal mengubah status modul.');
        }

        // Update cached item
        mod.enabled = willEnable;
        card.classList.toggle('mod-disabled', !willEnable);
        statusLabel.className = `mod-status-label ${willEnable ? 'status-active' : 'status-inactive'}`;
        statusLabel.textContent = willEnable ? '● Aktif' : '○ Nonaktif';

        showToast(resData.message || `Modul ${mod.displayName || mod.name} berhasil diperbarui!`, 'success');

        // Segarkan juga ringkasan server agar angka modul aktif sinkron
        loadGuildOverview(currentGuildId);
      } catch (err) {
        console.error('Toggle module error:', err);
        // Rollback checkbox UI
        toggleCb.checked = !willEnable;
        showToast(err.message || 'Gagal memperbarui modul.', 'error');
      } finally {
        toggleCb.disabled = false;
      }
    });

    gridEl.appendChild(card);
  });
}

// --------------------------------------------------------------------
// C. CHANNELS & ROLES CONFIGURATION
// --------------------------------------------------------------------
async function loadChannelsRoles(guildId) {
  if (!guildId) return;

  const loadingEl = document.getElementById('cr-loading');
  const formEl = document.getElementById('form-channels-roles');

  const selModlogChannel = document.getElementById('cr-modlog-channel');
  const selModRole = document.getElementById('cr-mod-role');
  const selAdminRole = document.getElementById('cr-admin-role');
  const selVerifyChannel = document.getElementById('cr-verify-channel');
  const selVerifyRole = document.getElementById('cr-verify-role');
  const selTicketCategory = document.getElementById('cr-ticket-category');
  const selTicketStaffRole = document.getElementById('cr-ticket-staff-role');

  try {
    if (loadingEl) loadingEl.classList.remove('hidden');
    if (formEl) formEl.classList.add('hidden');

    const res = await fetch(`/api/guild/${guildId}/channels-roles`);
    if (!res.ok) throw new Error('Gagal memuat konfigurasi saluran dan peran.');
    const data = await res.json();

    const textChannels = data.channels?.text || [];
    const categories = data.channels?.categories || [];
    const roles = data.roles || [];
    const settings = data.settings || {};

    // Helper populator
    const populateSelect = (selectEl, items, selectedVal, icon = '#') => {
      if (!selectEl) return;
      selectEl.innerHTML = '<option value="">-- Tidak Diatur --</option>';
      items.forEach(item => {
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = `${icon} ${item.name}`;
        if (selectedVal && String(item.id) === String(selectedVal)) {
          opt.selected = true;
        }
        selectEl.appendChild(opt);
      });
    };

    populateSelect(selModlogChannel, textChannels, settings.logModChannel, '#');
    populateSelect(selVerifyChannel, textChannels, settings.verifyChannel, '#');
    populateSelect(selTicketCategory, categories, settings.ticketCategory, '📁');

    populateSelect(selModRole, roles, settings.modRole, '@');
    populateSelect(selAdminRole, roles, settings.adminRole, '@');
    populateSelect(selVerifyRole, roles, settings.verifyRole, '@');
    populateSelect(selTicketStaffRole, roles, settings.ticketStaffRole, '@');

    if (loadingEl) loadingEl.classList.add('hidden');
    if (formEl) formEl.classList.remove('hidden');
  } catch (err) {
    console.error('Load channels roles error:', err);
    if (loadingEl) loadingEl.classList.add('hidden');
    showToast('Gagal memuat daftar saluran dan peran server.', 'error');
  }
}

async function saveChannelsRoles(guildId) {
  const btnSave = document.getElementById('btn-save-channels-roles');
  const spinner = document.getElementById('cr-save-spinner');

  const logModChannel = document.getElementById('cr-modlog-channel')?.value || '';
  const modRole = document.getElementById('cr-mod-role')?.value || '';
  const adminRole = document.getElementById('cr-admin-role')?.value || '';
  const verifyChannel = document.getElementById('cr-verify-channel')?.value || '';
  const verifyRole = document.getElementById('cr-verify-role')?.value || '';
  const ticketCategory = document.getElementById('cr-ticket-category')?.value || '';
  const ticketStaffRole = document.getElementById('cr-ticket-staff-role')?.value || '';

  try {
    if (btnSave) btnSave.disabled = true;
    if (spinner) spinner.classList.remove('hidden');

    const payload = {
      logModChannel,
      modRole,
      adminRole,
      verifyChannel,
      verifyRole,
      ticketCategory,
      ticketStaffRole
    };

    const res = await fetch(`/api/guild/${guildId}/channels-roles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Gagal menyimpan konfigurasi saluran dan peran.');
    }

    showToast('Pengaturan saluran dan peran berhasil disimpan!', 'success');

    // Segarkan log audit di tab ringkasan server
    loadGuildOverview(guildId);
  } catch (err) {
    console.error('Save channels roles error:', err);
    showToast(err.message || 'Terjadi kesalahan saat menyimpan pengaturan.', 'error');
  } finally {
    if (btnSave) btnSave.disabled = false;
    if (spinner) spinner.classList.add('hidden');
  }
}

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ====================================================================
// MILESTONE 7: LEVELING, AUTOMATION, ANALYTICS, & HEALTH/BACKUP MODULES
// ====================================================================

function initMilestone7DashboardModules() {
  // 1. Leveling Events
  const btnSaveMultiplier = document.getElementById('btn-save-leveling-multiplier');
  if (btnSaveMultiplier) {
    btnSaveMultiplier.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu.', 'error');
      const multVal = parseFloat(document.getElementById('input-level-xp-multiplier')?.value || '1.0');
      try {
        const res = await fetch(`/api/guild/${currentGuildId}/level-settings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ xpMultiplier: multVal })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Gagal menyimpan pengganda XP');
        showToast('Pengganda XP berhasil disimpan!', 'success');
        loadLevelingData(currentGuildId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  const btnAddLevelRole = document.getElementById('btn-add-level-role');
  if (btnAddLevelRole) {
    btnAddLevelRole.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu.', 'error');
      const lvl = parseInt(document.getElementById('new-level-role-level')?.value, 10);
      const roleId = document.getElementById('new-level-role-select')?.value;
      if (!lvl || !roleId) return showToast('Harap masukkan level dan pilih role.', 'warning');
      try {
        const res = await fetch(`/api/guild/${currentGuildId}/level-settings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ level: lvl, roleId })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Gagal menambahkan peran hadiah');
        showToast('Peran hadiah level berhasil ditambahkan!', 'success');
        document.getElementById('new-level-role-level').value = '';
        loadLevelingData(currentGuildId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  const btnRefreshLeveling = document.getElementById('btn-refresh-leveling');
  if (btnRefreshLeveling) {
    btnRefreshLeveling.addEventListener('click', () => {
      if (currentGuildId) loadLevelingData(currentGuildId);
    });
  }

  // 2. Automation Rules & Webhook Events
  const formCreateRule = document.getElementById('form-create-rule');
  if (formCreateRule) {
    formCreateRule.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu.', 'error');
      const name = document.getElementById('rule-name-input')?.value?.trim();
      const event = document.getElementById('rule-trigger-select')?.value;
      const actionType = document.getElementById('rule-action-select')?.value;
      const targetChannelId = document.getElementById('rule-channel-select')?.value || null;

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/automation-rules`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            trigger: { event },
            actions: [{ type: actionType, targetChannelId }]
          })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Gagal membuat aturan otomasi');
        showToast('Aturan otomasi berhasil dibuat!', 'success');
        formCreateRule.reset();
        loadAutomationData(currentGuildId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  const formCreateEndpoint = document.getElementById('form-create-endpoint');
  if (formCreateEndpoint) {
    formCreateEndpoint.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu.', 'error');
      const name = document.getElementById('endpoint-name-input')?.value?.trim();
      const service = document.getElementById('endpoint-service-select')?.value;
      const channelId = document.getElementById('endpoint-channel-select')?.value;
      if (!channelId) return showToast('Harap pilih saluran Discord tujuan.', 'warning');

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/integration-endpoints`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, service, channelId })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Gagal mendaftarkan endpoint');
        showToast('Endpoint integrasi berhasil didaftarkan!', 'success');
        formCreateEndpoint.reset();
        loadAutomationData(currentGuildId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  const btnRefreshAuto = document.getElementById('btn-refresh-automation');
  if (btnRefreshAuto) {
    btnRefreshAuto.addEventListener('click', () => {
      if (currentGuildId) loadAutomationData(currentGuildId);
    });
  }

  // 3. Analytics Events
  const daysSelect = document.getElementById('analytics-days-select');
  if (daysSelect) {
    daysSelect.addEventListener('change', (e) => {
      if (currentGuildId) loadAnalyticsData(currentGuildId, parseInt(e.target.value, 10));
    });
  }

  const btnExportCsv = document.getElementById('btn-export-analytics-csv');
  if (btnExportCsv) {
    btnExportCsv.addEventListener('click', () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu.', 'error');
      const days = document.getElementById('analytics-days-select')?.value || '7';
      window.open(`/api/guild/${currentGuildId}/analytics/export.csv?days=${days}`, '_blank');
    });
  }

  const btnRefreshAnalytics = document.getElementById('btn-refresh-analytics');
  if (btnRefreshAnalytics) {
    btnRefreshAnalytics.addEventListener('click', () => {
      if (currentGuildId) {
        const days = parseInt(document.getElementById('analytics-days-select')?.value || '7', 10);
        loadAnalyticsData(currentGuildId, days);
      }
    });
  }

  // 4. Health & Backup Events
  const btnRefreshHealth = document.getElementById('btn-refresh-health');
  if (btnRefreshHealth) {
    btnRefreshHealth.addEventListener('click', () => {
      loadHealthAndBackupData(currentGuildId);
    });
  }

  const btnExportBackup = document.getElementById('btn-export-backup');
  if (btnExportBackup) {
    btnExportBackup.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu.', 'error');
      try {
        const res = await fetch(`/api/guild/${currentGuildId}/backup/export`);
        if (!res.ok) throw new Error('Gagal mengekspor konfigurasi server');
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `backup-${currentGuildId}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Cadangan server berhasil diunduh!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  let validatedBackupPayload = null;
  const btnValidateBackup = document.getElementById('btn-validate-backup');
  if (btnValidateBackup) {
    btnValidateBackup.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu.', 'error');
      const text = document.getElementById('backup-json-textarea')?.value?.trim();
      const feedback = document.getElementById('backup-validation-feedback');
      const confirmContainer = document.getElementById('backup-restore-confirm-container');
      if (!text) return showToast('Harap tempel isi file cadangan JSON.', 'warning');

      try {
        const parsed = JSON.parse(text);
        const res = await fetch(`/api/guild/${currentGuildId}/backup/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ backupArchive: parsed })
        });
        const data = await res.json();
        if (!res.ok || !data.valid) {
          throw new Error(data.error || 'Struktur cadangan tidak valid');
        }
        validatedBackupPayload = parsed;
        if (feedback) {
          feedback.style.display = 'block';
          feedback.innerHTML = `<div style="background: rgba(87,242,135,0.1); border: 1px solid #57f287; border-radius: var(--radius-sm); padding: 10px; color: #57f287; font-size: 0.85rem;">
            ✅ <strong>Arsip Cadangan Valid!</strong> Dibuat oleh <em>${escapeHtml(data.metadata?.createdBy || 'Admin')}</em> pada ${escapeHtml(data.metadata?.createdAt || '-')}. Versi schema: ${data.metadata?.schemaVersion || '1.0'}.
          </div>`;
        }
        if (confirmContainer) confirmContainer.style.display = 'block';
        showToast('Validasi cadangan berhasil!', 'success');
      } catch (err) {
        validatedBackupPayload = null;
        if (feedback) {
          feedback.style.display = 'block';
          feedback.innerHTML = `<div style="background: rgba(237,66,69,0.1); border: 1px solid #ed4245; border-radius: var(--radius-sm); padding: 10px; color: #ed4245; font-size: 0.85rem;">
            ❌ <strong>Validasi Gagal:</strong> ${escapeHtml(err.message)}
          </div>`;
        }
        if (confirmContainer) confirmContainer.style.display = 'none';
        showToast(err.message, 'error');
      }
    });
  }

  const btnConfirmRestore = document.getElementById('btn-confirm-restore');
  if (btnConfirmRestore) {
    btnConfirmRestore.addEventListener('click', async () => {
      if (!currentGuildId) return showToast('Pilih server terlebih dahulu.', 'error');
      if (!validatedBackupPayload) return showToast('Validasi file cadangan terlebih dahulu.', 'warning');
      const confirmed = document.getElementById('backup-confirm-checkbox')?.checked;
      if (!confirmed) return showToast('Centang kotak persetujuan sebelum memulihkan.', 'warning');

      try {
        const res = await fetch(`/api/guild/${currentGuildId}/backup/restore`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ backupArchive: validatedBackupPayload, confirm: true })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Gagal memulihkan cadangan');
        showToast('Konfigurasi server berhasil dipulihkan dari cadangan!', 'success');
        document.getElementById('backup-json-textarea').value = '';
        document.getElementById('backup-validation-feedback').style.display = 'none';
        document.getElementById('backup-restore-confirm-container').style.display = 'none';
        validatedBackupPayload = null;
        loadGuildDetails(currentGuildId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }
}

// -------------------------------------------------------------
// DATA LOADERS
// -------------------------------------------------------------

async function loadLevelingData(guildId) {
  if (!guildId) return;
  try {
    const [settingsRes, questsRes, recipesRes] = await Promise.all([
      fetch(`/api/guild/${guildId}/level-settings`).catch(() => null),
      fetch(`/api/guild/${guildId}/quests`).catch(() => null),
      fetch(`/api/guild/${guildId}/recipes`).catch(() => null)
    ]);

    if (settingsRes && settingsRes.ok) {
      const data = await settingsRes.json();
      const multInput = document.getElementById('input-level-xp-multiplier');
      const multStat = document.getElementById('leveling-stat-multiplier');
      const rolesStat = document.getElementById('leveling-stat-roles-count');
      const tbody = document.getElementById('level-roles-tbody');

      if (multInput) multInput.value = data.xpMultiplier || 1.0;
      if (multStat) multStat.textContent = `${data.xpMultiplier || 1.0}x`;

      const levelRoles = data.levelRoles || [];
      if (rolesStat) rolesStat.textContent = levelRoles.length;

      if (tbody) {
        if (levelRoles.length === 0) {
          tbody.innerHTML = '<tr><td colspan="4" class="table-empty">Belum ada peran hadiah level yang diatur.</td></tr>';
        } else {
          tbody.innerHTML = levelRoles.map(lr => `
            <tr>
              <td><strong>Level ${lr.level}</strong></td>
              <td>${escapeHtml(lr.roleName || `@Role-${lr.roleId}`)}</td>
              <td><code>${lr.roleId}</code></td>
              <td style="text-align: right;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="removeLevelRole(${lr.level})">${window.AppIcons ? window.AppIcons.render('trash', 13) : ''} Hapus</button>
              </td>
            </tr>
          `).join('');
        }
      }
    }

    if (questsRes && questsRes.ok) {
      const data = await questsRes.json();
      const quests = data.quests || [];
      const questsStat = document.getElementById('leveling-stat-quests-count');
      if (questsStat) questsStat.textContent = quests.length;
      const tbody = document.getElementById('quests-list-tbody');
      if (tbody) {
        if (quests.length === 0) {
          tbody.innerHTML = '<tr><td colspan="3" class="table-empty">Tidak ada quest aktif.</td></tr>';
        } else {
          tbody.innerHTML = quests.map(q => `
            <tr>
              <td><strong>${escapeHtml(q.name || q.title || 'Quest')}</strong></td>
              <td><span class="badge badge-tag">${escapeHtml(q.category || 'Harian')}</span></td>
              <td>${escapeHtml(q.rewardText || `${q.xpReward || 50} XP`)}</td>
            </tr>
          `).join('');
        }
      }
    }

    if (recipesRes && recipesRes.ok) {
      const data = await recipesRes.json();
      const recipes = data.recipes || [];
      const tbody = document.getElementById('recipes-list-tbody');
      if (tbody) {
        if (recipes.length === 0) {
          tbody.innerHTML = '<tr><td colspan="3" class="table-empty">Belum ada resep penempaan.</td></tr>';
        } else {
          tbody.innerHTML = recipes.map(r => `
            <tr>
              <td><strong>${escapeHtml(r.resultItem || r.name)}</strong></td>
              <td>${escapeHtml(Array.isArray(r.ingredients) ? r.ingredients.join(', ') : String(r.ingredients || '-'))}</td>
              <td>Level ${r.minLevel || 1}</td>
            </tr>
          `).join('');
        }
      }
    }
  } catch (err) {
    console.warn('loadLevelingData error:', err);
  }
}

async function removeLevelRole(level) {
  if (!currentGuildId) return;
  try {
    const res = await fetch(`/api/guild/${currentGuildId}/level-settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ removeLevel: level })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Gagal menghapus level role');
    showToast(`Peran hadiah level ${level} berhasil dihapus!`, 'success');
    loadLevelingData(currentGuildId);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAutomationData(guildId) {
  if (!guildId) return;
  try {
    const [rulesRes, endpointsRes] = await Promise.all([
      fetch(`/api/guild/${guildId}/automation-rules`).catch(() => null),
      fetch(`/api/guild/${guildId}/integration-endpoints`).catch(() => null)
    ]);

    if (rulesRes && rulesRes.ok) {
      const data = await rulesRes.json();
      const rules = data.rules || [];
      const tbody = document.getElementById('automation-rules-tbody');
      if (tbody) {
        if (rules.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" class="table-empty">Belum ada aturan otomasi yang dikonfigurasi.</td></tr>';
        } else {
          tbody.innerHTML = rules.map(r => `
            <tr>
              <td><strong>${escapeHtml(r.name)}</strong></td>
              <td><code>${escapeHtml(r.trigger?.event || 'EVENT')}</code></td>
              <td>${escapeHtml(r.actions?.map(a => a.type).join(', ') || 'AKSI')}</td>
              <td>
                <span class="badge ${r.enabled !== false ? 'badge-open' : 'badge-closed'}">
                  ${r.enabled !== false ? 'Aktif' : 'Nonaktif'}
                </span>
              </td>
              <td style="text-align: right;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="toggleAutomationRule('${r.id}', ${r.enabled === false})">
                  ${r.enabled !== false ? 'Jeda' : 'Aktifkan'}
                </button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="deleteAutomationRule('${r.id}')" style="margin-left: 6px;" title="Hapus Aturan">
                  ${window.AppIcons ? window.AppIcons.render('trash', 13) : '✕'}
                </button>
              </td>
            </tr>
          `).join('');
        }
      }
    }

    if (endpointsRes && endpointsRes.ok) {
      const data = await endpointsRes.json();
      const endpoints = data.endpoints || [];
      const tbody = document.getElementById('integration-endpoints-tbody');
      if (tbody) {
        if (endpoints.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" class="table-empty">Belum ada endpoint webhook integrasi terdaftar.</td></tr>';
        } else {
          tbody.innerHTML = endpoints.map(ep => `
            <tr>
              <td><strong>${escapeHtml(ep.name)}</strong></td>
              <td><span class="badge badge-tag">${escapeHtml(ep.service || 'CUSTOM')}</span></td>
              <td><code>#${ep.channelId}</code></td>
              <td><code>/api/webhooks/${ep.id}</code></td>
              <td style="text-align: right;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="deleteIntegrationEndpoint('${ep.id}')">${window.AppIcons ? window.AppIcons.render('trash', 13) : ''} Hapus</button>
              </td>
            </tr>
          `).join('');
        }
      }
    }
  } catch (err) {
    console.warn('loadAutomationData error:', err);
  }
}

async function toggleAutomationRule(ruleId, enableState) {
  if (!currentGuildId) return;
  try {
    const res = await fetch(`/api/guild/${currentGuildId}/automation-rules/${ruleId}/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: enableState })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Gagal mengubah status aturan');
    showToast(`Aturan otomasi berhasil ${enableState ? 'diaktifkan' : 'dijeda'}!`, 'success');
    loadAutomationData(currentGuildId);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteAutomationRule(ruleId) {
  if (!currentGuildId) return;
  if (!confirm('Yakin ingin menghapus aturan otomasi ini?')) return;
  try {
    const res = await fetch(`/api/guild/${currentGuildId}/automation-rules/${ruleId}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Gagal menghapus aturan');
    showToast('Aturan otomasi berhasil dihapus!', 'success');
    loadAutomationData(currentGuildId);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteIntegrationEndpoint(endpointId) {
  if (!currentGuildId) return;
  if (!confirm('Yakin ingin menghapus endpoint integrasi ini?')) return;
  try {
    const res = await fetch(`/api/guild/${currentGuildId}/integration-endpoints/${endpointId}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Gagal menghapus endpoint');
    showToast('Endpoint integrasi berhasil dihapus!', 'success');
    loadAutomationData(currentGuildId);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAnalyticsData(guildId, days = 7) {
  if (!guildId) return;
  try {
    const res = await fetch(`/api/guild/${guildId}/analytics?days=${days}`);
    if (!res.ok) throw new Error('Gagal memuat analitik');
    const data = await res.json();
    const summary = data.summary || {};

    const msgStat = document.getElementById('stat-ana-messages');
    const joinStat = document.getElementById('stat-ana-joins');
    const leaveStat = document.getElementById('stat-ana-leaves');
    const ticketStat = document.getElementById('stat-ana-tickets');
    const modStat = document.getElementById('stat-ana-mods');

    if (msgStat) msgStat.textContent = summary.totalMessages || 0;
    if (joinStat) joinStat.textContent = summary.totalJoins || 0;
    if (leaveStat) leaveStat.textContent = summary.totalLeaves || 0;
    if (ticketStat) ticketStat.textContent = summary.totalTickets || 0;
    if (modStat) modStat.textContent = summary.totalModActions || 0;

    const dailyTbody = document.getElementById('analytics-daily-tbody');
    if (dailyTbody) {
      const metrics = data.metrics || [];
      if (metrics.length === 0) {
        dailyTbody.innerHTML = '<tr><td colspan="6" class="table-empty">Belum ada metrik aktivitas pada periode ini.</td></tr>';
      } else {
        dailyTbody.innerHTML = metrics.map(m => `
          <tr>
            <td><strong>${m.date}</strong></td>
            <td>${m.messagesCount || 0}</td>
            <td>${m.joinsCount || 0}</td>
            <td>${m.leavesCount || 0}</td>
            <td>${m.ticketsCount || 0}</td>
            <td>${m.modActionsCount || 0}</td>
          </tr>
        `).join('');
      }
    }

    const cmdTbody = document.getElementById('analytics-commands-tbody');
    if (cmdTbody) {
      const topCmds = summary.topCommands || [];
      if (topCmds.length === 0) {
        cmdTbody.innerHTML = '<tr><td colspan="2" class="table-empty">Belum ada command yang tercatat.</td></tr>';
      } else {
        cmdTbody.innerHTML = topCmds.map(tc => `
          <tr>
            <td><code>/${escapeHtml(tc.command)}</code></td>
            <td style="text-align: right;"><strong>${tc.count}</strong> kali</td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    console.warn('loadAnalyticsData error:', err);
  }
}

async function loadHealthAndBackupData(guildId) {
  try {
    const res = await fetch('/api/status/health');
    if (res.ok) {
      const data = await res.json();
      const health = data.health || {};
      const statusBadge = document.getElementById('health-overall-status');
      const dbLatency = document.getElementById('health-db-latency');
      const pingVal = document.getElementById('health-gateway-ping');
      const uptimeVal = document.getElementById('health-uptime-val');
      const sysDetails = document.getElementById('health-system-details');

      if (statusBadge) {
        statusBadge.textContent = health.status || 'OK';
        statusBadge.style.color = health.status === 'HEALTHY' ? '#57f287' : (health.status === 'CRITICAL' ? '#ed4245' : '#fee75c');
      }
      if (dbLatency) {
        dbLatency.textContent = health.database?.latencyMs >= 0 ? `${health.database.latencyMs} ms` : 'DISCONNECTED';
      }
      if (pingVal) {
        pingVal.textContent = health.discordGateway?.pingMs >= 0 ? `${health.discordGateway.pingMs} ms` : '-- ms';
      }
      if (uptimeVal) {
        uptimeVal.textContent = health.uptimeHuman || '--';
      }
      if (sysDetails) {
        sysDetails.innerHTML = `
          <strong>Memory:</strong> RSS ${health.memory?.rssMb || 0} MB | Heap ${health.memory?.heapUsedMb || 0} / ${health.memory?.heapTotalMb || 0} MB<br>
          <strong>System:</strong> Node ${health.system?.nodeVersion || '-'} | Platform ${health.system?.platform || '-'} | Cores ${health.system?.cpuCores || 0}<br>
          <strong>Free RAM:</strong> ${health.system?.freeMemMb || 0} MB / ${health.system?.totalMemMb || 0} MB
        `;
      }
    }
  } catch (err) {
    console.warn('loadHealthAndBackupData error:', err);
  }
}




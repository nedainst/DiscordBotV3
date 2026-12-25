const { MessageFlags } = require('discord.js');

const AUTO_DISMISS_MS = 8000;
const PANEL_TOKEN_TTL_MS = 14 * 60 * 1000;
const SINGLE_SESSION_COMMANDS = new Set(['setup', 'mod', 'help', 'menu']);

const activePanelsByUser = new Map();

const panelSweepTimer = setInterval(() => {
  const cutoff = Date.now() - PANEL_TOKEN_TTL_MS;
  for (const [userId, entry] of activePanelsByUser.entries()) {
    if (entry.createdAt < cutoff) activePanelsByUser.delete(userId);
  }
}, 5 * 60 * 1000);
if (typeof panelSweepTimer.unref === 'function') panelSweepTimer.unref();

function isEphemeralPayload(options) {
  if (!options || typeof options !== 'object') return false;
  if (options.ephemeral === true) return true;
  if (typeof options.flags === 'number' && (options.flags & MessageFlags.Ephemeral) !== 0) return true;
  if (Array.isArray(options.flags) && options.flags.includes(MessageFlags.Ephemeral)) return true;
  return false;
}

function hasInteractiveComponents(options) {
  return Boolean(options && typeof options === 'object' && Array.isArray(options.components) && options.components.length > 0);
}

function hasAttachments(options) {
  return Boolean(options && typeof options === 'object' && Array.isArray(options.files) && options.files.length > 0);
}

function shouldAutoDismiss(options, isEphemeral) {
  if (!isEphemeral) return false;
  if (options && typeof options === 'object' && options.persist === true) return false;
  if (hasInteractiveComponents(options)) return false;
  if (hasAttachments(options)) return false;
  return true;
}

function replacePreviousPanel(userId, newInteraction) {
  const prev = activePanelsByUser.get(userId);
  if (prev && prev.interaction && prev.interaction.id !== newInteraction.id) {
    if (Date.now() - prev.createdAt < PANEL_TOKEN_TTL_MS) {
      prev.interaction.deleteReply().catch(() => {});
    }
  }
  activePanelsByUser.set(userId, { interaction: newInteraction, createdAt: Date.now() });
}

function clearUserActivePanel(userId, interactionId) {
  const cur = activePanelsByUser.get(userId);
  if (cur && (!interactionId || cur.interaction?.id === interactionId)) {
    activePanelsByUser.delete(userId);
  }
}

/**
 * Wraps reply, deferReply, editReply, and followUp to auto-dismiss transient
 * ephemeral notifications and keep at most one active setup/mod/help panel per user.
 */
function attachEphemeralManager(interaction) {
  let replyIsEphemeral = false;
  let dismissTimer = null;

  const cancelDismiss = () => {
    if (dismissTimer) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
    }
  };

  const scheduleReplyDismiss = () => {
    cancelDismiss();
    dismissTimer = setTimeout(() => {
      dismissTimer = null;
      interaction.deleteReply().catch(() => {});
    }, AUTO_DISMISS_MS);
    if (typeof dismissTimer.unref === 'function') dismissTimer.unref();
  };

  const originalDeferReply = interaction.deferReply.bind(interaction);
  const originalReply = interaction.reply.bind(interaction);
  const originalEditReply = interaction.editReply.bind(interaction);
  const originalFollowUp = interaction.followUp.bind(interaction);

  interaction.deferReply = async function (options) {
    if (isEphemeralPayload(options)) replyIsEphemeral = true;
    return originalDeferReply(options);
  };

  interaction.reply = async function (options) {
    if (isEphemeralPayload(options)) replyIsEphemeral = true;

    const isTrackedPanel =
      interaction.isChatInputCommand?.() &&
      SINGLE_SESSION_COMMANDS.has(interaction.commandName) &&
      replyIsEphemeral &&
      hasInteractiveComponents(options);

    if (isTrackedPanel) {
      replacePreviousPanel(interaction.user.id, interaction);
    }

    const res = await originalReply(options);
    if (shouldAutoDismiss(options, replyIsEphemeral)) {
      scheduleReplyDismiss();
    } else {
      cancelDismiss();
    }
    return res;
  };

  interaction.editReply = async function (options) {
    if (isEphemeralPayload(options)) replyIsEphemeral = true;

    const isTrackedPanel =
      interaction.isChatInputCommand?.() &&
      SINGLE_SESSION_COMMANDS.has(interaction.commandName) &&
      replyIsEphemeral &&
      hasInteractiveComponents(options);

    if (isTrackedPanel) {
      replacePreviousPanel(interaction.user.id, interaction);
    }

    const res = await originalEditReply(options);
    if (shouldAutoDismiss(options, replyIsEphemeral)) {
      scheduleReplyDismiss();
    } else {
      cancelDismiss();
    }
    return res;
  };

  interaction.followUp = async function (options) {
    const ephemeral = isEphemeralPayload(options);
    const msg = await originalFollowUp(options);

    if (msg?.id && shouldAutoDismiss(options, ephemeral)) {
      const timer = setTimeout(() => {
        interaction.webhook.deleteMessage(msg.id).catch(() => {});
      }, AUTO_DISMISS_MS);
      if (typeof timer.unref === 'function') timer.unref();
    }
    return msg;
  };
}

module.exports = {
  AUTO_DISMISS_MS,
  attachEphemeralManager,
  clearUserActivePanel,
  shouldAutoDismiss,
};

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { checkGameChannelAccess } = require('../../utils/gameManager.js');
const { checkCommandRestriction, checkComponentRestriction } = require('../../utils/restrictedGuard.js');
const analyticsService = require('../../utils/analyticsService.js');
const healthMonitor = require('../../utils/healthMonitor.js');
const { attachEphemeralManager } = require('../../core/ephemeralManager.js');

const GAME_COMMANDS = new Set(['game', 'tictactoe', 'blackjack', 'slot', 'trivia', 'rps']);
const GAME_PREFIXES = ['game_hub', 'ttt_', 'bj_', 'slot_', 'rps_', 'trivia_', 'guess_', 'cf_', 'mines_', 'elem_', 'vault_', 'react_', 'hangman_'];

const COMMAND_COOLDOWN_MS = 2500;
const commandCooldowns = new Map();

const cooldownSweepTimer = setInterval(() => {
  const cutoff = Date.now() - 60000;
  for (const [key, ts] of commandCooldowns.entries()) {
    if (ts < cutoff) commandCooldowns.delete(key);
  }
}, 5 * 60 * 1000);
if (typeof cooldownSweepTimer.unref === 'function') cooldownSweepTimer.unref();

// Auto-defers slow interactions at 2.2s to stay under Discord's 3s ACK deadline.
function attachAckGuard(interaction) {
  let timer = null;
  let ackPromise = null;

  const originalReply = interaction.reply.bind(interaction);
  const originalDeferReply = interaction.deferReply.bind(interaction);
  const originalUpdate = typeof interaction.update === 'function' ? interaction.update.bind(interaction) : null;
  const originalDeferUpdate = typeof interaction.deferUpdate === 'function' ? interaction.deferUpdate.bind(interaction) : null;
  const originalShowModal = typeof interaction.showModal === 'function' ? interaction.showModal.bind(interaction) : null;

  const cancelWatchdog = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  interaction.reply = async function (options) {
    cancelWatchdog();
    if (ackPromise) await ackPromise;
    if (this.deferred && !this.replied) return this.editReply(options);
    return originalReply(options);
  };

  interaction.deferReply = async function (options) {
    cancelWatchdog();
    if (ackPromise) await ackPromise;
    if (this.deferred || this.replied) return;
    return originalDeferReply(options);
  };

  if (originalUpdate) {
    interaction.update = async function (options) {
      cancelWatchdog();
      if (ackPromise) await ackPromise;
      if (this.deferred && !this.replied) return this.editReply(options);
      return originalUpdate(options);
    };
  }

  if (originalDeferUpdate) {
    interaction.deferUpdate = async function (options) {
      cancelWatchdog();
      if (ackPromise) await ackPromise;
      if (this.deferred || this.replied) return;
      return originalDeferUpdate(options);
    };
  }

  if (originalShowModal) {
    interaction.showModal = async function (modal) {
      cancelWatchdog();
      return originalShowModal(modal);
    };
  }

  timer = setTimeout(() => {
    if (interaction.replied || interaction.deferred || ackPromise) return;
    ackPromise = (async () => {
      try {
        const isComponent = interaction.isButton() || interaction.isAnySelectMenu();
        const shouldBeEphemeral = interaction.ephemeral || isComponent || interaction.command?.ephemeral === true;
        await originalDeferReply({ flags: shouldBeEphemeral ? MessageFlags.Ephemeral : undefined });
      } catch (_) {
        // Interaction may have already been acknowledged or expired.
      } finally {
        ackPromise = null;
      }
    })();
  }, 2200);

  return cancelWatchdog;
}

function resolveBaseCustomId(customId) {
  if (customId.includes('|')) return customId.split('|')[0];
  if (customId.includes(':')) return customId.split(':')[0];
  return customId;
}

function checkRateLimit(interaction) {
  const bypass =
    interaction.guild?.ownerId === interaction.user.id ||
    interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
  if (bypass) return null;

  const key = `${interaction.user.id}:${interaction.commandName}`;
  const remainingMs = COMMAND_COOLDOWN_MS - (Date.now() - (commandCooldowns.get(key) || 0));
  if (remainingMs > 0) {
    return `⏳ Pelan-pelan! Tunggu **${(remainingMs / 1000).toFixed(1)} detik** sebelum memakai \`/${interaction.commandName}\` lagi.`;
  }
  commandCooldowns.set(key, Date.now());
  return null;
}

async function handleCommand(interaction, client) {
  const command = client.commands.get(interaction.commandName);
  if (!command) {
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: '⚠️ Perintah ini belum terdaftar atau sedang dalam sinkronisasi.',
        flags: MessageFlags.Ephemeral,
      }).catch(() => {});
    }
    return;
  }

  if (GAME_COMMANDS.has(interaction.commandName) && interaction.options?.getSubcommand?.(false) !== 'setup') {
    const access = checkGameChannelAccess(interaction);
    if (!access.allowed) {
      return interaction.reply({ content: access.message, flags: MessageFlags.Ephemeral });
    }
  }

  const restriction = checkCommandRestriction(interaction, command);
  if (!restriction.allowed) {
    return interaction.reply({
      embeds: [restriction.embed],
      components: restriction.components,
      flags: MessageFlags.Ephemeral,
    });
  }

  if (client.moduleManager) {
    const modCheck = client.moduleManager.isCommandAllowed(interaction.guildId, interaction.commandName);
    if (!modCheck.allowed) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Modul Dinonaktifkan', modCheck.reason || 'Modul fitur ini sedang dinonaktifkan oleh administrator.')],
        flags: MessageFlags.Ephemeral,
      });
    }
  }

  const rateLimitMsg = checkRateLimit(interaction);
  if (rateLimitMsg) {
    return interaction.reply({ content: rateLimitMsg, flags: MessageFlags.Ephemeral });
  }

  if (interaction.guildId) {
    analyticsService.recordMetric(interaction.guildId, 'COMMAND', { commandName: interaction.commandName }).catch(() => {});
  }

  await command.execute(interaction, client);
}

async function handleComponent(interaction, client, collection, expiredMsg) {
  const restriction = checkComponentRestriction(interaction);
  if (!restriction.allowed) {
    return interaction.reply({
      embeds: [restriction.embed],
      components: restriction.components,
      flags: MessageFlags.Ephemeral,
    });
  }

  const baseId = resolveBaseCustomId(interaction.customId);
  const handler = collection?.get(baseId) || collection?.get(interaction.customId);

  if (handler) {
    await handler.execute(interaction, client);
    return;
  }

  console.warn(`[WARN] Handler not found for ${interaction.customId}`);
  if (!interaction.replied && !interaction.deferred) {
    await interaction.reply({ content: expiredMsg, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
}

module.exports = {
  name: 'interactionCreate',

  async execute(interaction, client) {
    try {
      if (interaction.isAutocomplete()) {
        const command = client.commands.get(interaction.commandName);
        if (typeof command?.autocomplete === 'function') {
          await command.autocomplete(interaction, client).catch((err) => {
            console.warn(`[AUTOCOMPLETE WARN in ${interaction.commandName}]:`, err.message);
          });
        }
        return;
      }

      attachEphemeralManager(interaction);
      const cancelAckGuard = attachAckGuard(interaction);
      try {
        if (interaction.isChatInputCommand() || interaction.isContextMenuCommand()) {
          await handleCommand(interaction, client);
          return;
        }

        if (interaction.customId && GAME_PREFIXES.some((p) => interaction.customId.startsWith(p))) {
          const access = checkGameChannelAccess(interaction);
          if (!access.allowed) {
            return interaction.reply({ content: access.message, flags: MessageFlags.Ephemeral });
          }
        }

        if (interaction.isButton()) {
          await handleComponent(interaction, client, client.buttons, '⚠️ Tombol interaksi ini sudah tidak aktif atau kedaluwarsa.');
          return;
        }

        if (interaction.isModalSubmit()) {
          await handleComponent(interaction, client, client.modals, '⚠️ Formulir ini sudah tidak aktif atau tidak ditemukan.');
          return;
        }

        if (interaction.isAnySelectMenu()) {
          await handleComponent(interaction, client, client.selectMenus, '⚠️ Menu pilihan ini sudah tidak aktif atau tidak ditemukan.');
        }
      } finally {
        cancelAckGuard();
      }
    } catch (error) {
      // Ignore expired (10062) or already-acknowledged (40060) interaction errors.
      if (error.code === 10062 || error.code === 40060) return;

      console.error('[INTERACTION ERROR]', error);
      healthMonitor.recordError('interactionCreate', error, {
        commandName: interaction.commandName || null,
        customId: interaction.customId || null,
        guildId: interaction.guildId || null,
      });

      const errorPayload = {
        embeds: [
          BotEmbed.error(
            'Terjadi Kesalahan',
            'Maaf, terjadi kesalahan teknis saat memproses tindakan Anda. Silakan coba kembali sesaat lagi.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      };

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(errorPayload).catch(() => {});
      } else {
        await interaction.reply(errorPayload).catch(() => {});
      }
    }
  },
};

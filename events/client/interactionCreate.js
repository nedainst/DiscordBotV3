const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { checkGameChannelAccess } = require('../../utils/gameManager.js');
const { checkCommandRestriction, checkComponentRestriction } = require('../../utils/restrictedGuard.js');
const analyticsService = require('../../utils/analyticsService.js');
const healthMonitor = require('../../utils/healthMonitor.js');

const GAME_COMMANDS = new Set(['game', 'tictactoe', 'blackjack', 'slot', 'trivia', 'rps']);
const GAME_PREFIXES = ['game_hub', 'ttt_', 'bj_', 'slot_', 'rps_', 'trivia_', 'guess_', 'cf_'];

// Global Command Anti-Spam Rate Limiter (2.5 detik per user per command, bypass Admin/Owner)
const COMMAND_COOLDOWN_MS = 2500;
const commandCooldowns = new Map();
const cdSweepTimer = setInterval(() => {
  const cutoff = Date.now() - 60000;
  for (const [k, ts] of commandCooldowns.entries()) {
    if (ts < cutoff) commandCooldowns.delete(k);
  }
}, 5 * 60 * 1000);
if (typeof cdSweepTimer.unref === 'function') cdSweepTimer.unref();

/**
 * Memasang proteksi acknowledgement (ACK < 3 detik) pada interaksi Discord.
 * Discord mewajibkan respon awal dalam batas maksimal 3 detik.
 * Jika query database, request AI, atau komputasi berat mendekati batas waktu (>2.2 detik)
 * dan belum di-ACK, sistem ini otomatis memanggil deferReply() untuk memperpanjang
 * batas waktu hingga 15 menit.
 *
 * Me-wrap reply, deferReply, update, deferUpdate, dan showModal agar transisi
 * antara synchronous reply dan deferred response berjalan mulus tanpa error 40060.
 *
 * @param {import('discord.js').Interaction} interaction
 * @returns {() => void} Fungsi untuk membatalkan timer watchdog saat interaksi selesai
 */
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

  // 1. Wrap reply: jika sudah di-defer (oleh watchdog atau manual), alihkan ke editReply (0ms Promise gate)
  interaction.reply = async function (options) {
    cancelWatchdog();
    if (ackPromise) await ackPromise;
    if (this.deferred && !this.replied) {
      return this.editReply(options);
    }
    return originalReply(options);
  };

  // 2. Wrap deferReply: jika sudah di-defer, no-op untuk mencegah DiscordAPIError[40060]
  interaction.deferReply = async function (options) {
    cancelWatchdog();
    if (ackPromise) await ackPromise;
    if (this.deferred || this.replied) {
      return;
    }
    return originalDeferReply(options);
  };

  // 3. Wrap update: jika sudah di-defer, alihkan ke editReply
  if (originalUpdate) {
    interaction.update = async function (options) {
      cancelWatchdog();
      if (ackPromise) await ackPromise;
      if (this.deferred && !this.replied) {
        return this.editReply(options);
      }
      return originalUpdate(options);
    };
  }

  // 4. Wrap deferUpdate: jika sudah di-defer, no-op
  if (originalDeferUpdate) {
    interaction.deferUpdate = async function (options) {
      cancelWatchdog();
      if (ackPromise) await ackPromise;
      if (this.deferred || this.replied) {
        return;
      }
      return originalDeferUpdate(options);
    };
  }

  // 5. Wrap showModal: batalkan watchdog segera karena Discord melarang showModal setelah deferral
  if (originalShowModal) {
    interaction.showModal = async function (modal) {
      cancelWatchdog();
      return originalShowModal(modal);
    };
  }

  // 6. Pasang Timer Watchdog pada 2.200 ms (2.2 detik)
  timer = setTimeout(() => {
    if (!interaction.replied && !interaction.deferred && !ackPromise) {
      ackPromise = (async () => {
        try {
          const isComponent = interaction.isButton() || interaction.isAnySelectMenu();
          const shouldBeEphemeral =
            interaction.ephemeral ||
            isComponent ||
            interaction.command?.ephemeral === true;

          await originalDeferReply({
            flags: shouldBeEphemeral ? MessageFlags.Ephemeral : undefined,
          });

          const identifier = interaction.commandName || interaction.customId || 'unknown';
          console.warn(
            `[ACK WATCHDOG] Auto-deferred interaksi '${identifier}' (>2.2s query/AI/async processing). ` +
            `Batas waktu respons berhasil diperpanjang hingga 15 menit.`
          );
        } catch (err) {
          // Abaikan jika interaksi sudah di-ACK atau koneksi terputus
        } finally {
          ackPromise = null;
        }
      })();
    }
  }, 2200);

  return cancelWatchdog;
}

module.exports = {
  name: 'interactionCreate',
  async execute(interaction, client) {
    try {
      // 0. Autocomplete Handler (Saran Otomatis Real-time)
      if (interaction.isAutocomplete()) {
        const command = client.commands.get(interaction.commandName);
        if (command && typeof command.autocomplete === 'function') {
          await command.autocomplete(interaction, client).catch((err) => {
            console.warn(`[AUTOCOMPLETE WARN in ${interaction.commandName}]:`, err.message);
          });
        }
        return;
      }

      // Pasang Proteksi Acknowledgement (<3 detik) untuk Slash Commands, Buttons, Modals, & Select Menus
      const cancelAckGuard = attachAckGuard(interaction);

      try {
        // 1. Slash Command & Context Menu Command
        if (interaction.isChatInputCommand() || interaction.isContextMenuCommand()) {
          const command = client.commands.get(interaction.commandName);
          if (!command) {
            console.warn(`[WARN] Command ${interaction.commandName} tidak ditemukan.`);
            if (!interaction.replied && !interaction.deferred) {
              await interaction.reply({
                content: '⚠️ Perintah ini belum terdaftar atau sedang dalam sinkronisasi. Harap tunggu sebentar.',
                flags: MessageFlags.Ephemeral,
              }).catch(() => {});
            }
            return;
          }

          // Proteksi Pembatasan Saluran Khusus Game
          if (GAME_COMMANDS.has(interaction.commandName)) {
            const isSetupSub = interaction.options?.getSubcommand?.(false) === 'setup';
            if (!isSetupSub) {
              const access = checkGameChannelAccess(interaction);
              if (!access.allowed) {
                return interaction.reply({
                  content: access.message,
                  flags: MessageFlags.Ephemeral,
                });
              }
            }
          }

          // 🛡️ MODUL RESTRICTED: Validasi Hak Akses Perintah Admin & Moderasi
          const restriction = checkCommandRestriction(interaction, command);
          if (!restriction.allowed) {
            return interaction.reply({
              embeds: [restriction.embed],
              components: restriction.components,
              flags: MessageFlags.Ephemeral,
            });
          }

          // 📦 MODULE MANAGER: Validasi apakah modul fitur ini aktif di server
          if (client.moduleManager) {
            const modCheck = client.moduleManager.isCommandAllowed(interaction.guildId, interaction.commandName);
            if (!modCheck.allowed) {
              return interaction.reply({
                embeds: [
                  BotEmbed.warning(
                    'Modul Dinonaktifkan',
                    modCheck.reason || 'Modul fitur ini saat ini dinonaktifkan oleh administrator di server ini.'
                  )
                ],
                flags: MessageFlags.Ephemeral,
              });
            }
          }

          // ⏱️ GLOBAL ANTI-SPAM COOLDOWN (Bypass untuk Owner & Administrator)
          const isBypassCd =
            interaction.guild?.ownerId === interaction.user.id ||
            interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
          if (!isBypassCd) {
            const cdKey = `${interaction.user.id}:${interaction.commandName}`;
            const lastUsed = commandCooldowns.get(cdKey) || 0;
            const remainingMs = COMMAND_COOLDOWN_MS - (Date.now() - lastUsed);
            if (remainingMs > 0) {
              return interaction.reply({
                content: `⏳ Pelan-pelan! Tunggu **${(remainingMs / 1000).toFixed(1)} detik** sebelum memakai \`/${interaction.commandName}\` lagi.`,
                flags: MessageFlags.Ephemeral,
              });
            }
            commandCooldowns.set(cdKey, Date.now());
          }

          if (interaction.guildId) {
            analyticsService.recordMetric(interaction.guildId, 'COMMAND', { commandName: interaction.commandName }).catch(() => {});
          }

          await command.execute(interaction, client);
          return;
        }

        // Proteksi Pembatasan Saluran pada Tombol/Menu Game
        const isGameAction = interaction.customId && GAME_PREFIXES.some(prefix => interaction.customId.startsWith(prefix));
        if (isGameAction) {
          const access = checkGameChannelAccess(interaction);
          if (!access.allowed) {
            return interaction.reply({
              content: access.message,
              flags: MessageFlags.Ephemeral,
            });
          }
        }

        // 2. Button Interaction
        if (interaction.isButton()) {
          // 🛡️ MODUL RESTRICTED: Validasi Hak Akses Komponen Admin
          const compRestriction = checkComponentRestriction(interaction);
          if (!compRestriction.allowed) {
            return interaction.reply({
              embeds: [compRestriction.embed],
              components: compRestriction.components,
              flags: MessageFlags.Ephemeral,
            });
          }

          const baseId = interaction.customId.includes('|')
            ? interaction.customId.split('|')[0]
            : (interaction.customId.includes(':') ? interaction.customId.split(':')[0] : interaction.customId);
          const button = client.buttons.get(baseId) || client.buttons.get(interaction.customId);
          if (button) {
            await button.execute(interaction, client);
          } else {
            console.warn(`[WARN] Button ${interaction.customId} tidak ditemukan.`);
            if (!interaction.replied && !interaction.deferred) {
              await interaction.reply({
                content: '⚠️ Tombol interaksi ini sudah tidak aktif atau kedaluwarsa.',
                flags: MessageFlags.Ephemeral,
              }).catch(() => {});
            }
          }
          return;
        }

        // 3. Modal Submission
        if (interaction.isModalSubmit()) {
          // 🛡️ MODUL RESTRICTED: Validasi Hak Akses Modal Admin/Staf
          const modalRestriction = checkComponentRestriction(interaction);
          if (!modalRestriction.allowed) {
            return interaction.reply({
              embeds: [modalRestriction.embed],
              components: modalRestriction.components,
              flags: MessageFlags.Ephemeral,
            });
          }

          const baseId = interaction.customId.split('|')[0];
          const modal = client.modals.get(baseId) || client.modals.get(interaction.customId);
          if (modal) {
            await modal.execute(interaction, client);
          } else {
            console.warn(`[WARN] Modal ${interaction.customId} tidak ditemukan.`);
            if (!interaction.replied && !interaction.deferred) {
              await interaction.reply({
                content: '⚠️ Formulir ini sudah tidak aktif atau komponen tidak ditemukan.',
                flags: MessageFlags.Ephemeral,
              }).catch(() => {});
            }
          }
          return;
        }

        // 4. Select Menu Interaction
        if (interaction.isAnySelectMenu()) {
          // 🛡️ MODUL RESTRICTED: Validasi Hak Akses Komponen Admin
          const menuRestriction = checkComponentRestriction(interaction);
          if (!menuRestriction.allowed) {
            return interaction.reply({
              embeds: [menuRestriction.embed],
              components: menuRestriction.components,
              flags: MessageFlags.Ephemeral,
            });
          }

          const baseId = interaction.customId.includes('|')
            ? interaction.customId.split('|')[0]
            : (interaction.customId.includes(':') ? interaction.customId.split(':')[0] : interaction.customId);
          const menu = client.selectMenus?.get(baseId) || client.selectMenus?.get(interaction.customId);
          if (menu) {
            await menu.execute(interaction, client);
          } else {
            console.warn(`[WARN] Select menu ${interaction.customId} tidak ditemukan.`);
            if (!interaction.replied && !interaction.deferred) {
              await interaction.reply({
                content: '⚠️ Menu pilihan ini sudah tidak aktif atau komponen tidak ditemukan.',
                flags: MessageFlags.Ephemeral,
              }).catch(() => {});
            }
          }
          return;
        }
      } finally {
        cancelAckGuard();
      }
    } catch (error) {
      if (error.code === 10062 || error.code === 40060) {
        // Interaksi kedaluwarsa (>3 detik) atau sudah ditanggapi sebelumnya
        console.warn(`[WARN INTERACTION] Interaksi kedaluwarsa atau sudah diproses sebelumnya (Code: ${error.code}).`);
        return;
      }

      console.error(`[INTERACTION ERROR] Terjadi kesalahan:`, error);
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

      if (interaction.deferred && !interaction.replied) {
        await interaction.editReply(errorPayload).catch(() => {});
      } else if (interaction.replied) {
        await interaction.followUp(errorPayload).catch(() => {});
      } else {
        await interaction.reply(errorPayload).catch(() => {});
      }
    }
  },
};

const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const wordChain = require('../../utils/games/wordChainManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('wordchain')
    .setDescription('Mainkan game multiplayer Sambung Kata bersama member di channel ini!')
    .addSubcommand((sub) =>
      sub
        .setName('start')
        .setDescription('Mulai sesi Sambung Kata di channel ini')
        .addStringOption((opt) =>
          opt
            .setName('kata_awal')
            .setDescription('Kata pembuka opsional (minimal 3 huruf alfabet)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('stop').setDescription('Hentikan sesi Sambung Kata di channel ini')
    )
    .addSubcommand((sub) =>
      sub.setName('stats').setDescription('Lihat rekor & papan peringkat Sambung Kata server')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;
    const channelId = interaction.channelId;

    if (sub === 'start') {
      const customWord = interaction.options.getString('kata_awal');
      const res = wordChain.startChain(guildId, channelId, customWord);

      if (!res.success) {
        const active = res.session;
        const lastChar = active.currentWord[active.currentWord.length - 1];
        return interaction.reply({
          embeds: [
            BotEmbed.warning(
              'Sesi Sambung Kata Masih Aktif!',
              `Kata terakhir: **${active.currentWord}** (Combo: **${active.streak}x**)\n` +
              `Silakan lanjutkan dengan kata berawalan huruf **${lastChar}**!`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const embed = new EmbedBuilder()
        .setColor('#6366F1')
        .setTitle('🔗 Permainan Sambung Kata Dimulai!')
        .setDescription(
          `Ayo sambung kata secara bergantian di channel ini!\n\n` +
          `📌 **Kata Pembuka:** \`${res.session.currentWord}\`\n` +
          `➡️ **Huruf Pertama Berikutnya:** **${res.nextLetter}**\n\n` +
          `**Aturan Main:**\n` +
          `• Ketik **1 kata** huruf alfabet (min. 3 huruf) berawalan **${res.nextLetter}**.\n` +
          `• Tidak boleh menjawab 2 kali berturut-turut.\n` +
          `• Kata tidak boleh diulang di ronde yang sama.\n` +
          `• 💰 Hadiah **+15 Koin** per kata valid & **+50 Koin** setiap kelipatan combo 10x!\n` +
          `• _Tips: Awali pesan dengan \`//\` jika ingin mengobrol tanpa ikut menebak._`
        )
        .setFooter({ text: `Dimulai oleh ${interaction.user.username} • Gunakan /wordchain stop untuk berhenti` })
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'stop') {
      const stopped = wordChain.stopChain(channelId);
      if (!stopped) {
        return interaction.reply({
          content: 'ℹ️ Tidak ada sesi Sambung Kata yang sedang berjalan di channel ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const stats = wordChain.getGuildStats(guildId);
      return interaction.reply({
        embeds: [
          BotEmbed.info(
            '🏁 Sesi Sambung Kata Dihentikan',
            `• **Kata Terakhir:** \`${stopped.currentWord}\`\n` +
            `• **Total Combo Ronde Ini:** \`${stopped.streak} kata\`\n` +
            `• **Rekor Tertinggi Server:** \`${stats.bestStreak} kata\``
          ),
        ],
      });
    }

    const stats = wordChain.getGuildStats(guildId);
    const active = wordChain.getSession(channelId);
    const topText = stats.topPlayers.length > 0
      ? stats.topPlayers.map(([uid, cnt], idx) => `${idx + 1}. <@${uid}> — **${cnt} kata**`).join('\n')
      : '_Belum ada pemain tercatat._';

    const embed = new EmbedBuilder()
      .setColor('#10B981')
      .setTitle('🏆 Statistik Sambung Kata Server')
      .addFields(
        { name: '🔥 Rekor Combo Tertinggi', value: `\`${stats.bestStreak}x\``, inline: true },
        { name: '📝 Total Kata Tersambung', value: `\`${stats.totalWords} kata\``, inline: true },
        {
          name: '📍 Status Channel Ini',
          value: active
            ? `🟢 Aktif — Kata: **${active.currentWord}** (Combo **${active.streak}x**)`
            : '⚪ Tidak ada sesi aktif',
          inline: false,
        },
        { name: '👑 Top 5 Penyambung Kata', value: topText, inline: false }
      )
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};

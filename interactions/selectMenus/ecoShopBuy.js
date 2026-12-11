const { EmbedBuilder, MessageFlags } = require('discord.js');
const economyService = require('../../utils/economyService.js');
const config = require('../../config.json');

module.exports = {
  customId: 'eco_shop_buy',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const itemNameOrId = interaction.values[0];

    try {
      const result = await economyService.buyItem(
        interaction.guildId,
        interaction.user.id,
        itemNameOrId
      );

      const item = result.item;
      let extraMessage = '';

      // Jika item memiliki role reward, berikan peran ke anggota
      if (item.roleRewardId) {
        const role = interaction.guild.roles.cache.get(item.roleRewardId);
        if (role) {
          try {
            await interaction.member.roles.add(role);
            extraMessage = `\n✅ Role **${role.name}** telah ditambahkan ke akun Anda!`;
          } catch (err) {
            extraMessage = `\n⚠️ Gagal menambahkan Role otomatis (pastikan hierarki bot berada di atas role).`;
          }
        }
      }

      const embed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('🛍️ Pembelian Berhasil!')
        .setDescription(
          `Selamat! Anda telah berhasil membeli **${item.name}** seharga **${item.price.toLocaleString('id-ID')} Koin**!${extraMessage}\n\n` +
          `💰 **Sisa Saldo Dompet:** ${result.remainingWallet.toLocaleString('id-ID')} Koin.`
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    } catch (err) {
      return interaction.editReply({
        content: `❌ Pembelian gagal: ${err.message}`,
      });
    }
  },
};

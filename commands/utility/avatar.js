const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const botConfig = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Melihat dan mengunduh foto profil avatar atau banner pengguna')
    .addUserOption((opt) =>
      opt
        .setName('target')
        .setDescription('Pengguna yang ingin dilihat avatarnya (biarkan kosong untuk diri sendiri)')
        .setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply();

    const targetUser = interaction.options.getUser('target') || interaction.user;
    const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));

    // Fetch user untuk mendapatkan banner profil jika ada
    const fetchedUser = await targetUser.fetch().catch(() => targetUser);

    const userAvatarUrl = fetchedUser.displayAvatarURL({ dynamic: true, size: 4096 });
    const memberAvatarUrl = member?.avatarURL({ dynamic: true, size: 4096 });
    const bannerUrl = fetchedUser.bannerURL({ dynamic: true, size: 4096 });

    const embed = new EmbedBuilder()
      .setColor(member?.displayHexColor || botConfig.colors.primary)
      .setTitle(`🖼️ Avatar Pengguna: ${fetchedUser.displayName || fetchedUser.username}`)
      .setDescription(
        `• **Username:** \`${fetchedUser.tag}\`\n` +
        `• **ID:** \`${fetchedUser.id}\`\n` +
        (memberAvatarUrl ? `• *Pengguna ini memiliki avatar khusus di server ini.*\n` : '') +
        (bannerUrl ? `• *Banner profil ditemukan!*\n` : '')
      )
      .setImage(memberAvatarUrl || userAvatarUrl)
      .setFooter({
        text: `Diminta oleh ${interaction.user.tag}`,
        iconURL: interaction.user.displayAvatarURL({ dynamic: true }),
      })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel('Unduh PNG')
        .setStyle(ButtonStyle.Link)
        .setURL(fetchedUser.displayAvatarURL({ extension: 'png', size: 4096 })),
      new ButtonBuilder()
        .setLabel('Unduh JPG')
        .setStyle(ButtonStyle.Link)
        .setURL(fetchedUser.displayAvatarURL({ extension: 'jpg', size: 4096 })),
      new ButtonBuilder()
        .setLabel('Unduh WEBP')
        .setStyle(ButtonStyle.Link)
        .setURL(fetchedUser.displayAvatarURL({ extension: 'webp', size: 4096 }))
    );

    if (bannerUrl) {
      row.addComponents(
        new ButtonBuilder()
          .setLabel('Lihat Banner')
          .setStyle(ButtonStyle.Link)
          .setURL(bannerUrl)
      );
    }

    return interaction.editReply({ embeds: [embed], components: [row] });
  },
};

const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const world = require('../../utils/entertainment/worldEngine.js');
const { formatCoins } = require('../../utils/gameManager.js');

module.exports = {
  customId: [
    'world_pet_open',
    'world_pet_adopt',
    'world_pet_act',
    'world_fish_open',
    'world_fish_act',
    'world_boss_spawn',
    'world_boss_hit',
    'world_quests_open',
  ],

  async execute(interaction) {
    const [baseId, p1, p2] = interaction.customId.split('|');

    // 1. Open Daily Quests from Fun Hub
    if (baseId === 'world_quests_open') {
      const { buildQuestsPanel } = require('../../utils/questDashboard.js');
      const panel = buildQuestsPanel(interaction.guild, interaction.user, interaction.member);
      return interaction.reply({
        embeds: [panel.embed],
        components: panel.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Pet Companion
    if (baseId === 'world_pet_open') {
      return interaction.reply(world.buildPetPayload(interaction.guildId, interaction.user));
    }

    if (baseId === 'world_pet_adopt') {
      if (p2 && p2 !== interaction.user.id) {
        return interaction.reply({ content: '❌ Gunakan `/fun pet` untuk mengadopsi pet milikmu sendiri!', flags: MessageFlags.Ephemeral });
      }
      const res = world.adoptPet(interaction.guildId, interaction.user.id, p1);
      if (!res.ok) return interaction.reply({ content: `❌ ${res.error}`, flags: MessageFlags.Ephemeral });
      return interaction.update(
        world.buildPetPayload(
          interaction.guildId,
          interaction.user,
          `🎉 Selamat! Kamu berhasil mengadopsi **${res.pet.name}**! Rawat dan ajak berpetualang untuk menaikkan levelnya.`
        )
      );
    }

    if (baseId === 'world_pet_act') {
      if (p2 && p2 !== interaction.user.id) {
        return interaction.reply({ content: '❌ Ini pet milik member lain! Buka pet-mu lewat `/fun pet`.', flags: MessageFlags.Ephemeral });
      }

      if (p1 === 'rename') {
        const modal = new ModalBuilder()
          .setCustomId('world_pet_rename_modal')
          .setTitle('✏️ Ganti Nama Companion Pet');
        const input = new TextInputBuilder()
          .setCustomId('pet_new_name')
          .setLabel('Nama Baru untuk Pet-mu (2-20 huruf)')
          .setStyle(TextInputStyle.Short)
          .setMinLength(2)
          .setMaxLength(20)
          .setRequired(true);
        modal.addComponents(new ActionRowBuilder().addComponents(input));
        return interaction.showModal(modal);
      }

      let res;
      if (p1 === 'feed') res = world.feedPet(interaction.guildId, interaction.user.id);
      else if (p1 === 'play') res = world.playPet(interaction.guildId, interaction.user.id);
      else if (p1 === 'rest') res = world.restPet(interaction.guildId, interaction.user.id);
      else if (p1 === 'adv') res = world.adventurePet(interaction.guildId, interaction.user.id);

      if (!res?.ok) {
        return interaction.reply({ content: `❌ ${res?.error || 'Aksi gagal.'}`, flags: MessageFlags.Ephemeral });
      }
      return interaction.update(world.buildPetPayload(interaction.guildId, interaction.user, res.message));
    }

    // 3. Mancing Mania
    if (baseId === 'world_fish_open') {
      const res = world.castFishingRod(interaction.guildId, interaction.user);
      if (!res.ok) return interaction.reply({ content: res.error, flags: MessageFlags.Ephemeral });
      return interaction.reply(res.payload);
    }

    if (baseId === 'world_fish_act') {
      if (p2 && p2 !== interaction.user.id) {
        return interaction.reply({ content: '❌ Gunakan `/fun mancing` untuk melempar kail milikmu sendiri!', flags: MessageFlags.Ephemeral });
      }

      if (p1 === 'cast') {
        const res = world.castFishingRod(interaction.guildId, interaction.user);
        if (!res.ok) return interaction.reply({ content: res.error, flags: MessageFlags.Ephemeral });
        return interaction.update(res.payload);
      }

      if (p1 === 'sell') {
        const res = world.sellAllFish(interaction.guildId, interaction.user.id);
        if (!res.ok) return interaction.reply({ content: `❌ ${res.error}`, flags: MessageFlags.Ephemeral });
        return interaction.reply({
          content: `💰 Berhasil menjual **${res.count} ekor ikan** dengan total pendapatan **+${formatCoins(res.total)}**!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (p1 === 'bag') {
        return interaction.reply({
          embeds: [world.buildAquariumEmbed(interaction.guildId, interaction.user)],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (p1 === 'upgrade') {
        const res = world.upgradeRod(interaction.guildId, interaction.user.id);
        if (!res.ok) return interaction.reply({ content: `❌ ${res.error}`, flags: MessageFlags.Ephemeral });
        return interaction.reply({
          content: `⬆️ **Upgrade Berhasil!** Kamu kini menggunakan **${res.rod.name}** *(Luck +${res.rod.luckBoost}%)*! Peluang ikan Legendary & Mythic meningkat drastis!`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // 4. Co-Op World Boss Raid
    if (baseId === 'world_boss_spawn') {
      const boss = world.spawnBoss(interaction.guildId);
      return interaction.reply(world.buildBossPayload(boss));
    }

    if (baseId === 'world_boss_hit') {
      const boss = world.getBoss(p2);
      if (!boss) {
        return interaction.reply({
          content: '⏳ Raid World Boss ini sudah selesai atau kedaluwarsa. Spawn baru dengan `/fun boss`!',
          flags: MessageFlags.Ephemeral,
        });
      }
      const res = world.attackBoss(boss, interaction.user, p1 || 'normal');
      if (!res.ok) return interaction.reply({ content: res.error, flags: MessageFlags.Ephemeral });
      return interaction.update(world.buildBossPayload(boss));
    }
  },
};

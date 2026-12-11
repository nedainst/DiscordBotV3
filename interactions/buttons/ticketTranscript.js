const { AttachmentBuilder } = require('discord.js');
const { getTicket } = require('../../utils/ticketManager.js');
const { generateHtmlTranscript } = require('../../utils/ticketTranscriptGenerator.js');

module.exports = {
  customId: 'btn_ticket_transcript',

  async execute(interaction) {
    await interaction.deferReply();

    const ticket = getTicket(interaction.channelId);

    try {
      const res = await generateHtmlTranscript(interaction.channel, ticket || {});
      const buffer = Buffer.from(res.html, 'utf-8');
      const attachment = new AttachmentBuilder(buffer, { name: res.filename });

      let msg = `💾 **Transkrip HTML Tiket Berhasil Dibuat!**\n`;
      if (res.webUrl) {
        msg += `🌐 **Akses Web Langsung:** [Buka Transkrip di Web Browser](${res.webUrl})\n`;
      }
      msg += `📁 Anda juga dapat mengunduh berkas HTML di bawah dan membukanya di browser Anda:`;

      return interaction.editReply({
        content: msg,
        files: [attachment],
      });
    } catch (err) {
      console.error('[TICKET TRANSCRIPT ERROR]', err);
      return interaction.editReply({
        content: `❌ Gagal membuat transkrip HTML: ${err.message}`,
      });
    }
  },
};

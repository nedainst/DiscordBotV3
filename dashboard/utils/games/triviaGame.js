const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { formatCoins, recordGame } = require('../gameManager.js');

const TRIVIA_QUESTIONS = [
  // Game & Esports
  {
    category: '🎮 Game & Esports',
    question: 'Siapakah karakter utama tukang ledeng legendaris dari waralaba game Nintendo?',
    options: ['Sonic', 'Mario', 'Crash Bandicoot', 'Link'],
    correct: 1,
    explanation: 'Mario pertama kali muncul di game Donkey Kong (1981) dengan julukan Jumpman sebelum dinamai Mario.',
    reward: 100,
  },
  {
    category: '🎮 Game & Esports',
    question: 'Apa nama map salju populer di game Mobile Legends / game MOBA?',
    options: ['Erangel', 'Summoner Rift', 'Land of Dawn', 'Miramar'],
    correct: 2,
    explanation: 'Land of Dawn adalah benua utama tempat seluruh hero Mobile Legends: Bang Bang bertarung.',
    reward: 100,
  },
  {
    category: '🎮 Game & Esports',
    question: 'Karakter agen Valorant asal Indonesia yang memiliki kekuatan air (water-based) adalah...',
    options: ['Gekko', 'Harbor', 'Neon', 'Yoru'],
    correct: 1,
    explanation: 'Harbor (Varun Batra) adalah agen Controller Valorant yang berasal dari pesisir India (namun sering dikaitkan mitologi air).',
    reward: 100,
  },
  {
    category: '🎮 Game & Esports',
    question: 'Dalam game Minecraft, material apa yang paling kuat untuk membuat armor dan perkakas setelah update 1.16?',
    options: ['Diamond', 'Netherite', 'Obsidian', 'Emerald'],
    correct: 1,
    explanation: 'Netherite dibuat dengan menggabungkan Diamond Armor dengan Netherite Ingot dan tahan api/lava.',
    reward: 100,
  },

  // Sains & Teknologi
  {
    category: '🔬 Sains & Teknologi',
    question: 'Bahasa pemrograman apa yang awalnya diciptakan dalam waktu hanya 10 hari oleh Brendan Eich pada tahun 1995?',
    options: ['Python', 'Java', 'JavaScript', 'C++'],
    correct: 2,
    explanation: 'JavaScript diciptakan dalam 10 hari untuk browser Netscape Navigator pada Mei 1995.',
    reward: 100,
  },
  {
    category: '🔬 Sains & Teknologi',
    question: 'Planet terdekat dari Matahari di tata surya kita adalah...',
    options: ['Venus', 'Merkurius', 'Mars', 'Bumi'],
    correct: 1,
    explanation: 'Merkurius adalah planet terdekat dari Matahari dengan jarak rata-rata sekitar 57,9 juta km.',
    reward: 100,
  },
  {
    category: '🔬 Sains & Teknologi',
    question: 'Apa nama partikel subatomik yang bermuatan negatif?',
    options: ['Proton', 'Neutron', 'Elektron', 'Foton'],
    correct: 2,
    explanation: 'Elektron bermuatan negatif (-1) dan mengorbit inti atom yang terdiri dari proton dan neutron.',
    reward: 100,
  },

  // Anime & Pop Culture
  {
    category: '🎬 Anime & Pop Culture',
    question: 'Di anime One Piece, apa nama Buah Iblis asli yang dimakan oleh Monkey D. Luffy?',
    options: ['Gomu Gomu no Mi', 'Hito Hito no Mi, Model: Nika', 'Mera Mera no Mi', 'Ope Ope no Mi'],
    correct: 1,
    explanation: 'Nama aslinya adalah Hito Hito no Mi, Model: Nika (Mythical Zoan Sun God), disamarkan oleh World Government sebagai Gomu Gomu no Mi.',
    reward: 100,
  },
  {
    category: '🎬 Anime & Pop Culture',
    question: 'Siapakah karakter utama dalam serial anime "Attack on Titan" (Shingeki no Kyojin)?',
    options: ['Levi Ackerman', 'Armin Arlert', 'Eren Yeager', 'Erwin Smith'],
    correct: 2,
    explanation: 'Eren Yeager adalah tokoh utama yang memiliki Attack Titan dan Founding Titan.',
    reward: 100,
  },

  // Pengetahuan Umum
  {
    category: '🌍 Pengetahuan Umum',
    question: 'Gunung tertinggi di dunia di atas permukaan laut adalah...',
    options: ['Gunung Fuji', 'Gunung Everest', 'Gunung Kilimanjaro', 'Gunung K2'],
    correct: 1,
    explanation: 'Gunung Everest memiliki ketinggian 8.848 meter di atas permukaan laut di pegunungan Himalaya.',
    reward: 100,
  },
  {
    category: '🌍 Pengetahuan Umum',
    question: 'Mata uang resmi negara Jepang adalah...',
    options: ['Won', 'Yuan', 'Yen', 'Ringgit'],
    correct: 2,
    explanation: 'Yen (JPY / ¥) adalah mata uang resmi yang digunakan di Jepang.',
    reward: 100,
  },
];

const activeTriviaGames = new Map();

function createTriviaSession(guildId, userId, category = null) {
  const gameId = `trivia_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  let pool = TRIVIA_QUESTIONS;
  if (category) {
    const filtered = pool.filter((q) => q.category.toLowerCase().includes(category.toLowerCase()));
    if (filtered.length > 0) pool = filtered;
  }

  const question = pool[Math.floor(Math.random() * pool.length)];

  const session = {
    id: gameId,
    guildId,
    userId,
    question,
    status: 'waiting', // 'waiting', 'answered', 'timeout'
    userChoice: null,
    createdAt: Date.now(),
  };

  activeTriviaGames.set(gameId, session);
  setTimeout(() => activeTriviaGames.delete(gameId), 5 * 60 * 1000);

  return session;
}

function getTriviaSession(gameId) {
  return activeTriviaGames.get(gameId) || null;
}

function answerTrivia(session, choiceIndex) {
  session.status = 'answered';
  session.userChoice = choiceIndex;

  const isCorrect = choiceIndex === session.question.correct;
  const reward = isCorrect ? session.question.reward : 0;

  recordGame(
    session.guildId,
    session.userId,
    'trivia',
    isCorrect ? 'win' : 'loss',
    reward
  );

  return {
    isCorrect,
    reward,
    explanation: session.question.explanation,
  };
}

function buildTriviaEmbed(session, answerResult = null) {
  const q = session.question;
  const embed = new EmbedBuilder();

  if (!answerResult) {
    embed
      .setColor('#8B5CF6')
      .setTitle(`🧠 Kuis Trivia Komunitas — ${q.category}`)
      .setDescription(
        `Peserta: <@${session.userId}>\n\n` +
        `**Pertanyaan:**\n` +
        `### ${q.question}\n\n` +
        `**Pilihan Jawaban:**\n` +
        `🇦 **A.** ${q.options[0]}\n` +
        `🇧 **B.** ${q.options[1]}\n` +
        `🇨 **C.** ${q.options[2]}\n` +
        `🇩 **D.** ${q.options[3]}\n\n` +
        `> 💰 **Hadiah Jawaban Benar:** ${formatCoins(q.reward)}\n` +
        `*Klik tombol A, B, C, atau D di bawah untuk menjawab!*`
      )
      .setFooter({ text: 'Waktu menjawab: 60 detik' });
  } else {
    const isCorrect = answerResult.isCorrect;
    embed
      .setColor(isCorrect ? '#10B981' : '#EF4444')
      .setTitle(isCorrect ? '🎉 Jawaban Anda BENAR!' : '❌ Jawaban Anda SALAH!')
      .setDescription(
        `Peserta: <@${session.userId}>\n\n` +
        `**Pertanyaan:**\n` +
        `### ${q.question}\n\n` +
        `✅ **Jawaban Benar:** **${String.fromCharCode(65 + q.correct)}.** ${q.options[q.correct]}\n` +
        `👤 **Pilihan Anda:** **${String.fromCharCode(65 + session.userChoice)}.** ${q.options[session.userChoice]}\n\n` +
        `📖 **Penjelasan:**\n> ${q.explanation}\n\n` +
        `💰 **Hasil:** ${isCorrect ? `+${formatCoins(answerResult.reward)}` : '0 Koin'}`
      )
      .setFooter({ text: 'Terima kasih telah berpartisipasi dalam kuis!' })
      .setTimestamp();
  }

  return embed;
}

function buildTriviaComponents(session, answerResult = null) {
  const row = new ActionRowBuilder();
  const letters = ['A', 'B', 'C', 'D'];
  const emojis = ['🇦', '🇧', '🇨', '🇩'];

  for (let i = 0; i < 4; i++) {
    const btn = new ButtonBuilder()
      .setCustomId(`trivia_ans|${session.id}|${i}`)
      .setLabel(`Pilihan ${letters[i]}`)
      .setEmoji(emojis[i]);

    if (!answerResult) {
      btn.setStyle(ButtonStyle.Primary);
    } else {
      btn.setDisabled(true);
      if (i === session.question.correct) {
        btn.setStyle(ButtonStyle.Success);
      } else if (i === session.userChoice && !answerResult.isCorrect) {
        btn.setStyle(ButtonStyle.Danger);
      } else {
        btn.setStyle(ButtonStyle.Secondary);
      }
    }
    row.addComponents(btn);
  }

  const rows = [row];

  if (answerResult) {
    const againRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('trivia_again')
        .setLabel('Soal Berikutnya')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🔄')
    );
    rows.push(againRow);
  }

  return rows;
}

module.exports = {
  createTriviaSession,
  getTriviaSession,
  answerTrivia,
  buildTriviaEmbed,
  buildTriviaComponents,
  TRIVIA_QUESTIONS,
};


require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { Telegraf, Markup, session } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN;
const USERS_FILE = path.join(__dirname, 'users.json');

if (!BOT_TOKEN) {
  console.error('❌ BOT_TOKEN topilmadi! .env faylini tekshiring.');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

bot.use(session({
  defaultSession: () => ({})
}));

// FOYDALANUVCHILAR
function loadUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];

    const data = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Users fayl xatosi:', error.message);
    return [];
  }
}

function saveUser(user) {
  const users = loadUsers();
  const index = users.findIndex(item => item.id === user.id);

  if (index !== -1) {
    users[index] = user;
  } else {
    users.push(user);
  }

  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

// ASOSIY MENYU
const mainMenu = Markup.keyboard([
  ['🏠 Xonadon tanlash', "💰 To'lov kalkulyatori"],
  ['📅 Korishish gaplashish uy haqida', '🏗 Topshirilgan obyektlar'],
  ['📞 Menejer bilan aloqa', '📝 Ariza qoldirish'],
  ['ℹ️ Bosh sahifa']
]).resize();

const phoneMenu = Markup.keyboard([
  [Markup.button.contactRequest('📱 Telefon raqamni yuborish')]
]).resize();

// ISM SO'RASH
function askName(ctx, mode) {
  ctx.session.step = 'name';
  ctx.session.registrationMode = mode;
  return ctx.reply('👤 Ism va familiyangizni yozing:');
}

// XONADON TANLASH
bot.hears('🏠 Xonadon tanlash', async (ctx) => {
  return ctx.reply(
    'Qaysi loyiha qiziqtiradi?',
    Markup.inlineKeyboard([
      [Markup.button.callback('Star House Residence', 'proj_residence')],
      [Markup.button.callback('Star House Park', 'proj_park')]
    ])
  );
});

// LOYIHA TANLASH
bot.action(/proj_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();
  ctx.session.project = ctx.match[1];

  return ctx.reply(
    'Necha xonali xonadon kerak?',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('1 xonali', 'rooms_1'),
        Markup.button.callback('2 xonali', 'rooms_2')
      ],
      [
        Markup.button.callback('3 xonali', 'rooms_3'),
        Markup.button.callback('4+ xonali', 'rooms_4')
      ]
    ])
  );
});

// XONA TANLASH
bot.action(/rooms_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();
  ctx.session.rooms = ctx.match[1];

  return ctx.reply(
    `🏠 Loyiha: ${ctx.session.project}\nXonalar: ${ctx.session.rooms}\n\nKeyingi amalni tanlang:`,
    Markup.inlineKeyboard([
      [Markup.button.callback('💰 To‘lovni hisoblash', 'calc')],
      [Markup.button.callback('📝 Ariza qoldirish', 'lead')]
    ])
  );
});

// KALKULYATOR
bot.hears("💰 To'lov kalkulyatori", (ctx) => {
  ctx.session.step = 'calc';
  return ctx.reply('Uy narxini kiriting (faqat raqam bilan):');
});

bot.action('calc', async (ctx) => {
  await ctx.answerCbQuery();
  ctx.session.step = 'calc';
  return ctx.reply('Uy narxini kiriting (faqat raqam bilan):');
});

// KO'RIK BELGILASH
bot.hears('📅 Korishish gaplashish uy haqida', (ctx) => {
  return ctx.reply(
    'Qaysi sana qulay?',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('Bugun', 'date_today'),
        Markup.button.callback('Ertaga', 'date_tomorrow')
      ]
    ])
  );
});

bot.action(/date_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();

  ctx.session.visitDate =
    ctx.match[1] === 'today' ? 'Bugun' : 'Ertaga';

  return ctx.reply(
    'Ko‘rik vaqtini tanlang:',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('10:00', 'time_10'),
        Markup.button.callback('15:00', 'time_15')
      ]
    ])
  );
});

bot.action(/time_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();

  const time = ctx.match[1] + ':00';
  const date = ctx.session.visitDate || 'Sana belgilanmagan';

  return ctx.reply(
    `✅ Ko‘rik so‘rovingiz qabul qilindi!\n📅 Sana: ${date}\n🕒 Vaqt: ${time}`,
    mainMenu
  );
});

// TOPSHIRILGAN OBYEKTLAR
bot.hears('🏗 Topshirilgan obyektlar', (ctx) => {
  return ctx.reply(
    '🏗 Bizning topshirilgan obyektlar:\n\nStar House City\nStar House Comfort\nStar House Residence.',
    mainMenu
  );
});

// MENEJER BILAN ALOQA
bot.hears('📞 Menejer bilan aloqa', (ctx) => {
  return ctx.reply(
    '📞 Menejer bilan bog‘lanish:\n\n+998 88 459 77 77\n+998 97 956 00 00',
    mainMenu
  );
});

// BOSH SAHIFA
bot.hears('ℹ️ Bosh sahifa', (ctx) => {
  ctx.session.step = null;
  return ctx.reply('Asosiy menyudasiz. 🏠', mainMenu);
});

// ARIZA
bot.hears('📝 Ariza qoldirish', (ctx) => {
  return askName(ctx, 'ariza');
});

bot.action('lead', async (ctx) => {
  await ctx.answerCbQuery();
  return askName(ctx, 'ariza');
});

// START
bot.start((ctx) => {
  const existing = loadUsers().find(
    user => user.id === ctx.from.id
  );

  if (existing) {
    ctx.session.step = null;

    return ctx.reply(
      `Assalomu alaykum, ${existing.name}! 🏠\nStar House Residence botiga xush kelibsiz!`,
      mainMenu
    );
  }

  return askName(ctx, 'registration');
});

// RO'YXATDAN O'TKAZISH
async function finishRegistration(ctx, phone) {
  const oldUser = loadUsers().find(
    user => user.id === ctx.from.id
  );

  const user = {
    id: ctx.from.id,
    name: ctx.session.userName,
    phone,
    username: ctx.from.username || "Username yo'q",
    date: oldUser
      ? oldUser.date
      : new Date().toLocaleString('uz-UZ')
  };

  try {
    saveUser(user);
  } catch (error) {
    console.error('Saqlash xatosi:', error.message);
    return ctx.reply('❌ Ma’lumotni saqlashda xatolik!');
  }

  ctx.session.step = null;
  ctx.session.registrationMode = null;

  return ctx.reply(
    `✅ Ma’lumotlaringiz saqlandi!\n\n👤 Ism: ${user.name}\n📞 Telefon: ${user.phone}\n\nStar House Residence botiga xush kelibsiz!`,
    mainMenu
  );
}

// TELEFON KONTAKTI
bot.on('contact', async (ctx) => {
  if (ctx.session.step !== 'phone') return;

  const contact = ctx.message.contact;

  if (contact.user_id && contact.user_id !== ctx.from.id) {
    return ctx.reply(
      '❌ Iltimos, o‘zingizning telefon raqamingizni yuboring.',
      phoneMenu
    );
  }

  return finishRegistration(ctx, contact.phone_number);
});

// MATNLI XABARLAR
bot.on('text', async (ctx) => {
  const message = ctx.message.text.trim();

  if (message.startsWith('/')) return;

  // ISM
  if (ctx.session.step === 'name') {
    if (message.length < 2 || message.length > 60) {
      return ctx.reply('❌ Ismingizni to‘g‘ri kiriting.');
    }

    ctx.session.userName = message;
    ctx.session.step = 'phone';

    return ctx.reply(
      '📞 Telefon raqamingizni yozing yoki pastdagi tugmani bosing.\n\nMasalan: +998901234567',
      phoneMenu
    );
  }

  // TELEFON
  if (ctx.session.step === 'phone') {
    const phone = message.replace(/[^\d+]/g, '');

    if (!/^\+?\d{9,15}$/.test(phone)) {
      return ctx.reply(
        '❌ Telefon raqami noto‘g‘ri!\nMasalan: +998901234567',
        phoneMenu
      );
    }

    return finishRegistration(ctx, phone);
  }

  // KALKULYATOR
  if (ctx.session.step === 'calc') {
    if (!/^\d+$/.test(message)) {
      return ctx.reply('Uy narxini faqat raqam bilan kiriting.');
    }

    const price = Number(message);

    if (!Number.isSafeInteger(price) || price <= 0) {
      return ctx.reply('❌ Narx noto‘g‘ri kiritildi.');
    }

    const advance = Math.round(price * 0.3);
    const monthly = Math.round((price - advance) / 36);

    ctx.session.step = null;

    return ctx.reply(
      `💰 Hisob-kitob (36 oyga):\n\nBoshlang‘ich to‘lov (30%): ${advance.toLocaleString('ru-RU')} so‘m\nOylik to‘lov: ${monthly.toLocaleString('ru-RU')} so‘m`,
      mainMenu
    );
  }
});

// ADMIN: MIJOZLAR RO'YXATI
bot.command('users', async (ctx) => {
  const users = loadUsers();

  if (users.length === 0) {
    return ctx.reply('Hozircha mijozlar yo‘q.');
  }

  await ctx.reply(`👥 Jami mijozlar: ${users.length}`);

  for (let i = 0; i < users.length; i++) {
    const user = users[i];

    await ctx.reply(
      `${i + 1}. 👤 ${user.name}\n📞 ${user.phone}\n🆔 ${user.id}\n📅 ${user.date}`
    );
  }
});

// XATOLIKLAR
bot.catch((error) => {
  console.error('❌ Bot xatosi:', error);
});

// BOTNI ISHGA TUSHIRISH
bot.launch()
  .then(() => {
    console.log('✅ Star House Residence bot ishga tushdi!');
  })
  .catch((error) => {
    console.error('Botni ishga tushirish xatosi:', error.message);
    process.exit(1);
  });

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

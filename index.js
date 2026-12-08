
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { Telegraf, Markup, session } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN;

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN .env faylida topilmadi!');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);
const USERS_FILE = path.join(__dirname, 'users.json');

bot.use(session({
  defaultSession: () => ({})
}));

// =====================
// MIJOZLAR BAZASI
// =====================

function getUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];

    const data = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Users xatosi:', error.message);
    return [];
  }
}

function saveUser(user) {
  const users = getUsers();
  const index = users.findIndex(u => u.id === user.id);

  if (index >= 0) {
    users[index] = { ...users[index], ...user };
  } else {
    users.push(user);
  }

  fs.writeFileSync(
    USERS_FILE,
    JSON.stringify(users, null, 2),
    'utf8'
  );
}

function updateUser(id, data) {
  const users = getUsers();
  const index = users.findIndex(u => u.id === id);

  if (index >= 0) {
    users[index] = { ...users[index], ...data };
  } else {
    users.push({
      id,
      name: 'Ko‘rik uchun yozilgan mijoz',
      phone: '',
      rooms: '',
      username: '',
      date: new Date().toLocaleString('uz-UZ'),
      ...data
    });
  }

  fs.writeFileSync(
    USERS_FILE,
    JSON.stringify(users, null, 2),
    'utf8'
  );
}

// =====================
// MENYU
// =====================

const mainMenu = Markup.keyboard([
  ['🏠 Xonadon tanlash'],
  ['📅 Ko‘rik belgilash'],
  ['📞 Menejer bilan aloqa'],
  ['ℹ️ Bosh sahifa']
]).resize();

const phoneMenu = Markup.keyboard([
  [Markup.button.contactRequest('📱 Telefon raqamni yuborish')]
]).resize();

// =====================
// START
// =====================

bot.start(async ctx => {
  ctx.session.step = null;

  const user = getUsers().find(u => u.id === ctx.from.id);

  if (user) {
    return ctx.reply(
      `Assalomu alaykum, ${user.name}! 👋

Star House botiga xush kelibsiz! 🏠

Sizga qanday uy kerak?`,
      Markup.inlineKeyboard([
        [
          Markup.button.callback('1 xonali', 'rooms_1'),
          Markup.button.callback('2 xonali', 'rooms_2')
        ],
        [
          Markup.button.callback('3 xonali', 'rooms_3')
        ]
      ])
    );
  }

  return ctx.reply(
    `Assalomu alaykum! 👋

Star House botiga xush kelibsiz! 🏠

Sizga qanday uy kerak?`,
    Markup.inlineKeyboard([
      [
        Markup.button.callback('1 xonali', 'rooms_1'),
        Markup.button.callback('2 xonali', 'rooms_2')
      ],
      [
        Markup.button.callback('3 xonali', 'rooms_3')
      ]
    ])
  );
});

// =====================
// XONADON TANLASH
// =====================

bot.hears('🏠 Xonadon tanlash', ctx => {
  ctx.session.step = null;

  return ctx.reply(
    '🏠 Sizga necha xonali uy kerak?',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('1 xonali', 'rooms_1'),
        Markup.button.callback('2 xonali', 'rooms_2')
      ],
      [
        Markup.button.callback('3 xonali', 'rooms_3')
      ]
    ])
  );
});

bot.action(/^rooms_(1|2|3)$/, async ctx => {
  await ctx.answerCbQuery();

  ctx.session.rooms = ctx.match[1] + ' xonali';
  ctx.session.step = 'name';

  return ctx.reply(
    `✅ Tanlangan uy: ${ctx.session.rooms}

👤 Ism va familiyangizni kiriting:`
  );
});

// =====================
// TELEFON VA ISM
// =====================

bot.on('contact', async ctx => {
  if (ctx.session.step !== 'phone') return;

  const contact = ctx.message.contact;

  if (contact.user_id && contact.user_id !== ctx.from.id) {
    return ctx.reply(
      '❌ Iltimos, o‘zingizning raqamingizni yuboring.',
      phoneMenu
    );
  }

  return finishRegistration(ctx, contact.phone_number);
});

async function finishRegistration(ctx, phone) {
  const user = {
    id: ctx.from.id,
    name: ctx.session.userName,
    phone,
    rooms: ctx.session.rooms || '',
    username: ctx.from.username || 'Yo‘q',
    date: new Date().toLocaleString('uz-UZ')
  };

  try {
    saveUser(user);
  } catch (error) {
    console.error(error.message);
    return ctx.reply('❌ Ma’lumotni saqlashda xatolik!');
  }

  ctx.session.step = null;

  return ctx.reply(
    `✅ Ma’lumotlaringiz saqlandi!

👤 Ism: ${user.name}
📞 Telefon: ${user.phone}
🏠 Xonadon: ${user.rooms}

Tez orada menejerimiz siz bilan bog‘lanadi!`,
    mainMenu
  );
}

// =====================
// KO‘RIK BELGILASH
// =====================

bot.hears('📅 Ko‘rik belgilash', ctx => {
  return ctx.reply(
    '📅 Qaysi sana sizga qulay?',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('Bugun', 'date_today'),
        Markup.button.callback('Ertaga', 'date_tomorrow')
      ]
    ])
  );
});

bot.action(/^date_(today|tomorrow)$/, async ctx => {
  await ctx.answerCbQuery();

  ctx.session.visitDate =
    ctx.match[1] === 'today' ? 'Bugun' : 'Ertaga';

  return ctx.reply(
    '🕒 Ko‘rik vaqtini tanlang:',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('10:00', 'time_10'),
        Markup.button.callback('12:00', 'time_12')
      ],
      [
        Markup.button.callback('15:00', 'time_15'),
        Markup.button.callback('17:00', 'time_17')
      ]
    ])
  );
});

bot.action(/^time_(10|12|15|17)$/, async ctx => {
  await ctx.answerCbQuery();

  const date = ctx.session.visitDate || 'Belgilanmagan';
  const time = ctx.match[1] + ':00';

  const user = getUsers().find(u => u.id === ctx.from.id);

  updateUser(ctx.from.id, {
    visitDate: date,
    visitTime: time,
    name: user?.name || ctx.from.first_name,
    phone: user?.phone || '',
    rooms: user?.rooms || '',
    username: ctx.from.username || 'Yo‘q'
  });

  ctx.session.visitDate = null;

  return ctx.reply(
    `✅ Ko‘rik uchun so‘rovingiz qabul qilindi!

📅 Sana: ${date}
🕒 Vaqt: ${time}

Ma’lumotlaringiz saqlandi!`,
    mainMenu
  );
});

// =====================
// MENEJER BILAN ALOQA
// =====================

bot.hears('📞 Menejer bilan aloqa', ctx => {
  return ctx.reply(
    `📞 MENEJER BILAN ALOQA

☎️ +998 88 459 77 77
☎️ +998 97 956 00 00`,
    mainMenu
  );
});

// =====================
// BOSH SAHIFA
// =====================

bot.hears('ℹ️ Bosh sahifa', ctx => {
  ctx.session.step = null;

  return ctx.reply(
    '🏠 Siz asosiy menyudasiz!',
    mainMenu
  );
});

// =====================
// MATNLARNI QABUL QILISH
// =====================

bot.on('text', async ctx => {
  const text = ctx.message.text.trim();

  if (text.startsWith('/')) return;

  if (ctx.session.step === 'name') {
    if (text.length < 2 || text.length > 60) {
      return ctx.reply('❌ Ism va familiyangizni to‘g‘ri kiriting.');
    }

    ctx.session.userName = text;
    ctx.session.step = 'phone';

    return ctx.reply(
      `📱 Telefon raqamingizni kiriting.

Masalan: +998901234567

Yoki pastdagi tugmani bosing:`,
      phoneMenu
    );
  }

  if (ctx.session.step === 'phone') {
    const phone = text.replace(/[^\d+]/g, '');

    if (!/^\+?\d{9,15}$/.test(phone)) {
      return ctx.reply(
        '❌ Telefon raqami noto‘g‘ri!',
        phoneMenu
      );
    }

    return finishRegistration(ctx, phone);
  }
});

// =====================
// ADMIN: MIJOZLAR
// =====================

bot.command('users', async ctx => {
  const users = getUsers();

  if (!users.length) {
    return ctx.reply('Hozircha mijozlar yo‘q.');
  }

  await ctx.reply(`👥 Jami mijozlar: ${users.length}`);

  for (let i = 0; i < users.length; i++) {
    const u = users[i];

    await ctx.reply(
      `${i + 1}. 👤 ${u.name}
📞 Telefon: ${u.phone || 'Yo‘q'}
🏠 Xonadon: ${u.rooms || 'Tanlanmagan'}
📅 Ko‘rik sanasi: ${u.visitDate || 'Belgilanmagan'}
🕒 Ko‘rik vaqti: ${u.visitTime || 'Belgilanmagan'}
🆔 ID: ${u.id}
📅 Ro‘yxatdan o‘tgan: ${u.date || 'Yo‘q'}`
    );
  }
});

// =====================
// XATOLIKLAR
// =====================

bot.catch(error => {
  console.error('BOT XATOSI:', error);
});

// =====================
// ISHGA TUSHIRISH
// =====================

bot.launch()
  .then(() => console.log('✅ Star House bot ishga tushdi!'))
  .catch(error => {
    console.error('BOT XATOSI:', error.message);
    process.exit(1);
  });

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));


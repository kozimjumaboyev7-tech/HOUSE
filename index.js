
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { Telegraf, Markup, session } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN;
const USERS_FILE = path.join(__dirname, 'users.json');
const WELCOME_IMAGE = path.join(__dirname, 'welcome.jpg');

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
    console.error('Users xatosi:', error.message);
    return [];
  }
}

// MA'LUMOTNI SAQLASH VA YANGILASH
function saveUser(user) {
  const users = loadUsers();

  const index = users.findIndex(item => item.id === user.id);

  if (index !== -1) {
    users[index] = {
      ...users[index],
      ...user
    };
  } else {
    users.push(user);
  }

  fs.writeFileSync(
    USERS_FILE,
    JSON.stringify(users, null, 2),
    'utf8'
  );
}

// FOYDALANUVCHI MA'LUMOTINI OLISH
function getUser(id) {
  return loadUsers().find(user => user.id === id) || {};
}

// ASOSIY MENYU
const mainMenu = Markup.keyboard([
  ['🏠 Xonadon tanlash'],
  ['📅 Ko‘rik belgilash', '🏗 Topshirilgan obyektlar'],
  ['📞 Operator bilan aloqa', '📝 Ariza qoldirish'],
  ['ℹ️ Bosh sahifa']
]).resize();

// TELEFON TUGMASI
const phoneMenu = Markup.keyboard([
  [
    Markup.button.contactRequest('📱 Telefon raqamni yuborish')
  ]
]).resize();

// XUSH KELIBSIZ
async function welcome(ctx) {
  const caption =
    'Assalomu alaykum! 👋\n\n' +
    'Star House Residence botiga xush kelibsiz!\n\n' +
    'Orzuingizdagi xonadon bir qadam yaqin.\n' +
    'Biz sizga mos taklifni topishda yordam beramiz.';

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback('Boshlash 🚀', 'start_menu')
    ]
  ]);

  if (fs.existsSync(WELCOME_IMAGE)) {
    return ctx.replyWithPhoto(
      { source: fs.createReadStream(WELCOME_IMAGE) },
      { caption, ...keyboard }
    );
  }

  return ctx.reply(caption, keyboard);
}

// START
bot.start(async (ctx) => {
  ctx.session.step = null;
  ctx.session.userName = null;

  return welcome(ctx);
});

// BOSHLASH
bot.action('start_menu', async (ctx) => {
  await ctx.answerCbQuery();

  return ctx.reply(
    '🏠 Asosiy menyuga xush kelibsiz!\n\nKerakli bo‘limni tanlang:',
    mainMenu
  );
});

// XONADON TANLASH
bot.hears('🏠 Xonadon tanlash', async (ctx) => {
  return ctx.reply(
    '🏠 Necha xonali uy kerak?',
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

  const room = ctx.match[1];

  ctx.session.rooms =
    room === '4' ? '4+ xonali' : room + ' xonali';

  // Xonani ham saqlab qo'yish
  saveUser({
    ...getUser(ctx.from.id),
    id: ctx.from.id,
    rooms: ctx.session.rooms
  });

  return ctx.reply(
    `✅ Siz tanladingiz: ${ctx.session.rooms}\n\nKeyingi amalni tanlang:`,
    Markup.inlineKeyboard([
      [
        Markup.button.callback('📅 Ko‘rik belgilash', 'book_visit')
      ],
      [
        Markup.button.callback('📝 Ariza qoldirish', 'lead')
      ]
    ])
  );
});

// KO'RIK SANALARI
function showDates(ctx) {
  return ctx.reply(
    '📅 Qaysi sana sizga qulay?',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('Bugun', 'date_today'),
        Markup.button.callback('Ertaga', 'date_tomorrow')
      ]
    ])
  );
}

// KO'RIK BELGILASH
bot.hears('📅 Ko‘rik belgilash', (ctx) => {
  return showDates(ctx);
});

bot.action('book_visit', async (ctx) => {
  await ctx.answerCbQuery();

  return showDates(ctx);
});

// SANA TANLASH
bot.action(/date_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();

  const selected = ctx.match[1];

  ctx.session.visitDate =
    selected === 'today' ? 'Bugun' : 'Ertaga';

  return ctx.reply(
    '🕒 Qaysi vaqt sizga qulay?',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('10:00', 'time_10'),
        Markup.button.callback('12:00', 'time_12')
      ],
      [
        Markup.button.callback('14:00', 'time_14'),
        Markup.button.callback('16:00', 'time_16')
      ]
    ])
  );
});

// VAQT TANLASH
bot.action(/time_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();

  const time = ctx.match[1] + ':00';
  const date = ctx.session.visitDate || 'Belgilanmagan';

  const oldUser = getUser(ctx.from.id);

  const user = {
    ...oldUser,
    id: ctx.from.id,
    username: ctx.from.username || "Username yo'q",
    rooms: ctx.session.rooms || oldUser.rooms || 'Belgilanmagan',
    visitDate: date,
    visitTime: time,
    visitCreatedAt: new Date().toLocaleString('uz-UZ')
  };

  try {
    saveUser(user);
  } catch (error) {
    console.error('Ko‘rik saqlash xatosi:', error.message);

    return ctx.reply('❌ Ma’lumotni saqlashda xatolik!');
  }

  ctx.session.visitDate = null;

  return ctx.reply(
    '✅ Ko‘rik so‘rovingiz qabul qilindi!\n\n' +
    `🏠 Xonadon: ${user.rooms}\n` +
    `📅 Sana: ${user.visitDate}\n` +
    `🕒 Vaqt: ${user.visitTime}\n\n` +
    'Tez orada operatorimiz siz bilan bog‘lanadi. Rahmat! 🙏',
    mainMenu
  );
});

// TOPSHIRILGAN OBYEKTLAR
bot.hears('🏗 Topshirilgan obyektlar', (ctx) => {
  return ctx.reply(
    '🏗 Topshirilgan obyektlar:\n\n' +
    '🏢 Samarqand Darvoza',
    mainMenu
  );
});

// OPERATOR BILAN ALOQA
bot.hears('📞 Operator bilan aloqa', (ctx) => {
  return ctx.reply(
    '📞 Operator bilan bog‘lanish:\n\n' +
    '+998 88 459 77 77\n' +
    '+998 97 956 00 00',
    mainMenu
  );
});

// BOSH SAHIFA
bot.hears('ℹ️ Bosh sahifa', (ctx) => {
  ctx.session.step = null;

  return ctx.reply(
    '🏠 Asosiy menyudasiz!',
    mainMenu
  );
});

// ISM SO'RASH
function askName(ctx) {
  ctx.session.step = 'name';

  return ctx.reply(
    '👤 Ism va familiyangizni yozing:'
  );
}

// ARIZA
bot.hears('📝 Ariza qoldirish', (ctx) => {
  return askName(ctx);
});

bot.action('lead', async (ctx) => {
  await ctx.answerCbQuery();

  return askName(ctx);
});

// MIJOZNI SAQLASH
async function finishRegistration(ctx, phone) {
  const oldUser = getUser(ctx.from.id);

  const user = {
    ...oldUser,
    id: ctx.from.id,
    name: ctx.session.userName || oldUser.name || 'Belgilanmagan',
    phone: phone,
    username: ctx.from.username || "Username yo'q",
    rooms: ctx.session.rooms || oldUser.rooms || 'Belgilanmagan',
    date: oldUser.date || new Date().toLocaleString('uz-UZ'),
    visitDate: oldUser.visitDate || 'Belgilanmagan',
    visitTime: oldUser.visitTime || 'Belgilanmagan'
  };

  try {
    saveUser(user);
  } catch (error) {
    console.error('Saqlash xatosi:', error.message);

    return ctx.reply('❌ Ma’lumotni saqlashda xatolik!');
  }

  ctx.session.step = null;
  ctx.session.userName = null;

  return ctx.reply(
    '✅ Arizangiz qabul qilindi!\n\n' +
    `👤 Ism familiya: ${user.name}\n` +
    `📞 Telefon: ${user.phone}\n` +
    `🏠 Xonadon: ${user.rooms}\n` +
    `📅 Kelish sanasi: ${user.visitDate}\n` +
    `🕒 Kelish vaqti: ${user.visitTime}\n\n` +
    'Tez orada operatorimiz siz bilan bog‘lanadi. 🙏',
    mainMenu
  );
}

// TELEFON KONTAKTI
bot.on('contact', async (ctx) => {
  if (ctx.session.step !== 'phone') return;

  const contact = ctx.message.contact;

  if (
    contact.user_id &&
    contact.user_id !== ctx.from.id
  ) {
    return ctx.reply(
      '❌ Iltimos, o‘zingizning telefon raqamingizni yuboring.',
      phoneMenu
    );
  }

  return finishRegistration(
    ctx,
    contact.phone_number
  );
});

// MATNLI XABARLAR
bot.on('text', async (ctx) => {
  const message = ctx.message.text.trim();

  if (message.startsWith('/')) return;

  // ISM VA FAMILIYA
  if (ctx.session.step === 'name') {
    if (message.length < 2 || message.length > 60) {
      return ctx.reply('❌ Ism va familiyangizni to‘g‘ri kiriting.');
    }

    ctx.session.userName = message;
    ctx.session.step = 'phone';

    return ctx.reply(
      '📞 Telefon raqamingizni yozing yoki pastdagi tugmani bosing.\n\n' +
      'Masalan: +998901234567',
      phoneMenu
    );
  }

  // TELEFON
  if (ctx.session.step === 'phone') {
    const phone = message.replace(/[^\d+]/g, '');

    if (!/^\+?\d{9,15}$/.test(phone)) {
      return ctx.reply(
        '❌ Telefon raqami noto‘g‘ri!\n' +
        'Masalan: +998901234567',
        phoneMenu
      );
    }

    return finishRegistration(ctx, phone);
  }
});

// BOT XATOLIKLARI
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

// BOTNI TO'XTATISH
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

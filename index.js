
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { Telegraf, Markup, session } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN;

if (!BOT_TOKEN) {
  console.error('❌ BOT_TOKEN topilmadi! .env faylni tekshiring.');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

const USERS_FILE = path.join(__dirname, 'users.json');
const WELCOME_IMAGE = path.join(__dirname, 'welcome.jpg');

// ===============================
// USERS.JSON FAYLINI YARATISH
// ===============================

function loadUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) {
      fs.writeFileSync(USERS_FILE, '[]', 'utf8');
      return [];
    }

    const data = fs.readFileSync(USERS_FILE, 'utf8');
    const users = JSON.parse(data);

    return Array.isArray(users) ? users : [];
  } catch (error) {
    console.error('users.json o‘qishda xato:', error.message);
    return [];
  }
}

// ===============================
// SESSION
// ===============================

bot.use(session({
  defaultSession: () => ({})
}));

// ===============================
// ASOSIY MENYU
// ===============================

const mainMenu = Markup.keyboard([
  ['🏠 Xonadon tanlash'],
  ['📅 Ko‘rik belgilash', '🏗 Topshirilgan obyektlar'],
  ['📞 Operator bilan aloqa', '📝 Ariza qoldirish'],
  ['ℹ️ Bosh sahifa']
]).resize();

function showMainMenu(ctx) {
  return ctx.reply(
    '🏠 Asosiy menyu. Kerakli bo‘limni tanlang:',
    mainMenu
  );
}

// ===============================
// START
// ===============================

bot.start(async (ctx) => {
  ctx.session = {};

  const welcomeText =
    'Assalomu alaykum! 👋\n\n' +
    'Star House Residence botiga xush kelibsiz!\n\n' +
    'Orzuingizdagi xonadon bir qadam yaqin.\n' +
    'Biz sizga mos taklifni topishda yordam beramiz.';

  const button = Markup.inlineKeyboard([
    Markup.button.callback('Boshlash 🚀', 'start_menu')
  ]);

  if (fs.existsSync(WELCOME_IMAGE)) {
    return ctx.replyWithPhoto(
      { source: WELCOME_IMAGE },
      {
        caption: welcomeText,
        ...button
      }
    );
  }

  return ctx.reply(welcomeText, button);
});

bot.action('start_menu', async (ctx) => {
  await ctx.answerCbQuery();
  return showMainMenu(ctx);
});

// ===============================
// XONADON TANLASH
// ===============================

bot.hears('🏠 Xonadon tanlash', async (ctx) => {
  return ctx.reply(
    '🏠 Necha xonali uy kerak?',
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

bot.action(/rooms_(1|2|3)/, async (ctx) => {
  await ctx.answerCbQuery();

  const room = ctx.match[1];
  ctx.session.rooms = room + ' xonali';

  return ctx.reply(
    `✅ Siz ${ctx.session.rooms} xonadonni tanladingiz.\n\n` +
    'Keyingi bo‘limni tanlang:',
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

// ===============================
// KO‘RIK BELGILASH
// ===============================

function showDates(ctx) {
  return ctx.reply(
    '📅 Ko‘rik kunini tanlang:',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('Bugun', 'date_today'),
        Markup.button.callback('Ertaga', 'date_tomorrow')
      ]
    ])
  );
}

bot.hears('📅 Ko‘rik belgilash', (ctx) => {
  return showDates(ctx);
});

bot.action('book_visit', async (ctx) => {
  await ctx.answerCbQuery();
  return showDates(ctx);
});

// Kun tanlash
bot.action(/date_(today|tomorrow)/, async (ctx) => {
  await ctx.answerCbQuery();

  const selectedDate = ctx.match[1];

  ctx.session.visitDate =
    selectedDate === 'today' ? 'Bugun' : 'Ertaga';

  return ctx.reply(
    `📅 Ko‘rik kuni: ${ctx.session.visitDate}\n\n` +
    '🕒 Ko‘rik vaqtini tanlang:',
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

// Vaqt tanlash
bot.action(/time_(10|12|14|16)/, async (ctx) => {
  await ctx.answerCbQuery();

  const selectedTime = ctx.match[1];

  ctx.session.visitTime = selectedTime + ':00';

  return askName(
    ctx,
    '📅 Ko‘rik vaqti tanlandi. Endi arizani saqlash uchun ismingizni yozing.'
  );
});

// ===============================
// ARIZA QOLDIRISH
// ===============================

bot.hears('📝 Ariza qoldirish', (ctx) => {
  return askName(ctx);
});

bot.action('lead', async (ctx) => {
  await ctx.answerCbQuery();
  return askName(ctx);
});

// ===============================
// ISM SO‘RASH
// ===============================

function askName(ctx, message) {
  ctx.session.step = 'name';

  return ctx.reply(
    message || '👤 Ism va familiyangizni kiriting:'
  );
}

// ===============================
// TELEFON SO‘RASH
// ===============================

function askPhone(ctx) {
  ctx.session.step = 'phone';

  return ctx.reply(
    '📞 Telefon raqamingizni yuboring yoki yozib kiriting:',
    Markup.keyboard([
      [Markup.button.contactRequest('📱 Telefon raqamni yuborish')],
      ['ℹ️ Bosh sahifa']
    ]).resize()
  );
}

// ===============================
// MA'LUMOTLARNI SAQLASH
// ===============================

async function finishRegistration(ctx, phone) {
  const user = {
    id: ctx.from.id,
    name: ctx.session.name || '',
    phone: phone,
    username: ctx.from.username || '',
    rooms: ctx.session.rooms || '',
    visitDate: ctx.session.visitDate || '',
    visitTime: ctx.session.visitTime || '',
    createdAt: new Date().toISOString()
  };

  const users = loadUsers();

  // Bir xil arizani qayta saqlamaslik uchun
  const existingIndex = users.findIndex(
    (item) => item.id === user.id &&
              item.createdAt === ctx.session.createdAt
  );

  if (existingIndex !== -1) {
    users[existingIndex] = user;
  } else {
    users.push(user);
  }

  try {
    fs.writeFileSync(
      USERS_FILE,
      JSON.stringify(users, null, 2),
      'utf8'
    );
  } catch (error) {
    console.error('Saqlashda xato:', error.message);

    ctx.session.step = null;

    return ctx.reply(
      '❌ Ma’lumotlarni saqlashda xatolik yuz berdi. Iltimos, qayta urinib ko‘ring.',
      mainMenu
    );
  }

  ctx.session.step = null;

  const visitInfo = user.visitDate
    ? `📅 Ko‘rik kuni: ${user.visitDate}\n` +
      `🕒 Ko‘rik vaqti: ${user.visitTime}\n`
    : '📅 Ko‘rik: Belgilanmagan\n';

  return ctx.reply(
    '✅ Arizangiz muvaffaqiyatli saqlandi!\n\n' +
    `👤 Ism: ${user.name}\n` +
    `📞 Telefon: ${user.phone}\n` +
    `🏠 Xonadon: ${user.rooms || 'Tanlanmagan'}\n` +
    visitInfo +
    '\nTez orada siz bilan bog‘lanamiz!',
    mainMenu
  );
}

// ===============================
// MIJOZ ISM VA TELEFONINI QABUL QILISH
// ===============================

bot.on('contact', async (ctx) => {
  if (ctx.session.step !== 'phone') {
    return;
  }

  const contact = ctx.message.contact;

  // Boshqa odamning raqamini yuborishni tekshirish
  if (
    contact.user_id &&
    contact.user_id !== ctx.from.id
  ) {
    return ctx.reply(
      '❌ Iltimos, o‘zingizning telefon raqamingizni yuboring.'
    );
  }

  return finishRegistration(ctx, contact.phone_number);
});

bot.on('text', async (ctx) => {
  const message = ctx.message.text;

  // Ism kiritish
  if (ctx.session.step === 'name') {
    const name = message.trim();

    if (name.length < 2 || name.length > 60) {
      return ctx.reply(
        '❌ Ism noto‘g‘ri. Iltimos, ism va familiyangizni kiriting.'
      );
    }

    ctx.session.name = name;
    return askPhone(ctx);
  }

  // Telefon raqamini yozib kiritish
  if (ctx.session.step === 'phone') {
    const phone = message.replace(/[^\d+]/g, '');

    if (!/^\+?\d{9,15}$/.test(phone)) {
      return ctx.reply(
        '❌ Telefon raqami noto‘g‘ri.\n' +
        'Masalan: +998901234567'
      );
    }

    return finishRegistration(ctx, phone);
  }
});

// ===============================
// TOPSHIRILGAN OBYEKTLAR
// ===============================

bot.hears('🏗 Topshirilgan obyektlar', (ctx) => {
  return ctx.reply(
    '🏗 Topshirilgan obyektlar:\n\n' +
    '🏢 Samarqand Darvoza'
  );
});

// ===============================
// OPERATOR BILAN ALOQA
// ===============================

bot.hears('📞 Operator bilan aloqa', (ctx) => {
  return ctx.reply(
    '📞 Operator bilan bog‘lanish:\n\n' +
    '+998 88 459 77 77\n' +
    '+998 97 956 00 00',
    mainMenu
  );
});

// ===============================
// BOSH SAHIFA
// ===============================

bot.hears('ℹ️ Bosh sahifa', (ctx) => {
  ctx.session.step = null;
  return showMainMenu(ctx);
});

// ===============================
// XATOLARNI USHLASH
// ===============================

bot.catch((error) => {
  console.error('❌ Bot xatosi:', error);
});

// ===============================
// BOTNI ISHGA TUSHIRISH
// ===============================

bot.launch()
  .then(() => {
    console.log('✅ Star House Residence bot ishga tushdi!');
  })
  .catch((error) => {
    console.error(
      '❌ Botni ishga tushirish xatosi:',
      error.message
    );
    process.exit(1);
  });

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

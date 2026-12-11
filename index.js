require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { Telegraf, Markup, session } = require('telegraf');

const BOT_TOKEN = process.env.BOT_TOKEN;
const USERS_FILE = path.join(__dirname, 'users.json');
const WELCOME_IMAGE = path.join(__dirname, 'welcome.jpg');

if (!BOT_TOKEN) {
  console.error('❌ BOT_TOKEN topilmadi!');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

bot.use(session({
  defaultSession: () => ({})
}));

// FOYDALANUVCHILARNI O'QISH
function loadUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];

    const data = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Users o‘qish xatosi:', error.message);
    return [];
  }
}

// MIJOZNI SAQLASH
function saveUser(userData) {
  const users = loadUsers();
  const index = users.findIndex(item => item.id === userData.id);

  const normalizedUser = {
    id: userData.id,
    username: userData.username || "Username yo'q",
    name: userData.name || 'Belgilanmagan',
    phone: userData.phone || 'Belgilanmagan',
    rooms: userData.rooms || 'Belgilanmagan',
    visitDate: userData.visitDate || 'Belgilanmagan',
    visitTime: userData.visitTime || 'Belgilanmagan',
    updatedAt: new Date().toLocaleString('uz-UZ'),
    createdAt: (index !== -1 && users[index].createdAt)
      ? users[index].createdAt
      : new Date().toLocaleString('uz-UZ')
  };

  if (index !== -1) {
    users[index] = {
      ...users[index],
      ...normalizedUser
    };
  } else {
    users.push(normalizedUser);
  }

  fs.writeFileSync(
    USERS_FILE,
    JSON.stringify(users, null, 2),
    'utf8'
  );

  return normalizedUser;
}

// MIJOZNI OLISH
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
  [Markup.button.contactRequest('📱 Telefon raqamni yuborish')]
]).resize();

// XUSH KELIBSIZ
async function welcome(ctx) {
  const caption =
    'Assalomu alaykum! 👋\n\n' +
    'Star House Residence botiga xush kelibsiz!\n\n' +
    'Orzuingizdagi xonadon bir qadam yaqin.\n' +
    'Biz sizga mos taklifni topishda yordam beramiz.';

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('Boshlash 🚀', 'start_menu')]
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
  ctx.session = {};
  const oldUser = getUser(ctx.from.id);

  if (oldUser.id) {
    saveUser({
      ...oldUser,
      id: ctx.from.id,
      username: ctx.from.username || "Username yo'q"
    });
  }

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
  ctx.session.step = 'house_name';
  ctx.session.registrationType = 'house';

  return ctx.reply('👤 Ism va familiyangizni yozing:');
});

// ISM VA FAMILIYADAN KEYIN TELEFON
async function askPhone(ctx, nextStep = 'house_phone') {
  ctx.session.step = nextStep;

  return ctx.reply(
    '📞 Telefon raqamingizni yozing yoki tugmani bosing.\n\n' +
    'Masalan: +998901234567',
    phoneMenu
  );
}

// XONA SONINI TANLASH
async function showRooms(ctx) {
  ctx.session.step = 'house_rooms';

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
}

// XONA TANLASH
bot.action(/rooms_(1|2|3)/, async (ctx) => {
  await ctx.answerCbQuery();

  if (ctx.session.step !== 'house_rooms') return;

  ctx.session.rooms = ctx.match[1] + ' xonali';
  const oldUser = getUser(ctx.from.id);

  saveUser({
    ...oldUser,
    id: ctx.from.id,
    name: ctx.session.userName || oldUser.name,
    phone: ctx.session.phone || oldUser.phone,
    username: ctx.from.username || "Username yo'q",
    rooms: ctx.session.rooms
  });

  ctx.session.step = 'house_date';
  return showDates(ctx);
});

// KO'RIK SANALARI
function showDates(ctx) {
  return ctx.reply(
    '📅 Qaysi kuni kelmoqchisiz?',
    Markup.inlineKeyboard([
      [
        Markup.button.callback('Bugun', 'date_today'),
        Markup.button.callback('Ertaga', 'date_tomorrow')
      ]
    ])
  );
}

// KO'RIK BELGILASH (agar ism yoki telefon yo'q bo'lsa, avval so'raydi)
async function startVisitBooking(ctx) {
  const oldUser = getUser(ctx.from.id);
  ctx.session.registrationType = 'visit';

  if (!ctx.session.userName && (!oldUser.name || oldUser.name === 'Belgilanmagan')) {
    ctx.session.step = 'visit_name';
    return ctx.reply('👤 Ism va familiyangizni yozing:');
  }

  if (!ctx.session.phone && (!oldUser.phone || oldUser.phone === 'Belgilanmagan')) {
    return askPhone(ctx, 'visit_phone');
  }

  ctx.session.step = 'visit_date';
  return showDates(ctx);
}

bot.hears('📅 Ko‘rik belgilash', async (ctx) => {
  return startVisitBooking(ctx);
});

bot.action('book_visit', async (ctx) => {
  await ctx.answerCbQuery();
  return startVisitBooking(ctx);
});

// SANA TANLASH
bot.action(/date_(today|tomorrow)/, async (ctx) => {
  await ctx.answerCbQuery();

  if (
    ctx.session.step !== 'house_date' &&
    ctx.session.step !== 'visit_date'
  ) return;

  const visitDate = ctx.match[1] === 'today' ? 'Bugun' : 'Ertaga';
  ctx.session.visitDate = visitDate;

  const oldUser = getUser(ctx.from.id);
  saveUser({
    ...oldUser,
    id: ctx.from.id,
    name: ctx.session.userName || oldUser.name,
    phone: ctx.session.phone || oldUser.phone,
    username: ctx.from.username || "Username yo'q",
    rooms: ctx.session.rooms || oldUser.rooms,
    visitDate
  });

  ctx.session.step = 'visit_time';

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

// VAQT TANLASH VA YAKUNIY SAQLASH
bot.action(/time_(10|12|14|16)/, async (ctx) => {
  await ctx.answerCbQuery();

  if (ctx.session.step !== 'visit_time') return;

  const time = ctx.match[1] + ':00';
  const oldUser = getUser(ctx.from.id);

  let savedUser;
  try {
    savedUser = saveUser({
      ...oldUser,
      id: ctx.from.id,
      name: ctx.session.userName || oldUser.name,
      phone: ctx.session.phone || oldUser.phone,
      username: ctx.from.username || "Username yo'q",
      rooms: ctx.session.rooms || oldUser.rooms,
      visitDate: ctx.session.visitDate || oldUser.visitDate,
      visitTime: time
    });
  } catch (error) {
    console.error('Saqlash xatosi:', error.message);
    return ctx.reply('❌ Ma’lumotni saqlashda xatolik!');
  }

  ctx.session.step = null;

  return ctx.reply(
    '✅ Ko‘rik uchun arizangiz qabul qilindi!\n\n' +
    `👤 Ism familiya: ${savedUser.name}\n` +
    `📞 Telefon: ${savedUser.phone}\n` +
    `🏠 Xonadon: ${savedUser.rooms}\n` +
    `📅 Kelish kuni: ${savedUser.visitDate}\n` +
    `🕒 Kelish vaqti: ${savedUser.visitTime}\n\n` +
    'Tez orada operatorimiz siz bilan bog‘lanadi. 🙏',
    mainMenu
  );
});

// TOPSHIRILGAN OBYEKTLAR
bot.hears('🏗 Topshirilgan obyektlar', (ctx) => {
  return ctx.reply(
    '🏗 Topshirilgan obyektlar:\n\n🏢 Samarqand Darvoza',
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

  return ctx.reply('🏠 Asosiy menyudasiz!', mainMenu);
});

// ARIZA QOLDIRISH
function askName(ctx) {
  ctx.session.step = 'lead_name';
  ctx.session.registrationType = 'lead';

  return ctx.reply('👤 Ism va familiyangizni yozing:');
}

bot.hears('📝 Ariza qoldirish', (ctx) => {
  return askName(ctx);
});

bot.action('lead', async (ctx) => {
  await ctx.answerCbQuery();
  return askName(ctx);
});

// MIJOZNI SAQLASH (ARIZA)
async function finishRegistration(ctx, phone) {
  const oldUser = getUser(ctx.from.id);

  let savedUser;
  try {
    savedUser = saveUser({
      ...oldUser,
      id: ctx.from.id,
      name: ctx.session.userName || oldUser.name,
      phone,
      username: ctx.from.username || "Username yo'q",
      rooms: ctx.session.rooms || oldUser.rooms,
      visitDate: ctx.session.visitDate || oldUser.visitDate,
      visitTime: ctx.session.visitTime || oldUser.visitTime
    });
  } catch (error) {
    console.error('Saqlash xatosi:', error.message);
    return ctx.reply('❌ Ma’lumotni saqlashda xatolik!');
  }

  ctx.session.step = null;

  return ctx.reply(
    '✅ Arizangiz qabul qilindi!\n\n' +
    `👤 Ism familiya: ${savedUser.name}\n` +
    `📞 Telefon: ${savedUser.phone}\n` +
    `🏠 Xonadon: ${savedUser.rooms}\n` +
    `📅 Kelish kuni: ${savedUser.visitDate}\n` +
    `🕒 Kelish vaqti: ${savedUser.visitTime}\n\n` +
    'Tez orada operatorimiz siz bilan bog‘lanadi. 🙏',
    mainMenu
  );
}

// TELEFON KONTAKTI
bot.on('contact', async (ctx) => {
  const step = ctx.session.step;

  if (
    step !== 'house_phone' &&
    step !== 'lead_phone' &&
    step !== 'visit_phone'
  ) return;

  const contact = ctx.message.contact;

  if (contact.user_id && contact.user_id !== ctx.from.id) {
    return ctx.reply(
      '❌ Iltimos, o‘zingizning telefon raqamingizni yuboring.',
      phoneMenu
    );
  }

  const oldUser = getUser(ctx.from.id);
  ctx.session.phone = contact.phone_number;

  saveUser({
    ...oldUser,
    id: ctx.from.id,
    name: ctx.session.userName || oldUser.name,
    phone: contact.phone_number,
    username: ctx.from.username || "Username yo'q"
  });

  if (step === 'house_phone') {
    return showRooms(ctx);
  }

  if (step === 'visit_phone') {
    ctx.session.step = 'visit_date';
    return showDates(ctx);
  }

  return finishRegistration(ctx, contact.phone_number);
});

// MATNLI XABARLAR
bot.on('text', async (ctx) => {
  const message = ctx.message.text.trim();
  const step = ctx.session.step;

  if (message.startsWith('/')) return;

  // ISM VA FAMILIYA
  if (
    step === 'house_name' ||
    step === 'lead_name' ||
    step === 'visit_name'
  ) {
    if (message.length < 2 || message.length > 60) {
      return ctx.reply('❌ Ism va familiyangizni to‘g‘ri kiriting.');
    }

    ctx.session.userName = message;
    const oldUser = getUser(ctx.from.id);

    saveUser({
      ...oldUser,
      id: ctx.from.id,
      name: message,
      username: ctx.from.username || "Username yo'q"
    });

    if (step === 'house_name') return askPhone(ctx, 'house_phone');
    if (step === 'visit_name') return askPhone(ctx, 'visit_phone');
    return askPhone(ctx, 'lead_phone');
  }

  // TELEFON RAQAM
  if (
    step === 'house_phone' ||
    step === 'lead_phone' ||
    step === 'visit_phone'
  ) {
    const phone = message.replace(/[^\d+]/g, '');

    if (!/^\+?\d{9,15}$/.test(phone)) {
      return ctx.reply(
        '❌ Telefon raqami noto‘g‘ri!\nMasalan: +998901234567',
        phoneMenu
      );
    }

    ctx.session.phone = phone;
    const oldUser = getUser(ctx.from.id);

    saveUser({
      ...oldUser,
      id: ctx.from.id,
      name: ctx.session.userName || oldUser.name,
      phone,
      username: ctx.from.username || "Username yo'q"
    });

    if (step === 'house_phone') return showRooms(ctx);
    if (step === 'visit_phone') {
      ctx.session.step = 'visit_date';
      return showDates(ctx);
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
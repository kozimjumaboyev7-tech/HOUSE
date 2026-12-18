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

const MONTHS_UZ = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'
];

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

// MIJOZNI SAQLASH (ism, raqam va boshqa maydonlar)
function saveUser(userData) {
  const users = loadUsers();
  const index = users.findIndex(item => item.id === userData.id);

  const normalizedUser = {
    id: userData.id,
    username: userData.username || "Username yo'q",
    name: userData.name || (index !== -1 ? users[index].name : 'Belgilanmagan'),
    phone: userData.phone || (index !== -1 ? users[index].phone : 'Belgilanmagan'),
    rooms: userData.rooms || (index !== -1 ? users[index].rooms : 'Belgilanmagan'),
    visitDate: userData.visitDate || (index !== -1 ? users[index].visitDate : 'Belgilanmagan'),
    visitTime: userData.visitTime || (index !== -1 ? users[index].visitTime : 'Belgilanmagan'),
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

  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
    console.log('💾 users.json saqlandi:', USERS_FILE, '| ID:', normalizedUser.id, '| Ism:', normalizedUser.name, '| Tel:', normalizedUser.phone);
  } catch (error) {
    console.error('❌ users.json yozish xatosi:', error.message);
    throw error;
  }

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

// KALENDAR YORDAMCHILARI
function formatIsoDate(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function getTodayIso() {
  const now = new Date();
  return formatIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function buildCalendarKeyboard(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const todayIso = getTodayIso();

  const rows = [];

  const prevMonth = monthIndex === 0 ? 11 : monthIndex - 1;
  const prevYear = monthIndex === 0 ? year - 1 : year;
  const nextMonth = monthIndex === 11 ? 0 : monthIndex + 1;
  const nextYear = monthIndex === 11 ? year + 1 : year;

  rows.push([
    Markup.button.callback('◀️', `cal_nav_${prevYear}_${prevMonth}`),
    Markup.button.callback(`${MONTHS_UZ[monthIndex]} ${year}`, 'cal_noop'),
    Markup.button.callback('▶️', `cal_nav_${nextYear}_${nextMonth}`)
  ]);

  rows.push(['Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha', 'Ya'].map(d =>
    Markup.button.callback(d, 'cal_noop')
  ));

  let currentRow = [];
  for (let i = 0; i < startWeekday; i++) {
    currentRow.push(Markup.button.callback(' ', 'cal_noop'));
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = formatIsoDate(year, monthIndex, day);
    const isPast = iso < todayIso;
    const label = isPast ? '·' : (iso === todayIso ? `[${day}]` : String(day));
    const cbData = isPast ? 'cal_past' : `cal_day_${iso}`;

    currentRow.push(Markup.button.callback(label, cbData));

    if (currentRow.length === 7) {
      rows.push(currentRow);
      currentRow = [];
    }
  }

  if (currentRow.length > 0) {
    while (currentRow.length < 7) {
      currentRow.push(Markup.button.callback(' ', 'cal_noop'));
    }
    rows.push(currentRow);
  }

  return Markup.inlineKeyboard(rows);
}

async function showCalendar(ctx, year, monthIndex, editMessage = false) {
  const text =
    '📅 Ko‘rik sanasini kalendardan tanlang:\n' +
    '(O‘tgan kunlar tanlanmaydi, [ ] — bugun)';
  const keyboard = buildCalendarKeyboard(year, monthIndex);

  if (editMessage && ctx.callbackQuery?.message) {
    try {
      return await ctx.editMessageText(text, keyboard);
    } catch (_) {}
  }
  return ctx.reply(text, keyboard);
}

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

// XONA SONINI TANLASH (1, 2, 3 xonali)
async function showRooms(ctx, nextStep = 'house_rooms') {
  ctx.session.step = nextStep;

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

  const step = ctx.session.step;
  if (step !== 'house_rooms' && step !== 'visit_rooms') return;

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

  const now = new Date();
  if (step === 'visit_rooms') {
    ctx.session.step = 'visit_date';
    return showCalendar(ctx, now.getFullYear(), now.getMonth(), false);
  }

  ctx.session.step = 'house_date';
  return showCalendar(ctx, now.getFullYear(), now.getMonth(), false);
});

// KO'RIK BELGILASH (ism -> telefon -> 1/2/3 xonali -> kalendar -> soat)
async function startVisitBooking(ctx) {
  ctx.session.registrationType = 'visit';
  ctx.session.userName = null;
  ctx.session.phone = null;
  ctx.session.rooms = null;
  ctx.session.visitDate = null;
  ctx.session.visitTime = null;
  ctx.session.step = 'visit_name';

  return ctx.reply('👤 Ism va familiyangizni yozing:');
}

bot.hears('📅 Ko‘rik belgilash', async (ctx) => {
  return startVisitBooking(ctx);
});

bot.action('book_visit', async (ctx) => {
  await ctx.answerCbQuery();
  return startVisitBooking(ctx);
});

// KALENDAR BOSHQARUVI
bot.action('cal_noop', async (ctx) => {
  await ctx.answerCbQuery();
});

bot.action('cal_past', async (ctx) => {
  await ctx.answerCbQuery('O‘tgan sanani tanlab bo‘lmaydi.', { show_alert: false });
});

bot.action(/cal_nav_(\d{4})_(\d{1,2})/, async (ctx) => {
  await ctx.answerCbQuery();
  const year = Number(ctx.match[1]);
  const monthIndex = Number(ctx.match[2]);
  return showCalendar(ctx, year, monthIndex, true);
});

bot.action(/cal_day_(\d{4}-\d{2}-\d{2})/, async (ctx) => {
  await ctx.answerCbQuery();

  if (ctx.session.step !== 'house_date' && ctx.session.step !== 'visit_date') {
    return;
  }

  const visitDate = ctx.match[1];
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

  ctx.session.step = 'visit_time_input';

  return ctx.reply(
    `📅 Tanlangan sana: ${visitDate}\n\n` +
    '🕒 Endi kelish soatini o‘zingiz kiriting (masalan: 10:30, 14:00, 17:15):'
  );
});

// TOPSHIRILGAN OBYEKTLAR
bot.hears('🏗 Topshirilgan obyektlar', (ctx) => {
  return ctx.reply(
    '🏗 Topshirilgan obyektlar:\n\n' +
    '🏢 Boshina bozor\n' +
    '🚗 Moshina bori (avtoturargoh mavjud)',
    mainMenu
  );
});

// OPERATOR BILAN ALOQA (link va tugmasiz)
bot.hears('📞 Operator bilan aloqa', (ctx) => {
  return ctx.reply(
    '📞 Operator bilan aloqa:\n\n+998884597777\n+998979560000',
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

  try {
    saveUser({
      ...oldUser,
      id: ctx.from.id,
      name: ctx.session.userName || oldUser.name,
      phone: contact.phone_number,
      username: ctx.from.username || "Username yo'q"
    });
  } catch (_) {
    return ctx.reply('❌ Raqamni saqlashda xatolik yuz berdi.');
  }

  if (step === 'house_phone') return showRooms(ctx, 'house_rooms');
  if (step === 'visit_phone') return showRooms(ctx, 'visit_rooms');

  return finishRegistration(ctx, contact.phone_number);
});

// MATNLI XABARLAR
bot.on('text', async (ctx) => {
  const message = ctx.message.text.trim();
  const step = ctx.session.step;

  if (message.startsWith('/')) return;

  // SOATNI QO'LDA KIRITISH (HH:MM yoki H:MM)
  if (step === 'visit_time_input') {
    const match = message.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
    if (!match) {
      return ctx.reply(
        '❌ Vaqt noto‘g‘ri formatda!\nMasalan: 09:30, 14:00, 18:15'
      );
    }

    const time = `${String(match[1]).padStart(2, '0')}:${match[2]}`;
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
  }

  // ISM VA FAMILIYA (darhol users.json ga saqlanadi)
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

    try {
      saveUser({
        ...oldUser,
        id: ctx.from.id,
        name: message,
        username: ctx.from.username || "Username yo'q"
      });
    } catch (_) {
      return ctx.reply('❌ Ismni saqlashda xatolik yuz berdi.');
    }

    if (step === 'house_name') return askPhone(ctx, 'house_phone');
    if (step === 'visit_name') return askPhone(ctx, 'visit_phone');
    return askPhone(ctx, 'lead_phone');
  }

  // TELEFON RAQAM (darhol users.json ga saqlanadi)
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

    try {
      saveUser({
        ...oldUser,
        id: ctx.from.id,
        name: ctx.session.userName || oldUser.name,
        phone,
        username: ctx.from.username || "Username yo'q"
      });
    } catch (_) {
      return ctx.reply('❌ Telefon raqamni saqlashda xatolik yuz berdi.');
    }

    if (step === 'house_phone') return showRooms(ctx, 'house_rooms');
    if (step === 'visit_phone') return showRooms(ctx, 'visit_rooms');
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
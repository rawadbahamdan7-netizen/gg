const express = require('express');
const initSqlJs = require('sql.js');
const QRCode = require('qrcode');
const cors = require('cors');
const cron = require('node-cron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcodeTerminal = require('qrcode-terminal');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || __dirname; // مسار حفظ البيانات (لوحة التحكم في Railway)
const DB_PATH = path.join(DATA_DIR, 'attendance.db');
const SMS_LOG_PATH = path.join(DATA_DIR, 'sms_log.txt');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let db;

// إعداد واتساب
const whatsappClient = new Client({
  authStrategy: new LocalAuth({ dataPath: DATA_DIR }),
  puppeteer: { 
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || null,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] 
  }
});
let isWhatsAppReady = false;

whatsappClient.on('qr', (qr) => {
  console.log('\n\n' + '━'.repeat(50));
  console.log('📱 قم بمسح الـ QR كود التالي بجوالك لربط الواتساب بالسيرفر:');
  console.log('━'.repeat(50));
  qrcodeTerminal.generate(qr, {small: true});
  console.log('الآن السيرفر سيتمكن من إرسال تنبيهات الغياب تلقائياً من رقمك!');
  console.log('━'.repeat(50) + '\n');
});

whatsappClient.on('ready', () => {
  console.log('\n✅ تم تفعيل حساب الواتساب بنجاح! السيرفر جاهز للإرسال.\n');
  isWhatsAppReady = true;
});

whatsappClient.on('authenticated', () => {
  console.log('\n✅ تم توثيق الدخول للواتساب بنجاح!\n');
});

whatsappClient.on('disconnected', () => {
  console.log('\n❌ تم فصل الواتساب. تواصل للإصلاح.\n');
  isWhatsAppReady = false;
});

whatsappClient.initialize();

// Save DB to disk
function saveDb() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

async function initDb() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      barcode TEXT UNIQUE NOT NULL,
      grade TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      check_in_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES students(id),
      UNIQUE(student_id, date)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  try { db.run("INSERT INTO settings (key, value) VALUES ('school_end_time', '14:00')"); } catch(e) {}
  try { db.run("INSERT INTO settings (key, value) VALUES ('sms_delay_minutes', '5')"); } catch(e) {}
  try { db.run("INSERT INTO settings (key, value) VALUES ('admin_phone', '+966500000000')"); } catch(e) {}

  saveDb();
}

// Helpers
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  const results = [];
  while (stmt.step()) results.push(stmt.getAsObject());
  stmt.free();
  return results;
}

function queryOne(sql, params = []) {
  const results = queryAll(sql, params);
  return results.length > 0 ? results[0] : null;
}

// ============ API ROUTES ============

// --- Students ---
app.get('/api/students', (req, res) => {
  const students = queryAll('SELECT * FROM students ORDER BY name ASC');
  res.json(students);
});

app.post('/api/students', async (req, res) => {
  const { name, grade } = req.body;
  if (!name) return res.status(400).json({ error: 'الاسم مطلوب' });

  // Generate unique code
  const code = 'STU-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();

  try {
    db.run('INSERT INTO students (name, barcode, grade) VALUES (?, ?, ?)', [name, code, grade || '']);
    saveDb();
    const student = queryOne('SELECT * FROM students WHERE barcode = ?', [code]);

    // Generate QR Code as data URL (PNG base64)
    const qrDataUrl = await QRCode.toDataURL(code, {
      width: 400,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
      errorCorrectionLevel: 'H'
    });

    res.json({ ...student, qrCode: qrDataUrl });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'خطأ في إضافة الطالب' });
  }
});

// Get QR code for a student
app.get('/api/students/:id/qrcode', async (req, res) => {
  const student = queryOne('SELECT * FROM students WHERE id = ?', [parseInt(req.params.id)]);
  if (!student) return res.status(404).json({ error: 'الطالب غير موجود' });

  try {
    const qrDataUrl = await QRCode.toDataURL(student.barcode, {
      width: 400,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
      errorCorrectionLevel: 'H'
    });
    res.json({ ...student, qrCode: qrDataUrl });
  } catch (err) {
    res.status(500).json({ error: 'خطأ في توليد الـ QR' });
  }
});

app.delete('/api/students/:id', (req, res) => {
  try {
    db.run('DELETE FROM attendance WHERE student_id = ?', [parseInt(req.params.id)]);
    db.run('DELETE FROM students WHERE id = ?', [parseInt(req.params.id)]);
    saveDb();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'خطأ في حذف الطالب' });
  }
});

// --- Attendance ---
app.post('/api/attendance/checkin', (req, res) => {
  const { barcode } = req.body;
  if (!barcode) return res.status(400).json({ error: 'الكود مطلوب' });

  const student = queryOne('SELECT * FROM students WHERE barcode = ?', [barcode.trim()]);
  if (!student) return res.status(404).json({ error: 'الطالب غير موجود' });

  const today = new Date().toISOString().split('T')[0];

  try {
    const existing = queryOne('SELECT * FROM attendance WHERE student_id = ? AND date = ?', [student.id, today]);
    if (existing) {
      return res.json({ success: true, student, message: 'الطالب مسجل مسبقاً اليوم', alreadyCheckedIn: true });
    }

    db.run('INSERT INTO attendance (student_id, date) VALUES (?, ?)', [student.id, today]);
    saveDb();
    res.json({ success: true, student, message: 'تم تسجيل الحضور بنجاح', alreadyCheckedIn: false });
  } catch (err) {
    res.status(500).json({ error: 'خطأ في تسجيل الحضور' });
  }
});

app.get('/api/attendance/today', (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const attendance = queryAll(`
    SELECT s.id, s.name, s.barcode, s.grade, a.check_in_time
    FROM students s
    LEFT JOIN attendance a ON s.id = a.student_id AND a.date = ?
    ORDER BY s.name ASC
  `, [today]);

  res.json({
    date: today,
    present: attendance.filter(a => a.check_in_time),
    absent: attendance.filter(a => !a.check_in_time),
    total: attendance.length
  });
});

app.get('/api/attendance/:date', (req, res) => {
  const { date } = req.params;
  const attendance = queryAll(`
    SELECT s.id, s.name, s.barcode, s.grade, a.check_in_time
    FROM students s
    LEFT JOIN attendance a ON s.id = a.student_id AND a.date = ?
    ORDER BY s.name ASC
  `, [date]);

  res.json({
    date,
    present: attendance.filter(a => a.check_in_time),
    absent: attendance.filter(a => !a.check_in_time),
    total: attendance.length
  });
});

// --- Settings ---
app.get('/api/settings', (req, res) => {
  const settings = queryAll('SELECT * FROM settings');
  const result = {};
  settings.forEach(s => result[s.key] = s.value);
  res.json(result);
});

app.post('/api/settings', (req, res) => {
  const { school_end_time, sms_delay_minutes, admin_phone } = req.body;
  if (school_end_time) db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('school_end_time', ?)", [school_end_time]);
  if (sms_delay_minutes) db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('sms_delay_minutes', ?)", [sms_delay_minutes.toString()]);
  if (admin_phone) db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_phone', ?)", [admin_phone]);
  saveDb();
  res.json({ success: true });
});

// ============ SMS FUNCTION ============
function getAbsentStudents() {
  const today = new Date().toISOString().split('T')[0];
  return queryAll(`
    SELECT s.name, s.grade
    FROM students s
    LEFT JOIN attendance a ON s.id = a.student_id AND a.date = ?
    WHERE a.id IS NULL
    ORDER BY s.name ASC
  `, [today]);
}

function buildSmsMessage(absent) {
  const today = new Date().toISOString().split('T')[0];
  const absentNames = absent.map((s, i) => `${i + 1}. ${s.name} (${s.grade || 'بدون صف'})`).join('\n');
  return `⚠️ تنبيه غياب - ${today}\n\nالطلاب الغائبين:\n${absentNames}\n\nالعدد: ${absent.length} طالب`;
}

function formatPhone(phone) {
  let p = phone.replace(/\+/g, '').replace(/\s+/g, '');
  if (p.startsWith('05')) p = '966' + p.substring(1);
  if (!p.startsWith('966')) p = '966' + p;
  return p + '@c.us';
}

function sendSMS(phone, message) {
  return new Promise(async (resolve) => {
    const logEntry = `\n[${new Date().toLocaleString('ar-SA')}] WhatsApp إلى ${phone}:\n${message}\n${'─'.repeat(40)}\n`;
    fs.appendFileSync(SMS_LOG_PATH, logEntry, 'utf8');

    if (isWhatsAppReady && phone) {
      try {
        const chatId = formatPhone(phone);
        await whatsappClient.sendMessage(chatId, message);
        console.log(`✅ تم إرسال رسالة الواتساب إلى ${phone}`);
        resolve(true);
      } catch (err) {
        console.error('❌ خطأ في الإرسال للواتساب:', err.message);
        resolve(false);
      }
    } else {
      if (!isWhatsAppReady) console.log('⚠️ الواتساب غير مرتبط (امسح الباركود المربع في الشاشة).');
      resolve(true);
    }
  });
}

// Manual SMS trigger
app.post('/api/sms/check-absent', async (req, res) => {
  const absent = getAbsentStudents();
  const settings = {};
  queryAll('SELECT * FROM settings').forEach(s => settings[s.key] = s.value);

  if (absent.length === 0) {
    return res.json({ message: 'جميع الطلاب حاضرين! لا حاجة لإرسال رسالة. 🎉', absent: [], smsContent: '' });
  }

  const smsMessage = buildSmsMessage(absent);
  await sendSMS(settings.admin_phone, smsMessage);

  res.json({
    message: `📩 تم تجهيز إشعار الغياب للرقم ${settings.admin_phone}`,
    smsContent: smsMessage,
    absent,
    phone: settings.admin_phone
  });
});

// ============ AUTO SMS CRON JOB ============
let cronJob = null;

function setupCronJob() {
  if (cronJob) cronJob.stop();

  const settings = {};
  queryAll('SELECT * FROM settings').forEach(s => settings[s.key] = s.value);

  const [hours, minutes] = settings.school_end_time.split(':').map(Number);
  const delay = parseInt(settings.sms_delay_minutes);
  let totalMinutes = hours * 60 + minutes + delay;
  const cronHour = Math.floor(totalMinutes / 60) % 24;
  const cronMin = totalMinutes % 60;

  const timeStr = `${cronHour.toString().padStart(2, '0')}:${cronMin.toString().padStart(2, '0')}`;
  console.log(`\n⏰ SMS مجدول تلقائياً: ${timeStr} يومياً (الأحد - الخميس)`);
  console.log(`   وقت انتهاء الدوام: ${settings.school_end_time}`);
  console.log(`   تأخير الرسالة: ${delay} دقائق\n`);

  // Sunday-Thursday (Saudi work week): 0,1,2,3,4
  cronJob = cron.schedule(`${cronMin} ${cronHour} * * 0,1,2,3,4`, async () => {
    console.log('\n🔔 ═══════════════════════════════════════');
    console.log('🔔 تشغيل فحص الغياب التلقائي!');
    console.log('🔔 ═══════════════════════════════════════\n');

    const absent = getAbsentStudents();
    const phone = queryOne("SELECT value FROM settings WHERE key = 'admin_phone'");

    if (absent.length > 0) {
      const smsMessage = buildSmsMessage(absent);
      await sendSMS(phone ? phone.value : '', smsMessage);
    } else {
      console.log('✅ جميع الطلاب حاضرين اليوم! لا حاجة لإرسال رسالة.\n');
    }
  });
}

// ============ START ============
async function start() {
  await initDb();

  app.listen(PORT, '0.0.0.0', () => {
    // الحصول على الآيبي المحلي
    const nets = os.networkInterfaces();
    let localIp = 'localhost';
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === 'IPv4' && !net.internal) {
          localIp = net.address;
        }
      }
    }

    console.log('\n' + '═'.repeat(50));
    console.log('🏫  نظام الحضور المدرسي (نسخة التطوير)');
    console.log('═'.repeat(50));
    console.log(`📱 للدخول من الجوال: http://${localIp}:${PORT}`);
    console.log(`💻 من هذا الكمبيوتر: http://localhost:${PORT}`);
    console.log('═'.repeat(50));
    console.log(`⚙️  لوحة الإدارة:   http://${localIp}:${PORT}/admin.html`);
    console.log(`📊 لوحة الحضور:    http://${localIp}:${PORT}/dashboard.html`);
    console.log('═'.repeat(50));
    setupCronJob();
  });
}

start();

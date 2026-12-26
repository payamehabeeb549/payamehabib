import express from 'express';
import multer from 'multer';
import nodemailer from 'nodemailer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const maxPhotoBytes = 5 * 1024 * 1024;

app.disable('x-powered-by');
app.get('/', (_req, res) => res.sendFile(path.join(here, 'index.html')));
app.get(['/cover-banner.jpg', '/logo-round.png', '/cover.jpg', '/style.css', '/script.js'], (req, res, next) => {
  const file = path.basename(req.path);
  res.sendFile(path.join(here, file), (error) => { if (error) next(error); });
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxPhotoBytes, files: 1, fields: 10, fieldSize: 12 * 1024 },
});

const attempts = new Map();
function rateLimited(req) {
  const now = Date.now();
  const key = req.socket.remoteAddress || 'unknown';
  const previous = attempts.get(key) || [];
  const recent = previous.filter((time) => now - time < 15 * 60 * 1000);
  if (recent.length >= 4) return true;
  recent.push(now);
  attempts.set(key, recent);
  return false;
}

function text(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function detectImage(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { type: 'image/jpeg', extension: 'jpg' };
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { type: 'image/png', extension: 'png' };
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return { type: 'image/webp', extension: 'webp' };
  }
  return null;
}

const smtpPort = Number(process.env.SMTP_PORT || 587);
const smtpHost = process.env.SMTP_HOST;
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;
const admissionTo = process.env.ADMISSION_TO || 'payamehabeeb@gmail.com';
const mailReady = Boolean(smtpHost && smtpUser && smtpPass && admissionTo);
let transporter;
if (mailReady) {
  transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: process.env.SMTP_SECURE === 'true' || smtpPort === 465,
    auth: { user: smtpUser, pass: smtpPass },
  });
}

app.get('/api/status', (_req, res) => {
  res.json({ ready: mailReady });
});

app.post('/api/admission', (req, res) => {
  if (rateLimited(req)) return res.status(429).json({ message: 'براہِ کرم کچھ دیر بعد دوبارہ کوشش کریں۔' });
  if (!mailReady) return res.status(503).json({ message: 'ای میل سروس ابھی ترتیب نہیں دی گئی۔' });
  upload.single('photo')(req, res, async (error) => {
    if (error) {
      const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
      return res.status(tooLarge ? 413 : 400).json({ message: tooLarge ? 'تصویر 5 MB سے چھوٹی ہونی چاہیے۔' : 'فارم یا تصویر موصول نہیں ہو سکی۔' });
    }
    try {
      const body = req.body || {};
      if (text(body.website, 300)) return res.json({ ok: true });
      const fields = {
        'طالب علم کا پورا نام': text(body.student_name, 150),
        'والد یا سرپرست کا نام': text(body.guardian_name, 150),
        'تاریخِ پیدائش': text(body.date_of_birth, 30),
        'رابطہ نمبر': text(body.phone, 40),
        'پتہ': text(body.address, 1200),
        'مطلوبہ شعبہ': text(body.department, 150),
        'سابقہ تعلیمی قابلیت': text(body.previous_qualification, 300),
        'اضافی معلومات': text(body.additional_information, 3000) || 'درج نہیں کی گئی',
      };
      const requiredLabels = ['طالب علم کا پورا نام', 'والد یا سرپرست کا نام', 'تاریخِ پیدائش', 'رابطہ نمبر', 'پتہ', 'مطلوبہ شعبہ', 'سابقہ تعلیمی قابلیت'];
      if (requiredLabels.some((label) => !fields[label]) || !req.file) {
        return res.status(400).json({ message: 'تمام ضروری خانے پُر کریں اور حالیہ تصویر شامل کریں۔' });
      }
      if (!/^\+?[0-9 ()-]{7,24}$/.test(fields['رابطہ نمبر'])) {
        return res.status(400).json({ message: 'درست رابطہ نمبر درج کریں۔' });
      }
      const image = detectImage(req.file.buffer);
      if (!image) return res.status(400).json({ message: 'تصویر JPG، PNG یا WebP فارمیٹ میں ہونی چاہیے۔' });
      const message = Object.entries(fields).map(([label, value]) => `${label}:\n${value}`).join('\n\n');
      await transporter.sendMail({
        from: process.env.ADMISSION_FROM || smtpUser,
        to: admissionTo,
        subject: 'داخلے کی نئی درخواست — دارالعلوم پیام حبیب',
        text: message,
        attachments: [{ filename: `student-photo.${image.extension}`, content: req.file.buffer, contentType: image.type }],
      });
      return res.json({ ok: true, message: 'آپ کی درخواست ای میل کے ذریعے بھیج دی گئی ہے۔' });
    } catch (sendError) {
      console.error('Admission email delivery failed:', sendError?.code || sendError?.name || 'unknown error');
      return res.status(502).json({ message: 'درخواست ای میل نہیں ہو سکی۔ کچھ دیر بعد دوبارہ کوشش کریں۔' });
    }
  });
});

app.listen(port, host, () => {
  console.log(`Admission form listening at http://${host}:${port}`);
  if (!mailReady) console.log('Email delivery is not configured. Set SMTP and ADMISSION_TO environment variables.');
});



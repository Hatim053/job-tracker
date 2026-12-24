import dns from 'node:dns';
import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import compression from 'compression';
import { timingSafeEqual, createHash } from 'crypto';

// Some networks refuse Node's lookup of mongodb+srv addresses
dns.setServers(['8.8.8.8', '1.1.1.1']);

const { DATABASE_URL, MONGODB_SECRET, APP_PASSWORD, PORT = 5000 } = process.env;
if (!DATABASE_URL || !MONGODB_SECRET || !APP_PASSWORD) throw new Error('Missing environment variables');

const { Schema, model } = mongoose;
const companySchema = new Schema({
  name: { type: String, required: true, trim: true },
  nameKey: { type: String, unique: true },
  favorite: { type: Boolean, default: false, index: true },
  website: String, linkedin: String, notes: String,
  city: { type: String, index: true },
  priority: { type: String, default: 'Medium' },
  contacts: [{ name: String, type: { type: String }, email: String, phone: String, linkedin: String }],
}, { timestamps: true });
companySchema.pre('validate', function () { this.nameKey = this.name?.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); });
const Company = model('Company', companySchema);

const appSchema = new Schema({
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  role: { type: String, required: true },
  status: { type: String, default: 'Applied', index: true },
  appliedDate: String, resumeVersion: String, expectedSalary: String,
  followUpDays: { type: Number, default: 5, min: 1 },
  nextFollowUp: { type: String, index: true },
  jobUrl: String, jobDescription: String, source: String, referrer: String,
  timeline: [{ date: String, type: { type: String }, note: String }],
}, { timestamps: true });
const Application = model('Application', appSchema);

const app = express();
app.set('trust proxy', 1);
app.use(compression(), express.json({ limit: '300kb' }), cookieParser());

const hash = s => createHash('sha256').update(String(s)).digest();
const cookie = { httpOnly: true, secure: true, sameSite: 'lax' };
app.post('/api/login', rateLimit({ windowMs: 15 * 60000, limit: 10, message: { error: 'Too many tries. Wait 15 minutes.' } }), (req, res) => {
  if (!timingSafeEqual(hash(req.body?.password), hash(APP_PASSWORD))) return res.status(401).json({ error: 'Wrong password' });
  res.cookie('token', jwt.sign({}, MONGODB_SECRET, { expiresIn: '30d' }), { ...cookie, maxAge: 30 * 864e5 }).json({ ok: true });
});
app.use('/api', (req, res, next) => {
  try { jwt.verify(req.cookies.token, MONGODB_SECRET); next(); }
  catch { res.status(401).json({ error: 'Please log in' }); }
});
app.get('/api/me', (req, res) => res.json({ ok: true }));
app.post('/api/logout', (req, res) => res.clearCookie('token', cookie).json({ ok: true }));

const rx = s => new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const paged = async (Model, filter, sort, page, populate) => {
  const q = Model.find(filter).sort(sort).skip((Math.max(+page || 1, 1) - 1) * 20).limit(20);
  if (populate) q.populate('company', 'name city');
  const [items, total] = await Promise.all([q.lean(), Model.countDocuments(filter)]);
  return { items, pages: Math.ceil(total / 20) || 1 };
};

app.get('/api/companies', async (req, res) => {
  const { q, city, unapplied, favorite, page } = req.query;
  const f = {};
  if (q) f.name = rx(q);
  if (favorite) f.favorite = true;
  if (city) f.city = rx(city);
  if (unapplied) f._id = { $nin: await Application.distinct('company', { status: { $ne: 'To Apply' } }) };
  res.json(await paged(Company, f, { favorite: -1, name: 1 }, page));
});
app.get('/api/applications', async (req, res) => {
  const { q, status, due, page } = req.query;
  const f = {};
  if (q) f.company = { $in: await Company.find({ name: rx(q) }).distinct('_id') };
  if (status) f.status = status;
  if (due) Object.assign(f, { nextFollowUp: { $gt: '', $lte: due }, status: { $nin: ['Rejected', 'Offer'] } });
  res.json(await paged(Application, f, due ? { nextFollowUp: 1 } : { createdAt: -1 }, page, true));
});

for (const [path, Model] of [['companies', Company], ['applications', Application]]) {
  app.post(`/api/${path}`, async (req, res) => res.status(201).json(await Model.create(req.body)));
  app.put(`/api/${path}/:id`, async (req, res) => {
    const doc = await Model.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Not found' });
    const { _id, company, ...data } = req.body;
    await doc.set(data).save();
    res.json(doc);
  });
  app.delete(`/api/${path}/:id`, async (req, res) => {
    await Model.findByIdAndDelete(req.params.id);
    if (Model === Company) await Application.deleteMany({ company: req.params.id });
    res.json({ ok: true });
  });
}

// Quote every cell and neutralise spreadsheet formulas
const cell = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
app.get('/api/export/:type', async (req, res) => {
  const isCo = req.params.type === 'companies';
  const head = isCo ? ['name', 'favorite', 'city', 'priority', 'website', 'linkedin', 'notes', 'contacts']
    : ['company', 'role', 'status', 'appliedDate', 'resumeVersion', 'expectedSalary', 'nextFollowUp', 'source', 'referrer', 'jobUrl'];
  const rows = isCo ? await Company.find().lean() : await Application.find().populate('company', 'name').lean();
  const lines = rows.map(r => head.map(k => cell(
    k === 'company' ? r.company?.name
    : k === 'contacts' ? r.contacts.map(c => [c.name, c.type, c.email, c.phone, c.linkedin].filter(Boolean).join(' / ')).join('; ')
    : r[k])).join(','));
  res.attachment(`${isCo ? 'companies' : 'applications'}.csv`).send([head.join(','), ...lines].join('\n'));
});

app.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ error: 'This company is already in your list' });
  console.error(err);
  const bad = ['ValidationError', 'CastError'].includes(err.name);
  res.status(bad ? 400 : 500).json({ error: bad ? err.message : 'Server error. Try again.' });
});

await mongoose.connect(DATABASE_URL);
app.listen(PORT, () => console.log(`API on ${PORT}`));
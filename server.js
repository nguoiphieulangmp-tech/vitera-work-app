'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'vitera-db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const DB_STORE_KEY = 'vitera_work_main_v2';

// =========================================================
// PASSWORD HASHING & SIGNED SESSION TOKENS (SURVIVE RESTARTS)
// =========================================================
function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function b64urlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function b64urlDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

function getSigningSecret() {
  return process.env.AUTH_SECRET || (db && db.authSecret) || 'vitera-fallback-secret';
}

function signToken(user) {
  const payload = {
    uid: user.id,
    tv: Number(user.tokenVersion || 1),
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto.randomBytes(8).toString('hex')
  };
  const body = b64urlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySignedToken(token) {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(b64urlDecode(body));
    if (!payload || !payload.uid || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// =========================================================
// DATE HELPERS
// =========================================================
function dateOffsetStr(days, baseIso) {
  const d = baseIso ? new Date(baseIso + 'T12:00:00') : new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addMonthsStr(isoDate, months) {
  const d = isoDate ? new Date(isoDate + 'T12:00:00') : new Date();
  d.setMonth(d.getMonth() + months);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayStr() { return dateOffsetStr(0); }
function nowIso() { return new Date().toISOString(); }

// =========================================================
// SEED DATABASE (03 MANAGERS + 06 EMPLOYEES + TASKS)
// =========================================================
function buildSeedDb() {
  const users = [
    {
      id: 'mgr-1',
      username: 'admin1',
      passwordHash: hashPassword('Vitera@111'),
      roleType: 'super_admin',
      name: 'Giám đốc (Quản lý 1)',
      title: 'Ban Giám đốc · Quản trị tối cao',
      dept: 'Ban Giám đốc',
      email: 'giamdoc@vitera.vn',
      phone: '',
      badge: 'QL1',
      colorVar: '--primary',
      active: true,
      mustChangePassword: false,
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    },
    {
      id: 'mgr-2',
      username: 'admin2',
      passwordHash: hashPassword('Vitera@222'),
      roleType: 'manager',
      name: 'Phó Giám đốc (Quản lý 2)',
      title: 'Phó Giám đốc Điều hành',
      dept: 'Ban Giám đốc',
      email: 'phogiamdoc@vitera.vn',
      phone: '',
      badge: 'QL2',
      colorVar: '--chart-3',
      active: true,
      mustChangePassword: false,
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    },
    {
      id: 'mgr-3',
      username: 'admin3',
      passwordHash: hashPassword('Vitera@333'),
      roleType: 'manager',
      name: 'Trưởng điều hành (Quản lý 3)',
      title: 'Quản lý Vận hành & Nhân sự',
      dept: 'Ban Giám đốc',
      email: 'dieuhanh@vitera.vn',
      phone: '',
      badge: 'QL3',
      colorVar: '--chart-6',
      active: true,
      mustChangePassword: false,
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    },
    {
      id: 'emp-1',
      username: 'quan.nm',
      passwordHash: hashPassword('123456'),
      roleType: 'employee',
      name: 'Nguyễn Minh Quân',
      title: 'Trưởng phòng Kinh doanh',
      dept: 'Kinh doanh',
      email: 'quan.nm@vitera.vn',
      phone: '',
      colorVar: '--chart-1',
      active: true,
      mustChangePassword: false,
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    },
    {
      id: 'emp-2',
      username: 'ha.tt',
      passwordHash: hashPassword('123456'),
      roleType: 'employee',
      name: 'Trần Thu Hà',
      title: 'Chuyên viên HC - Nhân sự',
      dept: 'Hành chính - Nhân sự',
      email: 'ha.tt@vitera.vn',
      phone: '',
      colorVar: '--chart-2',
      active: true,
      mustChangePassword: false,
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    },
    {
      id: 'emp-3',
      username: 'nam.lh',
      passwordHash: hashPassword('123456'),
      roleType: 'employee',
      name: 'Lê Hoàng Nam',
      title: 'Kỹ sư Hệ thống',
      dept: 'Kỹ thuật & IT',
      email: 'nam.lh@vitera.vn',
      phone: '',
      colorVar: '--chart-3',
      active: true,
      mustChangePassword: false,
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    },
    {
      id: 'emp-4',
      username: 'linh.pn',
      passwordHash: hashPassword('123456'),
      roleType: 'employee',
      name: 'Phạm Ngọc Linh',
      title: 'Chuyên viên Marketing',
      dept: 'Marketing',
      email: 'linh.pn@vitera.vn',
      phone: '',
      colorVar: '--chart-4',
      active: true,
      mustChangePassword: false,
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    },
    {
      id: 'emp-5',
      username: 'dat.vt',
      passwordHash: hashPassword('123456'),
      roleType: 'employee',
      name: 'Võ Thành Đạt',
      title: 'Điều phối Vận hành',
      dept: 'Vận hành & Kho lạnh',
      email: 'dat.vt@vitera.vn',
      phone: '',
      colorVar: '--chart-5',
      active: true,
      mustChangePassword: false,
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    },
    {
      id: 'emp-6',
      username: 'dung.dm',
      passwordHash: hashPassword('123456'),
      roleType: 'employee',
      name: 'Đặng Mỹ Dung',
      title: 'Kế toán tổng hợp',
      dept: 'Kế toán - Tài chính',
      email: 'dung.dm@vitera.vn',
      phone: '',
      colorVar: '--chart-6',
      active: true,
      mustChangePassword: false,
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    }
  ];

  const departments = [
    'Kinh doanh',
    'Vận hành & Kho lạnh',
    'Kỹ thuật & IT',
    'Marketing',
    'Hành chính - Nhân sự',
    'Kế toán - Tài chính'
  ];

  const tasks = [
    {
      id: 'VTR-101',
      title: 'Hoàn thiện báo giá gói cung ứng Q1 cho khách hàng doanh nghiệp',
      description: 'Tổng hợp bảng chiết khấu mới từ Ban Giám đốc, rà soát điều khoản thanh toán và gửi bộ đề xuất chính thức cho 3 khách hàng trọng điểm.',
      dept: 'Kinh doanh',
      assigneeId: 'emp-1',
      status: 'in_progress',
      priority: 'urgent',
      repeat: 'none',
      startDate: dateOffsetStr(-3),
      dueDate: dateOffsetStr(0),
      includeInMorningBrief: false,
      subtasks: [
        { id: 'st-1', text: 'Cập nhật bảng giá vật tư tháng mới', done: true },
        { id: 'st-2', text: 'Xin phê duyệt mức chiết khấu 8%', done: true },
        { id: 'st-3', text: 'Gửi file PDF báo giá & đặt lịch họp chốt', done: false }
      ],
      attachments: [],
      comments: [
        { id: 'cm-1', authorId: 'emp-6', text: 'Phòng kế toán đã kiểm tra xong biên lợi nhuận, đạt chuẩn nhé anh Quân.', createdAt: dateOffsetStr(-1) + 'T09:15:00' },
        { id: 'cm-2', authorId: 'emp-1', text: 'Cảm ơn Dung, chiều nay mình chốt bản cuối gửi khách.', createdAt: dateOffsetStr(0) + 'T08:40:00' }
      ],
      updatedAt: nowIso()
    },
    {
      id: 'VTR-102',
      title: 'Kiểm kê tồn kho định kỳ tại kho trung tâm Vitera',
      description: 'Đối chiếu số liệu thực tế trên kệ với phần mềm quản lý kho, lập biên bản chênh lệch (nếu có) và đề xuất nhập bổ sung.',
      dept: 'Vận hành & Kho lạnh',
      assigneeId: 'emp-5',
      status: 'in_progress',
      priority: 'high',
      repeat: 'monthly',
      startDate: dateOffsetStr(-4),
      dueDate: dateOffsetStr(-1),
      includeInMorningBrief: false,
      subtasks: [
        { id: 'st-4', text: 'Kiểm đếm khu vực A & B', done: true },
        { id: 'st-5', text: 'Đối chiếu mã lô hàng sắp hết hạn', done: false },
        { id: 'st-6', text: 'Lập biên bản kiểm kê có chữ ký thủ kho', done: false }
      ],
      attachments: [],
      comments: [
        { id: 'cm-3', authorId: 'emp-5', text: 'Khu vực B có thêm 2 pallet mới nhập sáng qua nên cần thêm nửa ngày đối chiếu.', createdAt: dateOffsetStr(-1) + 'T16:20:00' }
      ],
      updatedAt: nowIso()
    },
    {
      id: 'VTR-103',
      title: 'Sao lưu máy chủ ERP & nâng cấp chứng chỉ bảo mật SSL',
      description: 'Thực hiện snapshot toàn bộ cơ sở dữ liệu ngoài giờ hành chính, kiểm tra khôi phục thử nghiệm và gia hạn SSL cho cổng nội bộ.',
      dept: 'Kỹ thuật & IT',
      assigneeId: 'emp-3',
      status: 'review',
      priority: 'high',
      repeat: 'weekly',
      startDate: dateOffsetStr(-2),
      dueDate: dateOffsetStr(1),
      includeInMorningBrief: false,
      subtasks: [
        { id: 'st-7', text: 'Chạy full backup DB & đồng bộ off-site', done: true },
        { id: 'st-8', text: 'Cài đặt chứng chỉ SSL mới', done: true },
        { id: 'st-9', text: 'Kiểm tra log truy cập sau 24 giờ', done: false }
      ],
      attachments: [],
      comments: [
        { id: 'cm-4', authorId: 'emp-3', text: 'Đã hoàn tất cài đặt SSL và chạy backup thành công, nhờ Ban Quản lý xác nhận biên bản.', createdAt: dateOffsetStr(0) + 'T07:50:00' }
      ],
      updatedAt: nowIso()
    },
    {
      id: 'VTR-104',
      title: 'Thiết kế bộ hồ sơ năng lực (Company Profile) Vitera phiên bản mới',
      description: 'Cập nhật dự án tiêu biểu, số liệu tăng trưởng năm nay và đồng bộ nhận diện thương hiệu Công ty TNHH Vitera cho bản in lẫn PDF.',
      dept: 'Marketing',
      assigneeId: 'emp-4',
      status: 'todo',
      priority: 'medium',
      repeat: 'none',
      startDate: dateOffsetStr(0),
      dueDate: dateOffsetStr(4),
      includeInMorningBrief: false,
      subtasks: [
        { id: 'st-10', text: 'Thu thập ảnh dự án thực tế từ team Vận hành', done: true },
        { id: 'st-11', text: 'Biên tập nội dung giới thiệu doanh nghiệp', done: false },
        { id: 'st-12', text: 'Dàn trang thiết kế & xuất bản in thử', done: false }
      ],
      attachments: [],
      comments: [],
      updatedAt: nowIso()
    },
    {
      id: 'VTR-105',
      title: 'Chốt bảng công & tổng hợp đề xuất khen thưởng nhân viên tháng',
      description: 'Kiểm tra dữ liệu chấm công, đơn nghỉ phép và gửi bảng tổng hợp KPI để Ban Giám đốc phê duyệt trước kỳ lương.',
      dept: 'Hành chính - Nhân sự',
      assigneeId: 'emp-2',
      status: 'review',
      priority: 'urgent',
      repeat: 'monthly',
      startDate: dateOffsetStr(-3),
      dueDate: dateOffsetStr(1),
      includeInMorningBrief: false,
      subtasks: [
        { id: 'st-13', text: 'Đối soát đơn nghỉ phép & công tác', done: true },
        { id: 'st-14', text: 'Tổng hợp đề xuất thưởng từ các trưởng phòng', done: true },
        { id: 'st-15', text: 'Chuyển bảng chốt sang phòng Kế toán', done: false }
      ],
      attachments: [],
      comments: [],
      updatedAt: nowIso()
    },
    {
      id: 'VTR-106',
      title: 'Đối chiếu công nợ phải thu & xuất hóa đơn điện tử đợt 2',
      description: 'Rà soát danh sách hợp đồng đã nghiệm thu, xuất hóa đơn GTGT và gửi thông báo nhắc thanh toán đúng hạn cho khách hàng.',
      dept: 'Kế toán - Tài chính',
      assigneeId: 'emp-6',
      status: 'todo',
      priority: 'high',
      repeat: 'none',
      startDate: dateOffsetStr(0),
      dueDate: dateOffsetStr(2),
      includeInMorningBrief: false,
      subtasks: [
        { id: 'st-16', text: 'Kiểm tra biên bản nghiệm thu đủ chữ ký', done: false },
        { id: 'st-17', text: 'Phát hành 14 hóa đơn điện tử đợt 2', done: false }
      ],
      attachments: [],
      comments: [],
      updatedAt: nowIso()
    },
    {
      id: 'VTR-107',
      title: 'Tổ chức buổi đào tạo hội nhập cho 2 nhân sự mới',
      description: 'Giới thiệu quy trình nội bộ, văn hóa làm việc tại Công ty TNHH Vitera và bàn giao tài khoản phần mềm làm việc.',
      dept: 'Hành chính - Nhân sự',
      assigneeId: 'emp-2',
      status: 'done',
      priority: 'medium',
      repeat: 'none',
      startDate: dateOffsetStr(-6),
      dueDate: dateOffsetStr(-2),
      includeInMorningBrief: false,
      subtasks: [
        { id: 'st-18', text: 'Chuẩn bị sổ tay nhân viên & hợp đồng thử việc', done: true },
        { id: 'st-19', text: 'Cấp phát thiết bị và tài khoản Vitera Work', done: true }
      ],
      attachments: [],
      comments: [],
      updatedAt: nowIso()
    },
    {
      id: 'VTR-108',
      title: 'Bàn giao lô hàng mẫu & kiểm tra nhiệt độ kho lạnh đợt sáng',
      description: 'Kiểm tra cảm biến nhiệt độ kho lạnh khu C lúc 08:00, chụp ảnh biên bản giao nhận gửi lên nhóm điều hành.',
      dept: 'Vận hành & Kho lạnh',
      assigneeId: 'emp-5',
      status: 'todo',
      priority: 'high',
      repeat: 'none',
      startDate: dateOffsetStr(1),
      dueDate: dateOffsetStr(1),
      includeInMorningBrief: true,
      subtasks: [
        { id: 'st-24', text: 'Kiểm tra nhiệt kế kho lạnh khu C', done: false },
        { id: 'st-25', text: 'Chụp ảnh phiếu xuất kho có chữ ký', done: false }
      ],
      attachments: [],
      comments: [],
      updatedAt: nowIso()
    }
  ];

  const activities = [
    { id: 'act-1', actorId: 'emp-3', text: 'chuyển VTR-103 sang trạng thái Chờ duyệt', time: dateOffsetStr(0) + 'T07:50:00' },
    { id: 'act-2', actorId: 'emp-1', text: 'bình luận trong VTR-101', time: dateOffsetStr(0) + 'T08:40:00' },
    { id: 'act-3', actorId: 'emp-2', text: 'hoàn thành VTR-107 (Đào tạo hội nhập)', time: dateOffsetStr(-2) + 'T15:05:00' },
    { id: 'act-4', actorId: 'emp-5', text: 'cập nhật tiến độ kiểm kê kho VTR-102', time: dateOffsetStr(-1) + 'T16:20:00' }
  ];

  return {
    revision: 1,
    authSecret: crypto.randomBytes(32).toString('hex'),
    nextTaskNum: 109,
    departments,
    users,
    tasks,
    activities,
    settings: {
      requireManagerApproval: true,
      allowEmployeeCreateTask: true,
      employeeSeeCompanyTasks: false
    },
    zaloConfig: {
      enabled: true,
      time: '07:30',
      skipSunday: false,
      groupName: 'Điều hành Công ty TNHH Vitera',
      groupLink: 'https://zalo.me/g/',
      webhookUrl: '',
      secretToken: '',
      includeUnfinished: true,
      includeNewTasks: true,
      deptFilter: 'all',
      lastSentDate: ''
    },
    zaloLogs: [],
    notifications: []
  };
}

function normalizeDb(raw) {
  const seed = buildSeedDb();
  const merged = {
    revision: typeof raw.revision === 'number' ? raw.revision : 1,
    authSecret: raw.authSecret || seed.authSecret,
    nextTaskNum: typeof raw.nextTaskNum === 'number' ? raw.nextTaskNum : seed.nextTaskNum,
    departments: Array.isArray(raw.departments) && raw.departments.length ? raw.departments : seed.departments,
    users: Array.isArray(raw.users) && raw.users.length ? raw.users.map(u => ({ ...u, tokenVersion: Number(u.tokenVersion || 1) })) : seed.users,
    tasks: Array.isArray(raw.tasks) ? raw.tasks : seed.tasks,
    activities: Array.isArray(raw.activities) ? raw.activities : [],
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
    settings: { ...seed.settings, ...(raw.settings || {}) },
    zaloConfig: { ...seed.zaloConfig, ...(raw.zaloConfig || {}) },
    zaloLogs: Array.isArray(raw.zaloLogs) ? raw.zaloLogs : []
  };
  return merged;
}

// =========================================================
// DURABLE STORAGE ADAPTER (POSTGRESQL -> UPSTASH -> LOCAL FILE)
// =========================================================
let pgPool = null;
let storageMode = 'file';
let lastStorageError = '';
let writeQueue = Promise.resolve();

function sanitizeDatabaseUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  // Handle accidental copy-paste like: psql 'postgresql://...' or DATABASE_URL="postgresql://..."
  s = s.replace(/^DATABASE_URL\s*=\s*/i, '').trim();
  s = s.replace(/^psql\s+/i, '').trim();
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    s = s.slice(1, -1).trim();
  }
  try {
    const u = new URL(s);
    // Avoid channel_binding=require SCRAM incompatibility on some Node/OpenSSL builds
    if (u.searchParams.has('channel_binding')) {
      u.searchParams.delete('channel_binding');
    }
    return u.toString();
  } catch {
    return s;
  }
}

function getStorageInfo() {
  const isRender = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID);
  const hasDisk = Boolean(process.env.RENDER_PERSISTENT_DISK || (DATA_DIR !== path.join(__dirname, 'data')));
  if (storageMode === 'postgres') {
    return { mode: 'postgres', label: 'Cloud DB PostgreSQL (Vĩnh viễn)', persistent: true, isEphemeralWarning: false, error: '' };
  }
  if (storageMode === 'upstash') {
    return { mode: 'upstash', label: 'Cloud DB Upstash (Vĩnh viễn)', persistent: true, isEphemeralWarning: false, error: '' };
  }
  return {
    mode: 'file',
    label: isRender && !hasDisk ? 'Lưu tạm Render (Cần gắn DB)' : 'Lưu ổ đĩa nội bộ',
    persistent: !(isRender && !hasDisk),
    isEphemeralWarning: Boolean(isRender && !hasDisk),
    error: lastStorageError
  };
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function saveToFile(database) {
  ensureDataDir();
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(database, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

function loadFromFile() {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (raw && Array.isArray(raw.users) && Array.isArray(raw.tasks)) return raw;
  } catch (err) {
    console.error('Failed to parse local DB file:', err.message);
  }
  return null;
}

async function upstashRequest(commandArr) {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commandArr)
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  return res.json();
}

async function initStorageAndLoadDb() {
  // 1. Try PostgreSQL (Neon / Supabase / Render Postgres)
  const dbUrl = sanitizeDatabaseUrl(process.env.DATABASE_URL);
  if (dbUrl) {
    try {
      const { Pool } = require('pg');
      const isLocal = /localhost|127\.0\.0\.1/.test(dbUrl);
      pgPool = new Pool({
        connectionString: dbUrl,
        ssl: isLocal ? false : { rejectUnauthorized: false },
        max: 5,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 8000,
        query_timeout: 10000
      });
      // Prevent unhandled error crashes when Neon auto-suspends idle connections
      pgPool.on('error', err => {
        console.error('[Storage] PostgreSQL idle client error (handled):', err.message);
      });
      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS vitera_store (
          store_key TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      storageMode = 'postgres';
      lastStorageError = '';
      const res = await pgPool.query('SELECT payload FROM vitera_store WHERE store_key = $1', [DB_STORE_KEY]);
      if (res.rows.length > 0 && res.rows[0].payload) {
        console.log('[Storage] Loaded persistent DB from PostgreSQL');
        return normalizeDb(res.rows[0].payload);
      }
      const initial = normalizeDb(loadFromFile() || buildSeedDb());
      await pgPool.query(
        'INSERT INTO vitera_store (store_key, payload, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (store_key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()',
        [DB_STORE_KEY, JSON.stringify(initial)]
      );
      console.log('[Storage] Initialized new persistent DB in PostgreSQL');
      return initial;
    } catch (err) {
      lastStorageError = 'Lỗi kết nối PostgreSQL: ' + err.message;
      console.error('[Storage] PostgreSQL init failed, falling back:', err.message);
      if (pgPool) {
        pgPool.end().catch(() => {});
        pgPool = null;
      }
    }
  }

  // 2. Try Upstash Redis REST
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    try {
      const resp = await upstashRequest(['GET', DB_STORE_KEY]);
      storageMode = 'upstash';
      if (resp && resp.result) {
        const parsed = typeof resp.result === 'string' ? JSON.parse(resp.result) : resp.result;
        console.log('[Storage] Loaded persistent DB from Upstash Redis');
        return normalizeDb(parsed);
      }
      const initial = normalizeDb(loadFromFile() || buildSeedDb());
      await upstashRequest(['SET', DB_STORE_KEY, JSON.stringify(initial)]);
      console.log('[Storage] Initialized new persistent DB in Upstash Redis');
      return initial;
    } catch (err) {
      console.error('[Storage] Upstash init failed, falling back to file:', err.message);
    }
  }

  // 3. Fallback: Local disk file
  storageMode = 'file';
  const existing = loadFromFile();
  if (existing) {
    console.log('[Storage] Loaded DB from local file:', DB_FILE);
    return normalizeDb(existing);
  }
  const seed = buildSeedDb();
  saveToFile(seed);
  console.log('[Storage] Created new DB at local file:', DB_FILE);
  return seed;
}

function persistDb() {
  const snapshot = JSON.stringify(db);
  // Always keep a local copy as warm cache
  try { saveToFile(db); } catch {}

  writeQueue = writeQueue.then(async () => {
    if (storageMode === 'postgres' && pgPool) {
      await pgPool.query(
        'INSERT INTO vitera_store (store_key, payload, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (store_key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()',
        [DB_STORE_KEY, snapshot]
      );
    } else if (storageMode === 'upstash') {
      await upstashRequest(['SET', DB_STORE_KEY, snapshot]);
    }
  }).catch(err => {
    console.error('[Storage] Persist error:', err.message);
  });

  return writeQueue;
}

let db = null;
const revokedJtis = new Set();
const sseClients = new Set(); // { res, userId, clientId }

function isManagerRole(roleType) {
  return roleType === 'super_admin' || roleType === 'manager';
}

function sanitizeUser(u, includeAdminFields) {
  const base = {
    id: u.id,
    roleType: u.roleType,
    name: u.name,
    title: u.title || '',
    dept: u.dept || '',
    email: u.email || '',
    phone: u.phone || '',
    badge: u.badge || '',
    colorVar: u.colorVar || '--primary',
    active: u.active !== false
  };
  if (includeAdminFields) {
    base.username = u.username;
    base.mustChangePassword = Boolean(u.mustChangePassword);
    base.lastLoginAt = u.lastLoginAt || null;
    base.createdAt = u.createdAt || null;
  }
  return base;
}

function addActivity(actorId, text) {
  db.activities.unshift({
    id: 'act-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    actorId,
    text,
    time: nowIso()
  });
  if (db.activities.length > 50) db.activities = db.activities.slice(0, 50);
}

function getOnlineUserIds() {
  const set = new Set();
  for (const c of sseClients) {
    if (c.userId) set.add(c.userId);
  }
  return Array.from(set);
}

function getOnlineDeviceCount() {
  return sseClients.size;
}

function getManagerIds() {
  return (db.users || []).filter(u => isManagerRole(u.roleType) && u.active !== false).map(u => u.id);
}

function queueNotifications(recipientIds, actor, info) {
  if (!Array.isArray(db.notifications)) db.notifications = [];
  const unique = Array.from(new Set((recipientIds || []).filter(id => id && id !== actor.id)));
  const created = [];
  for (const recipientId of unique) {
    const userExists = db.users.some(u => u.id === recipientId && u.active !== false);
    if (!userExists) continue;
    const item = {
      id: 'ntf-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      recipientId,
      actorId: actor.id,
      actorName: actor.name,
      type: info.type || 'info',
      taskId: info.taskId || '',
      title: info.title || 'Thông báo mới',
      message: info.message || '',
      read: false,
      createdAt: nowIso()
    };
    db.notifications.unshift(item);
    created.push(item);
  }
  if (db.notifications.length > 300) {
    db.notifications = db.notifications.slice(0, 300);
  }
  return created;
}

async function commitAndBroadcast(meta) {
  db.revision = Number(db.revision || 1) + 1;
  await persistDb();
  const payload = `data: ${JSON.stringify({
    type: 'sync',
    revision: db.revision,
    reason: meta.reason || 'updated',
    actorId: meta.actorId || '',
    actorName: meta.actorName || '',
    taskId: meta.taskId || '',
    onlineUserIds: getOnlineUserIds(),
    onlineDevices: getOnlineDeviceCount(),
    ts: Date.now()
  })}\n\n`;
  const newNotifs = Array.isArray(meta.notifications) ? meta.notifications : [];
  for (const client of sseClients) {
    try {
      client.res.write(payload);
      // Push targeted personal interaction notifications directly to recipient devices
      for (const n of newNotifs) {
        if (n.recipientId === client.userId) {
          client.res.write(`data: ${JSON.stringify({ type: 'notification', notification: n, ts: Date.now() })}\n\n`);
        }
      }
    } catch {
      sseClients.delete(client);
    }
  }
}

// =========================================================
// HTTP HELPERS
// =========================================================
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function extractToken(req, urlObj) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();
  const queryToken = urlObj.searchParams.get('token');
  return queryToken ? queryToken.trim() : '';
}

function authenticate(req, urlObj) {
  const token = extractToken(req, urlObj);
  if (!token) return null;
  const payload = verifySignedToken(token);
  if (!payload) return null;
  if (payload.jti && revokedJtis.has(payload.jti)) return null;
  const user = db.users.find(u => u.id === payload.uid);
  if (!user || user.active === false) return null;
  if (Number(user.tokenVersion || 1) !== Number(payload.tv || 1)) return null;
  return { user, token, payload };
}

// =========================================================
// API ROUTE HANDLER
// =========================================================
async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method;

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      app: 'Vitera Work',
      revision: db.revision,
      storage: getStorageInfo(),
      onlineDevices: getOnlineDeviceCount(),
      time: nowIso()
    });
  }

  // --- LOGIN ---
  if (pathname === '/api/auth/login' && method === 'POST') {
    let body;
    try { body = await readJsonBody(req, 64 * 1024); }
    catch { return sendJson(res, 400, { error: 'Dữ liệu đăng nhập không hợp lệ' }); }

    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!username || !password) {
      return sendJson(res, 400, { error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu' });
    }
    const user = db.users.find(u => u.username.toLowerCase() === username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Tên đăng nhập hoặc mật khẩu không chính xác' });
    }
    if (user.active === false) {
      return sendJson(res, 403, { error: 'Tài khoản của bạn đang bị tạm khóa. Vui lòng liên hệ Ban Quản lý.' });
    }

    user.lastLoginAt = nowIso();
    await persistDb();

    const token = signToken(user);
    return sendJson(res, 200, {
      token,
      user: sanitizeUser(user, true),
      storage: getStorageInfo()
    });
  }

  // Authenticated routes
  const authCtx = authenticate(req, urlObj);
  if (!authCtx) {
    return sendJson(res, 401, { error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
  }
  const { user: currentUser, payload: tokenPayload } = authCtx;
  const isMgr = isManagerRole(currentUser.roleType);
  const isSuper = currentUser.roleType === 'super_admin';

  // --- LOGOUT ---
  if (pathname === '/api/auth/logout' && method === 'POST') {
    if (tokenPayload.jti) revokedJtis.add(tokenPayload.jti);
    return sendJson(res, 200, { ok: true });
  }

  // --- ME ---
  if (pathname === '/api/auth/me' && method === 'GET') {
    return sendJson(res, 200, { user: sanitizeUser(currentUser, true), storage: getStorageInfo() });
  }

  // --- SELF CHANGE PASSWORD ---
  if (pathname === '/api/auth/change-password' && method === 'POST') {
    let body;
    try { body = await readJsonBody(req, 64 * 1024); }
    catch { return sendJson(res, 400, { error: 'Dữ liệu không hợp lệ' }); }

    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    if (!verifyPassword(currentPassword, currentUser.passwordHash)) {
      return sendJson(res, 400, { error: 'Mật khẩu hiện tại không đúng' });
    }
    if (newPassword.length < 6) {
      return sendJson(res, 400, { error: 'Mật khẩu mới phải có ít nhất 6 ký tự' });
    }
    currentUser.passwordHash = hashPassword(newPassword);
    currentUser.mustChangePassword = false;
    currentUser.tokenVersion = Number(currentUser.tokenVersion || 1) + 1;
    addActivity(currentUser.id, 'đổi mật khẩu đăng nhập');
    await commitAndBroadcast({ reason: 'password_changed', actorId: currentUser.id, actorName: currentUser.name });

    const refreshedToken = signToken(currentUser);
    return sendJson(res, 200, { ok: true, token: refreshedToken, user: sanitizeUser(currentUser, true) });
  }

  // --- SSE LIVE STREAM ---
  if (pathname === '/api/events' && method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    const client = { res, userId: currentUser.id, clientId: crypto.randomBytes(6).toString('hex') };
    sseClients.add(client);

    res.write(`data: ${JSON.stringify({
      type: 'connected',
      revision: db.revision,
      onlineUserIds: getOnlineUserIds(),
      onlineDevices: getOnlineDeviceCount(),
      ts: Date.now()
    })}\n\n`);

    // Notify other devices of updated online presence
    const presPayload = `data: ${JSON.stringify({
      type: 'presence',
      onlineUserIds: getOnlineUserIds(),
      onlineDevices: getOnlineDeviceCount(),
      ts: Date.now()
    })}\n\n`;
    for (const c of sseClients) {
      if (c !== client) {
        try { c.res.write(presPayload); } catch { sseClients.delete(c); }
      }
    }

    const keepAlive = setInterval(() => {
      try { res.write(': ping\n\n'); }
      catch { clearInterval(keepAlive); sseClients.delete(client); }
    }, 15000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(client);
    });
    return;
  }

  // --- WORKSPACE STATE (Supports conditional ?since=<revision>) ---
  if (pathname === '/api/state' && method === 'GET') {
    const sinceParam = urlObj.searchParams.get('since');
    if (sinceParam !== null && Number(sinceParam) === Number(db.revision)) {
      return sendJson(res, 200, {
        unchanged: true,
        revision: db.revision,
        onlineUserIds: getOnlineUserIds(),
        onlineDevices: getOnlineDeviceCount(),
        storage: getStorageInfo()
      });
    }

    const visibleTasks = isMgr || (db.settings && db.settings.employeeSeeCompanyTasks)
      ? db.tasks
      : db.tasks.filter(t => t.assigneeId === currentUser.id || t.createdBy === currentUser.id);
    const myNotifications = (db.notifications || []).filter(n => n.recipientId === currentUser.id).slice(0, 60);

    return sendJson(res, 200, {
      unchanged: false,
      revision: db.revision,
      storage: getStorageInfo(),
      currentUser: sanitizeUser(currentUser, true),
      nextTaskNum: db.nextTaskNum,
      departments: db.departments,
      users: db.users.map(u => sanitizeUser(u, isMgr || u.id === currentUser.id)),
      tasks: visibleTasks,
      activities: db.activities.slice(0, 35),
      notifications: myNotifications,
      unreadNotificationCount: myNotifications.filter(n => !n.read).length,
      settings: db.settings,
      zaloConfig: db.zaloConfig,
      zaloLogs: db.zaloLogs.slice(0, 30),
      onlineUserIds: getOnlineUserIds(),
      onlineDevices: getOnlineDeviceCount()
    });
  }

  // --- NOTIFICATIONS READ ENDPOINTS ---
  if (pathname === '/api/notifications/read-all' && method === 'POST') {
    let changed = false;
    for (const n of (db.notifications || [])) {
      if (n.recipientId === currentUser.id && !n.read) {
        n.read = true;
        changed = true;
      }
    }
    if (changed) {
      await commitAndBroadcast({ reason: 'notifications_read', actorId: currentUser.id, actorName: currentUser.name });
    }
    return sendJson(res, 200, { ok: true, revision: db.revision });
  }

  const notifReadMatch = pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === 'POST') {
    const nid = decodeURIComponent(notifReadMatch[1]);
    const item = (db.notifications || []).find(n => n.id === nid && n.recipientId === currentUser.id);
    if (item && !item.read) {
      item.read = true;
      await commitAndBroadcast({ reason: 'notification_read', actorId: currentUser.id, actorName: currentUser.name });
    }
    return sendJson(res, 200, { ok: true, revision: db.revision });
  }

  // --- CREATE TASK ---
  if (pathname === '/api/tasks' && method === 'POST') {
    if (!isMgr && !(db.settings && db.settings.allowEmployeeCreateTask)) {
      return sendJson(res, 403, { error: 'Chỉ Ban Quản lý mới có quyền tạo công việc mới' });
    }
    let body;
    try { body = await readJsonBody(req); }
    catch { return sendJson(res, 400, { error: 'Dữ liệu công việc không hợp lệ' }); }

    const title = String(body.title || '').trim();
    if (!title) return sendJson(res, 400, { error: 'Tiêu đề công việc không được để trống' });

    const assigneeId = isMgr ? String(body.assigneeId || currentUser.id) : currentUser.id;
    const assignee = db.users.find(u => u.id === assigneeId);

    const newTask = {
      id: 'VTR-' + db.nextTaskNum++,
      title,
      description: String(body.description || '').trim(),
      dept: String(body.dept || (assignee && assignee.dept) || db.departments[0] || 'Kinh doanh'),
      assigneeId,
      createdBy: currentUser.id,
      status: ['todo', 'in_progress', 'review', 'done'].includes(body.status)
        ? (body.status === 'done' && !isMgr && db.settings.requireManagerApproval ? 'review' : body.status)
        : 'todo',
      priority: ['urgent', 'high', 'medium', 'low'].includes(body.priority) ? body.priority : 'medium',
      repeat: ['none', 'daily', 'weekly', 'monthly'].includes(body.repeat) ? body.repeat : 'none',
      startDate: String(body.startDate || todayStr()),
      dueDate: String(body.dueDate || ''),
      includeInMorningBrief: Boolean(body.includeInMorningBrief),
      subtasks: Array.isArray(body.subtasks) ? body.subtasks.map((s, idx) => ({
        id: s.id || ('st-' + Date.now() + '-' + idx),
        text: String(s.text || '').trim(),
        done: Boolean(s.done)
      })).filter(s => s.text) : [],
      attachments: Array.isArray(body.attachments) ? body.attachments.slice(0, 12) : [],
      comments: [],
      updatedAt: nowIso()
    };

    db.tasks.unshift(newTask);
    addActivity(currentUser.id, `tạo công việc mới ${newTask.id}: ${newTask.title}`);

    const createdNotifs = queueNotifications(
      [newTask.assigneeId],
      currentUser,
      {
        type: 'task_assigned',
        taskId: newTask.id,
        title: 'Được giao công việc mới',
        message: `${currentUser.name} đã giao cho bạn [${newTask.id}] ${newTask.title}`
      }
    );
    await commitAndBroadcast({ reason: 'task_created', actorId: currentUser.id, actorName: currentUser.name, taskId: newTask.id, notifications: createdNotifs });
    return sendJson(res, 201, { task: newTask, revision: db.revision });
  }

  // --- TASK BY ID ---
  const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
  if (taskMatch) {
    const taskId = decodeURIComponent(taskMatch[1]);
    const task = db.tasks.find(t => t.id === taskId);
    if (!task) return sendJson(res, 404, { error: 'Không tìm thấy công việc' });

    if (!isMgr && task.assigneeId !== currentUser.id && task.createdBy !== currentUser.id) {
      return sendJson(res, 403, { error: 'Bạn không có quyền thao tác trên công việc của nhân sự khác' });
    }

    if (method === 'PUT') {
      let body;
      try { body = await readJsonBody(req); }
      catch { return sendJson(res, 400, { error: 'Dữ liệu cập nhật không hợp lệ' }); }

      const prevStatus = task.status;
      const prevAssigneeId = task.assigneeId;
      const prevDueDate = task.dueDate;
      const prevPriority = task.priority;
      const prevAttachCount = Array.isArray(task.attachments) ? task.attachments.length : 0;

      if (body.status && ['todo', 'in_progress', 'review', 'done'].includes(body.status)) {
        if (body.status === 'done' && !isMgr && db.settings && db.settings.requireManagerApproval) {
          return sendJson(res, 403, { error: 'Cần một trong 03 Quản lý phê duyệt để chuyển sang Hoàn thành. Hãy chọn Chờ duyệt.' });
        }
        task.status = body.status;
      }

      if (isMgr) {
        if (typeof body.title === 'string' && body.title.trim()) task.title = body.title.trim();
        if (typeof body.description === 'string') task.description = body.description.trim();
        if (typeof body.dept === 'string' && body.dept) task.dept = body.dept;
        if (typeof body.assigneeId === 'string' && body.assigneeId) task.assigneeId = body.assigneeId;
        if (['urgent', 'high', 'medium', 'low'].includes(body.priority)) task.priority = body.priority;
        if (['none', 'daily', 'weekly', 'monthly'].includes(body.repeat)) task.repeat = body.repeat;
        if (typeof body.dueDate === 'string') task.dueDate = body.dueDate;
        if (typeof body.includeInMorningBrief === 'boolean') task.includeInMorningBrief = body.includeInMorningBrief;
      } else {
        if (typeof body.description === 'string') task.description = body.description.trim();
      }

      if (Array.isArray(body.subtasks)) {
        task.subtasks = body.subtasks.map((s, idx) => ({
          id: s.id || ('st-' + Date.now() + '-' + idx),
          text: String(s.text || '').trim(),
          done: Boolean(s.done)
        })).filter(s => s.text);
      }

      if (Array.isArray(body.attachments)) {
        task.attachments = body.attachments.slice(0, 12);
      }

      task.updatedAt = nowIso();

      let spawnedTask = null;
      if (prevStatus !== 'done' && task.status === 'done' && task.repeat && task.repeat !== 'none') {
        let nextDue = todayStr();
        if (task.repeat === 'daily') nextDue = dateOffsetStr(1, task.dueDate || todayStr());
        else if (task.repeat === 'weekly') nextDue = dateOffsetStr(7, task.dueDate || todayStr());
        else if (task.repeat === 'monthly') nextDue = addMonthsStr(task.dueDate || todayStr(), 1);

        spawnedTask = {
          ...task,
          id: 'VTR-' + db.nextTaskNum++,
          status: 'todo',
          startDate: todayStr(),
          dueDate: nextDue,
          subtasks: (task.subtasks || []).map((s, idx) => ({ id: 'st-' + Date.now() + '-' + idx, text: s.text, done: false })),
          attachments: [],
          comments: [],
          updatedAt: nowIso()
        };
        db.tasks.unshift(spawnedTask);
      }

      const statusLabels = { todo: 'Cần làm', in_progress: 'Đang thực hiện', review: 'Chờ duyệt', done: 'Hoàn thành' };
      const createdNotifs = [];

      // 1. Reassignment notification
      if (prevAssigneeId !== task.assigneeId) {
        createdNotifs.push(...queueNotifications([task.assigneeId], currentUser, {
          type: 'task_assigned',
          taskId: task.id,
          title: 'Được giao công việc mới',
          message: `${currentUser.name} đã chuyển giao cho bạn [${task.id}] ${task.title}`
        }));
        if (prevAssigneeId) {
          const newEmp = db.users.find(u => u.id === task.assigneeId);
          createdNotifs.push(...queueNotifications([prevAssigneeId], currentUser, {
            type: 'task_reassigned',
            taskId: task.id,
            title: 'Đã bàn giao công việc',
            message: `${currentUser.name} đã chuyển [${task.id}] sang cho ${newEmp ? newEmp.name : 'nhân sự khác'}`
          }));
        }
      }

      // 2. Status transition notifications (review / approved / rejected / changed)
      if (prevStatus !== task.status) {
        if (task.status === 'review') {
          createdNotifs.push(...queueNotifications(getManagerIds(), currentUser, {
            type: 'task_review_requested',
            taskId: task.id,
            title: 'Có công việc chờ duyệt',
            message: `${currentUser.name} đã gửi duyệt [${task.id}] ${task.title}`
          }));
        } else if (task.status === 'done') {
          createdNotifs.push(...queueNotifications([task.assigneeId], currentUser, {
            type: 'task_approved',
            taskId: task.id,
            title: 'Công việc đã được duyệt hoàn thành',
            message: `${currentUser.name} đã phê duyệt hoàn thành [${task.id}] ${task.title}`
          }));
        } else if (prevStatus === 'review' && task.status === 'in_progress') {
          createdNotifs.push(...queueNotifications([task.assigneeId], currentUser, {
            type: 'task_rejected',
            taskId: task.id,
            title: 'Công việc được trả lại chỉnh sửa',
            message: `${currentUser.name} yêu cầu bổ sung/chỉnh sửa [${task.id}] ${task.title}`
          }));
        } else {
          const targets = isMgr ? [task.assigneeId] : (task.createdBy ? [task.createdBy] : getManagerIds());
          createdNotifs.push(...queueNotifications(targets, currentUser, {
            type: 'status_changed',
            taskId: task.id,
            title: 'Thay đổi trạng thái công việc',
            message: `${currentUser.name} chuyển [${task.id}] sang "${statusLabels[task.status] || task.status}"`
          }));
        }
      }

      // 3. New attachment / proof photo notification
      const nextAttachCount = Array.isArray(task.attachments) ? task.attachments.length : 0;
      if (nextAttachCount > prevAttachCount) {
        const targets = isMgr ? [task.assigneeId] : getManagerIds();
        createdNotifs.push(...queueNotifications(targets, currentUser, {
          type: 'photo_uploaded',
          taskId: task.id,
          title: 'Có ảnh nghiệm thu mới',
          message: `${currentUser.name} vừa tải ảnh nghiệm thu lên [${task.id}] ${task.title}`
        }));
      }

      // 4. Manager changed due date or priority
      if (isMgr && !body.silent && (prevDueDate !== task.dueDate || prevPriority !== task.priority) && prevStatus === task.status && prevAssigneeId === task.assigneeId) {
        createdNotifs.push(...queueNotifications([task.assigneeId], currentUser, {
          type: 'task_updated',
          taskId: task.id,
          title: 'Cập nhật yêu cầu công việc',
          message: `${currentUser.name} vừa cập nhật hạn chót/ưu tiên của [${task.id}] ${task.title}`
        }));
      }

      if (!body.silent) {
        if (prevStatus !== task.status) {
          addActivity(currentUser.id, `chuyển ${task.id} sang ${statusLabels[task.status] || task.status}`);
        } else {
          addActivity(currentUser.id, `cập nhật công việc ${task.id}`);
        }
      }

      await commitAndBroadcast({ reason: 'task_updated', actorId: currentUser.id, actorName: currentUser.name, taskId: task.id, notifications: createdNotifs });
      return sendJson(res, 200, { task, spawnedTask, revision: db.revision });
    }

    if (method === 'DELETE') {
      if (!isMgr) {
        return sendJson(res, 403, { error: 'Chỉ Ban Quản lý mới có quyền xóa công việc' });
      }
      const deletedTitle = task.title;
      const deletedAssignee = task.assigneeId;
      db.tasks = db.tasks.filter(t => t.id !== taskId);
      addActivity(currentUser.id, `xóa công việc ${taskId}`);
      const delNotifs = queueNotifications([deletedAssignee], currentUser, {
        type: 'task_deleted',
        taskId: '',
        title: 'Công việc đã bị hủy',
        message: `${currentUser.name} đã xóa công việc [${taskId}] ${deletedTitle}`
      });
      await commitAndBroadcast({ reason: 'task_deleted', actorId: currentUser.id, actorName: currentUser.name, taskId, notifications: delNotifs });
      return sendJson(res, 200, { ok: true, revision: db.revision });
    }
  }

  // --- ADD COMMENT ---
  const commentMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/comments$/);
  if (commentMatch && method === 'POST') {
    const taskId = decodeURIComponent(commentMatch[1]);
    const task = db.tasks.find(t => t.id === taskId);
    if (!task) return sendJson(res, 404, { error: 'Không tìm thấy công việc' });

    let body;
    try { body = await readJsonBody(req, 64 * 1024); }
    catch { return sendJson(res, 400, { error: 'Dữ liệu bình luận không hợp lệ' }); }

    const text = String(body.text || '').trim();
    if (!text) return sendJson(res, 400, { error: 'Nội dung bình luận trống' });

    if (!Array.isArray(task.comments)) task.comments = [];
    const participants = task.comments.map(c => c.authorId);
    const comment = { id: 'cm-' + Date.now(), authorId: currentUser.id, text, createdAt: nowIso() };
    task.comments.push(comment);
    task.updatedAt = nowIso();
    addActivity(currentUser.id, `bình luận trong ${task.id}`);

    const recipients = [task.assigneeId, task.createdBy, ...participants];
    if (!isMgr) recipients.push(...getManagerIds());
    const preview = text.length > 90 ? text.slice(0, 90) + '…' : text;
    const cmNotifs = queueNotifications(recipients, currentUser, {
      type: 'comment',
      taskId: task.id,
      title: `Tin nhắn mới trong ${task.id}`,
      message: `${currentUser.name}: "${preview}"`
    });
    await commitAndBroadcast({ reason: 'comment_added', actorId: currentUser.id, actorName: currentUser.name, taskId: task.id, notifications: cmNotifs });
    return sendJson(res, 201, { comment, task, revision: db.revision });
  }

  // --- USER ACCOUNT MANAGEMENT (MANAGERS ONLY) ---
  if (pathname === '/api/users' && method === 'POST') {
    if (!isMgr) return sendJson(res, 403, { error: 'Chỉ Ban Quản lý mới được cấp tài khoản nhân viên' });
    let body;
    try { body = await readJsonBody(req, 64 * 1024); }
    catch { return sendJson(res, 400, { error: 'Dữ liệu tài khoản không hợp lệ' }); }

    const name = String(body.name || '').trim();
    const title = String(body.title || '').trim();
    const username = String(body.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const password = String(body.password || '');
    const dept = String(body.dept || db.departments[0] || 'Kinh doanh');

    if (!name || !title) return sendJson(res, 400, { error: 'Vui lòng nhập đầy đủ họ tên và chức danh' });
    if (username.length < 3) return sendJson(res, 400, { error: 'Tên đăng nhập tối thiểu 3 ký tự (chữ không dấu, số, . hoặc _)' });
    if (password.length < 6) return sendJson(res, 400, { error: 'Mật khẩu phải có ít nhất 6 ký tự' });
    if (db.users.some(u => u.username.toLowerCase() === username)) {
      return sendJson(res, 409, { error: `Tên đăng nhập "${username}" đã tồn tại` });
    }

    const avatarVars = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6'];
    const newUser = {
      id: 'emp-' + Date.now(),
      username,
      passwordHash: hashPassword(password),
      roleType: 'employee',
      name,
      title,
      dept,
      email: String(body.email || '').trim(),
      phone: String(body.phone || '').trim(),
      colorVar: avatarVars[db.users.length % avatarVars.length],
      active: true,
      mustChangePassword: Boolean(body.mustChangePassword),
      tokenVersion: 1,
      lastLoginAt: null,
      createdAt: nowIso()
    };
    db.users.push(newUser);
    addActivity(currentUser.id, `tạo tài khoản "${newUser.username}" cho ${newUser.name}`);
    await commitAndBroadcast({ reason: 'user_created', actorId: currentUser.id, actorName: currentUser.name });
    return sendJson(res, 201, { user: sanitizeUser(newUser, true), revision: db.revision });
  }

  const userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (userMatch) {
    if (!isMgr) return sendJson(res, 403, { error: 'Chỉ Ban Quản lý mới có quyền quản trị tài khoản' });
    const targetId = decodeURIComponent(userMatch[1]);
    const target = db.users.find(u => u.id === targetId);
    if (!target) return sendJson(res, 404, { error: 'Không tìm thấy tài khoản' });

    const targetIsMgr = isManagerRole(target.roleType);
    if (targetIsMgr && !isSuper && target.id !== currentUser.id) {
      return sendJson(res, 403, { error: 'Chỉ Quản lý 1 (Quản trị tối cao) mới có quyền chỉnh sửa tài khoản của Quản lý khác' });
    }

    if (method === 'PUT') {
      let body;
      try { body = await readJsonBody(req, 64 * 1024); }
      catch { return sendJson(res, 400, { error: 'Dữ liệu không hợp lệ' }); }

      if (typeof body.name === 'string' && body.name.trim()) target.name = body.name.trim();
      if (typeof body.title === 'string' && body.title.trim()) target.title = body.title.trim();
      if (typeof body.dept === 'string' && body.dept.trim()) target.dept = body.dept.trim();
      if (typeof body.email === 'string') target.email = body.email.trim();
      if (typeof body.phone === 'string') target.phone = body.phone.trim();

      if (typeof body.username === 'string' && body.username.trim()) {
        const cleanUser = body.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
        if (cleanUser.length < 3) return sendJson(res, 400, { error: 'Tên đăng nhập tối thiểu 3 ký tự' });
        if (db.users.some(u => u.id !== target.id && u.username.toLowerCase() === cleanUser)) {
          return sendJson(res, 409, { error: `Tên đăng nhập "${cleanUser}" đã được dùng` });
        }
        target.username = cleanUser;
      }

      let refreshedToken = null;
      if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
        if (body.newPassword.length < 6) return sendJson(res, 400, { error: 'Mật khẩu mới tối thiểu 6 ký tự' });
        target.passwordHash = hashPassword(body.newPassword);
        target.tokenVersion = Number(target.tokenVersion || 1) + 1;
        if (typeof body.mustChangePassword === 'boolean') target.mustChangePassword = body.mustChangePassword;
        if (target.id === currentUser.id) refreshedToken = signToken(target);
      } else if (typeof body.mustChangePassword === 'boolean') {
        target.mustChangePassword = body.mustChangePassword;
      }

      if (typeof body.active === 'boolean') {
        if (target.roleType === 'super_admin' && body.active === false) {
          return sendJson(res, 400, { error: 'Không thể khóa tài khoản Quản lý 1 (Quản trị tối cao)' });
        }
        target.active = body.active;
        if (!target.active) target.tokenVersion = Number(target.tokenVersion || 1) + 1;
      }

      addActivity(currentUser.id, `cập nhật tài khoản ${target.name} (${target.username})`);
      await commitAndBroadcast({ reason: 'user_updated', actorId: currentUser.id, actorName: currentUser.name });
      return sendJson(res, 200, { user: sanitizeUser(target, true), token: refreshedToken, revision: db.revision });
    }

    if (method === 'DELETE') {
      if (targetIsMgr) return sendJson(res, 400, { error: 'Không thể xóa 03 tài khoản Quản lý cốt lõi của hệ thống' });
      db.users = db.users.filter(u => u.id !== target.id);
      addActivity(currentUser.id, `xóa tài khoản nhân viên ${target.name} (${target.username})`);
      await commitAndBroadcast({ reason: 'user_deleted', actorId: currentUser.id, actorName: currentUser.name });
      return sendJson(res, 200, { ok: true, revision: db.revision });
    }
  }

  // --- DEPARTMENTS & SETTINGS ---
  if (pathname === '/api/departments' && method === 'PUT') {
    if (!isMgr) return sendJson(res, 403, { error: 'Chỉ Ban Quản lý mới được chỉnh sửa phòng ban' });
    let body;
    try { body = await readJsonBody(req, 64 * 1024); }
    catch { return sendJson(res, 400, { error: 'Dữ liệu không hợp lệ' }); }
    if (!Array.isArray(body.departments) || !body.departments.length) {
      return sendJson(res, 400, { error: 'Cần ít nhất 1 phòng ban' });
    }
    db.departments = body.departments.map(d => String(d).trim()).filter(Boolean);
    await commitAndBroadcast({ reason: 'departments_updated', actorId: currentUser.id, actorName: currentUser.name });
    return sendJson(res, 200, { departments: db.departments, revision: db.revision });
  }

  if (pathname === '/api/settings' && method === 'PUT') {
    if (!isMgr) return sendJson(res, 403, { error: 'Chỉ Ban Quản lý mới được đổi cài đặt hệ thống' });
    let body;
    try { body = await readJsonBody(req, 64 * 1024); }
    catch { return sendJson(res, 400, { error: 'Dữ liệu không hợp lệ' }); }
    db.settings = {
      requireManagerApproval: typeof body.requireManagerApproval === 'boolean' ? body.requireManagerApproval : db.settings.requireManagerApproval,
      allowEmployeeCreateTask: typeof body.allowEmployeeCreateTask === 'boolean' ? body.allowEmployeeCreateTask : db.settings.allowEmployeeCreateTask,
      employeeSeeCompanyTasks: typeof body.employeeSeeCompanyTasks === 'boolean' ? body.employeeSeeCompanyTasks : db.settings.employeeSeeCompanyTasks
    };
    await commitAndBroadcast({ reason: 'settings_updated', actorId: currentUser.id, actorName: currentUser.name });
    return sendJson(res, 200, { settings: db.settings, revision: db.revision });
  }

  // --- ZALO CONFIG & LOGS ---
  if (pathname === '/api/zalo-config' && method === 'PUT') {
    if (!isMgr) return sendJson(res, 403, { error: 'Chỉ Ban Quản lý mới được cấu hình Zalo 07:30' });
    let body;
    try { body = await readJsonBody(req, 64 * 1024); }
    catch { return sendJson(res, 400, { error: 'Dữ liệu không hợp lệ' }); }
    if (body.zaloConfig && typeof body.zaloConfig === 'object') {
      db.zaloConfig = { ...db.zaloConfig, ...body.zaloConfig };
    }
    if (body.newLog && typeof body.newLog === 'object') {
      db.zaloLogs.unshift(body.newLog);
      if (db.zaloLogs.length > 30) db.zaloLogs = db.zaloLogs.slice(0, 30);
    }
    await commitAndBroadcast({ reason: 'zalo_updated', actorId: currentUser.id, actorName: currentUser.name });
    return sendJson(res, 200, { zaloConfig: db.zaloConfig, zaloLogs: db.zaloLogs, revision: db.revision });
  }

  // --- BACKUP / RESTORE JSON ---
  if (pathname === '/api/export/json' && method === 'GET') {
    if (!isMgr) return sendJson(res, 403, { error: 'Chỉ Ban Quản lý mới có quyền sao lưu dữ liệu' });
    return sendJson(res, 200, { exportedAt: nowIso(), company: 'Công ty TNHH Vitera', data: db });
  }

  if (pathname === '/api/import/json' && method === 'POST') {
    if (!isSuper) return sendJson(res, 403, { error: 'Chỉ Quản lý 1 (Quản trị tối cao) mới có quyền khôi phục bản sao lưu' });
    let body;
    try { body = await readJsonBody(req, 12 * 1024 * 1024); }
    catch { return sendJson(res, 400, { error: 'Tệp sao lưu không hợp lệ' }); }
    const incoming = body && body.data ? body.data : body;
    if (!incoming || !Array.isArray(incoming.users) || !Array.isArray(incoming.tasks)) {
      return sendJson(res, 400, { error: 'Định dạng JSON không đúng cấu trúc Vitera Work' });
    }
    const prevSecret = db.authSecret;
    db = normalizeDb(incoming);
    db.authSecret = db.authSecret || prevSecret;
    addActivity(currentUser.id, 'khôi phục toàn bộ dữ liệu từ bản sao lưu JSON');
    await commitAndBroadcast({ reason: 'db_restored', actorId: currentUser.id, actorName: currentUser.name });
    return sendJson(res, 200, { ok: true, revision: db.revision });
  }

  return sendJson(res, 404, { error: 'Không tìm thấy API' });
}

// =========================================================
// STATIC FILE SERVER (PWA SHELL)
// =========================================================
function serveStatic(req, res, urlObj) {
  let relPath = decodeURIComponent(urlObj.pathname);
  if (relPath === '/') relPath = '/index.html';
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    const fallback = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(fallback)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      return fs.createReadStream(fallback).pipe(res);
    }
    res.writeHead(404);
    return res.end('Not found');
  }

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = ext === '.html' || safePath === '/sw.js' ? 'no-cache' : 'public, max-age=86400';
  res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': cacheControl });
  fs.createReadStream(fullPath).pipe(res);
}

// =========================================================
// BOOT SERVER AFTER DURABLE STORAGE LOADS
// =========================================================
async function start() {
  db = await initStorageAndLoadDb();
  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      handleApi(req, res, urlObj).catch(err => {
        console.error('API Error:', err);
        sendJson(res, 500, { error: 'Lỗi hệ thống nội bộ' });
      });
    } else {
      serveStatic(req, res, urlObj);
    }
  });

  server.listen(PORT, HOST, () => {
    const info = getStorageInfo();
    console.log(`Vitera Work PWA v2.1 running at http://${HOST}:${PORT}`);
    console.log(`Storage: ${info.label} (persistent=${info.persistent})`);
  });
}

start().catch(err => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});

/**
 * Supermarket Management System - Role-Based Access Control (ACL) & Authentication Module
 * Separate Administrator and Staff accounts, granular ACL permissions, and 3-Security-Question recovery.
 */

window.SMS = window.SMS || {};

(function () {
  // Granular Staff ACL Permissions (settings:mart is strictly Administrator-only and never assignable to staff)
  const PERMISSIONS = [
    { key: 'dashboard:view', label: 'Dashboard Overview', desc: 'View live revenue KPIs, charts & alerts' },
    { key: 'pos:access', label: 'POS / Billing Terminal', desc: 'Scan barcodes, bill customers & issue receipts' },
    { key: 'products:view', label: 'View Products & Rates', desc: 'Browse product catalog, barcodes & pricing' },
    { key: 'products:manage', label: 'Add / Edit / Delete Products', desc: 'Create products, update PKR rates & remove items' },
    { key: 'categories:manage', label: 'Manage Categories', desc: 'Add, edit or remove store departments' },
    { key: 'barcode:access', label: 'Barcode Labels', desc: 'Generate and print Code-128 shelf labels' },
    { key: 'inventory:view', label: 'View Inventory & Valuation', desc: 'View stock counts, alerts & movement logs' },
    { key: 'inventory:adjust', label: 'Adjust Stock Levels', desc: 'Perform manual stock count reconciliations' },
    { key: 'purchases:manage', label: 'Purchases & Restock', desc: 'Create supplier POs and receive deliveries' },
    { key: 'suppliers:manage', label: 'Suppliers Directory', desc: 'Add, edit or delete supplier accounts' },
    { key: 'customers:manage', label: 'Customer Management', desc: 'Add, edit or manage customer profiles' },
    { key: 'discounts:manage', label: 'Discounts & Coupons', desc: 'Create and toggle promo codes' },
    { key: 'invoices:view', label: 'View & Print Invoices', desc: 'View sales history and print receipts' },
    { key: 'invoices:delete', label: 'Void / Delete Invoices', desc: 'Delete sales bills and restore stock' },
    { key: 'reports:view', label: 'Reports & CSV Export', desc: 'Run profit, stock & cashier reports' },
    { key: 'employees:manage', label: 'Staff Profiles (Non-Auth)', desc: 'View/edit basic staff directory info' }
  ];

  const ASSIGNABLE_PERM_KEYS = PERMISSIONS.map(p => p.key);

  const ROLE_PRESETS = {
    'Head Cashier': ['dashboard:view', 'pos:access', 'products:view', 'barcode:access', 'customers:manage', 'discounts:manage', 'invoices:view'],
    'Store Manager': ['dashboard:view', 'pos:access', 'products:view', 'products:manage', 'categories:manage', 'barcode:access', 'inventory:view', 'inventory:adjust', 'purchases:manage', 'suppliers:manage', 'customers:manage', 'discounts:manage', 'invoices:view', 'invoices:delete', 'reports:view'],
    'Manager': ['dashboard:view', 'pos:access', 'products:view', 'products:manage', 'categories:manage', 'barcode:access', 'inventory:view', 'inventory:adjust', 'purchases:manage', 'suppliers:manage', 'customers:manage', 'discounts:manage', 'invoices:view', 'invoices:delete', 'reports:view'],
    'Cashier': ['pos:access', 'products:view', 'customers:manage', 'invoices:view'],
    'Inventory Manager': ['dashboard:view', 'products:view', 'products:manage', 'categories:manage', 'barcode:access', 'inventory:view', 'inventory:adjust', 'purchases:manage', 'suppliers:manage'],
    'Salesperson': ['pos:access', 'products:view', 'customers:manage', 'invoices:view']
  };

  const VIEW_PERMISSIONS = {
    dashboard: 'dashboard:view',
    sales: 'pos:access',
    products: 'products:view',
    categories: 'categories:manage',
    barcode: 'barcode:access',
    inventory: 'inventory:view',
    purchases: 'purchases:manage',
    suppliers: 'suppliers:manage',
    customers: 'customers:manage',
    employees: 'employees:manage',
    discounts: 'discounts:manage',
    invoices: 'invoices:view',
    reports: 'reports:view',
    settings: 'settings:mart'
  };

  // Curated Pakistani/Personal Security Questions for Administrator Password Recovery
  const SECURITY_QUESTIONS = [
    'What was the name of your first school or college?',
    'What is your mother\'s or father\'s hometown (city)?',
    'What was your childhood nickname or favorite Pakistani dish?',
    'What is the name of your favorite teacher or mentor?',
    'What is the name of the street or area where you grew up?',
    'What was the model or color of your first mobile phone or bike?',
    'What is your favorite Eid memory or birth city?'
  ];

  // In-memory auth session & recovery state (intentionally not persisted in localStorage)
  let currentSession = null;
  let authToken = null;
  let onAuthenticatedCallback = null;
  let loadedQuestionsAdmin = false;
  let recoveryToken = null;
  let authStatus = {
    adminConfigured: false,
    adminSummary: {
      fullName: '',
      username: '',
      configured: false,
      hasSecurityQuestions: false,
      securityQuestionTexts: []
    },
    staffList: []
  };

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeAcl(aclList) {
    if (!Array.isArray(aclList)) return [];
    const allowed = new Set(ASSIGNABLE_PERM_KEYS);
    return Array.from(new Set(aclList.filter(p => allowed.has(p))));
  }

  function normalizeSecurityAnswer(ans) {
    return String(ans || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function clearRecoveryState() {
    recoveryToken = null;
    loadedQuestionsAdmin = false;
  }

  const LOCAL_ADMIN_KEY = 'SMS_local_admin_v1';
  let backendMode = 'auto'; // 'auto' | 'server' | 'local'
  const localRecoveryTokens = new Map();
  const localForgotAttempts = { failures: 0, cooldownUntil: 0 };

  function generateLocalSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    }
    return Math.random().toString(16).slice(2) + Date.now().toString(16);
  }

  function sha256PureJs(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = '';
    const words = [];
    const asciiBitLength = ascii.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];
        const a = hash[0];
        const e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j >= 0; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  function hashLocalSecret(secret, salt) {
    let acc = `${salt}:${secret}:almadina-mart-v1`;
    for (let i = 0; i < 64; i++) {
      acc = sha256PureJs(`${salt}:${acc}`);
    }
    return acc;
  }

  function verifyLocalSecret(secret, salt, expectedHash) {
    if (!secret || !salt || !expectedHash) return false;
    return hashLocalSecret(secret, salt) === expectedHash;
  }

  function getLocalAdminRecord() {
    try {
      const raw = localStorage.getItem(LOCAL_ADMIN_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.passwordHash ? parsed : null;
    } catch {
      return null;
    }
  }

  function saveLocalAdminRecord(record) {
    localStorage.setItem(LOCAL_ADMIN_KEY, JSON.stringify(record));
  }

  function hasLocalSecurityQuestions(admin) {
    return Boolean(
      admin &&
      Array.isArray(admin.securityQuestions) &&
      admin.securityQuestions.length === 3 &&
      admin.securityQuestions.every(q => q && q.question && q.answerSalt && q.answerHash)
    );
  }

  function getLocalEmployees() {
    return SMS.Storage ? SMS.Storage.getAll(SMS.Storage.collections.EMPLOYEES) : [];
  }

  function saveLocalEmployees(list) {
    if (SMS.Storage && SMS.Storage.setSilent) {
      SMS.Storage.setSilent(SMS.Storage.collections.EMPLOYEES, list);
    }
  }

  function handleLocalApi(url, options = {}) {
    const body = options.body ? JSON.parse(options.body) : {};
    const admin = getLocalAdminRecord();
    const employees = getLocalEmployees();

    if (url === '/api/auth/status') {
      return {
        ok: true,
        status: 200,
        adminConfigured: Boolean(admin && admin.passwordHash),
        adminSummary: admin
          ? {
              fullName: admin.fullName,
              username: admin.username,
              configured: true,
              hasSecurityQuestions: hasLocalSecurityQuestions(admin)
            }
          : {
              fullName: '',
              username: '',
              configured: false,
              hasSecurityQuestions: false
            },
        staffList: employees.map(e => ({
          id: e.id,
          fullName: e.fullName,
          username: e.username || '',
          role: e.role,
          status: e.status,
          hasLogin: Boolean(e.hasLogin && e.passwordHash)
        }))
      };
    }

    if (url === '/api/auth/setup-admin') {
      if (admin && admin.passwordHash) {
        return { ok: false, status: 409, message: 'Administrator account is already configured. Please sign in.' };
      }
      const fullName = String(body.fullName || 'Sarmad Ali').trim() || 'Sarmad Ali';
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const qs = Array.isArray(body.securityQuestions) ? body.securityQuestions : [];

      if (username.length < 3) return { ok: false, status: 400, message: 'Administrator username must be at least 3 characters.' };
      if (password.length < 6) return { ok: false, status: 400, message: 'Administrator password must be at least 6 characters.' };
      if (qs.length !== 3) return { ok: false, status: 400, message: 'Please provide 3 security questions and answers.' };
      if (employees.some(e => (e.username || '').toLowerCase() === username.toLowerCase())) {
        return { ok: false, status: 400, message: 'Username already belongs to a Staff member.' };
      }

      const adminSalt = generateLocalSalt();
      const secRecords = qs.map(item => {
        const aSalt = generateLocalSalt();
        return {
          question: String(item.question || '').trim(),
          answerSalt: aSalt,
          answerHash: hashLocalSecret(normalizeSecurityAnswer(item.answer), aSalt)
        };
      });

      saveLocalAdminRecord({
        id: 'ADMIN-01',
        fullName,
        username,
        passwordSalt: adminSalt,
        passwordHash: hashLocalSecret(password, adminSalt),
        securityQuestions: secRecords
      });

      if (body.quickStaff && body.quickStaff.enabled && employees.length > 0) {
        const nextList = employees.slice();
        const targetIdx = nextList.findIndex(e => e.id === 'EMP-01') !== -1 ? nextList.findIndex(e => e.id === 'EMP-01') : 0;
        const sSalt = generateLocalSalt();
        nextList[targetIdx] = {
          ...nextList[targetIdx],
          username: String(body.quickStaff.username || '').trim(),
          hasLogin: true,
          passwordSalt: sSalt,
          passwordHash: hashLocalSecret(String(body.quickStaff.password || ''), sSalt)
        };
        saveLocalEmployees(nextList);
      }

      return {
        ok: true,
        status: 200,
        token: 'LOCAL_SESSION',
        session: { type: 'admin', id: 'ADMIN-01', username, fullName, role: 'Administrator', acl: ['*'] }
      };
    }

    if (url === '/api/auth/login-admin') {
      if (!admin || !admin.passwordHash) {
        return { ok: false, status: 404, code: 'ADMIN_NOT_CONFIGURED', message: 'Administrator account is not set up yet.' };
      }
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const ok = username.toLowerCase() === admin.username.toLowerCase() && verifyLocalSecret(password, admin.passwordSalt, admin.passwordHash);
      if (!ok) {
        if (employees.some(e => (e.username || '').toLowerCase() === username.toLowerCase())) {
          return { ok: false, status: 401, message: 'That is a Staff account. Please go back and choose "Staff Access".' };
        }
        return { ok: false, status: 401, message: 'Invalid Administrator username or password.' };
      }
      return {
        ok: true,
        status: 200,
        token: 'LOCAL_SESSION',
        session: { type: 'admin', id: 'ADMIN-01', username: admin.username, fullName: admin.fullName, role: 'Administrator', acl: ['*'] }
      };
    }

    if (url === '/api/auth/login-staff') {
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      if (admin && admin.username.toLowerCase() === username.toLowerCase()) {
        return { ok: false, status: 401, message: 'Administrator credentials cannot sign into Staff Access. Choose "Administrator Access".' };
      }
      const staff = employees.find(e => (e.username || '').toLowerCase() === username.toLowerCase());
      if (!staff) return { ok: false, status: 404, message: 'Selected Staff account was not found.' };
      if (!staff.hasLogin || !staff.passwordHash) {
        return { ok: false, status: 403, message: `Password has not been set yet for ${staff.fullName}. Ask the Administrator to set a password in Staff Management.` };
      }
      if (staff.status !== 'Active') {
        return { ok: false, status: 403, message: 'This Staff account is marked Inactive. Contact the Administrator.' };
      }
      if (!verifyLocalSecret(password, staff.passwordSalt, staff.passwordHash)) {
        return { ok: false, status: 401, message: 'Incorrect Staff password.' };
      }
      const acl = sanitizeAcl(staff.acl);
      return {
        ok: true,
        status: 200,
        token: 'LOCAL_SESSION',
        session: {
          type: 'staff',
          id: staff.id,
          username: staff.username,
          fullName: staff.fullName,
          role: staff.role || 'Staff',
          acl: acl.length > 0 ? acl : (ROLE_PRESETS[staff.role] || ROLE_PRESETS['Cashier'])
        }
      };
    }

    if (url === '/api/auth/forgot/load-questions') {
      if (!admin) return { ok: false, status: 404, code: 'ADMIN_NOT_CONFIGURED', message: 'No Administrator account exists yet.' };
      const username = String(body.username || '').trim();
      if (!username || username.toLowerCase() !== admin.username.toLowerCase()) {
        return { ok: false, status: 404, message: 'No Administrator account matches that username.' };
      }
      if (!hasLocalSecurityQuestions(admin)) {
        return { ok: false, status: 400, message: '3 Security Questions are not configured on this Administrator account yet.' };
      }
      return { ok: true, status: 200, questions: admin.securityQuestions.map(q => q.question) };
    }

    if (url === '/api/auth/forgot/verify-questions') {
      if (!admin || !hasLocalSecurityQuestions(admin)) {
        return { ok: false, status: 400, message: '3 Security Questions are not configured for this Administrator account.' };
      }
      const now = Date.now();
      if (now < localForgotAttempts.cooldownUntil) {
        return { ok: false, status: 429, message: `Too many incorrect answers. Please wait ${Math.ceil((localForgotAttempts.cooldownUntil - now) / 1000)}s before trying again.` };
      }
      const answers = Array.isArray(body.answers) ? body.answers.map(normalizeSecurityAnswer) : [];
      const qs = admin.securityQuestions;
      const allMatch =
        answers.length === 3 &&
        verifyLocalSecret(answers[0], qs[0].answerSalt, qs[0].answerHash) &&
        verifyLocalSecret(answers[1], qs[1].answerSalt, qs[1].answerHash) &&
        verifyLocalSecret(answers[2], qs[2].answerSalt, qs[2].answerHash);

      if (!allMatch) {
        localForgotAttempts.failures += 1;
        if (localForgotAttempts.failures >= 5) {
          localForgotAttempts.cooldownUntil = now + 30000;
          localForgotAttempts.failures = 0;
          return { ok: false, status: 429, message: '5 incorrect verification attempts. Please wait 30 seconds before trying again.' };
        }
        return { ok: false, status: 401, message: `One or more security question answers did not match (${5 - localForgotAttempts.failures} attempt(s) left before cooldown).` };
      }
      localForgotAttempts.failures = 0;
      const token = generateLocalSalt();
      localRecoveryTokens.set(token, { username: admin.username, expiresAt: now + 600000 });
      return { ok: true, status: 200, recoveryToken: token };
    }

    if (url === '/api/auth/forgot/reset') {
      const rec = localRecoveryTokens.get(body.recoveryToken);
      if (!rec || Date.now() > rec.expiresAt) {
        return { ok: false, status: 401, message: 'Recovery session expired. Please verify your 3 Security Questions again.' };
      }
      if (!admin || String(body.newPassword || '').length < 6) {
        return { ok: false, status: 400, message: 'New Administrator password must be at least 6 characters.' };
      }
      const nextSalt = generateLocalSalt();
      saveLocalAdminRecord({
        ...admin,
        passwordSalt: nextSalt,
        passwordHash: hashLocalSecret(String(body.newPassword), nextSalt)
      });
      localRecoveryTokens.delete(body.recoveryToken);
      return { ok: true, status: 200, username: admin.username };
    }

    if (url === '/api/auth/admin-credentials') {
      if (!admin || !verifyLocalSecret(String(body.currentPassword || ''), admin.passwordSalt, admin.passwordHash)) {
        return { ok: false, status: 401, message: 'Current Administrator password is incorrect.' };
      }
      const fullName = String(body.fullName || admin.fullName).trim() || admin.fullName;
      const username = String(body.username || '').trim();
      const newPassword = String(body.newPassword || '');
      if (username.length < 3) return { ok: false, status: 400, message: 'Administrator username must be at least 3 characters.' };
      if (employees.some(e => (e.username || '').toLowerCase() === username.toLowerCase())) {
        return { ok: false, status: 400, message: 'Username already belongs to a Staff account.' };
      }
      let nextSalt = admin.passwordSalt;
      let nextHash = admin.passwordHash;
      if (newPassword) {
        if (newPassword.length < 6) return { ok: false, status: 400, message: 'New Administrator password must be at least 6 characters.' };
        nextSalt = generateLocalSalt();
        nextHash = hashLocalSecret(newPassword, nextSalt);
      }
      saveLocalAdminRecord({ ...admin, fullName, username, passwordSalt: nextSalt, passwordHash: nextHash });
      return {
        ok: true,
        status: 200,
        adminSummary: { fullName, username, configured: true, hasSecurityQuestions: hasLocalSecurityQuestions(admin) }
      };
    }

    if (url === '/api/auth/recovery-questions') {
      if (!admin || !verifyLocalSecret(String(body.currentPassword || ''), admin.passwordSalt, admin.passwordHash)) {
        return { ok: false, status: 401, message: 'Current Administrator password is incorrect.' };
      }
      const items = Array.isArray(body.questions) ? body.questions : [];
      if (items.length !== 3) return { ok: false, status: 400, message: 'All 3 security questions are required.' };
      const existingQs = admin.securityQuestions || [];
      const nextQs = [];
      for (let i = 0; i < 3; i++) {
        const qText = String(items[i]?.question || '').trim();
        const ans = normalizeSecurityAnswer(items[i]?.answer);
        if (ans) {
          if (ans.length < 2) return { ok: false, status: 400, message: `Answer ${i + 1} must be at least 2 characters.` };
          const aSalt = generateLocalSalt();
          nextQs.push({ question: qText, answerSalt: aSalt, answerHash: hashLocalSecret(ans, aSalt) });
        } else if (existingQs[i] && existingQs[i].question === qText && existingQs[i].answerHash) {
          nextQs.push(existingQs[i]);
        } else {
          return { ok: false, status: 400, message: `Please enter Answer ${i + 1} for Security Question ${i + 1}.` };
        }
      }
      saveLocalAdminRecord({ ...admin, securityQuestions: nextQs });
      return { ok: true, status: 200 };
    }

    if (url === '/api/auth/staff-credentials') {
      const idx = employees.findIndex(e => e.id === body.employeeId);
      if (idx === -1) return { ok: false, status: 404, message: 'Staff member not found.' };
      const emp = employees[idx];
      const cleanUsername = String(body.username || '').trim();
      const newPassword = String(body.newPassword || '');
      if (cleanUsername.length < 3) return { ok: false, status: 400, message: 'Staff username must be at least 3 characters.' };
      if (admin && admin.username.toLowerCase() === cleanUsername.toLowerCase()) {
        return { ok: false, status: 400, message: 'Username cannot match the Administrator username.' };
      }
      const conflict = employees.find(e => e.id !== emp.id && (e.username || '').toLowerCase() === cleanUsername.toLowerCase());
      if (conflict) return { ok: false, status: 400, message: `Username "${cleanUsername}" is already assigned to ${conflict.fullName}.` };

      let nextHasLogin = Boolean(emp.hasLogin && emp.passwordHash);
      let nextSalt = emp.passwordSalt || '';
      let nextHash = emp.passwordHash || '';
      if (newPassword) {
        nextSalt = generateLocalSalt();
        nextHash = hashLocalSecret(newPassword, nextSalt);
        nextHasLogin = true;
      }
      const updatedEmp = {
        ...emp,
        username: cleanUsername,
        role: body.role || emp.role,
        acl: sanitizeAcl(body.acl),
        hasLogin: nextHasLogin,
        passwordSalt: nextSalt,
        passwordHash: nextHash
      };
      const nextList = employees.slice();
      nextList[idx] = updatedEmp;
      saveLocalEmployees(nextList);
      return { ok: true, status: 200, employee: updatedEmp };
    }

    return { ok: false, status: 404, message: 'Action unavailable.' };
  }

  async function apiRequest(url, options = {}) {
    if (backendMode === 'local' || window.location.protocol === 'file:') {
      backendMode = 'local';
      return handleLocalApi(url, options);
    }

    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    if (authToken && authToken !== 'LOCAL_SESSION') {
      headers['X-Mart-Session'] = authToken;
    }

    try {
      const res = await fetch(url, {
        ...options,
        headers
      });

      const contentType = String(res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json') || (res.status === 404 && url === '/api/auth/status') || res.status === 405 || res.status === 501) {
        backendMode = 'local';
        return handleLocalApi(url, options);
      }

      const data = await res.json().catch(() => null);
      if (!data || typeof data !== 'object') {
        backendMode = 'local';
        return handleLocalApi(url, options);
      }

      backendMode = 'server';
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          ...data,
          message: data.message || `Request failed (${res.status})`
        };
      }

      return {
        ok: true,
        status: res.status,
        ...data
      };
    } catch {
      backendMode = 'local';
      return handleLocalApi(url, options);
    }
  }

  const Auth = {
    PERMISSIONS,
    ROLE_PRESETS,
    VIEW_PERMISSIONS,
    escapeHtml,

    async init(onReadyCallback) {
      onAuthenticatedCallback = onReadyCallback;
      try {
        const RESET_FLAG = 'SMS_FRESH_ACCOUNT_RESET_V2';
        if (!localStorage.getItem(RESET_FLAG)) {
          localStorage.removeItem(LOCAL_ADMIN_KEY);
          localStorage.removeItem('SMS_authAdmin');
          const emps = getLocalEmployees();
          if (Array.isArray(emps) && emps.length > 0) {
            const clearedEmps = emps.map(e => ({
              ...e,
              hasLogin: false,
              passwordSalt: '',
              passwordHash: ''
            }));
            saveLocalEmployees(clearedEmps);
          }
          localStorage.setItem(RESET_FLAG, 'true');
        }
      } catch (e) {
        // ignore storage errors
      }
      this.bindGateEvents();
      this.bindSecurityEvents();

      await this.refreshAuthStatus();
      if (backendMode === 'server') {
        try {
          localStorage.removeItem('SMS_authAdmin');
        } catch (e) {}
      }
      this.openAccessGate();
    },

    async refreshAuthStatus() {
      try {
        const res = await apiRequest('/api/auth/status', { method: 'GET' });
        if (res.ok) {
          authStatus = {
            adminConfigured: Boolean(res.adminConfigured),
            adminSummary: res.adminSummary || authStatus.adminSummary,
            staffList: Array.isArray(res.staffList) ? res.staffList : []
          };
          return authStatus;
        }
      } catch (e) {
        console.warn('Could not fetch portal status:', e);
      }

      const cachedEmployees = SMS.Storage ? SMS.Storage.getAll(SMS.Storage.collections.EMPLOYEES) : [];
      authStatus.staffList = cachedEmployees.map(e => ({
        id: e.id,
        fullName: e.fullName,
        username: e.username || '',
        role: e.role,
        status: e.status,
        hasLogin: Boolean(e.hasLogin)
      }));
      return authStatus;
    },

    getSession() {
      return currentSession;
    },

    getAuthToken() {
      return authToken;
    },

    isAuthenticated() {
      return !!(currentSession && authToken);
    },

    isAdmin() {
      return !!(currentSession && currentSession.type === 'admin');
    },

    getAdminSummary() {
      return authStatus.adminSummary || {
        fullName: '',
        username: '',
        configured: false,
        hasSecurityQuestions: false
      };
    },

    can(permissionKey) {
      if (!currentSession) return false;
      if (currentSession.type === 'admin') return true;
      if (permissionKey === 'settings:mart') return false;
      return Array.isArray(currentSession.acl) && currentSession.acl.includes(permissionKey);
    },

    canView(viewId) {
      if (!currentSession) return false;
      if (currentSession.type === 'admin') return true;
      const requiredPerm = VIEW_PERMISSIONS[viewId];
      if (!requiredPerm) return false;
      return this.can(requiredPerm);
    },

    getFirstAllowedView() {
      if (this.isAdmin()) return 'dashboard';
      const order = [
        'dashboard', 'sales', 'products', 'inventory', 'invoices',
        'customers', 'discounts', 'barcode', 'categories', 'purchases',
        'suppliers', 'reports', 'employees'
      ];
      for (const v of order) {
        if (this.canView(v)) return v;
      }
      return 'sales';
    },

    requireAdmin(actionLabel = 'perform this action') {
      if (!this.isAdmin()) {
        if (SMS.App && SMS.App.showToast) {
          SMS.App.showToast(`Administrator access required to ${actionLabel}.`, 'error');
        }
        return false;
      }
      return true;
    },

    requirePermission(permKey, actionLabel = 'perform this action') {
      if (!this.can(permKey)) {
        if (SMS.App && SMS.App.showToast) {
          SMS.App.showToast(`Access denied: Your role lacks permission to ${actionLabel}.`, 'error');
        }
        return false;
      }
      return true;
    },

    openAccessGate() {
      const overlay = document.getElementById('auth-gate-overlay');
      if (!overlay) return;

      this.showGateStep('selector');
      this.updateSelectorBadges();
      overlay.classList.add('active');
    },

    closeAccessGate() {
      const overlay = document.getElementById('auth-gate-overlay');
      if (overlay) overlay.classList.remove('active');
    },

    updateSelectorBadges() {
      const adminBadge = document.getElementById('auth-admin-status-badge');
      if (adminBadge) {
        adminBadge.textContent = authStatus.adminConfigured
          ? 'Configured • Username & Password Protected'
          : 'First-Run Setup • Create Admin Credentials';
      }

      const staffList = Array.isArray(authStatus.staffList) ? authStatus.staffList : [];
      const activeStaffWithLogin = staffList.filter(e => e.status === 'Active' && e.hasLogin);
      const staffBadge = document.getElementById('auth-staff-status-badge');
      if (staffBadge) {
        staffBadge.textContent = activeStaffWithLogin.length > 0
          ? `${activeStaffWithLogin.length} Active Staff Account(s) Ready`
          : 'No Staff Passwords Set Yet (Setup via Admin)';
      }
    },

    showGateStep(step, opts = {}) {
      const selectorEl = document.getElementById('auth-step-selector');
      const adminSetupEl = document.getElementById('auth-step-admin-setup');
      const adminLoginEl = document.getElementById('auth-step-admin-login');
      const adminForgotEl = document.getElementById('auth-step-admin-forgot');
      const staffLoginEl = document.getElementById('auth-step-staff-login');
      const errorBox = document.getElementById('auth-gate-error');
      const successBox = document.getElementById('auth-gate-success');

      if (errorBox) {
        errorBox.style.display = 'none';
        errorBox.textContent = '';
      }
      if (successBox && !opts.keepSuccess) {
        successBox.style.display = 'none';
        successBox.textContent = '';
      }

      if (step !== 'admin-forgot') {
        clearRecoveryState();
      }

      [selectorEl, adminSetupEl, adminLoginEl, adminForgotEl, staffLoginEl].forEach(el => {
        if (el) el.style.display = 'none';
      });

      if (step === 'selector' && selectorEl) {
        selectorEl.style.display = 'block';
        this.updateSelectorBadges();
      } else if (step === 'admin-setup' && adminSetupEl) {
        adminSetupEl.style.display = 'block';
        const setupForm = document.getElementById('admin-setup-form');
        if (setupForm) setupForm.reset();
        this.populateSecurityQuestionSelects('setup');
        const firstInput = document.getElementById('setup-admin-fullname') || document.getElementById('setup-admin-username');
        if (firstInput) setTimeout(() => firstInput.focus(), 50);
      } else if (step === 'admin-login' && adminLoginEl) {
        adminLoginEl.style.display = 'block';
        const form = document.getElementById('admin-login-form');
        if (form) form.reset();
        const uInput = document.getElementById('admin-login-username');
        if (opts.prefillUsername && uInput) {
          uInput.value = opts.prefillUsername;
          const pInput = document.getElementById('admin-login-password');
          if (pInput) setTimeout(() => pInput.focus(), 50);
        } else if (uInput) {
          setTimeout(() => uInput.focus(), 50);
        }
      } else if (step === 'admin-forgot' && adminForgotEl) {
        adminForgotEl.style.display = 'block';
      } else if (step === 'staff-login' && staffLoginEl) {
        staffLoginEl.style.display = 'block';
        const form = document.getElementById('staff-login-form');
        if (form) form.reset();
        this.populateStaffUsernameDropdown();
        this.renderStaffAccountHints();
        const uSelect = document.getElementById('staff-login-username');
        if (uSelect) setTimeout(() => uSelect.focus(), 50);
      }
    },

    showGateError(msg) {
      const successBox = document.getElementById('auth-gate-success');
      if (successBox) {
        successBox.style.display = 'none';
        successBox.textContent = '';
      }
      const errorBox = document.getElementById('auth-gate-error');
      if (errorBox) {
        errorBox.textContent = msg;
        errorBox.style.display = 'block';
      }
    },

    showGateSuccess(msg) {
      const errorBox = document.getElementById('auth-gate-error');
      if (errorBox) {
        errorBox.style.display = 'none';
        errorBox.textContent = '';
      }
      const successBox = document.getElementById('auth-gate-success');
      if (successBox) {
        successBox.textContent = msg;
        successBox.style.display = 'block';
      }
    },

    clearGateBanners() {
      ['auth-gate-error', 'auth-gate-success'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.style.display = 'none';
          el.textContent = '';
        }
      });
    },

    populateSecurityQuestionSelects(prefix, existingQuestions = null) {
      const ids = [`${prefix}-sec-q1`, `${prefix}-sec-q2`, `${prefix}-sec-q3`];
      ids.forEach((id, idx) => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = '';
        const selectedVal = existingQuestions && existingQuestions[idx] && existingQuestions[idx].question
          ? existingQuestions[idx].question
          : SECURITY_QUESTIONS[idx];

        const pool = SECURITY_QUESTIONS.includes(selectedVal)
          ? SECURITY_QUESTIONS
          : [selectedVal, ...SECURITY_QUESTIONS];

        pool.forEach(qText => {
          const opt = document.createElement('option');
          opt.value = qText;
          opt.textContent = qText;
          if (qText === selectedVal) opt.selected = true;
          sel.appendChild(opt);
        });
      });
    },

    async openAdminForgotFlow() {
      await this.refreshAuthStatus();
      if (!authStatus.adminConfigured) {
        this.showGateStep('admin-setup');
        this.showGateError('No Administrator account exists yet. Create your Administrator account below.');
        return;
      }

      clearRecoveryState();
      this.showGateStep('admin-forgot');

      ['admin-forgot-load-q-form', 'admin-forgot-questions-form', 'admin-forgot-reset-form'].forEach(id => {
        const f = document.getElementById(id);
        if (f) f.reset();
      });

      const qPanel = document.getElementById('forgot-panel-questions');
      const qForm = document.getElementById('admin-forgot-questions-form');
      const resetPanel = document.getElementById('forgot-panel-reset');

      if (qPanel) qPanel.style.display = 'block';
      if (qForm) qForm.style.display = 'none';
      if (resetPanel) resetPanel.style.display = 'none';

      const typedUser = (document.getElementById('admin-login-username')?.value || '').trim();
      const qUserEl = document.getElementById('forgot-q-username');
      if (qUserEl) {
        if (typedUser) qUserEl.value = typedUser;
        setTimeout(() => qUserEl.focus(), 40);
      }
    },

    async handleLoadSecurityQuestions() {
      this.clearGateBanners();
      const username = (document.getElementById('forgot-q-username')?.value || '').trim();
      const res = await apiRequest('/api/auth/forgot/load-questions', {
        method: 'POST',
        body: JSON.stringify({ username })
      });

      if (!res.ok) {
        loadedQuestionsAdmin = false;
        const qForm = document.getElementById('admin-forgot-questions-form');
        if (qForm) qForm.style.display = 'none';
        if (res.code === 'ADMIN_NOT_CONFIGURED') {
          this.showGateStep('admin-setup');
        }
        this.showGateError(res.message);
        return;
      }

      loadedQuestionsAdmin = true;
      (res.questions || []).forEach((qText, idx) => {
        const labelEl = document.getElementById(`forgot-q${idx + 1}-label`);
        const ansEl = document.getElementById(`forgot-q${idx + 1}-answer`);
        if (labelEl) labelEl.textContent = `Question ${idx + 1}: ${qText}`;
        if (ansEl) ansEl.value = '';
      });

      const qForm = document.getElementById('admin-forgot-questions-form');
      if (qForm) qForm.style.display = 'block';
      const firstAns = document.getElementById('forgot-q1-answer');
      if (firstAns) setTimeout(() => firstAns.focus(), 50);
    },

    async handleVerifySecurityQuestions() {
      this.clearGateBanners();
      const username = (document.getElementById('forgot-q-username')?.value || '').trim();
      if (!loadedQuestionsAdmin || !username) {
        this.showGateError('Please enter your Administrator username and click "Load 3 Questions" first.');
        return;
      }

      const a1 = normalizeSecurityAnswer(document.getElementById('forgot-q1-answer')?.value);
      const a2 = normalizeSecurityAnswer(document.getElementById('forgot-q2-answer')?.value);
      const a3 = normalizeSecurityAnswer(document.getElementById('forgot-q3-answer')?.value);

      if (!a1 || !a2 || !a3) {
        this.showGateError('Please answer all 3 security questions.');
        return;
      }

      const res = await apiRequest('/api/auth/forgot/verify-questions', {
        method: 'POST',
        body: JSON.stringify({ username, answers: [a1, a2, a3] })
      });

      if (!res.ok || !res.recoveryToken) {
        this.showGateError(res.message || 'Verification failed.');
        return;
      }

      this.unlockForgotPasswordResetStep(res.recoveryToken);
    },

    unlockForgotPasswordResetStep(token) {
      this.clearGateBanners();
      recoveryToken = token;

      const qPanel = document.getElementById('forgot-panel-questions');
      const resetPanel = document.getElementById('forgot-panel-reset');
      const badgeEl = document.getElementById('forgot-verified-method-badge');

      if (qPanel) qPanel.style.display = 'none';
      if (resetPanel) resetPanel.style.display = 'block';
      if (badgeEl) {
        badgeEl.textContent = '✅ All 3 Security Questions Verified — Create your new Administrator password';
      }

      const newPwdEl = document.getElementById('forgot-new-password');
      if (newPwdEl) setTimeout(() => newPwdEl.focus(), 50);
    },

    async handleAdminForgotResetPassword() {
      this.clearGateBanners();
      if (!recoveryToken) {
        this.showGateError('Recovery session expired. Please verify your 3 Security Questions again.');
        await this.openAdminForgotFlow();
        return;
      }

      const newPwd = document.getElementById('forgot-new-password')?.value || '';
      const confirmPwd = document.getElementById('forgot-confirm-password')?.value || '';

      if (!newPwd || newPwd.length < 6) {
        this.showGateError('New Administrator password must be at least 6 characters.');
        return;
      }
      if (newPwd !== confirmPwd) {
        this.showGateError('New password and confirmation do not match.');
        return;
      }

      const res = await apiRequest('/api/auth/forgot/reset', {
        method: 'POST',
        body: JSON.stringify({ recoveryToken, newPassword: newPwd })
      });

      if (!res.ok) {
        this.showGateError(res.message);
        if (res.status === 401) {
          clearRecoveryState();
        }
        return;
      }

      const savedUsername = res.username || '';
      clearRecoveryState();
      this.showGateStep('admin-login', { prefillUsername: savedUsername, keepSuccess: true });
      this.showGateSuccess('Administrator password reset successfully! Sign in with your new password.');
    },

    async selectPortal(portal) {
      await this.refreshAuthStatus();
      if (portal === 'admin') {
        this.showGateStep(authStatus.adminConfigured ? 'admin-login' : 'admin-setup');
      } else {
        this.showGateStep('staff-login');
      }
    },

    populateStaffUsernameDropdown() {
      const select = document.getElementById('staff-login-username');
      if (!select) return;

      const employees = Array.isArray(authStatus.staffList) ? authStatus.staffList : [];
      const activeWithUsername = employees.filter(e => e.status === 'Active' && e.username);

      select.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = '-- Select Your Staff Username --';
      select.appendChild(placeholder);

      activeWithUsername.forEach(emp => {
        const opt = document.createElement('option');
        opt.value = emp.username;
        const statusLabel = emp.hasLogin ? 'Login Ready' : 'Password Not Set';
        opt.textContent = `${emp.fullName} (@${emp.username}) — ${emp.role} [${statusLabel}]`;
        select.appendChild(opt);
      });

      const ready = activeWithUsername.filter(e => e.hasLogin);
      if (ready.length === 1) {
        select.value = ready[0].username;
      }
    },

    renderStaffAccountHints() {
      const container = document.getElementById('staff-login-accounts-list');
      if (!container) return;

      const employees = Array.isArray(authStatus.staffList) ? authStatus.staffList : [];
      const ready = employees.filter(e => e.status === 'Active' && e.hasLogin && e.username);

      if (ready.length === 0) {
        container.innerHTML = `
          <div class="auth-hint-empty">
            Select your username above after the <strong>Administrator</strong> sets your password &amp; ACL role in <strong>Staff Management</strong>.
          </div>
        `;
        return;
      }

      container.innerHTML = `
        <div class="auth-hint-title">Login-Enabled Staff Accounts (select above or click below, then type password):</div>
        <div class="auth-hint-chips">
          ${ready.map(emp => `
            <button type="button" class="auth-staff-chip" onclick="SMS.Auth.prefillStaffUsername('${escapeHtml(emp.username)}')">
              <strong>${escapeHtml(emp.fullName)}</strong>
              <span>@${escapeHtml(emp.username)} · ${escapeHtml(emp.role)}</span>
            </button>
          `).join('')}
        </div>
      `;
    },

    prefillStaffUsername(username) {
      const select = document.getElementById('staff-login-username');
      const pwd = document.getElementById('staff-login-password');
      if (select) select.value = username;
      if (pwd) pwd.focus();
    },

    bindGateEvents() {
      const setupForm = document.getElementById('admin-setup-form');
      if (setupForm) {
        setupForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleAdminFirstRunSetup();
        };
      }

      const quickStaffCheck = document.getElementById('setup-quick-staff-enable');
      const quickStaffFields = document.getElementById('setup-quick-staff-fields');
      if (quickStaffCheck && quickStaffFields) {
        quickStaffCheck.onchange = () => {
          quickStaffFields.style.display = quickStaffCheck.checked ? 'grid' : 'none';
        };
      }

      const adminLoginForm = document.getElementById('admin-login-form');
      if (adminLoginForm) {
        adminLoginForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleAdminLogin();
        };
      }

      const staffLoginForm = document.getElementById('staff-login-form');
      if (staffLoginForm) {
        staffLoginForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleStaffLogin();
        };
      }

      const staffUsernameSelect = document.getElementById('staff-login-username');
      if (staffUsernameSelect) {
        staffUsernameSelect.onchange = () => {
          if (staffUsernameSelect.value) {
            const pwd = document.getElementById('staff-login-password');
            if (pwd) pwd.focus();
          }
        };
      }

      const loadQForm = document.getElementById('admin-forgot-load-q-form');
      if (loadQForm) {
        loadQForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleLoadSecurityQuestions();
        };
      }

      const verifyQForm = document.getElementById('admin-forgot-questions-form');
      if (verifyQForm) {
        verifyQForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleVerifySecurityQuestions();
        };
      }

      const forgotResetForm = document.getElementById('admin-forgot-reset-form');
      if (forgotResetForm) {
        forgotResetForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleAdminForgotResetPassword();
        };
      }
    },

    bindSecurityEvents() {
      const settingsPwdForm = document.getElementById('admin-security-form');
      if (settingsPwdForm) {
        settingsPwdForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleAdminPasswordFormSubmit('settings');
        };
      }

      const modalPwdForm = document.getElementById('admin-password-modal-form');
      if (modalPwdForm) {
        modalPwdForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleAdminPasswordFormSubmit('modal');
        };
      }

      const recoveryConfigForm = document.getElementById('admin-recovery-config-form');
      if (recoveryConfigForm) {
        recoveryConfigForm.onsubmit = async (e) => {
          e.preventDefault();
          await this.handleAdminRecoveryConfigSubmit();
        };
      }
    },

    async handleAdminFirstRunSetup() {
      const fullName = (document.getElementById('setup-admin-fullname')?.value || '').trim();
      const username = (document.getElementById('setup-admin-username')?.value || '').trim();
      const password = document.getElementById('setup-admin-password')?.value || '';
      const confirmPwd = document.getElementById('setup-admin-confirm')?.value || '';

      const q1 = (document.getElementById('setup-sec-q1')?.value || '').trim();
      const q2 = (document.getElementById('setup-sec-q2')?.value || '').trim();
      const q3 = (document.getElementById('setup-sec-q3')?.value || '').trim();
      const a1 = normalizeSecurityAnswer(document.getElementById('setup-sec-a1')?.value);
      const a2 = normalizeSecurityAnswer(document.getElementById('setup-sec-a2')?.value);
      const a3 = normalizeSecurityAnswer(document.getElementById('setup-sec-a3')?.value);

      if (!fullName || fullName.length < 2) {
        this.showGateError('Please enter Administrator full name (at least 2 characters).');
        return;
      }
      if (!username || username.length < 3) {
        this.showGateError('Administrator username must be at least 3 characters.');
        return;
      }
      if (!password || password.length < 6) {
        this.showGateError('Administrator password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPwd) {
        this.showGateError('Password and Confirm Password do not match.');
        return;
      }

      if (new Set([q1, q2, q3]).size !== 3) {
        this.showGateError('Please pick 3 different security questions for password recovery.');
        return;
      }
      if (a1.length < 2 || a2.length < 2 || a3.length < 2) {
        this.showGateError('Please enter answers (min 2 characters each) for all 3 security questions.');
        return;
      }

      const createQuickStaff = document.getElementById('setup-quick-staff-enable')?.checked;
      let quickStaff = null;
      if (createQuickStaff) {
        const quickStaffUsername = (document.getElementById('setup-staff-username')?.value || '').trim();
        const quickStaffPassword = document.getElementById('setup-staff-password')?.value || '';
        if (!quickStaffUsername || quickStaffUsername.toLowerCase() === username.toLowerCase()) {
          this.showGateError('Staff username must be unique and different from Administrator username.');
          return;
        }
        if (!quickStaffPassword || quickStaffPassword.length < 4) {
          this.showGateError('Quick staff password must be at least 4 characters.');
          return;
        }
        quickStaff = { enabled: true, username: quickStaffUsername, password: quickStaffPassword };
      }

      const res = await apiRequest('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          username,
          password,
          securityQuestions: [
            { question: q1, answer: a1 },
            { question: q2, answer: a2 },
            { question: q3, answer: a3 }
          ],
          quickStaff
        })
      });

      if (!res.ok || !res.token || !res.session) {
        this.showGateError(res.message || 'Could not create Administrator account.');
        return;
      }

      await this.finalizeAuthenticatedSession(res.token, res.session);
    },

    async handleAdminLogin() {
      const username = (document.getElementById('admin-login-username')?.value || '').trim();
      const password = document.getElementById('admin-login-password')?.value || '';

      if (!username || !password) {
        this.showGateError('Please enter Administrator username and password.');
        return;
      }

      const res = await apiRequest('/api/auth/login-admin', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });

      if (!res.ok || !res.token || !res.session) {
        if (res.code === 'ADMIN_NOT_CONFIGURED') {
          this.showGateStep('admin-setup');
        }
        this.showGateError(res.message || 'Invalid Administrator username or password.');
        return;
      }

      await this.finalizeAuthenticatedSession(res.token, res.session);
    },

    async handleStaffLogin() {
      const username = (document.getElementById('staff-login-username')?.value || '').trim();
      const password = document.getElementById('staff-login-password')?.value || '';

      if (!username) {
        this.showGateError('Please select a Staff username from the dropdown list.');
        return;
      }
      if (!password) {
        this.showGateError('Please type your Staff password.');
        return;
      }

      const res = await apiRequest('/api/auth/login-staff', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });

      if (!res.ok || !res.token || !res.session) {
        this.showGateError(res.message || 'Staff login failed.');
        return;
      }

      await this.finalizeAuthenticatedSession(res.token, res.session);
    },

    async finalizeAuthenticatedSession(token, session) {
      authToken = token;
      currentSession = {
        ...session,
        acl: session.type === 'admin' ? ['*'] : sanitizeAcl(session.acl)
      };

      let hydrated = null;
      if (SMS.Storage && SMS.Storage.hydrateFromServer) {
        SMS.Storage.setAuthToken(authToken);
        hydrated = await SMS.Storage.hydrateFromServer(authToken, currentSession);
      }

      await this.refreshAuthStatus();
      if (hydrated && hydrated.adminSummary) {
        authStatus.adminSummary = {
          ...authStatus.adminSummary,
          ...hydrated.adminSummary
        };
      }
      this.closeAccessGate();
      this.applyUI();

      if (typeof onAuthenticatedCallback === 'function') {
        onAuthenticatedCallback(currentSession);
      }
    },

    async logout() {
      if (SMS.Storage && SMS.Storage.flushPendingSync) {
        await SMS.Storage.flushPendingSync().catch(() => {});
      }

      const tokenToRevoke = authToken;
      authToken = null;
      currentSession = null;
      if (SMS.Storage && SMS.Storage.setAuthToken) {
        SMS.Storage.setAuthToken(null);
      }

      if (tokenToRevoke && tokenToRevoke !== 'LOCAL_SESSION') {
        fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            'X-Mart-Session': tokenToRevoke
          }
        }).catch(() => {});
      }

      document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active'));
      const sidebar = document.getElementById('sidebar');
      if (sidebar) sidebar.classList.remove('open');

      await this.refreshAuthStatus();
      this.applyUI();
      this.openAccessGate();
      if (window.SMS && SMS.App && typeof SMS.App.showToast === 'function') {
        SMS.App.showToast('Logged out successfully. Select your access portal.', 'info');
      }
    },

    openAdminPasswordModal(initialTab = 'admin') {
      if (!this.requireAdmin('manage Administrator & Staff passwords')) return;
      const summary = this.getAdminSummary();
      const form = document.getElementById('admin-password-modal-form');
      if (form) form.reset();

      const nameEl = document.getElementById('modal-admin-fullname');
      const userEl = document.getElementById('modal-admin-username');
      if (nameEl) nameEl.value = summary.fullName || '';
      if (userEl) userEl.value = summary.username || '';

      this.switchPasswordModalTab(initialTab);
      SMS.App.openModal('admin-password-modal');
    },

    switchPasswordModalTab(tab = 'admin') {
      const adminPanel = document.getElementById('pwd-tab-admin-panel');
      const recoveryPanel = document.getElementById('pwd-tab-recovery-panel');
      const staffPanel = document.getElementById('pwd-tab-staff-panel');
      const adminBtn = document.getElementById('btn-pwd-tab-admin');
      const recoveryBtn = document.getElementById('btn-pwd-tab-recovery');
      const staffBtn = document.getElementById('btn-pwd-tab-staff');

      const activeTab = (tab === 'staff' || tab === 'recovery') ? tab : 'admin';
      if (adminPanel) adminPanel.style.display = activeTab === 'admin' ? 'block' : 'none';
      if (recoveryPanel) recoveryPanel.style.display = activeTab === 'recovery' ? 'block' : 'none';
      if (staffPanel) staffPanel.style.display = activeTab === 'staff' ? 'block' : 'none';

      if (adminBtn) adminBtn.classList.toggle('active', activeTab === 'admin');
      if (recoveryBtn) recoveryBtn.classList.toggle('active', activeTab === 'recovery');
      if (staffBtn) staffBtn.classList.toggle('active', activeTab === 'staff');

      if (activeTab === 'staff') {
        this.renderModalStaffPasswordList();
      } else if (activeTab === 'recovery') {
        this.populateRecoveryConfigModal();
      }
    },

    populateRecoveryConfigModal() {
      const summary = this.getAdminSummary();
      const form = document.getElementById('admin-recovery-config-form');
      if (form) form.reset();

      const hasQs = Boolean(summary.hasSecurityQuestions);
      const existingObjs = Array.isArray(summary.securityQuestionTexts) && summary.securityQuestionTexts.length === 3
        ? summary.securityQuestionTexts.map(q => ({ question: q }))
        : null;
      this.populateSecurityQuestionSelects('modal', existingObjs);

      const bannerEl = document.getElementById('modal-recovery-status-banner');
      if (bannerEl) {
        if (hasQs) {
          bannerEl.textContent = 'Security Questions Active ✓ — All 3 Security Questions are configured for Forgot Password recovery.';
          bannerEl.classList.add('is-configured');
        } else {
          bannerEl.textContent = 'Setup Needed — Configure all 3 Security Questions so you can reset a forgotten Administrator password.';
          bannerEl.classList.remove('is-configured');
        }
      }
    },

    async handleAdminRecoveryConfigSubmit() {
      if (!this.requireAdmin('configure Administrator password recovery')) return;

      const currentPwd = document.getElementById('modal-recovery-current-pwd')?.value || '';
      if (!currentPwd) {
        SMS.App.showToast('Enter your current Administrator password to save security questions.', 'error');
        return;
      }

      const q1 = (document.getElementById('modal-sec-q1')?.value || '').trim();
      const q2 = (document.getElementById('modal-sec-q2')?.value || '').trim();
      const q3 = (document.getElementById('modal-sec-q3')?.value || '').trim();
      if (new Set([q1, q2, q3]).size !== 3) {
        SMS.App.showToast('Select 3 distinct security questions.', 'error');
        return;
      }

      const aInputs = [
        normalizeSecurityAnswer(document.getElementById('modal-sec-a1')?.value),
        normalizeSecurityAnswer(document.getElementById('modal-sec-a2')?.value),
        normalizeSecurityAnswer(document.getElementById('modal-sec-a3')?.value)
      ];
      const questions = [q1, q2, q3].map((question, idx) => ({
        question,
        answer: aInputs[idx]
      }));

      const res = await apiRequest('/api/auth/recovery-questions', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPwd,
          questions
        })
      });

      if (!res.ok) {
        SMS.App.showToast(res.message || 'Could not save security questions.', 'error');
        return;
      }

      await this.refreshAuthStatus();
      authStatus.adminSummary.hasSecurityQuestions = true;
      authStatus.adminSummary.securityQuestionTexts = [q1, q2, q3];
      this.populateRecoveryConfigModal();
      this.populateAdminSecurityForm();
      SMS.App.showToast('Administrator 3 Security Questions saved!', 'success');
    },

    renderModalStaffPasswordList() {
      const container = document.getElementById('modal-staff-passwords-list');
      if (!container) return;

      const employees = SMS.Storage.getAll(SMS.Storage.collections.EMPLOYEES) || [];
      if (employees.length === 0) {
        container.innerHTML = '<p class="text-muted text-center py-4">No staff members found. Add staff in Staff Management first.</p>';
        return;
      }

      container.innerHTML = employees.map(emp => {
        const hasLogin = !!emp.hasLogin;
        const safeId = escapeHtml(emp.id);
        return `
          <div class="staff-pwd-row">
            <div class="staff-pwd-meta">
              <div style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;">
                <strong>${escapeHtml(emp.fullName)}</strong>
                <span class="status-badge" style="background: #e0e7ff; color: #3730a3; font-size: 0.7rem;">${escapeHtml(emp.role)}</span>
                <span class="status-badge ${hasLogin ? 'in-stock' : 'low-stock'}" style="font-size: 0.68rem;">
                  ${hasLogin ? 'Password Set' : 'Password Not Set'}
                </span>
              </div>
              <small class="text-muted">${safeId} · ${escapeHtml(emp.status || 'Active')}</small>
            </div>
            <div class="staff-pwd-inputs">
              <input type="text" id="modal-staff-user-${safeId}" class="form-control" value="${escapeHtml(emp.username || '')}" placeholder="Username" aria-label="Staff Username" />
              <input type="password" id="modal-staff-pwd-${safeId}" class="form-control" placeholder="${hasLogin ? 'New password to reset' : 'Set password (min 4)'}" aria-label="Staff Password" />
              <button type="button" class="btn btn-primary btn-sm" onclick="SMS.Auth.saveModalStaffPassword('${safeId}')">
                ${hasLogin ? 'Reset Password' : 'Assign Password'}
              </button>
              <button type="button" class="btn btn-outline btn-sm" onclick="SMS.App.closeModal('admin-password-modal'); SMS.Employees.openAclModal('${safeId}');" title="Edit Full Role & ACL Permissions">
                ACL
              </button>
            </div>
          </div>
        `;
      }).join('');
    },

    async saveModalStaffPassword(employeeId) {
      if (!this.requireAdmin('assign staff passwords')) return;
      const emp = SMS.Storage.findById(SMS.Storage.collections.EMPLOYEES, employeeId);
      if (!emp) return;

      const userEl = document.getElementById(`modal-staff-user-${employeeId}`);
      const pwdEl = document.getElementById(`modal-staff-pwd-${employeeId}`);
      const username = (userEl?.value || '').trim();
      const newPassword = pwdEl?.value || '';

      if (!newPassword || newPassword.length < 4) {
        SMS.App.showToast(`Enter a password (min 4 characters) for ${emp.fullName}.`, 'error');
        if (pwdEl) pwdEl.focus();
        return;
      }

      const activeAcl = Array.isArray(emp.acl) && emp.acl.length > 0
        ? emp.acl
        : (ROLE_PRESETS[emp.role] || ROLE_PRESETS['Cashier']);

      const res = await this.setStaffCredentials({
        employeeId: emp.id,
        username,
        newPassword,
        role: emp.role,
        acl: activeAcl
      });

      if (!res.success) {
        SMS.App.showToast(res.message || 'Could not assign staff password.', 'error');
        return;
      }

      this.renderModalStaffPasswordList();
      if (SMS.Employees && SMS.Employees.renderTable) SMS.Employees.renderTable();
      SMS.App.showToast(`Password assigned for ${emp.fullName} (@${username})!`, 'success');
    },

    populateAdminSecurityForm() {
      const summary = this.getAdminSummary();
      const nameEl = document.getElementById('sec-admin-fullname');
      const userEl = document.getElementById('sec-admin-username');
      if (nameEl) nameEl.value = summary.fullName || '';
      if (userEl) userEl.value = summary.username || '';
      ['sec-admin-current-pwd', 'sec-admin-new-pwd', 'sec-admin-confirm-pwd'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });

      const badge = document.getElementById('settings-recovery-status-badge');
      if (badge) {
        const ready = Boolean(summary.hasSecurityQuestions);
        badge.textContent = ready ? 'Configured ✓' : 'Setup Needed';
        badge.className = `status-badge ${ready ? 'in-stock' : 'low-stock'}`;
      }
    },

    async handleAdminPasswordFormSubmit(source) {
      if (!this.requireAdmin('update Administrator password')) return;

      const prefix = source === 'modal' ? 'modal-admin' : 'sec-admin';
      const fullName = document.getElementById(`${prefix}-fullname`)?.value.trim() || '';
      const username = document.getElementById(`${prefix}-username`)?.value.trim() || '';
      const currentPwd = document.getElementById(`${prefix}-current-pwd`)?.value || '';
      const newPwd = document.getElementById(`${prefix}-new-pwd`)?.value || '';
      const confirmPwd = document.getElementById(`${prefix}-confirm-pwd`)?.value || '';

      if (!currentPwd) {
        SMS.App.showToast('Please enter your current Administrator password.', 'error');
        return;
      }
      if (!username || username.length < 3) {
        SMS.App.showToast('Administrator username must be at least 3 characters.', 'error');
        return;
      }
      if (newPwd || confirmPwd) {
        if (newPwd.length < 6) {
          SMS.App.showToast('New Administrator password must be at least 6 characters.', 'error');
          return;
        }
        if (newPwd !== confirmPwd) {
          SMS.App.showToast('New password and confirmation do not match.', 'error');
          return;
        }
      }

      const res = await apiRequest('/api/auth/admin-credentials', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          username,
          currentPassword: currentPwd,
          newPassword: newPwd || ''
        })
      });

      if (!res.ok) {
        SMS.App.showToast(res.message || 'Could not update Administrator credentials.', 'error');
        return;
      }

      if (res.adminSummary) {
        authStatus.adminSummary = {
          ...authStatus.adminSummary,
          ...res.adminSummary
        };
      }
      if (currentSession && currentSession.type === 'admin') {
        currentSession.fullName = authStatus.adminSummary.fullName;
        currentSession.username = authStatus.adminSummary.username;
      }

      this.applyUI();
      this.populateAdminSecurityForm();
      if (SMS.Employees && SMS.Employees.renderAdminCard) SMS.Employees.renderAdminCard();
      if (source === 'modal') SMS.App.closeModal('admin-password-modal');
      SMS.App.showToast('Administrator credentials & password updated successfully!', 'success');
    },

    async setStaffCredentials({ employeeId, username, newPassword, role, acl }) {
      if (!this.requireAdmin('set staff password or ACL permissions')) {
        return { success: false, message: 'Administrator access required.' };
      }

      const cleanUsername = (username || '').trim();
      if (!cleanUsername || cleanUsername.length < 3) {
        return { success: false, message: 'Staff username must be at least 3 characters.' };
      }

      const emp = SMS.Storage.findById(SMS.Storage.collections.EMPLOYEES, employeeId);
      if (!emp) return { success: false, message: 'Staff member not found.' };

      if (!emp.hasLogin && (!newPassword || newPassword.length < 4)) {
        return { success: false, message: 'Please enter a password (min 4 characters) to activate Staff login.' };
      }
      if (newPassword && newPassword.length < 4) {
        return { success: false, message: 'Staff password must be at least 4 characters.' };
      }

      const safeAcl = sanitizeAcl(acl);
      if (safeAcl.length === 0) {
        return { success: false, message: 'Select at least one ACL permission for this Staff account.' };
      }

      const res = await apiRequest('/api/auth/staff-credentials', {
        method: 'POST',
        body: JSON.stringify({
          employeeId,
          username: cleanUsername,
          newPassword: newPassword || '',
          role: role || emp.role,
          acl: safeAcl
        })
      });

      if (!res.ok) {
        return { success: false, message: res.message || 'Could not save staff credentials.' };
      }

      if (res.employee) {
        const list = SMS.Storage.getAll(SMS.Storage.collections.EMPLOYEES).slice();
        const idx = list.findIndex(e => e.id === employeeId);
        if (idx !== -1) {
          list[idx] = res.employee;
        } else {
          list.push(res.employee);
        }
        SMS.Storage.setSilent(SMS.Storage.collections.EMPLOYEES, list);
      }

      await this.refreshAuthStatus();
      return { success: true };
    },

    applyUI() {
      const session = currentSession;
      const isAdmin = this.isAdmin();

      // 1. Topbar Session Pill, Admin Password Button & Logout
      const pill = document.getElementById('topbar-user-pill');
      const nameEl = document.getElementById('topbar-user-name');
      const roleEl = document.getElementById('topbar-user-role');
      const adminPwdBtn = document.getElementById('btn-topbar-admin-pwd');
      const quickPosBtn = document.getElementById('btn-topbar-quick-pos');
      const topbarLogoutBtn = document.getElementById('btn-topbar-logout');

      if (session) {
        if (pill) {
          pill.style.display = 'inline-flex';
          pill.classList.toggle('is-admin', isAdmin);
          pill.classList.toggle('is-staff', !isAdmin);
        }
        if (nameEl) nameEl.textContent = session.fullName;
        if (roleEl) roleEl.textContent = isAdmin ? 'ADMIN' : session.role;
      } else if (pill) {
        pill.style.display = 'none';
      }

      if (adminPwdBtn) {
        adminPwdBtn.style.display = isAdmin ? 'inline-flex' : 'none';
      }
      if (quickPosBtn) {
        quickPosBtn.style.display = this.can('pos:access') ? 'inline-flex' : 'none';
      }
      if (topbarLogoutBtn) {
        topbarLogoutBtn.style.display = session ? 'inline-flex' : 'none';
      }

      // 2. Sidebar Profile Card & Quick POS Launcher
      const sbInitials = document.getElementById('sidebar-user-initials');
      const sbName = document.getElementById('sidebar-user-name');
      const sbMeta = document.getElementById('sidebar-user-meta');
      const sbSettingsGear = document.getElementById('sidebar-settings-gear');
      const sbLogoutBtn = document.getElementById('sidebar-logout-btn');
      const heroPosWrap = document.getElementById('sidebar-hero-pos-wrap');

      if (session) {
        const initials = session.fullName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map(w => w[0].toUpperCase())
          .join('') || 'U';
        if (sbInitials) sbInitials.textContent = initials;
        if (sbName) sbName.textContent = session.fullName;
        if (sbMeta) sbMeta.textContent = isAdmin ? `Administrator • @${session.username}` : `${session.role} • @${session.username}`;
      } else {
        if (sbInitials) sbInitials.textContent = 'AU';
        if (sbName) sbName.textContent = 'Not Signed In';
        if (sbMeta) sbMeta.textContent = 'Select Access Portal';
      }
      if (sbSettingsGear) {
        sbSettingsGear.style.display = isAdmin ? 'inline-flex' : 'none';
      }
      if (sbLogoutBtn) {
        sbLogoutBtn.style.display = session ? 'inline-flex' : 'none';
      }
      if (heroPosWrap) {
        heroPosWrap.style.display = this.can('pos:access') ? 'block' : 'none';
      }

      // 3. Sidebar Nav Links & Empty Section Titles
      const navItems = document.querySelectorAll('.sidebar-nav .nav-item[data-view]');
      navItems.forEach(item => {
        const viewId = item.getAttribute('data-view');
        const allowed = this.canView(viewId);
        item.style.display = allowed ? '' : 'none';
      });

      const navContainer = document.querySelector('.sidebar-nav');
      if (navContainer) {
        const children = Array.from(navContainer.children);
        children.forEach((el, idx) => {
          if (el.classList.contains('nav-section-title')) {
            let hasVisible = false;
            for (let j = idx + 1; j < children.length; j++) {
              if (children[j].classList.contains('nav-section-title')) break;
              if (children[j].style.display !== 'none') {
                hasVisible = true;
                break;
              }
            }
            el.style.display = hasVisible ? '' : 'none';
          }
        });
      }

      // 4. Generic [data-perm] Action Elements
      document.querySelectorAll('[data-perm]').forEach(el => {
        const perm = el.getAttribute('data-perm');
        const allowed = perm === 'admin' ? isAdmin : this.can(perm);
        el.style.display = allowed ? '' : 'none';
      });
    }
  };

  window.SMS.Auth = Auth;
})();

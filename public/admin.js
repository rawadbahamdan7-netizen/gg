// Admin Page Logic - QR Code Version
const API_URL = '';

const studentNameInput = document.getElementById('studentName');
const studentGradeInput = document.getElementById('studentGrade');
const addStudentBtn = document.getElementById('addStudentBtn');
const qrPreview = document.getElementById('qrPreview');
const previewName = document.getElementById('previewName');
const previewGrade = document.getElementById('previewGrade');
const previewQR = document.getElementById('previewQR');
const previewCode = document.getElementById('previewCode');
const studentsGrid = document.getElementById('studentsGrid');
const emptyState = document.getElementById('emptyState');
const studentCount = document.getElementById('studentCount');
const searchInput = document.getElementById('searchInput');

const schoolEndTime = document.getElementById('schoolEndTime');
const smsDelay = document.getElementById('smsDelay');
const adminPhone = document.getElementById('adminPhone');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const testSmsBtn = document.getElementById('testSmsBtn');

const qrModal = document.getElementById('qrModal');
const closeModal = document.getElementById('closeModal');
const modalStudentName = document.getElementById('modalStudentName');
const modalStudentGrade = document.getElementById('modalStudentGrade');
const modalQR = document.getElementById('modalQR');
const modalCode = document.getElementById('modalCode');

let allStudents = [];

function showToast(message, type = 'success') {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.4s ease-out forwards';
    setTimeout(() => toast.remove(), 400);
  }, 3000);
}

// Load students
async function loadStudents() {
  try {
    const res = await fetch(`${API_URL}/api/students`);
    allStudents = await res.json();
    renderStudents(allStudents);
  } catch (err) {
    showToast('خطأ في تحميل البيانات', 'error');
  }
}

function renderStudents(students) {
  studentCount.textContent = `${students.length} طالب`;

  if (students.length === 0) {
    studentsGrid.style.display = 'none';
    emptyState.style.display = 'block';
    return;
  }

  studentsGrid.style.display = 'grid';
  emptyState.style.display = 'none';

  studentsGrid.innerHTML = students.map((s, i) => `
    <div class="student-card" style="animation-delay: ${i * 0.05}s">
      <div class="student-avatar">${s.name.charAt(0)}</div>
      <div class="student-card-info">
        <div class="student-card-name">${s.name}</div>
        <div class="student-card-grade">${s.grade || 'بدون صف'}</div>
        <div class="student-card-barcode">${s.barcode}</div>
      </div>
      <div class="student-card-actions">
        <button class="icon-btn view-btn" onclick="viewQR(${s.id})" title="عرض QR">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <rect x="3" y="3" width="7" height="7"/>
            <rect x="14" y="3" width="7" height="7"/>
            <rect x="3" y="14" width="7" height="7"/>
            <rect x="14" y="14" width="3" height="3"/>
            <rect x="19" y="14" width="2" height="2"/>
            <rect x="14" y="19" width="2" height="2"/>
            <rect x="19" y="19" width="2" height="2"/>
          </svg>
        </button>
        <button class="icon-btn delete-btn" onclick="deleteStudent(${s.id})" title="حذف">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
          </svg>
        </button>
      </div>
    </div>
  `).join('');
}

// Add student
async function addStudent() {
  const name = studentNameInput.value.trim();
  const grade = studentGradeInput.value.trim();

  if (!name) {
    showToast('الرجاء إدخال اسم الطالب', 'error');
    studentNameInput.focus();
    return;
  }

  addStudentBtn.disabled = true;
  addStudentBtn.textContent = '⏳ جاري الإضافة...';

  try {
    const res = await fetch(`${API_URL}/api/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, grade })
    });
    const student = await res.json();

    if (!res.ok) {
      showToast(student.error || 'خطأ', 'error');
      return;
    }

    // Show QR preview
    previewName.textContent = student.name;
    previewGrade.textContent = student.grade || '';
    previewCode.textContent = student.barcode;
    previewQR.src = student.qrCode;
    qrPreview.style.display = 'block';
    qrPreview.style.animation = 'none';
    void qrPreview.offsetHeight;
    qrPreview.style.animation = 'fadeInUp 0.5s ease-out';

    // Scroll to preview
    qrPreview.scrollIntoView({ behavior: 'smooth', block: 'center' });

    studentNameInput.value = '';
    studentGradeInput.value = '';
    studentNameInput.focus();

    showToast(`✅ تم إضافة ${student.name} بنجاح!`);
    loadStudents();
  } catch (err) {
    showToast('خطأ في الاتصال', 'error');
  } finally {
    addStudentBtn.disabled = false;
    addStudentBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="20" height="20">
        <line x1="12" y1="5" x2="12" y2="19"/>
        <line x1="5" y1="12" x2="19" y2="12"/>
      </svg>
      إضافة الطالب
    `;
  }
}

// View QR modal
async function viewQR(studentId) {
  try {
    const res = await fetch(`${API_URL}/api/students/${studentId}/qrcode`);
    const data = await res.json();

    modalStudentName.textContent = data.name;
    modalStudentGrade.textContent = data.grade || '';
    modalQR.src = data.qrCode;
    modalCode.textContent = data.barcode;
    qrModal.style.display = 'flex';
  } catch (err) {
    showToast('خطأ في تحميل الـ QR', 'error');
  }
}

// Delete student
async function deleteStudent(id) {
  try {
    const res = await fetch(`${API_URL}/api/students/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('🗑️ تم حذف الطالب');
      loadStudents();
    }
  } catch (err) {
    showToast('خطأ في الحذف', 'error');
  }
}

// Close modal
closeModal.addEventListener('click', () => qrModal.style.display = 'none');
qrModal.addEventListener('click', (e) => {
  if (e.target === qrModal) qrModal.style.display = 'none';
});

// Search
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) return renderStudents(allStudents);
  renderStudents(allStudents.filter(s =>
    s.name.toLowerCase().includes(q) ||
    (s.grade && s.grade.toLowerCase().includes(q)) ||
    s.barcode.toLowerCase().includes(q)
  ));
});

// Events
addStudentBtn.addEventListener('click', addStudent);
studentNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') studentGradeInput.focus(); });
studentGradeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addStudent(); });

// Settings
async function loadSettings() {
  try {
    const res = await fetch(`${API_URL}/api/settings`);
    const s = await res.json();
    schoolEndTime.value = s.school_end_time || '14:00';
    smsDelay.value = s.sms_delay_minutes || '5';
    adminPhone.value = s.admin_phone || '';
  } catch (err) {}
}

saveSettingsBtn.addEventListener('click', async () => {
  try {
    await fetch(`${API_URL}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        school_end_time: schoolEndTime.value,
        sms_delay_minutes: smsDelay.value,
        admin_phone: adminPhone.value
      })
    });
    showToast('💾 تم حفظ الإعدادات!');
  } catch (err) {
    showToast('خطأ', 'error');
  }
});

testSmsBtn.addEventListener('click', async () => {
  testSmsBtn.disabled = true;
  testSmsBtn.textContent = '⏳ جاري الإرسال...';
  try {
    const res = await fetch(`${API_URL}/api/sms/check-absent`, { method: 'POST' });
    const data = await res.json();
    showToast(data.message, data.absent && data.absent.length > 0 ? 'warning' : 'success');
  } catch (err) {
    showToast('خطأ', 'error');
  } finally {
    testSmsBtn.disabled = false;
    testSmsBtn.textContent = '📩 اختبار SMS';
  }
});

loadStudents();
loadSettings();

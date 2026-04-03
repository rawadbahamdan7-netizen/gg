// Dashboard Page Logic
const API_URL = '';

const datePicker = document.getElementById('datePicker');
const totalCount = document.getElementById('totalCount');
const presentCount = document.getElementById('presentCount');
const absentCount = document.getElementById('absentCount');
const progressPercent = document.getElementById('progressPercent');
const progressFill = document.getElementById('progressFill');
const presentList = document.getElementById('presentList');
const absentList = document.getElementById('absentList');
const dashboardEmpty = document.getElementById('dashboardEmpty');
const tabPresent = document.getElementById('tabPresent');
const tabAbsent = document.getElementById('tabAbsent');
const sendSmsBtn = document.getElementById('sendSmsBtn');
const smsResult = document.getElementById('smsResult');
const smsContent = document.getElementById('smsContent');

// Toast notification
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

// Set today's date
const today = new Date().toISOString().split('T')[0];
datePicker.value = today;

// Load attendance
async function loadAttendance(date) {
  try {
    const res = await fetch(`${API_URL}/api/attendance/${date}`);
    const data = await res.json();

    // Update stats with animation
    animateNumber(totalCount, data.total);
    animateNumber(presentCount, data.present.length);
    animateNumber(absentCount, data.absent.length);

    // Progress
    const percent = data.total > 0 ? Math.round((data.present.length / data.total) * 100) : 0;
    progressPercent.textContent = `${percent}%`;
    progressFill.style.width = `${percent}%`;

    if (data.total === 0) {
      presentList.style.display = 'none';
      absentList.style.display = 'none';
      dashboardEmpty.style.display = 'block';
      return;
    }

    dashboardEmpty.style.display = 'none';

    // Render present list
    presentList.innerHTML = data.present.map(s => `
      <div class="attendance-item present">
        <div class="attendance-avatar">${s.name.charAt(0)}</div>
        <div class="attendance-info">
          <div class="attendance-name">${s.name}</div>
          <div class="attendance-grade">${s.grade || 'بدون صف'}</div>
        </div>
        <div class="attendance-time">${formatTime(s.check_in_time)}</div>
      </div>
    `).join('');

    // Render absent list
    absentList.innerHTML = data.absent.map(s => `
      <div class="attendance-item absent">
        <div class="attendance-avatar">${s.name.charAt(0)}</div>
        <div class="attendance-info">
          <div class="attendance-name">${s.name}</div>
          <div class="attendance-grade">${s.grade || 'بدون صف'}</div>
        </div>
        <div class="attendance-status">غائب</div>
      </div>
    `).join('');

    if (data.present.length === 0) {
      presentList.innerHTML = '<div class="empty-state"><p>لا يوجد حاضرين</p></div>';
    }
    if (data.absent.length === 0) {
      absentList.innerHTML = '<div class="empty-state"><p>لا يوجد غائبين 🎉</p></div>';
    }

  } catch (err) {
    showToast('خطأ في تحميل البيانات', 'error');
  }
}

// Animate number counting
function animateNumber(element, target) {
  const start = parseInt(element.textContent) || 0;
  const duration = 500;
  const startTime = performance.now();

  function update(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.textContent = Math.round(start + (target - start) * eased);

    if (progress < 1) {
      requestAnimationFrame(update);
    }
  }

  requestAnimationFrame(update);
}

// Format time
function formatTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return date.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
}

// Tabs
tabPresent.addEventListener('click', () => {
  tabPresent.classList.add('active');
  tabAbsent.classList.remove('active');
  presentList.style.display = 'grid';
  absentList.style.display = 'none';
});

tabAbsent.addEventListener('click', () => {
  tabAbsent.classList.add('active');
  tabPresent.classList.remove('active');
  absentList.style.display = 'grid';
  presentList.style.display = 'none';
});

// Date picker
datePicker.addEventListener('change', () => {
  loadAttendance(datePicker.value);
});

// Send SMS
sendSmsBtn.addEventListener('click', async () => {
  try {
    sendSmsBtn.textContent = '⏳ جاري الإرسال...';
    sendSmsBtn.disabled = true;

    const res = await fetch(`${API_URL}/api/sms/check-absent`, { method: 'POST' });
    const data = await res.json();

    smsResult.style.display = 'block';
    smsContent.textContent = data.smsContent || data.message;

    showToast(data.message, data.absent && data.absent.length > 0 ? 'warning' : 'success');
  } catch (err) {
    showToast('خطأ في إرسال الرسالة', 'error');
  } finally {
    sendSmsBtn.textContent = '📩 إرسال تنبيه الغياب';
    sendSmsBtn.disabled = false;
  }
});

// Auto-refresh every 30 seconds
setInterval(() => {
  if (datePicker.value === today) {
    loadAttendance(today);
  }
}, 30000);

// Initialize
loadAttendance(today);

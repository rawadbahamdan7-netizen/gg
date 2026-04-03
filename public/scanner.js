// Scanner Page Logic - QR Code Camera Scanner
const API_URL = '';
let html5QrCode = null;
let isScanning = false;

// Elements
const barcodeInput = document.getElementById('barcodeInput');
const submitBarcode = document.getElementById('submitBarcode');
const scannerArea = document.getElementById('scannerArea');
const startCameraBtn = document.getElementById('startCameraBtn');
const stopCameraBtn = document.getElementById('stopCameraBtn');

// Toast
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

// ============ CAMERA QR SCANNER ============
function startCamera() {
  if (isScanning) return;

  html5QrCode = new Html5Qrcode("qr-reader");

  const config = {
    fps: 10,
    qrbox: { width: 250, height: 250 },
    aspectRatio: 1.0
  };

  html5QrCode.start(
    { facingMode: "environment" },
    config,
    onScanSuccess,
    onScanFailure
  ).then(() => {
    isScanning = true;
    startCameraBtn.style.display = 'none';
    stopCameraBtn.style.display = 'inline-flex';
    showToast('📷 الكاميرا مفعلة - وجّه الـ QR Code للكاميرا');
  }).catch(err => {
    console.error('Camera error:', err);
    showToast('❌ فشل تشغيل الكاميرا - تأكد من صلاحية الكاميرا', 'error');
  });
}

function stopCamera() {
  if (!isScanning || !html5QrCode) return;

  html5QrCode.stop().then(() => {
    isScanning = false;
    startCameraBtn.style.display = 'inline-flex';
    stopCameraBtn.style.display = 'none';
    html5QrCode.clear();
  }).catch(err => console.error(err));
}

let lastScannedCode = '';
let scanCooldown = false;

async function onScanSuccess(decodedText, decodedResult) {
  if (scanCooldown || decodedText === lastScannedCode) return;
  scanCooldown = true;
  lastScannedCode = decodedText;

  // فك التجميد وتصفير الكود بعد 2.5 ثانية استعداداً للطالب التالي
  setTimeout(() => {
    scanCooldown = false;
    lastScannedCode = '';
  }, 2500);

  // Play scan sound
  playSuccessSound();

  // Check in with the scanned code
  await checkIn(decodedText);
}

function onScanFailure(error) {
  // Ignore - this fires for every non-QR frame
}

// ============ CHECK IN ============
async function checkIn(barcode) {
  if (!barcode.trim()) {
    showToast('الرجاء إدخال الكود', 'error');
    barcodeInput.focus();
    return;
  }

  try {
    const res = await fetch(`${API_URL}/api/attendance/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ barcode: barcode.trim() })
    });

    const data = await res.json();

    if (!res.ok) {
      showToast('❌ الكود غير مسجل في النظام', 'error');
      return;
    }

    if (data.alreadyCheckedIn) {
      showToast(`⚠️ مسجل مسبقاً: ${data.student.name}`, 'warning');
    } else {
      showToast(`✅ تم تسجيل دخول: ${data.student.name}`, 'success');
      playSuccessSound();
    }
  } catch (err) {
    showToast('❌ خطأ في الاتصال', 'error');
  }
}

function playSuccessSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    // Nice two-tone beep
    osc.frequency.value = 880;
    gain.gain.value = 0.15;
    osc.start();

    setTimeout(() => {
      osc.frequency.value = 1320;
    }, 100);

    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.3);
    osc.stop(ctx.currentTime + 0.3);
  } catch (e) {}
}

// Events
submitBarcode.addEventListener('click', () => {
  checkIn(barcodeInput.value);
  barcodeInput.value = '';
});

barcodeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    checkIn(barcodeInput.value);
    barcodeInput.value = '';
  }
});

startCameraBtn.addEventListener('click', startCamera);
stopCameraBtn.addEventListener('click', stopCamera);

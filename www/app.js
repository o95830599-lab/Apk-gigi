// نام پایگاه داده IndexedDB برای ذخیره آفلاین عکس‌ها در گوشی
const DB_NAME = 'PhotoReelsDB';
const DB_VERSION = 1;
const STORE_NAME = 'reels';

let db = null;
let currentSelectedFileBase64 = null;
let currentSelectedFileName = '';

// ۱. راه‌اندازی IndexedDB
function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const dbInstance = event.target.result;
      if (!dbInstance.objectStoreNames.contains(STORE_NAME)) {
        dbInstance.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    };

    request.onsuccess = (event) => {
      db = event.target.result;
      resolve(db);
    };

    request.onerror = (event) => {
      reject('خطا در باز کردن پایگاه داده: ' + event.target.errorCode);
    };
  });
}

// ذخیره عکس جدید
function savePhotoToDB(photoObj) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.add(photoObj);

    request.onsuccess = () => resolve(request.result);
    request.onerror = (e) => reject(e);
  });
}

// گرفتن تمام عکس‌ها
function getAllPhotosFromDB() {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      // مرتب‌سازی بر اساس جدیدترین
      const photos = request.result.sort((a, b) => b.timestamp - a.timestamp);
      resolve(photos);
    };
    request.onerror = (e) => reject(e);
  });
}

// بروزرسانی لایک
function updatePhotoLikeInDB(id, isLiked) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const getRequest = store.get(id);

    getRequest.onsuccess = () => {
      const data = getRequest.result;
      if (data) {
        data.isLiked = isLiked;
        const updateRequest = store.put(data);
        updateRequest.onsuccess = () => resolve();
        updateRequest.onerror = (e) => reject(e);
      } else {
        reject('عکس پیدا نشد');
      }
    };
  });
}

// تغییر حالت نمایش عکس (Cover / Contain)
function updatePhotoModeInDB(id, mode) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const getRequest = store.get(id);

    getRequest.onsuccess = () => {
      const data = getRequest.result;
      if (data) {
        data.mode = mode;
        const updateRequest = store.put(data);
        updateRequest.onsuccess = () => resolve();
        updateRequest.onerror = (e) => reject(e);
      }
    };
  });
}

// حذف عکس
function deletePhotoFromDB(id) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = (e) => reject(e);
  });
}

// ۲. منطق رابط کاربری و رندرینگ ریلز
const reelsContainer = document.getElementById('reelsContainer');
const emptyState = document.getElementById('emptyState');
const addModal = document.getElementById('addModal');
const loader = document.getElementById('loader');

// تبدیل فایل به Base64 با بالاترین کیفیت
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
  });
}

// نمایش و رندر ریلزها
async function loadReels() {
  try {
    const photos = await getAllPhotosFromDB();
    reelsContainer.innerHTML = '';

    if (photos.length === 0) {
      emptyState.style.display = 'block';
      reelsContainer.style.display = 'none';
      return;
    }

    emptyState.style.display = 'none';
    reelsContainer.style.display = 'block';

    photos.forEach((photo) => {
      const slide = document.createElement('div');
      slide.className = 'reel-slide';
      slide.dataset.id = photo.id;

      const displayMode = photo.mode || 'cover';
      const likeClass = photo.isLiked ? 'liked' : '';
      const likeIcon = photo.isLiked ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
      const modeIcon = displayMode === 'cover' ? 'fa-solid fa-compress' : 'fa-solid fa-expand';
      const modeText = displayMode === 'cover' ? 'کامل' : 'پر کردن';

      slide.innerHTML = `
        <div class="reel-image-wrapper">
          <img src="${photo.data}" class="reel-img ${displayMode}" alt="Reel Photo" loading="lazy">
        </div>
        <div class="reel-overlay"></div>

        <!-- اطلاعات پایین -->
        <div class="reel-bottom-info">
          <div class="reel-user-row">
            <div class="reel-avatar"><i class="fa-solid fa-user"></i></div>
            <span class="reel-username">کاربر من</span>
            <span class="reel-date">${photo.dateString}</span>
          </div>
          <div class="reel-caption">${photo.caption || 'بدون کپشن...'}</div>
          <div class="reel-music-tag">
            <i class="fa-solid fa-music"></i>
            <marquee behavior="scroll" direction="right">آلبوم عکس‌های من • صدای اصلی</marquee>
          </div>
        </div>

        <!-- دکمه‌های کناری ریلز -->
        <div class="reel-actions-panel">
          <button class="action-btn toggle-like ${likeClass}" onclick="toggleLike(${photo.id}, this)">
            <div class="action-icon-circle">
              <i class="${likeIcon}"></i>
            </div>
            <span class="action-label">${photo.isLiked ? 'پسندیدم' : 'لایک'}</span>
          </button>

          <button class="action-btn" onclick="toggleDisplayMode(${photo.id}, this)">
            <div class="action-icon-circle">
              <i class="${modeIcon}"></i>
            </div>
            <span class="action-label">${modeText}</span>
          </button>

          <button class="action-btn delete-btn" onclick="deletePhoto(${photo.id}, this)">
            <div class="action-icon-circle">
              <i class="fa-regular fa-trash-can"></i>
            </div>
            <span class="action-label">حذف</span>
          </button>
        </div>
      `;
      reelsContainer.appendChild(slide);
    });
  } catch (err) {
    console.error('خطا در بارگذاری ریلز:', err);
  }
}

// ۳. عملیات‌های لایک، تغییر حالت و حذف
window.toggleLike = async function(id, btn) {
  const isCurrentlyLiked = btn.classList.contains('liked');
  const newLiked = !isCurrentlyLiked;
  await updatePhotoLikeInDB(id, newLiked);

  if (newLiked) {
    btn.classList.add('liked');
    btn.querySelector('i').className = 'fa-solid fa-heart';
    btn.querySelector('.action-label').innerText = 'پسندیدم';
  } else {
    btn.classList.remove('liked');
    btn.querySelector('i').className = 'fa-regular fa-heart';
    btn.querySelector('.action-label').innerText = 'لایک';
  }
};

window.toggleDisplayMode = async function(id, btn) {
  const slide = btn.closest('.reel-slide');
  const img = slide.querySelector('.reel-img');
  const isCover = img.classList.contains('cover');
  const newMode = isCover ? 'contain' : 'cover';

  await updatePhotoModeInDB(id, newMode);

  if (newMode === 'cover') {
    img.className = 'reel-img cover';
    btn.querySelector('i').className = 'fa-solid fa-compress';
    btn.querySelector('.action-label').innerText = 'کامل';
  } else {
    img.className = 'reel-img contain';
    btn.querySelector('i').className = 'fa-solid fa-expand';
    btn.querySelector('.action-label').innerText = 'پر کردن';
  }
};

window.deletePhoto = async function(id, btn) {
  if (confirm('آیا از حذف این عکس از ریلز مطمئن هستید؟')) {
    await deletePhotoFromDB(id);
    const slide = btn.closest('.reel-slide');
    slide.remove();
    const remaining = await getAllPhotosFromDB();
    if (remaining.length === 0) {
      emptyState.style.display = 'block';
      reelsContainer.style.display = 'none';
    }
  }
};

// ۴. مدیریت انتخاب فایل با پلاگین Capawesome File Picker و فال‌بک
const pickerArea = document.getElementById('pickerArea');
const hiddenFileInput = document.getElementById('hiddenFileInput');
const fileSelectedName = document.getElementById('fileSelectedName');
const pickerText = document.getElementById('pickerText');

async function pickPhoto() {
  const FilePicker = window.Capacitor?.Plugins?.FilePicker;

  if (FilePicker) {
    try {
      showLoader('در حال باز کردن گالری...');
      const result = await FilePicker.pickImages({
        limit: 1,
        readData: true
      });
      hideLoader();

      if (result.files && result.files.length > 0) {
        const file = result.files[0];
        currentSelectedFileName = file.name || 'photo.jpg';
        // فرمت دادن به Base64
        const mimeType = file.mimeType || 'image/jpeg';
        currentSelectedFileBase64 = `data:${mimeType};base64,${file.data}`;

        fileSelectedName.innerText = `عکس انتخاب شد: ${currentSelectedFileName}`;
        fileSelectedName.style.display = 'inline-block';
        pickerText.innerText = 'تغییر عکس';
      }
    } catch (err) {
      hideLoader();
      console.log('خطا در Capawesome FilePicker، تلاش با فال‌بک مرورگر:', err);
      hiddenFileInput.click();
    }
  } else {
    // فال‌بک مرورگر
    hiddenFileInput.click();
  }
}

pickerArea.addEventListener('click', pickPhoto);

hiddenFileInput.addEventListener('change', async (e) => {
  if (e.target.files && e.target.files.length > 0) {
    const file = e.target.files[0];
    showLoader('در حال خواندن عکس...');
    try {
      currentSelectedFileName = file.name;
      currentSelectedFileBase64 = await fileToBase64(file);
      fileSelectedName.innerText = `عکس انتخاب شد: ${file.name}`;
      fileSelectedName.style.display = 'inline-block';
      pickerText.innerText = 'تغییر عکس';
    } catch (err) {
      alert('خطا در خواندن فایل عکس');
    } finally {
      hideLoader();
    }
  }
});

// ۵. مدیریت مدال و دکمه‌ها
const openAddModalBtn = document.getElementById('openAddModalBtn');
const emptyAddBtn = document.getElementById('emptyAddBtn');
const closeModalBtn = document.getElementById('closeModalBtn');
const savePhotoBtn = document.getElementById('savePhotoBtn');
const photoCaption = document.getElementById('photoCaption');

function showAddModal() {
  addModal.style.display = 'flex';
  photoCaption.value = '';
  currentSelectedFileBase64 = null;
  currentSelectedFileName = '';
  fileSelectedName.style.display = 'none';
  pickerText.innerText = 'انتخاب عکس از گالری';
}

function hideAddModal() {
  addModal.style.display = 'none';
}

openAddModalBtn.addEventListener('click', showAddModal);
emptyAddBtn.addEventListener('click', showAddModal);
closeModalBtn.addEventListener('click', hideAddModal);

// بستن مدال با کلیک بیرون از آن
addModal.addEventListener('click', (e) => {
  if (e.target === addModal) hideAddModal();
});

savePhotoBtn.addEventListener('click', async () => {
  if (!currentSelectedFileBase64) {
    alert('لطفاً ابتدا یک عکس انتخاب کنید!');
    return;
  }

  showLoader('در حال ذخیره در حافظه گوشی...');

  const selectedMode = document.querySelector('input[name="displayMode"]:checked').value;
  const now = new Date();
  const dateString = now.toLocaleDateString('fa-IR', { month: 'long', day: 'numeric' });

  const photoObj = {
    data: currentSelectedFileBase64,
    caption: photoCaption.value.trim(),
    mode: selectedMode,
    isLiked: false,
    timestamp: Date.now(),
    dateString: dateString
  };

  try {
    await savePhotoToDB(photoObj);
    hideLoader();
    hideAddModal();
    await loadReels();
    // اسکرول به بالا (جدیدترین ریلز)
    reelsContainer.scrollTop = 0;
  } catch (err) {
    hideLoader();
    alert('خطا در ذخیره عکس: ' + err);
  }
});

function showLoader(text) {
  document.getElementById('loaderText').innerText = text;
  loader.style.display = 'flex';
}

function hideLoader() {
  loader.style.display = 'none';
}

// ۶. شروع برنامه
window.addEventListener('DOMContentLoaded', async () => {
  try {
    await initDB();
    await loadReels();
  } catch (e) {
    console.error(e);
  }
});

/**
 * 大阪府内 聴覚障害者対応施設マップ
 * メインアプリケーション
 */

// グローバル変数
let map;
let markers = []; // Google Mapsマーカー配列
let facilities = [];
let filteredFacilities = [];
let currentTab = 'all';
let signLanguageMode = false;
let mapInitialized = false;

// 指文字マッピング（ひらがな・カタカナ → 指文字画像/テキスト）
const signLanguageMap = {
  'あ': '👋', 'い': '✋', 'う': '🤚', 'え': '🖐', 'お': '✌',
  'か': '👌', 'き': '🤏', 'く': '👈', 'け': '👉', 'こ': '👆',
  'さ': '👇', 'し': '☝', 'す': '👍', 'せ': '👎', 'そ': '✊',
  'た': '👊', 'ち': '🤛', 'つ': '🤜', 'て': '🤞', 'と': '🤟',
  'な': '🤘', 'に': '🤙', 'ぬ': '👈', 'ね': '👉', 'の': '👆',
  'は': '👇', 'ひ': '☝', 'ふ': '👍', 'へ': '👎', 'ほ': '✊',
  'ま': '👊', 'み': '🤛', 'む': '🤜', 'め': '🤞', 'も': '🤟',
  'や': '🤘', 'ゆ': '🤙', 'よ': '👋',
  'ら': '✋', 'り': '🤚', 'る': '🖐', 'れ': '✌', 'ろ': '👌',
  'わ': '🤏', 'を': '👈', 'ん': '👉'
};

/**
 * 初期化
 */
document.addEventListener('DOMContentLoaded', () => {
  initAuth();
  initLoginForm();
  // Firebase: optional initialization for editing functionality
  if (typeof ENABLE_FIREBASE !== 'undefined' && ENABLE_FIREBASE && typeof FIREBASE_CONFIG !== 'undefined') {
    initFirebase();
    initFirebaseAuth();
  }
  initSearch();
  initFilters();
  initTabs();
  initPopup();
  // Google Maps APIの読み込み完了を待つ
  if (typeof google !== 'undefined' && google.maps) {
    initMap();
    if (typeof ENABLE_FIREBASE !== 'undefined' && ENABLE_FIREBASE && typeof FIREBASE_CONFIG !== 'undefined') {
      loadFacilitiesFromFirestore();
    } else {
      loadFacilities();
    }
  }
});

/**
 * Google Maps API読み込み完了時のコールバック
 */
function initGoogleMap() {
  initMap();
  if (typeof ENABLE_FIREBASE !== 'undefined' && ENABLE_FIREBASE && typeof FIREBASE_CONFIG !== 'undefined') {
    loadFacilitiesFromFirestore();
  } else {
    loadFacilities();
  }
}

/**
 * Firebase initialization (optional)
 */
function initFirebase() {
  try {
    firebase.initializeApp(FIREBASE_CONFIG);
    console.info('Firebase initialized');
  } catch (e) {
    console.warn('Firebase initialization failed', e);
  }
}

/**
 * Simple Firebase Auth for admin editing (email/password prompt fallback)
 */
function initFirebaseAuth() {
  const loginBtn = document.getElementById('firebase-login-btn');
  const editToggle = document.getElementById('edit-mode-toggle');

  if (!loginBtn || !editToggle) return;

  loginBtn.addEventListener('click', async () => {
    if (!firebase || !firebase.auth) {
      alert('Firebase Authが利用できません。設定を確認してください。');
      return;
    }

    const user = firebase.auth().currentUser;
    if (user) {
      // サインアウト
      await firebase.auth().signOut();
      loginBtn.textContent = '管理者ログイン';
      editToggle.checked = false;
      editToggle.disabled = true;
      alert('サインアウトしました');
      return;
    }

    // 簡易: メール/パスワードでログインを試行（適切なUIに置き換えてください）
    const email = prompt('管理者メールアドレスを入力:');
    if (!email) return;
    const password = prompt('パスワードを入力:');
    if (!password) return;

    try {
      await firebase.auth().signInWithEmailAndPassword(email, password);
      loginBtn.textContent = 'サインアウト';
      editToggle.disabled = false;
      alert('ログイン成功: 編集モードを有効にしてください');
    } catch (err) {
      console.error('ログイン失敗', err);
      alert('ログインに失敗しました: ' + err.message);
    }
  });

  // 編集モード: 認証済みかどうかのチェック
  firebase.auth().onAuthStateChanged(user => {
    editToggle.disabled = !user;
    if (!user) {
      editToggle.checked = false;
    }
  });

  // 編集モード切替: on/off
  editToggle.addEventListener('change', (e) => {
    const enabled = e.target.checked;
    // 編集モードがオンの場合、管理者権限が必要
    const user = firebase.auth().currentUser;
    if (enabled && !user) {
      alert('編集するにはログインが必要です');
      editToggle.checked = false;
      return;
    }
    document.body.classList.toggle('edit-mode', enabled);
  });
}

/**
 * 認証機能（簡易）
 */
function initAuth() {
  const username = localStorage.getItem('username');
  if (username) {
    showMainScreen();
  } else {
    showLoginScreen();
  }
}

function showLoginScreen() {
  document.getElementById('login-screen').classList.add('active');
  document.getElementById('main-screen').classList.remove('active');
}

function showMainScreen() {
  document.getElementById('login-screen').classList.remove('active');
  document.getElementById('main-screen').classList.add('active');
  
  // 地図がまだ初期化されていない場合は初期化
  if (!mapInitialized && typeof google !== 'undefined' && google.maps) {
    initMap();
    loadFacilities();
  }
}

function initLoginForm() {
  const form = document.getElementById('login-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value || 'ゲスト';
    localStorage.setItem('username', username);
    showMainScreen();
  });

  document.getElementById('logout-btn').addEventListener('click', () => {
    localStorage.removeItem('username');
    showLoginScreen();
  });
}

/**
 * 地図の初期化（Google Maps）
 */
function initMap() {
  if (mapInitialized) return;
  
  const mapElement = document.getElementById('map');
  if (!mapElement) return;

  // Google Maps地図の作成
  map = new google.maps.Map(mapElement, {
    center: { lat: 34.6937, lng: 135.5023 }, // 大阪府庁付近
    zoom: 11,
    mapTypeControl: true,
    streetViewControl: true,
    fullscreenControl: true
  });

  mapInitialized = true;
}

/**
 * マーカーの色を決定（Google Maps用アイコンURL生成）
 */
function getMarkerIcon(support) {
  let color = '#999999'; // デフォルト：グレー
  
  if (support.has_sign_language && support.has_written_comm) {
    color = '#00AA44'; // 緑：両方対応
  } else if (support.has_sign_language) {
    color = '#0066CC'; // 青：手話対応
  } else if (support.has_written_comm) {
    color = '#FF6600'; // オレンジ：筆談対応
  }

  // Google Mapsのマーカーアイコンを生成
  return {
    path: google.maps.SymbolPath.CIRCLE,
    fillColor: color,
    fillOpacity: 1,
    strokeColor: '#FFFFFF',
    strokeWeight: 2,
    scale: 8
  };
}

/**
 * 施設データの読み込み
 */
async function loadFacilities() {
  if (!mapInitialized) {
    // 地図が初期化されるまで待つ
    setTimeout(loadFacilities, 100);
    return;
  }

  try {
    const response = await fetch('data/facilities.geojson');
    const geoJSON = await response.json();
    
    facilities = geoJSON.features.map(feature => ({
      id: feature.id,
      name: feature.properties.name,
      address: feature.properties.address,
      phone: feature.properties.phone,
      fax: feature.properties.fax,
      email: feature.properties.email,
      url: feature.properties.url,
      support: feature.properties.support,
      note: feature.properties.note,
      coordinates: feature.geometry.coordinates // [lng, lat]
    }));

    filteredFacilities = [...facilities];
    updateMap();
    updateFacilityList();
  } catch (error) {
    console.error('施設データの読み込みに失敗しました:', error);
    document.getElementById('facility-list').innerHTML = 
      '<div class="empty-state">データの読み込みに失敗しました</div>';
  }
}

/**
 * Firestoreから施設データを読み込む
 */
async function loadFacilitiesFromFirestore() {
  if (!mapInitialized) {
    setTimeout(loadFacilitiesFromFirestore, 100);
    return;
  }

  try {
    const db = firebase.firestore();
    const snapshot = await db.collection('facilities').get();
    const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    facilities = docs.map(feature => ({
      id: feature.id,
      name: feature.name,
      address: feature.address,
      phone: feature.phone,
      fax: feature.fax || null,
      email: feature.email || null,
      url: feature.url || null,
      support: feature.support || {},
      note: feature.note || null,
      coordinates: [feature.coordinates?.[0] || feature.lon || 0, feature.coordinates?.[1] || feature.lat || 0]
    }));

    filteredFacilities = [...facilities];
    updateMap();
    updateFacilityList();
  } catch (error) {
    console.error('Firestoreからの読み込みに失敗しました:', error);
    // フォールバック
    loadFacilities();
  }
}

/**
 * Firestoreに施設を保存（作成 or 更新）
 */
async function saveFacilityToFirestore(facility) {
  if (!firebase || !firebase.firestore) throw new Error('Firestoreが利用できません');
  const db = firebase.firestore();
  if (facility.id && !facility.id.startsWith('facility_')) {
    // 既存IDはそのまま更新
    await db.collection('facilities').doc(facility.id).set(facility, { merge: true });
  } else {
    // 新規作成
    const docRef = await db.collection('facilities').add(facility);
    facility.id = docRef.id;
  }
  return facility;
}

/**
 * Firestoreの施設を削除
 */
async function deleteFacilityFromFirestore(id) {
  if (!firebase || !firebase.firestore) throw new Error('Firestoreが利用できません');
  const db = firebase.firestore();
  await db.collection('facilities').doc(id).delete();
}

/**
 * 地図の更新（Google Maps）
 */
function updateMap() {
  if (!mapInitialized) return;

  // 既存のマーカーを削除
  markers.forEach(marker => marker.setMap(null));
  markers = [];
  
  // 新しいマーカーを追加
  filteredFacilities.forEach(facility => {
    const marker = new google.maps.Marker({
      position: { 
        lat: facility.coordinates[1], // GeoJSONは [lng, lat] の順序
        lng: facility.coordinates[0]
      },
      map: map,
      icon: getMarkerIcon(facility.support),
      title: facility.name
    });

    // マーカークリックイベント
    marker.addListener('click', () => {
      showFacilityPopup(facility);
    });

    // マーカーに施設データを保存
    marker.facilityData = facility;
    markers.push(marker);
  });

  // 地図の範囲を調整
  if (filteredFacilities.length > 0) {
    const bounds = new google.maps.LatLngBounds();
    filteredFacilities.forEach(facility => {
      bounds.extend({
        lat: facility.coordinates[1],
        lng: facility.coordinates[0]
      });
    });
    map.fitBounds(bounds, { padding: 50 });
  }
}

/**
 * 検索機能
 */
function initSearch() {
  const searchInput = document.getElementById('keyword-search');
  searchInput.addEventListener('input', (e) => {
    applyFilters();
  });
}

/**
 * フィルタ機能
 */
function initFilters() {
  const checkboxes = document.querySelectorAll('.filter-checkbox');
  checkboxes.forEach(checkbox => {
    checkbox.addEventListener('change', () => {
      applyFilters();
    });
  });
}

function applyFilters() {
  const keyword = document.getElementById('keyword-search').value.toLowerCase();
  const activeFilters = Array.from(document.querySelectorAll('.filter-checkbox:checked'))
    .map(cb => cb.dataset.filter);

  filteredFacilities = facilities.filter(facility => {
    // キーワード検索
    const matchesKeyword = !keyword || 
      facility.name.toLowerCase().includes(keyword) ||
      facility.address.toLowerCase().includes(keyword);

    // フィルタ条件
    const matchesFilters = activeFilters.length === 0 || 
      activeFilters.every(filter => facility.support[filter] === true);

    // タブフィルタ
    const matchesTab = matchesTabFilter(facility.id);

    return matchesKeyword && matchesFilters && matchesTab;
  });

  updateMap();
  updateFacilityList();
}

/**
 * タブフィルタ
 */
function matchesTabFilter(facilityId) {
  if (currentTab === 'all') return true;
  if (currentTab === 'favorites') {
    const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
    return favorites.includes(facilityId);
  }
  if (currentTab === 'reviewed') {
    const reviews = JSON.parse(localStorage.getItem('reviews') || '{}');
    return reviews[facilityId] !== undefined;
  }
  return true;
}

/**
 * タブ機能
 */
function initTabs() {
  const tabButtons = document.querySelectorAll('.tab-btn');
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      tabButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentTab = btn.dataset.tab;
      applyFilters();
    });
  });
}

/**
 * 施設リストの更新
 */
function updateFacilityList() {
  const listContainer = document.getElementById('facility-list');
  const resultCount = document.getElementById('result-count');
  
  resultCount.textContent = filteredFacilities.length;

  if (filteredFacilities.length === 0) {
    listContainer.innerHTML = '<div class="empty-state">該当する施設が見つかりません</div>';
    return;
  }

  listContainer.innerHTML = filteredFacilities.map(facility => {
    const name = signLanguageMode ? convertToSignLanguage(facility.name) : facility.name;
    const supportBadges = getSupportBadges(facility.support);
    
    return `
      <div class="facility-item" data-id="${facility.id}">
        <div class="facility-name">${name}</div>
        <div class="facility-address">${facility.address}</div>
        <div class="facility-support">${supportBadges}</div>
      </div>
    `;
  }).join('');

  // クリックイベント
  listContainer.querySelectorAll('.facility-item').forEach(item => {
    item.addEventListener('click', () => {
      const facilityId = item.dataset.id;
      const facility = facilities.find(f => f.id === facilityId);
      if (facility) {
        showFacilityPopup(facility);
        // 地図の中心を移動
        map.setCenter({
          lat: facility.coordinates[1],
          lng: facility.coordinates[0]
        });
        map.setZoom(15);
      }
    });
  });
}

/**
 * 支援バッジの生成
 */
function getSupportBadges(support) {
  const badges = [];
  if (support.has_sign_language) badges.push('<span class="support-badge">👋 手話</span>');
  if (support.has_written_comm) badges.push('<span class="support-badge">✍️ 筆談</span>');
  if (support.has_hearing_loop) badges.push('<span class="support-badge">🔊 ループ</span>');
  if (support.has_facsimile) badges.push('<span class="support-badge">📠 FAX</span>');
  if (support.has_email || support.has_web_inquiry) badges.push('<span class="support-badge">📧 メール/Web</span>');
  return badges.join('');
}

/**
 * 施設詳細ポップアップ
 */
function initPopup() {
  const popup = document.getElementById('facility-popup');
  const closeBtn = document.getElementById('popup-close');
  
  closeBtn.addEventListener('click', () => {
    popup.classList.remove('active');
  });

  popup.addEventListener('click', (e) => {
    if (e.target === popup) {
      popup.classList.remove('active');
    }
  });
}

function showFacilityPopup(facility) {
  const popup = document.getElementById('facility-popup');
  const popupBody = document.getElementById('popup-body');
  
  const name = signLanguageMode ? convertToSignLanguage(facility.name) : facility.name;
  const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
  const isFavorite = favorites.includes(facility.id);
  const reviews = JSON.parse(localStorage.getItem('reviews') || '{}');
  const userReview = reviews[facility.id];

  popupBody.innerHTML = `
    <h3>${name}</h3>
    <div class="popup-info">
      <div class="popup-info-item">
        <span class="popup-info-label">住所</span>
        <span class="popup-info-value">${facility.address || '情報なし'}</span>
      </div>
      <div class="popup-info-item">
        <span class="popup-info-label">電話</span>
        <span class="popup-info-value">${facility.phone || '情報なし'}</span>
      </div>
      ${facility.fax ? `
      <div class="popup-info-item">
        <span class="popup-info-label">FAX</span>
        <span class="popup-info-value"><strong>${facility.fax}</strong></span>
      </div>
      ` : ''}
      ${facility.email ? `
      <div class="popup-info-item">
        <span class="popup-info-label">メール</span>
        <span class="popup-info-value"><strong><a href="mailto:${facility.email}">${facility.email}</a></strong></span>
      </div>
      ` : ''}
      ${facility.url ? `
      <div class="popup-info-item">
        <span class="popup-info-label">URL</span>
        <span class="popup-info-value"><a href="${facility.url}" target="_blank">${facility.url}</a></span>
      </div>
      ` : ''}
    </div>
    <div class="popup-support">
      <h4>支援内容</h4>
      <div class="facility-support">${getSupportBadges(facility.support)}</div>
      ${facility.note ? `<p style="margin-top: 0.5rem; font-size: 0.9rem;">${facility.note}</p>` : ''}
    </div>
    <div class="popup-actions">
      <button class="btn-favorite ${isFavorite ? 'active' : ''}" data-id="${facility.id}">
        ${isFavorite ? '★ お気に入り解除' : '☆ お気に入りに追加'}
      </button>
    </div>
    <div class="review-section">
      <h4>レビュー</h4>
      ${userReview ? `
        <div class="review-item">
          <div class="review-rating">${'★'.repeat(userReview.rating)}${'☆'.repeat(5 - userReview.rating)}</div>
          <div class="review-text">${userReview.text || ''}</div>
        </div>
      ` : `
        <div class="review-form">
          <div class="rating" id="rating-stars">
            ${[1, 2, 3, 4, 5].map(i => `<span class="rating-star" data-rating="${i}">☆</span>`).join('')}
          </div>
          <textarea id="review-text" placeholder="レビューを入力（任意）"></textarea>
          <button class="btn btn-primary" style="margin-top: 0.5rem;" data-id="${facility.id}" id="submit-review">評価を送信</button>
        </div>
      `}
      <div class="reviews-list" id="reviews-list"></div>
    </div>
  `;

  // お気に入りボタン
  const favoriteBtn = popupBody.querySelector('.btn-favorite');
  favoriteBtn.addEventListener('click', () => {
    toggleFavorite(facility.id);
    showFacilityPopup(facility);
  });

  // レビュー送信
  const submitBtn = popupBody.querySelector('#submit-review');
  if (submitBtn) {
    submitBtn.addEventListener('click', () => {
      const rating = popupBody.querySelector('.rating-star.active')?.dataset.rating || 0;
      const text = popupBody.querySelector('#review-text').value;
      saveReview(facility.id, parseInt(rating), text);
      showFacilityPopup(facility);
    });

    // 星の評価
    popupBody.querySelectorAll('.rating-star').forEach(star => {
      star.addEventListener('click', () => {
        const rating = parseInt(star.dataset.rating);
        popupBody.querySelectorAll('.rating-star').forEach((s, i) => {
          s.classList.toggle('active', i < rating);
          s.textContent = i < rating ? '★' : '☆';
        });
      });
    });
  }

  popup.classList.add('active');

  // 編集ボタン（編集モードがオンかつFirebaseが有効）
  const editToggle = document.getElementById('edit-mode-toggle');
  if (editToggle && editToggle.checked && typeof ENABLE_FIREBASE !== 'undefined' && ENABLE_FIREBASE) {
    const editBtn = document.createElement('button');
    editBtn.className = 'btn btn-secondary';
    editBtn.textContent = '編集';
    editBtn.addEventListener('click', () => {
      openEditForm(facility);
    });
    popupBody.querySelector('.popup-actions').appendChild(editBtn);
  }
}

/**
 * 編集フォームの表示（簡易）
 */
function openEditForm(facility) {
  const popup = document.getElementById('facility-popup');
  const popupBody = document.getElementById('popup-body');

  const formHtml = `
    <h3>編集: ${facility.name}</h3>
    <label>名称<br><input id="edit-name" value="${facility.name || ''}"></label>
    <label>住所<br><input id="edit-address" value="${facility.address || ''}"></label>
    <label>電話<br><input id="edit-phone" value="${facility.phone || ''}"></label>
    <label>緯度<br><input id="edit-lat" value="${facility.coordinates?.[1] || ''}"></label>
    <label>経度<br><input id="edit-lng" value="${facility.coordinates?.[0] || ''}"></label>
    <label>備考<br><textarea id="edit-note">${facility.note || ''}</textarea></label>
    <div style="margin-top:0.5rem;">
      <button id="save-facility" class="btn btn-primary">保存</button>
      <button id="cancel-edit" class="btn btn-secondary">キャンセル</button>
      <button id="delete-facility" class="btn btn-danger">削除</button>
    </div>
  `;

  popupBody.innerHTML = formHtml;

  document.getElementById('cancel-edit').addEventListener('click', () => showFacilityPopup(facility));
  document.getElementById('save-facility').addEventListener('click', async () => {
    const updated = {
      id: facility.id,
      name: document.getElementById('edit-name').value,
      address: document.getElementById('edit-address').value,
      phone: document.getElementById('edit-phone').value,
      note: document.getElementById('edit-note').value,
      coordinates: [parseFloat(document.getElementById('edit-lng').value), parseFloat(document.getElementById('edit-lat').value)]
    };
    try {
      await saveFacilityToFirestore(updated);
      alert('保存しました');
      // リロード
      loadFacilitiesFromFirestore();
    } catch (err) {
      console.error('保存エラー', err);
      alert('保存に失敗しました: ' + err.message);
    }
  });

  document.getElementById('delete-facility').addEventListener('click', async () => {
    if (!confirm('本当に削除しますか？')) return;
    try {
      await deleteFacilityFromFirestore(facility.id);
      alert('削除しました');
      popup.classList.remove('active');
      loadFacilitiesFromFirestore();
    } catch (err) {
      console.error('削除エラー', err);
      alert('削除に失敗しました: ' + err.message);
    }
  });
}

/**
 * お気に入り機能
 */
function toggleFavorite(facilityId) {
  const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
  const index = favorites.indexOf(facilityId);
  
  if (index > -1) {
    favorites.splice(index, 1);
  } else {
    favorites.push(facilityId);
  }
  
  localStorage.setItem('favorites', JSON.stringify(favorites));
  applyFilters();
}

/**
 * レビュー機能
 */
function saveReview(facilityId, rating, text) {
  const reviews = JSON.parse(localStorage.getItem('reviews') || '{}');
  reviews[facilityId] = { rating, text, date: new Date().toISOString() };
  localStorage.setItem('reviews', JSON.stringify(reviews));
}

/**
 * 指文字フォント切り替え
 */
function initSignLanguageToggle() {
  const toggle = document.getElementById('sign-language-font-toggle');
  if (!toggle) return;
  
  toggle.addEventListener('change', (e) => {
    signLanguageMode = e.target.checked;
    document.body.classList.toggle('sign-language-mode', signLanguageMode);
    updateFacilityList();
    
    // ポップアップが開いている場合は再表示
    const popup = document.getElementById('facility-popup');
    if (popup.classList.contains('active')) {
      const facilityId = popup.querySelector('.btn-favorite')?.dataset.id;
      if (facilityId) {
        const facility = facilities.find(f => f.id === facilityId);
        if (facility) {
          showFacilityPopup(facility);
        }
      }
    }
  });
}

// 指文字フォント切り替えの初期化を追加
document.addEventListener('DOMContentLoaded', () => {
  initSignLanguageToggle();
});

/**
 * 指文字変換（簡易版）
 */
function convertToSignLanguage(text) {
  if (!signLanguageMode) return text;
  
  // ひらがな・カタカナを指文字に変換
  return text.split('').map(char => {
    const hiragana = char.toLowerCase();
    if (signLanguageMap[hiragana]) {
      return `<span class="sign-char">${signLanguageMap[hiragana]}</span>`;
    }
    return char;
  }).join('');
}

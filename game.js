import { DISTRICTS, WEATHER_POOL, BASE_PRICES, UPGRADES, WORKERS } from './data.js';
import { initFirebase } from './firebase.js';

const STORAGE_KEY = 'memleket_save_v1';

const defaultState = {
  uid: 'local-player',
  name: 'Nisa Ağa',
  avatar: 'kadin',
  friendCode: 'HTY-' + Math.floor(1000 + Math.random() * 9000),
  money: 12450,
  day: 1,
  reputation: 0,
  totalSoldKg: 0,
  activeDistrict: 'iskenderun',
  ownedDistricts: ['iskenderun'],
  inventory: { zeytin: 10, narenciye: 15, biber: 10, zeytinyagi: 0, salca: 0 },
  plots: { zeytin: 100, narenciye: 100, biber: 100 },
  upgrades: {},
  workers: {},
  loan: { amount: 0, dueDay: 0 },
  insuranceDays: 0,
  weatherIndex: 0,
  forecast: [0, 1, 0],
  persuade: { muhtar: 0, tv: 0, vekil: 0 },
  muhtarByDistrict: {},
  myVotes: {},
  friends: [
    { code: 'HTY-1923', name: 'Mehmet Çiftçi', district: 'Samandağ' },
    { code: 'HTY-7432', name: 'Ayşe Teyze', district: 'Altınözü' },
  ],
  transfers: [],
};

let state = loadLocalState();
let fb = { enabled: false };
let selectedDistrict = 'iskenderun';
let selectedMuhtarDistrict = 'iskenderun';

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(defaultState);
    return { ...structuredClone(defaultState), ...JSON.parse(raw) };
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function fmtTL(n) {
  return `${Math.round(n).toLocaleString('tr-TR')} TL`;
}

function seasonName(day) {
  const idx = Math.floor(((day - 1) % 120) / 30);
  return ['İlkbahar', 'Yaz', 'Sonbahar', 'Kış'][idx];
}

function toast(msg) {
  const box = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function floatPop(text, leftPct = 45) {
  const layer = document.getElementById('floating-layer');
  const el = document.createElement('div');
  el.className = 'float-pop';
  el.textContent = text;
  el.style.left = `${leftPct}%`;
  el.style.top = '48%';
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

function checkShowTutorial() {
  if (!localStorage.getItem('memleket_tutorial_seen')) {
    document.getElementById('tutorial-screen').classList.remove('hidden');
  }
}

function renderHUD() {
  document.getElementById('hud-avatar').textContent = state.avatar === 'kadin' ? '👩' : '👨';
  document.getElementById('sprite-emoji').textContent = state.avatar === 'kadin' ? '👩' : '👨';
  document.getElementById('hud-name').textContent = state.name;
  const dist = DISTRICTS.find((d) => d.id === state.activeDistrict) || DISTRICTS[0];
  document.getElementById('hud-district').textContent = dist.name;
  document.getElementById('hud-money').textContent = fmtTL(state.money);
  document.getElementById('hud-day').textContent = `Gün ${state.day} • ${seasonName(state.day)}`;
  document.getElementById('hud-reputation').textContent = `⭐ ${state.reputation} İtibar`;
  document.getElementById('my-friend-code').textContent = `Kod: ${state.friendCode}`;

  const w = WEATHER_POOL[state.weatherIndex];
  document.getElementById('hud-weather').textContent = `${w.icon} ${w.temp}°C`;
  const fcIcons = state.forecast.map((i) => WEATHER_POOL[i].icon).join(' → ');
  document.getElementById('forecast-badge').textContent = `3 Günlük: ${fcIcons}`;
  document.getElementById('active-garden-badge').textContent = `${dist.name} Bahçesi`;

  const banner = document.getElementById('garden-scene');
  banner.className = `garden-banner weather-${w.id}`;
}

function renderGarden() {
  ['zeytin', 'narenciye', 'biber'].forEach((k) => {
    const pct = state.plots[k];
    document.getElementById(`bar-${k}`).style.width = `${pct}%`;
    document.getElementById(`status-${k}`).textContent = pct >= 100 ? 'Hasada Hazır' : `%${Math.round(pct)}`;
  });

  const grid = document.getElementById('inventory-grid');
  grid.innerHTML = Object.entries(state.inventory)
    .map(([k, v]) => {
      const p = BASE_PRICES[k];
      return `<div class="inv-item"><strong>${v} ${p.unit}</strong>${p.name}</div>`;
    })
    .join('');
}

function renderMap() {
  const pins = document.getElementById('map-pins');
  pins.innerHTML = DISTRICTS.map((d) => {
    const owned = state.ownedDistricts.includes(d.id);
    const fill = owned ? '#5E7340' : '#E67E22';
    const muhtar = state.muhtarByDistrict[d.id];
    const mTag = muhtar ? '👑' : '';
    return `
      <g class="map-pin" data-district="${d.id}">
        <circle cx="${d.x}" cy="${d.y}" r="11" fill="${fill}" stroke="#fff" stroke-width="2.5"></circle>
        <text x="${d.x}" y="${d.y - 15}" text-anchor="middle" font-size="10" font-weight="800" fill="#3B2B1E">${mTag}${d.name}</text>
      </g>`;
  }).join('');

  pins.querySelectorAll('.map-pin').forEach((el) => {
    el.addEventListener('click', () => {
      selectedDistrict = el.dataset.district;
      renderDistrictCard();
    });
  });

  renderDistrictCard();
}

function renderDistrictCard() {
  const d = DISTRICTS.find((x) => x.id === selectedDistrict) || DISTRICTS[0];
  const owned = state.ownedDistricts.includes(d.id);
  const totalCost = d.price + d.tax;
  const muhtar = state.muhtarByDistrict[d.id] || 'Boş (Oyun Yönetimi)';
  const canBuy = state.money >= totalCost && state.totalSoldKg >= d.reqKg;

  const card = document.getElementById('district-detail-card');
  card.innerHTML = `
    <div class="card-title-row">
      <h3>${d.name}</h3>
      <span class="mini-pill">Muhtar: ${muhtar}</span>
    </div>
    <p class="muted">${d.bonus}</p>
    ${owned
      ? `<button class="btn btn-olive full-btn" id="btn-set-active-dist">Bu Bahçeye Geç</button>`
      : `
        <p class="muted"><strong>Tapu Bedeli:</strong> ${fmtTL(d.price)} + ${fmtTL(d.tax)} harç • <strong>Şart:</strong> ${d.reqKg} kg satış (${state.totalSoldKg}/${d.reqKg})</p>
        <button class="btn btn-amber full-btn" id="btn-buy-dist" ${canBuy ? '' : 'disabled'}>
          ${canBuy ? 'Arsa Satın Al' : 'Şartlar Henüz Sağlanmadı'}
        </button>`
    }
  `;

  const setBtn = document.getElementById('btn-set-active-dist');
  if (setBtn) {
    setBtn.onclick = () => {
      state.activeDistrict = d.id;
      saveState();
      renderHUD();
      toast(`${d.name} bahçesine geçildi.`);
    };
  }

  const buyBtn = document.getElementById('btn-buy-dist');
  if (buyBtn) {
    buyBtn.onclick = () => {
      state.money -= totalCost;
      state.ownedDistricts.push(d.id);
      state.activeDistrict = d.id;
      state.reputation += 5;
      saveState();
      renderAll();
      toast(`${d.name} arsası alındı! +5 İtibar`);
    };
  }
}

function getPriceBonus() {
  let mult = 1;
  mult += state.persuade.muhtar * 0.03;
  mult += state.persuade.tv * 0.04;
  mult += state.persuade.vekil * 0.05;
  if (state.workers.kemal) mult += 0.08;
  return mult;
}

function renderMarket() {
  const mult = getPriceBonus();
  const satis = document.getElementById('subtab-satis');
  satis.innerHTML = `<div class="panel-card"><h3>Ürün Satışı</h3>` +
    Object.entries(BASE_PRICES).map(([k, p]) => {
      const qty = state.inventory[k];
      const coopPrice = Math.round(p.coop * mult);
      const merchPrice = Math.round(p.merchant * mult * (0.9 + Math.random() * 0.22));
      return `
        <div class="list-row">
          <div class="list-info">
            <strong>${p.name} (${qty} ${p.unit})</strong>
            <small>Kooperatif: ${coopPrice} TL • Tüccar: ${merchPrice} TL</small>
          </div>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-olive" data-sell="${k}" data-price="${coopPrice}" ${qty > 0 ? '' : 'disabled'}>Koop.</button>
            <button class="btn btn-amber" data-sell="${k}" data-price="${merchPrice}" ${qty > 0 ? '' : 'disabled'}>Tüccar</button>
          </div>
        </div>`;
    }).join('') + `</div>`;

  satis.querySelectorAll('[data-sell]').forEach((btn) => {
    btn.onclick = () => {
      const k = btn.dataset.sell;
      const price = Number(btn.dataset.price);
      const qty = state.inventory[k];
      if (!qty) return;
      const earn = qty * price;
      state.money += earn;
      state.totalSoldKg += qty;
      state.inventory[k] = 0;
      state.reputation += 1;
      saveState();
      renderAll();
      toast(`${qty} ${BASE_PRICES[k].unit} ${BASE_PRICES[k].name} satıldı: +${fmtTL(earn)}`);
    };
  });

  const isci = document.getElementById('subtab-isci');
  isci.innerHTML = `
    <div class="panel-card">
      <h3>İşçi & Şoför Pazarı</h3>
      ${WORKERS.map((w) => {
        const hired = Boolean(state.workers[w.id]);
        return `
          <div class="list-row">
            <div class="list-info"><strong>${w.name}</strong><small>${w.role} • Günlük ${fmtTL(w.daily)}</small></div>
            <button class="btn ${hired ? 'btn-pepper' : 'btn-green'}" data-worker="${w.id}">${hired ? 'Çıkar' : 'İşe Al'}</button>
          </div>`;
      }).join('')}
    </div>
    <div class="panel-card">
      <h3>Ekipman & Koruma Yatırımları</h3>
      ${UPGRADES.map((u) => {
        const bought = Boolean(state.upgrades[u.id]);
        return `
          <div class="list-row">
            <div class="list-info"><strong>${u.name}</strong><small>${u.desc} • ${fmtTL(u.price)}</small></div>
            <button class="btn btn-amber" data-upgrade="${u.id}" ${bought ? 'disabled' : ''}>${bought ? 'Alındı' : 'Satın Al'}</button>
          </div>`;
      }).join('')}
    </div>`;

  isci.querySelectorAll('[data-worker]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.worker;
      state.workers[id] = !state.workers[id];
      saveState();
      renderMarket();
      toast(state.workers[id] ? 'Çalışan işe alındı!' : 'Çalışan çıkarıldı.');
    };
  });

  isci.querySelectorAll('[data-upgrade]').forEach((btn) => {
    btn.onclick = () => {
      const u = UPGRADES.find((x) => x.id === btn.dataset.upgrade);
      if (state.money < u.price) return toast('Yeterli nakit yok.');
      state.money -= u.price;
      state.upgrades[u.id] = true;
      saveState();
      renderAll();
      toast(`${u.name} kuruldu!`);
    };
  });

  const banka = document.getElementById('subtab-banka');
  banka.innerHTML = `
    <div class="panel-card">
      <h3>Kooperatif Kredisi</h3>
      <p class="muted">Aktif Borç: <strong>${fmtTL(state.loan.amount)}</strong> ${state.loan.amount > 0 ? `(Vade: Gün ${state.loan.dueDay})` : ''}</p>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-green" id="btn-take-loan" ${state.loan.amount > 0 ? 'disabled' : ''}>10.000 TL Kredi Çek</button>
        <button class="btn btn-pepper" id="btn-pay-loan" ${state.loan.amount > 0 ? '' : 'disabled'}>Borcu Kapat</button>
      </div>
    </div>
    <div class="panel-card">
      <h3>Tarım Sigortası (TARSİM)</h3>
      <p class="muted">Dolu, don ve sel zararının %80'ini karşılar. Kalan gün: <strong>${state.insuranceDays}</strong></p>
      <button class="btn btn-amber full-btn" id="btn-buy-ins">7 Günlük Poliçe Yap (1.200 TL)</button>
    </div>`;

  banka.querySelector('#btn-take-loan').onclick = () => {
    state.money += 10000;
    state.loan = { amount: 10500, dueDay: state.day + 7 };
    saveState();
    renderAll();
    toast('10.000 TL kredi hesabına yatırıldı (geri ödeme 10.500 TL).');
  };
  banka.querySelector('#btn-pay-loan').onclick = () => {
    if (state.money < state.loan.amount) return toast('Borcu kapatmak için nakit yetersiz.');
    state.money -= state.loan.amount;
    state.loan = { amount: 0, dueDay: 0 };
    saveState();
    renderAll();
    toast('Kredi borcun kapatıldı!');
  };
  banka.querySelector('#btn-buy-ins').onclick = () => {
    if (state.money < 1200) return toast('Sigorta için 1.200 TL gerekli.');
    state.money -= 1200;
    state.insuranceDays += 7;
    saveState();
    renderAll();
    toast('7 günlük tarım sigortası aktif!');
  };
}

function renderMeydan() {
  const sel = document.getElementById('muhtar-district-select');
  sel.innerHTML = DISTRICTS.map((d) => `<option value="${d.id}" ${d.id === selectedMuhtarDistrict ? 'selected' : ''}>${d.name}</option>`).join('');
  sel.onchange = () => {
    selectedMuhtarDistrict = sel.value;
    renderMeydan();
  };

  const d = DISTRICTS.find((x) => x.id === selectedMuhtarDistrict) || DISTRICTS[0];
  const currentMuhtar = state.muhtarByDistrict[d.id];
  const owned = state.ownedDistricts.includes(d.id);
  const canRun = owned && state.reputation >= 20 && state.money >= 5000 && !currentMuhtar;

  document.getElementById('muhtar-panel').innerHTML = `
    <div class="card-title-row">
      <h3>${d.name} Muhtarlığı</h3>
      <span class="mini-pill">${currentMuhtar ? `👑 ${currentMuhtar}` : 'Boş (Oyun Yönetimi)'}</span>
    </div>
    <p class="muted">İlçe Muhtar Bonusu: <strong>${d.muhtarBonus}</strong></p>
    <p class="muted">Adaylık şartı: Bu ilçede arsa + 20 İtibar (${state.reputation}/20) + 5.000 TL afiş bütçesi.</p>
    <button class="btn btn-amber full-btn" id="btn-run-muhtar" ${canRun ? '' : 'disabled'}>
      ${currentMuhtar ? 'Bu İlçenin Muhtarı Var' : 'Muhtarlığa Aday Ol & Seçimi Kazan (Demo)'}
    </button>`;

  document.getElementById('btn-run-muhtar').onclick = () => {
    state.money -= 5000;
    state.muhtarByDistrict[d.id] = state.name;
    saveState();
    renderAll();
    toast(`Tebrikler! ${d.name} muhtarı seçildin!`);
  };

  document.getElementById('persuade-panel').innerHTML = `
    <h3>Meydan İkna & Tanıtım</h3>
    <div class="list-row">
      <div class="list-info"><strong>Muhtarı İkna Et (Lv ${state.persuade.muhtar}/5)</strong><small>Her seviye +%3 kalıcı fiyat</small></div>
      <button class="btn btn-olive" id="btn-p-muhtar" ${state.persuade.muhtar >= 5 ? 'disabled' : ''}>Çay (200 TL)</button>
    </div>
    <div class="list-row">
      <div class="list-info"><strong>Hatay TV Haberi (Lv ${state.persuade.tv}/5)</strong><small>Her seviye +%4 kalıcı fiyat</small></div>
      <button class="btn btn-amber" id="btn-p-tv" ${state.persuade.tv >= 5 ? 'disabled' : ''}>Röportaj (1.500 TL)</button>
    </div>
    <div class="list-row">
      <div class="list-info"><strong>Milletvekili Dosyası (Lv ${state.persuade.vekil}/5)</strong><small>Her seviye +%5 kalıcı fiyat</small></div>
      <button class="btn btn-pepper" id="btn-p-vekil" ${state.persuade.vekil >= 5 ? 'disabled' : ''}>Dosya (3.000 TL)</button>
    </div>`;

  const bindPersuade = (id, key, cost) => {
    document.getElementById(id).onclick = () => {
      if (state.money < cost) return toast('Yeterli nakit yok.');
      state.money -= cost;
      state.persuade[key] += 1;
      state.reputation += 2;
      saveState();
      renderAll();
      toast('Kalıcı fiyat desteğin arttı! +2 İtibar');
    };
  };
  bindPersuade('btn-p-muhtar', 'muhtar', 200);
  bindPersuade('btn-p-tv', 'tv', 1500);
  bindPersuade('btn-p-vekil', 'vekil', 3000);
}

function renderFriends() {
  document.getElementById('multiplayer-mode-label').textContent = fb.enabled
    ? 'Mod: Firebase Canlı Çok Oyunculu'
    : 'Mod: Yerel Demo (firebase.js doldurulunca canlı olur)';

  document.getElementById('friends-list').innerHTML = state.friends.map((f) => `
    <div class="list-row">
      <div class="list-info"><strong>${f.name} (${f.code})</strong><small>${f.district}</small></div>
      <div style="display:flex;gap:4px;">
        <button class="btn btn-olive" data-gift="${f.code}">500 TL Hediye</button>
        <button class="btn btn-amber" data-loan="${f.code}">1.500 TL Borç</button>
      </div>
    </div>`).join('');

  document.querySelectorAll('[data-gift]').forEach((b) => {
    b.onclick = () => {
      if (state.money < 500) return toast('Hediye için 500 TL gerekli.');
      state.money -= 500;
      state.transfers.unshift({ text: `${b.dataset.gift} kodlu komşuna 500 TL imece hediyesi gönderildi.` });
      saveState();
      renderAll();
      toast('500 TL hediye gönderildi!');
    };
  });

  document.querySelectorAll('[data-loan]').forEach((b) => {
    b.onclick = () => {
      if (state.money < 1500) return toast('Borç vermek için 1.500 TL gerekli.');
      state.money -= 1500;
      state.transfers.unshift({ text: `${b.dataset.loan} kodlu komşuna 1.500 TL borç senetle kaydedildi (Vade: Gün ${state.day + 7}).` });
      saveState();
      renderAll();
      toast('1.500 TL vadeli borç gönderildi.');
    };
  });

  document.getElementById('transfers-list').innerHTML = state.transfers.length
    ? state.transfers.slice(0, 6).map((t) => `<div class="list-row"><div class="list-info"><small>${t.text}</small></div></div>`).join('')
    : '<p class="muted">Henüz hediye veya borç hareketi yok.</p>';
}

function renderAll() {
  renderHUD();
  renderGarden();
  renderMap();
  renderMarket();
  renderMeydan();
  renderFriends();
}

function bindEvents() {
  // Avatar seçimi
  document.querySelectorAll('[data-avatar]').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('[data-avatar]').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      state.avatar = btn.dataset.avatar;
    };
  });

  // Google ile giriş
  document.getElementById('btn-auth-google').onclick = async () => {
    if (!fb.enabled) {
      toast('Google girişi için önce firebase.js bilgilerini doldurmalısın.');
      return;
    }
    try {
      const provider = new fb.authMod.GoogleAuthProvider();
      const result = await fb.authMod.signInWithPopup(fb.auth, provider);
      const user = result.user;

      state.uid = user.uid;
      state.name = user.displayName || state.name;
      saveState();
      document.getElementById('auth-screen').classList.add('hidden');
      renderAll();
      checkShowTutorial();
      toast(`Hoş geldin ${state.name}!`);
    } catch (err) {
      toast('Google girişi iptal edildi veya hata oluştu.');
      console.error(err);
    }
  };

  // Demo giriş
  document.getElementById('btn-auth-start').onclick = () => {
    const nm = document.getElementById('player-name-input').value.trim();
    if (nm) state.name = nm;
    saveState();
    document.getElementById('auth-screen').classList.add('hidden');
    renderAll();
    checkShowTutorial();
    toast(`Hoş geldin ${state.name}!`);
  };

  // Nasıl Oynanır? rehberini kapat
  document.getElementById('btn-close-tutorial').onclick = () => {
    localStorage.setItem('memleket_tutorial_seen', '1');
    document.getElementById('tutorial-screen').classList.add('hidden');
  };

  // Alt navigasyon
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    };
  });

  // Çarşı alt sekmeleri
  document.querySelectorAll('.subtab-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.subtab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.subtab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`subtab-${btn.dataset.subtab}`).classList.add('active');
    };
  });

  // Hasat
  document.querySelectorAll('[data-plot]').forEach((btn, idx) => {
    btn.onclick = () => {
      const k = btn.dataset.plot;
      if (state.plots[k] < 100) return toast('Henüz hasada hazır değil, sonraki güne geç.');
      let qty = 10;
      if (state.workers.ali) qty += 3;
      if (k === 'zeytin' && state.upgrades.makine) qty += 6;
      state.inventory[k] += qty;
      state.plots[k] = 0;

      const sprite = document.getElementById('farmer-sprite');
      sprite.style.left = `${15 + idx * 30}%`;
      document.getElementById('sprite-action').textContent = `${BASE_PRICES[k].name} topluyor`;
      floatPop(`+${qty} kg ${BASE_PRICES[k].name}`, 20 + idx * 28);
      saveState();
      renderGarden();
    };
  });

  // İşleme
  document.getElementById('btn-make-oil').onclick = () => {
    if (state.inventory.zeytin < 10) return toast('En az 10 kg zeytin gerekli.');
    state.inventory.zeytin -= 10;
    state.inventory.zeytinyagi += 3;
    saveState();
    renderGarden();
    floatPop('+3 L Zeytinyağı', 35);
  };
  document.getElementById('btn-make-paste').onclick = () => {
    if (state.inventory.biber < 10) return toast('En az 10 kg biber gerekli.');
    state.inventory.biber -= 10;
    state.inventory.salca += 4;
    saveState();
    renderGarden();
    floatPop('+4 kg Biber Salçası', 55);
  };

  // Sonraki Gün
  document.getElementById('btn-next-day').onclick = () => {
    state.day += 1;
    state.weatherIndex = state.forecast.shift();
    state.forecast.push(Math.floor(Math.random() * WEATHER_POOL.length));

    // Günlük işçi ücreti
    let wage = 0;
    WORKERS.forEach((w) => { if (state.workers[w.id]) wage += w.daily; });
    if (wage > 0) {
      state.money = Math.max(0, state.money - wage);
      toast(`Günlük işçi ücreti kesildi: ${fmtTL(wage)}`);
    }

    // Büyüme
    ['zeytin', 'narenciye', 'biber'].forEach((k) => {
      state.plots[k] = Math.min(100, state.plots[k] + 50);
    });

    // Hava olayı hasarı
    const w = WEATHER_POOL[state.weatherIndex];
    if (w.id === 'don' && state.inventory.narenciye > 0 && !state.upgrades.pervane && state.insuranceDays <= 0) {
      const loss = Math.ceil(state.inventory.narenciye * 0.35);
      state.inventory.narenciye -= loss;
      toast(`❄️ Zirai don! ${loss} kg narenciye yandı.`);
    }
    if (state.insuranceDays > 0) state.insuranceDays -= 1;

    saveState();
    renderAll();
  };

  // Arkadaş Ekleme
  document.getElementById('btn-add-friend').onclick = () => {
    const code = document.getElementById('friend-code-input').value.trim().toUpperCase();
    if (!code) return;
    if (state.friends.some((f) => f.code === code)) return toast('Bu komşu zaten ekli.');
    state.friends.push({ code, name: `Çiftçi (${code})`, district: 'Hatay' });
    document.getElementById('friend-code-input').value = '';
    saveState();
    renderFriends();
    toast(`${code} komşu olarak eklendi!`);
  };
}

async function boot() {
  fb = await initFirebase();
  bindEvents();
  renderAll();
}

boot();

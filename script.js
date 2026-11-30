/* ==========================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : แสดงสินค้า + ปุ่มกรอง mood
   - order.html   : เติมข้อมูลจาก URL + ส่งออเดอร์
   - admin.html   : แสดงออเดอร์จาก Google Sheet (CSV)
   แต่ละส่วนจะทำงานเฉพาะเมื่อเจอ element ของหน้านั้น
   ========================================================== */

const ORDER_API_URL =
  'https://script.google.com/macros/s/AKfycbyq9nu4ETQXrGM8nYga9InE1bPTwTUq11cCjNQ2-T0ew7p6GJb93SrbUJik8VRb5xWt/exec';

const ORDERS_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQs9Pt-edEQ3h-tHujGeUfLcpHZXCSRuitF_ivA-6cNu4T41UX1WbQAVXp2Luccpy3RT79QH9Cn8aUi/pub?gid=0&single=true&output=csv';

const MOODS = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'fresh', label: 'Fresh' },
  { key: 'sweet', label: 'Sweet' },
  { key: 'confident', label: 'Confident' },
  { key: 'romance', label: 'Romance' }
];

const TYPE_LABELS = { spray: 'น้ำหอมฉีดตัว', rollon: 'โรลออน' };

/* ---------- Helpers ---------- */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('th-TH') + ' บาท' : String(value || '');
}

/* ==========================================================
   1) product.html — #filter-bar, #product-list
   ========================================================== */
function initProductPage() {
  const filterBar = document.getElementById('filter-bar');
  const list = document.getElementById('product-list');
  if (!filterBar || !list) return;

  let products = [];
  let currentMood = 'all';

  function buildOrderUrl(p) {
    const item = p.name + (p.size ? ' ' + p.size : '');
    return 'order.html?item=' + encodeURIComponent(item) + '&price=' + encodeURIComponent(p.price);
  }

  function createCard(p) {
    const card = el('article', 'product-card');
    card.dataset.mood = p.mood;

    const media = el('div', 'product-card__media');
    const img = document.createElement('img');
    img.src = p.image;
    img.alt = p.name;
    img.loading = 'lazy';
    media.appendChild(img);

    const body = el('div', 'product-card__body');
    const moodLabel = MOODS.find(m => m.key === p.mood);
    body.appendChild(el('div', 'product-card__mood', moodLabel ? moodLabel.label : p.mood));
    body.appendChild(el('h3', 'product-card__name', p.name));
    body.appendChild(el('p', 'product-card__meta', p.size || TYPE_LABELS[p.type] || ''));

    const footer = el('div', 'product-card__footer');
    footer.appendChild(el('span', 'price', formatPrice(p.price)));
    const btn = el('a', 'btn btn--small', 'สั่งซื้อ');
    btn.href = buildOrderUrl(p);
    footer.appendChild(btn);
    body.appendChild(footer);

    card.append(media, body);
    return card;
  }

  function render() {
    list.replaceChildren();
    const shown = currentMood === 'all' ? products : products.filter(p => p.mood === currentMood);
    if (!shown.length) {
      list.appendChild(el('p', 'text-muted', 'ยังไม่มีสินค้าในหมวดนี้'));
      return;
    }
    shown.forEach(p => list.appendChild(createCard(p)));
  }

  function setMood(mood, updateUrl) {
    currentMood = MOODS.some(m => m.key === mood) ? mood : 'all';
    filterBar.querySelectorAll('.filter__btn').forEach(btn => {
      const active = btn.dataset.filter === currentMood;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (updateUrl && window.history && history.replaceState) {
      const url = new URL(window.location.href);
      if (currentMood === 'all') url.searchParams.delete('mood');
      else url.searchParams.set('mood', currentMood);
      history.replaceState(null, '', url);
    }
    render();
  }

  // สร้างปุ่มกรอง
  filterBar.classList.add('filter');
  filterBar.replaceChildren();
  MOODS.forEach(m => {
    const btn = el('button', 'filter__btn', m.label);
    btn.type = 'button';
    btn.dataset.filter = m.key;
    if (m.key !== 'all') btn.dataset.mood = m.key;
    btn.addEventListener('click', () => setMood(m.key, true));
    filterBar.appendChild(btn);
  });

  // โหลดสินค้า แล้วกรองตาม ?mood=xxx (ถ้ามี)
  fetch('products.json')
    .then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(data => {
      products = Array.isArray(data) ? data : [];
      const mood = (new URLSearchParams(window.location.search).get('mood') || 'all').toLowerCase();
      setMood(mood, false);
    })
    .catch(error => {
      console.error(error);
      list.replaceChildren(el('p', 'text-muted', 'โหลดข้อมูลสินค้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'));
    });
}

/* ==========================================================
   2) order.html — #orderForm, #customerName, #contact,
                   #items, #total, #note
   ========================================================== */
function initOrderPage() {
  const form = document.getElementById('orderForm');
  if (!form) return;

  // เติม item และ price จาก URL ลงช่อง #items และ #total ทันที
  const params = new URLSearchParams(window.location.search);
  const itemField = document.getElementById('items');
  const totalField = document.getElementById('total');
  if (itemField && params.has('item')) itemField.value = params.get('item');
  if (totalField && params.has('price')) totalField.value = params.get('price');

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;

    const payload = {
      customerName: document.getElementById('customerName').value,
      contact: document.getElementById('contact').value,
      items: document.getElementById('items').value,
      total: document.getElementById('total').value,
      note: document.getElementById('note').value
    };

    const submitBtn = form.querySelector('[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    fetch(ORDER_API_URL, {
      method: 'POST',
      body: JSON.stringify(payload)
    })
    .then(() => { window.location.href = 'thankyou.html'; })
    .catch(error => {
      console.error(error);
      alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
    })
    .finally(() => { if (submitBtn) submitBtn.disabled = false; });
  });
}

/* ==========================================================
   3) admin.html — #ordersTable tbody
   ========================================================== */

// parse CSV เอง: รองรับ "ข้อความในเครื่องหมายคำพูด", คอมมา/ขึ้นบรรทัดใหม่ในช่อง, และ "" แทน "
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); // ตัด BOM

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }

  return rows.filter(r => r.some(cell => cell.trim() !== ''));
}

// แปลงวันเวลาเป็น timestamp (รองรับ ISO, dd/mm/yyyy hh:mm:ss และปี พ.ศ.) — ถ้าอ่านไม่ได้คืน NaN
function parseTimestamp(str) {
  const s = String(str || '').trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    let a = +m[1], b = +m[2], year = +m[3];
    if (year > 2400) year -= 543;
    // ถ้าช่องที่สองมากกว่า 12 แสดงว่าเป็นรูปแบบ เดือน/วัน/ปี ไม่เช่นนั้นถือเป็น วัน/เดือน/ปี
    const day = b > 12 ? b : a;
    const month = b > 12 ? a : b;
    return new Date(year, month - 1, day, +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
  }
  return Date.parse(s);
}

function initAdminPage() {
  const tbody = document.querySelector('#ordersTable tbody');
  if (!tbody) return;

  const COLS = 6;

  function showMessage(text) {
    const tr = document.createElement('tr');
    const td = el('td', 'text-muted', text);
    td.colSpan = COLS;
    td.style.textAlign = 'center';
    tr.appendChild(td);
    tbody.replaceChildren(tr);
  }

  showMessage('กำลังโหลดข้อมูล...');

  fetch(ORDERS_CSV_URL + '&_=' + Date.now())
    .then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    })
    .then(text => {
      const rows = parseCSV(text).slice(1); // ข้ามแถวหัวตาราง
      if (!rows.length) { showMessage('ยังไม่มีรายการสั่งซื้อ'); return; }

      // เรียงใหม่สุดก่อน: ถ้าอ่านวันเวลาได้ครบให้เรียงตามเวลา ไม่เช่นนั้นกลับลำดับแถว (แถวใหม่อยู่ท้ายชีต)
      const items = rows.map((cells, index) => ({ cells, index, time: parseTimestamp(cells[0]) }));
      if (items.every(it => !Number.isNaN(it.time))) {
        items.sort((x, y) => y.time - x.time || y.index - x.index);
      } else {
        items.reverse();
      }

      tbody.replaceChildren();
      items.forEach(({ cells }) => {
        const tr = document.createElement('tr');
        for (let i = 0; i < COLS; i++) {
          let value = (cells[i] || '').trim();
          if (i === 4 && value !== '' && Number.isFinite(Number(value))) value = formatPrice(value);
          tr.appendChild(el('td', '', value));
        }
        tbody.appendChild(tr);
      });
    })
    .catch(error => {
      console.error(error);
      showMessage('โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    });
}

/* ---------- Start ---------- */
document.addEventListener('DOMContentLoaded', () => {
  initProductPage();
  initOrderPage();
  initAdminPage();
});

const SUPABASE_URL = 'https://GANTI_DENGAN_PROJECT_URL_ANDA.supabase.co';
const SUPABASE_KEY = 'GANTI_DENGAN_ANON_PUBLIC_KEY_ANDA';

let accessToken = localStorage.getItem('sb_token') || null;
let userEmail = localStorage.getItem('sb_email') || null;
let dataProduk = [];
let dataPelanggan = [];
let dataTransaksi = [];

// Penghubung Langsung ke REST API, Auth & Storage Supabase (Tanpa Library Eksternal)
const supabaseClient = {
  auth: {
    async signInWithPassword({ email, password }) {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { 'apikey': SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) return { error: { message: data.error_description || data.msg || 'Email/Password salah' } };
      accessToken = data.access_token;
      userEmail = data.user.email;
      localStorage.setItem('sb_token', accessToken);
      localStorage.setItem('sb_email', userEmail);
      return { data, error: null };
    },
    async signOut() {
      accessToken = null;
      userEmail = null;
      localStorage.removeItem('sb_token');
      localStorage.removeItem('sb_email');
    },
    async getSession() {
      return { data: { session: accessToken ? { user: { email: userEmail } } : null } };
    }
  },
  from(table) {
    const headers = {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${accessToken || SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation'
    };
    return {
      select(cols = '*') {
        return {
          async order(col, { ascending = true } = {}) {
            const dir = ascending ? 'asc' : 'desc';
            const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=${encodeURIComponent(cols)}&order=${col}.${dir}`, { headers });
            return { data: res.ok ? await res.json() : [] };
          }
        };
      },
      async insert(rows) {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, { method: 'POST', headers, body: JSON.stringify(rows) });
        return { error: res.ok ? null : await res.json() };
      },
      update(vals) {
        return {
          async eq(col, val) {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${col}=eq.${val}`, { method: 'PATCH', headers, body: JSON.stringify(vals) });
            return { error: res.ok ? null : await res.json() };
          }
        };
      },
      delete() {
        return {
          async eq(col, val) {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${col}=eq.${val}`, { method: 'DELETE', headers });
            return { error: res.ok ? null : await res.json() };
          }
        };
      }
    };
  },
  storage: {
    from(bucket) {
      return {
        async upload(fileName, file) {
          const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${encodeURIComponent(fileName)}`, {
            method: 'POST',
            headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${accessToken || SUPABASE_KEY}`, 'Content-Type': file.type },
            body: file
          });
          return { error: res.ok ? null : await res.json() };
        },
        getPublicUrl(fileName) {
          return { data: { publicUrl: `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${encodeURIComponent(fileName)}` } };
        }
      };
    }
  },
  async rpc(fnName, params) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${accessToken || SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    return { error: res.ok ? null : await res.json() };
  }
};

const judulMenu = {
  dashboard: 'Lihat Dashboard',
  produk: 'Kelola Produk Alat Perkemahan',
  pelanggan: 'Kelola Pelanggan',
  transaksi: 'Buat Transaksi',
  laporan: 'Lihat Laporan Penjualan'
};

function navigate(menu, el) {
  document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));
  document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('active'));
  document.getElementById('view-' + menu).classList.remove('hidden');
  el.classList.add('active');
  document.getElementById('page-title').innerText = judulMenu[menu];
}

async function loginAdmin() {
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

  if (error) {
    document.getElementById('login-error').innerText = 'Login Gagal: ' + error.message;
  } else {
    cekSesi();
  }
}

async function logoutAdmin() {
  await supabaseClient.auth.signOut();
  cekSesi();
}

async function cekSesi() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    document.getElementById('login-section').classList.add('hidden');
    document.getElementById('app-layout').classList.remove('hidden');
    document.getElementById('admin-email-display').innerText = session.user.email;
    muatSemuaData();
  } else {
    document.getElementById('login-section').classList.remove('hidden');
    document.getElementById('app-layout').classList.add('hidden');
  }
}

async function muatSemuaData() {
  await loadProduk();
  await loadPelanggan();
  await loadTransaksi();
}

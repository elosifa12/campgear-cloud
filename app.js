// 1. ISI URL DAN ANON KEY PROJECT SUPABASE KAMU DI SINI
const SUPABASE_URL = 'https://qcdswpddjiozclyallko.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_VY9JmAmeFgqjF5ft0JNhWQ_dK-m19PT';

let accessToken = localStorage.getItem('sb_token') || '';

const formatRupiah = (angka) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(angka);
};

// Fungsi bantu untuk menghubungi Supabase REST API langsung tanpa library luar
async function sbFetch(endpoint, options = {}) {
    const headers = {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${accessToken || SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        ...options.headers
    };
    const res = await fetch(`${SUPABASE_URL}${endpoint}`, { ...options, headers });
        if (!res.ok) {
        if (res.status === 401) {
            logout();
            throw new Error('Sesi login habis, silakan login kembali.');
        }
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error_description || 'Terjadi kesalahan pada server');
    }

        const text = await res.text();
    return text ? JSON.parse(text) : null;
}


// Cek apakah sudah login sebelumnya
document.addEventListener('DOMContentLoaded', () => {
    if (accessToken) tampilkanDashboard();
});

// 2. PROSES LOGIN
document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const errorEl = document.getElementById('login-error');

    errorEl.textContent = 'Memeriksa kredensial...';

    try {
        const data = await sbFetch('/auth/v1/token?grant_type=password', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });

        accessToken = data.access_token;
        localStorage.setItem('sb_token', accessToken);
        errorEl.textContent = '';
        tampilkanDashboard();
    } catch (err) {
        errorEl.textContent = 'Login gagal: ' + err.message;
    }
});

function logout() {
    accessToken = '';
    localStorage.removeItem('sb_token');
    document.getElementById('dashboard-section').classList.add('hidden');
    document.getElementById('login-section').classList.remove('hidden');
}

function tampilkanDashboard() {
    document.getElementById('login-section').classList.add('hidden');
    document.getElementById('dashboard-section').classList.remove('hidden');
    muatSemuaData();
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));
    document.getElementById(`tab-${tabName}`).classList.remove('hidden');
    document.getElementById(`btn-${tabName}`).classList.add('active');
}

async function muatSemuaData() {
    try { await loadProduk(); } catch (e) { console.error('Error Produk:', e); }
    try { await loadPelanggan(); } catch (e) { console.error('Error Pelanggan:', e); }
    try { await loadTransaksi(); } catch (e) { console.error('Error Transaksi:', e); }
}


// 3. KELOLA PRODUK (TAMBAH, EDIT, HAPUS, & UPLOAD GAMBAR)
let daftarProdukCache = [];

async function loadProduk() {
    const data = await sbFetch('/rest/v1/products?select=*&order=id.asc');
    daftarProdukCache = data;
    document.getElementById('stat-produk').textContent = data.length;
    const tbody = document.getElementById('tabel-produk');
    const selectProduk = document.getElementById('trx-produk');
    
    tbody.innerHTML = '';
    selectProduk.innerHTML = '<option value="">-- Pilih Produk --</option>';

    data.forEach((item, index) => {
        const imgTag = item.gambar_url 
            ? `<img src="${item.gambar_url}" alt="${item.nama_produk}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 6px;">`
            : `<span style="color: #9ca3af; font-size: 12px;">Tanpa Gambar</span>`;

        tbody.innerHTML += `
            <tr>
                <td>${index + 1}</td>
                <td>${imgTag}</td>
                <td>${item.nama_produk}</td>
                <td>${item.kategori || '-'}</td>
                <td>${formatRupiah(item.harga)}</td>
                <td>${item.stok}</td>
                <td>
                    <button onclick="siapkanEditProduk(${item.id})" class="btn-warning">Edit</button>
                    <button onclick="hapusProduk(${item.id})" class="btn-danger">Hapus</button>
                </td>
            </tr>`;

        if (item.stok > 0) {
            selectProduk.innerHTML += `<option value="${item.id}">${item.nama_produk} (Stok: ${item.stok}) - ${formatRupiah(item.harga)}</option>`;
        }
    });
}

function siapkanEditProduk(id) {
    const item = daftarProdukCache.find(p => p.id === id);
    if (!item) return;

    document.getElementById('prod-id').value = item.id;
    document.getElementById('prod-nama').value = item.nama_produk;
    document.getElementById('prod-kategori').value = item.kategori || '';
    document.getElementById('prod-harga').value = item.harga;
    document.getElementById('prod-stok').value = item.stok;

    document.getElementById('btn-simpan-produk').textContent = 'Update Produk';
    document.getElementById('btn-batal-edit').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function batalEditProduk() {
    document.getElementById('produk-form').reset();
    document.getElementById('prod-id').value = '';
    document.getElementById('btn-simpan-produk').textContent = 'Simpan Produk';
    document.getElementById('btn-batal-edit').classList.add('hidden');
}

document.getElementById('produk-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('prod-id').value;
    const btnSimpan = document.getElementById('btn-simpan-produk');
    btnSimpan.disabled = true;
    btnSimpan.textContent = editId ? 'Mengupdate...' : 'Menyimpan...';

    try {
        let publicImageUrl = null;
        const fileInput = document.getElementById('prod-gambar');
        const file = fileInput.files[0];

        if (file) {
            const fileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
            const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/produk-images/${fileName}`, {
                method: 'POST',
                headers: {
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${accessToken || SUPABASE_ANON_KEY}`,
                    'Content-Type': file.type
                },
                body: file
            });

            if (!uploadRes.ok) {
                const errUpload = await uploadRes.json().catch(() => ({}));
                throw new Error('Gagal upload gambar: ' + (errUpload.message || uploadRes.statusText));
            }

            publicImageUrl = `${SUPABASE_URL}/storage/v1/object/public/produk-images/${fileName}`;
        }

        const payload = {
            nama_produk: document.getElementById('prod-nama').value,
            kategori: document.getElementById('prod-kategori').value,
            harga: parseFloat(document.getElementById('prod-harga').value),
            stok: parseInt(document.getElementById('prod-stok').value)
        };

        // Hanya timpa gambar_url jika user memilih file gambar baru
        if (publicImageUrl) {
            payload.gambar_url = publicImageUrl;
        }

        if (editId) {
            await sbFetch(`/rest/v1/products?id=eq.${editId}`, {
                method: 'PATCH',
                body: JSON.stringify(payload)
            });
            alert('Produk berhasil diperbarui!');
        } else {
            await sbFetch('/rest/v1/products', {
                method: 'POST',
                body: JSON.stringify(payload)
            });
            alert('Produk berhasil ditambahkan!');
        }

        batalEditProduk();
        loadProduk();
    } catch (err) {
        alert(err.message);
    } finally {
        btnSimpan.disabled = false;
        btnSimpan.textContent = document.getElementById('prod-id').value ? 'Update Produk' : 'Simpan Produk';
    }
});

async function hapusProduk(id) {
    if (!confirm('Yakin hapus produk ini?')) return;
    await sbFetch(`/rest/v1/products?id=eq.${id}`, { method: 'DELETE' });
    loadProduk();
}


// 4. KELOLA PELANGGAN
async function loadPelanggan() {
    const data = await sbFetch('/rest/v1/customers?select=*&order=id.asc');
    document.getElementById('stat-pelanggan').textContent = data.length;
    const tbody = document.getElementById('tabel-pelanggan');
    const selectPelanggan = document.getElementById('trx-pelanggan');

    tbody.innerHTML = '';
    selectPelanggan.innerHTML = '<option value="">-- Pilih Pelanggan --</option>';

    data.forEach((item, index) => {
        tbody.innerHTML += `
            <tr>
                <td>${index + 1}</td>
                <td>${item.nama_pelanggan}</td>
                <td>${item.no_hp || '-'}</td>
                <td>${item.alamat || '-'}</td>
                <td>
                    <button onclick="siapkanEditPelanggan(${item.id})" class="btn-warning">Edit</button>
                    <button onclick="hapusPelanggan(${item.id})" class="btn-danger">Hapus</button>
                </td>
            </tr>`;

        selectPelanggan.innerHTML += `<option value="${item.id}">${item.nama_pelanggan}</option>`;
    });
}

document.getElementById('pelanggan-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        await sbFetch('/rest/v1/customers', {
            method: 'POST',
            body: JSON.stringify({
                nama_pelanggan: document.getElementById('cust-nama').value,
                no_hp: document.getElementById('cust-hp').value,
                alamat: document.getElementById('cust-alamat').value
            })
        });
        e.target.reset();
        loadPelanggan();
    } catch (err) {
        alert('Gagal menambah pelanggan: ' + err.message);
    }
});

async function hapusPelanggan(id) {
    if (!confirm('Yakin hapus pelanggan ini?')) return;
    await sbFetch(`/rest/v1/customers?id=eq.${id}`, { method: 'DELETE' });
    loadPelanggan();
}

// 5. BUAT TRANSAKSI (RPC) & LAPORAN
async function loadTransaksi() {
    const data = await sbFetch('/rest/v1/transaction?select=id,tanggal,harga,jumlah,total_harga,customers(nama_pelanggan),products(nama_produk)&order=tanggal.desc');
    document.getElementById('stat-transaksi').textContent = data.length;
    const tbodyTrx = document.getElementById('tabel-transaksi');
    const tbodyLap = document.getElementById('tabel-laporan');

    tbodyTrx.innerHTML = '';
    tbodyLap.innerHTML = '';
    let totalPendapatan = 0;

    data.forEach((trx, index) => {
        const dateObj = new Date(trx.tanggal);
        const tglJam = dateObj.toLocaleString('id-ID');
        const tglSaja = dateObj.toISOString().split('T')[0]; // Format YYYY-MM-DD
        const namaPelanggan = trx.customers ? trx.customers.nama_pelanggan : 'Umum';
        const namaProduk = trx.products ? trx.products.nama_produk : 'Produk Dihapus';
        totalPendapatan += Number(trx.total_harga);

        tbodyTrx.innerHTML += `
            <tr>
                <td>#${trx.id}</td>
                <td>${tglJam}</td>
                <td>${namaPelanggan}</td>
                <td>${namaProduk}</td>
                <td>${trx.jumlah}</td>
                <td>${formatRupiah(trx.total_harga)}</td>
            </tr>`;

        tbodyLap.innerHTML += `
            <tr>
                <td>${index + 1}</td>
                <td>${tglSaja}</td>
                <td>${namaPelanggan}</td>
                <td>${namaProduk}</td>
                <td>${trx.jumlah}</td>
                <td>${formatRupiah(trx.total_harga)}</td>
            </tr>`;
    });

    document.getElementById('total-pendapatan').textContent = formatRupiah(totalPendapatan);

    // Update tanggal cetak otomatis di bagian tanda tangan
    const tglCetakEl = document.getElementById('tanggal-cetak');
    if (tglCetakEl) {
        const hariIni = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        tglCetakEl.textContent = `Kupang, ${hariIni}`;
    }
}


document.getElementById('transaksi-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        await sbFetch('/rest/v1/rpc/buat_transaksi', {
            method: 'POST',
            body: JSON.stringify({
                p_customer_id: parseInt(document.getElementById('trx-pelanggan').value),
                p_product_id: parseInt(document.getElementById('trx-produk').value),
                p_jumlah: parseInt(document.getElementById('trx-jumlah').value)
            })
        });
        alert('Transaksi berhasil disimpan dan stok otomatis berkurang!');
        e.target.reset();
        muatSemuaData();
    } catch (err) {
        alert('Transaksi Gagal: ' + err.message);
    }
});

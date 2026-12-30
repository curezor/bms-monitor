// bms-link.js : jalur ke ESP32 lewat WiFi (WebSocket) atau BLE, dipakai semua halaman.
// Muat SEBELUM script halaman:  <script src="bms-link.js"></script>
//
// Pasang plugin (Capacitor 6). Jangan naikkan ke 7+ tanpa mengubah format hex di sini:
//   npm i @capacitor-community/bluetooth-le@6.1.0
//   npx cap sync android
//
// android/app/src/main/AndroidManifest.xml
// (tambahkan xmlns:tools="http://schemas.android.com/tools" di tag <manifest>):
//   <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" android:maxSdkVersion="30" />
//   <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />
//   <uses-permission android:name="android.permission.BLUETOOTH_SCAN"
//       android:usesPermissionFlags="neverForLocation" tools:targetApi="s" />
//
// Halaman konfigurasi (client ringan):
//   BmsLink.start({
//     profile: 'config',
//     onStatus: (ok, text) => { ... },
//     onMode: (mode) => { ... },          // 0 = WiFi, 1 = BLE
//   });
//   await BmsLink.setMode(1);             // lempar Error bila ditolak
//   const r = await BmsLink.api('step_up_set', { state: 'on' }); // { code, body }
//   API WebSocket ini tersedia pada BLE dan pada endpoint WiFi yang diizinkan firmware.
//
// Kalau PIN selalu gagal setelah ESP32 di-flash ulang: "Lupakan perangkat" di pengaturan Bluetooth HP.
(function () {
  'use strict';

  // [0] = IP di router (WiFi rumah), [1] = mode AP.
  const WS_URLS = ['ws://192.168.6.110/ws', 'ws://192.168.4.1/ws'];
  // UUID harus huruf kecil (dipakai sebagai nama event oleh plugin).
  const SVC = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  const RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
  const TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
  const KEY_LINK = 'bms.link';   // 'wifi' | 'ble'
  const KEY_DEVICE = 'bms.bleId';
  const KEY_WS_INDEX = 'bms.wsIndex'; // alamat STA/AP terakhir yang berhasil
  const WIFI_CONNECT_TIMEOUT_MS = 2200;
  const WIFI_RETRY_DELAY_MS = 450;
  const BLE_RETRY_DELAY_MS = 900;

  const store = {
    get: (key) => { try { return localStorage.getItem(key); } catch (_) { return null; } },
    set: (key, value) => { try { localStorage.setItem(key, value); } catch (_) {} },
    remove: (key) => { try { localStorage.removeItem(key); } catch (_) {} },
  };
  const savedKind = () => (store.get(KEY_LINK) === 'ble' ? 'ble' : 'wifi');
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  let opts = {};
  let kind = savedKind();
  let running = false;
  let session = 0;       // nomor percobaan; event dari percobaan lama diabaikan
  let current = null;    // { send(text), close() }
  let open = false;
  let failures = 0;
  const savedUrlIndex = Number(store.get(KEY_WS_INDEX));
  let urlIndex = Number.isInteger(savedUrlIndex) && savedUrlIndex >= 0 && savedUrlIndex < WS_URLS.length
    ? savedUrlIndex : 0;
  let retryTimer = null;
  let espMode = null;
  const waiters = new Map();

  const name = () => (kind === 'ble' ? 'BLE' : 'WS');
  const status = (ok, text) => opts.onStatus?.(ok, text);
  const emitLinkState = () => {
    try {
      window.dispatchEvent(new CustomEvent('bms-link-state', {
        detail: { connected: open, mode: kind === 'ble' ? 1 : 0, transport: name() }
      }));
    } catch (_) {}
  };

  function settle(key, value, error) {
    const waiter = waiters.get(key);
    if (!waiter) return;
    waiters.delete(key);
    clearTimeout(waiter.timer);
    if (error) waiter.reject(error);
    else waiter.resolve(value);
  }

  // Tutup koneksi sekarang tanpa menjadwalkan ulang.
  function drop() {
    session += 1;
    clearTimeout(retryTimer);
    const link = current;
    const wasOpen = open;
    current = null;
    open = false;
    if (link) link.close();
    Array.from(waiters.keys()).forEach((key) => settle(key, null, new Error('Koneksi terputus')));
    if (wasOpen) emitLinkState();
  }

  function connect() {
    clearTimeout(retryTimer);
    if (!running) return;
    const id = ++session;
    status(false, `CONNECTING ${name()}...`);
    if (kind === 'ble') openBle(id);
    else openWifi(id);
  }

  function lost(id) {
    if (id !== session) return;
    const wasOpen = open;
    drop();
    opts.onClose?.();
    if (!running) return;

    if (!wasOpen) {
      failures += 1;
      if (kind === 'wifi') {
        urlIndex = (urlIndex + 1) % WS_URLS.length;
        store.set(KEY_WS_INDEX, String(urlIndex));
      }
      // Mode ESP32 mungkin sudah berubah: coba jalur satunya.
      const limit = kind === 'wifi' ? 4 : 2;
      if (failures >= limit && (kind === 'ble' || store.get(KEY_DEVICE))) {
        kind = kind === 'ble' ? 'wifi' : 'ble';
        failures = 0;
      }
    }
    status(false, `${name()} RECONNECT...`);
    retryTimer = setTimeout(connect, kind === 'wifi' ? WIFI_RETRY_DELAY_MS : BLE_RETRY_DELAY_MS);
  }

  function opened(id) {
    if (id !== session || open) return;
    open = true;
    failures = 0;
    if (kind === 'wifi') store.set(KEY_WS_INDEX, String(urlIndex));
    send({ type: 'set_profile', profile: opts.profile || 'config' });
    emitLinkState();
    status(true, `${name()} ESP32 OK`);
    opts.onOpen?.();
  }

  function receive(id, text) {
    if (id !== session) return;
    let msg;
    try {
      msg = JSON.parse(text);
    } catch (error) {
      console.error('Format JSON dari ESP32 tidak valid:', error);
      return;
    }
    if (msg.type === 'mode') {
      espMode = msg.mode;
      store.set(KEY_LINK, Number(msg.mode) === 1 ? 'ble' : 'wifi');
      if (kind === 'ble') opened(id);
      opts.onMode?.(msg.mode);
    } else if (msg.type === 'api') {
      settle(`api:${msg.cmd}`, msg);
    } else if (msg.type === 'ack' && msg.cmd === 'set_mode') {
      settle('set_mode', msg);
    } else {
      try { opts.onMessage?.(msg); } catch (error) { console.error(error); }
    }
  }

  // ---------------------------------------------------------------- WiFi
  function openWifi(id) {
    let socket;
    try {
      socket = new WebSocket(WS_URLS[urlIndex]);
    } catch (error) {
      lost(id);
      return;
    }
    const timer = setTimeout(() => socket.close(), WIFI_CONNECT_TIMEOUT_MS);
    current = {
      send: (text) => socket.send(text),
      close: () => { clearTimeout(timer); try { socket.close(); } catch (_) {} },
    };
    socket.onopen = () => { clearTimeout(timer); opened(id); };
    socket.onmessage = (event) => receive(id, event.data);
    socket.onerror = () => { if (id === session) status(false, 'WS ERROR'); };
    socket.onclose = () => { clearTimeout(timer); lost(id); };
  }

  // ---------------------------------------------------------------- BLE
  // Plugin v6 di Android: byte dikirim sebagai hex dipisah spasi.
  const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');
  function fromHex(value) {
    const text = String(value || '').trim();
    const parts = text.includes(' ') ? text.split(/\s+/) : (text.match(/.{1,2}/g) || []);
    return Uint8Array.from(parts, (part) => parseInt(part, 16));
  }

  async function openBle(id) {
    const ble = window.Capacitor?.Plugins?.BluetoothLe;
    const stale = () => id !== session;
    if (!ble) {
      status(false, 'PLUGIN BLE TIDAK ADA');
      return;
    }
    try {
      await ble.initialize({ androidNeverForLocation: true });
      if (!(await ble.isEnabled()).value) await ble.requestEnable();

      let deviceId = store.get(KEY_DEVICE);
      if (!deviceId) {
        try {
          deviceId = (await ble.requestDevice({ services: [SVC] })).deviceId;
        } catch (error) {
          if (!stale()) status(false, 'BLE BATAL, KETUK UNTUK GANTI');
          return;
        }
        store.set(KEY_DEVICE, deviceId);
      }
      if (stale()) return;

      const handles = [];
      let writeChain = Promise.resolve();
      const write = (text) => {
        const run = writeChain.then(() => ble.write({
          deviceId, service: SVC, characteristic: RX,
          value: toHex(new TextEncoder().encode(`${text}\n`)),
        }));
        writeChain = run.catch(() => {});
        return run;
      };
      const close = () => {
        handles.splice(0).forEach((handle) => handle.remove());
        ble.disconnect({ deviceId }).catch(() => {});
      };

      // Bersihkan sisa koneksi dari halaman sebelumnya.
      await ble.disconnect({ deviceId }).catch(() => {});
      if (stale()) return;
      current = {
        // Biarkan penolakan write diteruskan ke request() agar UI tidak menunggu timeout.
        send: (text) => write(text),
        close,
      };
      handles.push(await ble.addListener(`disconnected|${deviceId}`, () => lost(id)));
      await ble.connect({ deviceId, timeout: 8000 });
      if (stale()) return close();

      if (!(await ble.isBonded({ deviceId })).value) {
        status(false, 'BLE: MASUKKAN PIN');
        // Gagal di sini biasanya karena dialog pairing sudah dimunculkan ESP32.
        await ble.createBond({ deviceId, timeout: 60000 }).catch(() => {});
        const until = Date.now() + 60000;
        while (!stale() && !(await ble.isBonded({ deviceId })).value) {
          if (Date.now() > until) throw new Error('Pairing tidak selesai');
          await sleep(500);
        }
      }
      if (stale()) return close();

      let buffer = '';
      const decoder = new TextDecoder();
      handles.push(await ble.addListener(`notification|${deviceId}|${SVC}|${TX}`, (event) => {
        buffer += decoder.decode(fromHex(event.value), { stream: true });
        let end;
        while ((end = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, end);
          buffer = buffer.slice(end + 1);
          if (line) receive(id, line);
        }
        if (buffer.length > 16000) buffer = '';
      }));
      await ble.startNotifications({ deviceId, service: SVC, characteristic: TX });

      // Snapshot biasanya tiba segera setelah sync diproses di loop ESP32.
      // Interval pendek ini hanya untuk mengulang bila notifikasi awal terlambat.
      for (let i = 0; i < 8 && !stale() && !open; i += 1) {
        await write('{"cmd":"sync"}').catch(() => {});
        await sleep(250);
      }
      if (!stale() && !open) lost(id);
    } catch (error) {
      console.warn('BLE gagal:', error);
      lost(id);
    }
  }

  // ---------------------------------------------------------------- API publik
  function transmit(message, onFailure) {
    if (!open || !current) return false;
    try {
      const result = current.send(typeof message === 'string' ? message : JSON.stringify(message));
      if (result && typeof result.then === 'function') {
        result.catch((error) => {
          console.warn('Gagal kirim:', error);
          onFailure?.(error);
        });
      }
      return true;
    } catch (error) {
      console.warn('Gagal kirim:', error);
      onFailure?.(error);
      return false;
    }
  }

  function send(message) {
    return transmit(message);
  }

  function request(key, message, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (waiters.has(key)) return reject(new Error('Permintaan sebelumnya belum selesai'));
      // Daftarkan waiter sebelum mengirim agar balasan cepat tidak terlewat.
      const timer = setTimeout(() => settle(key, null, new Error('ESP32 tidak membalas')), timeoutMs);
      waiters.set(key, { resolve, reject, timer });
      if (!transmit(message, (error) => settle(key, null, error)))
        settle(key, null, new Error('ESP32 belum terhubung'));
    });
  }

  function switchTo(next, delayMs) {
    drop();
    kind = next;
    failures = 0;
    opts.onClose?.();
    status(false, `CONNECTING ${name()}...`);
    retryTimer = setTimeout(connect, delayMs);
  }

  async function setMode(mode) {
    const ack = await request('set_mode', { cmd: 'set_mode', mode: String(mode) }, 6000);
    if (!ack.ok) throw new Error(ack.reason === 'busy' ? 'ESP32 sedang sibuk' : 'Mode tidak valid');
    const next = Number(ack.mode) === 1 ? 'ble' : 'wifi';
    espMode = ack.mode;
    store.set(KEY_LINK, next);
    if (next !== kind) switchTo(next, 1300);  // backend menunggu 1 detik setelah ACK
    return ack.mode;
  }

  // API berbasis WebSocket. Firmware mengizinkan semua API BLE dan Step Up pada WiFi.
  function api(cmd, params = {}, timeoutMs = 8000) {
    const message = { cmd };
    Object.entries(params).forEach(([key, value]) => { message[key] = String(value); });
    return request(`api:${cmd}`, message, timeoutMs);
  }

  function start(options) {
    drop();
    opts = options || {};
    kind = savedKind();
    failures = 0;
    running = true;
    connect();
  }

  function stop() {
    running = false;
    drop();
  }

  // Lepas koneksi saat pindah halaman; sambung lagi bila halaman dipulihkan (tombol back).
  let resumeOnShow = false;
  window.addEventListener('pagehide', () => { resumeOnShow = running; stop(); });
  window.addEventListener('pageshow', (event) => { if (event.persisted && resumeOnShow) start(opts); });

  window.BmsLink = {
    start,
    stop,
    send,
    setMode,
    api,
    name,
    isOpen: () => open,
    espMode: () => espMode,
    // Basis HTTP hanya tersedia saat transport WiFi aktif; host diambil dari
    // WebSocket yang sedang dipakai agar tidak ada koneksi WebSocket duplikat.
    getHttpBase: () => (open && kind === 'wifi'
      ? WS_URLS[urlIndex].replace(/^ws/, 'http').replace(/\/ws$/, '')
      : ''),
    // 0 = WiFi, 1 = BLE. Sebelum status ESP32 diterima, gunakan mode tersimpan.
    getMode: () => (espMode === null ? (kind === 'ble' ? 1 : 0) : (Number(espMode) === 1 ? 1 : 0)),
    // Ganti jalur di sisi aplikasi saja (mode ESP32 tidak diubah), hanya saat belum tersambung.
    toggle: () => { if (running && !open) switchTo(kind === 'ble' ? 'wifi' : 'ble', 0); },
    forgetDevice: () => store.remove(KEY_DEVICE),
  };
})();


/* -------------------------------------------------------------------------
 * Pengendali UI koneksi halaman Configuration.
 * Digabung di file ini agar tidak membutuhkan configuration-connection.js.
 * Dashboard tetap cukup memanggil BmsLink.start({ profile: 'monitor', ... }).
 */
(function () {
  'use strict';
  const wifiButton = document.getElementById('mode-wifi');
  const bluetoothButton = document.getElementById('mode-bluetooth');
  const wifiState = document.getElementById('wifi-mode-state');
  const bluetoothState = document.getElementById('bluetooth-mode-state');
  const connectionStatus = document.getElementById('conn');
  if (!wifiButton || !bluetoothButton || !connectionStatus || !window.BmsLink) return;

  let selectedMode = 0;
  let modeChangePending = false;
  const normalizeMode = (mode) => {
    if (mode === 1 || mode === '1' || mode === 'ble' || mode === 'BLE' || mode === 'bluetooth') return 1;
    if (mode === 0 || mode === '0' || mode === 'wifi' || mode === 'WiFi' || mode === 'WS') return 0;
    return null;
  };
  function renderMode(mode) {
    const normalized = normalizeMode(mode);
    if (normalized === null) return;
    selectedMode = normalized;
    const wifiActive = normalized === 0;
    wifiButton.classList.toggle('is-active', wifiActive);
    wifiButton.classList.toggle('is-inactive', !wifiActive);
    wifiButton.setAttribute('aria-pressed', String(wifiActive));
    if (wifiState) wifiState.textContent = wifiActive ? 'Aktif' : 'Pilih';
    const bluetoothActive = normalized === 1;
    bluetoothButton.classList.toggle('is-active', bluetoothActive);
    bluetoothButton.classList.toggle('is-inactive', !bluetoothActive);
    bluetoothButton.setAttribute('aria-pressed', String(bluetoothActive));
    if (bluetoothState) bluetoothState.textContent = bluetoothActive ? 'Aktif' : 'Pilih';
  }
  function setStatus(ok, message) {
    connectionStatus.textContent = message || (ok ? 'ESP32 terhubung' : 'Menghubungkan ke ESP32...');
    connectionStatus.dataset.ok = String(Boolean(ok));
  }
  function currentMode() { return normalizeMode(window.BmsLink.getMode()); }
  function setButtonsDisabled(disabled) {
    wifiButton.disabled = disabled;
    bluetoothButton.disabled = disabled;
    wifiButton.setAttribute('aria-busy', String(disabled));
    bluetoothButton.setAttribute('aria-busy', String(disabled));
  }
  async function chooseMode(nextMode) {
    if (modeChangePending) return;
    const previousMode = currentMode();
    if (previousMode === nextMode) { renderMode(nextMode); return; }
    if (!window.BmsLink.isOpen()) {
      setStatus(false, 'ESP32 belum terhubung. Tunggu koneksi siap lalu coba lagi.');
      return;
    }
    modeChangePending = true;
    setButtonsDisabled(true);
    setStatus(false, `Meminta perubahan ke mode ${nextMode === 0 ? 'WiFi' : 'Bluetooth'}...`);
    try {
      const confirmed = await window.BmsLink.setMode(nextMode);
      renderMode(confirmed == null ? nextMode : confirmed);
    } catch (error) {
      renderMode(previousMode == null ? selectedMode : previousMode);
      setStatus(false, error && error.message ? error.message : 'Gagal mengubah mode koneksi');
    } finally {
      modeChangePending = false;
      setButtonsDisabled(false);
    }
  }
  wifiButton.addEventListener('click', () => chooseMode(0));
  bluetoothButton.addEventListener('click', () => chooseMode(1));

  renderMode(currentMode());
  window.BmsLink.start({
    profile: 'config',
    onStatus: setStatus,
    onMode: renderMode,
    onMessage: (message) => window.dispatchEvent(new CustomEvent('bms-configuration-message', { detail: message })),
    onOpen: () => { const mode = currentMode(); if (mode !== null) renderMode(mode); }
  });
})();

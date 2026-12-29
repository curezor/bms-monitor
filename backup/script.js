// Konfigurasi Tailwind
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            bgDark: '#080a14',
            cardDark: '#0f1325',
            neonPink: '#ff2d78',
            neonPurple: '#a855f7',
            neonCyan: '#06b6d4',
            neonBlue: '#3b82f6',
          },
          fontFamily: {
            sans: ['"Plus Jakarta Sans"', 'sans-serif'],
            mono: ['"JetBrains Mono"', 'monospace'],
            display: ['"Plus Jakarta Sans"', 'sans-serif'],
          }
        }
      }
    }

// Animator cadangan: didaftarkan lebih dulu agar tetap jalan bila kode utama error.
  document.addEventListener('DOMContentLoaded', () => {
    const root = document.getElementById('lifecycleCircleBeat');
    const svg = document.getElementById('lifecycleCircleSvg');
    const barsGroup = document.getElementById('lifecycleCircleOuterBars');
    const ticksGroup = document.getElementById('lifecycleCircleInnerTicks');
    if (!root || !svg || !barsGroup) return;

    const NS = 'http://www.w3.org/2000/svg';
    const CENTER = 250;
    const RING = 99;
    const WIDTH = 7;
    const BASE = [92,42,74,58,86,48,66,36,54,88,38,64,46,78,32,58,72,44,90,52,76,34,62,48,84,40,68,50,82,36,60,44,76,52,68,40];
    const ease = t => -(Math.cos(Math.PI * t) - 1) / 2;
    const create = (tag, attrs) => {
      const node = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
      return node;
    };

    // Reuse bars from the primary code when available; otherwise build them here.
    let rects = Array.from(barsGroup.querySelectorAll('rect'));
    if (rects.length !== 36) {
      while (barsGroup.firstChild) barsGroup.removeChild(barsGroup.firstChild);
      rects = BASE.map((height, index) => {
        const angle = index * 10;
        const rect = create('rect', {
          x: CENTER - WIDTH / 2,
          y: CENTER - RING - height,
          width: WIDTH,
          height,
          rx: 1,
          fill: 'url(#lifecycleCircleBarGradient)',
          transform: `rotate(${angle} ${CENTER} ${CENTER})`
        });
        barsGroup.appendChild(rect);
        return rect;
      });
    }

    if (ticksGroup && ticksGroup.childElementCount === 0) {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 54; i++) {
        const angle = (360 / 54) * i;
        frag.appendChild(create('line', {
          x1: CENTER, y1: CENTER - 88, x2: CENTER, y2: CENTER - 81,
          stroke: '#1c385c', 'stroke-width': 1.5,
          transform: `rotate(${angle} ${CENTER} ${CENTER})`
        }));
      }
      ticksGroup.appendChild(frag);
    }

    const heights = rects.map((_, i) => BASE[i]);
    const active = new Map();
    let rafId = null;
    let visible = !document.hidden;
    let lastFrame = 0;

    function setHeight(index, height) {
      const rounded = Math.round(height * 10) / 10;
      rects[index].setAttribute('height', String(rounded));
      rects[index].setAttribute('y', String(Math.round((CENTER - RING - rounded) * 10) / 10));
    }

    function chooseIdle() {
      const candidates = [];
      for (let i = 0; i < 36; i++) {
        const prev = (i + 35) % 36;
        const next = (i + 1) % 36;
        if (!active.has(i) && !active.has(prev) && !active.has(next)) candidates.push(i);
      }
      return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : -1;
    }

    function spawn(now, stagger = 0) {
      const index = chooseIdle();
      if (index < 0) return false;
      const base = heights[index];
      active.set(index, {
        base,
        peak: Math.min(115, base + 28 + Math.random() * 24),
        grow: 2000 + Math.random() * 1000,
        shrink: 2000 + Math.random() * 1000,
        start: now + stagger
      });
      return true;
    }

    function stop() {
      if (rafId !== null) {
        (window.cancelAnimationFrame || window.clearTimeout).call(window, rafId);
        rafId = null;
      }
      if (root.dataset.lifecycleAnimator === 'fallback') delete root.dataset.lifecycleAnimator;
      active.clear();
      rects.forEach((_, i) => setHeight(i, heights[i]));
    }

    function frame(now) {
      rafId = null;
      if (!visible || document.hidden) return;
      // If primary JS becomes active later, hand over cleanly.
      if (root.dataset.lifecycleAnimator === 'primary') return;

      if (now - lastFrame >= 1000 / 30) {
        lastFrame = now;
        while (active.size < 4) {
          if (!spawn(now, 180 + Math.random() * 620)) break;
        }
        active.forEach((anim, index) => {
          if (now < anim.start) return;
          const elapsed = now - anim.start;
          if (elapsed < anim.grow) {
            const t = ease(elapsed / anim.grow);
            setHeight(index, anim.base + (anim.peak - anim.base) * t);
          } else if (elapsed < anim.grow + anim.shrink) {
            const t = ease((elapsed - anim.grow) / anim.shrink);
            setHeight(index, anim.peak - (anim.peak - anim.base) * t);
          } else {
            setHeight(index, anim.base);
            active.delete(index);
          }
        });
      }
      rafId = (window.requestAnimationFrame || (fn => window.setTimeout(() => fn(performance.now()), 33)))(frame);
    }

    function start() {
      if (!visible || document.hidden || rafId !== null) return;
      if (root.dataset.lifecycleAnimator === 'primary') return;
      root.dataset.lifecycleAnimator = 'fallback';
      const now = performance.now();
      let stagger = 0;
      while (active.size < 4) {
        if (!spawn(now, stagger)) break;
        stagger += 650;
      }
      rafId = (window.requestAnimationFrame || (fn => window.setTimeout(() => fn(performance.now()), 33)))(frame);
    }

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        visible = entries.some(entry => entry.isIntersecting);
        if (visible) start(); else stop();
      }, { threshold: 0 });
      observer.observe(root);
    }
    document.addEventListener('visibilitychange', () => {
      visible = !document.hidden;
      if (visible) start(); else stop();
    });
    window.addEventListener('pageshow', start);
    window.addEventListener('pagehide', stop);

    if (root.dataset.lifecycleAnimator !== 'primary') start();
  });

    // =====================================================================
    // KONFIGURASI BACKEND ESP32 & MODE MOCK STATIS (1 BLOK TERPUSAT)
    // =====================================================================
    // Alamat ESP32: [0] = IP di router (WiFi rumah), [1] = mode AP.
    const WS_URLS = ['ws://192.168.6.110/ws', 'ws://192.168.4.1/ws'];

    const BACKEND_CONFIG = {
      // false = otomatis terhubung ke WebSocket ESP32 (/ws).
      // true  = tampilkan angka & grafik statis offline tanpa koneksi ESP32.
      useMockData: false,

      // Endpoint tunggal WebSocket backend ESP32 (tanpa HTTP /api/bms atau /api/lifetime).
      wsUrl: WS_URLS[0],

      // Default label header commPollText; otomatis menyesuaikan sampling_ms dari backend
      // (mis. 300 ms pada backend v3 atau 500 ms pada backend v4).
      p1IntervalMs: 500,

      // Set true jika data hanya disuntik dari Android Native (Kotlin/Java) lewat
      // webView.evaluateJavascript("window.applyBmsPayload({...})", null).
      useNativeBridgeOnly: false,

      // Perintah on-demand Lifetime Data Block 1 (dikirim 1x per koneksi WS saat scroll ke bawah).
      lifetimeRequestPayload: { cmd: 'get_lifetime' }
    };

    const GAUGE_SCALE = {
      voltageMaxMv: 18000,
      currentMaxMa: 3000,
      powerMaxW: 100,
      temperatureMaxC: 60,
      percentageMax: 100,
      chargingHardwareMax: {
        voltageV: 9,
        currentA: 10,
        powerW: 90
      }
    };

    // Data statis sementara saat BACKEND_CONFIG.useMockData = true
    const MOCK_STATIC_STATE = {
      isCharging: false,
      chgFet: true,
      dhgFet: true,
      xchg: false,
      xdhg: false,
      pchgFet: false,
      soc: 88,
      socDelta: '▲ +0.4%/m',
      voltage: 16240,
      current: -1420,
      averageCurrent: -1500,
      dutyCycle: 0,
      cellVoltage1: 4062,
      cellVoltage2: 4058,
      cbActive: true,
      balance_stat: 1,
      cycleCount: 738,
      remainingCapacity: 4400,
      fullChargeCapacity: 5000,
      soh: 86,
      avgTimeToFull: null,
      avgTimeToEmpty: 287,
      tempRaw: 3025, // 29.3 °C (0.1 Kelvin)
      circleBeatWatt: 12,
      circleBeatProtocol: 0,
      maxError: null,
      recommendedCharging: {
        voltage: 8.4,
        current: 5.0,
        power: 42
      },
      alarm: {
        ss: 0,
        pf: 0
      },
      diagnostic: {
        maxChgMa: 2450,
        maxDhgMa: -2680,
        maxTempCell: 31.8,
        minTempCell: 24.6,
        cell1Max: 4185,
        cell1Min: 3640,
        cell2Max: 4180,
        cell2Min: 3628,
        deltaCellMax: 18
      }
    };

    const MOCK_STATIC_CHART = {
      labels: ['10:00:00', '10:00:03', '10:00:06', '10:00:09', '10:00:12', '10:00:15', '10:00:18', '10:00:21', '10:00:24', '10:00:27', '10:00:30', '10:00:33', '10:00:36'],
      soc:    [84, 86, 89, 88, 85, 82, 83, 86, 89, 88, 86, 87, 88],
      cell1:  [4052, 4056, 4060, 4058, 4055, 4059, 4063, 4061, 4057, 4060, 4064, 4061, 4062],
      cell2:  [4048, 4051, 4055, 4054, 4050, 4054, 4059, 4057, 4053, 4056, 4059, 4057, 4058]
    };

    function createEmptyState() {
      return {
        isCharging: false,
        chgFet: false,
        dhgFet: false,
        pchgFet: false,
        xchg: false,
        xdhg: false,
        cbActive: false,
        soc: null,
        socDelta: '--',
        voltage: null,
        current: null,
        averageCurrent: null,
        currentGaugeShowsAverage: false,
        powerGaugeShowsDecimal: false,
        dutyCycle: 0,
        cellVoltage1: null,
        cellVoltage2: null,
        balance_stat: 0,
        cell1_balancing_mAh: 0,
        cell2_balancing_mAh: 0,
        cycleCount: null,
        remainingCapacity: null,
        fullChargeCapacity: null,
        soh: null,
        avgTimeToFull: null,
        avgTimeToEmpty: null,
        tempRaw: null,
        circleBeatWatt: 0,
        circleBeatProtocol: 0, // Q.C 3.0 (tetap)
        maxError: null,
        recommendedCharging: {
          voltage: null,
          current: null,
          power: null
        },
        alarm: {
          ss: 0,
          pf: 0
        },
        diagnostic: {
          maxChgMa: null,
          maxDhgMa: null,
          maxTempCell: null,
          minTempCell: null,
          cell1Max: null,
          cell1Min: null,
          cell2Max: null,
          cell2Min: null,
          deltaCellMax: null
        },
        diagnosticCellView: {
          cell1: 'max',
          cell2: 'max'
        }
      };
    }

    function createInitialState(useMock) {
      if (!useMock) return createEmptyState();
      return {
        ...MOCK_STATIC_STATE,
        currentGaugeShowsAverage: false,
        powerGaugeShowsDecimal: false,
        recommendedCharging: { ...MOCK_STATIC_STATE.recommendedCharging },
        alarm: { ...MOCK_STATIC_STATE.alarm },
        diagnostic: { ...MOCK_STATIC_STATE.diagnostic },
        diagnosticCellView: { cell1: 'max', cell2: 'max' }
      };
    }

    let bmsState = createInitialState(BACKEND_CONFIG.useMockData);

    // Inferensi status baterai. Coulomb counting balancer dihitung dan disimpan di ESP32.
    const I_THRESH_MA = 10;             // Deadband arus untuk mencegah status Idle berkedip.
    const CB_STATUS_TIMEOUT_MS = 15000; // Status CB dianggap stale bila 15 detik tidak ada bacaan valid.
    const batteryRuntime = {
      op: { hasValue: false, ok: false, pf: 0, ss: 0, pchgFet: 0, cb: 0, xchg: 0, xdsg: 0, chgFet: 0, dsgFet: 0 },
      currentMa: toFiniteNumber(bmsState.current) ?? 0,
      currentHasValue: toFiniteNumber(bmsState.current) !== null,
      currentOk: toFiniteNumber(bmsState.current) !== null,
      batteryState: 'Unknown',
    };
    let cbStatusTimeoutId = null;

    function clearCbStatusTimeout() {
      if (cbStatusTimeoutId !== null) {
        clearTimeout(cbStatusTimeoutId);
        cbStatusTimeoutId = null;
      }
    }

    function expireCbStatusIfStale() {
      if (batteryRuntime.cbLastValidAtMs === null || batteryRuntime.cbStatusStale) return false;
      const ageMs = Date.now() - batteryRuntime.cbLastValidAtMs;
      if (ageMs < CB_STATUS_TIMEOUT_MS) {
        cbStatusTimeoutId = setTimeout(expireCbStatusIfStale, CB_STATUS_TIMEOUT_MS - ageMs);
        return false;
      }

      // Jangan menganggap nilai nol dari pembacaan gagal sebagai CB OFF.
      // Status dibuat tidak diketahui dan estimasi mAh dihentikan sampai ada bacaan valid baru.
      batteryRuntime.cbStatusStale = true;
      bmsState.cbActive = false;
      bmsState.balance_stat = 0;
      updateCellBalancingCard();
      return true;
    }

    function markCbStatusValid(bit) {
      if (bit !== 0 && bit !== 1) return false;
      batteryRuntime.cbLastValidAtMs = Date.now();
      batteryRuntime.cbStatusStale = false;
      clearCbStatusTimeout();
      cbStatusTimeoutId = setTimeout(expireCbStatusIfStale, CB_STATUS_TIMEOUT_MS);
      return true;
    }

    function resetBatteryRuntimeForMode() {
      clearCbStatusTimeout();
      batteryRuntime.cbLastValidAtMs = null;
      batteryRuntime.cbStatusStale = false;
      batteryRuntime.op = {
        hasValue: false, ok: false,
        pf: Number(bmsState.alarm && bmsState.alarm.pf) || 0,
        ss: Number(bmsState.alarm && bmsState.alarm.ss) || 0,
        pchgFet: bmsState.pchgFet ? 1 : 0,
        cb: bmsState.cbActive ? 1 : 0,
        xchg: bmsState.xchg ? 1 : 0,
        xdsg: bmsState.xdhg ? 1 : 0,
        chgFet: bmsState.chgFet ? 1 : 0,
        dsgFet: bmsState.dhgFet ? 1 : 0
      };
      const initialCurrent = toFiniteNumber(bmsState.current);
      batteryRuntime.currentMa = initialCurrent ?? 0;
      batteryRuntime.currentHasValue = initialCurrent !== null;
      batteryRuntime.currentOk = initialCurrent !== null;
      batteryRuntime.batteryState = 'Unknown';
    }

    resetBatteryRuntimeForMode();

    // =====================================================================
    // MOSFET STATUS CARDS
    // =====================================================================
    const mosfetChannels = {
      charge: {
        card: document.getElementById('cardCharge'),
        permissionText: document.getElementById('btnChargeAllow'),
        stateLabel: document.getElementById('chgStateLabel'),
        fetKey: 'chgFet',
        allowKey: 'xchg',
      },
      discharge: {
        card: document.getElementById('cardDischarge'),
        permissionText: document.getElementById('btnDischargeAllow'),
        stateLabel: document.getElementById('dhgStateLabel'),
        fetKey: 'dhgFet',
        allowKey: 'xdhg',
      },
    };

    function renderMosfetChannel(key) {
      const channel = mosfetChannels[key];
      if (!channel || !channel.card) return;

      // OperationStatus: XCHG/XDSG = 1 berarti jalur dinonaktifkan.
      const isAllowed = bmsState[channel.allowKey] !== true;
      const isFetOn = bmsState[channel.fetKey] === true;
      const effectiveActive = isAllowed && isFetOn;

      channel.permissionText.textContent = isAllowed ? 'Allowed' : 'Not Allowed';
      channel.permissionText.classList.toggle('is-not-allowed', !isAllowed);

      channel.card.classList.toggle('fet-card-cutoff', !effectiveActive);
      channel.stateLabel.textContent = effectiveActive ? 'ACTIVE' : 'CUTOFF';
      channel.stateLabel.classList.toggle('text-white', effectiveActive);
      channel.stateLabel.classList.toggle('text-white/75', !effectiveActive);
    }

    function renderMosfetCards() {
      renderMosfetChannel('charge');
      renderMosfetChannel('discharge');
      const pchgEl = document.getElementById('pchgFetStatus');
      if (pchgEl) {
        const active = bmsState.pchgFet === true;
        pchgEl.textContent = active ? 'ON' : 'OFF';
        pchgEl.classList.toggle('is-active', active);
      }
    }

    function normalizeMosfetFlag(value) {
      if (typeof value === 'boolean') return value;
      if (typeof value === 'number' && Number.isFinite(value)) return value !== 0;
      if (typeof value !== 'string') return null;
      const normalized = value.trim().toLowerCase();
      if (['1', 'true', 'on', 'active', 'enabled', 'allowed', 'yes'].includes(normalized)) return true;
      if (['0', 'false', 'off', 'cutoff', 'cut off', 'disabled', 'not allowed', 'no'].includes(normalized)) return false;
      return null;
    }

    const mosfetFieldAliases = {
      chgFet: ['chgFet', 'chg_fet', 'CHG_FET', 'CHG FET', 'CHG'],
      dhgFet: ['dsgFet', 'dsg_fet', 'DSG_FET', 'DSG FET', 'DSG', 'dhgFet', 'dhg_fet', 'DHG_FET'],
      pchgFet: ['pchgFet', 'pchg_fet', 'PCHG_FET', 'PCHG FET', 'PCHG'],
      xchg: ['xchg', 'XCHG', 'X CHG', 'X-CHG'],
      xdhg: ['xdsg', 'x_dsg', 'XDSG', 'X DSG', 'X-DSG', 'xdhg', 'XDHG', 'X DHG'],
    };

    function setMosfetStatus(values) {
      if (!values || typeof values !== 'object') return;
      const payload = values.mosfet && typeof values.mosfet === 'object' ? values.mosfet : values;

      Object.entries(mosfetFieldAliases).forEach(([stateKey, aliases]) => {
        const field = aliases.find(alias => Object.prototype.hasOwnProperty.call(payload, alias));
        if (!field) return;
        const nextValue = normalizeMosfetFlag(payload[field]);
        if (nextValue !== null) bmsState[stateKey] = nextValue;
      });

      renderMosfetCards();
    }

    function getMosfetStatus() {
      return {
        CHG_FET: bmsState.chgFet,
        DSG_FET: bmsState.dhgFet,
        PCHG_FET: bmsState.pchgFet,
        XCHG: bmsState.xchg,
        XDSG: bmsState.xdhg,
      };
    }

    function parseOperationStatusRegister(value) {
      if (typeof value === 'number' && Number.isFinite(value)) return value >>> 0;
      if (typeof value !== 'string') return null;
      const text = value.trim();
      if (!text) return null;
      const parsed = /^0x[0-9a-f]+$/i.test(text) ? Number.parseInt(text, 16) :
        (/^\d+$/.test(text) ? Number.parseInt(text, 10) : NaN);
      return Number.isFinite(parsed) ? parsed >>> 0 : null;
    }

    function syncBatteryOperationRuntime(payload) {
      if (!payload || typeof payload !== 'object') return;
      if (Object.prototype.hasOwnProperty.call(payload, 'has_value')) batteryRuntime.op.hasValue = Boolean(payload.has_value);
      else if (Object.prototype.hasOwnProperty.call(payload, 'hasValue')) batteryRuntime.op.hasValue = Boolean(payload.hasValue);
      if (Object.prototype.hasOwnProperty.call(payload, 'ok')) batteryRuntime.op.ok = Boolean(payload.ok);

      const aliases = {
        pf: ['pf', 'PF'],
        ss: ['ss', 'SS'],
        pchgFet: ['pchg_fet', 'pchgFet', 'PCHG_FET', 'PCHG FET', 'PCHG'],
        cb: ['cb', 'CB', 'cellBalancing', 'cell_balancing', 'balancingActive'],
        xchg: ['xchg', 'XCHG'],
        xdsg: ['xdsg', 'x_dsg', 'XDSG', 'xdhg', 'XDHG'],
        chgFet: ['chg_fet', 'chgFet', 'CHG_FET', 'CHG FET', 'CHG'],
        dsgFet: ['dsg_fet', 'dsgFet', 'DSG_FET', 'DSG FET', 'DSG', 'dhgFet', 'dhg_fet']
      };
      Object.entries(aliases).forEach(([key, names]) => {
        const name = names.find(candidate => Object.prototype.hasOwnProperty.call(payload, candidate));
        if (!name) return;
        const bit = normalizeAlarmBit(payload[name]);
        if (bit === null) return;
        batteryRuntime.op[key] = bit;
        if (key === 'pf' || key === 'ss') bmsState.alarm[key] = bit;
        else if (key === 'pchgFet') bmsState.pchgFet = bit === 1;
        else if (key === 'cb') {
          bmsState.cbActive = bit === 1;
          markCbStatusValid(bit);
          if (bit === 0) {
            bmsState.balance_stat = 0;
          }
        }
        else if (key === 'xchg') bmsState.xchg = bit === 1;
        else if (key === 'xdsg') bmsState.xdhg = bit === 1;
        else if (key === 'chgFet') bmsState.chgFet = bit === 1;
        else if (key === 'dsgFet') bmsState.dhgFet = bit === 1;
      });
    }

    function setOperationStatus(values) {
      if (values === null || values === undefined) return false;
      const register = parseOperationStatusRegister(values);
      if (register !== null) {
        const bit = (position) => ((register >>> position) & 1) === 1;
        bmsState.cbActive = bit(28);
        bmsState.xchg = bit(14);  // 1 = charging disabled.
        bmsState.xdhg = bit(13);  // 1 = discharging disabled.
        bmsState.alarm.pf = bit(12) ? 1 : 0;
        bmsState.alarm.ss = bit(11) ? 1 : 0;
        bmsState.pchgFet = bit(3);
        bmsState.chgFet = bit(2);
        bmsState.dhgFet = bit(1);
        batteryRuntime.op = {
          hasValue: true, ok: true,
          pf: bmsState.alarm.pf, ss: bmsState.alarm.ss,
          pchgFet: bit(3) ? 1 : 0, cb: bit(28) ? 1 : 0,
          xchg: bit(14) ? 1 : 0, xdsg: bit(13) ? 1 : 0,
          chgFet: bit(2) ? 1 : 0, dsgFet: bit(1) ? 1 : 0
        };
        markCbStatusValid(batteryRuntime.op.cb);
        if (batteryRuntime.op.cb === 0) {
          bmsState.balance_stat = 0;
        }
        renderMosfetCards();
        renderAlarmHexUI();
        return true;
      }
      if (typeof values !== 'object') return false;
      const payload = values.operationStatus || values.operation_status ||
        values['Operation Status'] || values['operation status'] || values;
      syncBatteryOperationRuntime(payload);
      setMosfetStatus(payload);
      setAlarmStatus(payload);
      const cbValue = batteryRuntime.op.cb;
      return Object.prototype.hasOwnProperty.call(payload, 'cb') ||
        Object.prototype.hasOwnProperty.call(payload, 'CB') ||
        Object.prototype.hasOwnProperty.call(payload, 'cell_balancing') ||
        Object.prototype.hasOwnProperty.call(payload, 'cellBalancing') ||
        cbValue === 1;
    }

    // =====================================================================
    // LIFECYCLE CIRCLE BEAT (SINGLE RAF LOOP + AUTO-PAUSE SAAT OFFSCREEN)
    // =====================================================================
    const lifecycleCircleSvgNS = 'http://www.w3.org/2000/svg';
    const lifecycleCircleOuterBarsGroup = document.getElementById('lifecycleCircleOuterBars');
    const lifecycleCircleInnerTicksGroup = document.getElementById('lifecycleCircleInnerTicks');
    const lifecycleCircleWattEl = document.getElementById('lifecycleCircleWatt');
    const lifecycleCircleProtocolEl = document.getElementById('lifecycleCircleProtocol');
    const lifecycleCircleRootEl = document.getElementById('lifecycleCircleBeat');
    const LIFECYCLE_CIRCLE_CENTER = 250;
    const LIFECYCLE_CIRCLE_RING_RADIUS = 99;
    const LIFECYCLE_CIRCLE_TOTAL_BARS = 36;
    const LIFECYCLE_CIRCLE_BAR_WIDTH = 7;
    const LIFECYCLE_CIRCLE_MAX_ACTIVE = 4;
    const LIFECYCLE_FRAME_INTERVAL_MS = 1000 / 30; // Batasi update SVG ke ~30 FPS.
    const lifecycleCircleBaseHeights = [
      92, 42, 74, 58, 86, 48, 66, 36, 54,
      88, 38, 64, 46, 78, 32, 58, 72, 44,
      90, 52, 76, 34, 62, 48, 84, 40, 68,
      50, 82, 36, 60, 44, 76, 52, 68, 40
    ];
    const lifecycleCircleBars = [];
    const lifecycleCircleActiveMap = new Map();
    const lifecycleCircleProtocolLabels = [
      'Q.C 3.0',
      'Q.C 2.0',
      'FAST CHARGING',
      'IDLE'
    ];
    const lifecycleCircleNumberFormatter = new Intl.NumberFormat();
    let lifecycleCircleDisplayedWatt = Math.max(0, Math.round(Number(bmsState.circleBeatWatt) || 0));
    let lifecycleCircleWattAnimationToken = 0;
    let lifecycleCircleVisible = true;
    let lifecycleCircleRafId = null;
    let lifecycleCircleLastFrame = 0;

    // Buat 54 tick dan 36 bar satu kali saja agar tidak membangun ulang SVG saat telemetry masuk.
    if (lifecycleCircleInnerTicksGroup && lifecycleCircleOuterBarsGroup) {
      const tickFrag = document.createDocumentFragment();
      for (let i = 0; i < 54; i++) {
        const angle = (360 / 54) * i;
        const tick = document.createElementNS(lifecycleCircleSvgNS, 'line');
        tick.setAttribute('x1', LIFECYCLE_CIRCLE_CENTER);
        tick.setAttribute('y1', LIFECYCLE_CIRCLE_CENTER - 88);
        tick.setAttribute('x2', LIFECYCLE_CIRCLE_CENTER);
        tick.setAttribute('y2', LIFECYCLE_CIRCLE_CENTER - 81);
        tick.setAttribute('stroke', '#1c385c');
        tick.setAttribute('stroke-width', '1.5');
        tick.setAttribute('transform', `rotate(${angle} ${LIFECYCLE_CIRCLE_CENTER} ${LIFECYCLE_CIRCLE_CENTER})`);
        tickFrag.appendChild(tick);
      }
      lifecycleCircleInnerTicksGroup.appendChild(tickFrag);

      const barFrag = document.createDocumentFragment();
      for (let i = 0; i < LIFECYCLE_CIRCLE_TOTAL_BARS; i++) {
        const angle = (360 / LIFECYCLE_CIRCLE_TOTAL_BARS) * i;
        const initialHeight = lifecycleCircleBaseHeights[i];
        const rect = document.createElementNS(lifecycleCircleSvgNS, 'rect');
        rect.setAttribute('x', LIFECYCLE_CIRCLE_CENTER - LIFECYCLE_CIRCLE_BAR_WIDTH / 2);
        rect.setAttribute('y', LIFECYCLE_CIRCLE_CENTER - LIFECYCLE_CIRCLE_RING_RADIUS - initialHeight);
        rect.setAttribute('width', LIFECYCLE_CIRCLE_BAR_WIDTH);
        rect.setAttribute('height', initialHeight);
        rect.setAttribute('rx', '1');
        rect.setAttribute('fill', 'url(#lifecycleCircleBarGradient)');
        rect.setAttribute('transform', `rotate(${angle} ${LIFECYCLE_CIRCLE_CENTER} ${LIFECYCLE_CIRCLE_CENTER})`);
        barFrag.appendChild(rect);
        lifecycleCircleBars.push({ element: rect, baseHeight: initialHeight });
      }
      lifecycleCircleOuterBarsGroup.appendChild(barFrag);
    }

    function lifecycleCircleEaseInOutSine(t) {
      return -(Math.cos(Math.PI * t) - 1) / 2;
    }

    function updateLifecycleCircleBarHeight(bar, height) {
      // Satu desimal mengurangi perubahan atribut SVG yang tidak perlu tanpa terlihat patah.
      const roundedHeight = Math.round(height * 10) / 10;
      const y = Math.round((LIFECYCLE_CIRCLE_CENTER - LIFECYCLE_CIRCLE_RING_RADIUS - roundedHeight) * 10) / 10;
      bar.element.setAttribute('y', y);
      bar.element.setAttribute('height', roundedHeight);
    }

    function pickLifecycleCircleIdleBar() {
      const candidates = [];
      for (let i = 0; i < LIFECYCLE_CIRCLE_TOTAL_BARS; i++) {
        const prev = (i - 1 + LIFECYCLE_CIRCLE_TOTAL_BARS) % LIFECYCLE_CIRCLE_TOTAL_BARS;
        const next = (i + 1) % LIFECYCLE_CIRCLE_TOTAL_BARS;
        if (!lifecycleCircleActiveMap.has(i) &&
            !lifecycleCircleActiveMap.has(prev) &&
            !lifecycleCircleActiveMap.has(next)) {
          candidates.push(i);
        }
      }
      return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : -1;
    }

    function spawnLifecycleCircleBar(now, staggerMs = 0) {
      const index = pickLifecycleCircleIdleBar();
      if (index < 0) return false;

      const bar = lifecycleCircleBars[index];
      const startHeight = bar.baseHeight;
      lifecycleCircleActiveMap.set(index, {
        bar,
        startHeight,
        peakHeight: Math.min(115, startHeight + 28 + Math.random() * 24),
        growDuration: 2000 + Math.random() * 1000,
        shrinkDuration: 2000 + Math.random() * 1000,
        startTime: now + staggerMs
      });
      return true;
    }

    function tickLifecycleCircle(now) {
      lifecycleCircleRafId = null;
      if (!lifecycleCircleVisible || document.hidden) return;

      // Tetap sinkron dengan browser, tetapi tulis atribut SVG maksimal 30 kali per detik.
      if (now - lifecycleCircleLastFrame >= LIFECYCLE_FRAME_INTERVAL_MS) {
        lifecycleCircleLastFrame = now;

        while (lifecycleCircleActiveMap.size < LIFECYCLE_CIRCLE_MAX_ACTIVE) {
          if (!spawnLifecycleCircleBar(now, 200 + Math.random() * 600)) break;
        }

        lifecycleCircleActiveMap.forEach((anim, index) => {
          if (now < anim.startTime) return;

          const elapsed = now - anim.startTime;
          if (elapsed < anim.growDuration) {
            const progress = lifecycleCircleEaseInOutSine(elapsed / anim.growDuration);
            updateLifecycleCircleBarHeight(
              anim.bar,
              anim.startHeight + (anim.peakHeight - anim.startHeight) * progress
            );
          } else if (elapsed < anim.growDuration + anim.shrinkDuration) {
            const progress = lifecycleCircleEaseInOutSine((elapsed - anim.growDuration) / anim.shrinkDuration);
            updateLifecycleCircleBarHeight(
              anim.bar,
              anim.peakHeight - (anim.peakHeight - anim.startHeight) * progress
            );
          } else {
            updateLifecycleCircleBarHeight(anim.bar, anim.startHeight);
            lifecycleCircleActiveMap.delete(index);
          }
        });
      }

      lifecycleCircleRafId = requestAnimationFrame(tickLifecycleCircle);
    }

    function startLifecycleCircleAnimation() {
      if (!lifecycleCircleBars.length || lifecycleCircleRafId !== null) return;
      if (!lifecycleCircleVisible || document.hidden) return;
      if (lifecycleCircleRootEl) lifecycleCircleRootEl.dataset.lifecycleAnimator = 'primary';

      const now = performance.now();
      let stagger = 0;
      while (lifecycleCircleActiveMap.size < LIFECYCLE_CIRCLE_MAX_ACTIVE) {
        if (!spawnLifecycleCircleBar(now, stagger)) break;
        stagger += 650;
      }
      lifecycleCircleRafId = requestAnimationFrame(tickLifecycleCircle);
    }

    function stopLifecycleCircleAnimation() {
      if (lifecycleCircleRafId !== null) {
        cancelAnimationFrame(lifecycleCircleRafId);
        lifecycleCircleRafId = null;
      }
      if (lifecycleCircleRootEl && lifecycleCircleRootEl.dataset.lifecycleAnimator === 'primary') {
        delete lifecycleCircleRootEl.dataset.lifecycleAnimator;
      }
      // Mulai ulang dari baseline saat card terlihat lagi; hindari animasi yang sudah kedaluwarsa.
      if (lifecycleCircleActiveMap.size) {
        lifecycleCircleActiveMap.clear();
        lifecycleCircleBars.forEach(bar => updateLifecycleCircleBarHeight(bar, bar.baseHeight));
      }
    }

    // Mulai segera setelah elemen SVG siap. Jangan bergantung pada inisialisasi Chart.js di bawah.
    startLifecycleCircleAnimation();

    // Hentikan loop ketika card keluar viewport atau tab tidak aktif untuk menghemat CPU/baterai.
    if (lifecycleCircleRootEl && 'IntersectionObserver' in window) {
      const circleObserver = new IntersectionObserver((entries) => {
        lifecycleCircleVisible = entries.some(entry => entry.isIntersecting);
        if (lifecycleCircleVisible) startLifecycleCircleAnimation();
        else stopLifecycleCircleAnimation();
      }, { threshold: 0 });
      circleObserver.observe(lifecycleCircleRootEl);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLifecycleCircleAnimation();
      else startLifecycleCircleAnimation();
    });
    window.addEventListener('pageshow', startLifecycleCircleAnimation);
    window.addEventListener('pagehide', stopLifecycleCircleAnimation);

    function updateCircleBeatUI(watt, protocolCode) {
      const numericWatt = Number(watt);
      const targetWatt = Number.isFinite(numericWatt) ? Math.max(0, Math.round(numericWatt)) : 0;
      const parsedProtocol = Number(protocolCode);
      const validProtocol = Number.isInteger(parsedProtocol) && parsedProtocol >= 0 && parsedProtocol <= 3
        ? parsedProtocol : 0; // Default tetap Q.C 3.0

      bmsState.circleBeatWatt = targetWatt;
      bmsState.circleBeatProtocol = validProtocol;
      if (!lifecycleCircleWattEl || !lifecycleCircleProtocolEl || !lifecycleCircleRootEl) return;

      lifecycleCircleProtocolEl.textContent = lifecycleCircleProtocolLabels[validProtocol];
      lifecycleCircleRootEl.setAttribute('aria-label',
        `Charging power: ${targetWatt} watt, ${lifecycleCircleProtocolLabels[validProtocol]}`);

      // Batalkan animasi sebelumnya sebelum memulai target baru agar angka tidak melompat.
      const token = ++lifecycleCircleWattAnimationToken;
      if (lifecycleCircleDisplayedWatt === targetWatt) {
        lifecycleCircleDisplayedWatt = targetWatt;
        lifecycleCircleWattEl.textContent = lifecycleCircleNumberFormatter.format(targetWatt);
        return;
      }

      const startValue = lifecycleCircleDisplayedWatt;
      const startTime = performance.now();
      const duration = 650;
      function animateWatt(now) {
        if (token !== lifecycleCircleWattAnimationToken) return;
        const progress = Math.min((now - startTime) / duration, 1);
        const eased = lifecycleCircleEaseInOutSine(progress);
        const displayedValue = Math.round(startValue + (targetWatt - startValue) * eased);
        lifecycleCircleDisplayedWatt = displayedValue;
        lifecycleCircleWattEl.textContent = lifecycleCircleNumberFormatter.format(displayedValue);
        if (progress < 1) requestAnimationFrame(animateWatt);
        else lifecycleCircleDisplayedWatt = targetWatt;
      }
      requestAnimationFrame(animateWatt);
    }

    function syncCircleBeatPower() {
      const voltageMv = toFiniteNumber(bmsState.voltage);
      const currentMa = toFiniteNumber(bmsState.current);
      const powerW = voltageMv !== null && currentMa !== null
        ? Math.max(0, Math.round(Math.abs(voltageMv * currentMa) / 1000000))
        : 0;
      if (powerW === bmsState.circleBeatWatt) return;
      updateCircleBeatUI(powerW, bmsState.circleBeatProtocol);
    }

    // =====================================================================
    // CELL BALANCING & RECOMMENDED CHARGING
    // =====================================================================
    // =====================================================================
    // CELL BALANCING: ESTIMASI CELL + COULOMB COUNTING LOKAL
    // =====================================================================
    function updateCellBalancingCard() {
      const cell1Mah = Math.max(0, Number(bmsState.cell1_balancing_mAh) || 0);
      const cell2Mah = Math.max(0, Number(bmsState.cell2_balancing_mAh) || 0);
      const status = Number(bmsState.balance_stat);
      const totalMah = cell1Mah + cell2Mah;
      const width1 = totalMah > 0 ? (cell1Mah / totalMah) * 100 : 0;
      const width2 = totalMah > 0 ? (cell2Mah / totalMah) * 100 : 0;

      const label1 = document.getElementById('cell1BalancingLabel');
      const label2 = document.getElementById('cell2BalancingLabel');
      const bar1 = document.getElementById('bar-cell1');
      const bar2 = document.getElementById('bar-cell2');
      const badge = document.getElementById('balanceStatusBadge');
      const track = document.getElementById('cellBalancingBarTrack');
      if (!label1 || !label2 || !bar1 || !bar2 || !badge || !track) return;

      label1.textContent = `Cell 1: ${cell1Mah.toFixed(2)} mAh`;
      label2.textContent = `Cell 2: ${cell2Mah.toFixed(2)} mAh`;
      bar1.style.width = `${width1}%`;
      bar2.style.width = `${width2}%`;

      const cell1Active = status === 1;
      const cell2Active = status === 2;
      label1.classList.toggle('active', cell1Active);
      label2.classList.toggle('active', cell2Active);
      bar1.classList.toggle('active', cell1Active);
      bar2.classList.toggle('active', cell2Active);
      badge.classList.toggle('cell1-active', cell1Active);
      badge.classList.toggle('cell2-active', cell2Active);
      const cbStatusUnknown = status === 4 || batteryRuntime.cbStatusStale ||
        (batteryRuntime.cbLastValidAtMs !== null && !batteryRuntime.op.ok);
      badge.textContent = cbStatusUnknown
        ? 'BALANCING: STATUS UNKNOWN'
        : (status === 1
          ? 'BALANCING: CELL 1'
          : (status === 2 ? 'BALANCING: CELL 2' : (status === 3 ? 'BALANCING: CELL?' : 'BALANCING: IDLE')));
      track.setAttribute('aria-label',
        `Estimasi removed: Cell 1 ${cell1Mah.toFixed(2)} mAh; Cell 2 ${cell2Mah.toFixed(2)} mAh`);
    }

    function toCellMillivolts(value) {
      const numeric = toFiniteNumber(value);
      if (numeric === null || numeric <= 0) return null;
      // Payload UI normal uses mV; accept 3.0-5.0 V payloads too.
      return numeric < 100 ? numeric * 1000 : numeric;
    }

    // Tegangan sel hanya untuk tampilan dan grafik.
    function applyCellVoltagesFromSample(msg) {
      const cell1Mv = msg.cell1_ok ? toCellMillivolts(msg.cell1_mv) : null;
      const cell2Mv = msg.cell2_ok ? toCellMillivolts(msg.cell2_mv) : null;
      if (cell1Mv !== null) bmsState.cellVoltage1 = cell1Mv;
      if (cell2Mv !== null) bmsState.cellVoltage2 = cell2Mv;
    }

    // Total mAh dan sel aktif sepenuhnya berasal dari ESP32.
    function applyBalanceFromBackend(msg) {
      const cell1 = toFiniteNumber(msg.cell1_mah);
      const cell2 = toFiniteNumber(msg.cell2_mah);
      const state = toFiniteNumber(msg.state);
      if (cell1 !== null) bmsState.cell1_balancing_mAh = cell1;
      if (cell2 !== null) bmsState.cell2_balancing_mAh = cell2;
      if (state !== null) bmsState.balance_stat = state;
      updateCellBalancingCard();
    }

    // Kompatibilitas pemanggil lama: mengubah CB tidak mengintegrasikan mAh tanpa timestamp MCU baru.
    function updateCellBalancingUI(balanceActive) {
      const bit = normalizeAlarmBit(balanceActive);
      if (bit !== null) {
        batteryRuntime.op.hasValue = true;
        batteryRuntime.op.ok = true;
        batteryRuntime.op.cb = bit;
        markCbStatusValid(bit);
        bmsState.cbActive = bit === 1;
        if (bit === 0) {
          bmsState.balance_stat = 0;
        }
      }
      updateCellBalancingCard();
    }

    function getCellBalancingTotals() {
      return {
        cell1_mAh: Number(bmsState.cell1_balancing_mAh) || 0,
        cell2_mAh: Number(bmsState.cell2_balancing_mAh) || 0,
        active: batteryRuntime.op.hasValue && batteryRuntime.op.ok &&
          !batteryRuntime.cbStatusStale && batteryRuntime.op.cb === 1,
        estimatedCell: bmsState.balance_stat === 1 ? 1 : (bmsState.balance_stat === 2 ? 2 : null),
        source: 'esp32'
      };
    }

    function resolveBatteryState() {
      const s = batteryRuntime;
      if (s.op.hasValue && s.op.pf === 1) return 'Failure';

      if (s.op.hasValue && s.op.ss === 1) return 'Protect';

      if (s.op.hasValue && s.op.pchgFet === 1) return 'Precharge';
      if (!s.currentHasValue) return 'Unknown';
      if (s.currentMa > I_THRESH_MA) return 'Charge';
      if (s.currentMa < -I_THRESH_MA) return 'Discharge';
      return 'Idle';
    }

    function updateSocBatteryStateUI() {
      const stateLabel = resolveBatteryState();
      batteryRuntime.batteryState = stateLabel;
      bmsState.frontendBatteryState = stateLabel;
      const label = document.getElementById('socModeState');
      if (!label) return;
      const stateClasses = {
        Failure: 'font-bold text-red-400',
        Protect: 'font-bold text-amber-300',
        Precharge: 'font-bold text-cyan-300',
        Charge: 'font-bold text-emerald-300',
        Discharge: 'font-bold text-purple-200',
        Idle: 'font-bold text-amber-300',
        Unknown: 'font-bold text-slate-400'
      };
      label.textContent = stateLabel;
      label.className = stateClasses[stateLabel] || stateClasses.Unknown;
      label.setAttribute('aria-label', `Estimated battery state: ${stateLabel}`);
    }

    function updateCurrentFromTelemetry(currentOk, currentMa) {
      batteryRuntime.currentOk = Boolean(currentOk);
      if (!batteryRuntime.currentOk) return;
      const value = toFiniteNumber(currentMa);
      if (value === null) return;
      batteryRuntime.currentMa = value;
      batteryRuntime.currentHasValue = true;
      bmsState.current = value; // Gauge dashboard memakai mA.
      bmsState.isCharging = value > I_THRESH_MA;
    }

    function syncSamplingIntervalFromBackend(samplingMs) {
      const parsed = toFiniteNumber(samplingMs);
      if (parsed !== null && parsed > 0) BACKEND_CONFIG.p1IntervalMs = Math.round(parsed);
    }

    function handleOperationStatusTelemetry(msg) {
      if (!msg || typeof msg !== 'object') return false;
      const readOk = msg.ok === true && msg.has_value === true;
      if (!readOk) {
        // Pertahankan bit terakhir yang valid. Nilai raw/bit nol dari paket gagal bukan data CB OFF.
        // Hentikan integrasi pada sampel ini agar fallback wall clock tidak menghitung saat status gagal.
        batteryRuntime.op.ok = false;
        bmsState.balance_stat = 0;
        updateCellBalancingCard();
        return true;
      }

      setOperationStatus(msg);
      return true;
    }

    function handleTypedTelemetryMessage(msg) {
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return false;

      if (msg.type === 'status') {
        syncSamplingIntervalFromBackend(msg.sampling_ms);
        updateCommIndicator(true, 'WS ESP32 OK');
        return true;
      } else if (msg.type === 'op_status') {
        handleOperationStatusTelemetry(msg);
      } else if (msg.type === 'balance') {
        applyBalanceFromBackend(msg);
        return true;
      } else if (msg.type === 'soc_history') {
        applySocHistoryFromBackend(msg);
        updateCommIndicator(true, 'WS ESP32 OK');
        return true;
      } else if (msg.type === 'cell_history') {
        applyCellHistoryFromBackend(msg);
        updateCommIndicator(true, 'WS ESP32 OK');
        return true;
      } else if (msg.type === 'p1') {
        if (msg.voltage_ok) {
          const voltageMv = toFiniteNumber(msg.voltage_mv);
          if (voltageMv !== null) bmsState.voltage = voltageMv;
        }
        updateCurrentFromTelemetry(msg.current_ok, msg.current_ma);
        syncCircleBeatPower();
      } else if (msg.type === 'sample') {
        syncSamplingIntervalFromBackend(msg.sampling_ms);
        let hasNewSoc = false;
        let hasNewCells = false;

        if (msg.p1_valid) {
          if (msg.voltage_ok) {
            const voltageMv = toFiniteNumber(msg.voltage_mv);
            if (voltageMv !== null) bmsState.voltage = voltageMv;
          }
          updateCurrentFromTelemetry(msg.current_ok, msg.current_ma);
          syncCircleBeatPower();
        }

        if (msg.p5_valid && msg.fcc_ok) {
          const fcc = toFiniteNumber(msg.fcc);
          if (fcc !== null) bmsState.fullChargeCapacity = fcc;
        }

        if (msg.p2_valid) {
          if (msg.remain_cap_ok) {
            const remainCap = toFiniteNumber(msg.remain_cap);
            if (remainCap !== null) bmsState.remainingCapacity = remainCap;
          }
          applySocRate(msg.soc_rate_ok, msg.soc_rate);

          if (msg.temp_ok) {
            const tempRaw = toFiniteNumber(msg.temp_01k);
            if (tempRaw !== null) bmsState.tempRaw = tempRaw;
          }

          // CB dari sample hanya dipercaya bila backend secara eksplisit menyatakan cb_ok.
          // Backend revisi saat ini mengandalkan op_status; field cb tanpa cb_ok diabaikan.
          if (msg.cb_ok === true && msg.cb !== undefined) {
            const cbBit = normalizeAlarmBit(msg.cb);
            if (cbBit !== null) {
              batteryRuntime.op.hasValue = true;
              batteryRuntime.op.ok = true;
              batteryRuntime.op.cb = cbBit;
              markCbStatusValid(cbBit);
              bmsState.cbActive = cbBit === 1;
              if (cbBit === 0) {
                bmsState.balance_stat = 0;
              }
            }
          }

          hasNewCells = Boolean(
            (msg.cell1_ok && toCellMillivolts(msg.cell1_mv) !== null) ||
            (msg.cell2_ok && toCellMillivolts(msg.cell2_mv) !== null)
          );
          applyCellVoltagesFromSample(msg);
        }

        if (msg.p3_valid) {
          if (msg.rsoc_ok) {
            const rsoc = toFiniteNumber(msg.rsoc);
            if (rsoc !== null) {
              bmsState.soc = rsoc;
              hasNewSoc = true;
            }
          }
          if (msg.time_ok) {
            const tMin = toFiniteNumber(msg.time_min);
            if (tMin !== null && tMin >= 0 && tMin < 65535) {
              if (Number(msg.time_mode) === 1) {
                bmsState.avgTimeToFull = tMin;
                bmsState.avgTimeToEmpty = null;
              } else {
                bmsState.avgTimeToFull = null;
                bmsState.avgTimeToEmpty = tMin;
              }
            } else {
              bmsState.avgTimeToFull = null;
              bmsState.avgTimeToEmpty = null;
            }
          }
          if (msg.avg_current_ok) {
            const avgCur = toFiniteNumber(msg.avg_current_ma);
            if (avgCur !== null) bmsState.averageCurrent = avgCur;
          }
        }

        if (msg.p4_valid) {
          if (msg.charging_voltage_ok) {
            const chgVoltMv = toFiniteNumber(msg.charging_voltage_mv);
            bmsState.recommendedCharging.voltage = chgVoltMv !== null ? chgVoltMv / 1000 : null;
          }
          if (msg.charging_current_ok) {
            const chgCurMa = toFiniteNumber(msg.charging_current);
            bmsState.recommendedCharging.current = chgCurMa !== null ? chgCurMa / 1000 : null;
          }
          const recV = toFiniteNumber(bmsState.recommendedCharging.voltage);
          const recA = toFiniteNumber(bmsState.recommendedCharging.current);
          bmsState.recommendedCharging.power = (recV !== null && recA !== null) ? (recV * recA) : null;
        }

        if (msg.p5_valid) {
          if (msg.soh_ok) {
            const sohVal = toFiniteNumber(msg.soh);
            if (sohVal !== null) updateStateOfHealthUI(sohVal);
          }
          if (msg.cycle_count_ok) {
            const cycles = toFiniteNumber(msg.cycle_count);
            if (cycles !== null) bmsState.cycleCount = cycles;
          }
          if (msg.max_error_ok) {
            const maxErr = toFiniteNumber(msg.max_error);
            if (maxErr !== null) bmsState.maxError = maxErr;
          }
        }

        if (hasNewSoc || hasNewCells) {
          pushChartHistoryPoint(
            null,
            toFiniteNumber(bmsState.soc),
            toFiniteNumber(bmsState.cellVoltage1),
            toFiniteNumber(bmsState.cellVoltage2),
            { soc: hasNewSoc, cells: hasNewCells }
          );
        }
      } else if (msg.type === 'safety_protection') {
        handleProtectionResponse('ss', msg);
        updateCommIndicator(true, 'WS ESP32 OK');
        return true;
      } else if (msg.type === 'pf_protection') {
        handleProtectionResponse('pf', msg);
        updateCommIndicator(true, 'WS ESP32 OK');
        return true;
      } else if (msg.type === 'lifetime') {

        if (msg.ok === true) {
          setDiagnosticData(msg);
        } else {
          console.warn('Lifetime data gagal:', msg.reason || 'unknown', msg.err);
        }
        return true;
      } else if (msg.type === 'ack') {
        console.info('WS ack:', msg.cmd, msg.state || 'ok');
        return true;
      } else if (msg.type === 'error') {
        console.warn('WS error dari backend:', msg.message || msg);
        return true;
      } else {
        return false;
      }

      updateSocBatteryStateUI();
      updateCommIndicator(true, 'WS ESP32 OK');
      updateUI();
      return true;
    }

    function updateChargingRecommendationCard() {
      const hw = GAUGE_SCALE.chargingHardwareMax;
      const sw = bmsState.recommendedCharging || {};
      const v = toFiniteNumber(sw.voltage);
      const c = toFiniteNumber(sw.current);
      const p = toFiniteNumber(sw.power);

      document.getElementById('recVoltage').textContent = v !== null ? `${v.toFixed(1)}V` : '--V';
      document.getElementById('recCurrent').textContent = c !== null ? `${c.toFixed(1)}A` : '--A';
      document.getElementById('recPower').textContent = p !== null ? `${Math.round(p)}W` : '--W';

      const setRing = (id, value, maximum, circumference) => {
        const ratio = value !== null && maximum > 0 ? Math.max(0, Math.min(value / maximum, 1)) : 0;
        const progress = (ratio * circumference).toFixed(1);
        document.getElementById(id).setAttribute('stroke-dasharray', `${progress} ${circumference}`);
      };

      setRing('voltage-ring', v, hw.voltageV, 226);
      setRing('current-ring', c, hw.currentA, 302);
      setRing('power-ring', p, hw.powerW, 377);
    }

    // =====================================================================
    // CHART.JS (DPR TERBATAS MAX 2 & TANPA ANIMASI BERAT SAAT UPDATE LIVE)
    // =====================================================================
    const CHART_DPR = Math.min(window.devicePixelRatio || 1, 2);

    // History chart disinkronkan dari RAM ESP32 (soc_history & cell_history) saat WS connect.
    const initialLabels = [];
    const initialSocData = [];
    const initialCell1Data = [];
    const initialCell2Data = [];

    // Grid & riwayat grafik. slots = markers x perMarker (titik penanda + titik di antaranya).
    const CHART_HISTORY_CONFIG = Object.freeze({
      // SOC: 6 penanda @20 menit, 5 data di antaranya = 36 data (1 data tiap 3 mnt 20 dtk)
      soc:  Object.freeze({ markerMs: 20 * 60 * 1000, perMarker: 6, slots: 36 }),
      // Voltase sel: 6 penanda @5 menit, 6 data di antaranya = 42 data (1 data tiap ~43 dtk)
      cell: Object.freeze({ markerMs: 5 * 60 * 1000, perMarker: 7, slots: 42 }),
      storagePrefix: 'bq4050_chart_history_v3'
    });
    const chartStepMs = (cfg) => cfg.markerMs / cfg.perMarker;

    function formatSocMarkerTime(timestamp) {
      const date = new Date(timestamp);
      return `${String(date.getHours()).padStart(2, '0')}.${String(date.getMinutes()).padStart(2, '0')}`;
    }

    function formatCellMarkerTime(timestamp) {
      return String(new Date(timestamp).getMinutes()).padStart(2, '0');
    }

    // Data mulai di garis grid kedua, mengisi ke kanan, lalu bergulir setelah penuh.
    // 11 kolom: 1 kolom awal + 5 jarak penanda x 2 kotak (6 penanda, terakhir di tepi kanan).
    const chartSpan = (cfg) => 5 * cfg.perMarker;
    function markerXAxis(cfg, formatter) {
      return {
        type: 'linear',
        min: -cfg.perMarker / 2,
        max: chartSpan(cfg),
        afterBuildTicks: (scale) => {
          scale.ticks = Array.from({ length: GRID_COLUMNS + 1 }, (_, i) => ({ value: (i - 1) * (cfg.perMarker / 2) }));
        },
        grid: { color: 'rgba(255, 255, 255, 0.04)' },
        ticks: {
          autoSkip: false,
          maxRotation: 0,
          minRotation: 0,
          color: '#64748b',
          font: { size: 9, family: 'JetBrains Mono', style: 'normal' },
          callback(value, index) {
            const start = this.chart.$startTime;
            // Penanda di garis ke-2, ke-4, ... sampai tepi kanan.
            if (index % 2 !== 1 || !start) return '';
            return formatter(start + (value / cfg.perMarker) * cfg.markerMs);
          }
        }
      };
    }

    function chartPointTitle(cfg) {
      return (items) => (items.length
        ? formatSocMarkerTime(items[0].chart.$startTime + items[0].parsed.x * chartStepMs(cfg))
        : '');
    }

    const GRID_COLUMNS = 11;
    const GRID_ROWS = 5;

    function gridYAxis(extra) {
      return {
        ...extra,
        grid: { color: 'rgba(255, 255, 255, 0.04)' },
        afterBuildTicks: (scale) => {
          const step = (scale.max - scale.min) / GRID_ROWS;
          scale.ticks = Array.from({ length: GRID_ROWS + 1 }, (_, i) => ({ value: scale.min + i * step }));
        },
        ticks: {
          autoSkip: false,
          color: '#64748b',
          font: { size: 9, family: 'JetBrains Mono', style: 'normal' },
          callback: (value) => String(Math.round(value))
        }
      };
    }

    // Rentang Y voltase: sel terendah - 100 mV sampai sel tertinggi + 50 mV (data di grafik).
    const CELL_Y_MARGIN_MIN_MV = 100;
    const CELL_Y_MARGIN_MAX_MV = 50;
    function applyCellVoltageRange(chart, rows) {
      const values = rows.flatMap((row) => [row.c1, row.c2]).filter((v) => Number.isFinite(v) && v > 0);
      const y = chart.options.scales.y;
      y.min = values.length ? Math.min(...values) - CELL_Y_MARGIN_MIN_MV : undefined;
      y.max = values.length ? Math.max(...values) + CELL_Y_MARGIN_MAX_MV : undefined;
    }

    // Grid kotak: tinggi grafik mengikuti lebar kolom (11 kolom x 5 baris).
    const squareGridPlugin = {
      id: 'squareGrid',
      afterRender(chart) {
        const area = chart.chartArea;
        if (!area) return;
        const cell = (area.right - area.left) / GRID_COLUMNS;
        const wanted = Math.round(cell * GRID_ROWS + chart.height - (area.bottom - area.top));
        const box = chart.canvas.parentNode;
        if (Math.abs(box.clientHeight - wanted) > 1) box.style.height = `${wanted}px`;
      }
    };

    const socGlowPlugin = {
      id: 'socGlowPlugin',
      beforeDatasetDraw(chart, args) {
        if (args.index !== 0) return;
        const ctx = chart.ctx;
        ctx.save();
        ctx.shadowColor = 'rgba(174, 92, 255, 0.42)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      },
      afterDatasetDraw(chart, args) {
        if (args.index !== 0) return;
        chart.ctx.restore();
      }
    };

    const ctxSoc = document.getElementById('chartSocCurve').getContext('2d');
    const chartSoc = new Chart(ctxSoc, {
      type: 'line',
      data: {
        labels: initialLabels,
        datasets: [{
          label: 'State of Charge (%)',
          data: initialSocData,
          borderColor: (context) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) return '#9146b8';
            const lineGradient = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
            lineGradient.addColorStop(0, '#8742b2');
            lineGradient.addColorStop(1, '#a04fc0');
            return lineGradient;
          },
          borderWidth: 4,
          borderCapStyle: 'round',
          borderJoinStyle: 'round',
          tension: 0.45,
          fill: false,
          pointRadius: 0,
          pointHitRadius: 8,
          pointHoverRadius: 0,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: CHART_DPR,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            backgroundColor: '#0f1325',
            titleColor: '#f43f5e',
            bodyColor: '#fff',
            borderColor: 'rgba(236, 72, 153, 0.4)',
            borderWidth: 1,
            callbacks: {
              title: chartPointTitle(CHART_HISTORY_CONFIG.soc),
              label: (ctx) => `SOC: ${ctx.parsed.y}%`
            }
          }
        },
        scales: {
          x: markerXAxis(CHART_HISTORY_CONFIG.soc, formatSocMarkerTime),
          y: gridYAxis({ min: 0, max: 100 })
        }
      },
      plugins: [socGlowPlugin, squareGridPlugin]
    });

    const glassEffectPlugin = {
      id: 'glassEffectPlugin',
      beforeDatasetsDraw(chart) {
        const ctx = chart.ctx;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
      },
      afterDatasetsDraw(chart) {
        chart.ctx.restore();
      }
    };

    const ctxCells = document.getElementById('chartCellVoltages').getContext('2d');
    const chartCells = new Chart(ctxCells, {
      type: 'line',
      data: {
        labels: [...initialLabels],
        datasets: [
          {
            label: 'Cell 1 Voltage',
            data: initialCell1Data,
            borderWidth: 0,
            fill: true,
            tension: 0.5,
            pointRadius: 0,
          pointHitRadius: 8,
            pointHoverRadius: 0,
            backgroundColor: (context) => {
              const chart = context.chart;
              const { ctx, chartArea } = chart;
              if (!chartArea) return null;
              const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
              gradient.addColorStop(0,    'rgba(238, 66, 255, 1)');
              gradient.addColorStop(0.25, 'rgba(238, 66, 255, 0.85)');
              gradient.addColorStop(0.6,  'rgba(238, 66, 255, 0.4)');
              gradient.addColorStop(0.9,  'rgba(238, 66, 255, 0.1)');
              gradient.addColorStop(1,    'rgba(238, 66, 255, 0)');
              return gradient;
            }
          },
          {
            label: 'Cell 2 Voltage',
            data: initialCell2Data,
            borderWidth: 0,
            fill: true,
            tension: 0.5,
            pointRadius: 0,
          pointHitRadius: 8,
            pointHoverRadius: 0,
            backgroundColor: (context) => {
              const chart = context.chart;
              const { ctx, chartArea } = chart;
              if (!chartArea) return null;
              const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
              gradient.addColorStop(0,    'rgba(22, 219, 255, 1)');
              gradient.addColorStop(0.25, 'rgba(22, 219, 255, 0.85)');
              gradient.addColorStop(0.6,  'rgba(22, 219, 255, 0.4)');
              gradient.addColorStop(0.9,  'rgba(22, 219, 255, 0.1)');
              gradient.addColorStop(1,    'rgba(22, 219, 255, 0)');
              return gradient;
            }
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: CHART_DPR,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f1325',
            borderColor: 'rgba(255, 255, 255, 0.1)',
            borderWidth: 1,
            titleColor: '#e2e8f0',
            bodyColor: '#cbd5e1',
            callbacks: {
              title: chartPointTitle(CHART_HISTORY_CONFIG.cell),
              label: (ctx) => `${ctx.dataset.label}: ${ctx.raw.y} mV`
            }
          }
        },
        scales: {
          x: markerXAxis(CHART_HISTORY_CONFIG.cell, formatCellMarkerTime),
          y: gridYAxis({ suggestedMin: 3950, suggestedMax: 4200 })
        }
      },
      plugins: [glassEffectPlugin, squareGridPlugin]
    });

    // =====================================================================
    // CHART HISTORY: mode live disinkronkan dari RAM ESP32 saat WS connect
    // (paket soc_history & cell_history berbasis age_ms), lalu data susulan
    // masuk per slot dari paket "sample". Mode mock tetap memakai seed lokal.
    // =====================================================================
    let chartSocHistory = [];
    let chartCellHistory = [];

    function seedMockChartHistory(cfg, series) {
      const now = Date.now();
      const length = series[Object.keys(series)[0]].length;
      return Array.from({ length: cfg.slots }, (_, i) => {
        const row = { t: now - (cfg.slots - 1 - i) * chartStepMs(cfg) };
        Object.entries(series).forEach(([key, values]) => { row[key] = values[i % length]; });
        return row;
      });
    }

    // Rekonstruksi slot & timestamp lokal dari array umur relatif (age_ms) kiriman ESP32.
    function rebuildChartRowsFromAgeMs(cfg, rawPoints, mapValues) {
      if (!Array.isArray(rawPoints) || !rawPoints.length) return [];

      const step = chartStepMs(cfg);
      const receivedAt = Date.now();
      const nowSlot = Math.floor(receivedAt / step);
      const safePhase = Math.min(step - 10, Math.max(10, receivedAt - nowSlot * step));

      const parsed = [];
      for (const item of rawPoints) {
        if (!Array.isArray(item) || item.length < 2) continue;
        const ageMs = toFiniteNumber(item[0]);
        if (ageMs === null || ageMs < 0) continue;
        const values = mapValues(item);
        if (!values) continue;
        parsed.push({ ageMs, values });
      }
      if (!parsed.length) return [];

      // Urutkan dari paling lama (ageMs terbesar) ke paling baru (ageMs terkecil).
      parsed.sort((a, b) => b.ageMs - a.ageMs);

      const newestAgeMs = parsed[parsed.length - 1].ageMs;
      // Kurangi 5 ms sebelum floor agar jitter pembulatan ±1 ms pada slot sel tidak loncat 1 slot.
      const newestBehind = Math.max(0, Math.floor((newestAgeMs - 5) / step));
      const latestSlot = nowSlot - newestBehind;

      const bySlot = new Map();
      for (const entry of parsed) {
        const deltaSlots = Math.round((entry.ageMs - newestAgeMs) / step);
        if (deltaSlots < 0 || deltaSlots >= cfg.slots) continue;
        const slot = latestSlot - deltaSlots;
        if (nowSlot - slot >= cfg.slots) continue;
        bySlot.set(slot, { t: slot * step + safePhase, ...entry.values });
      }

      return Array.from(bySlot.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, row]) => row)
        .slice(-cfg.slots);
    }

    function applySocHistoryFromBackend(msg) {
      if (BACKEND_CONFIG.useMockData) return;
      chartSocHistory = rebuildChartRowsFromAgeMs(
        CHART_HISTORY_CONFIG.soc,
        msg && msg.points,
        (item) => {
          const soc = toFiniteNumber(item[1]);
          if (soc === null) return null;
          return { soc: Math.max(0, Math.min(100, soc)) };
        }
      );
      renderChart(chartSoc, chartSocHistory, CHART_HISTORY_CONFIG.soc, ['soc']);
      updateSocMinMaxDisplay();
    }

    function applyCellHistoryFromBackend(msg) {
      if (BACKEND_CONFIG.useMockData) return;
      chartCellHistory = rebuildChartRowsFromAgeMs(
        CHART_HISTORY_CONFIG.cell,
        msg && msg.points,
        (item) => {
          const c1 = toCellMillivolts(item[1]);
          const c2 = toCellMillivolts(item[2]);
          if (c1 === null && c2 === null) return null;
          return { c1, c2 };
        }
      );
      renderChart(chartCells, chartCellHistory, CHART_HISTORY_CONFIG.cell, ['c1', 'c2']);
    }

    // Satu slot waktu = satu data. Di slot yang sama nilainya diperbarui; slot baru menambah data
    // dan membuang yang paling lama.
    function upsertChartRow(rows, cfg, now, values) {
      const step = chartStepMs(cfg);
      const slotOf = (t) => Math.floor(t / step);
      const slot = slotOf(now);
      while (rows.length && slotOf(rows[rows.length - 1].t) > slot) rows.pop(); // jam perangkat dimundurkan
      const last = rows[rows.length - 1];
      if (last && slotOf(last.t) === slot) {
        if (Object.keys(values).every((key) => last[key] === values[key])) return false;
        Object.assign(last, values);
      } else {
        rows.push({ t: now, ...values });
        while (rows.length && (rows.length > cfg.slots || slot - slotOf(rows[0].t) >= cfg.slots)) rows.shift();
      }
      return true;
    }

    // Susun data ke posisi slot. Slot tanpa data dibiarkan kosong.
    function renderChart(chart, rows, cfg, valueKeys) {
      const step = chartStepMs(cfg);
      const slotOf = (t) => Math.floor(t / step);
      const last = rows[rows.length - 1];
      const visible = last ? rows.filter((row) => slotOf(last.t) - slotOf(row.t) <= chartSpan(cfg)) : [];
      const startSlot = visible.length ? slotOf(visible[0].t) : 0;
      // Kolom awal (kiri data pertama) diisi dari sumbu Y, sehingga x dimulai dari angka negatif.
      const firstX = -Math.ceil(cfg.perMarker / 2);
      const used = visible.length
        ? rows.filter((row) => slotOf(row.t) - startSlot >= firstX) : [];
      const series = valueKeys.map(() => Array.from(
        { length: chartSpan(cfg) - firstX + 1 }, (_, i) => ({ x: firstX + i, y: null })));
      used.forEach((row) => {
        const i = slotOf(row.t) - startSlot - firstX;
        valueKeys.forEach((key, k) => {
          if (series[k][i]) series[k][i].y = Number.isFinite(row[key]) ? row[key] : null;
        });
      });
      // Belum ada data lama: teruskan nilai pertama ke kiri (hanya tampilan, tidak disimpan).
      series.forEach((data) => {
        for (let i = -firstX - 1; i >= 0; i--) {
          if (data[i].y === null) data[i].y = data[i + 1].y;
        }
      });
      chart.$startTime = visible.length ? visible[0].t : null;
      if (valueKeys.includes('c1')) applyCellVoltageRange(chart, used);
      series.forEach((data, i) => { chart.data.datasets[i].data = data; });
      chart.update('none');
    }

    function renderChartHistories() {
      renderChart(chartSoc, chartSocHistory, CHART_HISTORY_CONFIG.soc, ['soc']);
      renderChart(chartCells, chartCellHistory, CHART_HISTORY_CONFIG.cell, ['c1', 'c2']);
      updateSocMinMaxDisplay();
    }

    function loadChartHistories(useMock) {
      if (!useMock) {
        // Mode live: mulai kosong sampai soc_history & cell_history diterima dari ESP32 saat WS connect.
        chartSocHistory = [];
        chartCellHistory = [];
        return;
      }
      chartSocHistory = seedMockChartHistory(CHART_HISTORY_CONFIG.soc, { soc: MOCK_STATIC_CHART.soc });
      chartCellHistory = seedMockChartHistory(CHART_HISTORY_CONFIG.cell,
        { c1: MOCK_STATIC_CHART.cell1, c2: MOCK_STATIC_CHART.cell2 });
    }

    function updateSocMinMaxDisplay() {
      const socMinEl = document.getElementById('socMin');
      const socMaxEl = document.getElementById('socMax');
      // Min/Max memakai seluruh buffer SOC aktif (maksimal 36 slot), bukan titik interpolasi.
      const vals = chartSocHistory.map((row) => row.soc).filter(Number.isFinite);
      if (!vals.length) {
        if (socMinEl) socMinEl.textContent = '--%';
        if (socMaxEl) socMaxEl.textContent = '--%';
        return;
      }
      if (socMinEl) socMinEl.textContent = `${Math.min(...vals)}%`;
      if (socMaxEl) socMaxEl.textContent = `${Math.max(...vals)}%`;
    }

    function pushChartHistoryPoint(_ignoredBackendTimestamp, socVal, cell1Val, cell2Val, sampleFlags = {}) {
      const now = Date.now();
      const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
      let socChanged = false;
      let cellChanged = false;

      const socNum = num(socVal);
      if (sampleFlags.soc === true && socNum !== null) {
        const values = { soc: Math.max(0, Math.min(100, socNum)) };
        if (upsertChartRow(chartSocHistory, CHART_HISTORY_CONFIG.soc, now, values)) {
          socChanged = true;
        }
      }

      const c1 = num(cell1Val);
      const c2 = num(cell2Val);
      if (sampleFlags.cells === true && (c1 !== null || c2 !== null)) {
        if (upsertChartRow(chartCellHistory, CHART_HISTORY_CONFIG.cell, now, { c1, c2 })) {
          cellChanged = true;
        }
      }

      if (socChanged) {
        renderChart(chartSoc, chartSocHistory, CHART_HISTORY_CONFIG.soc, ['soc']);
        updateSocMinMaxDisplay();
      }
      if (cellChanged) {
        renderChart(chartCells, chartCellHistory, CHART_HISTORY_CONFIG.cell, ['c1', 'c2']);
      }
    }

    function resetChartsForMode(useMock) {
      loadChartHistories(Boolean(useMock));
      renderChartHistories();
    }

    // =====================================================================
    // TICK BAR REMAINING CAPACITY & SOH (DENGAN MEMOIZATION)
    // =====================================================================
    const REMAIN_CAPACITY_TICK_COUNT = 36;
    const REMAIN_CAPACITY_GRADIENT = [
      { pos: 0.00, color: [92, 68, 195] },
      { pos: 0.45, color: [148, 52, 215] },
      { pos: 0.78, color: [204, 42, 126] },
      { pos: 1.00, color: [236, 82, 118] }
    ];
    const SOH_GRADIENT = [
      { pos: 0.00, color: [48, 86, 190] },
      { pos: 0.45, color: [20, 184, 218] },
      { pos: 0.78, color: [32, 208, 168] },
      { pos: 1.00, color: [58, 162, 248] }
    ];
    let lastRemainTickKey = '';
    let lastSohTickKey = '';

    function getTickGradientColor(gradient, position) {
      for (let i = 0; i < gradient.length - 1; i++) {
        const start = gradient[i];
        const end = gradient[i + 1];
        if (position >= start.pos && position <= end.pos) {
          const t = (position - start.pos) / (end.pos - start.pos);
          return start.color.map((value, index) =>
            Math.round(value + (end.color[index] - value) * t)
          );
        }
      }
      return gradient[gradient.length - 1].color;
    }

    function ensureTickElements(tickBar) {
      if (tickBar.childElementCount === REMAIN_CAPACITY_TICK_COUNT) return;
      const frag = document.createDocumentFragment();
      for (let i = 0; i < REMAIN_CAPACITY_TICK_COUNT; i++) {
        const tick = document.createElement('span');
        tick.className = 'remain-capacity-tick';
        frag.appendChild(tick);
      }
      tickBar.replaceChildren(frag);
    }

    function updateRemainingCapacityUI() {
      const tickBar = document.getElementById('remainCapacityTickBar');
      const capacityText = document.getElementById('remainCapacityText');
      if (!tickBar || !capacityText) return;

      ensureTickElements(tickBar);

      const remaining = toFiniteNumber(bmsState.remainingCapacity);
      const fcc = toFiniteNumber(bmsState.fullChargeCapacity);
      const valid = remaining !== null && remaining >= 0 && fcc !== null && fcc > 0;
      const renderKey = valid ? `${Math.round(remaining)}/${Math.round(fcc)}` : 'invalid';
      if (renderKey === lastRemainTickKey) return;
      lastRemainTickKey = renderKey;

      if (!valid) {
        capacityText.textContent = '-- / -- mAh';
        for (const tick of tickBar.children) {
          tick.style.backgroundColor = 'rgba(255, 255, 255, .14)';
          tick.style.boxShadow = 'none';
        }
        tickBar.setAttribute('aria-valuenow', '0');
        return;
      }

      capacityText.textContent = `${Math.round(remaining).toLocaleString('id-ID')} / ${Math.round(fcc).toLocaleString('id-ID')} mAh`;
      const ratio = Math.max(0, Math.min(1, remaining / fcc));
      const activeTicks = Math.min(REMAIN_CAPACITY_TICK_COUNT,
        Math.max(0, Math.round(ratio * REMAIN_CAPACITY_TICK_COUNT)));

      const children = tickBar.children;
      for (let index = 0; index < children.length; index++) {
        const tick = children[index];
        if (index < activeTicks) {
          const position = REMAIN_CAPACITY_TICK_COUNT > 1
            ? index / (REMAIN_CAPACITY_TICK_COUNT - 1) : 0;
          const [r, g, b] = getTickGradientColor(REMAIN_CAPACITY_GRADIENT, position);
          tick.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
          tick.style.boxShadow = `0 0 5px rgba(${r}, ${g}, ${b}, .42)`;
        } else {
          tick.style.backgroundColor = 'rgba(255, 255, 255, .14)';
          tick.style.boxShadow = 'none';
        }
      }

      tickBar.setAttribute('aria-valuenow', String(Math.round(ratio * GAUGE_SCALE.percentageMax)));
      tickBar.setAttribute('aria-valuetext', `${Math.round(remaining)} of ${Math.round(fcc)} mAh`);
    }

    function updateStateOfHealthUI(sohValue) {
      if (arguments.length > 0) {
        const parsed = toFiniteNumber(sohValue);
        bmsState.soh = parsed !== null
          ? Math.max(0, Math.min(GAUGE_SCALE.percentageMax, parsed))
          : null;
      }

      const tickBar = document.getElementById('sohTickBar');
      const sohText = document.getElementById('sohText');
      if (!tickBar || !sohText) return;

      ensureTickElements(tickBar);

      const sohRaw = toFiniteNumber(bmsState.soh);
      const valid = sohRaw !== null;
      const renderKey = valid ? String(Math.round(sohRaw)) : 'invalid';
      if (renderKey === lastSohTickKey) return;
      lastSohTickKey = renderKey;

      if (!valid) {
        sohText.textContent = '--%';
        for (const tick of tickBar.children) {
          tick.style.backgroundColor = 'rgba(255, 255, 255, .14)';
          tick.style.boxShadow = 'none';
        }
        tickBar.setAttribute('aria-valuenow', '0');
        tickBar.setAttribute('aria-valuetext', 'Unavailable');
        return;
      }

      const clampedSoh = Math.max(0, Math.min(GAUGE_SCALE.percentageMax, sohRaw));
      sohText.textContent = `${Math.round(clampedSoh)}%`;
      const ratio = clampedSoh / GAUGE_SCALE.percentageMax;
      const activeTicks = Math.min(REMAIN_CAPACITY_TICK_COUNT,
        Math.max(0, Math.round(ratio * REMAIN_CAPACITY_TICK_COUNT)));

      const children = tickBar.children;
      for (let index = 0; index < children.length; index++) {
        const tick = children[index];
        if (index < activeTicks) {
          const position = REMAIN_CAPACITY_TICK_COUNT > 1
            ? index / (REMAIN_CAPACITY_TICK_COUNT - 1) : 0;
          const [r, g, b] = getTickGradientColor(SOH_GRADIENT, position);
          tick.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
          tick.style.boxShadow = `0 0 5px rgba(${r}, ${g}, ${b}, .42)`;
        } else {
          tick.style.backgroundColor = 'rgba(255, 255, 255, .14)';
          tick.style.boxShadow = 'none';
        }
      }

      tickBar.setAttribute('aria-valuenow', String(Math.round(clampedSoh)));
      tickBar.setAttribute('aria-valuetext', `${Math.round(clampedSoh)} percent`);
    }

    // =====================================================================
    // PERFORMANCE GAUGES & UI RENDER
    // =====================================================================
    function updateCurrentGaugeUI() {
      const isAverage = Boolean(bmsState.currentGaugeShowsAverage);
      const reading = toFiniteNumber(isAverage ? bmsState.averageCurrent : bmsState.current);
      const valueEl = document.getElementById('gauge2Val');
      const labelEl = document.getElementById('gauge2Label');
      const unitEl = document.getElementById('gauge2Unit');
      const ringEl = document.getElementById('gauge2Circle');
      const toggleEl = document.getElementById('currentGaugeToggle');

      if (valueEl) {
        valueEl.textContent = reading !== null ? String(Math.abs(Math.round(reading))) : '--';
      }
      if (labelEl) labelEl.textContent = isAverage ? 'AVG CURRENT' : 'CURRENT';
      if (unitEl) unitEl.textContent = 'mA';
      if (ringEl) {
        const progress = reading !== null
          ? Math.max(0, Math.min(100, Math.abs(reading) / GAUGE_SCALE.currentMaxMa * 100))
          : 0;
        ringEl.setAttribute('stroke-dasharray', `${progress.toFixed(1)}, 100`);
      }
      if (toggleEl) {
        toggleEl.setAttribute('aria-pressed', String(isAverage));
        toggleEl.setAttribute(
          'aria-label',
          `${isAverage ? 'Average Current' : 'Current'}: ${valueEl ? valueEl.textContent : '--'} mA. Ketuk untuk beralih ke ${isAverage ? 'Current' : 'Average Current'}.`
        );
        toggleEl.title = `Ketuk untuk menampilkan ${isAverage ? 'Current' : 'Average Current'}`;
      }
    }

    const currentGaugeToggle = document.getElementById('currentGaugeToggle');
    if (currentGaugeToggle) {
      currentGaugeToggle.addEventListener('click', () => {
        bmsState.currentGaugeShowsAverage = !bmsState.currentGaugeShowsAverage;
        updateCurrentGaugeUI();
      });
    }

    // Lingkaran WATT: default bulat, diketuk menampilkan 2 angka desimal.
    function updatePowerGaugeUI() {
      const showDecimal = Boolean(bmsState.powerGaugeShowsDecimal);
      const voltageMv = toFiniteNumber(bmsState.voltage);
      const currentMa = toFiniteNumber(bmsState.current);
      const power = voltageMv !== null && currentMa !== null
        ? Math.abs(voltageMv * currentMa) / 1000000
        : null;
      const text = power === null ? '--'
        : (showDecimal ? power.toFixed(2) : String(Math.round(power)));

      const valueEl = document.getElementById('gauge3Val');
      if (valueEl) {
        valueEl.textContent = text;
        // Kecilkan font agar angka desimal tetap muat di dalam lingkaran.
        const isLong = text.length > 5;
        const isMedium = showDecimal && !isLong;
        valueEl.classList.toggle('text-2xl', !showDecimal);
        valueEl.classList.toggle('sm:text-3xl', !showDecimal);
        valueEl.classList.toggle('text-xl', isMedium);
        valueEl.classList.toggle('sm:text-2xl', isMedium);
        valueEl.classList.toggle('text-lg', isLong);
        valueEl.classList.toggle('sm:text-xl', isLong);
      }
      const unitEl = document.getElementById('gauge3Unit');
      if (unitEl) unitEl.textContent = 'W';
      setGaugeRingProgress('gauge3Circle', power !== null ? power : 0, GAUGE_SCALE.powerMaxW);

      const toggleEl = document.getElementById('powerGaugeToggle');
      if (toggleEl) {
        const action = showDecimal ? 'menyembunyikan desimal' : 'menampilkan 2 angka desimal';
        toggleEl.setAttribute('aria-pressed', String(showDecimal));
        toggleEl.setAttribute('aria-label', `Watt: ${text} W. Ketuk untuk ${action}.`);
        toggleEl.title = `Ketuk untuk ${action}`;
      }
    }

    const powerGaugeToggle = document.getElementById('powerGaugeToggle');
    if (powerGaugeToggle) {
      powerGaugeToggle.addEventListener('click', () => {
        bmsState.powerGaugeShowsDecimal = !bmsState.powerGaugeShowsDecimal;
        updatePowerGaugeUI();
      });
    }

    function gaugeProgress(value, maximum) {
      const numericValue = toFiniteNumber(value);
      const numericMaximum = toFiniteNumber(maximum);
      if (numericValue === null || numericMaximum === null || numericMaximum <= 0) return 0;
      return Math.max(0, Math.min(100, (numericValue / numericMaximum) * 100));
    }

    function setGaugeRingProgress(elementId, value, maximum) {
      const ring = document.getElementById(elementId);
      if (!ring) return;
      const progress = gaugeProgress(value, maximum);
      ring.setAttribute('stroke-dasharray', `${progress.toFixed(1)}, 100`);
    }

    function updatePerformanceGaugeUI(tempCelsius) {
      const voltageMv = toFiniteNumber(bmsState.voltage);
      const currentMa = toFiniteNumber(bmsState.current);
      const voltageValue = document.getElementById('gauge1Val');
      const voltageUnit = document.getElementById('gauge1Unit');
      if (voltageMv !== null) {
        if (voltageValue) voltageValue.textContent = String(Math.round(voltageMv));
        setGaugeRingProgress('gauge1Circle', voltageMv, GAUGE_SCALE.voltageMaxMv);
      } else if (voltageValue) {
        voltageValue.textContent = '--';
        setGaugeRingProgress('gauge1Circle', 0, GAUGE_SCALE.voltageMaxMv);
      }
      if (voltageUnit) voltageUnit.textContent = 'mV';

      updatePowerGaugeUI();

      const dutyValue = toFiniteNumber(bmsState.dutyCycle);
      const dutyValueEl = document.getElementById('gauge4Val');
      if (dutyValueEl) dutyValueEl.textContent = dutyValue !== null ? String(Math.round(dutyValue)) : '--';
      setGaugeRingProgress('gauge4Circle', dutyValue !== null ? dutyValue : 0, GAUGE_SCALE.percentageMax);

      const tempFill = document.getElementById('tempThermoFill');
      if (tempFill) {
        const tempNum = toFiniteNumber(tempCelsius);
        const temperatureProgress = tempNum !== null
          ? Math.max(3, gaugeProgress(Math.max(0, tempNum), GAUGE_SCALE.temperatureMaxC))
          : 0;
        tempFill.style.height = `${temperatureProgress}%`;
      }
    }

    function updateCommIndicator(isOk, text) {
      const statusEl = document.getElementById('commStatusText');
      const squareEl = document.getElementById('diagnosticLiveSquare');
      const pollEl = document.getElementById('commPollText');
      const streamEl = document.getElementById('diagnosticStreamLabel');

      if (statusEl) {
        statusEl.textContent = text;
        statusEl.classList.toggle('ok', isOk);
        statusEl.classList.toggle('err', !isOk);
      }
      if (squareEl) {
        squareEl.classList.toggle('is-alert', !isOk);
      }
      if (pollEl) {
        pollEl.textContent = BACKEND_CONFIG.useMockData
          ? 'MOCK'
          : `${Number(BACKEND_CONFIG.p1IntervalMs || 500).toLocaleString('en-US')} ms WS`;
      }
      if (streamEl) {
        streamEl.textContent = BACKEND_CONFIG.useMockData
          ? 'STATIC MOCK MODE'
          : (isOk ? 'DIAGNOSTIC STREAM ACTIVE' : 'WAITING FOR ESP32 TELEMETRY');
      }
    }

    // Laju SOC per menit diukur di ESP32 (soc_rate, %/menit); frontend hanya menampilkan.
    function applySocRate(rateOk, rate) {
      const value = rateOk ? toFiniteNumber(rate) : null;
      if (value === null) {
        bmsState.socDelta = '--';
        return;
      }
      const delta = Math.round(value * 10) / 10;
      bmsState.socDelta = delta > 0 ? `▲ +${delta.toFixed(1)}%/m`
        : (delta < 0 ? `▼ ${delta.toFixed(1)}%/m` : '0.0%/m');
    }

    function renderSocDelta() {
      const el = document.getElementById('socDelta');
      const text = bmsState.socDelta || '--';
      el.textContent = text;
      el.classList.toggle('text-emerald-400', text.startsWith('▲'));
      el.classList.toggle('text-red-400', text.startsWith('▼'));
      el.classList.toggle('text-slate-400', !text.startsWith('▲') && !text.startsWith('▼'));
    }
    
    function updateSocBatteryIcon(socVal) {
      const fillEl = document.getElementById('socBatteryFill');
      if (!fillEl) return;

      const MAX_FILL_WIDTH = 152; // Sesuai lebar area isi di SVG (x=40 sampai x=192)
      const clampedSoc = socVal !== null ? Math.max(0, Math.min(100, socVal)) : 0;
      const fillWidth = (clampedSoc / 100) * MAX_FILL_WIDTH;
      fillEl.setAttribute('width', fillWidth.toFixed(1));
    }
    
    // Di bawah 25 jam: jam & menit. Mulai 25 jam: hari, jam, menit.
    function formatDuration(totalMinutes) {
      const minutes = totalMinutes % 60;
      const totalHours = Math.floor(totalMinutes / 60);
      if (totalHours < 25) return `${totalHours}h ${minutes}m`;
      return `${Math.floor(totalHours / 24)}d ${totalHours % 24}h ${minutes}m`;
    }

    function updateUI() {
      renderMosfetCards();

      const socVal = toFiniteNumber(bmsState.soc);
      document.getElementById('socValueDisplay').textContent = socVal !== null ? `${Math.round(socVal)}%` : '--%';
      updateSocBatteryIcon(socVal);
      renderSocDelta();

      const maxErrorVal = toFiniteNumber(bmsState.maxError);
      document.getElementById('socMaxError').textContent = maxErrorVal !== null ? `${maxErrorVal}%` : '--';

      updateChargingRecommendationCard();
      updateCellBalancingCard();
      updateCurrentGaugeUI();

      const socTimeEstimate = document.getElementById('socTimeEstimate');
      const socTimeLabel = document.getElementById('socTimeLabel');
      const socModeState = document.getElementById('socModeState');
      const ttf = toFiniteNumber(bmsState.avgTimeToFull);
      const tte = toFiniteNumber(bmsState.avgTimeToEmpty);
      const isTimeToFull = ttf !== null && ttf >= 0;
      const remainingMinutes = isTimeToFull ? ttf : tte;
      updateSocBatteryStateUI();

      socTimeLabel.textContent = isTimeToFull ? 'TIME TO FULL' : 'TIME TO EMPTY';
      socTimeLabel.className = isTimeToFull
        ? 'text-[9px] font-bold tracking-wider uppercase block text-emerald-300'
        : 'text-[9px] font-bold tracking-wider uppercase block text-purple-200';
      if (remainingMinutes !== null && remainingMinutes >= 0) {
        const totalMinutes = Math.round(remainingMinutes);
        socTimeEstimate.textContent = formatDuration(totalMinutes);
      } else {
        socTimeEstimate.textContent = '--';
      }

      updateRemainingCapacityUI();
      updateStateOfHealthUI();

      const tempRawVal = toFiniteNumber(bmsState.tempRaw);
      const tempC = tempRawVal !== null ? (tempRawVal * 0.1) - 273.15 : null;
      document.getElementById('tempCelsiusVal').textContent = tempC !== null ? `${tempC.toFixed(1)} °C` : '-- °C';
      updatePerformanceGaugeUI(tempC);

      const c1 = toFiniteNumber(bmsState.cellVoltage1);
      const c2 = toFiniteNumber(bmsState.cellVoltage2);
      document.getElementById('cell1Val').textContent = c1 !== null ? `${Math.round(c1)} mV` : '-- mV';
      document.getElementById('cell2Val').textContent = c2 !== null ? `${Math.round(c2)} mV` : '-- mV';
      document.getElementById('cellDelta').textContent = (c1 !== null && c2 !== null)
        ? `${Math.abs(Math.round(c1 - c2))} mV`
        : '-- mV';

      renderAlarmHexUI();
      renderDiagnosticTable();

      const cyclesVal = toFiniteNumber(bmsState.cycleCount);
      document.getElementById('lifecycleCycleCountVal').textContent = cyclesVal !== null
        ? Math.round(cyclesVal).toLocaleString()
        : '--';

      updateSocMinMaxDisplay();
    }

    // =====================================================================
    // ALARM HEXAGON UI & DIAGNOSTIC TABLE
    // =====================================================================
    function toFiniteNumber(value) {
      if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
      const num = Number(value);
      return Number.isFinite(num) ? num : null;
    }

    function normalizeAlarmBit(value) {
      if (typeof value === 'boolean') return value ? 1 : 0;
      if (typeof value === 'number' && Number.isFinite(value)) return value !== 0 ? 1 : 0;
      if (typeof value !== 'string') return null;
      const normalized = value.trim().toLowerCase();
      if (['1', 'true', 'alert', 'active', 'on', 'fault', 'failure', 'protected', 'yes'].includes(normalized)) return 1;
      if (['0', 'false', 'normal', 'clear', 'off', 'ok', 'safe', 'stable', 'no'].includes(normalized)) return 0;
      return null;
    }

    function formatDiagnosticInt(value, unit) {
      const num = toFiniteNumber(value);
      if (num === null) return `-- ${unit}`;
      return `${Math.round(num).toLocaleString('en-US')} ${unit}`;
    }

    function formatDiagnosticTemp(value) {
      const num = toFiniteNumber(value);
      if (num === null) return '-- °C';
      return `${num.toFixed(1)} °C`;
    }

    // =====================================================================
    // PROTECTION BANNER (SS & PF): MAILBOX, COOLDOWN 5S, PAGING & SCORE
    // =====================================================================
    const PROTECTION_COOLDOWN_MS = 5000;

    const PROTECTION_PAGE_GROUPS = Object.freeze({
      ss: [
        { title: 'VOLTAGE',  keys: ['CUV', 'CUVC', 'COV', 'CHGV'] },
        { title: 'CURRENT',  keys: ['OCC1', 'OCC2', 'OCD1', 'OCD2', 'OC', 'CHGC', 'PCHGC', 'OVC'] },
        { title: 'SHORT/LD', keys: ['AOLD', 'AOLDL', 'ASCC', 'ASCCL', 'ASCD', 'ASCDL', 'SCD', 'SCC', 'OCDL'] },
        { title: 'TEMP',     keys: ['OTC', 'OTD', 'OTF', 'UTC', 'UTD'] },
        { title: 'SYSTEM',   keys: ['PTO', 'PTOS', 'CTO', 'CTOS', 'HWD'] }
      ],
      pf: [
        { title: 'VOLTAGE',  keys: ['SUV', 'SOV', 'SOVP', 'VIMR', 'VIMA', 'OPNCELL'] },
        { title: 'CURRENT',  keys: ['SOCC', 'SOCD', 'SCD', 'SCC', 'OC'] },
        { title: 'TEMP',     keys: ['SOT', 'SOTF', 'TS1', 'TS2', 'TS3', 'TS4'] },
        { title: 'FET/FUSE', keys: ['CFETF', 'DFETF', 'FUSE', '2LVL', 'PTC', 'CB', 'QIM'] },
        { title: 'HW/MEM',   keys: ['AFER', 'AFEC', 'IFC', 'DFW', 'DFR'] }
      ]
    });

    const PROTECTION_META = Object.freeze({
      ss: {
        cmd: 'get_safety_protection',
        placeholder: 'CHECK',
        alertReg: 'SafetyAlert',
        statusReg: 'SafetyStatus',
        totalKey: 'safety_bits_total',
        safeKey: 'safety_bits_safe',
        activeKey: 'safety_bits_active',
        scoreKey: 'ss_score',
        hexId: 'safetyStatusHex',
        bannerId: 'safetyStatusBanner',
        wattWrapId: 'safetyStatusWattWrap',
        scoreId: 'safetyStatusScore',
        summaryId: 'safetyStatusSummary',
        pagerId: 'safetyStatusPager',
        pageNumId: 'safetyStatusPageNum',
        listId: 'safetyStatusBannerList'
      },
      pf: {
        cmd: 'get_pf_protection',
        placeholder: 'SCAN',
        alertReg: 'PFAlert',
        statusReg: 'PFStatus',
        totalKey: 'pf_bits_total',
        safeKey: 'pf_bits_safe',
        activeKey: 'pf_bits_active',
        scoreKey: 'pf_score',
        hexId: 'pfStatusHex',
        bannerId: 'pfStatusBanner',
        wattWrapId: 'pfStatusWattWrap',
        scoreId: 'pfStatusScore',
        summaryId: 'pfStatusSummary',
        pagerId: 'pfStatusPager',
        pageNumId: 'pfStatusPageNum',
        listId: 'pfStatusBannerList'
      }
    });

    function createProtectionChannelState() {
      return {
        hasLoaded: false,
        loading: false,
        errorText: '',
        lastRequestAt: 0,
        score: null,
        total: null,
        safe: null,
        active: null,
        pages: [],
        pageIndex: 0
      };
    }

    const protectionState = {
      ss: createProtectionChannelState(),
      pf: createProtectionChannelState()
    };

    function formatProtectionScore(value) {
      const num = toFiniteNumber(value);
      if (num === null) return null;
      const clamped = Math.max(0, Math.min(100, num));
      const rounded = Math.round(clamped * 10) / 10;
      return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    }

    function buildProtectionPages(targetKey, alertBits, statusBits) {
      const aObj = alertBits && typeof alertBits === 'object' ? alertBits : {};
      const sObj = statusBits && typeof statusBits === 'object' ? statusBits : {};
      const groups = PROTECTION_PAGE_GROUPS[targetKey] || [];
      const usedAlert = new Set();
      const usedStatus = new Set();

      const aEntries = Object.entries(aObj);
      const sEntries = Object.entries(sObj);
      const pages = [];

      groups.forEach((group) => {
        const keySet = new Set(group.keys);
        const alertItems = [];
        const statusItems = [];

        aEntries.forEach(([k, v]) => {
          if (keySet.has(k.toUpperCase())) {
            usedAlert.add(k);
            alertItems.push([k, Number(v) ? 1 : 0]);
          }
        });
        sEntries.forEach(([k, v]) => {
          if (keySet.has(k.toUpperCase())) {
            usedStatus.add(k);
            statusItems.push([k, Number(v) ? 1 : 0]);
          }
        });

        if (alertItems.length || statusItems.length) {
          pages.push({ title: group.title, alertItems, statusItems });
        }
      });

      // Fallback agar bit tambahan dari backend tetap tampil walau tidak ada di daftar grup.
      const otherAlert = aEntries
        .filter(([k]) => !usedAlert.has(k))
        .map(([k, v]) => [k, Number(v) ? 1 : 0]);
      const otherStatus = sEntries
        .filter(([k]) => !usedStatus.has(k))
        .map(([k, v]) => [k, Number(v) ? 1 : 0]);
      if (otherAlert.length || otherStatus.length) {
        pages.push({ title: 'OTHER', alertItems: otherAlert, statusItems: otherStatus });
      }

      return pages;
    }

    function renderProtectionScoreHex(targetKey) {
      const meta = PROTECTION_META[targetKey];
      const state = protectionState[targetKey];
      const scoreEl = document.getElementById(meta.scoreId);
      const wrapEl = document.getElementById(meta.wattWrapId);
      if (!scoreEl) return;

      const formattedScore = state.hasLoaded ? formatProtectionScore(state.score) : null;
      const showPlaceholder = formattedScore === null;

      scoreEl.textContent = showPlaceholder ? meta.placeholder : formattedScore;
      if (wrapEl) wrapEl.classList.toggle('is-placeholder', showPlaceholder);
    }

    function renderProtectionBanner(targetKey) {
      const meta = PROTECTION_META[targetKey];
      const state = protectionState[targetKey];
      const summaryEl = document.getElementById(meta.summaryId);
      const pagerEl = document.getElementById(meta.pagerId);
      const pageNumEl = document.getElementById(meta.pageNumId);
      const listEl = document.getElementById(meta.listId);
      if (!summaryEl || !pagerEl || !pageNumEl || !listEl) return;

      // Belum ada data sukses: tampilkan loading / error sementara.
      if (!state.hasLoaded) {
        summaryEl.replaceChildren();
        pagerEl.hidden = true;
        const msg = document.createElement('div');
        msg.className = state.errorText ? 'hex-banner-state is-err' : 'hex-banner-state';
        msg.textContent = state.loading ? 'SCANNING...' : (state.errorText || 'TAP HEX');
        listEl.replaceChildren(msg);
        return;
      }

      // Ringkasan total / safe / active
      const summaryFrag = document.createDocumentFragment();
      const rowSafe = document.createElement('div');
      rowSafe.className = 'hex-banner-row';
      rowSafe.innerHTML = `<span class="hex-banner-label">SAFE</span><span class="hex-banner-val">${state.safe ?? '--'}/${state.total ?? '--'}</span>`;

      const rowAct = document.createElement('div');
      rowAct.className = (state.active || 0) > 0 ? 'hex-banner-row is-active' : 'hex-banner-row';
      rowAct.innerHTML = `<span class="hex-banner-label">ACTIVE</span><span class="hex-banner-val">${state.active ?? 0}</span>`;
      summaryFrag.append(rowSafe, rowAct);
      summaryEl.replaceChildren(summaryFrag);

      const totalPages = state.pages.length;
      if (!totalPages) {
        pagerEl.hidden = true;
        const empty = document.createElement('div');
        empty.className = 'hex-banner-state';
        empty.textContent = 'NO DATA';
        listEl.replaceChildren(empty);
        return;
      }

      if (state.pageIndex >= totalPages) state.pageIndex = 0;
      const page = state.pages[state.pageIndex];

      pagerEl.hidden = false;
      pageNumEl.textContent = `${state.pageIndex + 1}/${totalPages}`;
      pagerEl.querySelectorAll('.hex-banner-nav').forEach((btn) => {
        btn.disabled = totalPages <= 1;
      });

      const frag = document.createDocumentFragment();

      const catEl = document.createElement('div');
      catEl.className = 'hex-banner-cat';
      catEl.textContent = page.title;
      frag.appendChild(catEl);

      const appendSection = (subtitle, items) => {
        if (!items.length) return;
        const subEl = document.createElement('div');
        subEl.className = 'hex-banner-subtitle';
        subEl.textContent = subtitle;
        frag.appendChild(subEl);

        items.forEach(([label, val]) => {
          const row = document.createElement('div');
          row.className = val ? 'hex-banner-row is-active' : 'hex-banner-row';

          const kEl = document.createElement('span');
          kEl.className = 'hex-banner-label';
          kEl.textContent = `${label}:`;

          const vEl = document.createElement('span');
          vEl.className = 'hex-banner-val';
          vEl.textContent = String(val);

          row.append(kEl, vEl);
          frag.appendChild(row);
        });
      };

      appendSection('ALERT', page.alertItems);
      appendSection('STATUS', page.statusItems);

      listEl.replaceChildren(frag);
    }

    function handleProtectionResponse(targetKey, msg) {
      const meta = PROTECTION_META[targetKey];
      const state = protectionState[targetKey];
      if (!meta || !state || !msg || typeof msg !== 'object') return;

      state.loading = false;
      if (msg.ok !== true && msg.status !== 'success') {
      state.errorText = 'READ ERR';
      renderProtectionBanner(targetKey);
      return;
      }

const prefix = targetKey === 'ss' ? 'safety' : 'pf';
const regs = msg.registers || {};
const alertBits = msg[`${prefix}_alert`] || regs[meta.alertReg]?.bits;
const statusBits = msg[`${prefix}_status`] || regs[meta.statusReg]?.bits;

      state.total = toFiniteNumber(msg[meta.totalKey]);
      state.safe = toFiniteNumber(msg[meta.safeKey]);
      state.active = toFiniteNumber(msg[meta.activeKey]);
      state.score = toFiniteNumber(msg[meta.scoreKey]);
      state.pages = buildProtectionPages(targetKey, alertBits, statusBits);
      if (state.pageIndex >= state.pages.length) state.pageIndex = 0;
      state.errorText = '';
      state.hasLoaded = true;

      renderAlarmHexUI();
      renderProtectionBanner(targetKey);
    }

    function requestProtectionData(targetKey) {
      const meta = PROTECTION_META[targetKey];
      const state = protectionState[targetKey];
      if (!meta || !state) return false;

      const now = Date.now();
      if (state.lastRequestAt > 0 && (now - state.lastRequestAt) < PROTECTION_COOLDOWN_MS) {
        return false; // Masih dalam cooldown 5 detik
      }

      // Dukungan simulasi saat BACKEND_CONFIG.useMockData = true
      if (BACKEND_CONFIG.useMockData) {
        state.lastRequestAt = now;
        const mockPayload = targetKey === 'ss'
          ? {
              type: 'safety_protection',
              status: 'success',
              registers: {
                SafetyAlert: { address: '0x50', raw: '0x00000000', bits: { CUV: 0, COV: 0, OCC1: 0, OCC2: 0, OCD1: 0, OCD2: 0, SCD: 0, OTC: 0, OTD: 0, UTC: 0, UTD: 0 } },
                SafetyStatus: { address: '0x51', raw: '0x00000000', bits: { CUV: 0, COV: 0, OCC1: 0, OCC2: 0, OCD1: 0, OCD2: 0, SCD: 0, OTC: 0, OTD: 0, UTC: 0, UTD: 0 } }
              },
              safety_bits_total: 47,
              safety_bits_safe: 47,
              safety_bits_active: 0,
              ss_score: 100.00
            }
          : {
              type: 'pf_protection',
              status: 'success',
              registers: {
                PFAlert: { address: '0x52', raw: '0x00000000', bits: { SUV: 0, SOV: 0, SOCC: 0, SOCD: 0, SOT: 0, SOVP: 0 } },
                PFStatus: { address: '0x53', raw: '0x00000000', bits: { SUV: 0, SOV: 0, SOCC: 0, SOCD: 0, SOT: 0, SOVP: 0 } }
              },
              pf_bits_total: 41,
              pf_bits_safe: 41,
              pf_bits_active: 0,
              pf_score: 100.00
            };
        handleProtectionResponse(targetKey, mockPayload);
        return true;
      }

      if (!wsInstance || wsInstance.readyState !== WebSocket.OPEN) {
        if (!state.hasLoaded) {
          state.errorText = 'WS OFFLINE';
          renderProtectionBanner(targetKey);
        }
        return false;
      }

      try {
        wsInstance.send(JSON.stringify({ cmd: meta.cmd }));
        state.lastRequestAt = now;
        state.loading = true;
        state.errorText = '';
        if (!state.hasLoaded) renderProtectionBanner(targetKey);
        return true;
      } catch (err) {
        console.warn(`Gagal kirim ${meta.cmd}:`, err);
        if (!state.hasLoaded) {
          state.errorText = 'SEND ERR';
          renderProtectionBanner(targetKey);
        }
        return false;
      }
    }

    function bindProtectionHexUI(targetKey) {
      const meta = PROTECTION_META[targetKey];
      const hexEl = document.getElementById(meta.hexId);
      const bannerEl = document.getElementById(meta.bannerId);
      if (!hexEl || !bannerEl) return;

      const toggleBanner = () => {
        const nextOpen = !bannerEl.classList.contains('is-open');
        bannerEl.classList.toggle('is-open', nextOpen);
        bannerEl.setAttribute('aria-hidden', String(!nextOpen));
        hexEl.setAttribute('aria-expanded', String(nextOpen));
        if (nextOpen) {
          requestProtectionData(targetKey);
        }
      };

      hexEl.addEventListener('click', toggleBanner);
      hexEl.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        toggleBanner();
      });

      const pagerEl = document.getElementById(meta.pagerId);
      if (pagerEl) {
        pagerEl.addEventListener('click', (event) => {
          const btn = event.target.closest('.hex-banner-nav');
          if (!btn) return;
          event.stopPropagation();
          const state = protectionState[targetKey];
          const totalPages = state.pages.length;
          if (totalPages <= 1) return;
          const dir = Number(btn.dataset.dir) || 0;
          state.pageIndex = (state.pageIndex + dir + totalPages) % totalPages;
          renderProtectionBanner(targetKey);
        });
      }
    }

    function renderAlarmHexUI() {
      const ssBit = bmsState.alarm.ss === 1 ? 1 : 0;
      const pfBit = bmsState.alarm.pf === 1 ? 1 : 0;

      // Safety Status (Blue Hex) - skor TIDAK ditimpa oleh op_status
      const ssItem = document.getElementById('alarmItemSS');
      const ssWrap = document.getElementById('alarmWrapSS');
      const ssHex = document.getElementById('safetyStatusHex');
      const ssText = document.getElementById('safetyStatusText');

      const ssIsAlert = ssBit === 1;
      const ssLabel = ssIsAlert ? 'PROTECTED' : 'STABLE';
      const ssDisplay = protectionState.ss.hasLoaded
        ? (formatProtectionScore(protectionState.ss.score) || 'CHECK')
        : 'CHECK';

      if (ssItem) ssItem.classList.toggle('is-alert', ssIsAlert);
      if (ssWrap) ssWrap.classList.toggle('is-alert', ssIsAlert);
      if (ssHex) {
        ssHex.classList.toggle('is-alert', ssIsAlert);
        ssHex.setAttribute('aria-label', `Safety Status: ${ssDisplay}, ${ssLabel}`);
      }
      if (ssText) ssText.textContent = ssLabel;
      renderProtectionScoreHex('ss');

      // Permanent Failure (Purple Hex) - skor TIDAK ditimpa oleh op_status
      const pfItem = document.getElementById('alarmItemPF');
      const pfWrap = document.getElementById('alarmWrapPF');
      const pfHex = document.getElementById('pfStatusHex');
      const pfText = document.getElementById('pfStatusText');

      const pfIsAlert = pfBit === 1;
      const pfLabel = pfIsAlert ? 'FAILURE' : 'SAFE';
      const pfDisplay = protectionState.pf.hasLoaded
        ? (formatProtectionScore(protectionState.pf.score) || 'SCAN')
        : 'SCAN';

      if (pfItem) pfItem.classList.toggle('is-alert', pfIsAlert);
      if (pfWrap) pfWrap.classList.toggle('is-alert', pfIsAlert);
      if (pfHex) {
        pfHex.classList.toggle('is-alert', pfIsAlert);
        pfHex.setAttribute('aria-label', `Permanent Failure: ${pfDisplay}, ${pfLabel}`);
      }
      if (pfText) pfText.textContent = pfLabel;
      renderProtectionScoreHex('pf');
    }

    bindProtectionHexUI('ss');
    bindProtectionHexUI('pf');
    renderProtectionBanner('ss');
    renderProtectionBanner('pf');


    function renderDiagnosticTable() {
      const d = bmsState.diagnostic;
      const v = bmsState.diagnosticCellView;

      const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
      };

      setText('tblMaxChgMa', formatDiagnosticInt(d.maxChgMa, 'mA'));
      setText('tblMaxDhgMa', formatDiagnosticInt(d.maxDhgMa, 'mA'));
      setText('tblMaxTempCell', formatDiagnosticTemp(d.maxTempCell));
      setText('tblMinTempCell', formatDiagnosticTemp(d.minTempCell));

      const cell1IsMin = v.cell1 === 'min';
      setText('tblCell1', formatDiagnosticInt(cell1IsMin ? d.cell1Min : d.cell1Max, 'mV'));
      setText('tblCell1LabelText', cell1IsMin ? 'CELL 1 MIN' : 'CELL 1 MAX');

      const cell2IsMin = v.cell2 === 'min';
      setText('tblCell2', formatDiagnosticInt(cell2IsMin ? d.cell2Min : d.cell2Max, 'mV'));
      setText('tblCell2LabelText', cell2IsMin ? 'CELL 2 MIN' : 'CELL 2 MAX');

      setText('tblDeltaCellMax', formatDiagnosticInt(d.deltaCellMax, 'mV'));

      const rowCell1 = document.querySelector('[data-toggle-cell="1"]');
      if (rowCell1) {
        rowCell1.setAttribute('aria-label',
          `Cell 1 ${cell1IsMin ? 'Min' : 'Max'}. Klik untuk beralih ke ${cell1IsMin ? 'Max' : 'Min'}.`);
      }
      const rowCell2 = document.querySelector('[data-toggle-cell="2"]');
      if (rowCell2) {
        rowCell2.setAttribute('aria-label',
          `Cell 2 ${cell2IsMin ? 'Min' : 'Max'}. Klik untuk beralih ke ${cell2IsMin ? 'Max' : 'Min'}.`);
      }
    }

    const alarmFieldAliases = {
      ss: ['ss', 'SS', 'safetyAlert', 'safety_alert', 'safetyStatus', 'safety_status'],
      pf: ['pf', 'PF', 'pfAlert', 'pf_alert', 'permanentFailure', 'permanent_failure']
    };

    function setAlarmStatus(values) {
      if (!values || typeof values !== 'object') return;
      const payload = values.alarm && typeof values.alarm === 'object' ? values.alarm : values;
      Object.entries(alarmFieldAliases).forEach(([stateKey, aliases]) => {
        const field = aliases.find(alias => Object.prototype.hasOwnProperty.call(payload, alias));
        if (!field) return;
        const bit = normalizeAlarmBit(payload[field]);
        if (bit !== null) bmsState.alarm[stateKey] = bit;
      });
      renderAlarmHexUI();
    }

    function getAlarmStatus() {
      return { ss: bmsState.alarm.ss, pf: bmsState.alarm.pf };
    }

    const diagnosticFieldAliases = {
      maxChgMa: ['max_charge_ma', 'maxChgMa', 'max_chg_ma', 'maxChgCurrent', 'max_chg_current'],
      maxDhgMa: ['max_discharge_ma', 'maxDhgMa', 'max_dhg_ma', 'maxDhgCurrent', 'max_dhg_current'],
      maxTempCell: ['temp_cell_max_c', 'maxTempCell', 'max_temp_cell', 'maxTemp', 'max_temp'],
      minTempCell: ['temp_cell_min_c', 'minTempCell', 'min_temp_cell', 'minTemp', 'min_temp'],
      cell1Max: ['cell1_max_mv', 'cell1Max', 'cell1_max', 'cell1MaxMv'],
      cell1Min: ['cell1_min_mv', 'cell1Min', 'cell1_min', 'cell1MinMv'],
      cell2Max: ['cell2_max_mv', 'cell2Max', 'cell2_max', 'cell2MaxMv'],
      cell2Min: ['cell2_min_mv', 'cell2Min', 'cell2_min', 'cell2MinMv'],
      deltaCellMax: ['max_delta_cell_mv', 'deltaCellMax', 'delta_cell_max', 'maxDeltaCell']
    };

    function setDiagnosticData(values) {
      if (!values || typeof values !== 'object') return;
      const payload = values.diagnostic && typeof values.diagnostic === 'object' ? values.diagnostic : values;
      Object.entries(diagnosticFieldAliases).forEach(([stateKey, aliases]) => {
        const field = aliases.find(alias => Object.prototype.hasOwnProperty.call(payload, alias));
        if (!field) return;
        const raw = payload[field];
        if (raw === null) {
          bmsState.diagnostic[stateKey] = null;
          return;
        }
        const parsed = toFiniteNumber(raw);
        if (parsed !== null) bmsState.diagnostic[stateKey] = parsed;
      });
      renderDiagnosticTable();
    }

    function getDiagnosticData() {
      return {
        ...bmsState.diagnostic,
        cell1View: bmsState.diagnosticCellView.cell1,
        cell2View: bmsState.diagnosticCellView.cell2
      };
    }

    const diagnosticList = document.getElementById('diagnosticList');
    if (diagnosticList) {
      const diagnosticRows = Array.from(diagnosticList.querySelectorAll('.diagnostic-row'));

      const setDiagnosticSelection = (selectedRow) => {
        const alreadySelected = selectedRow.classList.contains('is-selected');
        diagnosticRows.forEach((row) => {
          const isSelected = row === selectedRow && !alreadySelected;
          row.classList.toggle('is-selected', isSelected);
          row.setAttribute('aria-pressed', String(isSelected));
        });
      };

      const handleDiagnosticActivate = (row) => {
        setDiagnosticSelection(row);
        const cellKey = row.dataset.toggleCell;
        if (cellKey === '1') {
          bmsState.diagnosticCellView.cell1 =
            bmsState.diagnosticCellView.cell1 === 'max' ? 'min' : 'max';
          renderDiagnosticTable();
        } else if (cellKey === '2') {
          bmsState.diagnosticCellView.cell2 =
            bmsState.diagnosticCellView.cell2 === 'max' ? 'min' : 'max';
          renderDiagnosticTable();
        }
      };

      diagnosticList.addEventListener('click', (event) => {
        const row = event.target.closest('.diagnostic-row');
        if (row && diagnosticList.contains(row)) handleDiagnosticActivate(row);
      });

      diagnosticList.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const row = event.target.closest('.diagnostic-row');
        if (!row || !diagnosticList.contains(row)) return;
        event.preventDefault();
        handleDiagnosticActivate(row);
      });
    }

    // =====================================================================
    // PUBLIC API & TRANSPORT TELEMETRY ESP32 (WEBSOCKET / NATIVE BRIDGE)
    // =====================================================================
    let wsInstance = null;
    let wsReconnectTimerId = null;

    // Lifetime block dibaca sesuai permintaan pengguna saat mencapai bawah halaman.
    // Protokol command tidak diasumsikan: sediakan handler, payload WebSocket, atau URL khusus.
    let lifetimeRequestTriggered = false;
    let lifetimeRequestPendingWs = false;
    let lifetimeRequestHandler = null;
    let bottomScrollRaf = 0;

    function lifetimeRequestPayloadText() {
      const payload = BACKEND_CONFIG.lifetimeRequestPayload;
      if (payload === null || payload === undefined) return null;
      return typeof payload === 'string' ? payload : JSON.stringify(payload);
    }

    function sendPendingLifetimeRequestOverWs() {
      if (!lifetimeRequestPendingWs || !wsInstance || wsInstance.readyState !== WebSocket.OPEN) return false;
      const payloadText = lifetimeRequestPayloadText();
      if (payloadText === null) return false;
      try {
        wsInstance.send(payloadText);
        lifetimeRequestPendingWs = false;
        console.info('Permintaan lifetime block dikirim melalui WebSocket.');
        return true;
      } catch (error) {
        lifetimeRequestPendingWs = false;
        console.warn('Permintaan lifetime block gagal dikirim:', error);
        return false;
      }
    }

    function requestLifetimeDataOnce() {
      if (BACKEND_CONFIG.useMockData) return false;
      if (lifetimeRequestTriggered) return false;
      lifetimeRequestTriggered = true; // satu kali per pemuatan halaman; refresh mengizinkan request baru.

      try {
        if (typeof lifetimeRequestHandler === 'function') {
          lifetimeRequestHandler();
          return true;
        }
        if (typeof window.requestBmsLifetimeData === 'function') {
          window.requestBmsLifetimeData();
          return true;
        }
        if (window.Android && typeof window.Android.requestLifetimeData === 'function') {
          window.Android.requestLifetimeData();
          return true;
        }

        const payloadText = lifetimeRequestPayloadText();
        if (payloadText !== null && BACKEND_CONFIG.wsUrl) {
          if (wsInstance && wsInstance.readyState === WebSocket.OPEN) {
            wsInstance.send(payloadText);
            console.info('Permintaan lifetime block dikirim melalui WebSocket.');
            return true;
          }
          lifetimeRequestPendingWs = true;
          console.info('Permintaan lifetime block diantrekan menunggu koneksi WebSocket.');
          return true;
        }

        console.warn('Lifetime block belum dikirim: wsUrl / lifetimeRequestPayload atau handler backend belum diisi.');
        return false;
      } catch (error) {
        console.warn('Permintaan lifetime block gagal:', error);
        return false;
      }
    }

    function checkBottomAndRequestLifetime() {
      if (bottomScrollRaf) return;
      const raf = window.requestAnimationFrame || ((callback) => window.setTimeout(callback, 16));
      bottomScrollRaf = raf(() => {
        bottomScrollRaf = 0;
        const doc = document.documentElement;
        const body = document.body;
        const scrollHeight = Math.max(doc.scrollHeight, body ? body.scrollHeight : 0);
        const scrollTop = window.pageYOffset || doc.scrollTop || 0;
        if (scrollTop + window.innerHeight >= scrollHeight - 24) requestLifetimeDataOnce();
      });
    }

    // Hanya dipicu oleh gerakan pengguna, bukan saat halaman baru dimuat (layout belum jadi).
    window.addEventListener('scroll', checkBottomAndRequestLifetime, { passive: true });
    // Layar besar tanpa scrollbar: putaran roda mouse ke bawah dianggap sudah mentok.
    window.addEventListener('wheel', (event) => {
      if (event.deltaY > 0) checkBottomAndRequestLifetime();
    }, { passive: true });

    function applyBmsPayload(data) {
      if (!data || typeof data !== 'object') return;
      if (handleTypedTelemetryMessage(data)) return;

      const operationStatus = data.operationStatus !== undefined ? data.operationStatus :
        (data.OperationStatus !== undefined ? data.OperationStatus :
          (data.operation_status !== undefined ? data.operation_status :
            (data.operationstatus !== undefined ? data.operationstatus :
              (data['Operation Status'] !== undefined ? data['Operation Status'] : data['operation status']))));
      if (operationStatus !== undefined) setOperationStatus(operationStatus);
      if (data.mosfet) setMosfetStatus(data.mosfet);
      else if (operationStatus === undefined) setMosfetStatus(data);

      if (data.alarm) setAlarmStatus(data.alarm);
      else if (operationStatus === undefined) setAlarmStatus(data);

      if (data.diagnostic) setDiagnosticData(data.diagnostic);
      else setDiagnosticData(data);

      // Payload lama juga boleh mengirim CB langsung di root / balancing, tanpa mAh.
      const directCb = data.CB !== undefined ? data.CB :
        (data.cb !== undefined ? data.cb : (data.balancing && data.balancing.CB !== undefined
          ? data.balancing.CB : (data.balancing && data.balancing.cb)));
      const operationStatusHasCb = operationStatus && typeof operationStatus === 'object' &&
        ['cb', 'CB', 'cellBalancing', 'cell_balancing', 'balancingActive'].some(key =>
          Object.prototype.hasOwnProperty.call(operationStatus, key));
      if ((!operationStatus || (typeof operationStatus === 'object' && !operationStatusHasCb)) && directCb !== undefined) {
        const cbFlag = normalizeMosfetFlag(directCb);
        if (cbFlag !== null) {
          bmsState.cbActive = cbFlag;
          batteryRuntime.op.hasValue = true;
          batteryRuntime.op.ok = true;
          batteryRuntime.op.cb = cbFlag ? 1 : 0;
          markCbStatusValid(cbFlag ? 1 : 0);
        }
      }

      if (data.circleBeat) {
        updateCircleBeatUI(data.circleBeat.watt, data.circleBeat.protocol);
      }
      if (data.soh !== undefined) {
        updateStateOfHealthUI(data.soh);
      }

      const rec = data.recommendedCharging || data.chargingRecommendation;
      if (rec && typeof rec === 'object') {
        if (rec.voltage !== undefined) bmsState.recommendedCharging.voltage = toFiniteNumber(rec.voltage);
        if (rec.current !== undefined) bmsState.recommendedCharging.current = toFiniteNumber(rec.current);
        if (rec.power !== undefined) bmsState.recommendedCharging.power = toFiniteNumber(rec.power);
      }

      const directFields = [
        'soc', 'voltage', 'current', 'averageCurrent', 'dutyCycle',
        'cellVoltage1', 'cellVoltage2', 'cycleCount', 'remainingCapacity',
        'fullChargeCapacity', 'tempRaw', 'maxError', 'avgTimeToFull', 'avgTimeToEmpty'
      ];
      directFields.forEach((key) => {
        if (data[key] !== undefined) bmsState[key] = data[key];
      });
      if (data.soc_rate_ok !== undefined) applySocRate(data.soc_rate_ok, data.soc_rate);

      if (data.current !== undefined) {
        const currentValue = toFiniteNumber(data.current);
        if (currentValue !== null) updateCurrentFromTelemetry(data.current_ok !== false, currentValue);
      } else if (data.current_ma !== undefined) {
        updateCurrentFromTelemetry(data.current_ok !== false, data.current_ma);
      }

      // Dukungan opsional jika ESP32 mengirim suhu langsung dalam Celsius (tempC)
      if (data.tempRaw === undefined && data.tempC !== undefined) {
        const tempCNum = toFiniteNumber(data.tempC);
        bmsState.tempRaw = tempCNum !== null ? Math.round((tempCNum + 273.15) * 10) : null;
      }

      // Sinkronisasi status isCharging (eksplisit atau diturunkan dari tanda arus)
      if (typeof data.isCharging === 'boolean') {
        bmsState.isCharging = data.isCharging;
      } else if (data.current !== undefined) {
        const curNum = toFiniteNumber(data.current);
        if (curNum !== null) bmsState.isCharging = curNum > 50;
      }

      if (data.p2_valid) applyCellVoltagesFromSample(data);
      updateCellBalancingCard();
      if (!data.circleBeat) syncCircleBeatPower();
      updateSocBatteryStateUI();

      // Sampel chart hanya diterima untuk field yang benar-benar baru pada payload ini.
      // Timestamp dibuat di frontend ketika payload diterima, bukan dari data.timestamp backend.
      const hasP2CellVoltage = Boolean(
        data.p2_valid &&
        ((data.cell1_ok && toCellMillivolts(data.cell1_mv) !== null) ||
         (data.cell2_ok && toCellMillivolts(data.cell2_mv) !== null))
      );
      const hasNewSocSample = data.soc !== undefined && toFiniteNumber(data.soc) !== null;
      const hasNewCellSample =
        (data.cellVoltage1 !== undefined && toFiniteNumber(data.cellVoltage1) !== null) ||
        (data.cellVoltage2 !== undefined && toFiniteNumber(data.cellVoltage2) !== null) ||
        hasP2CellVoltage;
      if (hasNewSocSample || hasNewCellSample) {
        const nextSoc = toFiniteNumber(data.soc);
        const nextC1 = toFiniteNumber(bmsState.cellVoltage1);
        const nextC2 = toFiniteNumber(bmsState.cellVoltage2);
        pushChartHistoryPoint(null, nextSoc, nextC1, nextC2, {
          soc: hasNewSocSample,
          cells: hasNewCellSample
        });
      }

      updateCommIndicator(true, data.commStatus || 'WS ESP32 OK');
      updateUI();
    }

    function stopTelemetryTransport() {
      if (wsReconnectTimerId !== null) {
        clearTimeout(wsReconnectTimerId);
        wsReconnectTimerId = null;
      }
      if (wsInstance) {
        const closingSocket = wsInstance;
        wsInstance = null;
        try { closingSocket.close(); } catch (_) {}
      }
    }

    function connectWebSocketTelemetry() {
      if (BACKEND_CONFIG.useMockData || BACKEND_CONFIG.useNativeBridgeOnly || !BACKEND_CONFIG.wsUrl) return;
      try {
        const socket = new WebSocket(BACKEND_CONFIG.wsUrl);
        wsInstance = socket;
        let opened = false;
        const connectTimer = setTimeout(() => socket.close(), 4000);
        socket.onopen = () => {
          clearTimeout(connectTimer);
          if (wsInstance !== socket) return;
          opened = true;
          socket.send(JSON.stringify({ type: 'set_profile', profile: 'monitor' }));
          updateCommIndicator(true, 'WS ESP32 OK');
          sendPendingLifetimeRequestOverWs();
        };
        socket.onmessage = (event) => {
          if (wsInstance !== socket) return;
          try {
            const payload = JSON.parse(event.data);
            applyBmsPayload(payload);
          } catch (parseErr) {
            console.error('Format JSON WebSocket tidak valid:', parseErr);
          }
        };
        socket.onerror = () => {
          if (wsInstance !== socket) return;
          updateCommIndicator(false, 'WS ERROR');
        };
        socket.onclose = () => {
          clearTimeout(connectTimer);
          if (wsInstance !== socket) return;
          wsInstance = null;
          ['ss', 'pf'].forEach((key) => {
            const st = protectionState[key];
            if (st.loading) {
              st.loading = false;
              if (!st.hasLoaded) {
                st.errorText = 'WS OFFLINE';
                renderProtectionBanner(key);
              }
            }
          });

          if (!opened) { // gagal tersambung: coba alamat berikutnya
            BACKEND_CONFIG.wsUrl = WS_URLS[(WS_URLS.indexOf(BACKEND_CONFIG.wsUrl) + 1) % WS_URLS.length];
          }
          if (!BACKEND_CONFIG.useMockData && !BACKEND_CONFIG.useNativeBridgeOnly && BACKEND_CONFIG.wsUrl) {
            updateCommIndicator(false, 'WS RECONNECT...');
            wsReconnectTimerId = setTimeout(connectWebSocketTelemetry, 2000);
          }
        };
      } catch (err) {
        updateCommIndicator(false, 'WS FAILED');
      }
    }

    function startTelemetryTransport() {
      stopTelemetryTransport();

      if (BACKEND_CONFIG.useMockData) {
        updateCommIndicator(true, 'MOCK STATIC');
        return;
      }

      if (BACKEND_CONFIG.useNativeBridgeOnly) {
        updateCommIndicator(false, 'NATIVE BRIDGE');
        return;
      }

      if (BACKEND_CONFIG.wsUrl) {
        updateCommIndicator(false, 'CONNECTING WS...');
        connectWebSocketTelemetry();
        return;
      }

      updateCommIndicator(false, 'NO WS ENDPOINT');
    }

    function setMockMode(enabled) {
      BACKEND_CONFIG.useMockData = Boolean(enabled);
      lastRemainTickKey = '';
      lastSohTickKey = '';
      bmsState = createInitialState(BACKEND_CONFIG.useMockData);
      resetBatteryRuntimeForMode();
      resetChartsForMode(BACKEND_CONFIG.useMockData);
      updateCircleBeatUI(bmsState.circleBeatWatt, bmsState.circleBeatProtocol);
      protectionState.ss = createProtectionChannelState();
      protectionState.pf = createProtectionChannelState();
      renderProtectionBanner('ss');
      renderProtectionBanner('pf');
      updateUI();
      startTelemetryTransport();
    }

    // Ekspos API global untuk ESP32 / Android WebView evaluateJavascript(...)
    window.BACKEND_CONFIG = BACKEND_CONFIG;
    window.setMockMode = setMockMode;
    window.applyBmsPayload = applyBmsPayload;
    window.setMosfetStatus = setMosfetStatus;
    window.getMosfetStatus = getMosfetStatus;
    window.setOperationStatus = setOperationStatus;
    window.getCellBalancingTotals = getCellBalancingTotals;
    window.getEstimatedBatteryState = () => batteryRuntime.batteryState;
    window.setLifetimeDataRequestHandler = (handler) => {
      lifetimeRequestHandler = typeof handler === 'function' ? handler : null;
    };
    window.requestLifetimeDataOnce = requestLifetimeDataOnce;
    window.hasRequestedLifetimeData = () => lifetimeRequestTriggered;
    window.getLocalChartHistory = () => ({
      soc: chartSocHistory.map((row) => ({ ...row })),
      cells: chartCellHistory.map((row) => ({ ...row }))
    });
    window.setAlarmStatus = setAlarmStatus;
    window.getAlarmStatus = getAlarmStatus;
    window.setDiagnosticData = setDiagnosticData;
    window.getDiagnosticData = getDiagnosticData;
    window.updateCircleBeatUI = updateCircleBeatUI;
    window.updateCellBalancingUI = updateCellBalancingUI;
    window.updateStateOfHealthUI = updateStateOfHealthUI;
    window.updatePerformanceGaugeUI = updatePerformanceGaugeUI;
    window.renderAlarmHexUI = renderAlarmHexUI;
    window.requestProtectionData = requestProtectionData;
    window.handleProtectionResponse = handleProtectionResponse;

    // Inisialisasi awal; total mAh tampil setelah pesan "balance" dari ESP32 diterima.
    updateCellBalancingCard();
    updateSocBatteryStateUI();
    updateUI();
    updateCircleBeatUI(bmsState.circleBeatWatt, bmsState.circleBeatProtocol);
    startLifecycleCircleAnimation();
    // Muat riwayat tersimpan SEBELUM data baru masuk, agar tidak tertimpa.
    resetChartsForMode(BACKEND_CONFIG.useMockData);
    startTelemetryTransport();

// =====================================================================
// PAGE NAVIGATION — MAIN MONITOR -> CONFIGURATION & DIAGNOSIS
// Tidak mengubah koneksi WebSocket atau permintaan Lifetime Data yang
// sudah berjalan pada blok telemetry di atas.
// =====================================================================
(function initPageNavigation() {
  const button = document.getElementById('openConfigurationButton');
  if (!button) return;

  const NAVIGATION_CONFIG = Object.freeze({
    targetUrl: button.dataset.navigationTarget || './configuration.html',
    bottomThresholdPx: 28,
    revealDelayMs: 2000
  });

  button.href = NAVIGATION_CONFIG.targetUrl;

  let revealTimerId = null;
  let checkFrameId = null;
  let downwardIntent = false;
  let lastScrollY = window.scrollY || window.pageYOffset || 0;
  let lastTouchY = null;

  function getScrollMetrics() {
    const root = document.documentElement;
    const body = document.body;
    const scrollHeight = Math.max(
      root ? root.scrollHeight : 0,
      body ? body.scrollHeight : 0
    );
    const scrollTop = Math.max(
      window.scrollY || 0,
      window.pageYOffset || 0,
      root ? root.scrollTop : 0,
      body ? body.scrollTop : 0
    );
    const maxScrollTop = Math.max(0, scrollHeight - window.innerHeight);
    return {
      scrollTop,
      maxScrollTop,
      hasScrollableContent: maxScrollTop > 4,
      atBottom: maxScrollTop > 4 && scrollTop >= maxScrollTop - NAVIGATION_CONFIG.bottomThresholdPx
    };
  }

  function clearRevealTimer() {
    if (revealTimerId !== null) {
      window.clearTimeout(revealTimerId);
      revealTimerId = null;
    }
  }

  function hideButton() {
    clearRevealTimer();
    button.classList.remove('is-visible');
    button.hidden = true;
  }

  function revealButton() {
    revealTimerId = null;
    const metrics = getScrollMetrics();
    if (!downwardIntent || !metrics.atBottom) return;

    button.hidden = false;
    window.requestAnimationFrame(() => button.classList.add('is-visible'));
  }

  function evaluateNavigationState() {
    checkFrameId = null;
    const metrics = getScrollMetrics();

    if (!metrics.atBottom) {
      downwardIntent = false;
      hideButton();
      return;
    }

    // CTA hanya boleh muncul setelah ada interaksi scroll ke bawah.
    if (!downwardIntent || !button.hidden || revealTimerId !== null) return;

    // Jeda ini sengaja terpisah dari pemanggilan get_lifetime di atas.
    revealTimerId = window.setTimeout(revealButton, NAVIGATION_CONFIG.revealDelayMs);
  }

  function scheduleNavigationCheck() {
    if (checkFrameId !== null) return;
    checkFrameId = window.requestAnimationFrame(evaluateNavigationState);
  }

  function handleScroll() {
    const currentY = window.scrollY || window.pageYOffset || 0;
    if (currentY > lastScrollY + 1) {
      downwardIntent = true;
    } else if (currentY < lastScrollY - 1) {
      downwardIntent = false;
    }
    lastScrollY = currentY;
    scheduleNavigationCheck();
  }

  function handleWheel(event) {
    if (event.deltaY > 1) {
      downwardIntent = true;
      scheduleNavigationCheck();
    } else if (event.deltaY < -1) {
      downwardIntent = false;
      hideButton();
    }
  }

  function handleTouchStart(event) {
    if (event.touches && event.touches.length) {
      lastTouchY = event.touches[0].clientY;
    }
  }

  function handleTouchMove(event) {
    if (!event.touches || !event.touches.length || lastTouchY === null) return;
    const currentTouchY = event.touches[0].clientY;
    const deltaY = currentTouchY - lastTouchY;
    lastTouchY = currentTouchY;

    // Jari bergerak ke atas berarti konten digulir ke bawah.
    if (deltaY < -2) {
      downwardIntent = true;
      scheduleNavigationCheck();
    } else if (deltaY > 2) {
      downwardIntent = false;
      hideButton();
    }
  }

  function handleTouchEnd() {
    lastTouchY = null;
  }

  function handleKeyDown(event) {
    const downKeys = ['ArrowDown', 'PageDown', 'End', ' '];
    const upKeys = ['ArrowUp', 'PageUp', 'Home'];
    if (downKeys.includes(event.key)) {
      downwardIntent = true;
      scheduleNavigationCheck();
    } else if (upKeys.includes(event.key)) {
      downwardIntent = false;
      hideButton();
    }
  }

  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('wheel', handleWheel, { passive: true });
  window.addEventListener('touchstart', handleTouchStart, { passive: true });
  window.addEventListener('touchmove', handleTouchMove, { passive: true });
  window.addEventListener('touchend', handleTouchEnd, { passive: true });
  window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('resize', scheduleNavigationCheck, { passive: true });

  window.addEventListener('pagehide', () => {
    clearRevealTimer();
    if (checkFrameId !== null) {
      window.cancelAnimationFrame(checkFrameId);
      checkFrameId = null;
    }
  });
})();

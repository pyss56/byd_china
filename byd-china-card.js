/**
 * BYD China 车辆仪表板卡片 (Lovelace card)
 * 依赖：pyss56/byd_china Home Assistant 集成
 * 视觉参考：BYD 3D Card / Volvo Car Card / vehicle-status-card 的车况仪表盘范式，
 * 实体映射完全基于 byd_china 集成实际生成的实体，不依赖第三方 CDN 或地图 API Key。
 */

const CARD_VERSION = '2026.12.29.8';
const CARD_TAG = 'byd-china-card';

// 车漆色卡校正：比亚迪云端下发的车型图未必是实车漆色（例如「时光灰」官方图偏香槟米灰），
// 这里用 SVG feColorMatrix（sRGB 空间）把车辆图重新映射到实车冷调石墨灰，
// 不新增任何外部图片资源，也保留原图透明背景与高光层次。
// L = 0.2126R + 0.7152G + 0.0722B；R' = 0.555L，G' = 0.640L，B' = 0.755L
const PAINT_TINTS = [
  {
    name: '时光灰',
    id: 'byd-paint-shiguang',
    matrix: '0.118 0.397 0.040 0 0  0.136 0.458 0.046 0 0  0.160 0.540 0.055 0 0  0 0 0 1 0',
    fallback: ['#c2ccd6', '#7b8794', '#232c36', '#cbd5df'],
  },
];

function paintTintFor(colorText) {
  const text = String(colorText || '');
  if (!text) return null;
  return PAINT_TINTS.find((tint) => text.includes(tint.name)) || null;
}

const TABS = [
  { id: 'summary', label: '概览', icon: 'mdi:car-dashboard' },
  { id: 'climate', label: '空调', icon: 'mdi:air-conditioner' },
  { id: 'vehicle', label: '车辆', icon: 'mdi:car-door' },
  { id: 'tires', label: '胎压', icon: 'mdi:car-tire-alert' },
  { id: 'location', label: '定位', icon: 'mdi:map-marker' },
  { id: 'actions', label: '控制', icon: 'mdi:remote' },
];

// 基于 byd_china 实体注册表实测的实体后缀映射；优先按 device_prefix 匹配，避免多车冲突。
const ENTITY_MAP = {
  title: { domain: 'sensor', suffixes: ['license_plate', 'auto_plate'] },
  car_type: { domain: 'sensor', suffixes: ['car_type', 'c_car_type'] },
  vehicle_image: { domain: 'sensor', suffixes: ['vehicle_image'] },
  exterior_color: { domain: 'sensor', suffixes: ['exterior_color', 'auto_out_color'] },
  battery_level: { domain: 'sensor', suffixes: ['battery_level', 'elec_percent'] },
  ev_range: { domain: 'sensor', suffixes: ['ev_range', 'ev_endurance'] },
  fuel_level: { domain: 'sensor', suffixes: ['fuel_level', 'oil_percent'] },
  fuel_range: { domain: 'sensor', suffixes: ['fuel_range', 'oil_endurance'] },
  odometer: { domain: 'sensor', suffixes: ['odometer', 'total_mileage'] },
  hev_mileage: { domain: 'sensor', suffixes: ['hev_mileage'] },
  speed: { domain: 'sensor', suffixes: ['speed'] },
  power_gear: { domain: 'sensor', suffixes: ['power_gear'] },
  charging_state: { domain: 'sensor', suffixes: ['charging_state', 'small_ui_smart_charge_tips'] },
  charging_power: { domain: 'sensor', suffixes: ['charging_power'] },
  charge_remaining_hours: { domain: 'sensor', suffixes: ['charge_remaining_hours', 'remaining_hours'] },
  charge_remaining_minutes: { domain: 'sensor', suffixes: ['charge_remaining_minutes', 'remaining_minutes'] },
  last_updated: { domain: 'sensor', suffixes: ['last_updated'] },
  gps_last_updated: { domain: 'sensor', suffixes: ['gps_last_updated'] },
  gps_latitude: { domain: 'sensor', suffixes: ['gps_latitude'] },
  gps_longitude: { domain: 'sensor', suffixes: ['gps_longitude'] },
  recent_electric: { domain: 'sensor', suffixes: ['recent_50km_avg_consumption_electric'] },
  recent_fuel: { domain: 'sensor', suffixes: ['recent_50km_avg_consumption_fuel'] },
  recent_combined: { domain: 'sensor', suffixes: ['recent_50km_avg_consumption_combined'] },
  cumulative_electric: { domain: 'sensor', suffixes: ['cumulative_avg_consumption_electric'] },
  cumulative_fuel: { domain: 'sensor', suffixes: ['cumulative_avg_consumption_fuel'] },
  climate: { domain: 'climate', suffixes: ['climate_control', 'byd_climate'] },
  lock: { domain: 'lock', suffixes: ['door_locks', 'lock'] },
  tracker: { domain: 'device_tracker', suffixes: ['location'] },
  btn_ac_on: { domain: 'button', suffixes: ['turn_on_a_c', 'ac_on'] },
  btn_ac_off: { domain: 'button', suffixes: ['turn_off_a_c', 'ac_off'] },
  btn_door_lock: { domain: 'button', suffixes: ['door_lock'] },
  btn_door_unlock: { domain: 'button', suffixes: ['door_unlock'] },
  btn_open_trunk: { domain: 'button', suffixes: ['open_trunk'] },
  btn_window_close: { domain: 'button', suffixes: ['close_windows', 'window_close'] },
  btn_find_car: { domain: 'button', suffixes: ['find_car'] },
  btn_flash_lights: { domain: 'button', suffixes: ['flash_lights'] },
};

// 用于推断本车实体前缀的 BYD 独有后缀（按可靠性排序），避免误用手机/手表电量传感器
const PREFIX_ANCHORS = [
  'vehicle_image', 'car_type', 'c_car_type', 'exterior_color', 'auto_out_color',
  'ev_range', 'ev_endurance', 'fuel_range', 'oil_endurance', 'odometer',
  'total_mileage', 'power_gear', 'charging_state', 'account_type', 'license_plate',
];
// 这些车辆专属指标必须严格匹配本车前缀，禁止跨设备回退
const PREFIX_REQUIRED = new Set([
  'title', 'car_type', 'vehicle_image', 'exterior_color', 'battery_level',
  'ev_range', 'fuel_level', 'fuel_range', 'odometer', 'speed', 'power_gear', 'charging_state',
]);

const WARNING_KEYS = [
  'power_battery_status', 'charging_system', 'srs', 'esp', 'braking_system',
  'abs_warning', 'steering_system', 'power_system', 'oil_pressure_system',
  'engine_status', 'ect', 'tire_pressure_system',
];
const WARNING_LABELS = {
  power_battery_status: '动力电池', charging_system: '充电系统', srs: '安全气囊',
  esp: '车身稳定', braking_system: '制动系统', abs_warning: 'ABS',
  steering_system: '转向系统', power_system: '动力系统', oil_pressure_system: '机油压力',
  engine_status: '发动机', ect: '冷却液', tire_pressure_system: '胎压系统',
};
const DOOR_KEYS = [
  ['front_left_door', '左前门'], ['front_right_door', '右前门'],
  ['rear_left_door', '左后门'], ['rear_right_door', '右后门'],
  ['trunk', '后备箱'], ['skylight', '天窗'],
];
const WINDOW_KEYS = [
  ['front_left_window', '左前窗'], ['front_right_window', '右前窗'],
  ['rear_left_window', '左后窗'], ['rear_right_window', '右后窗'],
];
const LOCK_KEYS = [
  ['front_left_door_lock', '左前锁'], ['front_right_door_lock', '右前锁'],
  ['rear_left_door_lock', '左后锁'], ['rear_right_door_lock', '右后锁'],
];
const TIRE_KEYS = [
  ['front_left', '左前'], ['front_right', '右前'],
  ['rear_left', '左后'], ['rear_right', '右后'],
];

const ICON = {
  battery: 'mdi:battery', ev: 'mdi:ev-station', fuel: 'mdi:gas-station',
  odometer: 'mdi:counter', speed: 'mdi:speedometer', clock: 'mdi:clock-outline',
  lock: 'mdi:lock', unlock: 'mdi:lock-open', ac: 'mdi:air-conditioner',
  door: 'mdi:car-door', window: 'mdi:car-door-lock', warning: 'mdi:alert',
  location: 'mdi:map-marker', refresh: 'mdi:refresh',
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function num(stateObj) {
  if (!stateObj || stateObj.state === 'unavailable' || stateObj.state === 'unknown') return null;
  const n = Number(stateObj.state);
  return Number.isFinite(n) ? n : null;
}

function fmt(stateObj, digits = 0) {
  const n = num(stateObj);
  if (n === null) return '--';
  return digits ? n.toFixed(digits) : String(Math.round(n));
}

function unit(stateObj) {
  return stateObj?.attributes?.unit_of_measurement || '';
}

function relativeTime(stateObj) {
  if (!stateObj || stateObj.state === 'unavailable' || stateObj.state === 'unknown') return '--';
  const t = Date.parse(stateObj.state);
  if (Number.isNaN(t)) return stateObj.state;
  const diff = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (diff < 60) return `${diff} 秒前`;
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  return `${Math.floor(diff / 86400)} 天前`;
}

function stateLevel(stateObj) {
  const s = String(stateObj?.state ?? '').toLowerCase();
  if (!s || s === 'unavailable' || s === 'unknown') return 'unknown';
  if (/异常|警告|故障|打开|已解锁|未关|open|unlocked|warning|fault|alert|on|true|^1$/.test(s)) return 'warn';
  return 'good';
}

function isCharging(stateObj) {
  const s = String(stateObj?.state ?? '').toLowerCase();
  return /充电中|正在充电|charging|on|true|^1$/.test(s);
}

function batteryIcon(level) {
  if (level === null) return 'mdi:battery-outline';
  if (level >= 95) return 'mdi:battery';
  if (level >= 75) return 'mdi:battery-90';
  if (level >= 55) return 'mdi:battery-70';
  if (level >= 35) return 'mdi:battery-50';
  if (level >= 15) return 'mdi:battery-30';
  return 'mdi:battery-alert';
}

class BydChinaCard extends HTMLElement {
  constructor() {
    super();
    this._config = {};
    this._hass = null;
    this._tab = null;
    this._confirm = null;
    this._boundClick = this._onClick.bind(this);
  }

  setConfig(config) {
    if (!config || typeof config !== 'object') throw new Error('BYD China 卡片配置无效');
    const tabs = Array.isArray(config.tabs)
      ? config.tabs.filter((id) => TABS.some((t) => t.id === id))
      : TABS.map((t) => t.id);
    this._config = { ...config, tabs: tabs.length ? tabs : TABS.map((t) => t.id) };
    if (!this._tab || !this._config.tabs.includes(this._tab)) {
      let stored = '';
      try { stored = localStorage.getItem(this._storageKey()) || ''; } catch (_) { /* ignore */ }
      const preferred = this._config.default_tab || stored;
      this._tab = this._config.tabs.includes(preferred) ? preferred : this._config.tabs[0];
    }
    this.render();
  }

  set hass(hass) {
    this._hass = hass;
    const sig = this._renderSignature();
    if (sig === this._lastSig) return;
    this._lastSig = sig;
    this.render();
  }

  _renderSignature() {
    const states = this._allEntities();
    return JSON.stringify(
      Object.entries(states).map(([id, st]) => [
        id, st.state, st.attributes?.temperature,
        st.attributes?.current_temperature, st.attributes?.hvac_mode,
        st.attributes?.unit_of_measurement,
      ]),
    );
  }

  getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { rows: 'auto', columns: 12, min_columns: 6 };
  }

  static getStubConfig() {
    return { type: `custom:${CARD_TAG}`, title: '我的比亚迪', tabs: TABS.map((t) => t.id) };
  }

  _storageKey() {
    return `byd-china-card:tab:${this._config.device_prefix || 'default'}`;
  }

  _allEntities() {
    return this._hass?.states || {};
  }

  _inferPrefix(states) {
    if (this._config.device_prefix) return String(this._config.device_prefix);
    // 只用 BYD 集成独有的实体后缀推断前缀，避免把手机/手表等其他设备的电量传感器误当成本车实体。
    const ids = Object.keys(states);
    for (const anchor of PREFIX_ANCHORS) {
      const hit = ids.find((id) => {
        const tail = id.split('.')[1] || '';
        return tail.endsWith(`_${anchor}`);
      });
      if (hit) return hit.split('.')[1].slice(0, -(anchor.length + 1));
    }
    const bydIds = ids.filter((id) => id.includes('_vin'));
    return bydIds.length ? bydIds[0].split('.')[1].replace(/_[^_]+$/, '') : '';
  }

  _find(key) {
    const override = this._config.entities?.[key];
    if (override && this._allEntities()[override]) return this._allEntities()[override];
    const spec = ENTITY_MAP[key] || { domain: 'sensor', suffixes: [key] };
    const states = this._allEntities();
    const prefix = this._inferPrefix(states);
    const candidates = Object.keys(states).filter((id) => {
      if (id.split('.')[0] !== spec.domain) return false;
      if (prefix && !id.includes(prefix)) return false;
      const tail = id.replace(`${spec.domain}.`, '');
      return spec.suffixes.some((suffix) => tail === suffix || tail.endsWith(`_${suffix}`));
    });
    if (!candidates.length && prefix && !PREFIX_REQUIRED.has(key)) {
      return Object.keys(states)
        .filter((id) => id.split('.')[0] === spec.domain && spec.suffixes.some((s) => id.endsWith(s)))
        .map((id) => states[id])[0] || null;
    }
    candidates.sort((a, b) => a.length - b.length);
    return states[candidates[0]] || null;
  }

  _findBySuffix(domain, suffix) {
    const states = this._allEntities();
    const prefix = this._inferPrefix(states);
    const candidates = Object.keys(states).filter((id) => {
      if (id.split('.')[0] !== domain) return false;
      if (prefix && !id.includes(prefix)) return false;
      return id.endsWith(`_${suffix}`);
    });
    if (!candidates.length && prefix) {
      const fallback = Object.keys(states).filter((id) => id.split('.')[0] === domain && id.endsWith(`_${suffix}`));
      return states[fallback[0]] || null;
    }
    return states[candidates[0]] || null;
  }

  _state(key) {
    return this._find(key);
  }

  _call(domain, service, entityId, data = {}) {
    if (!entityId || !this._hass) return;
    this._hass.callService(domain, service, { entity_id: entityId, ...data });
  }

  _press(key, confirmText = '') {
    const entity = this._state(key);
    if (!entity) return;
    if (confirmText) {
      this._confirm = { text: confirmText, action: () => this._call('button', 'press', entity.entity_id) };
      this.render();
      return;
    }
    this._call('button', 'press', entity.entity_id);
  }

  _onClick(ev) {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const arg = btn.dataset.arg || '';
    if (action === 'tab') {
      this._tab = arg;
      try { localStorage.setItem(this._storageKey(), arg); } catch (_) { /* ignore */ }
      this.render();
    } else if (action === 'press') {
      this._press(arg, btn.dataset.confirm || '');
    } else if (action === 'lock') {
      const target = this._state('lock')?.entity_id;
      const doLock = () => this._call('lock', arg, target);
      if (btn.dataset.confirm) {
        this._confirm = { text: btn.dataset.confirm, action: doLock };
        this.render();
      } else doLock();
    } else if (action === 'climate_power') {
      this._press(arg === 'on' ? 'btn_ac_on' : 'btn_ac_off');
    } else if (action === 'climate_temp') {
      const climate = this._state('climate');
      if (climate) {
        const current = Number(climate.attributes.temperature || 25);
        const next = Math.min(33, Math.max(17, current + Number(arg)));
        this._call('climate', 'set_temperature', climate.entity_id, { temperature: next });
      }
    } else if (action === 'climate_mode') {
      const climate = this._state('climate');
      if (climate) this._call('climate', 'set_hvac_mode', climate.entity_id, { hvac_mode: arg });
    } else if (action === 'confirm_yes') {
      const fn = this._confirm?.action;
      this._confirm = null;
      fn?.();
      this.render();
    } else if (action === 'confirm_no') {
      this._confirm = null;
      this.render();
    }
  }

  _renderHeader() {
    const battery = num(this._state('battery_level'));
    const pct = battery === null ? 0 : Math.min(100, Math.max(0, battery));
    const evRange = this._state('ev_range');
    const fuelRange = this._state('fuel_range');
    const plate = this._state('title')?.state || this._config.title || '比亚迪车辆';
    const carType = this._state('car_type')?.state || 'BYD China';
    const exteriorColor = this._state('exterior_color')?.state || '';
    const vehicleImg = this._state('vehicle_image')?.state || '';
    const tint = paintTintFor(exteriorColor);
    const hasPhoto = /^https?:\/\//i.test(vehicleImg) && !this._imageFailed;
    const charging = isCharging(this._state('charging_state'));
    const updated = relativeTime(this._state('last_updated'));
    const lockState = this._state('lock');
    const isLocked = String(lockState?.state || '').toLowerCase() === 'locked';
    const climateState = this._state('climate');
    const climateOn = climateState && !['off', 'unavailable', 'unknown'].includes(String(climateState.state).toLowerCase());
    const activeAlerts = WARNING_KEYS.filter((key) => stateLevel(this._findBySuffix('sensor', key)) === 'warn');
    const low = battery !== null && battery <= 20;
    const badgeColor = low ? 'var(--byd-bad)' : charging ? '#38d39f' : '#7ce89e';

    return `
      <div class="hero ${charging ? 'is-charging' : ''}">
        <div class="hero-grid-bg"></div>
        <svg class="paint-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${PAINT_TINTS.map((t) => `<filter id="${t.id}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${t.matrix}"/></filter>`).join('')}</defs></svg>
        <div class="hero-head">
          <div class="hero-identity">
            <div class="hero-eyebrow">BYD · 中国区车况</div>
            <div class="hero-title">${esc(plate)}</div>
            <div class="hero-sub">${esc(carType)}${exteriorColor ? ` <span class="dot">·</span> ${esc(exteriorColor)}` : ''} <span class="dot">·</span> 更新于 ${esc(updated)}</div>
          </div>
          <div class="hero-badge" style="--badge:${badgeColor}">
            <ha-icon icon="${batteryIcon(battery)}"></ha-icon>
            <span class="hero-badge-pct">${battery === null ? '--' : Math.round(battery)}%</span>
            ${charging ? '<span class="charge-tag"><i class="pulse"></i>充电中</span>' : ''}
          </div>
        </div>
        <div class="hero-body">
          <div class="hero-car-wrap ${hasPhoto ? 'has-photo' : ''}">
            ${hasPhoto ? `<div class="hero-car-photo"><img src="${esc(vehicleImg)}" alt="${esc(carType)}" loading="lazy"${tint ? ` style="filter:url(#${tint.id}) drop-shadow(0 16px 20px rgba(3,10,24,.55))"` : ''} /></div>` : ''}
            <svg viewBox="0 0 460 160" class="hero-car" aria-hidden="true">
              <defs>
                <linearGradient id="bydBodyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="${tint ? tint.fallback[0] : '#8fd8ff'}" stop-opacity="0.92"/>
                  <stop offset="48%" stop-color="${tint ? tint.fallback[1] : '#3f7ec4'}" stop-opacity="0.72"/>
                  <stop offset="100%" stop-color="${tint ? tint.fallback[2] : '#142b4d'}" stop-opacity="0.96"/>
                </linearGradient>
                <linearGradient id="bydGlassGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#c7ecff" stop-opacity="0.55"/>
                  <stop offset="100%" stop-color="#163457" stop-opacity="0.85"/>
                </linearGradient>
                <radialGradient id="bydGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stop-color="#4cc9ff" stop-opacity="0.55"/>
                  <stop offset="100%" stop-color="#4cc9ff" stop-opacity="0"/>
                </radialGradient>
                <linearGradient id="bydGround" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stop-color="#4cc9ff" stop-opacity="0"/>
                  <stop offset="50%" stop-color="#4cc9ff" stop-opacity="0.45"/>
                  <stop offset="100%" stop-color="#4cc9ff" stop-opacity="0"/>
                </linearGradient>
              </defs>
              <ellipse cx="230" cy="142" rx="195" ry="10" fill="url(#bydGlow)"/>
              <rect x="36" y="136" width="388" height="1.5" fill="url(#bydGround)"/>
              <path d="M36 108 Q40 80 84 73 L136 45 Q156 32 200 32 L284 32 Q318 32 344 54 L387 74 Q418 80 424 106 L422 121 Q420 128 410 128 L386 128
                       M74 128 L48 128 Q38 128 36 121 Z"
                    fill="url(#bydBodyGrad)" stroke="${tint ? tint.fallback[3] : '#8fd8ff'}" stroke-opacity="0.65" stroke-width="1.6"/>
              <path d="M148 46 L198 36 L252 36 L252 68 L126 68 Z" fill="url(#bydGlassGrad)" stroke="#bfeaff" stroke-opacity="0.45" stroke-width="1"/>
              <path d="M262 36 Q296 36 322 55 L330 68 L262 68 Z" fill="url(#bydGlassGrad)" stroke="#bfeaff" stroke-opacity="0.45" stroke-width="1"/>
              <path d="M52 96 Q110 88 230 88 Q350 88 410 96" fill="none" stroke="#c7ecff" stroke-opacity="0.4" stroke-width="1.2"/>
              <path d="M392 84 L418 88 Q421 96 416 101 L390 100 Z" fill="#e6f7ff" opacity="0.95"/>
              <path d="M42 88 L58 84 L58 100 L38 100 Z" fill="#ff5f6d" opacity="0.9"/>
              <g>
                <circle cx="108" cy="126" r="21" fill="#0b1426" stroke="#7dd3fc" stroke-width="2"/>
                <circle cx="108" cy="126" r="11" fill="#1c3355" stroke="#9be2ff" stroke-width="1.2"/>
                <circle cx="108" cy="126" r="3.5" fill="#c9f0ff"/>
                <circle cx="356" cy="126" r="21" fill="#0b1426" stroke="#7dd3fc" stroke-width="2"/>
                <circle cx="356" cy="126" r="11" fill="#1c3355" stroke="#9be2ff" stroke-width="1.2"/>
                <circle cx="356" cy="126" r="3.5" fill="#c9f0ff"/>
              </g>
            </svg>
          </div>
          <div class="hero-stats">
            <div class="hero-stat primary">
              <ha-icon icon="mdi:ev-station"></ha-icon>
              <div><b>${fmt(evRange)}</b><small>km 纯电续航</small></div>
            </div>
            <div class="hero-stat">
              <ha-icon icon="mdi:gas-station"></ha-icon>
              <div><b>${fmt(fuelRange)}</b><small>km 燃油续航</small></div>
            </div>
            <div class="hero-stat">
              <ha-icon icon="mdi:counter"></ha-icon>
              <div><b>${fmt(this._state('odometer'))}</b><small>km 总里程</small></div>
            </div>
            <div class="hero-stat">
              <ha-icon icon="mdi:speedometer"></ha-icon>
              <div><b>${fmt(this._state('speed'))}</b><small>km/h · ${esc(this._state('power_gear')?.state || '--')}</small></div>
            </div>
            <div class="hero-mini-bar">
              <div class="hero-mini-fill" style="width:${pct}%;--badge:${badgeColor}"></div>
            </div>
          </div>
        </div>
        <div class="hero-pills">
          <span class="pill ${isLocked ? 'good' : 'warn'}"><ha-icon icon="${isLocked ? 'mdi:lock' : 'mdi:lock-open-variant'}"></ha-icon>${isLocked ? '已上锁' : '未上锁'}</span>
          <span class="pill ${climateOn ? 'cool' : ''}"><ha-icon icon="mdi:air-conditioner"></ha-icon>空调 ${climateOn ? '运行中' : '关闭'}</span>
          <span class="pill ${charging ? 'good' : ''}"><ha-icon icon="mdi:ev-station"></ha-icon>${charging ? '充电中' : '未充电'}</span>
          ${activeAlerts.length ? `<span class="pill warn"><ha-icon icon="mdi:alert"></ha-icon>${activeAlerts.length} 项系统提醒</span>` : ''}
        </div>
        ${this._renderAlerts(activeAlerts)}
      </div>`;
  }

  _renderAlerts(active) {
    if (!active.length) return '';
    return `<div class="alert-ribbon"><ha-icon icon="${ICON.warning}"></ha-icon><span>${active.map((k) => esc(WARNING_LABELS[k] || k)).join(' · ')}</span></div>`;
  }

  _renderTabs() {
    return `<div class="tabs">${TABS.filter((t) => this._config.tabs.includes(t.id)).map((t) => `
      <button class="tab ${this._tab === t.id ? 'active' : ''}" data-action="tab" data-arg="${t.id}">
        <ha-icon icon="${t.icon}"></ha-icon><span>${t.label}</span>
      </button>`).join('')}</div>`;
  }

  _metricTile(icon, label, stateObj, suffix = '') {
    return `<div class="tile"><div class="tile-icon"><ha-icon icon="${icon}"></ha-icon></div>
      <div class="tile-body"><div class="tile-label">${label}</div>
      <div class="tile-value">${esc(stateObj?.state ?? '--')}<small>${esc(suffix || unit(stateObj))}</small></div></div></div>`;
  }

  _statusTile(icon, label, stateObj) {
    const lvl = stateLevel(stateObj);
    return `<div class="tile status-${lvl}"><div class="tile-icon"><ha-icon icon="${icon}"></ha-icon></div>
      <div class="tile-body"><div class="tile-label">${label}</div>
      <div class="tile-value">${esc(stateObj?.state ?? '--')}</div></div></div>`;
  }

  _sectionHead(title, extra = '') {
    return `<div class="section-head"><span>${title}</span>${extra ? `<span class="section-extra">${extra}</span>` : ''}</div>`;
  }

  _renderSummary() {
    const battery = num(this._state('battery_level'));
    const pct = battery === null ? 0 : Math.min(100, Math.max(0, battery));
    const chargingState = this._state('charging_state');
    const charging = isCharging(chargingState);
    const chargeTime = (() => {
      const h = num(this._state('charge_remaining_hours')) || 0;
      const m = num(this._state('charge_remaining_minutes')) || 0;
      return h || m ? `${h} 小时 ${m} 分` : '--';
    })();
    const warnCount = WARNING_KEYS.filter((k) => stateLevel(this._findBySuffix('sensor', k)) === 'warn').length;
    return `<div class="panel">
      <div class="surface battery-panel ${charging ? 'is-charging' : ''}">
        ${this._sectionHead('动力电池', charging ? '⚡ 充电中' : '')}
        <div class="battery-head">
          <div class="battery-pct" style="color:${pct <= 20 ? 'var(--byd-bad)' : 'var(--byd-good)'}">${battery === null ? '--' : Math.round(battery)}<small>%</small></div>
          <div class="battery-meta">
            <div><span>充电状态</span><b>${esc(chargingState?.state || '--')}</b></div>
            <div><span>充电功率</span><b>${fmt(this._state('charging_power'))} kW</b></div>
            <div><span>剩余时间</span><b>${chargeTime}</b></div>
          </div>
        </div>
        <div class="progress"><div class="progress-fill" style="width:${pct}%"></div><div class="progress-ticks"></div></div>
      </div>
      <div class="surface">
        ${this._sectionHead('行驶数据')}
        <div class="grid">
          ${this._metricTile(ICON.ev, '纯电续航', this._state('ev_range'))}
          ${this._metricTile(ICON.fuel, '燃油续航', this._state('fuel_range'))}
          ${this._metricTile(ICON.fuel, '剩余油量', this._state('fuel_level'))}
          ${this._metricTile(ICON.odometer, '总里程', this._state('odometer'))}
          ${this._metricTile(ICON.speed, '当前车速', this._state('speed'))}
          ${this._metricTile('mdi:car-shift-pattern', '挡位', this._state('power_gear'))}
          ${this._metricTile('mdi:lightning-bolt', '近 50km 电耗', this._state('recent_electric'))}
          ${this._metricTile('mdi:gas-station', '近 50km 油耗', this._state('recent_fuel'))}
        </div>
      </div>
      <div class="surface">
        ${this._sectionHead('系统检测', warnCount ? `${warnCount} 项异常` : '全部正常')}
        <div class="status-chips">${WARNING_KEYS.map((k) => {
          const lvl = stateLevel(this._findBySuffix('sensor', k));
          return `<span class="status-chip ${lvl}"><i></i>${esc(WARNING_LABELS[k] || k)}</span>`;
        }).join('')}</div>
      </div>
    </div>`;
  }

  _renderClimate() {
    const climate = this._state('climate');
    const attrs = climate?.attributes || {};
    const modes = attrs.hvac_modes || ['off', 'cool', 'heat', 'auto'];
    const temp = Number(attrs.temperature);
    const ratio = Number.isFinite(temp) ? Math.min(1, Math.max(0, (temp - 17) / 16)) : 0.5;
    const arc = Math.round(ratio * 260);
    return `<div class="panel">
      <div class="surface climate-hero">
        <div class="climate-dial" style="--arc:${arc}deg">
          <div class="climate-dial-inner">
            <ha-icon icon="mdi:air-conditioner"></ha-icon>
            <div class="climate-temp">${attrs.temperature !== undefined ? `${attrs.temperature}°` : '--'}</div>
            <div class="climate-sub">设定温度</div>
          </div>
        </div>
        <div class="climate-info">
          ${this._sectionHead('座舱空调', esc(climate?.state || '--'))}
          <div class="climate-caption">车内温度 <b>${esc(attrs.current_temperature ?? '--')}°C</b> · 模式 <b>${esc(attrs.hvac_mode || climate?.state || '--')}</b></div>
          <div class="climate-actions">
            <button class="btn primary" data-action="climate_power" data-arg="on" data-confirm="确认开启空调？"><ha-icon icon="mdi:power"></ha-icon>开启</button>
            <button class="btn" data-action="climate_power" data-arg="off"><ha-icon icon="mdi:power-off"></ha-icon>关闭</button>
            <button class="btn icon-only" data-action="climate_temp" data-arg="-1" title="降温"><ha-icon icon="mdi:minus"></ha-icon></button>
            <button class="btn icon-only" data-action="climate_temp" data-arg="1" title="升温"><ha-icon icon="mdi:plus"></ha-icon></button>
          </div>
          <div class="chip-row">${modes.map((m) => `<button class="chip ${climate?.state === m ? 'active' : ''}" data-action="climate_mode" data-arg="${esc(m)}">${esc(m)}</button>`).join('')}</div>
        </div>
      </div>
      <div class="surface">
        ${this._sectionHead('温控与动力状态')}
        <div class="grid">
          ${this._metricTile('mdi:flash', '充电功率', this._state('charging_power'))}
          ${this._statusTile('mdi:thermometer', '发动机冷却液', this._findBySuffix('sensor', 'ect'))}
          ${this._statusTile('mdi:engine', '发动机状态', this._findBySuffix('sensor', 'engine_status'))}
          ${this._statusTile('mdi:fan', '动力电池状态', this._findBySuffix('sensor', 'power_battery_status'))}
        </div>
      </div>
    </div>`;
  }

  _renderVehicle() {
    const doorMark = (k) => stateLevel(this._findBySuffix('sensor', k)) === 'warn' ? 'open' : 'shut';
    const lockObj = this._state('lock');
    const isLocked = String(lockObj?.state || '').toLowerCase() === 'locked';
    return `<div class="panel">
      <div class="surface vehicle-hero">
        <div class="topcar-wrap">
          <svg viewBox="0 0 140 240" class="topcar" aria-hidden="true">
            <rect x="26" y="16" width="88" height="208" rx="38" fill="var(--secondary-background-color)" stroke="var(--byd-accent)" stroke-opacity="0.55" stroke-width="2"/>
            <rect x="38" y="56" width="64" height="56" rx="16" fill="var(--byd-accent)" opacity="0.12"/>
            <rect x="38" y="124" width="64" height="52" rx="14" fill="var(--byd-accent)" opacity="0.12"/>
            <rect x="42" y="184" width="56" height="26" rx="10" fill="var(--byd-accent)" opacity="0.08"/>
            <rect x="28" y="40" width="6" height="34" rx="3" class="marker ${doorMark('front_left_door')}"/>
            <rect x="28" y="112" width="6" height="34" rx="3" class="marker ${doorMark('rear_left_door')}"/>
            <rect x="106" y="40" width="6" height="34" rx="3" class="marker ${doorMark('front_right_door')}"/>
            <rect x="106" y="112" width="6" height="34" rx="3" class="marker ${doorMark('rear_right_door')}"/>
            <rect x="44" y="212" width="52" height="6" rx="3" class="marker ${doorMark('trunk')}"/>
            <circle cx="70" cy="24" r="4" class="marker ${doorMark('skylight')}"/>
          </svg>
        </div>
        <div class="vehicle-lock">
          ${this._sectionHead('中央门锁', isLocked ? '已上锁' : '未上锁')}
          <div class="chip-row">
            <button class="btn primary" data-action="lock" data-arg="lock"><ha-icon icon="${ICON.lock}"></ha-icon>上锁</button>
            <button class="btn" data-action="lock" data-arg="unlock" data-confirm="确认解锁车辆？"><ha-icon icon="${ICON.unlock}"></ha-icon>解锁</button>
          </div>
          <div class="muted" style="margin-top:10px">侧边高亮表示车门/后备箱/天窗处于打开状态</div>
        </div>
      </div>
      <div class="surface">
        ${this._sectionHead('车门 / 后备箱 / 天窗')}
        <div class="grid status-grid">${DOOR_KEYS.map(([k, label]) =>
          this._statusTile(ICON.door, label, this._findBySuffix('sensor', k))).join('')}</div>
      </div>
      <div class="surface">
        ${this._sectionHead('车窗')}
        <div class="grid status-grid">${WINDOW_KEYS.map(([k, label]) =>
          this._statusTile(ICON.window, label, this._findBySuffix('sensor', k))).join('')}</div>
      </div>
      <div class="surface">
        ${this._sectionHead('门锁')}
        <div class="grid status-grid">${LOCK_KEYS.map(([k, label]) =>
          this._statusTile(ICON.lock, label, this._findBySuffix('sensor', k))).join('')}</div>
      </div>
    </div>`;
  }

  _tireLevel(stateObj, pressure) {
    if (stateLevel(stateObj) === 'warn') return 'critical';
    const p = num(pressure);
    if (p !== null && p < 200) return 'warn';
    return 'good';
  }

  _renderTires() {
    const unitText = unit(this._findBySuffix('sensor', 'front_left_tire_pressure')) || 'kPa';
    const sys = this._findBySuffix('sensor', 'tire_pressure_system');
    const sysText = esc(sys?.state || '--');
    const tireCard = (k, label) => {
      const pressure = this._findBySuffix('sensor', `${k}_tire_pressure`);
      const status = this._findBySuffix('sensor', `${k}_tire_status`);
      const lvl = this._tireLevel(status, pressure);
      return `<div class="tire tire-${lvl}">
        <div class="tire-label"><ha-icon icon="mdi:car-tire-alert"></ha-icon>${label}</div>
        <div class="tire-value">${fmt(pressure)} <small>${esc(unitText)}</small></div>
        <div class="tire-status">${esc(status?.state || '--')}</div>
      </div>`;
    };
    return `<div class="panel">
      <div class="surface">
        ${this._sectionHead('四轮胎压', `系统状态：${sysText}`)}
        <div class="tire-layout">
          <div class="tire-col">${tireCard('front_left', '左前轮')}${tireCard('rear_left', '左后轮')}</div>
          <div class="tire-car">
            <svg viewBox="0 0 120 230" aria-hidden="true">
              <rect x="28" y="14" width="64" height="202" rx="30" fill="var(--secondary-background-color)" stroke="var(--byd-accent)" stroke-opacity="0.5" stroke-width="2"/>
              <rect x="40" y="54" width="40" height="116" rx="18" fill="var(--byd-accent)" opacity="0.12"/>
              <rect x="16" y="30" width="14" height="34" rx="6" fill="var(--byd-good)" opacity="0.85"/>
              <rect x="90" y="30" width="14" height="34" rx="6" fill="var(--byd-good)" opacity="0.85"/>
              <rect x="16" y="164" width="14" height="34" rx="6" fill="var(--byd-good)" opacity="0.85"/>
              <rect x="90" y="164" width="14" height="34" rx="6" fill="var(--byd-good)" opacity="0.85"/>
            </svg>
          </div>
          <div class="tire-col">${tireCard('front_right', '右前轮')}${tireCard('rear_right', '右后轮')}</div>
        </div>
      </div>
    </div>`;
  }

  _renderLocation() {
    const tracker = this._state('tracker');
    const lat = num(this._state('gps_latitude'));
    const lon = num(this._state('gps_longitude'));
    const attrs = tracker?.attributes || {};
    const pLat = lat ?? attrs.latitude;
    const pLon = lon ?? attrs.longitude;
    const hasGps = pLat !== undefined && pLon !== undefined && pLat !== null && pLon !== null;
    return `<div class="panel">
      <div class="surface location-card">
        <div class="radar"><span class="radar-ring"></span><ha-icon icon="mdi:map-marker-radius"></ha-icon></div>
        <div class="location-info">
          ${this._sectionHead('车辆定位', esc(tracker?.state || '--'))}
          <div class="coords"><span>纬度 <b>${pLat ?? '--'}</b></span><span>经度 <b>${pLon ?? '--'}</b></span></div>
          <div class="muted">GPS 更新：${esc(relativeTime(this._state('gps_last_updated')))}</div>
        </div>
      </div>
      <div class="chip-row">
        <a class="btn primary" href="/lovelace/map"><ha-icon icon="mdi:map"></ha-icon>在抽屉地图中查看</a>
        <button class="btn" data-action="press" data-arg="btn_find_car"><ha-icon icon="mdi:car-search"></ha-icon>寻车</button>
      </div>
      <div class="muted footnote">${hasGps ? '车辆位置已同步到侧边栏「地图」（高德地图，WGS-84 自动转 GCJ-02），可与家人和设备标记同屏显示；坐标仅在本机 Home Assistant 内使用，不向第三方上报。' : '暂无 GPS 数据，定位更新后将在「地图」页自动显示车辆标记。'}</div>
    </div>`;
  }

  _renderActions() {
    const actions = [
      ['btn_door_lock', '锁车', 'mdi:lock', ''],
      ['btn_door_unlock', '解锁', 'mdi:lock-open', '确认解锁车辆？'],
      ['btn_ac_on', '开空调', 'mdi:air-conditioner', '确认开启空调？'],
      ['btn_ac_off', '关空调', 'mdi:air-conditioner-off', ''],
      ['btn_open_trunk', '开后备箱', 'mdi:car-back', '确认打开后备箱？'],
      ['btn_window_close', '关窗', 'mdi:car-door', ''],
      ['btn_find_car', '寻车', 'mdi:car-search', ''],
      ['btn_flash_lights', '闪灯鸣笛', 'mdi:car-light-high', ''],
    ];
    return `<div class="panel">
      <div class="surface">
        ${this._sectionHead('远程控制', '由比亚迪云端执行')}
        <div class="action-grid">${actions.map(([key, label, icon, confirm]) => {
          const entity = this._state(key);
          return `<button class="action-btn" data-action="press" data-arg="${key}" data-confirm="${esc(confirm)}"
            ${entity ? '' : 'disabled'}><span class="action-icon"><ha-icon icon="${icon}"></ha-icon></span><span>${label}</span></button>`;
        }).join('')}</div>
        <div class="muted footnote">解锁/开后备箱/开空调需二次确认；实际控车还需比亚迪 App 的 6 位控制 PIN 由云端校验。</div>
      </div>
    </div>`;
  }

  _renderConfirm() {
    if (!this._confirm) return '';
    return `<div class="modal-backdrop">
      <div class="modal">
        <div class="modal-icon"><ha-icon icon="mdi:shield-alert"></ha-icon></div>
        <div class="modal-title">操作确认</div>
        <div class="modal-text">${esc(this._confirm.text)}</div>
        <div class="chip-row">
          <button class="btn" data-action="confirm_no">取消</button>
          <button class="btn danger" data-action="confirm_yes">确认执行</button>
        </div>
      </div>
    </div>`;
  }

  render() {
    if (!this._hass) return;
    this._lastSig = this._renderSignature();
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    const panels = {
      summary: () => this._renderSummary(),
      climate: () => this._renderClimate(),
      vehicle: () => this._renderVehicle(),
      tires: () => this._renderTires(),
      location: () => this._renderLocation(),
      actions: () => this._renderActions(),
    };
    this.shadowRoot.innerHTML = `<style>${this._styles()}</style>
      <ha-card>
        ${this._renderHeader()}
        ${this._renderTabs()}
        ${(panels[this._tab] || panels.summary)()}
      </ha-card>
      ${this._renderConfirm()}`;
    this.shadowRoot.querySelectorAll('[data-action]').forEach((el) => el.addEventListener('click', this._boundClick));
    const carImg = this.shadowRoot.querySelector('.hero-car-photo img');
    if (carImg) {
      carImg.addEventListener('error', () => {
        if (!this._imageFailed) {
          this._imageFailed = true;
          this.render();
        }
      }, { once: true });
    }
  }

  _styles() {
    return `
      :host {
        display: block;
        font-family: var(--primary-font-family, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
        --byd-accent: var(--primary-color, #38bdf8);
        --byd-good: #38d39f;
        --byd-warn: #ffb547;
        --byd-bad: #ff5d6c;
        --byd-border: color-mix(in srgb, var(--divider-color, #8899aa) 55%, transparent);
        --byd-surface: color-mix(in srgb, var(--card-background-color, #fff) 94%, var(--byd-accent));
      }
      ha-card { padding: 14px; overflow: hidden; box-sizing: border-box; background: transparent; box-shadow: none; border: none; }
      ha-icon { display: inline-flex; align-items: center; justify-content: center; }
      *, *::before, *::after { box-sizing: border-box; }
      .muted { font-size: 11px; color: var(--secondary-text-color); }
      .dot { opacity: .5; margin: 0 3px; }

      /* Hero：深色汽车座舱风格 */
      .hero {
        position: relative; overflow: hidden; border-radius: 20px; padding: 20px 20px 16px;
        color: #f3f8ff;
        background: radial-gradient(110% 130% at 82% -12%, rgba(56,189,248,.30), transparent 56%),
                    radial-gradient(70% 90% at 5% 115%, rgba(56,211,159,.14), transparent 60%),
                    linear-gradient(135deg, #0b1426 0%, #12213d 52%, #0a1325 100%);
        box-shadow: 0 18px 38px -24px rgba(0,0,0,.75), inset 0 1px 0 rgba(255,255,255,.08);
      }
      .hero-grid-bg {
        position: absolute; inset: 0; pointer-events: none; opacity: .35;
        background-image: linear-gradient(rgba(125,211,252,.08) 1px, transparent 1px),
                          linear-gradient(90deg, rgba(125,211,252,.08) 1px, transparent 1px);
        background-size: 36px 36px;
        mask-image: linear-gradient(to bottom, transparent, #000 60%, transparent);
      }
      .paint-defs { position: absolute; width: 0; height: 0; overflow: hidden; pointer-events: none; }
      .hero > *:not(.hero-grid-bg):not(.paint-defs) { position: relative; z-index: 1; }
      .hero-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
      .hero-eyebrow { font-size: 10px; font-weight: 700; letter-spacing: .18em; color: #7dd3fc; text-transform: uppercase; }
      .hero-title { font-size: 25px; font-weight: 800; letter-spacing: .02em; margin-top: 3px; line-height: 1.2; }
      .hero-sub { font-size: 11px; color: rgba(226,240,255,.62); margin-top: 4px; }
      .hero-badge {
        display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 999px;
        background: rgba(255,255,255,.09); border: 1px solid color-mix(in srgb, var(--badge) 45%, rgba(255,255,255,.15));
        box-shadow: 0 0 20px -8px var(--badge); color: var(--badge); white-space: nowrap;
        backdrop-filter: blur(8px);
      }
      .hero-badge ha-icon { --mdc-icon-size: 20px; }
      .hero-badge-pct { font-size: 17px; font-weight: 800; font-variant-numeric: tabular-nums; }
      .charge-tag { display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 600; }
      .pulse { width: 6px; height: 6px; border-radius: 50%; background: #38d39f; animation: bydPulse 1.6s infinite; }
      @keyframes bydPulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.7); } }
      .hero-body { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 10px; align-items: center; margin-top: 4px; }
      .hero-car-wrap { position: relative; display: flex; align-items: center; justify-content: center; min-height: 150px; }
      .hero-car-wrap.has-photo::before { content: ''; position: absolute; left: 8%; right: 8%; bottom: 8%; height: 42%;
        border-radius: 50%; pointer-events: none;
        background: radial-gradient(ellipse at center, rgba(76,201,255,.30), rgba(76,201,255,0) 70%);
        filter: blur(8px); }
      .hero-car-wrap.has-photo .hero-car { display: none; }
      .hero-car-photo { position: relative; z-index: 1; width: 100%; padding: 0; background: transparent; border: 0; box-shadow: none; }
      .hero-car-photo img { width: 100%; max-width: 420px; height: auto; display: block; margin: 0 auto;
        filter: drop-shadow(0 16px 20px rgba(3,10,24,.55)); }
      .hero-car { width: 100%; max-width: 380px; height: auto; display: block; filter: drop-shadow(0 10px 18px rgba(4,12,28,.65)); }
      .hero.is-charging .hero-car, .hero.is-charging .hero-car-photo { animation: bydFloat 4s ease-in-out infinite; }
      @keyframes bydFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
      .hero-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .hero-stat { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 12px;
        background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.08); }
      .hero-stat ha-icon { --mdc-icon-size: 20px; color: #7dd3fc; flex: none; }
      .hero-stat b { display: block; font-size: 19px; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; }
      .hero-stat small { display: block; font-size: 10px; color: rgba(226,240,255,.62); margin-top: 2px;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .hero-stat.primary { grid-column: span 2; background: rgba(56,189,248,.12); border-color: rgba(125,211,252,.28); }
      .hero-stat.primary b { font-size: 28px; color: #e6f8ff; }
      .hero-mini-bar { grid-column: span 2; height: 4px; border-radius: 99px; background: rgba(255,255,255,.12); overflow: hidden; }
      .hero-mini-fill { height: 100%; border-radius: 99px; background: linear-gradient(90deg, #38bdf8, var(--badge)); transition: width .5s ease; }
      .hero-pills { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 12px; }
      .pill { display: inline-flex; align-items: center; gap: 5px; padding: 5px 11px; border-radius: 999px;
        font-size: 11px; font-weight: 600; color: rgba(226,240,255,.78);
        background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.10); backdrop-filter: blur(6px); }
      .pill ha-icon { --mdc-icon-size: 15px; }
      .pill.good { color: #8ef2cd; border-color: rgba(56,211,159,.35); background: rgba(56,211,159,.10); }
      .pill.warn { color: #ffd08a; border-color: rgba(255,181,71,.40); background: rgba(255,181,71,.12); }
      .pill.cool { color: #a5e5ff; border-color: rgba(125,211,252,.35); background: rgba(56,189,248,.10); }
      .alert-ribbon { margin-top: 10px; padding: 8px 12px; border-radius: 10px; font-size: 11px; font-weight: 600;
        display: flex; align-items: center; gap: 7px; color: #ffd08a;
        background: rgba(255,181,71,.14); border: 1px solid rgba(255,181,71,.35); }
      .alert-ribbon ha-icon { --mdc-icon-size: 16px; flex: none; }

      /* 分段标签导航 */
      .tabs { display: flex; gap: 5px; padding: 5px; margin: 14px 0; border-radius: 14px;
        background: color-mix(in srgb, var(--secondary-background-color) 85%, transparent);
        border: 1px solid var(--byd-border); overflow-x: auto; scrollbar-width: none; }
      .tabs::-webkit-scrollbar { display: none; }
      .tab { flex: 1 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
        border: 0; border-radius: 10px; padding: 9px 11px; cursor: pointer; white-space: nowrap;
        background: transparent; color: var(--secondary-text-color); font-size: 12px; font-weight: 600;
        transition: background .2s ease, color .2s ease, box-shadow .2s ease, transform .15s ease; }
      .tab:hover { color: var(--byd-accent); }
      .tab.active { color: #fff; background: linear-gradient(135deg, var(--byd-accent), color-mix(in srgb, var(--byd-accent) 65%, #6366f1));
        box-shadow: 0 6px 16px -8px var(--byd-accent); }
      .tab:active { transform: scale(.97); }
      .tab ha-icon, .btn ha-icon, .chip ha-icon, .action-icon ha-icon { --mdc-icon-size: 17px; }

      /* 面板与卡片 */
      .panel { display: grid; gap: 12px; }
      .surface { padding: 14px 16px; border-radius: 16px; background: var(--byd-surface);
        border: 1px solid var(--byd-border); box-shadow: 0 6px 20px -16px rgba(0,0,0,.5); }
      .section-head { display: flex; justify-content: space-between; align-items: center; gap: 8px;
        font-size: 11px; font-weight: 800; letter-spacing: .10em; text-transform: uppercase;
        color: var(--secondary-text-color); margin-bottom: 12px; }
      .section-extra { font-size: 11px; font-weight: 600; letter-spacing: 0; text-transform: none; color: var(--byd-accent); }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)); gap: 9px; }
      .tile { display: flex; align-items: flex-start; gap: 10px; padding: 11px; border-radius: 13px;
        background: color-mix(in srgb, var(--secondary-background-color) 60%, transparent);
        border: 1px solid var(--byd-border); transition: transform .18s ease, border-color .18s ease; }
      .tile:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--byd-accent) 45%, var(--byd-border)); }
      .tile-icon { width: 32px; height: 32px; flex: none; border-radius: 10px; display: grid; place-items: center;
        color: var(--byd-accent); background: color-mix(in srgb, var(--byd-accent) 13%, transparent); }
      .tile-icon ha-icon { --mdc-icon-size: 18px; }
      .tile-body { min-width: 0; }
      .tile-label { font-size: 11px; color: var(--secondary-text-color); }
      .tile-value { font-size: 16px; font-weight: 700; color: var(--primary-text-color); margin-top: 3px;
        font-variant-numeric: tabular-nums; word-break: break-word; }
      .tile-value small { font-size: 10px; font-weight: 400; color: var(--secondary-text-color); margin-left: 3px; }
      .status-good .tile-icon { color: var(--byd-good); background: color-mix(in srgb, var(--byd-good) 13%, transparent); }
      .status-warn .tile-icon { color: var(--byd-warn); background: color-mix(in srgb, var(--byd-warn) 14%, transparent); }
      .status-unknown .tile-icon { color: var(--disabled-text-color, #94a3b8); background: color-mix(in srgb, var(--disabled-text-color, #94a3b8) 12%, transparent); }
      .status-warn { border-color: color-mix(in srgb, var(--byd-warn) 45%, var(--byd-border)); }

      /* 电池卡片 */
      .battery-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
      .battery-pct { font-size: 42px; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
      .battery-pct small { font-size: 18px; margin-left: 2px; font-weight: 700; }
      .battery-meta { display: flex; gap: 18px; flex-wrap: wrap; }
      .battery-meta span { display: block; font-size: 10px; color: var(--secondary-text-color); }
      .battery-meta b { display: block; font-size: 13px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
      .progress { position: relative; height: 12px; border-radius: 999px; margin-top: 14px; overflow: hidden;
        background: color-mix(in srgb, var(--primary-text-color) 10%, transparent); }
      .progress-fill { position: relative; height: 100%; border-radius: 999px;
        background: linear-gradient(90deg, #38bdf8, var(--byd-good));
        box-shadow: 0 0 14px rgba(56,211,159,.45); transition: width .5s ease; }
      .battery-panel.is-charging .progress-fill::after { content: ''; position: absolute; inset: 0;
        background: linear-gradient(90deg, transparent, rgba(255,255,255,.45), transparent);
        animation: bydShimmer 1.8s linear infinite; }
      @keyframes bydShimmer { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
      .progress-ticks { position: absolute; inset: 0; pointer-events: none;
        background: repeating-linear-gradient(90deg, transparent 0 9.8%, rgba(0,0,0,.16) 9.8% 10%); }
      .status-chips { display: flex; flex-wrap: wrap; gap: 7px; }
      .status-chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px;
        font-size: 11px; font-weight: 600; border: 1px solid var(--byd-border);
        color: var(--secondary-text-color); background: color-mix(in srgb, var(--secondary-background-color) 55%, transparent); }
      .status-chip i { width: 6px; height: 6px; border-radius: 50%; background: var(--disabled-text-color, #94a3b8); }
      .status-chip.good i { background: var(--byd-good); }
      .status-chip.warn { color: var(--byd-warn); border-color: color-mix(in srgb, var(--byd-warn) 45%, var(--byd-border));
        background: color-mix(in srgb, var(--byd-warn) 12%, transparent); }
      .status-chip.warn i { background: var(--byd-warn); box-shadow: 0 0 6px var(--byd-warn); }

      /* 空调 */
      .climate-hero { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; }
      .climate-dial { width: 116px; height: 116px; flex: none; border-radius: 50%; padding: 5px;
        background: conic-gradient(from 220deg, #38bdf8 0deg, var(--byd-good) var(--arc), color-mix(in srgb, var(--byd-accent) 12%, transparent) var(--arc) 280deg, transparent 280deg);
        box-shadow: 0 0 26px -10px var(--byd-accent); }
      .climate-dial-inner { width: 100%; height: 100%; border-radius: 50%; display: flex; flex-direction: column;
        align-items: center; justify-content: center; background: var(--card-background-color, #fff); }
      .climate-dial-inner ha-icon { --mdc-icon-size: 20px; color: var(--byd-accent); }
      .climate-temp { font-size: 28px; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; }
      .climate-sub { font-size: 10px; color: var(--secondary-text-color); }
      .climate-info { flex: 1 1 240px; min-width: 0; }
      .climate-caption { font-size: 12px; color: var(--secondary-text-color); margin: -4px 0 12px; }
      .climate-caption b { color: var(--primary-text-color); }
      .climate-actions, .chip-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
      .climate-actions { margin-bottom: 10px; }

      /* 按钮 */
      .btn, .chip, .action-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        padding: 9px 14px; border-radius: 11px; border: 1px solid var(--byd-border); cursor: pointer;
        background: color-mix(in srgb, var(--secondary-background-color) 75%, transparent);
        color: var(--primary-text-color); text-decoration: none; font-size: 12px; font-weight: 600;
        transition: transform .15s ease, border-color .18s ease, background .18s ease, box-shadow .18s ease; }
      .btn:hover, .chip:hover, .action-btn:hover { border-color: var(--byd-accent); color: var(--byd-accent); transform: translateY(-1px); }
      .btn:active, .chip:active, .action-btn:active { transform: scale(.97); }
      .btn.primary, .chip.active { color: #fff; border-color: transparent;
        background: linear-gradient(135deg, var(--byd-accent), color-mix(in srgb, var(--byd-accent) 65%, #6366f1));
        box-shadow: 0 6px 16px -8px var(--byd-accent); }
      .btn.primary:hover, .chip.active:hover { color: #fff; }
      .btn.icon-only { width: 38px; padding: 9px 0; }
      .btn.danger { color: #fff; border-color: transparent; background: linear-gradient(135deg, #ff6b6b, #e53950); }
      .action-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; }
      .action-btn { flex-direction: column; gap: 8px; padding: 15px 8px; }
      .action-icon { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center;
        color: var(--byd-accent); background: color-mix(in srgb, var(--byd-accent) 13%, transparent); }
      .action-icon ha-icon { --mdc-icon-size: 22px; }
      .action-btn:hover .action-icon { background: color-mix(in srgb, var(--byd-accent) 22%, transparent); }
      .action-btn:disabled { opacity: .38; cursor: not-allowed; transform: none; }

      /* 车辆顶视图 */
      .vehicle-hero { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; }
      .topcar-wrap { width: 112px; flex: none; }
      .topcar { width: 100%; height: auto; display: block; }
      .marker { fill: var(--byd-good); transition: fill .3s ease; }
      .marker.open { fill: var(--byd-warn); filter: drop-shadow(0 0 4px var(--byd-warn)); }
      .vehicle-lock { flex: 1 1 220px; }

      /* 胎压 */
      .tire-layout { display: grid; grid-template-columns: minmax(0, 1fr) 104px minmax(0, 1fr); gap: 12px; align-items: center; }
      .tire-col { display: grid; gap: 10px; }
      .tire-car svg { width: 100%; height: auto; display: block; }
      .tire { padding: 12px 10px; border-radius: 14px; text-align: center;
        background: color-mix(in srgb, var(--secondary-background-color) 60%, transparent);
        border: 1px solid var(--byd-border); border-top: 3px solid var(--byd-good); }
      .tire-good { border-top-color: var(--byd-good); }
      .tire-warn { border-top-color: var(--byd-warn); background: color-mix(in srgb, var(--byd-warn) 8%, transparent); }
      .tire-critical { border-top-color: var(--byd-bad); background: color-mix(in srgb, var(--byd-bad) 10%, transparent); }
      .tire-label { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: var(--secondary-text-color); }
      .tire-label ha-icon { --mdc-icon-size: 14px; }
      .tire-value { font-size: 21px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; }
      .tire-value small { font-size: 10px; font-weight: 400; color: var(--secondary-text-color); }
      .tire-status { font-size: 10px; color: var(--secondary-text-color); margin-top: 2px; }

      /* 定位 */
      .location-card { display: flex; align-items: center; gap: 18px; }
      .radar { position: relative; width: 76px; height: 76px; flex: none; border-radius: 50%; display: grid; place-items: center;
        color: var(--byd-accent); background: color-mix(in srgb, var(--byd-accent) 12%, transparent);
        border: 1px solid color-mix(in srgb, var(--byd-accent) 35%, transparent); }
      .radar ha-icon { --mdc-icon-size: 34px; }
      .radar-ring { position: absolute; inset: 4px; border-radius: 50%; border: 1px solid var(--byd-accent); opacity: .35;
        animation: bydRadar 2.4s ease-out infinite; }
      @keyframes bydRadar { 0% { transform: scale(.65); opacity: .55; } 100% { transform: scale(1.35); opacity: 0; } }
      .location-info { flex: 1 1 180px; min-width: 0; }
      .coords { display: flex; gap: 16px; flex-wrap: wrap; font-size: 12px; color: var(--secondary-text-color); margin-bottom: 4px; }
      .coords b { color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
      .footnote { margin-top: 12px; line-height: 1.6; }

      /* 二次确认弹窗 */
      .modal-backdrop { position: fixed; inset: 0; background: rgba(4,10,22,.65); backdrop-filter: blur(4px);
        display: flex; align-items: center; justify-content: center; z-index: 9999; padding: 16px; }
      .modal { background: var(--card-background-color, #fff); color: var(--primary-text-color); padding: 22px;
        border-radius: 18px; width: min(340px, 100%); box-shadow: 0 24px 60px rgba(0,0,0,.45);
        border: 1px solid var(--byd-border); }
      .modal-icon { width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center;
        color: var(--byd-warn); background: color-mix(in srgb, var(--byd-warn) 14%, transparent); }
      .modal-icon ha-icon { --mdc-icon-size: 24px; }
      .modal-title { font-size: 16px; font-weight: 800; margin-top: 12px; }
      .modal-text { font-size: 13px; color: var(--secondary-text-color); margin-top: 6px; line-height: 1.5; }
      .modal .chip-row { margin-top: 18px; justify-content: flex-end; }

      @media (max-width: 560px) {
        .hero-body { grid-template-columns: 1fr; }
        .hero-title { font-size: 21px; }
        .hero-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .tire-layout { grid-template-columns: 1fr 1fr; }
        .tire-car { display: none; }
        .tab span { font-size: 11px; }
        .tab { padding: 8px 9px; }
      }
    `;
  }
}

class BydChinaCardEditor extends HTMLElement {
  constructor() {
    super();
    this._config = {};
    this._hass = null;
    this.shadowRootEl = this.attachShadow({ mode: 'open' });
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  get value() {
    return this._config;
  }

  _render() {
    const hass = this._hass;
    const entities = Object.keys(hass?.states || {});
    const pick = (label, key, domainFilter = '') => `
      <label>${label}
        <select data-key="${key}">
          <option value="">自动识别</option>
          ${entities.filter((id) => !domainFilter || id.startsWith(domainFilter + '.')).map((id) =>
            `<option value="${esc(id)}" ${this._config.entities?.[key] === id ? 'selected' : ''}>${esc(id)}</option>`).join('')}
        </select>
      </label>`;
    this.shadowRootEl.innerHTML = `<style>
      .wrap { display: grid; gap: 10px; padding: 8px 0; font-size: 13px; }
      label { display: grid; gap: 4px; color: var(--primary-text-color); }
      input, select { padding: 6px 8px; border-radius: 6px; border: 1px solid var(--divider-color);
        background: var(--card-background-color); color: var(--primary-text-color); }
      .tabs { display: flex; flex-wrap: wrap; gap: 8px; }
      .tabs label { display: inline-flex; align-items: center; gap: 4px; }
    </style>
    <div class="wrap">
      <label>标题<input data-root="title" value="${esc(this._config.title || '')}" placeholder="留空则显示车牌号"></label>
      <label>设备前缀（多辆车时指定）<input data-root="device_prefix" value="${esc(this._config.device_prefix || '')}" placeholder="如 hu_afn5292"></label>
      <div class="tabs">${TABS.map((t) => `
        <label><input type="checkbox" data-tab="${t.id}" ${(this._config.tabs || TABS.map((x) => x.id)).includes(t.id) ? 'checked' : ''}> ${t.label}</label>`).join('')}</div>
      ${pick('自定义电池电量实体', 'battery_level', 'sensor')}
      ${pick('自定义续航实体', 'ev_range', 'sensor')}
      ${pick('自定义设备定位实体', 'tracker', 'device_tracker')}
      ${pick('自定义空调实体', 'climate', 'climate')}
    </div>`;
    this.shadowRootEl.querySelectorAll('[data-root]').forEach((el) => {
      el.addEventListener('input', () => {
        const v = el.value.trim();
        if (v) this._config[el.dataset.root] = v;
        else delete this._config[el.dataset.root];
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
      });
    });
    this.shadowRootEl.querySelectorAll('[data-tab]').forEach((el) => {
      el.addEventListener('change', () => {
        const all = this._config.tabs || TABS.map((x) => x.id);
        const set = new Set(all);
        if (el.checked) set.add(el.dataset.tab); else set.delete(el.dataset.tab);
        this._config.tabs = TABS.map((x) => x.id).filter((id) => set.has(id));
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
      });
    });
    this.shadowRootEl.querySelectorAll('[data-key]').forEach((el) => {
      el.addEventListener('change', () => {
        this._config.entities = { ...(this._config.entities || {}) };
        if (el.value) this._config.entities[el.dataset.key] = el.value;
        else delete this._config.entities[el.dataset.key];
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
      });
    });
  }
}

if (!customElements.get(CARD_TAG)) customElements.define(CARD_TAG, BydChinaCard);
if (!customElements.get(`${CARD_TAG}-editor`)) customElements.define(`${CARD_TAG}-editor`, BydChinaCardEditor);

console.info(`BYD China card ${CARD_VERSION} loaded`);

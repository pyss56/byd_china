/**
 * BYD China 车辆仪表板卡片 (Lovelace card)
 * 依赖：pyss56/byd_china Home Assistant 集成
 * 布局参考：lovelace-car-card / BYD-CARD / vehicle-status-card 的通用车机仪表盘范式，
 * 实体映射完全基于 byd_china 集成实际生成的实体，不依赖第三方 CDN 或地图 API Key。
 */

const CARD_VERSION = '2026.12.29.2';
const CARD_TAG = 'byd-china-card';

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
      this._tab = this._config.default_tab && this._config.tabs.includes(this._config.default_tab)
        ? this._config.default_tab : this._config.tabs[0];
    }
    this.render();
  }

  set hass(hass) {
    this._hass = hass;
    this.render();
  }

  getCardSize() {
    return 7;
  }

  static getStubConfig() {
    return { type: `custom:${CARD_TAG}`, title: '我的比亚迪', tabs: TABS.map((t) => t.id) };
  }

  _allEntities() {
    return this._hass?.states || {};
  }

  _inferPrefix(states) {
    if (this._config.device_prefix) return String(this._config.device_prefix);
    const ids = Object.keys(states).filter((id) => ENTITY_MAP.battery_level.suffixes.some((s) => id.endsWith(s)));
    if (ids.length) return ids[0].split('.')[1].replace(/_[^_]+$/, '');
    const bydIds = Object.keys(states).filter((id) => id.includes('_vin'));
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
    if (!candidates.length && prefix) {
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
    const evRange = this._state('ev_range');
    const plate = this._state('title')?.state || this._config.title || '比亚迪车辆';
    const charging = isCharging(this._state('charging_state'));
    const updated = relativeTime(this._state('last_updated'));
    const color = battery !== null && battery <= 20 ? 'var(--error-color, #ef5350)' : 'var(--success-color, #4caf50)';
    return `
      <div class="hero">
        <div class="hero-top">
          <div>
            <div class="plate">${esc(plate)}</div>
            <div class="subtitle">${esc(this._state('car_type')?.state || 'BYD China')} · 更新于 ${esc(updated)}</div>
          </div>
          <div class="battery-badge" style="--badge:${color}">
            <ha-icon icon="${batteryIcon(battery)}"></ha-icon>
            <span>${battery === null ? '--' : Math.round(battery)}%</span>
            ${charging ? '<span class="charging">充电中</span>' : ''}
          </div>
        </div>
        <div class="hero-visual">
          <svg viewBox="0 0 420 145" class="car-svg" aria-hidden="true">
            <defs>
              <linearGradient id="bydBody" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--primary-color, #41bdf5)" stop-opacity="0.42"/>
                <stop offset="100%" stop-color="var(--primary-color, #41bdf5)" stop-opacity="0.08"/>
              </linearGradient>
            </defs>
            <path d="M28 102 Q34 72 76 66 L126 40 Q145 28 185 28 L268 28 Q300 28 324 50 L362 68 Q392 74 396 100 L392 115 Q390 122 380 122 L352 122
                     M 68 122 L40 122 Q30 122 28 115 Z" fill="url(#bydBody)" stroke="var(--primary-color, #41bdf5)" stroke-width="2.5"/>
            <path d="M138 44 L182 34 L246 34 L246 62 L118 62 Z" fill="var(--secondary-background-color, #0001)" opacity="0.5"/>
            <path d="M256 34 Q288 34 312 54 L318 62 L256 62 Z" fill="var(--secondary-background-color, #0001)" opacity="0.5"/>
            <circle cx="98" cy="118" r="20" fill="var(--card-background-color)" stroke="var(--primary-color)" stroke-width="3"/>
            <circle cx="98" cy="118" r="8" fill="var(--primary-color)" opacity="0.5"/>
            <circle cx="326" cy="118" r="20" fill="var(--card-background-color)" stroke="var(--primary-color)" stroke-width="3"/>
            <circle cx="326" cy="118" r="8" fill="var(--primary-color)" opacity="0.5"/>
            <rect x="358" y="82" width="26" height="8" rx="4" fill="#ffd54f" opacity="0.85"/>
            <rect x="30" y="84" width="22" height="8" rx="4" fill="#ef5350" opacity="0.85"/>
          </svg>
          <div class="hero-metrics">
            <div class="metric"><ha-icon icon="${ICON.ev}"></ha-icon><div><b>${fmt(evRange)}</b><small> km 续航</small></div></div>
            <div class="metric"><ha-icon icon="${ICON.odometer}"></ha-icon><div><b>${fmt(this._state('odometer'))}</b><small> km 总里程</small></div></div>
            <div class="metric"><ha-icon icon="${ICON.speed}"></ha-icon><div><b>${fmt(this._state('speed'))}</b><small> km/h · ${esc(this._state('power_gear')?.state || '--')}</small></div></div>
          </div>
        </div>
        ${this._renderAlerts()}
      </div>`;
  }

  _renderAlerts() {
    const active = WARNING_KEYS.filter((key) => stateLevel(this._findBySuffix('sensor', key)) === 'warn');
    if (!active.length) return '';
    return `<div class="alert-ribbon"><ha-icon icon="${ICON.warning}"></ha-icon><span>异常提醒：${active.map((k) => esc(WARNING_LABELS[k] || k)).join('、')}</span></div>`;
  }

  _renderTabs() {
    return `<div class="tabs">${TABS.filter((t) => this._config.tabs.includes(t.id)).map((t) => `
      <button class="tab ${this._tab === t.id ? 'active' : ''}" data-action="tab" data-arg="${t.id}">
        <ha-icon icon="${t.icon}"></ha-icon><span>${t.label}</span>
      </button>`).join('')}</div>`;
  }

  _metricTile(icon, label, stateObj, suffix = '') {
    return `<div class="tile"><ha-icon icon="${icon}"></ha-icon><div class="tile-label">${label}</div>
      <div class="tile-value">${esc(stateObj?.state ?? '--')}<small>${esc(suffix || unit(stateObj))}</small></div></div>`;
  }

  _statusTile(icon, label, stateObj) {
    const lvl = stateLevel(stateObj);
    return `<div class="tile status-${lvl}"><ha-icon icon="${icon}"></ha-icon>
      <div class="tile-label">${label}</div><div class="tile-value">${esc(stateObj?.state ?? '--')}</div></div>`;
  }

  _renderSummary() {
    const battery = num(this._state('battery_level'));
    const pct = battery === null ? 0 : Math.min(100, Math.max(0, battery));
    const chargingState = this._state('charging_state');
    const chargeTime = (() => {
      const h = num(this._state('charge_remaining_hours')) || 0;
      const m = num(this._state('charge_remaining_minutes')) || 0;
      return h || m ? `${h} 小时 ${m} 分` : '--';
    })();
    return `<div class="panel">
      <div class="battery-card">
        <div class="row"><span>动力电池</span><b>${battery === null ? '--' : Math.round(battery)}%</b></div>
        <div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="row muted"><span>充电状态：${esc(chargingState?.state || '--')}</span><span>功率：${fmt(this._state('charging_power'))} kW</span><span>剩余：${chargeTime}</span></div>
      </div>
      <div class="grid">
        ${this._metricTile(ICON.ev, '纯电续航', this._state('ev_range'))}
        ${this._metricTile(ICON.fuel, '燃油续航', this._state('fuel_range'))}
        ${this._metricTile(ICON.fuel, '油量', this._state('fuel_level'))}
        ${this._metricTile(ICON.odometer, '总里程', this._state('odometer'))}
        ${this._metricTile(ICON.speed, '当前车速', this._state('speed'))}
        ${this._metricTile('mdi:car-shift-pattern', '挡位', this._state('power_gear'))}
        ${this._metricTile('mdi:lightning-bolt', '近 50km 电耗', this._state('recent_electric'))}
        ${this._metricTile('mdi:gas-station', '近 50km 油耗', this._state('recent_fuel'))}
      </div>
      <div class="section-title">系统状态</div>
      <div class="grid status-grid">${WARNING_KEYS.map((k) => this._statusTile('mdi:shield-check', WARNING_LABELS[k], this._findBySuffix('sensor', k))).join('')}</div>
    </div>`;
  }

  _renderClimate() {
    const climate = this._state('climate');
    const attrs = climate?.attributes || {};
    const modes = attrs.hvac_modes || ['off', 'cool', 'heat', 'auto'];
    return `<div class="panel">
      <div class="climate-hero">
        <div><div class="section-title">座舱空调</div>
          <div class="climate-temp">${attrs.temperature !== undefined ? `${attrs.temperature}°C` : '--'}</div>
          <div class="muted">当前状态：${esc(climate?.state || '--')} · 车内温度：${esc(attrs.current_temperature ?? '--')}°C</div>
        </div>
        <div class="climate-actions">
          <button class="btn" data-action="climate_power" data-arg="on" data-confirm="确认开启空调？"><ha-icon icon="mdi:power"></ha-icon>开启</button>
          <button class="btn" data-action="climate_power" data-arg="off"><ha-icon icon="mdi:power-off"></ha-icon>关闭</button>
          <button class="btn" data-action="climate_temp" data-arg="-1"><ha-icon icon="mdi:minus"></ha-icon>降温</button>
          <button class="btn" data-action="climate_temp" data-arg="1"><ha-icon icon="mdi:plus"></ha-icon>升温</button>
        </div>
      </div>
      <div class="section-title">模式</div>
      <div class="chip-row">${modes.map((m) => `<button class="chip ${climate?.state === m ? 'active' : ''}" data-action="climate_mode" data-arg="${esc(m)}">${esc(m)}</button>`).join('')}</div>
      <div class="section-title">温控与政策</div>
      <div class="grid">
        ${this._metricTile('mdi:flash', '充电功率', this._state('charging_power'))}
        ${this._statusTile('mdi:thermometer', '发动机冷却液', this._findBySuffix('sensor', 'ect'))}
        ${this._statusTile('mdi:engine', '发动机状态', this._findBySuffix('sensor', 'engine_status'))}
        ${this._statusTile('mdi:fan', '动力电池状态', this._findBySuffix('sensor', 'power_battery_status'))}
      </div>
    </div>`;
  }

  _renderVehicle() {
    return `<div class="panel">
      <div class="section-title">车门 / 后备箱 / 天窗</div>
      <div class="grid status-grid">${DOOR_KEYS.map(([k, label]) =>
        this._statusTile(ICON.door, label, this._findBySuffix('sensor', k))).join('')}</div>
      <div class="section-title">车窗</div>
      <div class="grid status-grid">${WINDOW_KEYS.map(([k, label]) =>
        this._statusTile(ICON.window, label, this._findBySuffix('sensor', k))).join('')}</div>
      <div class="section-title">门锁</div>
      <div class="grid status-grid">${LOCK_KEYS.map(([k, label]) =>
        this._statusTile(ICON.lock, label, this._findBySuffix('sensor', k))).join('')}</div>
      <div class="section-title">中央门锁</div>
      <div class="chip-row">
        <button class="btn" data-action="lock" data-arg="lock"><ha-icon icon="${ICON.lock}"></ha-icon>上锁</button>
        <button class="btn" data-action="lock" data-arg="unlock" data-confirm="确认解锁车辆？"><ha-icon icon="${ICON.unlock}"></ha-icon>解锁</button>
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
    return `<div class="panel">
      <div class="section-title">四轮胎压 · 系统状态：${esc(this._findBySuffix('sensor', 'tire_pressure_system')?.state || '--')}</div>
      <div class="tire-layout">
        <div class="tire-car">
          <svg viewBox="0 0 120 220" aria-hidden="true">
            <rect x="36" y="16" width="48" height="188" rx="24" fill="var(--secondary-background-color)" stroke="var(--primary-color)" stroke-width="2"/>
            <rect x="46" y="48" width="28" height="120" rx="12" fill="var(--primary-color)" opacity="0.18"/>
          </svg>
        </div>
        <div class="tire-grid">${TIRE_KEYS.map(([k, label]) => {
          const pressure = this._findBySuffix('sensor', `${k}_tire_pressure`);
          const status = this._findBySuffix('sensor', `${k}_tire_status`);
          const lvl = this._tireLevel(status, pressure);
          return `<div class="tire tire-${lvl}">
            <div class="tire-label">${label}</div>
            <div class="tire-value">${fmt(pressure)} <small>${esc(unitText)}</small></div>
            <div class="tire-status">${esc(status?.state || '--')}</div>
          </div>`;
        }).join('')}</div>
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
    const link = pLat !== undefined && pLon !== undefined && pLat !== null && pLon !== null
      ? `https://www.openstreetmap.org/?mlat=${pLat}&mlon=${pLon}#map=16/${pLat}/${pLon}` : '';
    return `<div class="panel">
      <div class="location-card">
        <ha-icon icon="${ICON.location}" class="big-icon"></ha-icon>
        <div>
          <div class="section-title">车辆位置</div>
          <div>状态：${esc(tracker?.state || '--')}</div>
          <div class="muted">纬度：${pLat ?? '--'} · 经度：${pLon ?? '--'}</div>
          <div class="muted">GPS 更新：${esc(relativeTime(this._state('gps_last_updated')))}</div>
        </div>
      </div>
      <div class="chip-row">
        ${link ? `<a class="btn" href="${link}" target="_blank" rel="noopener"><ha-icon icon="mdi:map"></ha-icon>在地图中查看</a>` : '<span class="muted">暂无 GPS 数据</span>'}
        <button class="btn" data-action="press" data-arg="btn_find_car"><ha-icon icon="mdi:car-search"></ha-icon>寻车</button>
      </div>
      <div class="muted footnote">不依赖任何地图 API Key；点击外部地图链接将在新标签页打开 OpenStreetMap，仅传递经纬度坐标。</div>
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
      <div class="section-title">远程控制（由比亚迪云端执行，可能需要数秒）</div>
      <div class="action-grid">${actions.map(([key, label, icon, confirm]) => {
        const entity = this._state(key);
        return `<button class="action-btn" data-action="press" data-arg="${key}" data-confirm="${esc(confirm)}"
          ${entity ? '' : 'disabled'}><ha-icon icon="${icon}"></ha-icon><span>${label}</span></button>`;
      }).join('')}</div>
      <div class="muted footnote">解锁/开后备箱/开空调需二次确认；实际控车还需比亚迪 App 的 6 位控制 PIN 由云端校验。</div>
    </div>`;
  }

  _renderConfirm() {
    if (!this._confirm) return '';
    return `<div class="modal-backdrop">
      <div class="modal">
        <div class="section-title">操作确认</div>
        <div>${esc(this._confirm.text)}</div>
        <div class="chip-row">
          <button class="btn danger" data-action="confirm_yes">确认</button>
          <button class="btn" data-action="confirm_no">取消</button>
        </div>
      </div>
    </div>`;
  }

  render() {
    if (!this._hass) return;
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
  }

  _styles() {
    return `
      :host { display: block; font-family: var(--primary-font-family, system-ui, sans-serif); }
      ha-card { padding: 16px; overflow: hidden; box-sizing: border-box; }
      .hero { border-radius: 14px; padding: 14px 16px; background: linear-gradient(145deg,
        color-mix(in srgb, var(--primary-color) 14%, var(--secondary-background-color)),
        var(--secondary-background-color)); }
      .hero-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
      .plate { font-size: 20px; font-weight: 700; letter-spacing: .5px; color: var(--primary-text-color); }
      .subtitle, .muted { font-size: 12px; color: var(--secondary-text-color); }
      .battery-badge { display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; border-radius: 999px;
        background: color-mix(in srgb, var(--badge) 18%, transparent); color: var(--badge); font-weight: 700; white-space: nowrap; }
      .battery-badge ha-icon { --mdc-icon-size: 20px; }
      .charging { font-size: 11px; margin-left: 4px; }
      .hero-visual { display: flex; align-items: center; gap: 14px; margin-top: 6px; flex-wrap: wrap; }
      .car-svg { width: 260px; max-width: 100%; height: auto; flex: 1 1 220px; }
      .hero-metrics { display: flex; gap: 14px; flex-wrap: wrap; }
      .metric { display: flex; align-items: center; gap: 6px; color: var(--primary-text-color); }
      .metric ha-icon { color: var(--primary-color); }
      .metric b { font-size: 18px; }
      .metric small { display: block; font-size: 11px; color: var(--secondary-text-color); }
      .alert-ribbon { margin-top: 10px; padding: 7px 10px; border-radius: 8px; font-size: 12px;
        background: color-mix(in srgb, var(--error-color, #ef5350) 16%, transparent); color: var(--error-color, #ef5350);
        display: flex; align-items: center; gap: 6px; }
      .tabs { display: flex; gap: 4px; margin: 14px 0; overflow-x: auto; border-bottom: 1px solid var(--divider-color); }
      .tab { flex: 1 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 4px;
        background: none; border: none; border-bottom: 2px solid transparent; padding: 8px 10px;
        color: var(--secondary-text-color); cursor: pointer; font-size: 13px; white-space: nowrap; }
      .tab.active { color: var(--primary-color); border-bottom-color: var(--primary-color); font-weight: 600; }
      .tab ha-icon, .btn ha-icon, .chip ha-icon, .action-btn ha-icon { --mdc-icon-size: 18px; }
      .section-title { font-size: 13px; font-weight: 600; color: var(--primary-text-color); margin: 14px 0 8px; }
      .panel:first-of-type .section-title { margin-top: 0; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
      .tile { padding: 10px; border-radius: 10px; background: var(--secondary-background-color); }
      .tile ha-icon { color: var(--primary-color); }
      .tile-label { font-size: 11px; color: var(--secondary-text-color); margin-top: 3px; }
      .tile-value { font-size: 15px; font-weight: 600; color: var(--primary-text-color); margin-top: 2px; word-break: break-all; }
      .tile-value small { font-size: 10px; font-weight: 400; color: var(--secondary-text-color); margin-left: 2px; }
      .status-good { border-left: 3px solid var(--success-color, #4caf50); }
      .status-warn { border-left: 3px solid var(--warning-color, #ff9800); }
      .status-unknown { border-left: 3px solid var(--disabled-text-color, #999); }
      .battery-card { padding: 12px; border-radius: 10px; background: var(--secondary-background-color); }
      .row { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; font-weight: 600; }
      .row.muted { font-weight: 400; flex-wrap: wrap; margin-top: 8px; }
      .progress { height: 9px; border-radius: 6px; background: color-mix(in srgb, var(--primary-text-color) 12%, transparent);
        overflow: hidden; margin-top: 8px; }
      .progress-fill { height: 100%; background: linear-gradient(90deg, var(--primary-color), var(--success-color, #4caf50)); border-radius: 6px; }
      .climate-hero { display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap;
        padding: 12px; border-radius: 10px; background: var(--secondary-background-color); }
      .climate-temp { font-size: 30px; font-weight: 700; color: var(--primary-color); }
      .climate-actions, .chip-row { display: flex; gap: 8px; flex-wrap: wrap; }
      .btn, .chip, .action-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        padding: 8px 14px; border-radius: 8px; border: 1px solid var(--divider-color);
        background: var(--secondary-background-color); color: var(--primary-text-color);
        cursor: pointer; text-decoration: none; font-size: 13px; }
      .btn:hover, .chip:hover, .action-btn:hover { border-color: var(--primary-color); color: var(--primary-color); }
      .chip.active { background: var(--primary-color); color: #fff; border-color: var(--primary-color); }
      .btn.danger { background: var(--error-color, #ef5350); color: #fff; border-color: transparent; }
      .action-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 8px; }
      .action-btn { flex-direction: column; padding: 14px 8px; }
      .action-btn:disabled { opacity: .4; cursor: not-allowed; }
      .tire-layout { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
      .tire-car { width: 100px; flex: 0 0 100px; }
      .tire-car svg { width: 100%; height: auto; }
      .tire-grid { flex: 1 1 260px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
      .tire { padding: 12px; border-radius: 10px; background: var(--secondary-background-color); text-align: center; }
      .tire-good { border-top: 3px solid var(--success-color, #4caf50); }
      .tire-warn { border-top: 3px solid var(--warning-color, #ff9800); }
      .tire-critical { border-top: 3px solid var(--error-color, #ef5350); }
      .tire-label { font-size: 12px; color: var(--secondary-text-color); }
      .tire-value { font-size: 20px; font-weight: 700; margin-top: 4px; }
      .tire-value small { font-size: 11px; font-weight: 400; }
      .tire-status { font-size: 11px; color: var(--secondary-text-color); margin-top: 2px; }
      .location-card { display: flex; gap: 14px; align-items: center; padding: 12px; border-radius: 10px;
        background: var(--secondary-background-color); }
      .big-icon { --mdc-icon-size: 40px; color: var(--primary-color); }
      .footnote { margin-top: 10px; line-height: 1.5; }
      .modal-backdrop { position: fixed; inset: 0; background: #0008; display: flex; align-items: center;
        justify-content: center; z-index: 9999; }
      .modal { background: var(--card-background-color); color: var(--primary-text-color); padding: 20px;
        border-radius: 12px; min-width: 240px; max-width: 90vw; box-shadow: 0 8px 30px #0004; }
      .modal .chip-row { margin-top: 14px; justify-content: flex-end; }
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

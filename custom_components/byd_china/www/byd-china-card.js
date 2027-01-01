/**
 * BYD China 车辆仪表板卡片 (Lovelace card)
 * 依赖：pyss56/byd_china Home Assistant 集成
 * 视觉参考：BYD 3D Card / Volvo Car Card / vehicle-status-card 的车况仪表盘范式，
 * 实体映射完全基于 byd_china 集成实际生成的实体，不依赖第三方 CDN 或地图 API Key。
 */

const CARD_VERSION = '2027.01.01.7';
// 自动周期拉取间隔：5 分钟（只读调用 byd_china.fetch_realtime）
const AUTO_REFRESH_MS = 5 * 60 * 1000;
const CARD_TAG = 'byd-china-card';
const SITE_CONFIG_URL = '/api/byd_china/site_config';
// 平板及以上（视口宽度 ≥ 700px）启用「双页签滑动窗口」：一屏显示相邻两个页签，左右滑动一次移动一格
const TABLET_MEDIA = '(min-width: 700px)';
const PAGER_GAP = 16; // 与 .track 的 gap 保持一致
const PAGER_SWIPE_THRESHOLD = 20; // 横向滑动超过该像素数即切到相邻一组（「少量滑动」即可换页）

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
  { id: 'car', label: '概览', icon: 'mdi:car-electric' },
  { id: 'actions', label: '控制', icon: 'mdi:remote' },
  { id: 'summary', label: '数据', icon: 'mdi:chart-bar' },
  { id: 'vehicle', label: '车辆', icon: 'mdi:car-door' },
  { id: 'settings', label: '设置', icon: 'mdi:cog-outline' },
];

// HA 原生多视图模式（header_tabs: true）：各页签对应的仪表板视图 path，
// 标题栏页签点击后导航到 /<view_base>/<path>（默认 view_base = byd）
const VIEW_PATHS_DEFAULT = {
  car: 'byd',
  actions: 'control',
  summary: 'data',
  vehicle: 'vehicle',
  settings: 'settings',
};

// 设置页/链接等默认值（可通过卡片配置或设置页（localStorage）覆盖）
const DEFAULT_MAP_URL = '/map/map';
const DEFAULT_FUEL_KWH_RATIO = 3.5; // 官方综合能耗换算：1 L 燃油 ≈ 3.5 kWh 电
const DEFAULT_HOME_MARGIN_M = 50;    // 在家判定余量：zone.home 半径 + 余量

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
  // HA 脚本：手机桌面快捷方式 / 卡片共用同一个一键备车入口
  precondition: { domain: 'script', suffixes: ['byd_precondition'] },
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
];
// 后备箱与天窗不属于四门：单独成行，保证 车门/车窗/门锁 三行四列对齐
const BODY_KEYS = [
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

// 无有效数值/状态时统一显示中划线，避免把 unknown / unavailable / null 原样透出。
function cleanState(raw) {
  const s = String(raw ?? '').trim();
  if (!s || s === 'unknown' || s === 'unavailable' || s === 'None' || s === 'null') return '--';
  return s;
}

const HVAC_LABELS = {
  off: '关闭',
  heat_cool: '自动',
  cool: '制冷',
  heat: '制热',
  auto: '自动',
  dry: '除湿',
  fan_only: '送风',
};

function hvacLabel(mode) {
  const s = String(mode ?? '').trim().toLowerCase();
  return HVAC_LABELS[s] || cleanState(mode);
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

// 与 HA 区域判定一致的球面距离（米）；HA device_tracker 的 home/not_home 即按 zone.home 半径判断
function distanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function formatDistance(m) {
  if (!Number.isFinite(m)) return '--';
  return m < 1000 ? `约 ${Math.round(m)} 米` : `约 ${(m / 1000).toFixed(2)} 公里`;
}

// WGS-84 -> GCJ-02：BYD 原始 GPS 已是 GCJ-02；若从 device_tracker (WGS-84) 回退则需转换后才能用于高德逆地理编码
function wgs84ToGcj02(lat, lon) {
  const outOfChina = (l, g) => !(g > 72.004 && g < 137.8347 && l > 0.8293 && l < 55.8271);
  if (outOfChina(lat, lon)) return [lat, lon];
  const tLat = (x, y) => {
    let r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
    r += ((20 * Math.sin(y * Math.PI) + 40 * Math.sin((y / 3) * Math.PI)) * 2) / 3;
    r += ((160 * Math.sin((y / 12) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30)) * 2) / 3;
    return r;
  };
  const tLon = (x, y) => {
    let r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
    r += ((20 * Math.sin(x * Math.PI) + 40 * Math.sin((x / 3) * Math.PI)) * 2) / 3;
    r += ((150 * Math.sin((x / 12) * Math.PI) + 300 * Math.sin((x / 30) * Math.PI)) * 2) / 3;
    return r;
  };
  const A = 6378245.0;
  const EE = 0.00669342162296594323;
  let dLat = tLat(lon - 105, lat - 35);
  let dLon = tLon(lon - 105, lat - 35);
  const radLat = (lat / 180) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180) / (((A * (1 - EE)) / (magic * sqrtMagic)) * Math.PI);
  dLon = (dLon * 180) / ((A / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return [lat + dLat, lon + dLon];
}

const AMAP_GEOCODE_TTL_MS = 30 * 60 * 1000;
const AMAP_GEOCODE_CACHE_PREFIX = 'byd-china-card:geocode:';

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
    this._site = {};
    this._hass = null;
    this._tab = null;
    this._confirm = null;
    this._pop = null;
    this._touch = null;
    this._lockOverride = null;
    this._syncing = false;
    this._syncPending = false;
    this._syncSeq = 0;
    this._syncTimers = [];
    this._lastSync = 0;
    this._autoTimer = null;
    this._autoInitTimer = null;
    this._deviceId = undefined;
    this._feedback = null;
    this._feedbackTimer = null;
    this._trend = { loading: false, data: null, ts: 0, err: null };
    this._boundClick = this._onClick.bind(this);
    this._boundPrefChange = this._onPrefChange.bind(this);
    this._boundTouchStart = this._onTouchStart.bind(this);
    this._boundTouchEnd = this._onTouchEnd.bind(this);
    this._geocode = null;
    this._geocodeSeq = 0;
    this._amapPromise = null;
    this._amapCfg = null;
    this._locMap = null;
    this._locMapHost = null;
    this._locMapMarker = null;
    this._locMapSeq = 0;
    this._locMapPos = '';
    this._locMapDark = null;
    this._prefs = null;
    this._siteLoaded = false;
    this._siteLoading = false;
    this._siteRetryAt = 0;
    // 平板双页签滑动窗口状态
    this._pair = null;           // 当前左列页签下标（0..n-2）；null 表示尚未解析
    this._drag = null;           // 横向拖拽手势状态
    this._renderDeferred = false; // 拖拽期间收到的重绘请求，松手后再渲染
    this._suppressClickUntil = 0; // 拖拽结束后短暂抑制 click，避免误触发按钮
    this._wheelAcc = 0;
    this._wheelNextAt = 0;
    this._mql = null;
    this._pagerRO = null;
    this._boundPointerDown = this._onPointerDown.bind(this);
    this._boundPointerMove = this._onPointerMove.bind(this);
    this._boundPointerUp = this._onPointerUp.bind(this);
    this._boundPointerCancel = this._onPointerCancel.bind(this);
    this._boundWheel = this._onWheel.bind(this);
    this._boundKeyDown = this._onKeyDown.bind(this);
    this._boundMqChange = this._onMqChange.bind(this);
    this._nativeTabStyle = null;   // header_tabs 模式下注入 hui-root 的样式（隐藏 HA 原生页签条）
    this._nativeTabTimer = null;
  }

  setConfig(config) {
    if (!config || typeof config !== 'object') throw new Error('BYD China 卡片配置无效');
    const tabs = Array.isArray(config.tabs)
      ? config.tabs.filter((id) => TABS.some((t) => t.id === id))
      : TABS.map((t) => t.id);
    const viewPaths = { ...VIEW_PATHS_DEFAULT, ...(config.view_paths && typeof config.view_paths === 'object' ? config.view_paths : {}) };
    this._config = { ...config, tabs: tabs.length ? tabs : TABS.map((t) => t.id), view_paths: viewPaths };
    if (!this._tab || !this._config.tabs.includes(this._tab)) {
      let stored = '';
      try { stored = localStorage.getItem(this._storageKey()) || ''; } catch (_) { /* ignore */ }
      const preferred = this._config.default_tab || stored;
      this._tab = this._config.tabs.includes(preferred) ? preferred : this._config.tabs[0];
    }
    this.render();
  }

  // 站点配置（车图路径 / 一键备车脚本）由 HA 鉴权接口提供：
  // 必须走 hass.callApi（自动带 Authorization 头）；裸 fetch 同源请求没有认证信息会 401，导致车图丢失
  async _loadSiteConfig() {
    if (this._siteLoaded || this._siteLoading) return;
    if (!this._hass || typeof this._hass.callApi !== 'function') return;
    if (this._siteRetryAt && Date.now() < this._siteRetryAt) return;
    this._siteLoading = true;
    try {
      const data = await this._hass.callApi('GET', 'byd_china/site_config');
      if (data && typeof data === 'object') this._site = data;
      this._siteLoaded = true;
    } catch (_) {
      this._siteRetryAt = Date.now() + 15000;
    } finally {
      this._siteLoading = false;
    }
    this.render();
  }

  get _heroImg() {
    return String(this._config.hero_img || this._site.hero_img || '');
  }

  get _preconditionScript() {
    return String(this._config.precondition_script || this._site.precondition_script || 'script.byd_precondition');
  }

  _heroMask() {
    const img = this._heroImg;
    return img ? `url('${img}') center / 100% 100% no-repeat` : 'none';
  }

  connectedCallback() {
    this._watchViewport();
    this._loadSiteConfig();
    this._startAutoRefresh();
  }

  disconnectedCallback() {
    this._stopAutoRefresh();
    this._unwatchViewport();
    this._restoreNativeTabStrip();
  }

  // 监听视口跨过平板断点（手机 ↔ 平板切换布局）以及卡片尺寸变化（重算每列宽度）
  _watchViewport() {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    if (!this._mql) {
      this._mql = window.matchMedia(TABLET_MEDIA);
      this._mql.addEventListener?.('change', this._boundMqChange);
    }
    if (!this._pagerRO && typeof ResizeObserver !== 'undefined') {
      this._pagerRO = new ResizeObserver(() => this._layoutPager());
    }
  }

  _unwatchViewport() {
    if (this._mql) {
      this._mql.removeEventListener?.('change', this._boundMqChange);
      this._mql = null;
    }
    if (this._pagerRO) {
      this._pagerRO.disconnect();
      this._pagerRO = null;
    }
    this._drag = null;
  }

  _onMqChange() {
    this._drag = null;
    if (this.isConnected && this._hass) this.render();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (!this._siteLoaded && !this._siteLoading) this._loadSiteConfig();
    if (first && this.isConnected) this._maybeInitialRefresh();
    const sig = this._renderSignature();
    if (sig === this._lastSig) return;
    this._lastSig = sig;
    this.render();
  }

  // 周期只读拉取：每 5 分钟一次（页面隐藏时跳过），避免车辆数据停在集成 6 小时轮询的旧值
  _startAutoRefresh() {
    this._stopAutoRefresh();
    const timer = setInterval(() => this._autoTick(), AUTO_REFRESH_MS);
    timer?.unref?.();
    this._autoTimer = timer;
    this._maybeInitialRefresh();
  }

  _stopAutoRefresh() {
    if (this._autoTimer) { clearInterval(this._autoTimer); this._autoTimer = null; }
    if (this._autoInitTimer) { clearTimeout(this._autoInitTimer); this._autoInitTimer = null; }
  }

  // 首次挂载（或 hass 首次就绪）时，若距上次同步已超过 5 分钟，先静默拉一次
  _maybeInitialRefresh() {
    if (!this._hass || this._autoInitTimer) return;
    if (Date.now() - this._lastSync < AUTO_REFRESH_MS) return;
    const t = setTimeout(() => { this._autoInitTimer = null; this._autoTick(); }, 1200);
    t?.unref?.();
    this._autoInitTimer = t;
  }

  _autoTick() {
    if (!this._hass || this._syncing) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    this._autoRefresh();
  }

  // 静默刷新：只读拉取，不关闭弹层、不弹提示
  async _autoRefresh() {
    if (!this._hass || this._syncing) return 'busy';
    this._syncing = true;
    this._lastSync = Date.now();
    this.render();
    try {
      return await this._refreshVehicle();
    } catch (_) {
      return 'error';
    } finally {
      if (!this._syncPending) {
        this._syncing = false;
        this.render();
      }
    }
  }

  // 跟随 Home Assistant / App 的深浅色配置（hass.themes.darkMode 优先，退回系统配色偏好）
  _isDark() {
    const mode = this._hass?.themes?.darkMode;
    if (typeof mode === 'boolean') return mode;
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch (_) {
      return true;
    }
  }

  _renderSignature() {
    const states = this._allEntities();
    return JSON.stringify([
      this._isDark() ? 'dark' : 'light',
      Object.entries(states).map(([id, st]) => [
        id, st.state, st.attributes?.temperature,
        st.attributes?.current_temperature, st.attributes?.hvac_mode,
        st.attributes?.preset_mode, st.attributes?.fan_mode, st.attributes?.swing_mode,
        st.attributes?.unit_of_measurement,
        st.attributes?.latitude, st.attributes?.longitude, st.attributes?.in_zones, st.attributes?.radius,
        id.startsWith('zone.') ? st.attributes?.friendly_name : null,
      ]),
    ]);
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

  // ---------- 设置页偏好（localStorage，按车辆前缀隔离） ----------
  _prefKey() {
    return `byd-china-card:prefs:${this._config.device_prefix || this._inferPrefix(this._allEntities()) || 'default'}`;
  }

  _defaultPrefs() {
    return {
      map_url: this._config.map_url || DEFAULT_MAP_URL,
      fuel_kwh_ratio: Number(this._config.fuel_kwh_ratio) > 0 ? Number(this._config.fuel_kwh_ratio) : DEFAULT_FUEL_KWH_RATIO,
      home_margin_m: Number.isFinite(Number(this._config.home_margin_m)) ? Number(this._config.home_margin_m) : DEFAULT_HOME_MARGIN_M,
      trend_range: '24h',
      precondition: { temp: 25, cycle: '内循环', fan: '自动', duration: '10分钟' },
      ac: null,
    };
  }

  _loadPrefs() {
    if (this._prefs) return this._prefs;
    const base = this._defaultPrefs();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(this._prefKey()) || 'null'); } catch (_) { saved = null; }
    const prefs = { ...base, ...(saved && typeof saved === 'object' ? saved : {}) };
    prefs.precondition = { ...base.precondition, ...(saved?.precondition || {}) };
    if (!prefs.ac || typeof prefs.ac !== 'object') prefs.ac = null;
    // 远程空调只支持 10–30 分钟定时，兼容旧版记忆里可能残留的「不限」
    if (prefs.precondition.duration === '不限') prefs.precondition.duration = '30分钟';
    if (prefs.ac && prefs.ac.swing === '不限') prefs.ac.swing = '30分钟';
    const ratio = Number(prefs.fuel_kwh_ratio);
    prefs.fuel_kwh_ratio = Number.isFinite(ratio) && ratio > 0.5 ? Math.min(20, ratio) : base.fuel_kwh_ratio;
    const margin = Number(prefs.home_margin_m);
    prefs.home_margin_m = Number.isFinite(margin) && margin >= 0 ? Math.min(2000, margin) : base.home_margin_m;
    if (!prefs.map_url) prefs.map_url = base.map_url;
    if (!['24h', 'month'].includes(prefs.trend_range)) prefs.trend_range = '24h';
    this._prefs = prefs;
    return prefs;
  }

  _savePrefs() {
    if (!this._prefs) return;
    try { localStorage.setItem(this._prefKey(), JSON.stringify(this._prefs)); } catch (_) { /* ignore */ }
  }

  // 记住最近一次使用的空调选项：关闭时作为悬浮窗默认勾选，点击「开启」时按此下发
  _saveAcPrefs(patch) {
    const prefs = this._loadPrefs();
    prefs.ac = { ...(prefs.ac || {}), ...patch };
    this._savePrefs();
  }

  // 空调当前展示值：运行时取实体状态，关闭时取上次记住的选项
  _acView() {
    const climate = this._state('climate');
    const attrs = climate?.attributes || {};
    const isOn = !!climate && !['off', 'unavailable', 'unknown'].includes(String(climate.state).toLowerCase());
    const prefs = this._loadPrefs();
    const ac = prefs.ac || {};
    const target = this._climateTargetTemp();
    const liveTemp = attrs.temperature !== null && attrs.temperature !== undefined && attrs.temperature !== ''
      && Number.isFinite(Number(attrs.temperature)) ? Number(attrs.temperature) : null;
    const temp = isOn ? (liveTemp ?? target.value) : (Number.isFinite(Number(ac.temp)) ? Number(ac.temp) : target.value);
    return {
      on: isOn,
      attrs,
      temp,
      preset: isOn ? (attrs.preset_mode || ac.preset || null) : (ac.preset || attrs.preset_mode || null),
      fan: isOn ? (attrs.fan_mode || ac.fan || null) : (ac.fan || attrs.fan_mode || null),
      swing: isOn ? (attrs.swing_mode || ac.swing || null) : (ac.swing || attrs.swing_mode || null),
      remembered: !!(ac && Object.keys(ac).length),
    };
  }

  // 按参数启动/调整空调：只下发与当前实体有差异的项，最后用 set_temperature 汇总
  // （集成每次 OPENAIR 都会带上当前 optimistic 的 preset/fan/timeSpan，最后一次调用即完整参数）
  _applyAc(opts = {}, toastText = '') {
    const climate = this._state('climate');
    if (!climate || !this._hass) return;
    const attrs = climate.attributes || {};
    const view = this._acView();
    const temp = Number.isFinite(Number(opts.temp)) ? Math.min(33, Math.max(17, Math.round(Number(opts.temp)))) : view.temp;
    const preset = opts.preset || view.preset;
    const fan = opts.fan || view.fan;
    const swing = opts.swing || view.swing;
    const calls = [];
    if (preset && Array.isArray(attrs.preset_modes) && attrs.preset_modes.includes(preset) && preset !== attrs.preset_mode) {
      calls.push(['set_preset_mode', { preset_mode: preset }]);
    }
    if (fan && Array.isArray(attrs.fan_modes) && attrs.fan_modes.includes(fan) && fan !== attrs.fan_mode) {
      calls.push(['set_fan_mode', { fan_mode: fan }]);
    }
    // 送风时长即云端定时关闭时间（10–30 分钟，timeSpan 1–5），远程通道没有「不限」选项
    if (swing && Array.isArray(attrs.swing_modes) && attrs.swing_modes.includes(swing) && swing !== attrs.swing_mode) {
      calls.push(['set_swing_mode', { swing_mode: swing }]);
    }
    if (temp !== null && temp !== undefined) calls.push(['set_temperature', { temperature: temp }]);
    if (!calls.length) return;
    const entityId = climate.entity_id;
    const send = (svc, data) => {
      try {
        return Promise.resolve(this._hass.callService('climate', svc, { entity_id: entityId, ...data }))
          .catch((err) => this._showFeedback('err', this._friendlyError(err, '空调设置')));
      } catch (err) {
        this._showFeedback('err', this._friendlyError(err, '空调设置'));
        return Promise.resolve();
      }
    };
    // 先下发模式/风量/时长，间隔 1.5s 让集成写入 optimistic 状态，最后下发温度（汇总为一条完整 OPENAIR）
    calls.forEach(([svc, data], idx) => {
      if (idx === 0) send(svc, data);
      else {
        const t = setTimeout(() => send(svc, data), idx * 1500);
        t?.unref?.();
      }
    });
    const done = setTimeout(() => {
      this._scheduleSync();
      if (toastText) this._showFeedback('ok', toastText);
      this.render();
    }, Math.max(0, calls.length - 1) * 1500 + 600);
    done?.unref?.();
  }

  // 一键备车：按设置页的默认模式/风量/时长/温度下发；无空调实体时回退到备车脚本
  _runPrecondition() {
    const climate = this._state('climate');
    if (!climate) {
      const script = this._state('precondition');
      if (!script || !this._hass) return Promise.resolve();
      const [domain] = String(script.entity_id).split('.');
      const p = Promise.resolve(this._hass.callService(domain, 'turn_on', { entity_id: script.entity_id }));
      this._scheduleSync();
      return p.catch((err) => this._showFeedback('err', this._friendlyError(err, '一键备车')));
    }
    const prefs = this._loadPrefs();
    const p = prefs.precondition || {};
    const view = this._acView();
    const attrs = climate.attributes || {};
    const opts = {
      temp: Number.isFinite(Number(p.temp)) ? Number(p.temp) : view.temp,
      preset: Array.isArray(attrs.preset_modes) && attrs.preset_modes.includes(p.cycle) ? p.cycle : view.preset,
      fan: Array.isArray(attrs.fan_modes) && attrs.fan_modes.includes(p.fan) ? p.fan : view.fan,
      swing: Array.isArray(attrs.swing_modes) && attrs.swing_modes.includes(p.duration) ? p.duration : view.swing,
    };
    this._saveAcPrefs({ ...opts });
    this._applyAc(opts, '已发送备车指令');
    this.render();
    return Promise.resolve();
  }

  // 「使用模板」：只把设置页的一键备车参数套用到空调悬浮窗的选项并记住，不下发任何车辆指令；
  // 用户核对无误后再点「开启」，才会真正远程启动空调。
  _applyTemplate() {
    const climate = this._state('climate');
    const attrs = climate?.attributes || {};
    const prefs = this._loadPrefs();
    const p = prefs.precondition || {};
    const view = this._acView();
    const opts = {
      temp: Number.isFinite(Number(p.temp)) ? Math.min(33, Math.max(17, Math.round(Number(p.temp)))) : view.temp,
      preset: Array.isArray(attrs.preset_modes) && attrs.preset_modes.includes(p.cycle) ? p.cycle : view.preset,
      fan: Array.isArray(attrs.fan_modes) && attrs.fan_modes.includes(p.fan) ? p.fan : view.fan,
      swing: Array.isArray(attrs.swing_modes) && attrs.swing_modes.includes(p.duration) ? p.duration : view.swing,
    };
    this._saveAcPrefs({ ...opts });
    this.render();
    this._showFeedback('ok', view.on ? '已套用备车模板，下次开启生效' : '已套用备车模板，点「开启」后才会下发');
    return opts;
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
    if (key === 'precondition') {
      const scriptId = this._preconditionScript;
      const state = scriptId && this._allEntities()[scriptId];
      if (state) return state;
    }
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

  // byd_china 集成持久化「最近一次设定的空调温度」：number.<车辆前缀>（默认 25°C，17-33）。
  _acTempNumber() {
    const states = this._allEntities();
    const prefix = this._inferPrefix(states);
    if (prefix && states[`number.${prefix}`]) return states[`number.${prefix}`];
    return Object.values(states).find((s) =>
      s.entity_id.startsWith('number.') &&
      String(s.attributes?.unit_of_measurement || '') === '°C' &&
      Number(s.attributes?.min) === 17 && Number(s.attributes?.max) === 33
    ) || null;
  }

  // 设定温度优先取云端实时值；为 null/unknown 时回退到最近一次设定温度，再取不到返回 null（显示 --）。
  _climateTargetTemp() {
    const climate = this._state('climate');
    const live = climate?.attributes?.temperature;
    if (live !== null && live !== undefined && live !== '' && Number.isFinite(Number(live))) {
      return { value: Number(live), fromCache: false };
    }
    const cached = num(this._acTempNumber());
    if (cached !== null) return { value: cached, fromCache: true };
    return { value: null, fromCache: false };
  }

  // 四个车窗的整体状态：任何一个未关都视为异常；全部关闭为正常；无有效数据为 unknown。
  _windowInfo() {
    const items = WINDOW_KEYS.map(([k, label]) => ({ label, stateObj: this._findBySuffix('sensor', k) }));
    const open = items.filter((i) => stateLevel(i.stateObj) === 'warn');
    const unknown = items.filter((i) => stateLevel(i.stateObj) === 'unknown');
    const level = open.length ? 'warn' : unknown.length ? 'unknown' : 'good';
    const text = open.length
      ? (open.length > 1 ? `${open.length} 扇窗未关` : '有窗未关')
      : level === 'unknown' ? '车窗 --' : '车窗已关';
    return { level, text, open, unknown, total: items.length };
  }

  // 充电状态：综合 small_ui_smart_charge_tips（充电状态）、充电功率、充电系统告警推断真实状态。
  // 优先级：异常 > 充电中 > 充电完成（充满未拔枪）> 已预约（插枪且刷卡）> 未充电。
  _chargeInfo() {
    const tip = cleanState(this._state('charging_state')?.state);
    const power = num(this._state('charging_power'));
    const sysWarn = stateLevel(this._findBySuffix('sensor', 'charging_system')) === 'warn';
    if (sysWarn || /异常|故障|未插好|没插好|请刷卡|未刷卡|刷卡失败|接触不良|连接失败|充电失败|枪.*未|未.*插/.test(tip)) {
      return { text: '充电异常', level: 'warn', icon: 'mdi:ev-station', active: false };
    }
    if ((power !== null && power > 0) || /充电中|正在充电|充电进行/.test(tip)) {
      return { text: '充电中', level: 'good', icon: 'mdi:battery-charging', active: true };
    }
    if (/充电完成|已充满|充满|充电结束|已充饱/.test(tip)) {
      return { text: '充电完成', level: 'good', icon: 'mdi:battery-check', active: false };
    }
    if (/已预约|预约充电|预约中|\d{1,2}:\d{2}\s*开始充电|开始充电/.test(tip)) {
      return { text: '已预约', level: 'cool', icon: 'mdi:clock-check', active: false };
    }
    return { text: '未充电', level: '', icon: 'mdi:ev-station', active: false };
  }

  _call(domain, service, entityId, data = {}) {
    if (!entityId || !this._hass) return Promise.resolve();
    let p;
    try {
      p = Promise.resolve(this._hass.callService(domain, service, { entity_id: entityId, ...data }));
    } catch (err) {
      return Promise.reject(err);
    }
    // 控制指令发出后立即只读拉取车况；指令结束（成功或失败）后再拉一次，确认车端真实状态
    this._scheduleSync();
    return p.then(
      (res) => { this._scheduleSync(); return res; },
      (err) => { this._scheduleSync(); throw err; },
    );
  }

  // 车辆实体（只读刷新用）：按集成前缀收集全部车况实体
  _vehicleEntityIds() {
    const states = this._allEntities();
    const prefix = this._inferPrefix(states);
    if (!prefix) return [];
    const allowed = ['sensor', 'binary_sensor', 'lock', 'climate', 'switch', 'number'];
    return Object.keys(states).filter((id) => {
      const [domain, obj] = id.split('.');
      return domain && obj && allowed.includes(domain) && obj.startsWith(`${prefix}_`);
    });
  }

  // 车辆设备 ID：优先前端 hass.entities，其次实体注册表接口；取不到时退回 homeassistant.update_entity
  async _vehicleDeviceId() {
    if (this._deviceId !== undefined) return this._deviceId;
    const sample = this._state('lock')?.entity_id || this._state('climate')?.entity_id
      || this._state('battery_level')?.entity_id || this._vehicleEntityIds()[0];
    let id = (sample && this._hass?.entities?.[sample]?.device_id) || null;
    if (!id && sample && typeof this._hass?.callWS === 'function') {
      try {
        const reg = await this._hass.callWS({ type: 'config/entity_registry/get', entity_id: sample });
        id = reg?.device_id || null;
      } catch (_) { /* 无权限或接口不可用时退回通用刷新 */ }
    }
    this._deviceId = id || null;
    return this._deviceId;
  }

  // 只读刷新一次车辆状态：优先集成自带的强制刷新服务（不受 6 小时轮询间隔限制）
  async _refreshVehicle() {
    if (!this._hass) return 'skipped';
    const deviceId = await this._vehicleDeviceId();
    const hasForce = !!this._hass.services?.byd_china?.fetch_realtime;
    if (deviceId && hasForce) {
      try {
        await Promise.resolve(this._hass.callService('byd_china', 'fetch_realtime', { device_id: deviceId }));
        return 'realtime';
      } catch (_) { /* 服务不可用时走通用刷新 */ }
    }
    const ids = this._vehicleEntityIds();
    if (!ids.length) return 'skipped';
    await Promise.resolve(this._hass.callService('homeassistant', 'update_entity', { entity_id: ids }));
    return 'update';
  }

  // 操作后立即同步：先马上拉一次，再在车端回传窗口内补拉两次；重复触发会重置序列
  _scheduleSync() {
    if (!this._hass) return;
    this._syncSeq += 1;
    const seq = this._syncSeq;
    for (const t of this._syncTimers) clearTimeout(t);
    this._syncTimers = [];
    this._syncing = true;
    this._syncPending = true;
    this._lastSync = Date.now();
    this.render();
    const delays = [1200, 6000, 15000];
    delays.forEach((ms, idx) => {
      const t = setTimeout(async () => {
        if (seq !== this._syncSeq) return;
        try {
          await this._refreshVehicle();
        } catch (_) { /* 自动同步失败不打扰用户，手动刷新才提示 */ }
        if (seq !== this._syncSeq) return;
        if (idx === delays.length - 1) {
          this._syncPending = false;
          this._syncing = false;
          this.render();
        }
      }, ms);
      t?.unref?.();
      this._syncTimers.push(t);
    });
  }

  async _manualRefresh() {
    if (!this._hass) return;
    this._lockOverride = null;
    this._pop = null;
    this._syncing = true;
    this._lastSync = Date.now();
    this.render();
    try {
      const how = await this._refreshVehicle();
      if (how === 'skipped') this._showFeedback('err', '未找到车辆实体，无法刷新状态');
      else this._showFeedback('ok', '已请求刷新车辆状态');
    } catch (err) {
      this._showFeedback('err', this._friendlyError(err, '刷新状态'));
    } finally {
      this._syncing = !!this._syncPending;
      this.render();
    }
  }

  // 车辆电源档位：集成 sensor 为 ON/OFF 文本；上电状态下云端会拒绝锁车/关窗等远程指令
  _powerState() {
    const raw = String(this._state('power_gear')?.state ?? '').trim().toUpperCase();
    if (raw === 'ON' || raw === '3') return 'on';
    if (raw === 'OFF' || raw === '1') return 'off';
    return 'unknown';
  }

  // 门锁状态：锁实体 + 四门门锁传感器 + 指令乐观状态三者综合，避免实体未及时同步时误报“已上锁”
  _lockInfo() {
    const now = Date.now();
    const lockRaw = String(this._state('lock')?.state || '').toLowerCase();
    const entityLocked = lockRaw === 'locked';
    const entityUnlocked = lockRaw === 'unlocked';
    const sensors = LOCK_KEYS.map(([k]) => this._findBySuffix('sensor', k)).filter(Boolean);
    const values = sensors.map((s) => String(s?.state || ''));
    const unlockedCount = values.filter((v) => /已解锁|未锁/.test(v)).length;
    const lockedCount = values.filter((v) => /已锁定|锁定/.test(v)).length;
    const allSensorsLocked = sensors.length === LOCK_KEYS.length && lockedCount === LOCK_KEYS.length;
    const anySensorUnlocked = unlockedCount > 0;
    const ov = this._lockOverride;
    if (ov) {
      const synced = ov.locked
        ? (entityLocked && allSensorsLocked)
        : (entityUnlocked || anySensorUnlocked);
      if (synced || now >= ov.until) {
        this._lockOverride = null;
      } else {
        return { locked: ov.locked, pending: true, entityLocked, anySensorUnlocked, unlockedCount };
      }
    }
    let locked;
    if (entityUnlocked || anySensorUnlocked) locked = false;
    else if (entityLocked) locked = true;
    else locked = allSensorsLocked;
    return { locked, pending: false, entityLocked, anySensorUnlocked, unlockedCount };
  }

  _showFeedback(kind, text) {
    this._feedback = { kind, text };
    if (this._feedbackTimer) clearTimeout(this._feedbackTimer);
    const timer = setTimeout(() => {
      if (this._feedback && this._feedback.text === text) {
        this._feedback = null;
        this.render();
      }
    }, kind === 'err' ? 7000 : 3500);
    timer?.unref?.();
    this._feedbackTimer = timer;
    this.render();
  }

  _friendlyError(err, actionName = '操作') {
    const raw = String(err?.message || err?.error?.message || err?.body?.message || err || '').trim();
    let msg = '';
    const m = raw.match(/message=([^,}]+)/);
    if (m) msg = m[1].trim();
    if (!msg) {
      const idx = raw.lastIndexOf(': ');
      msg = idx >= 0 ? raw.slice(idx + 2).trim() : raw;
    }
    msg = msg.replace(/^Control command failed:\s*/i, '').replace(/^Error during service call[^:]*:\s*/i, '');
    // 云端返回的中文提示最准确（如“请在车辆熄火状态下使用远程关闭功能”），直接展示
    if (/[\u4e00-\u9fa5]/.test(msg)) return msg;
    if (/熄火|下电|power off/i.test(raw)) return `${actionName}失败：车辆未下电（未熄火），请先下电后再操作`;
    if (/timeout|timed out|未响应/i.test(raw)) return `${actionName}超时，车辆可能未响应，请稍后重试`;
    if (/6024|rate limit|频繁/i.test(raw)) return '操作过于频繁，请稍后再试';
    const code = raw.match(/code=(\d+)/);
    if (code) return `${actionName}失败（错误码 ${code[1]}），请确认车辆已下电后重试`;
    return `${actionName}失败：${msg || '未知错误'}`;
  }

  _press(key, confirmText = '') {
    if (key === 'precondition') {
      const run = () => { this._pop = null; this.render(); return this._runPrecondition(); };
      if (confirmText) {
        this._confirm = { text: confirmText, action: run };
        this.render();
      } else {
        run();
      }
      return;
    }
    const entity = this._state(key);
    if (!entity) return;
    const labels = {
      precondition: '一键备车',
      btn_ac_on: '开启空调', btn_ac_off: '关闭空调', btn_door_lock: '锁车', btn_door_unlock: '解锁',
      btn_open_trunk: '打开后备箱', btn_window_close: '关闭车窗', btn_find_car: '寻车', btn_flash_lights: '闪灯鸣笛',
    };
    const isScript = String(entity.entity_id || '').startsWith('script.');
    const run = () => {
      this._pop = null;
      this.render();
      const p = this._call(isScript ? 'script' : 'button', isScript ? 'turn_on' : 'press', entity.entity_id);
      Promise.resolve(p).catch((err) => this._showFeedback('err', this._friendlyError(err, labels[key] || '指令发送')));
      return p;
    };
    if (confirmText) {
      this._confirm = { text: confirmText, action: run };
      this.render();
      return;
    }
    run();
  }

  _tabIds() {
    return TABS.map((t) => t.id).filter((id) => this._config.tabs.includes(id));
  }

  _isTablet() {
    try {
      return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(TABLET_MEDIA).matches;
    } catch (_) {
      return false;
    }
  }

  _maxPair(ids = this._tabIds()) {
    return Math.max(0, ids.length - 2);
  }

  _pairKey() {
    return `byd-china-card:pair:${this._config.device_prefix || 'default'}`;
  }

  // 解析当前左列页签下标：优先内存值，其次本地保存的位置，最后跟随当前页签（首次默认第 1、2 个）
  // 显式配置 default_tab（HA 原生多视图每页固定初始页签）时不读取上次滑动记忆，避免从其它原生页签进来时被带偏
  _resolvePair(ids) {
    const maxPair = this._maxPair(ids);
    let p = Number.isInteger(this._pair) ? this._pair : null;
    if (p == null && !this._config.default_tab) {
      let stored = '';
      try { stored = localStorage.getItem(this._pairKey()) || ''; } catch (_) { /* ignore */ }
      if (stored !== '' && Number.isInteger(Number(stored))) p = Number(stored);
    }
    if (p == null) {
      const i = ids.indexOf(this._tab);
      p = i < 0 ? 0 : i;
    }
    return Math.min(Math.max(0, p), maxPair);
  }

  _setTab(id) {
    if (!this._config.tabs.includes(id)) return;
    const ids = this._tabIds();
    const tablet = this._isTablet() && ids.length > 2;
    if (tablet) {
      const idx = ids.indexOf(id);
      if (idx < 0) return;
      this._tab = id;
      try { localStorage.setItem(this._storageKey(), id); } catch (_) { /* ignore */ }
      const cur = this._pair ?? this._resolvePair(ids);
      // 点击的页签已在当前两列中：保持位置不变；否则让它成为左列（最后一个页签则靠右显示）
      if (idx === cur || idx === cur + 1) {
        this._pair = cur;
        this._applyPairDom(cur);
      } else {
        this._goPair(Math.min(idx, this._maxPair(ids)), id);
      }
      return;
    }
    this._tab = id;
    try { localStorage.setItem(this._storageKey(), id); } catch (_) { /* ignore */ }
    this.render();
  }

  // 切换到第 p 组（p 为左列页签下标）：直接原地更新 DOM，不重建整棵节点树，滑动动画更连贯
  _goPair(target, tabId = null) {
    const ids = this._tabIds();
    if (ids.length <= 2) return;
    const maxPair = this._maxPair(ids);
    const p = Math.min(Math.max(0, Number.isFinite(Number(target)) ? Number(target) : 0), maxPair);
    this._pair = p;
    try { localStorage.setItem(this._pairKey(), String(p)); } catch (_) { /* ignore */ }
    if (tabId && ids.includes(tabId)) this._tab = tabId;
    else this._tab = ids[p];
    try { localStorage.setItem(this._storageKey(), this._tab); } catch (_) { /* ignore */ }
    this._applyPairDom(p);
  }

  // 原地刷新双页签高亮、圆点、箭头与轨道位置
  _applyPairDom(p) {
    const sr = this.shadowRoot;
    const pager = sr?.querySelector('.pager');
    if (!pager) return;
    const ids = this._tabIds();
    const maxPair = this._maxPair(ids);
    const pair = Math.min(Math.max(0, p), maxPair);
    pager.dataset.pair = String(pair);
    const track = pager.querySelector('.track');
    if (track && !this._drag) track.style.transform = '';
    pager.style.setProperty('--pair', String(pair));
    const active = new Set([ids[pair], ids[pair + 1]]);
    sr.querySelectorAll('.tab[data-arg]').forEach((el) => el.classList.toggle('active', active.has(el.dataset.arg)));
  }

  // 更新当前组位置：位移由 CSS 按轨道自身宽度的百分比计算（步进 = (列宽 + 间距) = (100% + 16px) / 2），
  // 窗口缩放、侧栏开合后自动对齐，不再依赖 JS 量出的像素值，避免停在半格上
  _layoutPager() {
    const pager = this.shadowRoot?.querySelector('.pager');
    if (!pager) return;
    const track = pager.querySelector('.track');
    if (!track) return;
    pager.style.setProperty('--pair', String(this._pair ?? (Number(pager.dataset.pair) || 0)));
    if (!pager.classList.contains('is-ready')) {
      // 首次渲染先按最终位移完成布局再开启过渡，避免每次重绘都从 0 滑进来
      void track.offsetWidth;
      pager.classList.add('is-ready');
    }
  }

  // 拖拽手势：按住横向拖动时轨道跟手，松手后位移超过阈值（20px）即前进/后退一组，否则回弹
  _onPointerDown(ev) {
    if (this._drag || !this._isTablet()) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    if (ev.isPrimary === false) return;
    const t = ev.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    const pager = ev.currentTarget;
    const ids = this._tabIds();
    if (ids.length <= 2) return;
    const step = (pager.clientWidth + PAGER_GAP) / 2;
    if (!(step > 0)) return;
    this._drag = {
      id: ev.pointerId, x: ev.clientX, y: ev.clientY, dx: 0, axis: null, moved: false, at: Date.now(),
      pair: this._pair ?? 0, maxPair: this._maxPair(ids), step,
      pager, track: pager.querySelector('.track'),
    };
    // 兜底：即使指针捕获丢失（iPad 手势被系统接管等），松手事件仍能在 window 上收到，避免拖拽状态卡住导致轨道停在半格
    try {
      window.addEventListener('pointerup', this._boundPointerUp, true);
      window.addEventListener('pointercancel', this._boundPointerCancel, true);
    } catch (_) { /* ignore */ }
  }

  _onPointerMove(ev) {
    const d = this._drag;
    if (!d || ev.pointerId !== d.id) return;
    const dx = ev.clientX - d.x;
    const dy = ev.clientY - d.y;
    if (!d.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      // 纵向为主：交给页面/列自身的纵向滚动，不拦截
      if (Math.abs(dy) >= Math.abs(dx)) { this._drag = null; return; }
      d.axis = 'h';
      d.moved = true;
      try { d.pager.setPointerCapture(ev.pointerId); } catch (_) { /* ignore */ }
      d.pager.classList.add('is-dragging');
      try { window.getSelection?.()?.removeAllRanges?.(); } catch (_) { /* ignore */ }
    }
    if (ev.cancelable) ev.preventDefault();
    d.dx = dx;
    // 拖过首/尾时加阻尼，明确提示已到边界
    const min = -d.step * (d.maxPair - d.pair);
    const max = d.step * d.pair;
    let eff = dx;
    if (eff > max) eff = max + (eff - max) * 0.28;
    if (eff < min) eff = min + (eff - min) * 0.28;
    if (d.track) d.track.style.transform = `translateX(${(-d.pair * d.step + eff).toFixed(2)}px)`;
  }

  _onPointerUp(ev) {
    this._finishDrag(ev, false);
  }

  _onPointerCancel(ev) {
    this._finishDrag(ev, true);
  }

  _finishDrag(ev, cancelled) {
    const d = this._drag;
    if (!d || (ev && ev.pointerId !== d.id)) return;
    this._drag = null;
    try {
      window.removeEventListener('pointerup', this._boundPointerUp, true);
      window.removeEventListener('pointercancel', this._boundPointerCancel, true);
    } catch (_) { /* ignore */ }
    try { if (d.pager?.hasPointerCapture?.(d.id)) d.pager.releasePointerCapture(d.id); } catch (_) { /* ignore */ }
    d.pager?.classList.remove('is-dragging');
    const deferred = this._renderDeferred;
    this._renderDeferred = false;
    if (!d.moved) { // 只是点击：不处理
      if (deferred) this.render();
      return;
    }
    this._suppressClickUntil = Date.now() + 320;
    let next = d.pair;
    if (!cancelled && Math.abs(d.dx) >= PAGER_SWIPE_THRESHOLD) {
      next = Math.min(Math.max(0, d.pair + (d.dx < 0 ? 1 : -1)), d.maxPair);
    }
    if (d.track) d.track.style.transform = '';
    if (next !== d.pair) this._goPair(next);
    else this._applyPairDom(d.pair); // 位移不足：回弹到当前组
    if (deferred) this.render(); // 拖拽期间积压的状态更新，松手后补渲染
  }

  // 触控板双指横滑：与拖动共用一次一格的规则
  _onWheel(ev) {
    if (!this._isTablet()) return;
    const dx = ev.deltaX || 0;
    const dy = ev.deltaY || 0;
    if (Math.abs(dx) <= Math.abs(dy) * 1.2 || Math.abs(dx) < 4) return;
    if (ev.cancelable) ev.preventDefault();
    const now = Date.now();
    this._wheelAcc += dx;
    if (now < this._wheelNextAt || Math.abs(this._wheelAcc) < 40) return;
    const dir = this._wheelAcc > 0 ? 1 : -1;
    this._wheelAcc = 0;
    this._wheelNextAt = now + 650;
    this._goPair((this._pair ?? 0) + dir);
  }

  _onKeyDown(ev) {
    if (!this._isTablet() || ev.defaultPrevented) return;
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const t = ev.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (this._tabIds().length <= 2) return;
    ev.preventDefault();
    this._goPair((this._pair ?? 0) + (ev.key === 'ArrowRight' ? 1 : -1));
  }

  _onTouchStart(ev) {
    if (this._isTablet()) return; // 平板由双页签拖拽手势接管
    const t = ev.changedTouches?.[0];
    if (!t || this._confirm || this._pop) return;
    this._touch = { x: t.clientX, y: t.clientY, onTabs: !!ev.target.closest?.('.tabs'), time: Date.now() };
  }

  _onTouchEnd(ev) {
    const start = this._touch;
    this._touch = null;
    if (this._isTablet()) return; // 平板由双页签拖拽手势接管
    const t = ev.changedTouches?.[0];
    if (!start || !t || start.onTabs || this._confirm || this._pop) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    // 仅响应明显的横向滑动（水平位移为主且超过阈值），不影响纵向滚动与按钮点击
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    const tabs = this._config.tabs;
    const idx = tabs.indexOf(this._tab);
    if (idx < 0) return;
    const next = dx < 0 ? idx + 1 : idx - 1;
    if (next < 0 || next >= tabs.length) return;
    this._setTab(tabs[next]);
  }

  _onClick(ev) {
    if (Date.now() < this._suppressClickUntil) return; // 刚刚横向拖拽过，抑制误触点击
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const arg = btn.dataset.arg || '';
    if (action === 'tab') {
      this._setTab(arg);
    } else if (action === 'tbtab') {
      // 标题栏页签：导航到该页签对应的 HA 原生视图（无路径配置时退化为卡内切换）
      this._navigateView(arg);
    } else if (action === 'pair') {
      const ids = this._tabIds();
      const maxPair = this._maxPair(ids);
      const cur = this._pair ?? 0;
      const next = arg === 'prev' ? cur - 1 : arg === 'next' ? cur + 1 : Number(arg);
      if (Number.isInteger(next)) this._goPair(Math.min(Math.max(0, next), maxPair));
    } else if (action === 'pop') {
      // 点击状态标签：切换悬浮操作面板（同一标签再次点击收起）
      if (this._pop && this._pop.type === arg) {
        this._pop = null;
      } else {
        const r = btn.getBoundingClientRect();
        this._pop = { type: arg, anchor: { left: r.left, top: r.top, bottom: r.bottom, right: r.right } };
        // 打开状态详情时顺带只读同步一次（12 秒内不重复触发）
        if (!this._syncing && Date.now() - this._lastSync > 12000) this._scheduleSync();
      }
      this.render();
    } else if (action === 'pop_close') {
      this._pop = null;
      this.render();
    } else if (action === 'press') {
      this._press(arg, btn.dataset.confirm || '');
    } else if (action === 'lock') {
      const target = this._state('lock')?.entity_id;
      const wantLock = arg === 'lock';
      const doLock = () => {
        this._pop = null;
        // 先乐观显示目标状态，云端确认成功后保留，失败则回滚并弹出云端原因
        this._lockOverride = { locked: wantLock, until: Date.now() + 30 * 60 * 1000 };
        this.render();
        const p = this._call('lock', arg, target);
        Promise.resolve(p).then(() => {
          if (this._lockOverride) this._lockOverride.until = Date.now() + 30 * 60 * 1000;
          this.render();
        }).catch((err) => {
          this._lockOverride = null;
          this._showFeedback('err', this._friendlyError(err, wantLock ? '锁车' : '解锁'));
        });
        return p;
      };
      this._pop = null;
      if (btn.dataset.confirm) {
        this._confirm = { text: btn.dataset.confirm, action: doLock };
        this.render();
      } else {
        doLock();
      }
    } else if (action === 'refresh_lock') {
      // 只读刷新车辆状态（不发送任何控制指令）
      this._manualRefresh();
    } else if (action === 'geocode_retry') {
      this._geocode = null;
      this.render();
    } else if (action === 'toast_close') {
      this._feedback = null;
      this.render();
    } else if (action === 'climate_power') {
      if (arg === 'on') {
        const view = this._acView();
        if (view.remembered) {
          // 按上次记住的选项开启（默认勾选即生效），无记录时回退集成的开空调按钮
          const run = () => {
            this._pop = null;
            this.render();
            this._applyAc({ temp: view.temp, preset: view.preset, fan: view.fan, swing: view.swing });
          };
          if (btn.dataset.confirm) {
            this._confirm = { text: btn.dataset.confirm, action: run };
            this.render();
          } else {
            run();
          }
        } else {
          this._press('btn_ac_on', btn.dataset.confirm || '');
        }
      } else {
        this._press('btn_ac_off', btn.dataset.confirm || '');
      }
    } else if (action === 'climate_temp') {
      const climate = this._state('climate');
      const view = this._acView();
      const base = view.temp;
      if (climate && base !== null) {
        const next = Math.min(33, Math.max(17, base + Number(arg)));
        this._saveAcPrefs({ temp: next });
        if (view.on) this._call('climate', 'set_temperature', climate.entity_id, { temperature: next });
        else this.render();
      }
    } else if (action === 'climate_mode') {
      const climate = this._state('climate');
      if (climate) this._call('climate', 'set_hvac_mode', climate.entity_id, { hvac_mode: arg });
    } else if (action === 'climate_preset') {
      const climate = this._state('climate');
      if (!climate) return;
      this._saveAcPrefs({ preset: arg });
      if (this._acView().on) this._call('climate', 'set_preset_mode', climate.entity_id, { preset_mode: arg });
      else this.render();
    } else if (action === 'climate_fan') {
      const climate = this._state('climate');
      if (!climate) return;
      this._saveAcPrefs({ fan: arg });
      if (this._acView().on) this._call('climate', 'set_fan_mode', climate.entity_id, { fan_mode: arg });
      else this.render();
    } else if (action === 'climate_swing') {
      const climate = this._state('climate');
      if (!climate) return;
      this._saveAcPrefs({ swing: arg });
      if (this._acView().on) this._call('climate', 'set_swing_mode', climate.entity_id, { swing_mode: arg });
      else this.render();
    } else if (action === 'ac_template') {
      this._applyTemplate();
    } else if (action === 'trend_range') {
      const prefs = this._loadPrefs();
      if (prefs.trend_range !== arg) {
        prefs.trend_range = arg === 'month' ? 'month' : '24h';
        this._savePrefs();
        this._trend.ts = 0;
        this._ensureTrend();
        this.render();
      }
    } else if (action === 'pref_pre') {
      const field = btn.dataset.field;
      if (!field) return;
      const prefs = this._loadPrefs();
      prefs.precondition = { ...prefs.precondition, [field]: arg };
      this._savePrefs();
      this.render();
    } else if (action === 'pref_pre_temp') {
      const prefs = this._loadPrefs();
      const cur = Number(prefs.precondition.temp) || 25;
      const next = Math.min(33, Math.max(17, cur + Number(arg)));
      prefs.precondition = { ...prefs.precondition, temp: next };
      this._savePrefs();
      this.render();
    } else if (action === 'prefs_reset') {
      try { localStorage.removeItem(this._prefKey()); } catch (_) { /* ignore */ }
      this._prefs = null;
      this.render();
      this._showFeedback('ok', '已恢复默认设置');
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

  // 设置页输入项变更：写入偏好并重绘（仅影响本机显示/默认参数，不发送车辆指令）
  _onPrefChange(ev) {
    const el = ev.target?.closest?.('[data-pref]');
    if (!el) return;
    const key = el.dataset.pref;
    const prefs = this._loadPrefs();
    const raw = String(el.value ?? '').trim();
    if (key === 'map_url') {
      let v = raw || DEFAULT_MAP_URL;
      if (!v.startsWith('/')) v = `/${v}`;
      prefs.map_url = v;
    } else if (key === 'fuel_kwh_ratio') {
      const n = Number(raw);
      prefs.fuel_kwh_ratio = Number.isFinite(n) && n > 0.5 ? Math.min(20, n) : DEFAULT_FUEL_KWH_RATIO;
    } else if (key === 'home_margin_m') {
      const n = Number(raw);
      prefs.home_margin_m = Number.isFinite(n) && n >= 0 ? Math.min(2000, Math.round(n)) : DEFAULT_HOME_MARGIN_M;
    } else {
      return;
    }
    this._savePrefs();
    this.render();
  }

  _renderHeader() {
    const battery = num(this._state('battery_level'));
    const pct = battery === null ? 0 : Math.min(100, Math.max(0, battery));
    const evRange = this._state('ev_range');
    const fuelRange = this._state('fuel_range');
    const plate = this._state('title')?.state || this._config.title || '比亚迪车辆';
    const carType = this._state('car_type')?.state || 'BYD China';
    // 车型显示到「PLUS」为止，去掉括号里的内饰/排放等内容，也不显示外观颜色
    const shortModel = carType.replace(/[（(].*$/, '').trim();
    const exteriorColor = this._state('exterior_color')?.state || '';
    const tint = paintTintFor(exteriorColor);
    const heroImg = this._heroImg;
    const hasPhoto = !!heroImg && !this._imageFailed;
    const charge = this._chargeInfo();
    const charging = charge.active;
    const speedVal = num(this._state('speed'));
    const driving = speedVal !== null && speedVal > 0;
    const updated = relativeTime(this._state('last_updated'));
    const lockInfo = this._lockInfo();
    const isLocked = lockInfo.locked;
    const climateState = this._state('climate');
    const climateOn = climateState && !['off', 'unavailable', 'unknown'].includes(String(climateState.state).toLowerCase());
    // 车内当前温度（空调页签已移除，改在概览时速图标下方显示）
    const cabinRaw = climateState?.attributes?.current_temperature;
    const hasCabin = cabinRaw !== null && cabinRaw !== undefined && cabinRaw !== '' && Number.isFinite(Number(cabinRaw));
    const cabinText = hasCabin ? `${Number(cabinRaw)}°` : '--';
    const trunkObj = this._findBySuffix('sensor', 'trunk');
    const trunkOpen = stateLevel(trunkObj) === 'warn';
    const activeAlerts = WARNING_KEYS.filter((key) => stateLevel(this._findBySuffix('sensor', key)) === 'warn');
    const low = battery !== null && battery <= 20;
    const badgeColor = low ? 'var(--byd-bad)' : 'var(--byd-good)';

    const win = this._windowInfo();
    const winState = win.level === 'warn'
      ? (win.open.length > 1 ? `${win.open.length} 扇未关` : '有窗未关')
      : win.level === 'unknown' ? '状态未知' : '已关闭';
    const apps = [
      {
        type: 'lock', name: '门锁', state: isLocked ? '已上锁' : '未上锁',
        level: isLocked ? '' : 'warn', icon: isLocked ? 'mdi:lock' : 'mdi:lock-open-variant',
      },
      {
        type: 'window', name: '车窗', state: winState,
        level: win.level === 'warn' ? 'warn' : '',
        icon: win.level === 'warn' ? 'mdi:window-open' : 'mdi:window-closed',
      },
      {
        type: 'climate', name: '空调', state: climateOn ? '运行中' : '已关闭',
        level: climateOn ? 'cool' : '', icon: climateOn ? 'mdi:snowflake' : 'mdi:air-conditioner',
      },
      {
        type: 'trunk', name: '后备箱', state: trunkOpen ? '已打开' : '已关闭',
        level: trunkOpen ? 'warn' : '', icon: 'mdi:car-back',
      },
    ];
    // 充电中：当前电量所落的那一格（每 10% 一格），用显示/隐藏闪烁提示正在充入
    const cellIdx = pct >= 100 ? 9 : Math.floor(pct / 10);
    const cellLive = charging && battery !== null
      ? `<div class="hero-battery-v-live" style="clip-path:inset(${(9 - cellIdx) * 10}% 0 ${cellIdx * 10}% 0);--badge:${badgeColor}"></div>`
      : '';
    // 当前时速 + 车内温度：浮在车辆图片左上角空白处，温度在时速图标正下方
    const speedHud = `<div class="hud-col">
      <div class="speed-hud ${driving ? 'is-driving' : ''}" title="当前车速"><b>${fmt(this._state('speed'))}</b><span>km/h</span></div>
      <div class="temp-hud ${climateOn ? 'is-on' : ''}" title="车内当前温度${climateOn ? '（空调运行中）' : ''}"><b>${cabinText}</b><span>车内温度</span></div>
    </div>`;
    return `
      <div class="hero ${charging ? 'is-charging' : ''} ${driving ? 'is-driving' : ''}">
        <div class="hero-head">
          <div class="hero-identity">
            <div class="hero-title">${esc(plate)}</div>
            <div class="hero-sub">${esc(shortModel)}</div>
            <div class="hero-updated">
              <span>更新于 ${esc(updated)}</span>
              <button class="hero-refresh ${this._syncing ? 'spinning' : ''}" data-action="refresh_lock" title="刷新车辆状态（只读）" aria-label="刷新车辆状态">
                <ha-icon icon="mdi:refresh"></ha-icon>
              </button>
              ${this._syncing ? '<span class="hero-sync"><i></i>同步中…</span>' : ''}
            </div>
          </div>
          <div class="hero-badge" style="--badge:${badgeColor}">
            <ha-icon icon="${batteryIcon(battery)}"></ha-icon>
            <span class="hero-badge-pct">${battery === null ? '--' : Math.round(battery)}%</span>
            ${charge.text !== '未充电' ? `<span class="charge-tag ${charge.level}">${charging ? '<i class="pulse"></i>' : ''}${esc(charge.text)}</span>` : ''}
          </div>
        </div>
        <div class="hero-body">
          <div class="hero-car-wrap ${hasPhoto ? 'has-photo' : ''}">
            ${speedHud}
            ${hasPhoto ? `<div class="hero-car-photo">
              <div class="hero-car-shadow" aria-hidden="true"></div>
              <img src="${heroImg}" alt="${esc(shortModel)}" loading="lazy" />
              ${driving ? '<div class="headlight-beam" aria-hidden="true"></div><div class="headlight-bloom" aria-hidden="true"></div>' : ''}
            </div>` : ''}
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
              <path d="M392 84 L418 88 Q421 96 416 101 L390 100 Z" fill="${driving ? '#fff9d6' : '#e6f7ff'}" opacity="${driving ? '1' : '0.95'}"${driving ? ' filter="url(#bydHeadlightGlow)"' : ''}/>
              <path d="M42 88 L58 84 L58 100 L38 100 Z" fill="#ff5f6d" opacity="0.9"/>
              <defs><filter id="bydHeadlightGlow" x="-100%" y="-200%" width="400%" height="500%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
              <g>
                <circle cx="108" cy="126" r="21" fill="#0b1426" stroke="#7dd3fc" stroke-width="2"/>
                <circle cx="108" cy="126" r="11" fill="#1c3355" stroke="#9be2ff" stroke-width="1.2"/>
                <circle cx="108" cy="126" r="3.5" fill="#c9f0ff"/>
                <circle cx="356" cy="126" r="21" fill="#0b1426" stroke="#7dd3fc" stroke-width="2"/>
                <circle cx="356" cy="126" r="11" fill="#1c3355" stroke="#9be2ff" stroke-width="1.2"/>
                <circle cx="356" cy="126" r="3.5" fill="#c9f0ff"/>
              </g>
            </svg>
            <div class="hero-battery-v" aria-hidden="true">
              <div class="hero-battery-v-cap"></div>
              <div class="hero-battery-v-track">
                <div class="hero-battery-v-ticks"></div>
                <div class="hero-battery-v-fill" style="height:${pct}%;--badge:${badgeColor}"></div>
                ${cellLive}
              </div>
            </div>
          </div>
          <div class="hero-side">
            <div class="hero-apps">${apps.map((app) => `
              <button class="app-entry ${app.level}" data-action="pop" data-arg="${app.type}" title="${app.name}：${esc(app.state)}，点击操作">
                <span class="app-icon"><ha-icon icon="${app.icon}"></ha-icon></span>
                <span class="app-name">${app.name}</span>
                <span class="app-state">${esc(app.state)}</span>
              </button>`).join('')}</div>
            ${activeAlerts.length ? `<div class="hero-pills"><span class="pill warn"><ha-icon icon="mdi:alert"></ha-icon>${activeAlerts.length} 项系统提醒</span></div>` : ''}
            <div class="hero-stats">
              <div class="hero-stat">
                <ha-icon icon="mdi:ev-station"></ha-icon>
                <div><b>${fmt(evRange)}</b><small>km 纯电续航</small></div>
              </div>
              <div class="hero-stat">
                <ha-icon icon="mdi:gas-station"></ha-icon>
                <div><b>${fmt(fuelRange)}</b><small>km 燃油续航</small></div>
              </div>
              <div class="hero-stat wide">
                <ha-icon icon="mdi:counter"></ha-icon>
                <div><b>${fmt(this._state('odometer'))}</b><small>km 总里程</small></div>
              </div>
            </div>
          </div>
        </div>
        ${this._locMapBlock()}
        ${this._renderAlerts(activeAlerts)}
      </div>`;
  }

  _renderAlerts(active) {
    if (!active.length) return '';
    return `<div class="alert-ribbon"><ha-icon icon="${ICON.warning}"></ha-icon><span>${active.map((k) => esc(WARNING_LABELS[k] || k)).join(' · ')}</span></div>`;
  }

  _renderTabs(ids = this._tabIds(), tablet = false, pair = 0) {
    // 平板双页签模式：当前可见的两个页签同时高亮；手机模式仅当前页签高亮
    const active = tablet ? new Set([ids[pair], ids[pair + 1]]) : new Set([this._tab]);
    return `<div class="tabs">${TABS.filter((t) => ids.includes(t.id)).map((t) => `
      <button class="tab ${active.has(t.id) ? 'active' : ''}" data-action="tab" data-arg="${t.id}">
        <ha-icon icon="${t.icon}"></ha-icon><span>${t.label}</span>
      </button>`).join('')}</div>`;
  }

  // ---------- 自绘标题栏（参照订阅中心标题栏）：图标章 + 标题 + 页签（图标+名称），页签点击导航到对应原生视图 ----------
  // 注意：标题栏始终展示全部页签（原生多视图模式下每个视图的卡片配置 tabs:[id] 只限制正文，不影响标题栏）
  _renderHeaderTabs() {
    const title = this._config.header_title || this._config.title || '我的汽车';
    return `<div class="titlebar">
      <div class="tb-chip"><ha-icon icon="mdi:car-electric"></ha-icon></div>
      <div class="tb-name">${esc(title)}</div>
      <div class="tb-tabs">${TABS.map((t) => `
        <button class="tb-tab ${t.id === this._tab ? 'active' : ''}" data-action="tbtab" data-arg="${t.id}" title="${esc(t.label)}">
          <ha-icon icon="${t.icon}"></ha-icon><span>${esc(t.label)}</span>
        </button>`).join('')}</div>
    </div>`;
  }

  _navigateView(id) {
    const path = (this._config.view_paths || VIEW_PATHS_DEFAULT)[id];
    if (!path) { this._setTab(id); return; }
    const base = String(this._config.view_base == null || this._config.view_base === '' ? 'byd' : this._config.view_base).replace(/^\/+|\/+$/g, '');
    const url = `/${base}/${path}`;
    try {
      window.history.pushState(null, '', url);
      window.dispatchEvent(new Event('location-changed'));
    } catch (_) { /* ignore */ }
  }

  // header_tabs 模式下隐藏 HA 原生页签条（hui-root shadowRoot 内注入样式）；卡片断开时恢复
  _hideNativeTabStrip() {
    if (this._nativeTabStyle || this._nativeTabTimer || typeof document === 'undefined') return;
    const findHost = (root) => {
      if (root.querySelector && root.querySelector('ha-tab-group')) return root;
      for (const e of root.querySelectorAll('*')) {
        if (e.shadowRoot) { const r = findHost(e.shadowRoot); if (r) return r; }
      }
      return null;
    };
    const attempt = (n) => {
      this._nativeTabTimer = null;
      if (!this.isConnected || this._config.header_tabs !== true || this._nativeTabStyle) return;
      const sr = findHost(document);
      if (sr) {
        const st = document.createElement('style');
        st.id = 'byd-hide-native-tabs';
        st.textContent = 'ha-tab-group { display: none !important; }';
        try { sr.appendChild(st); this._nativeTabStyle = st; } catch (_) { /* ignore */ }
      } else if (n > 0) {
        this._nativeTabTimer = setTimeout(() => attempt(n - 1), 800);
      }
    };
    attempt(12);
  }

  _restoreNativeTabStrip() {
    if (this._nativeTabTimer) { clearTimeout(this._nativeTabTimer); this._nativeTabTimer = null; }
    if (this._nativeTabStyle) {
      try { this._nativeTabStyle.remove(); } catch (_) { /* ignore */ }
      this._nativeTabStyle = null;
    }
  }

  // 平板双页签滑动窗口：轨道内依次放全部页签列，一屏露出相邻两列，每次滑动移动一格
  _renderPager(ids, panels, pair) {
    const labelOf = (id) => TABS.find((t) => t.id === id)?.label || id;
    const panes = ids.map((id) => `<section class="pane" data-pane="${id}" aria-label="${esc(labelOf(id))}">${panels[id] ? panels[id]() : ''}</section>`).join('');
    return `<div class="pager" data-pair="${pair}">
      <div class="track">${panes}</div>
    </div>`;
  }

  _metricTile(icon, label, stateObj, suffix = '') {
    const raw = cleanState(stateObj?.state);
    const hasVal = raw !== '--';
    return `<div class="tile"><div class="tile-icon"><ha-icon icon="${icon}"></ha-icon></div>
      <div class="tile-body"><div class="tile-label">${label}</div>
      <div class="tile-value">${esc(raw)}${hasVal ? `<small>${esc(suffix || unit(stateObj))}</small>` : ''}</div></div></div>`;
  }

  _statusTile(icon, label, stateObj) {
    const lvl = stateLevel(stateObj);
    return `<div class="tile status-${lvl}"><div class="tile-icon"><ha-icon icon="${icon}"></ha-icon></div>
      <div class="tile-body"><div class="tile-label">${label}</div>
      <div class="tile-value">${esc(cleanState(stateObj?.state))}</div></div></div>`;
  }


  _sectionHead(title, extra = '') {
    return `<div class="section-head"><span>${title}</span>${extra ? `<span class="section-extra">${extra}</span>` : ''}</div>`;
  }

  _renderSummary() {
    this._ensureTrend();
    return `<div class="panel">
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
      ${this._renderTrend()}
    </div>`;
  }

  // 拉取能耗历史（电耗/油耗；综合能耗由两者按折算系数计算），支持「近 24 小时」与「当月」；5 分钟内不重复请求。
  _ensureTrend() {
    const hass = this._hass;
    if (!hass || typeof hass.callApi !== 'function') return;
    const prefs = this._loadPrefs();
    const range = prefs.trend_range === 'month' ? 'month' : '24h';
    const tr = this._trend || {};
    if (tr.loading && tr.range === range) return;
    const now = Date.now();
    if (tr.range === range && tr.ts && now - tr.ts < 5 * 60 * 1000) return;
    const el = this._findBySuffix('sensor', 'recent_50km_avg_consumption_electric');
    const fl = this._findBySuffix('sensor', 'recent_50km_avg_consumption_fuel');
    const ids = [el?.entity_id, fl?.entity_id].filter(Boolean);
    if (!ids.length) return;
    let start;
    if (range === 'month') {
      const d = new Date(now);
      start = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
    } else {
      start = now - 24 * 3600 * 1000;
    }
    this._trend = { loading: true, range, series: tr.range === range ? (tr.series || {}) : {}, ids, start, end: now, ts: tr.ts || 0, err: null };
    hass.callApi('GET', `history/period/${new Date(start).toISOString()}?filter_entity_id=${ids.join(',')}&minimal_response`)
      .then((res) => {
        const series = {};
        for (const list of res || []) {
          if (!Array.isArray(list) || !list.length) continue;
          const eid = list[0].entity_id;
          const pts = list.map((p) => {
            const t = new Date(p.last_changed || p.last_updated || p.t).getTime();
            const v = Number(p.state);
            return Number.isFinite(t) && Number.isFinite(v) && t >= start - 60000 ? { t, v } : null;
          }).filter(Boolean);
          if (eid && pts.length) series[eid] = pts;
        }
        this._trend = { loading: false, range, series, ids, start, end: now, ts: Date.now(), err: null };
        this.render();
      })
      .catch((e) => {
        this._trend = { loading: false, range, series: {}, ids, start, end: now, ts: Date.now(), err: String(e?.message || e) };
        this.render();
      });
  }

  // 综合能耗（等效油耗 L/100km）= 油耗 + 电耗 / 油电折算系数；两条序列按时间归并并前向填充
  _combineSeries(elPts, flPts, ratio) {
    const r = Number(ratio) > 0 ? Number(ratio) : DEFAULT_FUEL_KWH_RATIO;
    const times = Array.from(new Set(elPts.map((p) => p.t).concat(flPts.map((p) => p.t)))).sort((a, b) => a - b);
    if (!times.length) return [];
    let ei = 0;
    let fi = 0;
    let lastE = null;
    let lastF = null;
    const out = [];
    for (const t of times) {
      while (ei < elPts.length && elPts[ei].t <= t) { lastE = elPts[ei].v; ei += 1; }
      while (fi < flPts.length && flPts[fi].t <= t) { lastF = flPts[fi].v; fi += 1; }
      let v = null;
      if (lastE !== null && lastF !== null) v = lastF + lastE / r;
      else if (lastE !== null) v = lastE / r;
      else if (lastF !== null) v = lastF;
      if (v !== null) out.push({ t, v });
    }
    return out;
  }

  _renderTrend() {
    const prefs = this._loadPrefs();
    const ratio = prefs.fuel_kwh_ratio;
    const range = prefs.trend_range === 'month' ? 'month' : '24h';
    const tr = (this._trend && this._trend.range === range) ? this._trend : { range, loading: true, series: {} };
    const elObj = this._findBySuffix('sensor', 'recent_50km_avg_consumption_electric');
    const flObj = this._findBySuffix('sensor', 'recent_50km_avg_consumption_fuel');
    const series = tr.series || {};
    const elPts = elObj ? (series[elObj.entity_id] || []) : [];
    const flPts = flObj ? (series[flObj.entity_id] || []) : [];
    const tabs = `<span class="trend-tabs">
        <button class="mini-chip ${range === '24h' ? 'active' : ''}" data-action="trend_range" data-arg="24h">近 24 小时</button>
        <button class="mini-chip ${range === 'month' ? 'active' : ''}" data-action="trend_range" data-arg="month">当月</button>
      </span>`;
    const head = this._sectionHead('能耗趋势', tabs);
    if (!tr.start || (!elPts.length && !flPts.length)) {
      const emptyText = tr.loading
        ? '正在加载能耗历史…'
        : tr.err ? '能耗趋势暂不可用'
        : (range === 'month' ? '当月暂无能耗历史记录（HA 历史库保留期不足或本月尚无数据）' : '近 24 小时暂无能耗历史记录');
      return `<div class="surface">${head}<div class="trend-empty">${emptyText}</div></div>`;
    }
    const combined = this._combineSeries(elPts, flPts, ratio);
    const W = 340, H = 132, L = 28, R = 10, T = 10, B = 20;
    const pw = W - L - R, ph = H - T - B;
    const all = elPts.concat(flPts, combined).map((p) => p.v);
    const peak = Math.max(1, ...all);
    const yMax = Math.max(5, Math.ceil(peak / 5) * 5);
    const xOf = (t) => L + Math.max(0, Math.min(1, (t - tr.start) / (tr.end - tr.start))) * pw;
    const yOf = (v) => T + ph - (Math.max(0, v) / yMax) * ph;
    const line = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${xOf(p.t).toFixed(1)} ${yOf(p.v).toFixed(1)}`).join(' ');
    const area = (pts) => pts.length < 2 ? '' :
      `${line(pts)} L${xOf(pts[pts.length - 1].t).toFixed(1)} ${(T + ph).toFixed(1)} L${xOf(pts[0].t).toFixed(1)} ${(T + ph).toFixed(1)} Z`;
    const dot = (pts, color) => pts.length ? `<circle cx="${xOf(pts[pts.length - 1].t).toFixed(1)}" cy="${yOf(pts[pts.length - 1].v).toFixed(1)}" r="3" fill="${color}" stroke="#0b1526" stroke-width="1.2"/>` : '';
    const isMonth = range === 'month';
    const fmtX = (t) => {
      const d = new Date(t);
      return isMonth
        ? `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        : d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    };
    const lastVal = (pts, obj) => {
      const v = pts.length ? pts[pts.length - 1].v : num(obj);
      return v === null ? '--' : v.toFixed(1);
    };
    const unitOf = (obj, fallback) => esc(obj?.attributes?.unit_of_measurement || fallback);
    const gridY = [0, yMax / 2, yMax].map((v) => {
      const y = yOf(v).toFixed(1);
      return `<line x1="${L}" y1="${y}" x2="${W - R}" y2="${y}" class="trend-grid"/><text x="${L - 5}" y="${Number(y) + 3.5}" class="trend-axis" text-anchor="end">${v % 1 === 0 ? v : v.toFixed(1)}</text>`;
    }).join('');
    const rangeLabel = isMonth ? '当月' : '近 24 小时';
    return `<div class="surface trend-card">
      ${head}
      <div class="trend-legend">
        <span class="trend-key"><i style="background:#38bdf8"></i>电耗 <b>${lastVal(elPts, elObj)}</b> ${unitOf(elObj, 'kWh')}</span>
        <span class="trend-key"><i style="background:#f59e0b"></i>油耗 <b>${lastVal(flPts, flObj)}</b> ${unitOf(flObj, 'L')}</span>
        <span class="trend-key"><i style="background:#a78bfa"></i>综合能耗 <b>${combined.length ? combined[combined.length - 1].v.toFixed(1) : '--'}</b> L/100km</span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="trend-svg" role="img" aria-label="能耗趋势（${rangeLabel}）">
        <defs>
          <linearGradient id="bydTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${gridY}
        <text x="${L}" y="${H - 6}" class="trend-axis">${fmtX(tr.start)}</text>
        <text x="${((L + W - R) / 2).toFixed(1)}" y="${H - 6}" class="trend-axis" text-anchor="middle">${fmtX((tr.start + tr.end) / 2)}</text>
        <text x="${W - R}" y="${H - 6}" class="trend-axis" text-anchor="end">${fmtX(tr.end)}</text>
        ${elPts.length > 1 ? `<path d="${area(elPts)}" fill="url(#bydTrendFill)"/>` : ''}
        ${combined.length > 1 ? `<path d="${line(combined)}" fill="none" stroke="#a78bfa" stroke-width="1.6" stroke-dasharray="5 3" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
        ${flPts.length > 1 ? `<path d="${line(flPts)}" fill="none" stroke="#f59e0b" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
        ${elPts.length > 1 ? `<path d="${line(elPts)}" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
        ${dot(combined, '#a78bfa')}
        ${dot(flPts, '#f59e0b')}
        ${dot(elPts, '#38bdf8')}
      </svg>
    </div>`;
  }

  _renderVehicle() {
    const mark = (k) => stateLevel(this._findBySuffix('sensor', k)) === 'warn' ? 'open' : 'shut';
    const lockInfo = this._lockInfo();
    const isLocked = lockInfo.locked;
    const win = this._windowInfo();
    const warnCount = WARNING_KEYS.filter((k) => stateLevel(this._findBySuffix('sensor', k)) === 'warn').length;
    const abnormalText = warnCount ? `${warnCount} 项异常` : '全部正常';
    const dotRow = (label, keys, extraClass = '') => `<div class="dot-row ${extraClass}">
      <span class="dot-row-label">${label}</span>
      <div class="dot-items">${keys.map(([k, name]) => {
        const full = name;
        const short = full.replace(/^([左右][前后])[门窗锁]$/, '$1');  // 行标题已说明类别，芯片内只留方位（后备箱/天窗保持完整）
        const st = this._findBySuffix('sensor', k);
        const lvl = stateLevel(st);
        const cls = lvl === 'warn' ? 'bad' : lvl === 'good' ? 'good' : 'unknown';
        return `<span class="d-item ${cls}" title="${esc(full)}：${esc(cleanState(st?.state))}"><i></i>${esc(short)}</span>`;
      }).join('')}</div>
    </div>`;
    return `<div class="panel vehicle-panel">
      <div class="surface vehicle-hero">
        ${this._sectionHead('门窗与门锁', win.level === 'warn' ? '有窗未关' : isLocked ? '已上锁 · 全部关闭' : '未上锁')}
        <div class="vehicle-layout">
          <div class="topcar-wrap">
            <svg viewBox="0 0 140 240" class="topcar" aria-hidden="true">
              <rect x="26" y="16" width="88" height="208" rx="38" fill="var(--secondary-background-color)" stroke="var(--byd-accent)" stroke-opacity="0.55" stroke-width="2"/>
              <rect x="38" y="56" width="64" height="56" rx="16" fill="var(--byd-accent)" opacity="0.12"/>
              <rect x="38" y="124" width="64" height="52" rx="14" fill="var(--byd-accent)" opacity="0.12"/>
              <rect x="42" y="184" width="56" height="26" rx="10" fill="var(--byd-accent)" opacity="0.08"/>
              <rect x="28" y="40" width="6" height="34" rx="3" class="marker ${mark('front_left_door')}"/>
              <rect x="28" y="112" width="6" height="34" rx="3" class="marker ${mark('rear_left_door')}"/>
              <rect x="106" y="40" width="6" height="34" rx="3" class="marker ${mark('front_right_door')}"/>
              <rect x="106" y="112" width="6" height="34" rx="3" class="marker ${mark('rear_right_door')}"/>
              <rect x="44" y="212" width="52" height="6" rx="3" class="marker ${mark('trunk')}"/>
              <circle cx="70" cy="24" r="4" class="marker ${mark('skylight')}"/>
              <rect x="36" y="58" width="4" height="20" rx="2" class="marker ${mark('front_left_window')}"/>
              <rect x="36" y="96" width="4" height="20" rx="2" class="marker ${mark('rear_left_window')}"/>
              <rect x="100" y="58" width="4" height="20" rx="2" class="marker ${mark('front_right_window')}"/>
              <rect x="100" y="96" width="4" height="20" rx="2" class="marker ${mark('rear_right_window')}"/>
            </svg>
          </div>
          <div class="vehicle-info">
            <div class="dot-rows">
              ${dotRow('车门', DOOR_KEYS)}
              ${dotRow('车窗', WINDOW_KEYS)}
              ${dotRow('门锁', LOCK_KEYS)}
            </div>
            <div class="dot-rows dot-rows-extra">
              ${dotRow('车身', BODY_KEYS, 'dot-row-extra')}
            </div>
          </div>
        </div>
      </div>
      ${this._tireSurface()}
      <div class="surface">
        ${this._sectionHead('系统检测', abnormalText)}
        <div class="status-chips">${WARNING_KEYS.map((k) => {
          const lvl = stateLevel(this._findBySuffix('sensor', k));
          return `<span class="status-chip ${lvl}"><i></i>${esc(WARNING_LABELS[k] || k)}</span>`;
        }).join('')}</div>
      </div>
    </div>`;
  }

  _tireLevel(stateObj, pressure) {
    if (stateLevel(stateObj) === 'warn') return 'critical';
    const p = num(pressure);
    if (p !== null && p < 200) return 'warn';
    return 'good';
  }

  _tireSurface() {
    const unitText = unit(this._findBySuffix('sensor', 'front_left_tire_pressure')) || 'kPa';
    const sys = this._findBySuffix('sensor', 'tire_pressure_system');
    const sysText = esc(cleanState(sys?.state));
    const tireCard = (k, label) => {
      const pressure = this._findBySuffix('sensor', `${k}_tire_pressure`);
      const status = this._findBySuffix('sensor', `${k}_tire_status`);
      const lvl = this._tireLevel(status, pressure);
      return `<div class="tire tire-${lvl}">
        <div class="tire-label"><ha-icon icon="mdi:car-tire-alert"></ha-icon>${label}</div>
        <div class="tire-value">${fmt(pressure)} <small>${esc(unitText)}</small></div>
        <div class="tire-status">${esc(cleanState(status?.state))}</div>
      </div>`;
    };
    return `<div class="surface">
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
      </div>`;
  }

  // 逆地理编码：把 GCJ-02 坐标解析为中文地址（小区/道路/门牌），复用高德地图卡片已有的 Key 配置
  _maybeReverseGeocode(gcjLat, gcjLon) {
    const key = `${gcjLat.toFixed(4)},${gcjLon.toFixed(4)}`;
    if (this._geocode && this._geocode.key === key && this._geocode.loading) return;
    if (this._geocode && this._geocode.key === key && !this._geocode.err &&
        Date.now() - this._geocode.ts < AMAP_GEOCODE_TTL_MS) return;
    try {
      const cached = JSON.parse(localStorage.getItem(AMAP_GEOCODE_CACHE_PREFIX + key) || 'null');
      if (cached && cached.address) {
        this._geocode = { key, ...cached, ts: Date.now(), loading: false, err: '' };
        this.render();
        return;
      }
    } catch (_) { /* ignore */ }
    this._geocode = { key, loading: true, address: '', err: '' };
    const seq = ++this._geocodeSeq;
    this._loadAmapGeocoder().then((AMap) => {
      if (seq !== this._geocodeSeq) return;
      if (!AMap) {
        this._geocode = { key, loading: false, address: '', err: '未配置高德 Key（amap_proxy 或卡片配置）' };
        this.render();
        return;
      }
      const geocoder = new AMap.Geocoder({ radius: 100, extensions: 'all' });
      geocoder.getAddress([gcjLon, gcjLat], (status, result) => {
        if (seq !== this._geocodeSeq) return;
        if (status === 'complete' && result?.regeocode) {
          const r = result.regeocode;
          const comp = r.addressComponent || {};
          const pois = r.pois || [];
          const residence = pois.find((p) => /住宅|小区|商务住宅/.test(p.type || ''));
          const data = {
            address: r.formattedAddress || '',
            neighborhood: comp.neighborhood || comp.building || residence?.name || '',
            road: [comp.street, comp.streetNumber].filter(Boolean).join('') || '',
            region: [comp.province, comp.city, comp.district, comp.township].filter(Boolean).join(' '),
            poi: pois[0]?.name || '',
            poiDistance: pois[0]?.distance ?? null,
          };
          this._geocode = { key, ...data, ts: Date.now(), loading: false, err: '' };
          try { localStorage.setItem(AMAP_GEOCODE_CACHE_PREFIX + key, JSON.stringify(data)); } catch (_) { /* ignore */ }
        } else {
          this._geocode = { key, loading: false, address: '', err: `地址解析失败（${status}）` };
        }
        this.render();
      });
    }).catch((err) => {
      if (seq !== this._geocodeSeq) return;
      this._geocode = { key, loading: false, address: '', err: String(err?.message || err) };
      this.render();
    });
  }

  async _loadAmapGeocoder() {
    if (window.AMap && window.AMap.Geocoder) return window.AMap;
    if (window.AMap && window.AMap.Map) {
      return new Promise((resolve, reject) => {
        try {
          window.AMap.plugin(['AMap.Geocoder'], () => {
            if (window.AMap.Geocoder) resolve(window.AMap);
            else reject(new Error('高德逆地理编码插件不可用'));
          });
        } catch (e) { reject(e); }
      });
    }
    if (!this._amapPromise) {
      this._amapPromise = this._amapConfig().then((cfg) => {
        if (!cfg.key) throw new Error('未配置高德 Key（amap_proxy 或卡片配置）');
        // 优先 serviceHost：jscode 由 amap_proxy 在服务端注入，浏览器不出现安全密钥
        if (cfg.service_host) window._AMapSecurityConfig = { serviceHost: cfg.service_host };
        else if (cfg.security_code && !window._AMapSecurityConfig) window._AMapSecurityConfig = { securityJsCode: cfg.security_code };
        return new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(cfg.key)}&plugin=AMap.Geocoder`;
          script.async = true;
          script.onload = () => {
            if (window.AMap && window.AMap.Geocoder) resolve(window.AMap);
            else reject(new Error('高德逆地理编码插件加载失败'));
          };
          script.onerror = () => reject(new Error('无法加载高德地图脚本'));
          document.head.appendChild(script);
        });
      }).catch((e) => { this._amapPromise = null; throw e; });
    }
    return this._amapPromise;
  }

  // 高德配置：优先用 amap_proxy 的鉴权接口（key + 同源 serviceHost）；未装代理时回退卡片配置
  async _amapConfig() {
    if (this._amapCfg) return this._amapCfg;
    let cfg = null;
    if (this._hass && typeof this._hass.callApi === 'function') {
      try {
        const d = await this._hass.callApi('GET', 'amap_map_config');
        if (d && d.amap_key) cfg = { key: d.amap_key, security_code: '', service_host: d.service_host || '' };
      } catch (_) { /* 未安装 amap_proxy 时回退卡片配置 */ }
    }
    if (!cfg && this._config.amap_key) {
      cfg = { key: this._config.amap_key, security_code: this._config.amap_security_code || '', service_host: '' };
    }
    this._amapCfg = cfg || { key: '', security_code: '', service_host: '' };
    return this._amapCfg;
  }

  // 当前位置（device_tracker WGS-84 优先，回退 BYD GPS 的 GCJ-02）
  _currentPosition() {
    const tracker = this._state('tracker');
    const attrs = tracker?.attributes || {};
    const gpsLat = num(this._state('gps_latitude'));
    const gpsLon = num(this._state('gps_longitude'));
    const lat = Number.isFinite(attrs.latitude) ? attrs.latitude : (gpsLat ?? null);
    const lon = Number.isFinite(attrs.longitude) ? attrs.longitude : (gpsLon ?? null);
    const has = Number.isFinite(lat) && Number.isFinite(lon);
    const gcj = Number.isFinite(gpsLat) && Number.isFinite(gpsLon)
      ? [gpsLat, gpsLon] : (has ? wgs84ToGcj02(lat, lon) : null);
    return { lat, lon, has, gcj };
  }

  // 概览定位区的小地图标签：用已加载的高德 JS API 渲染只读缩略图，标记车辆当前位置；点击跳转地图页
  _locMapBlock() {
    const pos = this._currentPosition();
    if (!pos.has || !pos.gcj) return '';
    const mapUrl = this._loadPrefs().map_url || DEFAULT_MAP_URL;
    return `<a class="loc-map" href="${esc(mapUrl)}" title="在地图中查看当前位置">
      <div class="loc-map-canvas" aria-hidden="true"></div>
      <span class="loc-map-go">查看地图<ha-icon icon="mdi:chevron-right"></ha-icon></span>
    </a>`;
  }

  // 在小地图容器里创建高德地图（非交互只读：禁拖拽/缩放，点击由外层 <a> 接管）。
  // 地图 DOM 放在常驻的 _locMapHost 里，跨 render 复用同一张地图（只更新标记位置），
  // 避免每次状态刷新都销毁重建导致瓦片/样式请求中断报错与闪烁。
  _mountLocMap() {
    const slot = this.shadowRoot?.querySelector('.loc-map-canvas');
    if (!slot) return;
    const pos = this._currentPosition();
    if (!pos.has || !pos.gcj) return;
    if (!this._locMapHost) {
      this._locMapHost = document.createElement('div');
      this._locMapHost.className = 'loc-map-host';
      this._locMapHost.setAttribute('aria-hidden', 'true');
    }
    slot.appendChild(this._locMapHost);
    const key = `${pos.gcj[0].toFixed(5)},${pos.gcj[1].toFixed(5)}`;
    const dark = this._isDark();
    if (this._locMap) {
      try {
        if (key !== this._locMapPos) {
          this._locMapPos = key;
          const ll = [pos.gcj[1], pos.gcj[0]];
          this._locMapMarker?.setPosition(ll);
          this._locMap.setCenter(ll);
        }
        if (dark !== this._locMapDark) {
          this._locMapDark = dark;
          this._locMap.setMapStyle(dark ? 'amap://styles/dark' : 'amap://styles/normal');
        }
      } catch (_) { /* ignore */ }
      return;
    }
    const seq = ++this._locMapSeq;
    this._loadAmapGeocoder().then((AMap) => {
      if (seq !== this._locMapSeq || !this.isConnected || !this._locMapHost || !AMap || !AMap.Map || this._locMap) return;
      try {
        const map = new AMap.Map(this._locMapHost, {
          zoom: 16,
          center: [pos.gcj[1], pos.gcj[0]],
          viewMode: '2D',
          dragEnable: false,
          zoomEnable: false,
          doubleClickZoom: false,
          scrollWheel: false,
          keyboardEnable: false,
          rotateEnable: false,
          resizeEnable: false,
          animate: false,
        });
        try { map.setMapStyle(dark ? 'amap://styles/dark' : 'amap://styles/normal'); } catch (_) { /* ignore */ }
        const marker = new AMap.Marker({
          position: [pos.gcj[1], pos.gcj[0]],
          offset: new AMap.Pixel(-14, -34),
          content: '<div class="loc-map-pin"><svg viewBox="0 0 28 36" width="28" height="36" aria-hidden="true"><path d="M14 35C14 35 27 22 27 13A13 13 0 1 0 1 13c0 9 13 22 13 22z" fill="#1f8fff" stroke="#fff" stroke-width="2"/><circle cx="14" cy="13" r="5.2" fill="#fff"/></svg></div>',
          zIndex: 120,
        });
        map.add(marker);
        this._locMap = map;
        this._locMapMarker = marker;
        this._locMapPos = key;
        this._locMapDark = dark;
      } catch (err) {
        console.warn('[byd-china-card] mini map init failed:', err);
      }
    }).catch(() => { /* 无高德配置时保留占位背景 */ });
  }

  _renderSettings() {
    const prefs = this._loadPrefs();
    const climate = this._state('climate');
    const attrs = climate?.attributes || {};
    const p = prefs.precondition || {};
    const cycles = (Array.isArray(attrs.preset_modes) && attrs.preset_modes.length) ? attrs.preset_modes : ['外循环', '内循环'];
    const fans = (Array.isArray(attrs.fan_modes) && attrs.fan_modes.length) ? attrs.fan_modes : ['自动'];
    const durations = (Array.isArray(attrs.swing_modes) && attrs.swing_modes.length)
      ? attrs.swing_modes : ['10分钟', '15分钟', '20分钟', '25分钟', '30分钟'];
    const homeZone = this._hass?.states?.['zone.home'];
    const homeRadius = Number(homeZone?.attributes?.radius) > 0 ? Number(homeZone.attributes.radius) : 100;
    const chips = (action, field, values, current) => values.map((v) =>
      `<button class="mini-chip ${current === v ? 'active' : ''}" data-action="${action}"${field ? ` data-field="${field}"` : ''} data-arg="${esc(v)}" title="${esc(v)}">${esc(String(v).replace('分钟', '分'))}</button>`).join('');
    const preTemp = Number.isFinite(Number(p.temp)) ? Number(p.temp) : 25;
    return `<div class="panel">
      <div class="surface settings-card">
        ${this._sectionHead('一键备车默认参数', '模板默认值（远程定时最长 30 分钟）')}
        <div class="set-row">
          <div class="set-label">默认温度<small>备车启动时下发的设定温度（17–33°C）</small></div>
          <div class="set-stepper">
            <button class="btn icon-only" data-action="pref_pre_temp" data-arg="-1" aria-label="降低温度"><ha-icon icon="mdi:minus"></ha-icon></button>
            <b>${preTemp}°C</b>
            <button class="btn icon-only" data-action="pref_pre_temp" data-arg="1" aria-label="升高温度"><ha-icon icon="mdi:plus"></ha-icon></button>
          </div>
        </div>
        <div class="set-row set-col">
          <div class="set-label">循环模式</div>
          <div class="chip-row">${chips('pref_pre', 'cycle', cycles, p.cycle)}</div>
        </div>
        <div class="set-row set-col">
          <div class="set-label">风量</div>
          <div class="chip-row">${chips('pref_pre', 'fan', fans, p.fan)}</div>
        </div>
        <div class="set-row set-col">
          <div class="set-label">运行时长<small>空调定时关闭时间（10–30 分钟），到点后自动关闭空调并下电</small></div>
          <div class="chip-row">${chips('pref_pre', 'duration', durations, p.duration)}</div>
        </div>
        <div class="muted footnote">模板入口：空调悬浮窗「使用模板」；直接启动入口：控制页「一键备车」；未找到空调实体时回退到脚本 ${esc(this._preconditionScript)}。</div>
      </div>
      <div class="surface settings-card">
        ${this._sectionHead('定位与能耗')}
        <label class="set-field">
          <span class="set-label">「在地图中查看」跳转页面</span>
          <input class="set-input" data-pref="map_url" type="text" value="${esc(prefs.map_url)}" placeholder="/map/map" spellcheck="false" autocomplete="off" />
          <small class="set-note">HA 页面路径，默认 /map/map（地图面板）；也可填写 /lovelace/xxx 等自定义页面。</small>
        </label>
        <label class="set-field">
          <span class="set-label">在家判定余量（米）</span>
          <input class="set-input" data-pref="home_margin_m" type="number" min="0" max="2000" step="10" value="${esc(prefs.home_margin_m)}" />
          <small class="set-note">在家范围 = zone.home 半径（${homeRadius} 米）+ 余量，当前合计 ${homeRadius + (Number(prefs.home_margin_m) || 0)} 米；GPS 漂移导致「楼下却显示不在家」时可适当调大。</small>
        </label>
        <label class="set-field">
          <span class="set-label">油电折算系数（1 L 燃油 ≈ ? kWh）</span>
          <input class="set-input" data-pref="fuel_kwh_ratio" type="number" min="0.5" max="20" step="0.1" value="${esc(prefs.fuel_kwh_ratio)}" />
          <small class="set-note">综合能耗（L/100km）= 油耗 + 电耗 ÷ 系数，对应「数据」页趋势图的综合能耗曲线，默认 3.5。</small>
        </label>
        <div class="set-row set-col">
          <div class="set-label">能耗趋势默认范围</div>
          <div class="chip-row">
            <button class="mini-chip ${prefs.trend_range === '24h' ? 'active' : ''}" data-action="trend_range" data-arg="24h">近 24 小时</button>
            <button class="mini-chip ${prefs.trend_range === 'month' ? 'active' : ''}" data-action="trend_range" data-arg="month">当月</button>
          </div>
        </div>
      </div>
      <div class="surface settings-card">
        ${this._sectionHead('偏好数据')}
        <div class="set-row">
          <div class="set-label">恢复默认设置<small>清除本车在浏览器中保存的全部偏好（含上次空调选项与设置页参数），不影响车辆</small></div>
          <button class="btn" data-action="prefs_reset"><ha-icon icon="mdi:backup-restore"></ha-icon>重置</button>
        </div>
        <div class="muted footnote">偏好保存在本机浏览器 localStorage（键：${esc(this._prefKey())}），仅影响本设备的显示与默认参数，不会同步到其他设备。</div>
      </div>
    </div>`;
  }

  _renderActions() {
    // 按功能类型分区：门锁/车门（蓝） · 空调/备车（橙） · 寻车/灯光（紫），图标与底色按区区分
    const groups = [
      { id: 'lock', title: '门锁与车门', color: '#38bdf8', actions: [
        ['btn_door_lock', '锁车', 'mdi:lock', ''],
        ['btn_door_unlock', '解锁', 'mdi:lock-open-variant', '确认解锁车辆？'],
        ['btn_open_trunk', '开后备箱', 'mdi:car-back', '确认打开后备箱？'],
        ['btn_window_close', '关窗', 'mdi:window-closed-variant', ''],
      ] },
      { id: 'climate', title: '空调与备车', color: '#fb923c', actions: [
        ['precondition', '一键备车', 'mdi:car-connected', '确认远程开启空调备车？'],
        ['btn_ac_on', '开空调', 'mdi:snowflake', '确认开启空调？'],
        ['btn_ac_off', '关空调', 'mdi:power', ''],
      ] },
      { id: 'find', title: '寻车与灯光', color: '#a78bfa', actions: [
        ['btn_find_car', '寻车', 'mdi:car-search', ''],
        ['btn_flash_lights', '闪灯鸣笛', 'mdi:car-light-high', ''],
      ] },
    ];
    return `<div class="panel actions-panel">
      <div class="surface">
        ${this._sectionHead('远程控制', '由比亚迪云端执行')}
        <div class="act-groups">${groups.map((g) => `
          <div class="act-group" data-group="${g.id}" style="--g:${g.color}">
            <div class="act-group-head"><i aria-hidden="true"></i><span>${g.title}</span></div>
            <div class="action-grid">${g.actions.map(([key, label, icon, confirm]) => {
              const entity = this._state(key);
              return `<button class="action-btn" data-action="press" data-arg="${key}" data-confirm="${esc(confirm)}"
                ${entity ? '' : 'disabled'}><span class="action-icon"><ha-icon icon="${icon}"></ha-icon></span><span>${label}</span></button>`;
            }).join('')}</div>
          </div>`).join('')}</div>
        <div class="muted footnote">「一键备车」与手机桌面快捷方式共用 ${esc(this._preconditionScript)}；解锁/开后备箱/开空调需二次确认，实际控车由比亚迪云端校验 6 位控制 PIN。</div>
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

  // 点击概览状态标签后弹出的悬浮快捷操作面板
  _renderPopover() {
    const pop = this._pop;
    if (!pop) return '';
    const head = (title, stateText) => `<div class="pop-head"><span>${title}</span><span class="pop-state">${esc(stateText)}</span></div>`;
    let body = '';
    if (pop.type === 'lock') {
      const info = this._lockInfo();
      const powerOn = this._powerState() === 'on';
      // 门锁弹层与后备箱弹层保持一致的结构：标题+状态 / 说明 / 上电提示 / 按钮 / 备注
      body = `${head('门锁', info.locked ? '已上锁' : '未上锁')}
        <div class="pop-text">${info.locked ? '车门当前处于已上锁状态。' : '车门当前处于未上锁状态。'}</div>
        ${powerOn ? '<div class="pop-note pop-warn">车辆当前处于上电状态，云端会拒绝远程锁车/解锁，请先下电（熄火）后再操作。</div>' : ''}
        <div class="pop-actions">
          <button class="btn ${!info.locked ? 'primary' : ''}" data-action="lock" data-arg="lock" ${info.pending ? 'disabled' : ''}><ha-icon icon="mdi:lock"></ha-icon>上锁</button>
          <button class="btn ${info.locked ? 'primary' : ''}" data-action="lock" data-arg="unlock" data-confirm="确认解锁车辆？" ${info.pending ? 'disabled' : ''}><ha-icon icon="mdi:lock-open"></ha-icon>解锁</button>
        </div>
        <div class="pop-note">${info.pending ? '正在等待车端确认门锁状态…' : '锁车/解锁指令由比亚迪云端执行并校验 6 位控制 PIN。'}</div>`;
    } else if (pop.type === 'window') {
      const win = this._windowInfo();
      const powerOn = this._powerState() === 'on';
      const items = WINDOW_KEYS.map(([k, name]) => {
        const st = this._findBySuffix('sensor', k);
        const lvl = stateLevel(st);
        return `<span class="pop-item ${lvl === 'warn' ? 'bad' : ''}"><i></i>${esc(name)}<em>${esc(cleanState(st?.state))}</em></span>`;
      }).join('');
      body = `${head('车窗', win.text)}
        <div class="pop-list">${items}</div>
        ${powerOn ? '<div class="pop-note pop-warn">车辆当前处于上电状态，云端会拒绝远程关窗，请先下电（熄火）后再操作。</div>' : ''}
        <div class="pop-actions">
          <button class="btn primary" data-action="press" data-arg="btn_window_close"><ha-icon icon="mdi:window-closed"></ha-icon>全部关闭</button>
        </div>
        <div class="pop-note">集成目前仅提供「一键关窗」指令，单个车窗开/关与开窗指令未由云端开放，这里只列出各窗状态。</div>`;
    } else if (pop.type === 'trunk') {
      const trunkObj = this._findBySuffix('sensor', 'trunk');
      const open = stateLevel(trunkObj) === 'warn';
      const powerOn = this._powerState() === 'on';
      body = `${head('后备箱', open ? '已打开' : '已关闭')}
        <div class="pop-text">${open ? '后备箱当前处于打开状态。' : '后备箱当前已关闭。'}</div>
        ${powerOn ? '<div class="pop-note pop-warn">车辆当前处于上电状态，远程开启后备箱可能被云端拒绝，请先下电（熄火）后再操作。</div>' : ''}
        <div class="pop-actions">
          <button class="btn primary" data-action="press" data-arg="btn_open_trunk" data-confirm="确认打开后备箱？"><ha-icon icon="mdi:car-back"></ha-icon>打开后备箱</button>
          <button class="btn" disabled title="集成未提供关闭后备箱指令"><ha-icon icon="mdi:car-back"></ha-icon>关闭后备箱</button>
        </div>
        <div class="pop-note">集成仅开放开启后备箱指令；关闭需车内手动操作或使用比亚迪 App。</div>`;
    } else if (pop.type === 'climate') {
      const climate = this._state('climate');
      const attrs = climate?.attributes || {};
      const view = this._acView();
      const on = view.on;
      const temp = view.temp;
      const modeText = hvacLabel(attrs.hvac_mode || climate?.state);
      const chipRow = (label, values, current, action) => (!values?.length ? '' : `<div class="pop-group"><span class="pop-group-label">${label}</span><div class="pop-chips">${values.map((m) => `<button class="mini-chip ${current === m ? 'active' : ''}" data-action="${action}" data-arg="${esc(m)}" title="${esc(m)}">${esc(String(m).replace('分钟', '分'))}</button>`).join('')}</div></div>`);
      const swings = Array.isArray(attrs.swing_modes) ? attrs.swing_modes : ['10分钟', '15分钟', '20分钟', '25分钟', '30分钟'];
      body = `${head('空调', on ? `运行中 · ${modeText}` : '已关闭')}
        <div class="pop-actions">
          <button class="btn primary" data-action="climate_power" data-arg="on" data-confirm="确认开启空调？远程空调按当前「送风」时长定时运行，到点自动关闭。"><ha-icon icon="mdi:power"></ha-icon>开启</button>
          <button class="btn" data-action="climate_power" data-arg="off"><ha-icon icon="mdi:power-off"></ha-icon>关闭</button>
          <button class="btn" data-action="ac_template" title="把「设置」页的一键备车参数套用到下方选项，不会启动空调"><ha-icon icon="mdi:clipboard-text-outline"></ha-icon>使用模板</button>
        </div>
        ${on ? '<div class="pop-note pop-warn">云端「关闭空调」与熄火/下电效果接近，关闭后车辆可能同时下电；车内使用时建议直接在车机上关闭。</div>' : ''}
        <div class="pop-group">
          <span class="pop-group-label">温度</span>
          <div class="pop-temp">
            <button class="btn icon-only" data-action="climate_temp" data-arg="-1" title="降温" ${temp === null ? 'disabled' : ''}><ha-icon icon="mdi:minus"></ha-icon></button>
            <span class="pop-temp-val">${temp !== null ? `${temp}°C` : '--'}</span>
            <button class="btn icon-only" data-action="climate_temp" data-arg="1" title="升温" ${temp === null ? 'disabled' : ''}><ha-icon icon="mdi:plus"></ha-icon></button>
          </div>
        </div>
        ${chipRow('循环', attrs.preset_modes, view.preset, 'climate_preset')}
        ${chipRow('风量', attrs.fan_modes, view.fan, 'climate_fan')}
        ${chipRow('送风', swings, view.swing, 'climate_swing')}
        <div class="pop-note">${!on && view.remembered ? '已按上次选项默认勾选。' : ''}「使用模板」只套用设置页参数，点「开启」才会下发；远程空调定时运行（10–30 分），到点自动关闭。</div>`;
    } else {
      return '';
    }
    return `<div class="pop-backdrop" data-action="pop_close"></div>
      <div class="pop" role="dialog" aria-label="快捷操作">${body}</div>`;
  }

  _renderFeedback() {
    const f = this._feedback;
    if (!f) return '';
    return `<div class="toast ${f.kind === 'err' ? 'err' : 'ok'}" role="status">
      <ha-icon icon="${f.kind === 'err' ? 'mdi:alert-circle-outline' : 'mdi:check-circle-outline'}"></ha-icon>
      <span>${esc(f.text)}</span>
      <button class="toast-x" data-action="toast_close" aria-label="关闭提示"><ha-icon icon="mdi:close"></ha-icon></button>
    </div>`;
  }

  // 将悬浮面板定位到触发标签附近：默认下方，空间不足时翻到上方，并水平夹在视口内。
  _placePopover() {
    const pop = this._pop;
    if (!pop || !this.shadowRoot) return;
    const el = this.shadowRoot.querySelector('.pop');
    if (!el || typeof el.getBoundingClientRect !== 'function') return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    const a = pop.anchor || { left: 8, top: 8, bottom: 8 };
    const left = Math.max(8, Math.min(a.left, vw - r.width - 8));
    let top = a.bottom + 8;
    if (top + r.height > vh - 8) top = Math.max(8, a.top - r.height - 8);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  render() {
    if (!this._hass) return;
    // 横向拖拽进行中：延迟重绘，避免节点重建打断手势；松手后补一次完整渲染
    if (this._drag && Date.now() - (this._drag.at || 0) < 15000) { this._renderDeferred = true; return; }
    this._lastSig = this._renderSignature();
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    // 深浅色主题：宿主元素挂 theme-light / 默认深色，CSS 变量随之切换
    this.classList?.toggle('theme-light', !this._isDark());
    this.classList?.toggle('theme-dark', this._isDark());
    const panels = {
      car: () => this._renderHeader(),
      summary: () => this._renderSummary(),
      vehicle: () => this._renderVehicle(),
      settings: () => this._renderSettings(),
      actions: () => this._renderActions(),
    };
    this._drag = null; // 节点即将重建，放弃进行中的拖拽
    const ids = this._tabIds();
    const tablet = this._isTablet() && ids.length > 2; // 平板双页签模式（至少 3 个页签才有可滑动的位置）
    let pair = 0;
    let body = '';
    if (tablet) {
      pair = this._resolvePair(ids);
      this._pair = pair;
      body = this._renderPager(ids, panels, pair);
    } else {
      this._pair = null;
      body = (panels[this._tab] || panels.car)();
    }
    // hide_tabs: 隐藏卡片内自渲染页签栏（配合 HA 原生多视图页签使用）；平板双列滑动/手势切页仍保留
    // header_tabs: 自绘标题栏（参照订阅中心标题栏，含页签图标+名称），点击页签导航到对应原生视图，并隐藏 HA 原生页签条
    const headerTabs = this._config.header_tabs === true;
    const hideTabs = this._config.hide_tabs === true || headerTabs;
    if (headerTabs) this._hideNativeTabStrip();
    else this._restoreNativeTabStrip();
    this.shadowRoot.innerHTML = `<style>${this._styles()}</style>
      <ha-card${hideTabs ? ' class="no-tabs"' : ''}>
        <div class="page-bg" aria-hidden="true"><div class="page-bg-grid"></div></div>
        ${headerTabs ? this._renderHeaderTabs(ids) : hideTabs ? '' : this._renderTabs(ids, tablet, pair)}
        ${body}
      </ha-card>
      ${this._renderConfirm()}
      ${this._renderPopover()}
      ${this._renderFeedback()}`;
    this.shadowRoot.querySelectorAll('[data-action]').forEach((el) => el.addEventListener('click', this._boundClick));
    this.shadowRoot.querySelectorAll('[data-pref]').forEach((el) => el.addEventListener('change', this._boundPrefChange));
    this._placePopover();
    this._mountLocMap();
    const pagerEl = this.shadowRoot.querySelector('.pager');
    if (pagerEl) {
      pagerEl.addEventListener('pointerdown', this._boundPointerDown);
      pagerEl.addEventListener('pointermove', this._boundPointerMove);
      pagerEl.addEventListener('pointerup', this._boundPointerUp);
      pagerEl.addEventListener('pointercancel', this._boundPointerCancel);
      pagerEl.addEventListener('wheel', this._boundWheel, { passive: false });
      this._layoutPager();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          if (this.isConnected && this.shadowRoot?.querySelector('.pager') === pagerEl) this._layoutPager();
        });
      }
    }
    if (this._pagerRO) {
      this._pagerRO.disconnect();
      if (pagerEl) this._pagerRO.observe(pagerEl);
    }
    const cardEl = this.shadowRoot.querySelector('ha-card');
    if (cardEl) {
      cardEl.addEventListener('touchstart', this._boundTouchStart, { passive: true });
      cardEl.addEventListener('touchend', this._boundTouchEnd, { passive: true });
      cardEl.addEventListener('keydown', this._boundKeyDown);
    }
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
        /* 正向状态色跟 HA 主色派生（原为绿色，全屋主题统一后改蓝系）；警示红/橙保留语义 */
        --byd-good: color-mix(in srgb, var(--primary-color, #38bdf8) 74%, #9be2ff);
        --byd-warn: #ffb547;
        --byd-bad: #ff5d6c;
        --byd-border: rgba(148, 190, 255, .20);
        --byd-surface: rgba(255, 255, 255, .06);
        /* 卡片作用域内统一为深色座舱配色：所有页签共用整页渐变背景，文字/卡片为浅色玻璃 */
        --primary-text-color: #eaf4ff;
        --secondary-text-color: rgba(206, 226, 250, .72);
        --disabled-text-color: rgba(160, 185, 215, .62);
        --primary-background-color: #0b1426;
        --secondary-background-color: rgba(255, 255, 255, .08);
        --card-background-color: #12213d;
        --divider-color: rgba(148, 190, 255, .30);
        --ha-card-background: transparent;
        /* 整页背景 */
        --page-bg: radial-gradient(110% 130% at 82% -12%, rgba(56,189,248,.30), transparent 56%),
                   radial-gradient(70% 90% at 5% 115%, rgba(76,201,255,.14), transparent 60%),
                   linear-gradient(135deg, #0b1426 0%, #12213d 52%, #0a1325 100%);
        --page-grid-line: rgba(125,211,252,.08);
        --page-grid-opacity: .30;
        /* Hero 文案 / 玻璃卡片 / 电量条 */
        --hero-ink: #f3f8ff;
        --hero-sub: rgba(226,240,255,.86);
        --hero-updated: rgba(226,240,255,.52);
        --hero-label: rgba(226,240,255,.62);
        --hero-card-bg: rgba(255,255,255,.06);
        --hero-card-border: rgba(255,255,255,.08);
        --hero-stat-icon: #7dd3fc;
        --hero-badge-bg: rgba(255,255,255,.09);
        --hero-badge-border-mix: rgba(255,255,255,.15);
        --hero-tag-bg: rgba(255,255,255,.10);
        --hero-pill-bg: rgba(255,255,255,.07);
        --hero-pill-border: rgba(255,255,255,.10);
        --hero-pill-ink: rgba(226,240,255,.78);
        --hero-good-ink: color-mix(in srgb, var(--primary-color, #38bdf8) 45%, #eaf4ff);
        --hero-cool-ink: #a5e5ff;
        --hero-warn-ink: #ffd08a;
        --hero-track-border: rgba(226,240,255,.45);
        --hero-track-bg: rgba(255,255,255,.07);
        --hero-tick: rgba(6,14,30,.55);
        --hero-ground-shadow: rgba(0,0,0,.62);
        --car-mask: linear-gradient(180deg, rgba(6,14,30,.34), rgba(6,14,30,.40));
        color: var(--primary-text-color);
      }
      /* 浅色主题（跟随 HA / App 的浅色配置）：浅色整页背景 + 深色文字 + 白色玻璃卡片 */
      :host(.theme-light) {
        --byd-good: color-mix(in srgb, var(--primary-color, #38bdf8) 80%, #075985);
        --byd-warn: #c07600;
        --byd-bad: #e04352;
        --byd-border: rgba(60, 110, 170, .20);
        --byd-surface: rgba(255, 255, 255, .66);
        --primary-text-color: #10233a;
        --secondary-text-color: rgba(28, 58, 96, .70);
        --disabled-text-color: rgba(70, 100, 140, .52);
        --primary-background-color: #eef4fb;
        --secondary-background-color: rgba(20, 60, 110, .07);
        --card-background-color: #ffffff;
        --divider-color: rgba(60, 110, 170, .28);
        --page-bg: radial-gradient(110% 130% at 82% -12%, rgba(56,189,248,.22), transparent 56%),
                   radial-gradient(70% 90% at 5% 115%, rgba(76,201,255,.16), transparent 60%),
                   linear-gradient(135deg, #f3f8fd 0%, #e6effa 52%, #eef5fc 100%);
        --page-grid-line: rgba(56, 120, 190, .08);
        --page-grid-opacity: .55;
        --hero-ink: #10233a;
        --hero-sub: rgba(20, 50, 85, .78);
        --hero-updated: rgba(20, 50, 85, .55);
        --hero-label: rgba(20, 50, 85, .64);
        --hero-card-bg: rgba(255,255,255,.62);
        --hero-card-border: rgba(70, 120, 180, .22);
        --hero-stat-icon: #0b74b8;
        --hero-badge-bg: rgba(255,255,255,.68);
        --hero-badge-border-mix: rgba(40,90,140,.24);
        --hero-tag-bg: rgba(20,60,110,.08);
        --hero-pill-bg: rgba(255,255,255,.60);
        --hero-pill-border: rgba(70, 120, 180, .24);
        --hero-pill-ink: rgba(20, 50, 85, .78);
        --hero-good-ink: color-mix(in srgb, var(--primary-color, #38bdf8) 82%, #073b5c);
        --hero-cool-ink: #0b6b9e;
        --hero-warn-ink: #9a5c00;
        --hero-track-border: rgba(20, 60, 100, .42);
        --hero-track-bg: rgba(255,255,255,.55);
        --hero-tick: rgba(255,255,255,.80);
        --hero-ground-shadow: rgba(30,60,100,.26);
        --car-mask: linear-gradient(180deg, rgba(6,14,30,.10), rgba(6,14,30,.16));
      }
      ha-card { position: relative; padding: 14px; overflow: hidden; box-sizing: border-box; background: transparent; box-shadow: none; border: none;
        touch-action: pan-y; color: var(--primary-text-color); }
      ha-card.no-tabs { padding-top: 20px; }
      /* 整页背景：固定铺满整个页面，所有页签共用；深浅色随主题变量切换 */
      .page-bg { position: fixed; inset: 0; z-index: 0; pointer-events: none; background: var(--page-bg); }
      .page-bg-grid { position: absolute; inset: 0; opacity: var(--page-grid-opacity);
        background-image: linear-gradient(var(--page-grid-line) 1px, transparent 1px),
                          linear-gradient(90deg, var(--page-grid-line) 1px, transparent 1px);
        background-size: 36px 36px;
        mask-image: linear-gradient(to bottom, rgba(0,0,0,.9), rgba(0,0,0,.45) 55%, transparent 100%); }
      ha-card > *:not(.page-bg) { position: relative; z-index: 1; }
      ha-icon { display: inline-flex; align-items: center; justify-content: center; }
      *, *::before, *::after { box-sizing: border-box; }
      .muted { font-size: 11px; color: var(--secondary-text-color); }
      .dot { opacity: .5; margin: 0 3px; }

      /* 精简常驻顶栏 */
      .mini-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
        padding: 10px 13px; border-radius: 14px; margin-bottom: 10px;
        background: color-mix(in srgb, var(--secondary-background-color) 70%, transparent);
        border: 1px solid var(--byd-border); }
      .mini-id { display: inline-flex; align-items: center; gap: 7px; min-width: 0; }
      .mini-id ha-icon { --mdc-icon-size: 18px; color: var(--byd-accent); flex: none; }
      .mini-id b { font-size: 14px; font-weight: 800; white-space: nowrap; }
      .mini-updated { font-size: 10px; color: var(--secondary-text-color); white-space: nowrap; }
      .mini-pills { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .mini-battery { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 700;
        color: var(--badge); font-variant-numeric: tabular-nums; }
      .mini-battery ha-icon { --mdc-icon-size: 17px; }
      .mini-tag { display: inline-flex; align-items: center; gap: 3px; padding: 3px 8px; border-radius: 999px; font-size: 10px; font-weight: 600;
        color: var(--secondary-text-color); background: rgba(127,127,127,.12); border: 1px solid var(--byd-border); }
      .mini-tag ha-icon { --mdc-icon-size: 13px; }
      .mini-tag.good { color: var(--byd-good); border-color: color-mix(in srgb, var(--byd-good) 40%, transparent); }
      .mini-tag.warn { color: var(--byd-warn); border-color: color-mix(in srgb, var(--byd-warn) 40%, transparent); }
      .mini-tag.cool { color: var(--byd-accent); border-color: color-mix(in srgb, var(--byd-accent) 40%, transparent); }

      /* Hero：座舱风格（背景由 .page-bg 铺满整页，深浅色由主题变量控制） */
      .hero {
        position: relative; overflow: visible; border-radius: 20px; padding: 2px 2px 0;
        color: var(--hero-ink);
        background: transparent; box-shadow: none;
      }
      .paint-defs { position: absolute; width: 0; height: 0; overflow: hidden; pointer-events: none; }
      .hero > *:not(.paint-defs) { position: relative; z-index: 1; }
      .hero-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
      .hero-title { font-size: 25px; font-weight: 800; letter-spacing: .02em; margin-top: 3px; line-height: 1.2; }
      .hero-sub { font-size: 12px; color: var(--hero-sub); margin-top: 4px; font-weight: 600; }
      .hero-updated { display: flex; align-items: center; gap: 6px; font-size: 10px; color: var(--hero-updated); margin-top: 3px; }
      .hero-refresh { width: 22px; height: 22px; padding: 0; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
        color: var(--hero-sub); background: var(--hero-pill-bg); border: 1px solid var(--hero-pill-border);
        transition: color .18s ease, border-color .18s ease, transform .15s ease; -webkit-tap-highlight-color: transparent; }
      .hero-refresh ha-icon { --mdc-icon-size: 14px; }
      .hero-refresh:hover { color: var(--byd-accent); border-color: var(--byd-accent); }
      .hero-refresh:active { transform: scale(.9); }
      .hero-refresh.spinning ha-icon { animation: bydSpin 1s linear infinite; }
      @keyframes bydSpin { to { transform: rotate(360deg); } }
      .hero-sync { display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; color: var(--byd-good); font-weight: 700; }
      .hero-sync i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; animation: syncPulse 1s ease-in-out infinite; }
      @keyframes syncPulse { 0%, 100% { opacity: .25; } 50% { opacity: 1; } }
      .hero-badge {
        display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 999px;
        background: var(--hero-badge-bg); border: 1px solid color-mix(in srgb, var(--badge) 45%, var(--hero-badge-border-mix));
        box-shadow: 0 0 20px -8px var(--badge); color: var(--badge); white-space: nowrap;
        backdrop-filter: blur(8px);
      }
      .hero-badge ha-icon { --mdc-icon-size: 20px; }
      .hero-badge-pct { font-size: 17px; font-weight: 800; font-variant-numeric: tabular-nums; }
      .charge-tag { display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 600;
        padding: 2px 7px; border-radius: 999px; margin-left: 2px; background: var(--hero-tag-bg); }
      .charge-tag.good { color: var(--hero-good-ink); }
      .charge-tag.cool { color: var(--hero-cool-ink); }
      .charge-tag.warn { color: var(--hero-warn-ink); }
      .pulse { width: 6px; height: 6px; border-radius: 50%; background: var(--byd-good); animation: bydPulse 1.6s infinite; }
      @keyframes bydPulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.7); } }
      .hero-body { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 10px; align-items: center; margin-top: 4px; }
      .hero-car-wrap { position: relative; display: flex; align-items: center; gap: 6px; min-height: 150px; width: 100%; }
      /* 车辆图片：宽度为整行 60%，扣除右侧电量条宽度后在剩余空间内水平居中（左右 auto margin） */
      .hero-car-wrap.has-photo .hero-car { display: none; }
      /* 车图在整行内水平居中（原靠右贴电量条偏右），左侧与时速/温度 HUD 留出间距 */
      .hero-car-photo { position: relative; z-index: 1; flex: 0 1 57%; width: 57%; margin: 0 auto; padding: 0; background: transparent; border: 0; box-shadow: none; }
      .hero-car-photo::before { content: ''; position: absolute; left: -8%; right: -8%; bottom: -4%; height: 52%;
        border-radius: 50%; pointer-events: none; z-index: 0;
        background: radial-gradient(ellipse at center, rgba(76,201,255,.22), rgba(76,201,255,0) 70%);
        filter: blur(8px); }
      /* 车身下方椭圆形接地阴影，随车身图片一起居中 */
      .hero-car-shadow { position: absolute; left: 1%; right: 1%; bottom: 1%; height: 16%; border-radius: 50%;
        pointer-events: none; z-index: 0;
        background: radial-gradient(ellipse at center, var(--hero-ground-shadow) 0%, rgba(0,0,0,.30) 52%, rgba(0,0,0,0) 76%);
        filter: blur(4px); }
      .hero-car-photo img { position: relative; z-index: 1; width: 100%; max-width: none; height: auto; display: block; margin: 0 auto;
        filter: drop-shadow(0 12px 16px rgba(3,10,24,.45)); }
      /* 当前时速 + 车内温度：贴在车辆图片左上方的空白处（车图左侧留白，不再压住车身）；温度在时速正下方 */
      .hud-col { position: absolute; left: 0; top: 2px; z-index: 5; display: flex; flex-direction: column; align-items: center; gap: 4px; pointer-events: none; }
      .speed-hud, .temp-hud { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
        width: 60px; box-sizing: border-box;
        padding: 4px 4px 3px; border-radius: 11px;
        background: var(--hero-pill-bg); border: 1px solid var(--hero-pill-border); backdrop-filter: blur(6px);
        color: var(--hero-pill-ink); font-variant-numeric: tabular-nums; }
      .speed-hud b, .temp-hud b { font-size: 18px; font-weight: 800; line-height: 1; color: var(--primary-text-color); white-space: nowrap; }
      .speed-hud span, .temp-hud span { font-size: 9px; font-weight: 700; line-height: 1; opacity: .85; letter-spacing: .2px; white-space: nowrap; }
      .speed-hud.is-driving { border-color: color-mix(in srgb, #38bdf8 48%, transparent); background: color-mix(in srgb, #38bdf8 14%, transparent); }
      .speed-hud.is-driving b { color: var(--hero-cool-ink); }
      .temp-hud.is-on { border-color: color-mix(in srgb, var(--byd-good) 46%, transparent); background: color-mix(in srgb, var(--byd-good) 12%, transparent); }
      .temp-hud.is-on b { color: var(--hero-good-ink); }
      @media (max-width: 400px) {
        .speed-hud, .temp-hud { width: 54px; padding: 3px 3px 2px; border-radius: 10px; }
        .speed-hud b, .temp-hud b { font-size: 16px; }
        .speed-hud span, .temp-hud span { font-size: 8px; }
      }
      /* 蒙版：压暗车身高光与反光，避免过亮刺眼，沿车身轮廓裁切 */
      .hero-car-photo::after { content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 2;
        background: var(--car-mask);
        -webkit-mask: ${this._heroMask()};
        mask: ${this._heroMask()}; }
      .hero-car { width: 60%; max-width: 380px; height: auto; display: block; margin: 0 auto; filter: drop-shadow(0 10px 18px rgba(4,12,28,.65)); }
      /* 行驶中点亮前大灯：按车辆素材图的实际灯组位置（右侧主灯 ~40.5%/46.8%，左前角灯 ~2%/47.8%）叠加暖白发光。
         .headlight-beam 用车身图自身做蒙版，只点亮灯组镜片区域；.headlight-bloom 为车外的柔和光晕 */
      .headlight-beam { position: absolute; inset: 0; pointer-events: none; z-index: 3;
        background:
          radial-gradient(ellipse 9.5% 6.2% at 40.5% 46.8%, rgba(255,253,236,.98), rgba(255,240,176,.82) 42%, rgba(255,228,140,0) 78%),
          radial-gradient(ellipse 2.7% 6% at 2% 47.8%, rgba(255,253,236,.95), rgba(255,240,176,.72) 45%, rgba(255,228,140,0) 80%);
        -webkit-mask: ${this._heroMask()};
        mask: ${this._heroMask()};
        mix-blend-mode: screen; filter: blur(1.1px) saturate(1.05);
        animation: bydBeam 2.6s ease-in-out infinite; }
      .headlight-bloom { position: absolute; inset: 0; pointer-events: none; z-index: 4;
        background:
          radial-gradient(ellipse 8.5% 6% at 40% 46.6%, rgba(255,246,204,.5), rgba(255,236,160,.2) 48%, transparent 78%),
          radial-gradient(ellipse 3.4% 5.4% at 1.5% 47.8%, rgba(255,246,204,.42), rgba(255,236,160,.16) 50%, transparent 80%);
        mix-blend-mode: screen; filter: blur(4px);
        animation: bydBeam 2.6s ease-in-out infinite; }
      /* 竖向电量进度条（靠右对齐，右边界与下方「纯电续航」卡片右边界齐平；无外框、不重复百分比与状态） */
      .hero-battery-v { position: relative; z-index: 1; flex: 0 0 auto; display: flex; flex-direction: column;
        align-items: center; justify-content: center; gap: 0; min-width: 40px; padding: 0; background: none; border: 0; }
      .hero-battery-v-cap { width: 14px; height: 4px; border-radius: 3px 3px 0 0; background: var(--hero-track-border); }
      .hero-battery-v-track { position: relative; width: 24px; height: 112px; border: 1.5px solid var(--hero-track-border);
        border-top: 0; border-radius: 0 0 6px 6px; background: var(--hero-track-bg); overflow: hidden; }
      /* 进度填充：整条高度锚定的纵向渐变（底部深蓝 → 天蓝 → 顶部状态色），填充高度变化时渐变不压缩 */
      .hero-battery-v-fill { position: absolute; left: 0; right: 0; bottom: 0;
        background-image: linear-gradient(to top, #075985 0%, #0ea5e9 34%, #38bdf8 62%, #7dd3fc 82%, var(--badge) 100%);
        background-size: 100% 109px; background-position: left bottom; background-repeat: no-repeat;
        filter: brightness(.76) saturate(.82); opacity: .8;
        transition: height .5s ease; }
      /* 充电中：当前电量所在格子的色块，硬切闪烁（显示 / 不显示）；渐变与填充同源，按整条高度锚定 */
      .hero-battery-v-live { position: absolute; inset: 0; z-index: 1; pointer-events: none;
        background-image: linear-gradient(to top, #075985 0%, #0ea5e9 34%, #38bdf8 62%, #7dd3fc 82%, var(--badge) 100%);
        background-size: 100% 109px; background-position: left bottom; background-repeat: no-repeat;
        filter: brightness(.92) saturate(.95); opacity: .95;
        animation: bydCellBlink 1s steps(1, end) infinite; }
      @keyframes bydCellBlink { 0%, 49.99% { opacity: .95; } 50%, 100% { opacity: 0; } }
      @media (prefers-reduced-motion: reduce) { .hero-battery-v-live { animation: none; } }
      /* 分格刻度：每 10% 一条横线，便于目测大致电量 */
      .hero-battery-v-ticks { position: absolute; inset: 0; z-index: 2; pointer-events: none;
        background: repeating-linear-gradient(to top, transparent 0 calc(10% - 1px), var(--hero-tick) calc(10% - 1px) 10%); }
      .hero.is-driving .hero-car-photo img { filter: drop-shadow(0 16px 20px rgba(3,10,24,.55)) drop-shadow(-6px 0 12px rgba(255,246,196,.42)); }
      @keyframes bydBeam { 0%,100% { opacity: .85; } 50% { opacity: 1; } }
      .hero-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .hero-stat { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 12px;
        background: var(--hero-card-bg); border: 1px solid var(--hero-card-border); }
      .hero-stat ha-icon { --mdc-icon-size: 20px; color: var(--hero-stat-icon); flex: none; }
      .hero-stat b { display: block; font-size: 19px; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; }
      .hero-stat small { display: block; font-size: 10px; color: var(--hero-label); margin-top: 2px;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .hero-stat.wide { grid-column: span 2; }
      .hero-side { display: grid; gap: 8px; align-content: start; min-width: 0; }
      .hero-pills { display: flex; flex-wrap: wrap; gap: 7px; }
      /* 概览四个操作入口：App 图标风格（大图标 + 名称 + 状态文字），颜色随状态变化 */
      .hero-apps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
      .app-entry { --app-c: var(--hero-pill-ink); display: flex; flex-direction: column; align-items: center; gap: 4px;
        padding: 4px 2px 2px; border: 0; border-radius: 14px; background: transparent; cursor: pointer;
        font-family: inherit; -webkit-tap-highlight-color: transparent; transition: background .18s ease; }
      .app-entry.good { --app-c: var(--hero-good-ink); }
      .app-entry.warn { --app-c: var(--hero-warn-ink); }
      .app-entry.cool { --app-c: var(--hero-cool-ink); }
      .app-entry:hover { background: color-mix(in srgb, var(--app-c) 8%, transparent); }
      .app-icon { width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; color: var(--app-c);
        background: linear-gradient(150deg, color-mix(in srgb, var(--app-c) 30%, transparent), color-mix(in srgb, var(--app-c) 10%, transparent));
        border: 1px solid color-mix(in srgb, var(--app-c) 36%, transparent);
        box-shadow: 0 8px 16px -12px var(--app-c), inset 0 1px 0 rgba(255,255,255,.22);
        transition: transform .16s ease, box-shadow .18s ease, border-color .18s ease; }
      .app-icon ha-icon { --mdc-icon-size: 26px; }
      .app-entry:hover .app-icon { transform: translateY(-2px); border-color: color-mix(in srgb, var(--app-c) 60%, transparent); }
      .app-entry:active .app-icon { transform: scale(.93); }
      .app-name { font-size: 11px; font-weight: 700; line-height: 1.2; color: var(--primary-text-color); }
      .app-state { font-size: 10px; font-weight: 700; line-height: 1.2; color: var(--app-c); white-space: nowrap; }
      .pill { display: inline-flex; align-items: center; gap: 5px; padding: 5px 11px; border-radius: 999px;
        font-size: 11px; font-weight: 600; color: var(--hero-pill-ink);
        background: var(--hero-pill-bg); border: 1px solid var(--hero-pill-border); backdrop-filter: blur(6px); }
      .pill ha-icon { --mdc-icon-size: 15px; }
      .pill-btn { font-family: inherit; font-size: 11px; font-weight: 600; line-height: 1.2; cursor: pointer;
        transition: transform .15s ease, border-color .18s ease, background .18s ease; }
      .pill-btn:hover { border-color: var(--byd-accent); }
      .pill-btn:active { transform: scale(.96); }
      .pill ha-icon.pill-caret { --mdc-icon-size: 13px; opacity: .65; margin-left: -2px; }
      .pill.good { color: var(--hero-good-ink); border-color: color-mix(in srgb, var(--byd-good) 38%, transparent); background: color-mix(in srgb, var(--byd-good) 12%, transparent); }
      .pill.warn { color: var(--hero-warn-ink); border-color: color-mix(in srgb, var(--byd-warn) 40%, transparent); background: color-mix(in srgb, var(--byd-warn) 12%, transparent); }
      .pill.cool { color: var(--hero-cool-ink); border-color: color-mix(in srgb, #38bdf8 35%, transparent); background: color-mix(in srgb, #38bdf8 10%, transparent); }
      .alert-ribbon { margin-top: 10px; padding: 8px 12px; border-radius: 10px; font-size: 11px; font-weight: 600;
        display: flex; align-items: center; gap: 7px; color: var(--hero-warn-ink);
        background: color-mix(in srgb, var(--byd-warn) 14%, transparent); border: 1px solid color-mix(in srgb, var(--byd-warn) 35%, transparent); }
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

      /* 自绘标题栏（参照订阅中心标题栏）：左侧图标章 + 标题，右侧/换行为页签胶囊（图标+名称） */
      .titlebar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 12px 0 10px; }
      .tb-chip { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px;
        border-radius: 10px; flex: 0 0 auto; color: #fff;
        background: linear-gradient(135deg, var(--byd-accent), color-mix(in srgb, var(--byd-accent) 70%, #6366f1));
        box-shadow: 0 6px 14px -8px var(--byd-accent); }
      .tb-chip ha-icon { --mdc-icon-size: 19px; }
      .tb-name { font-size: 16px; font-weight: 700; color: var(--primary-text-color); white-space: nowrap; }
      .tb-tabs { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-left: auto; }
      .tb-tab { display: inline-flex; align-items: center; gap: 5px; padding: 7px 12px; border-radius: 999px; cursor: pointer; white-space: nowrap;
        border: 1px solid var(--byd-border); background: var(--hero-card-bg); color: var(--secondary-text-color); font-size: 12px; font-weight: 600;
        transition: background .2s ease, color .2s ease, box-shadow .2s ease, transform .15s ease; }
      .tb-tab ha-icon { --mdc-icon-size: 15px; }
      .tb-tab:hover { color: var(--byd-accent); border-color: color-mix(in srgb, var(--byd-accent) 45%, transparent); }
      .tb-tab.active { color: #fff; border-color: transparent;
        background: linear-gradient(135deg, var(--byd-accent), color-mix(in srgb, var(--byd-accent) 65%, #6366f1));
        box-shadow: 0 6px 16px -8px var(--byd-accent); }
      .tb-tab:active { transform: scale(.97); }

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
        box-shadow: 0 0 14px rgba(56,189,248,.45); transition: width .5s ease; }
      .battery-panel.is-charging .progress-fill::after { content: ''; position: absolute; inset: 0;
        background: linear-gradient(90deg, transparent, rgba(255,255,255,.45), transparent);
        animation: bydShimmer 1.8s linear infinite; }
      @keyframes bydShimmer { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
      .progress-ticks { position: absolute; inset: 0; pointer-events: none;
        background: repeating-linear-gradient(90deg, transparent 0 9.8%, rgba(0,0,0,.16) 9.8% 10%); }
      /* 系统检测：等宽等高网格，所有标签尺寸一致（窄屏 4 列 / 宽屏自适应更多列） */
      .status-chips { display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); gap: 7px; }
      .status-chip { display: inline-flex; align-items: center; justify-content: center; gap: 5px; padding: 6px 4px; border-radius: 10px;
        font-size: 11px; font-weight: 600; white-space: nowrap; border: 1px solid var(--byd-border);
        color: var(--secondary-text-color); background: color-mix(in srgb, var(--secondary-background-color) 55%, transparent); }
      .status-chip i { width: 6px; height: 6px; border-radius: 50%; background: var(--disabled-text-color, #94a3b8); }
      .status-chip.good i { background: var(--byd-good); }
      .status-chip.warn { color: var(--byd-warn); border-color: color-mix(in srgb, var(--byd-warn) 45%, var(--byd-border));
        background: color-mix(in srgb, var(--byd-warn) 12%, transparent); }
      .status-chip.warn i { background: var(--byd-warn); box-shadow: 0 0 6px var(--byd-warn); }

      /* 能耗趋势图 */
      .trend-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 2px 0 8px; }
      .trend-key { display: inline-flex; align-items: center; gap: 5px; font-size: 10px; font-weight: 600;
        color: var(--secondary-text-color); white-space: nowrap; }
      .trend-key i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
      .trend-key b { font-size: 11px; font-weight: 800; color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
      .trend-svg { width: 100%; height: auto; display: block; overflow: visible; }
      .trend-grid { stroke: var(--byd-border); stroke-width: 1; stroke-dasharray: 3 4; opacity: .7; }
      .trend-axis { font-size: 8.5px; fill: var(--secondary-text-color); }
      .trend-empty { padding: 14px 0 8px; text-align: center; font-size: 11px; color: var(--secondary-text-color); }
      .section-extra .trend-tabs { display: inline-flex; align-items: center; gap: 5px; }
      .trend-tabs .mini-chip { padding: 3px 8px; font-size: 10px; }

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
      .btn:disabled { opacity: .38; cursor: not-allowed; transform: none; }
      .btn.danger { color: #fff; border-color: transparent; background: linear-gradient(135deg, #ff6b6b, #e53950); }
      /* 控制页（紧凑卡片，保证 9 个按键一屏展示） */
      .actions-panel .surface { padding: 10px 12px; }
      .actions-panel .section-head { margin-bottom: 7px; }
      .actions-panel .action-grid { grid-template-columns: repeat(auto-fill, minmax(74px, 1fr)); gap: 7px; }
      .actions-panel .action-btn { gap: 5px; padding: 8px 5px; border-radius: 10px; font-size: 11px; }
      .actions-panel .action-icon { width: 30px; height: 30px; border-radius: 9px; }
      .actions-panel .action-icon ha-icon { --mdc-icon-size: 17px; }
      .actions-panel .act-groups { gap: 9px; }
      .actions-panel .act-group-head { margin-bottom: 5px; font-size: 10px; }
      .actions-panel .footnote { margin-top: 9px; font-size: 10px; line-height: 1.5; }
      .action-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; }
      .action-btn { flex-direction: column; gap: 8px; padding: 15px 8px; }
      .action-icon { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center;
        color: var(--byd-accent); background: color-mix(in srgb, var(--byd-accent) 13%, transparent); }
      .action-icon ha-icon { --mdc-icon-size: 22px; }
      .action-btn:hover .action-icon { background: color-mix(in srgb, var(--byd-accent) 22%, transparent); }
      .action-btn:disabled { opacity: .38; cursor: not-allowed; transform: none; }
      /* 控制页按功能分区：每区一个主题色（--g），图标底色/描边/悬停色随区变化 */
      .act-groups { display: grid; gap: 14px; }
      .act-group-head { display: flex; align-items: center; gap: 6px; margin-bottom: 8px;
        font-size: 11px; font-weight: 800; letter-spacing: .04em; color: var(--secondary-text-color); }
      .act-group-head i { width: 8px; height: 8px; border-radius: 50%; background: var(--g); box-shadow: 0 0 8px var(--g); }
      .act-group .action-icon { color: var(--g);
        background: color-mix(in srgb, var(--g) 16%, transparent);
        border: 1px solid color-mix(in srgb, var(--g) 34%, transparent); }
      .act-group .action-btn:hover { border-color: color-mix(in srgb, var(--g) 58%, var(--byd-border)); color: var(--g); }
      .act-group .action-btn:hover .action-icon { background: color-mix(in srgb, var(--g) 28%, transparent); }
      /* 概览定位区的小地图标签：只读缩略图，点击跳转地图页 */
      .loc-map { position: relative; display: block; margin-top: 10px; height: 116px; border-radius: 14px; overflow: hidden;
        text-decoration: none; border: 1px solid var(--byd-border);
        background: linear-gradient(135deg, color-mix(in srgb, var(--byd-accent) 10%, transparent), color-mix(in srgb, var(--secondary-background-color) 70%, transparent));
        box-shadow: 0 8px 20px -16px rgba(0,0,0,.6); }
      .loc-map-canvas { position: absolute; inset: 0; pointer-events: none; }
      .loc-map-host { position: absolute; inset: 0; }
      .loc-map-pin { pointer-events: none; filter: drop-shadow(0 3px 5px rgba(4,12,28,.45)); }
      .loc-map-go { position: absolute; right: 8px; bottom: 8px; display: inline-flex; align-items: center; gap: 1px;
        padding: 4px 7px 4px 10px; border-radius: 999px; font-size: 10px; font-weight: 700; color: #fff;
        background: color-mix(in srgb, var(--byd-accent) 84%, #0b1a2e); box-shadow: 0 4px 12px -6px rgba(0,0,0,.5); }
      .loc-map-go ha-icon { --mdc-icon-size: 14px; }

      /* 车辆顶视图 + 门窗门锁整合卡片（紧凑布局，保证车辆页签一屏展示） */
      .vehicle-panel { gap: 8px; }
      .vehicle-panel .surface { padding: 10px 12px; }
      .vehicle-panel .section-head { margin-bottom: 8px; }
      .vehicle-layout { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 2px; }
      .topcar-wrap { width: 72px; flex: none; }
      .topcar { width: 100%; height: auto; display: block; }
      .marker { fill: var(--byd-good); transition: fill .3s ease; }
      .marker.open { fill: var(--byd-bad); filter: drop-shadow(0 0 4px var(--byd-bad)); }
      .vehicle-info { flex: 1 1 210px; min-width: 0; }

      /* 门/窗/锁绿点红点紧凑指示：标签列固定 + 4 列等宽；芯片只显示方位，类别由行标题给出 */
      .dot-rows { display: grid; gap: 5px; }
      .dot-row { display: grid; grid-template-columns: 32px minmax(0, 1fr); align-items: center; gap: 8px; }
      .dot-row-label { font-size: 11px; font-weight: 800; color: var(--secondary-text-color); white-space: nowrap; }
      .dot-items { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
      /* 后备箱 / 天窗单拎成行，与上方三行隔开 */
      .dot-rows-extra { margin-top: 6px; padding-top: 6px; border-top: 1px dashed var(--byd-border); }
      .dot-row-extra .dot-items { display: flex; flex-wrap: wrap; gap: 6px; }
      .dot-row-extra .dot-row-label { color: var(--disabled-text-color); }
      .d-item { display: inline-flex; align-items: center; justify-content: center; justify-self: start; gap: 3px; min-width: 0;
        padding: 3px 6px; border-radius: 999px; white-space: nowrap;
        font-size: 10px; font-weight: 600; color: var(--secondary-text-color);
        background: color-mix(in srgb, var(--secondary-background-color) 55%, transparent); border: 1px solid var(--byd-border); }
      @media (max-width: 390px) {
        .topcar-wrap { width: 76px; }
        .vehicle-layout { gap: 10px; }
        .dot-row { grid-template-columns: 30px minmax(0, 1fr); gap: 6px; }
        .d-item { padding: 4px 4px; }
      }
      .d-item i { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--disabled-text-color, #94a3b8); }
      .d-item.good i { background: var(--byd-good); box-shadow: 0 0 6px color-mix(in srgb, var(--byd-good) 60%, transparent); }
      .d-item.bad { color: var(--byd-bad); border-color: color-mix(in srgb, var(--byd-bad) 45%, var(--byd-border)); }
      .d-item.bad i { background: var(--byd-bad); box-shadow: 0 0 6px color-mix(in srgb, var(--byd-bad) 60%, transparent); }

      /* 胎压：缩小的四轮卡片（内边距、字号、俯视图同步收紧，读数仍清晰） */
      .vehicle-panel .tire-layout { display: grid; grid-template-columns: minmax(0, 1fr) 76px minmax(0, 1fr); gap: 8px; align-items: center; }
      .vehicle-panel .tire-col { display: grid; gap: 6px; }
      .vehicle-panel .tire-car svg { width: 100%; height: auto; display: block; }
      .vehicle-panel .tire { padding: 6px 8px; border-radius: 10px; text-align: center;
        background: color-mix(in srgb, var(--secondary-background-color) 60%, transparent);
        border: 1px solid var(--byd-border); border-top: 2px solid var(--byd-good); }
      .tire-good { border-top-color: var(--byd-good); }
      .tire-warn { border-top-color: var(--byd-warn); background: color-mix(in srgb, var(--byd-warn) 8%, transparent); }
      .tire-critical { border-top-color: var(--byd-bad); background: color-mix(in srgb, var(--byd-bad) 10%, transparent); }
      .vehicle-panel .tire-label { display: inline-flex; align-items: center; gap: 3px; font-size: 10px; color: var(--secondary-text-color); }
      .vehicle-panel .tire-label ha-icon { --mdc-icon-size: 12px; }
      .vehicle-panel .tire-value { font-size: 17px; font-weight: 800; margin-top: 1px; font-variant-numeric: tabular-nums; }
      .vehicle-panel .tire-value small { font-size: 9px; font-weight: 400; color: var(--secondary-text-color); }
      .vehicle-panel .tire-status { font-size: 9px; color: var(--secondary-text-color); margin-top: 1px; }
      .vehicle-panel .status-chips { gap: 6px; }
      .vehicle-panel .status-chip { padding: 4px 8px; font-size: 10px; }

      .footnote { margin-top: 12px; line-height: 1.6; }

      /* 设置页 */
      .settings-card .section-head { margin-bottom: 6px; }
      .set-row { display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 10px 0; border-bottom: 1px dashed var(--byd-border); }
      .set-row:last-of-type { border-bottom: 0; }
      .set-row.set-col { align-items: stretch; flex-direction: column; gap: 7px; }
      .set-label { display: grid; gap: 3px; font-size: 12px; font-weight: 700; color: var(--primary-text-color); }
      .set-label small, .set-note { font-size: 10px; font-weight: 400; line-height: 1.55; color: var(--secondary-text-color); }
      .set-stepper { display: inline-flex; align-items: center; gap: 8px; flex: none; }
      .set-stepper b { min-width: 52px; text-align: center; font-size: 16px; font-weight: 800; font-variant-numeric: tabular-nums; }
      .set-field { display: grid; gap: 6px; padding: 10px 0; border-bottom: 1px dashed var(--byd-border); }
      .set-field:last-of-type { border-bottom: 0; }
      .set-input { width: 100%; padding: 8px 10px; border-radius: 10px; font-size: 12px; font-family: inherit;
        color: var(--primary-text-color); outline: none;
        background: color-mix(in srgb, var(--secondary-background-color) 70%, transparent);
        border: 1px solid var(--byd-border); }
      .set-input:focus { border-color: var(--byd-accent); }

      /* 概览状态标签的悬浮快捷操作面板 */
      .pop-backdrop { position: fixed; inset: 0; z-index: 9000; background: transparent; }
      .pop { position: fixed; z-index: 9001; left: 8px; top: 8px; width: min(320px, calc(100vw - 16px));
        max-height: min(78vh, 520px); overflow: auto; padding: 11px 12px; border-radius: 14px;
        background: var(--card-background-color, #12213d); color: var(--primary-text-color);
        border: 1px solid var(--byd-border);
        box-shadow: 0 18px 44px -14px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.06);
        animation: popIn .16s ease-out; }
      @keyframes popIn { from { opacity: 0; transform: translateY(-4px) scale(.98); } to { opacity: 1; transform: none; } }
      .pop-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; font-weight: 800; margin-bottom: 8px; }
      .pop-state { font-size: 11px; font-weight: 700; color: var(--byd-accent); white-space: nowrap; }
      .pop-text { font-size: 11px; color: var(--secondary-text-color); line-height: 1.5; }
      .pop-actions, .pop-row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
      .pop .btn { padding: 7px 10px; gap: 4px; font-size: 11px; }
      .pop .btn.icon-only { width: 32px; padding: 6px 0; }
      .pop-actions, .pop-row, .pop-list, .pop-group { margin-top: 7px; }
      .pop-group { display: flex; align-items: center; gap: 7px; }
      .pop-group-label { flex: 0 0 28px; font-size: 10px; font-weight: 700; color: var(--secondary-text-color); white-space: nowrap; }
      .pop-chips { flex: 1 1 auto; min-width: 0; display: flex; flex-wrap: wrap; gap: 4px; }
      .pop-chips .mini-chip { padding: 3px 7px; }
      .mini-chip { padding: 4px 9px; border-radius: 999px; font-size: 10px; font-weight: 600; cursor: pointer;
        border: 1px solid var(--byd-border); font-family: inherit;
        background: color-mix(in srgb, var(--secondary-background-color) 60%, transparent); color: var(--primary-text-color);
        transition: transform .15s ease, border-color .18s ease; }
      .mini-chip:hover { border-color: var(--byd-accent); }
      .mini-chip:active { transform: scale(.96); }
      .mini-chip.active { background: var(--byd-accent); border-color: transparent; color: #fff; }
      .pop-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
      .pop-item { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; padding: 5px 8px; border-radius: 9px;
        background: color-mix(in srgb, var(--secondary-background-color) 55%, transparent); border: 1px solid var(--byd-border); }
      .pop-item i { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--byd-good); }
      .pop-item.bad { color: var(--byd-bad); border-color: color-mix(in srgb, var(--byd-bad) 45%, var(--byd-border)); }
      .pop-item.bad i { background: var(--byd-bad); }
      .pop-item em { margin-left: auto; font-style: normal; font-size: 10px; color: var(--secondary-text-color); }
      .pop-temp { display: flex; align-items: center; justify-content: flex-start; gap: 10px; }
      .pop-temp-val { font-size: 17px; font-weight: 800; min-width: 48px; text-align: center; font-variant-numeric: tabular-nums; }
      .pop-note { margin-top: 9px; font-size: 10px; line-height: 1.55; color: var(--secondary-text-color); }
      .pop-note.pop-warn { padding: 7px 9px; border-radius: 9px; color: var(--byd-warn);
        background: color-mix(in srgb, var(--byd-warn) 12%, transparent);
        border: 1px solid color-mix(in srgb, var(--byd-warn) 40%, transparent); }
      /* 操作结果提示（失败原因/刷新反馈） */
      .toast { position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 10000;
        display: flex; align-items: flex-start; gap: 8px; max-width: min(92vw, 460px); padding: 10px 12px 10px 14px;
        border-radius: 12px; font-size: 12px; font-weight: 600; line-height: 1.45;
        background: var(--toast-bg, #12213d); color: var(--toast-ink, #eaf4ff);
        border: 1px solid var(--toast-border, rgba(148,190,255,.28));
        box-shadow: 0 16px 40px -12px rgba(0,0,0,.55); animation: popIn .18s ease-out; }
      .toast > ha-icon { --mdc-icon-size: 18px; flex: none; margin-top: 1px; }
      .toast.err { --toast-bg: #3a1220; --toast-ink: #ffd9de; --toast-border: rgba(255,93,108,.6); }
      .toast.ok { --toast-bg: #0d2b45; --toast-ink: #cfe6ff; --toast-border: rgba(56,189,248,.5); }
      :host(.theme-light) .toast.err { --toast-bg: #fff1f2; --toast-ink: #a11223; --toast-border: #f0a8b0; }
      :host(.theme-light) .toast.ok { --toast-bg: #eaf4ff; --toast-ink: #0b4a72; --toast-border: #9ad0f0; }
      .toast-x { margin-left: 4px; flex: none; display: grid; place-items: center; padding: 2px; cursor: pointer;
        background: transparent; border: 0; color: inherit; opacity: .7; }
      .toast-x:hover { opacity: 1; }
      .toast-x ha-icon { --mdc-icon-size: 16px; }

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

      /* 平板双页签滑动窗口：一屏露出相邻两列，轨道按 --pair 平移（步进按百分比计算，gap 16px 与脚本 PAGER_GAP 一致） */
      .pager { position: relative; --pair: 0; overflow: hidden; }
      .track { display: flex; gap: 16px; align-items: flex-start;
        transform: translateX(calc(var(--pair) * -1 * (100% + 16px) / 2)); will-change: transform; }
      .pager.is-ready .track { transition: transform .36s cubic-bezier(.22, .61, .36, 1); }
      .pager.is-ready.is-dragging .track { transition: none; }
      .pane { flex: 0 0 calc((100% - 16px) / 2); width: calc((100% - 16px) / 2); min-width: 0; }

      @media (max-width: 560px) {
        .hero-body { grid-template-columns: 1fr; }
        .hero-title { font-size: 21px; }
        .hero-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .tire-layout, .vehicle-panel .tire-layout { grid-template-columns: 1fr 1fr; }
        .tire-car { display: none; }
        .tab span { font-size: 11px; }
        .tab { padding: 8px 9px; }
        .tb-tab { padding: 6px 9px; }
        .tb-tab span { font-size: 11px; }
        .tb-name { font-size: 15px; }
      }
      @media (max-width: 460px) {
        .tabs { gap: 3px; padding: 4px; }
        .tab { padding: 8px 3px; gap: 2px; flex: 1 1 0; min-width: 0; }
        .tab span { font-size: 10px; }
        .tab ha-icon { --mdc-icon-size: 13px; }
        .titlebar { gap: 8px; }
        .tb-tabs { gap: 4px; margin-left: 0; flex-basis: 100%; }
        .tb-tab { padding: 5px 8px; gap: 3px; }
        .tb-tab span { font-size: 10px; }
        .tb-tab ha-icon { --mdc-icon-size: 13px; }
      }
      /* 平板及以上：双页签滑动窗口；每列约 346–390px，内部按手机竖屏布局收紧（视口媒体查询在平板上不会命中） */
      @media (min-width: 700px) {
        .tabs { padding: 5px; gap: 6px; margin: 12px 0; }
        .tab { padding: 10px 12px; font-size: 13px; gap: 6px; }
        .tab ha-icon { --mdc-icon-size: 19px; }
        .pager { touch-action: pan-y; overscroll-behavior-x: none; cursor: grab;
          user-select: none; -webkit-user-select: none; }
        .pager.is-dragging { cursor: grabbing; }
        .pane { max-height: calc(100dvh - 204px); overflow-y: auto; overscroll-behavior: contain;
          scrollbar-width: thin; padding-right: 2px; touch-action: pan-y; }
        .pane::-webkit-scrollbar { width: 6px; }
        .pane::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--secondary-text-color) 32%, transparent); border-radius: 999px; }
        .pane input, .pane textarea, .pane select { -webkit-user-select: text; user-select: text; }
        .pane .hero-body { grid-template-columns: 1fr; }
        .pane .hero-title { font-size: 21px; }
        .pane .speed-hud, .pane .temp-hud { width: 54px; padding: 3px 3px 2px; border-radius: 10px; }
        .pane .speed-hud b, .pane .temp-hud b { font-size: 16px; }
        .pane .speed-hud span, .pane .temp-hud span { font-size: 8px; }
        .pane .tire-layout, .pane .vehicle-panel .tire-layout { grid-template-columns: 1fr 1fr; }
        .pane .tire-car { display: none; }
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

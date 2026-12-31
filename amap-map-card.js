/* 高德地图卡片 for Home Assistant
 * 独立 custom card：在高德底图上显示家人与设备位置（WGS84 自动转 GCJ-02）。
 *
 * 为什么用 iframe 包一层 /local/amap-map.html：
 * 高德 JS API 2.0 的拖拽 / 滚轮缩放依赖 document 级别的事件与元素查找，
 * 而 Home Assistant 的 lovelace 卡片位于多层 Shadow DOM 中（事件目标会被重定向到 shadow host），
 * 直接在卡片里 new AMap.Map() 会导致地图能显示但拖不动、缩不了。
 * 放进同源 iframe 后地图是独立文档的顶层元素，交互恢复正常；
 * 卡片只通过 postMessage 把配置和实体坐标同步给 iframe。
 *
 * 历史轨迹：卡片配置 history: true | ["device_tracker.x"] 开启；所有在 entities 中绑定、
 * 且有实时坐标的设备（车辆 / 成员 / 人绑定的手表手机等）都可查看轨迹。点击地图上的轨迹图标
 * 先弹出设备选择器，选定设备后才进入该设备的轨迹（可查 HA recorder 历史并回放，不触碰任何车辆控制）。
 *
 * 高德密钥不写入源码：由 HA 集成 amap_proxy 的鉴权接口 /api/amap_map_config 提供
 * amap_key 与同源 service_host（安全密钥经 /_AMapService 由服务端注入，不下发浏览器）；
 * 也可用 Lovelace 卡片配置 amap_key / amap_security_code 覆盖，随后随 config 消息发给 iframe。
 */
(function () {
  "use strict";

  var FRAME_SRC = "/byd_china/amap-map.html?v=2026.12.31.12";
  var CONFIG_URL = "amap_map_config";

  /* 站点配置（高德 Key / 同源代理地址）在整个页面会话内只需取一次：
     多个地图卡片实例、以及 SPA 内反复进出地图页，都复用同一个 Promise，
     避免每次进入都重新请求、或在请求返回前先向 iframe 发一份空 Key 的配置。 */
  var siteConfigPromise = null;
  function fetchSiteConfig(hass) {
    if (!siteConfigPromise) {
      siteConfigPromise = Promise.resolve()
        .then(function () { return hass.callApi("GET", CONFIG_URL); })
        .then(function (data) {
          if (!data || !data.amap_key) throw new Error("amap_map_config 未返回 amap_key");
          return data;
        })
        .catch(function (err) {
          siteConfigPromise = null; // 失败不缓存，下次进来/下次重试还能再取
          throw err;
        });
    }
    return siteConfigPromise;
  }

  function entityList(config) {
    var list = (config && config.entities) || [];
    return list.map(function (item) {
      if (typeof item === "string") return { entity: item };
      return item || {};
    }).filter(function (item) { return item.entity; });
  }

  /* 历史轨迹开关：
     history: true                 -> entities 里所有带坐标的实体
     history: ["device_tracker.x"] -> 仅列出的实体（仍须在 entities 内）
     实体项 history: false          -> 单独排除 */
  function historyEntities(config) {
    var h = config && config.history;
    if (!h) return [];
    var out = [];
    entityList(config).forEach(function (item) {
      if (item.history === false) return;
      out.push(item.entity);
    });
    if (h === true) return out;
    if (Array.isArray(h)) {
      return h.map(function (x) { return typeof x === "string" ? x : (x && x.entity); })
        .filter(function (id) { return id && out.indexOf(id) >= 0; });
    }
    if (typeof h === "object" && Array.isArray(h.entities)) {
      return h.entities.filter(function (id) { return out.indexOf(id) >= 0; });
    }
    return [];
  }

  /* HA 的区域（zone.*）坐标，供 iframe 在逆地理不可用时给轨迹点兜底命名（如 家/公司） */
  function zoneList(hass) {
    if (!hass || !hass.states) return [];
    var out = [];
    Object.keys(hass.states).forEach(function (id) {
      if (id.indexOf("zone.") !== 0) return;
      var st = hass.states[id];
      var a = (st && st.attributes) || {};
      var lat = Number(a.latitude);
      var lng = Number(a.longitude);
      if (!isFinite(lat) || !isFinite(lng)) return;
      var r = Number(a.radius);
      var name = a.friendly_name || (id === "zone.home" ? "家" : st.state || id);
      out.push({ name: String(name), lat: lat, lng: lng, radius: isFinite(r) ? r : 100 });
    });
    return out;
  }

  function themeDarkMode(hass) {
    var v = hass && hass.themes && hass.themes.darkMode;
    if (v === "dark") return true;
    if (v === "light") return false;
    if (typeof v === "boolean") return v;
    /* undefined/null/"auto"：按已应用的背景色亮度判断 */
    var bg = "";
    try { bg = (getComputedStyle(document.documentElement).getPropertyValue("--primary-background-color") || "").trim(); } catch (e) {}
    if (bg) {
      var probe = document.createElement("span");
      probe.style.display = "none";
      probe.style.color = bg;
      (document.body || document.documentElement).appendChild(probe);
      var c = getComputedStyle(probe).color;
      probe.parentNode.removeChild(probe);
      var m = /rgba?\(([^)]+)\)/.exec(c);
      if (m) {
        var p = m[1].split(",").map(parseFloat);
        return (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255 < 0.5;
      }
    }
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }

  class AmapMapCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = null;
      this._hass = null;
      this._frame = null;
      this._wrap = null;
      this._ready = false;
      this._lastStateJson = "";
      this._dark = null;
      this._siteConfig = {};
      this._siteState = "idle"; // idle | loading | ok | error
      this._siteErrAt = 0;
      this._onMessage = this._onMessage.bind(this);
    }

    setConfig(config) {
      this._config = config || {};
      if (!this._config.entities) {
        this._config.entities = [
          "person.pavel",
          "person.selina",
          "person.aaa",
          "device_tracker.xiaoxun_sw771_f391_watch"
        ];
      }
      this._renderShell();
    }

    set hass(hass) {
      this._hass = hass;
      if (!this._config) return;
      // 失败后 15s 内不重试，避免 hass 高频更新触发请求风暴
      if (this._siteState === "idle" ||
          (this._siteState === "error" && Date.now() - this._siteErrAt > 15000)) {
        this._loadSiteConfig();
      }
      this._postState();
      this._postDark();
    }

    getCardSize() {
      return 8;
    }

    connectedCallback() {
      window.addEventListener("message", this._onMessage);
      this._loadSiteConfig();
      // 重新挂载时 iframe 可能仍是原来的文档（不会重发 hello），所以主动补发一次配置与状态
      if (this._frame && this._frame.contentWindow) {
        this._postConfig();
        this._postState();
        this._postDark();
      }
    }

    disconnectedCallback() {
      window.removeEventListener("message", this._onMessage);
    }

    _loadSiteConfig() {
      if (!this._hass) return;
      if (this._siteState === "ok" || this._siteState === "loading") return;
      var self = this;
      this._siteState = "loading";
      fetchSiteConfig(this._hass).then(function (data) {
        self._siteConfig = data;
        self._siteState = "ok";
        if (self.isConnected) self._postConfig(); // Key 就绪后再发配置
      }).catch(function () {
        self._siteState = "error";
        self._siteErrAt = Date.now();
        if (self.isConnected) self._postConfig(); // 通知 iframe 显示明确错误，而不是一直转圈
      });
    }

    _renderShell() {
      var height = this._config.height || "calc(100vh - 112px)";
      this.shadowRoot.innerHTML = `
        <style>
          :host {
            display: block;
            width: 100%;
          }
          .amap-wrap {
            position: relative;
            width: 100%;
            overflow: hidden;
            background: var(--primary-background-color, #e8eef3);
            border-radius: var(--ha-card-border-radius, 12px);
          }
          @media (max-width: 600px) {
            .amap-wrap {
              height: calc(100dvh - 56px) !important;
              min-height: 360px !important;
            }
          }
          iframe {
            display: block;
            width: 100%;
            height: 100%;
            border: 0;
            background: var(--primary-background-color, #e8eef3);
          }
        </style>
        <div class="amap-wrap"><iframe title="高德地图" allow="fullscreen; geolocation"></iframe></div>
      `;
      this._wrap = this.shadowRoot.querySelector(".amap-wrap");
      this._wrap.style.height = height;
      this._wrap.style.minHeight = "420px";
      this._frame = this.shadowRoot.querySelector("iframe");
      this._frame.src = FRAME_SRC;
    }

    /* iframe 里的地图脚本就绪后会发 hello，收到后再发一次配置与状态 */
    _onMessage(ev) {
      if (!this._frame || ev.source !== this._frame.contentWindow) return;
      var d = ev.data;
      if (!d || typeof d !== "object" || d.source !== "amap-map") return;
      if (d.type === "hello") {
        this._ready = true;
        this._lastStateJson = "";
        var dark = themeDarkMode(this._hass);
        this._dark = dark;
        this._postConfig();
        this._postState();
      } else if (d.type === "history_request") {
        this._replyHistory(d);
      }
    }

    /* iframe 请求某实体某时间段的定位历史（只读 history WebSocket API，不触碰车辆控制）。
       返回点列 [[epochMs, latWGS84, lngWGS84], ...]，按时间升序、跳过无坐标/不可用状态、合并连续同坐标点。 */
    async _replyHistory(req) {
      if (!this._frame || !this._frame.contentWindow) return;
      var entity = String((req && req.entity) || "");
      var out = {
        source: "amap-card",
        type: "history",
        reqId: (req && req.reqId) || 0,
        entity: entity,
        start: req && req.start,
        end: req && req.end,
        points: [],
        error: ""
      };
      if (!entity || historyEntities(this._config).indexOf(entity) < 0) {
        out.error = "history_disabled";
        this._postHistory(out);
        return;
      }
      try {
        if (!this._hass || typeof this._hass.callWS !== "function") throw new Error("callWS 不可用");
        var startMs = Date.parse(req.start);
        var endMs = Date.parse(req.end);
        if (!isFinite(startMs) || !isFinite(endMs)) throw new Error("时间范围无效");
        var res = await this._hass.callWS({
          type: "history/history_during_period",
          start_time: new Date(startMs).toISOString(),
          end_time: new Date(endMs).toISOString(),
          entity_ids: [entity],
          minimal_response: false,
          significant_changes_only: false,
          no_attributes: false
        });
        var list = (res && res[entity]) || [];
        var pts = [];
        var prevKey = "";
        list.forEach(function (st) {
          if (!st) return;
          var state = st.state !== undefined ? st.state : st.s;
          if (state === "unavailable" || state === "unknown") return;
          var attrs = st.attributes || st.a || {};
          var lat = Number(attrs.latitude);
          var lng = Number(attrs.longitude);
          if (!isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) return;
          // HA WS 历史接口：lu/lc 为 epoch 秒；字符串时间为 ISO
          var t = st.last_updated !== undefined ? st.last_updated
            : (st.lu !== undefined ? st.lu : (st.last_changed !== undefined ? st.last_changed : st.lc));
          if (typeof t === "string") t = Date.parse(t);
          else t = Number(t) * 1000;
          if (!isFinite(t) || t < startMs || t > endMs + 60000) return;
          var key = lat.toFixed(5) + "," + lng.toFixed(5);
          if (key === prevKey) {
            // 连续同坐标（停放/抖动）：并入上一点，时间取最后一次上报
            if (pts.length) pts[pts.length - 1][0] = Math.round(t);
            return;
          }
          prevKey = key;
          pts.push([Math.round(t), Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
        });
        pts.sort(function (a, b) { return a[0] - b[0]; });
        out.points = pts;
      } catch (err) {
        out.error = (err && err.message) || String(err);
      }
      this._postHistory(out);
    }

    _postHistory(out) {
      if (!this._frame || !this._frame.contentWindow) return;
      this._frame.contentWindow.postMessage(out, "*");
    }

    _homeWgs84() {
      var cfg = this._config || {};
      var lat = null;
      var lng = null;
      if (cfg.home_position && cfg.home_position.length >= 2) {
        lat = Number(cfg.home_position[0]);
        lng = Number(cfg.home_position[1]);
      } else if (this._hass && this._hass.config) {
        var hLat = Number(this._hass.config.latitude);
        var hLng = Number(this._hass.config.longitude);
        // HA 当前家庭坐标仍是阿姆斯特丹；未修正前不显示错误的“家”标记。
        if (isFinite(hLat) && isFinite(hLng) &&
            hLat > 30 && hLat < 32 && hLng > 120 && hLng < 123) {
          lat = hLat;
          lng = hLng;
        }
      }
      if (lat === null || lng === null || !isFinite(lat) || !isFinite(lng)) return null;
      return [lat, lng];
    }

    _postConfig() {
      if (!this._frame || !this._frame.contentWindow) return;
      // 站点配置还没回来：先不发配置（免得 iframe 收到空 Key 闪出“等待高德 Key”），
      // 等 _loadSiteConfig 成功后会自动再调一次 _postConfig。
      if (this._siteState !== "ok" && this._siteState !== "error") {
        this._loadSiteConfig();
        return;
      }
      var cfg = this._config || {};
      var amapKey = cfg.amap_key || this._siteConfig.amap_key || "";
      var msg = {
        source: "amap-card",
        type: "config",
        config: {
          center: cfg.center || [31.81, 121.69],
          zoom: Number(cfg.zoom || 14),
          show_home: cfg.show_home !== false,
          home_position: this._homeWgs84(),
          dark: this._dark !== null ? this._dark : themeDarkMode(this._hass),
          amap_key: amapKey,
          service_host: this._siteConfig.service_host || "",
          amap_security_code: cfg.amap_security_code || "",
          config_error: (!amapKey && this._siteState === "error") ? "site_config_failed" : "",
          history: historyEntities(cfg),
          zones: zoneList(this._hass)
        }
      };
      this._frame.contentWindow.postMessage(msg, "*");
    }

    /* 当前登录用户（person.*）在 HA 里的原生定位：
       HA Android App 的 WebView 不实现定位权限回调，网页定位拿不到；
       但 App 通过系统定位上报给 HA 的 device_tracker / person 坐标可以用。
       只在坐标足够新且带有效精度时才算可用（acc=0 通常是缓存的旧位置）。 */
    _selfLocation() {
      if (!this._hass || !this._hass.states) return null;
      var states = this._hass.states;
      var uid = this._hass.user && this._hass.user.id;
      var st = null;
      if (uid) {
        Object.keys(states).some(function (id) {
          if (id.indexOf("person.") !== 0) return false;
          var a = states[id].attributes || {};
          if (a.user_id === uid) { st = states[id]; return true; }
          return false;
        });
      }
      if (!st) return null;
      var a = st.attributes || {};
      var lat = Number(a.latitude), lng = Number(a.longitude), acc = Number(a.gps_accuracy);
      if (!isFinite(lat) || !isFinite(lng)) return null;
      var t = Date.parse(st.last_updated || st.last_changed || "");
      if (!isFinite(t)) t = 0;
      return { lat: lat, lng: lng, accuracy: isFinite(acc) ? acc : 0, updated: t, entity: st.entity_id };
    }

    _postState() {
      if (!this._ready || !this._frame || !this._frame.contentWindow) return;
      if (!this._hass || !this._hass.states) return;

      var items = [];
      entityList(this._config).forEach((item) => {
        var stateObj = this._hass.states[item.entity];
        if (!stateObj) return;
        var attrs = stateObj.attributes || {};
        var lat = Number(attrs.latitude);
        var lng = Number(attrs.longitude);
        if (!isFinite(lat) || !isFinite(lng)) return;
        items.push({
          id: item.entity,
          name: item.name || attrs.friendly_name || item.entity,
          state: stateObj.state,
          lat: lat,
          lng: lng,
          source: attrs.source || "",
          updated: stateObj.last_updated ? new Date(stateObj.last_updated).toLocaleString("zh-CN") : "",
          avatar: item.avatar || "",
          photo: item.photo || "",
          photo_tint: item.photo_tint || ""
        });
      });

      var selfLoc = this._selfLocation();
      var json = JSON.stringify({ items: items, self: selfLoc });
      if (json === this._lastStateJson) return;
      this._lastStateJson = json;
      this._frame.contentWindow.postMessage({ source: "amap-card", type: "state", items: items, self: selfLoc }, "*");
    }

    _postDark() {
      var dark = themeDarkMode(this._hass);
      if (this._dark === dark) return;
      this._dark = dark;
      if (!this._ready || !this._frame || !this._frame.contentWindow) return;
      this._frame.contentWindow.postMessage({ source: "amap-card", type: "dark", dark: dark }, "*");
    }
  }

  if (!customElements.get("amap-map-card")) {
    customElements.define("amap-map-card", AmapMapCard);
  }

  window.customCards = window.customCards || [];
  if (!window.customCards.some(function (c) { return c.type === "amap-map-card"; })) {
    window.customCards.push({
      type: "amap-map-card",
      name: "高德地图",
      description: "使用高德底图显示家人与设备位置（自动 WGS84 转 GCJ-02）"
    });
  }
})();

/*--------------------------------
Produced by Nico6719
Copyright (C) 2026 Nico6719

本插件以 GNU AGPL v3.0 授权发布，可自由使用、修改与再分发。
依 AGPL-3.0 第 7(b)(c) 条附加以下条款：
  · 再分发时须保留本署名段与项目地址，不得移除或篡改；
  · 修改版须标注「已修改」，不得冒充原作者发布。
项目地址：https://github.com/Nico6719/YEssential
发布渠道：GitHub / MineBBS / KlpBBS
许可证全文：https://www.gnu.org/licenses/agpl-3.0.html
----------------------------------*/
// 已修改：v2.13.8 经济结算、身份迁移与性能优化。
// LiteLoader-AIDS automatic generated
/// <reference path="c:\Users\Admin/dts/helperlib/src/index.d.ts"/> 
const _modsRoot = String((typeof ll !== "undefined" && ll.pluginsRoot) ? ll.pluginsRoot : "./plugins")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/\/+$/, "");
const YEST_LangDir = _modsRoot + "/YEssential/lang/";
const pluginpath = _modsRoot + "/YEssential/";
const datapath = _modsRoot + "/YEssential/data/";
const NAME = `YEssential`;
const PluginInfo =`基岩版多功能基础插件`;
const version = "2.13.8";
const regversion = version.split(".").map(Number);
const info = "§l§d[-YEST-] §r§l> ";
const offlineMoneyPath = datapath+"/Money/offlineMoney.json";
const offlineNotifyPath = datapath+"/Money/offlineNotify.json";
const langFilePath = YEST_LangDir + "zh_cn.json";

// ── 全局随机颜色对（Logo、Tip、logInfo 共用）────────────────
function randomVividColor() {
    // 排除绿色(90°~150°)和深紫色(260°~300°)
    // 可用色相段：[0,90) [150,260) [300,360) 共 260°
    const rand = Math.random() * 260;
    let h;
    if      (rand < 90)  h = rand;           // 红/橙/黄
    else if (rand < 200) h = rand + 60;      // 青/蓝  (150~260)
    else                 h = rand + 100;     // 粉/洋红 (300~360)

    const s = 0.90 + Math.random() * 0.10;  // 90%~100% 高饱和
    const l = 0.65 + Math.random() * 0.15;  // 65%~80%  高亮度
    const a = s * Math.min(l, 1 - l);
    function f(n) {
        const k = (n + h / 30) % 12;
        return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255);
    }
    return [f(0), f(8), f(4)];
}

function generateColorPair() {
    const c1 = randomVividColor();
    let c2, attempts = 0;
    do {
        c2 = randomVividColor();
        const diff = Math.abs(c1[0]-c2[0]) + Math.abs(c1[1]-c2[1]) + Math.abs(c1[2]-c2[2]);
        if (diff > 150 || attempts++ > 20) break;
    } while (true);
    return [c1, c2];
}

// 全局唯一颜色对，本次启动所有渐变共用
const [GLOBAL_C1, GLOBAL_C2] = generateColorPair();

function globalLerpColor(t) {
    return [
        Math.round(GLOBAL_C1[0] + (GLOBAL_C2[0] - GLOBAL_C1[0]) * t),
        Math.round(GLOBAL_C1[1] + (GLOBAL_C2[1] - GLOBAL_C1[1]) * t),
        Math.round(GLOBAL_C1[2] + (GLOBAL_C2[2] - GLOBAL_C1[2]) * t)
    ];
}
function randomGradientLog(text) {
      text = String(text).replace(/§[0-9a-fk-or]/gi, "");
      const len = text.length;
      if (len === 0) { logger.log('\x1b[0m'); return; }
      // [perf-p3] 原先每字符调 globalLerpColor() 会 new 一个三元组数组（79 字符 = 79 次分配），
      // 改为标量内联；输出与原实现逐字节一致，QuickJS 下 1.6×。
      // t 仍用原表达式 i/(len-1)，避免浮点取倒数相乘引入 1ULP 差异。
      const r1 = GLOBAL_C1[0], g1 = GLOBAL_C1[1], b1 = GLOBAL_C1[2];
      const r2 = GLOBAL_C2[0], g2 = GLOBAL_C2[1], b2 = GLOBAL_C2[2];
      let out = '';
      for (let i = 0; i < len; i++) {
          const t = len <= 1 ? 0 : i / (len - 1);
          out += "\x1b[38;2;" + Math.round(r1 + (r2 - r1) * t) + ";" +
                 Math.round(g1 + (g2 - g1) * t) + ";" +
                 Math.round(b1 + (b2 - b1) * t) + "m" + text[i];
      }
      logger.log(out + '\x1b[0m');
}
(function initLogging() {
  // ── 渐变日志工具 ──────────────────────────────────────────
  function gradientLog(text, r1, g1, b1, r2, g2, b2, level) {
      text = String(text).replace(/§[0-9a-fk-or]/gi, "");
      const len = text.length;
      if (len === 0) { logger.log('\x1b[0m'); return; }
      // [perf-p3] 同 randomGradientLog：去掉模板串与中间变量，输出逐字节一致
      // t 仍用原表达式 i/(len-1)，避免浮点取倒数相乘引入 1ULP 差异。
      let out = '';
      for (let i = 0; i < len; i++) {
          const t = len <= 1 ? 0 : i / (len - 1);
          out += "\x1b[38;2;" + Math.round(r1 + (r2 - r1) * t) + ";" +
                 Math.round(g1 + (g2 - g1) * t) + ";" +
                 Math.round(b1 + (b2 - b1) * t) + "m" + text[i];
      }
      // [fix] info/warn/error 走对应级别，保留 INF/WRN/ERR 前缀；level 缺省按普通 log
      const line = out + '\x1b[0m';
      if (level === 'info') logger.info(line);
      else if (level === 'warn') logger.warn(line);
      else if (level === 'error') logger.error(line);
      else logger.log(line);
  }
  const logInfo  = text => gradientLog(text, GLOBAL_C1[0], GLOBAL_C1[1], GLOBAL_C1[2], GLOBAL_C2[0], GLOBAL_C2[1], GLOBAL_C2[2], 'info');
  const logError = text => gradientLog(text, 255,  80,   0, 200,   0,   0, 'error');
  const logWarn  = text => gradientLog(text, 255, 240,   0, 255, 140,   0, 'warn');
  // 暴露给模块使用（Cleanmgr / AsyncUpdateChecker 等需要按级别输出日志）
  Object.assign(globalThis, { logInfo, logWarn, logError });
})();
globalThis.randomGradientLog = randomGradientLog;

// ── 核心配置文件初始化 ──
let lang = new JsonConfigFile(langFilePath, JSON.stringify({}));
let conf = new JsonConfigFile(pluginpath +"/Config/config.json",JSON.stringify({}));
let homedata, warpdata;

// ── Preinit: 同步加载核心模块 ──
(function preinit() {
    try {
        // 暴露基础变量给 require 沙箱
        Object.assign(globalThis, {
            pluginpath, datapath, conf, lang, info, version, NAME, homedata, warpdata,langFilePath,YEST_LangDir,
        });
        
        // ConfigManager 最先跑，确保 conf 文件在 CachePool 读取前已初始化完毕
        require(pluginpath + "modules/ConfigManager.js");
        require(pluginpath + "modules/I18n.js");
        require(pluginpath + "modules/CachePool.js");
        require(pluginpath + "modules/WriteBackStore.js");
        
        globalThis.homeStore = homedata = WriteBackStore.create(datapath + "homedata.json", "home");
        globalThis.warpStore = warpdata = WriteBackStore.create(datapath + "warpdata.json", "warp");
    } catch (e) {
        logError("[YEssential] 预初始化失败: " + (e.message || e));
        throw e;
    }
})();

// ── Reload Guard ──────────────────────────────────────────────
// 用全局变量保证所有 mc.listen 只注册一次
const __YEST_FIRST_LOAD__ = !globalThis.__YEST_listeners_registered__;

ll.registerPlugin(NAME, PluginInfo,regversion, {
    Author: "Nico6719",
    License: "AGPL-3.0",
    QQ : "1584573887",
});

// [fix] 插件卸载/reload 兜底落盘
ll.onUnload(() => {
    try {
        if (globalThis.WriteBackStore) {
            const n = globalThis.WriteBackStore.flushAll();
            logInfo(`[WriteBackStore] 卸载前成功保存 ${n} 个存储`);
        }
    } catch (e) {
        logError(`[WriteBackStore] 卸载前保存失败: ${e.message}`);
    }
});

// 全局MOTD定时器管理
let motdTimerId = null;

let transdimid = {
    0:"主世界",
    1:"下界",
    2:"末地"
}

// 文件操作工具类
class AsyncFileManager {
    static readFile(path, defaultContent = '{}') {
        try {
            if (!file.exists(path)) {
                file.writeTo(path, defaultContent);
                return JSON.parse(defaultContent);
            }
            const content = file.readFrom(path);
            return JSON.parse(content || defaultContent);
        } catch (e) {
            logger.error(`读取文件失败: ${path}`, e);
            return JSON.parse(defaultContent);
        }
    }

    static writeFile(path, data) {
        try {
            const content = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
            file.writeTo(path, content);
            return true;
        } catch (e) {
            logger.error(`写入文件失败: ${path}`, e);
            return false;
        }
    }
}


// ── Economy 统一读取层（兼容旧config和新Economy块）─────────
// v2.10.5: 改为缓存模式，避免每次 getter 都重读配置文件
// 调用 economyCfg.refresh() 可在 reload 后刷新缓存
const economyCfg = (() => {
    let _cache = null;
    function _load() {
        const e = CachePool.conf("Economy");
        return {
            mode:       e ? (e.mode || "scoreboard") : "scoreboard",
            scoreboard: (e ? e.Scoreboard : CachePool.conf("Scoreboard")) || "money",
            coinName:   (e ? e.CoinName   : CachePool.conf("CoinName"))   || CachePool.lang("CoinName") || "金币",
        };
    }
    return {
        refresh()        { _cache = _load(); },
        get mode()       { return (_cache || (_cache = _load())).mode; },
        get isLLMoney()  { return this.mode === "llmoney"; },
        get scoreboard() { return (_cache || (_cache = _load())).scoreboard; },
        get coinName()   { return (_cache || (_cache = _load())).coinName; },
    };
})();

let modulelist = new JsonConfigFile(pluginpath +"/modules/modulelist.json",JSON.stringify({
  "modules": [
    {
      "path": "ConfigManager.js",
      "name": "ConfigManager"
    },
    {
      "path": "AsyncUpdateChecker.js",
      "name": "AsyncUpdateChecker"
    }
  ]
}));

let rtpdata = new JsonConfigFile(datapath +"/RTPData/Rtpdata.json",JSON.stringify({}));
  
// 六个写回存储直接读 JSON，避免损坏文件在原生 JCF 销毁时再次被解析。
const MdataPath = datapath + "/Money/Moneyranking.json";
const noticeconf = globalThis.noticeStore = WriteBackStore.create(datapath + "/NoticeSettingsData/playersettingdata.json", "noticeconf");
const pvpConfig = globalThis.pvpStore = WriteBackStore.create(datapath + "/PVPSettingsData/pvp_data.json", "pvpConfig");
const MoneyHistory = globalThis.moneyHistoryStore = WriteBackStore.create(datapath + "/Money/MoneyHistory.json", "moneyHistory");
const moneyranking = globalThis.moneyRankingStore = WriteBackStore.create(MdataPath, "moneyRanking");
// P1：XUID 始终按字符串处理，未认证/未知玩家仍按原名读写。
const PlayerIdentity = {
    labels: WriteBackStore.create(datapath + "PlayerLabels.json", "playerLabels"),
    isKey(key) {
        return typeof key === "string" && /^xuid:[1-9][0-9]{0,19}$/.test(key) &&
            (key.length < 25 || key.slice(5) <= "18446744073709551615");
    },
    key(subject) {
        // 不把同名、显示标签或无效 XUID 当作历史归属证明。
        try {
            if (typeof subject === "string" && this.isKey(subject)) return subject;
            const name = typeof subject === "string" ? subject : subject.realName;
            if (!name) return null;
            const pl = typeof subject === "string" ? mc.getPlayer(name) : subject;
            if (pl && pl.realName !== name) return null;
            const uid = pl ? pl.xuid : data.name2xuid(name);
            if (typeof uid !== "string" || !this.isKey("xuid:" + uid)) return null;
            if (!pl && data.xuid2name(uid) !== name) return null;
            return "xuid:" + uid;
        } catch (e) { return null; }
    },
    unavailable() { return info + CachePool.lang("identity.unavailable"); },
    label(key) {
        return this.isKey(key) ? (this.labels.get(key) || "离线玩家") : key;
    },
    bind(pl) {
        const name = pl.realName, key = this.key(pl);
        if (!key) {
            logWarn("无法确认 XUID，跳过个人数据绑定与离线结算: " + name);
            return;
        }
        // 只更新当前身份的显示名。旧名字记录原地保留，不读、不合并、不删除。
        if (this.labels.get(key) !== name) this.labels.set(key, name);
    }
};
globalThis.PlayerIdentity = PlayerIdentity;

const defaultServerConfig = JSON.stringify({
    servers: [
      { server_name: "生存服", server_ip: "127.0.0.1", server_port: 19132 }
    ]
});

let servertp = new JsonConfigFile(datapath +"/TrSeverData/server.json", defaultServerConfig);

let tpacfg = new JsonConfigFile(datapath +"/TpaSettingsData/tpaAutoRejectConfig.json",JSON.stringify({}));

// ── 模块全局依赖注入 ────────────────────────────────────────
// 通过 globalThis 显式暴露供所有模块访问（包括 PVP、Fcam、Notice 等）
var stats = false; // 维护状态，避免 IIFE 内 "stats is not defined"
Object.assign(globalThis, {
    // 配置 & 数据文件
    conf, lang, info, datapath, pluginpath,
    pvpConfig, noticeconf, homedata, warpdata, rtpdata,
    MoneyHistory, moneyranking, tpacfg, servertp,
    offlineMoneyPath, MdataPath,
    // 常量
    YEST_LangDir, NAME, version, regversion, PluginInfo,
    langFilePath,
    // Economy 配置对象（Redpacket.js 等模块需要）
    economyCfg,
    // defaultLangContent 由 modules/I18n.js 加载时写入 globalThis
    // 渐变日志工具（function 声明虽然会提升，但 GLOBAL_C1/C2 是 const，
    // 显式挂载确保 require() 沙箱内也能访问）
    globalLerpColor, randomGradientLog,
    // 文件工具（I18n.js 的 mergeLangFiles 需要）
    AsyncFileManager,
    // ── 工具函数（均为 function 声明，JS 引擎会提升，可安全放此处）──
    // Fcam.js 费用检查（根因：此函数未暴露导致 "smartMoneyCheck is not defined"）
    smartMoneyCheck,
    // 其他 GUI/工具函数（function 声明，提升后可用）
    showInsufficientMoneyGui, openPlayerSelectionGui,
    displayMoneyInfo, ranking,
    transdimid,
    // 注意：Economy / EconomyManager / OfflineMoneyCache / Logger 均为 const，
    // 不能在定义前引用（TDZ）。若模块需要，在其定义后通过
    // globalThis.Economy = Economy; 单独追加。
});

/**
 * YEssential - 模块初始化管理器
 * 自动加载并初始化 modules 文件夹中的所有模块
 */
(function() {

  var BASE_PATH = pluginpath + "modules/";


  var modules = [];
  try {
    var fullPath = BASE_PATH + "modulelist.json";
    var moduleListData = file.readFrom(fullPath);

    if (moduleListData == null || moduleListData == undefined) {
        throw new Error("文件存在但读取内容为空！请检查路径是否正确: " + fullPath);
    }

    var moduleList = JSON.parse(moduleListData);
    modules = moduleList.modules.map(function(module) {
      return {
        path: BASE_PATH + module.path,
        name: module.name
      };
    });

  } catch (err) {
    logError("读取模块列表失败: " + err);
    logError("请确保 " + BASE_PATH + "modulelist.json 文件存在且格式正确");
  }

  /**
   * 初始化所有模块
   */
  function initModules() {

    var loadedCount  = 0;
    var failedCount  = 0;
    var currentIndex = 0;

    function loadNextModule() {
      if (currentIndex >= modules.length) {
        let whConfig = CachePool.conf("wh") || { EnableModule: true, status: 0 };
        stats = whConfig.status === 1;

        if (whConfig.EnableModule && whConfig.status === 1) {
            mc.setMotd(CachePool.conf("wh").motd || "服务器维护中，请勿进入！");
        } else {
            Motd();
        }

        try {
            initializePlugin();

            if (failedCount > 0) {
                const _lf = globalThis.lang || lang;
                logWarn((_lf.get("init.fail")) || "部分模块加载失败，请检查日志");
            } else {
                setTimeout(() => {
                if (CachePool.conf("SimpleLogOutPut")== false) {
                const _l = globalThis.lang || lang;
                logInfo((_l.get("init.success")) || "所有模块加载成功！");
                logInfo("-".repeat(50));
                logInfo((_l.get("Tip1")) || "");
                logInfo((_l.get("Tip2")) || "");
                if (conf.get("WebConsole.EnableModule", true) === false) {
                    logInfo((_l.get("WebUIOffTip")) || "");
                } else {
                    logInfo(((_l.get("WebUITip")) || "").replace("{port}", String(conf.get("WebConsole.Port", 8787))));
                }
                logInfo("-".repeat(50));
                }},100)
            }
        } catch (error) {
            logError("服务器启动初始化失败: " + error.message);
            logError("错误堆栈: " + error.stack);
        }

        return;
      }

      var moduleInfo = modules[currentIndex];
      currentIndex++;

      try {
        if (CachePool.conf("SimpleLogOutPut")== false) {
        logInfo("正在加载模块: " + moduleInfo.name + " (" + moduleInfo.path + ")");
        }
        var module = require(moduleInfo.path);

        if (!module) {
          logWarn("模块 " + moduleInfo.name + " 加载失败: 返回值为空");
          failedCount++;
          setTimeout(loadNextModule, 500);
          return;
        }

        if (typeof module.init === "function") {
          module.init();
          loadedCount++;
        }
        else if (typeof module.initializeConfig === "function") {
          module.initializeConfig();
          loadedCount++;
        }
        else if (module.ConfigManager && typeof module.init === "function") {
          logInfo("执行模块初始化: " + moduleInfo.name + ".init()");
          module.init();
          loadedCount++;
        }
        else {
          loadedCount++;
        }

      } catch (err) {
        logError("✗ 模块 " + moduleInfo.name + " 加载失败: " + err);
        logError("错误堆栈: " + (err.stack || "无堆栈信息"));
        failedCount++;
      }

      // 同步连跑：原先每模块 setTimeout(10) 让出一拍，LSE 定时器随游戏刻(50ms)泵送，
      // 行距实测 46~63ms 全耗在等拍上；改直调后行与行之间只剩模块自身耗时。
      // logo 前的 2000ms 首刷延迟保持不动。
      loadNextModule();
    }
    setTimeout(() => {
        printGradientLogo();   
        loadNextModule();
    }, 2000);
  }
  setTimeout(function() {
    initModules();
  }, 1);
})();
function printGradientLogo() {
    const logo = [
    " __   _______ ____ ____  _____ _   _ _____ ___    _    _     ",
    " \\ \\ / / ____/ ___/ ___|| ____| \\ | |_   _|_ _|  / \\  | |    ",
    "  \\ V /|  _| \\___ \\___ \\|  _| |  \\| | | |  | |  / _ \\ | |    ",
    "   | | | |___ ___) |__) | |___| |\\  | | |  | | / ___ \\| |___ ",
    "   |_| |_____|____/____/|_____|_| \\_| |_| |___/_/   \\_\\_____|",                                                      
    ];

                                               
    const reset = '\x1b[0m';

    // 单行渐变（版本信息 / Tip）—— 与 Logo 共用同一颜色对
    function gradientLine(text) {
        const len = text.length;
        let out = '';
        for (let i = 0; i < len; i++) {
            const t = len <= 1 ? 0 : i / (len - 1);
            const [r, g, b] = globalLerpColor(t);
            out += `\x1b[38;2;${r};${g};${b}m` + text[i];
        }
        return out + reset;
    }

    logger.log('');

    // Logo 主体：逐字符跨行整体渐变
    const totalChars = logo.length * logo[0].length;
    logo.forEach((line, lineIndex) => {
        let coloredLine = '';
        for (let i = 0; i < line.length; i++) {
            const t = (lineIndex * line.length + i) / totalChars;
            const [r, g, b] = globalLerpColor(t);
            coloredLine += `\x1b[38;2;${r};${g};${b}m` + line[i];
        }
        logger.log(coloredLine + reset);
    });

    logger.log('');
    // Tips 和分割线移至所有模块加载完毕后输出，确保 I18n 已就绪
    logger.log(gradientLine(PluginInfo + "版本:" + version + ", 作者：Nico6719"));
    randomGradientLog("-".repeat(50));
}
function initializePlugin() {
    // 第1步：获取并创建计分板
    const scoreboardName = economyCfg.scoreboard;
    
    // 检查计分板是否存在，不存在则创建
    try {
        const allObjectives = mc.getAllScoreObjectives();
        const objectiveExists = allObjectives.some(obj => obj === scoreboardName);
        
        if (!objectiveExists) {
            mc.runcmdEx(`scoreboard objectives add ${scoreboardName} dummy`);
        }   
    } catch (error) {
        logger.error(`创建计分板失败: ${error.message}`);
        // 尝试强制创建
        mc.runcmdEx(`scoreboard objectives add ${scoreboardName} dummy`);
    }
    // 第2步：提示维护功能是否开启
    if (Maintenance.isActive) {
        setTimeout(() => {
            randomGradientLog(CachePool.lang("wh.warn"));
        }, 1000);
    }
    
    const _updateSection = CachePool.conf("Update", globalThis.updateConf);
    const _updateOff = !!_updateSection && (_updateSection.EnableModule === false || _updateSection.EnableModule === 0);
    if (_updateOff) {
        // 关掉自动更新后不再做任何联网检查/文件补齐，明确告知服主后果
        setTimeout(() => {
            logWarn(CachePool.lang("Upd.disabled"));
        }, 3000);
        return;
    }
     else{
    // 第4步：异步初始化更新检查器并检查更新
    setTimeout(() => {
        (async () => {
            try {
                // 先初始化更新检查器（检查缺失文件）
                await AsyncUpdateChecker.init();
                
                // 获取更新配置
                const updateConfig = CachePool.conf("Update", globalThis.updateConf);
                
                // 检查是否启用更新模块
                if (updateConfig && updateConfig.EnableModule) {
                    
                    // 执行更新检查
                    await AsyncUpdateChecker.checkForUpdates(version);
                    
                    // 设置定时检查（如果配置了检查间隔）
                    if (updateConfig.CheckInterval > 0) {
                        setInterval(async () => {
                            try {
                                await AsyncUpdateChecker.checkForUpdates(version);
                            } catch (error) {
                                logger.error(`定时更新检查失败: ${error.message}`);
                            }
                        }, updateConfig.CheckInterval * 60 * 1000);
                    }
                } 
            } catch (error) {
                logger.error(`更新检查失败: ${error.message}`);
            }
        })();
    }, 3000);
}};
// AsyncLanguageManager 已迁移至 modules/I18n.js
function ranking(plname) {
    let pl = mc.getPlayer(plname);
    if (!pl) return;

    const myRealMoney = Economy.get(pl);
    const { rows: rankingData, total, time } = wealthView(PlayerIdentity.key(pl), myRealMoney);
    if (!rankingData.length) return pl.tell(info + CachePool.lang("no.ranking.data"));
    // === 模式 1: 详细 UI ===
    if (CachePool.conf("Economy").RankingModel == "New" ) {

        let form = mc.newSimpleForm()
            .setTitle(`§l§6■ 财富排行榜 ■ §r§8[前${rankingData.length}名]`)
            .setContent(
                `§7服务器总财富: §6${formatMoney(total)}\n` +
                `§7统计时间: §f${new Date(time).toLocaleTimeString()}\n` +
                `§6点击按钮返回菜单 | §a你的余额: ${formatMoney(myRealMoney)}\n` +
                `§8═════════════════════`
            );

        rankingData.forEach((v, index) => {
            const rank = index + 1;
            const percentage = total > 0 ? (v.money / total * 100).toFixed(1) : "0.0";
            
            // 如果这一行是你自己，加粗显示
            const label = PlayerIdentity.label(v.name);
            let entryName = v.name === PlayerIdentity.key(pl) ? `§e§l[我] ${label}§r` : label;

            form.addButton(
                `${getRankPrefix(rank)} §l${rank}. §r${entryName}\n` +
                `§l§c├ 持有: ${formatMoney(v.money)}` +
                ` §r§l占比: §a${percentage}%`
            );
        });

        pl.sendForm(form, (pl, id) => {
            if (id !== null) pl.tell(info + CachePool.lang("money.callback.menu"));
            pl.runcmd("moneygui");
        });

        // 格式化数字函数
        function formatMoney(amount) {
            if (amount === undefined || amount === null) return "0";
            if (amount >= 1e6) return (amount / 1e6).toFixed(1) + "M";
            if (amount >= 1e3) return (amount / 1e3).toFixed(1) + "K";
            return amount.toLocaleString();
        }

        // 排名图标函数
        function getRankPrefix(rank) {
            return ["§b☆", "§c◆", "§a▣"][Math.min(2, rank - 1)] || "§7";
        }
    } 
    // === 模式 0: 简单文本列表 ===
    else {
        let form = mc.newSimpleForm();
        let str = '';
        rankingData.forEach((v) => {
            str += `${PlayerIdentity.label(v.name)}: ${v.money}\n`;
        });
        form.setTitle(CachePool.lang("ranking.list"));
        form.setContent(str);
        pl.sendForm(form, (pl, id) => {
            if (id == null) pl.runcmd("moneygui");
        });
    }
}

// 只保留前 51 名：若查看者的实时余额降低，用第 51 名补位。
// 同额按原存储顺序；不把打开表单当作一次数据修改。
let wealthCache = null;
function insertRank(rows, name, money) {
    if (rows.length === 51 && rows[50].money >= money) return;
    let lo = 0, hi = rows.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (rows[mid].money >= money) lo = mid + 1;
        else hi = mid;
    }
    rows.splice(lo, 0, {name, money});
    if (rows.length > 51) rows.pop();
}

function wealthSnapshot() {
    const version = moneyranking.stats().writes;
    if (wealthCache && wealthCache.version === version) return wealthCache;
    let total = 0;
    const top = [];
    moneyranking.forEachEntry((money, name) => {
        if (!PlayerIdentity.isKey(name) || !Number.isFinite(money)) return;
        total += money;
        insertRank(top, name, money);
    });
    wealthCache = {version, total, top, rows:top.slice(0, 50), time: Date.now()};
    return wealthCache;
}

function wealthView(name, live) {
    const snapshot = wealthSnapshot();
    if (!PlayerIdentity.isKey(name)) return snapshot;
    const saved = moneyranking.get(name);
    if (!Number.isFinite(live) || saved === live) return snapshot;
    const rows = snapshot.top.filter(item => item.name !== name);
    insertRank(rows, name, live);
    return {total:snapshot.total - (Number.isFinite(saved) ? saved : 0) + live,
        rows:rows.slice(0, 50), time:snapshot.time};
}

function updateSinglePlayerCache(pl, balance) {
    // 排名是派生数据；缓存异常不能改变资金操作结果。
    try {
        if (!pl || !pl.realName) return;
        const value = balance === undefined ? Economy.get(pl) : balance;
        const key = PlayerIdentity.key(pl);
        if (key && Number.isFinite(value) && moneyranking.get(key) !== value) moneyranking.set(key, value);
    } catch (e) { logWarn("[Economy] 同步排行榜失败: " + e.message); }
}

if (__YEST_FIRST_LOAD__) {
    // 捕获其他插件、命令等外部改动，持久化统一交给 WriteBackStore。
    setInterval(() => {
        CachePool.getOnlinePlayers().forEach(pl => updateSinglePlayerCache(pl));
    }, 30000);
    mc.listen("onLeft", pl => {
        CachePool.invalidatePlayerList();
        updateSinglePlayerCache(pl);
    });
}
// YEssential.js - servers 命令
if (CachePool.conf("CrossServerTransfer")?.EnabledModule) {
let Sercmd = mc.newCommand("servers", "§l§a跨服传送", PermType.Any);
Sercmd.overload([]);
Sercmd.setCallback((cmd, ori, out, res) => {
    const pl = ori.player;
    if (!pl || typeof pl.sendText !== "function") {
        logError(info+CachePool.lang("player.isnull"));
        return;
    }
    let config = CachePool.conf("CrossServerTransfer");
    let serverList = [];
    try {
        serverList = config.servers || [];
    } catch (e) {
        logError(CachePool.lang("server.config.loaderror") + " " + (e && e.message ? e.message : e));
        pl.tell(info + CachePool.lang("server.load.error"));
        return;
    }

    if (serverList.length === 0) {
        logError(CachePool.lang("no.server.cantpto"));
        pl.tell(info + CachePool.lang("no.server.can.tp"));
        return;
    }

    let form = mc.newSimpleForm();
    form.setContent(CachePool.lang("choose.a.server"))
    form.setTitle(CachePool.lang("server.from.title"));
    serverList.forEach((server) => {
        form.addButton(`§l§b${server.server_name}\n§7IP: ${server.server_ip}:${server.server_port}`);
    });

    pl.sendForm(form, (pl, id) => {
        if (id === null) return;

        const targetServer = serverList[id];
        if (!targetServer) {
            pl.tell(info + CachePool.lang("server.no.select"));
            return;
        }

        try {
            pl.transServer(targetServer.server_ip, targetServer.server_port);
            mc.broadcast(info+`§a${pl.realName} 前往了 ${targetServer.server_name}`);
        } catch (e) {
            logError(CachePool.lang("tpa.fail") + " " + (e && e.message ? e.message : e));
            pl.tell(info + CachePool.lang("server.tp.fail"));
        }
    });
});
Sercmd.setup();
} // end if (CachePool.conf("CrossServerTransfer")?.EnabledModule)
//Hub
if (CachePool.conf("Hub")?.EnabledModule) {
const hubcmd = mc.newCommand("hub", "打开回城菜单", PermType.Any);
hubcmd.overload([]);
hubcmd.setCallback((cmd, ori, out, res) => {
    const pl = ori.player;
    if (!pl) return out.error(CachePool.lang("warp.only.player"));
    const Hub = CachePool.conf("Hub");
    const form = mc.newSimpleForm();
    form.setTitle(CachePool.lang("hub.tp.check"));
    form.setContent([
        '§e目标位置：',
        `§bX: §f${Hub.x}`,
        `§bY: §f${Hub.y}`,
        `§bZ: §f${Hub.z}`,
        `§b维度: §f${getDimensionName(Hub.dimid)}`
    ].join('\n'));
    form.addButton(CachePool.lang("hub.tp.now"), 'textures/ui/confirm');
    form.addButton(CachePool.lang("hub.tp.notnow"), 'textures/ui/cancel');
    pl.sendForm(form, (pl, id) => {
        if (id === 0) teleportPlayer(pl);
    });
});
hubcmd.setup();

// 注册 /sethub 指令
const sethubcmd = mc.newCommand("sethub", "设置回城点", PermType.GameMasters);
sethubcmd.overload([]);
sethubcmd.setCallback((cmd, ori, out, res) => {
    const pl = ori.player;
    if (!pl) return out.error(CachePool.lang("warp.only.player"));
    if (!pl.isOP()) {
        pl.tell(info + CachePool.lang("player.not.op"));
        return;
    }
    const feet = pl.feetPos;
    const Hubdata = {
        "x": Number(feet.x).toFixed(1) * 1,
        "y": Number(feet.y).toFixed(1) * 1,
        "z": Number(feet.z).toFixed(1) * 1,
        "dimid": feet.dimid,
        isSet: true,
        EnabledModule: true
    };
    CachePool.setConf("Hub", Hubdata);
    pl.tell([
        '§a回城点已设置为：',
        `§eX: §f${Number(feet.x).toFixed(1)}`,
        `§eY: §f${Number(feet.y).toFixed(1)}`,
        `§eZ: §f${Number(feet.z).toFixed(1)}`,
        `§e维度: §f${getDimensionName(feet.dimid)}`
    ].join('\n'));
});
sethubcmd.setup();
} // end if (CachePool.conf("Hub")?.EnabledModule)

// 维度ID转名称
function getDimensionName(id) {
    const dimensions = {
        0: "主世界",
        1: "下界",
        2: "末地"
    };
    return dimensions[id] || `未知维度 (ID: ${id})`;
}
// 传送功能
function teleportPlayer(pl,player) {
    try {
        const Hub =CachePool.conf("Hub")
        // [fix] dimid 字段名与 /sethub 保存时一致；移除非法第5参数 {checkMatrix}
        pl.teleport(
            parseFloat(Hub.x),
            parseFloat(Hub.y),
            parseFloat(Hub.z),
            parseInt(Hub.dimid)
        );
        pl.tell(info+CachePool.lang("hub.tp.success"));
    } catch (e) {
        // [fix] tagged template 语法错误，改为字符串拼接
        pl.tell(info + CachePool.lang("hub.tp.fail") + e.message);
        logger.error(e.stack);
    }
}
// 金币信息显示函数
function displayMoneyInfo(pl, target, isSelf = true) {
    if (!pl || !target) return CachePool.lang("money.getinfo.fail");
    const prefix = isSelf ? "你的" : `玩家 ${target.realName} 的`;
    
    if (!economyCfg.isLLMoney) {
        const money = target.getScore(economyCfg.scoreboard);
        pl.sendText(info + `${prefix}当前金币为：${money}`);
        return `${prefix}${CachePool.conf("Economy").CoinName}为: ${money}`;
    } else {
        const money = target.getMoney();
        pl.sendText(info + `${prefix}当前LLMoney金币为：${money}`);
        return `${prefix}${CachePool.conf("Economy").CoinName}为: ${money}`;
    }
}

if (__YEST_FIRST_LOAD__) {
mc.listen("onConsoleCmd",(cmd)=>{
    if(cmd.toLowerCase() != "stop" || CachePool.lang("stop.msg") == 0 ) return
    let msg = CachePool.lang("stop.msg")
    CachePool.getOnlinePlayers().forEach((pl)=>{
        pl.disconnect(msg)
    })
    setTimeout(() => {
        mc.runcmdEx("stop")  //再次尝试
    }, 500)
})
}
// ==================== 自杀 / 死亡点传送 冷却系统 ====================
// key: 玩家名, value: 冷却结束时间戳(ms)
const suicideCooldownMap = new Map();
const backCooldownMap = new Map();

/**
 * 检查并（在未冷却时）设置冷却
 * @returns {number} 剩余冷却秒数，0 表示当前不在冷却中（本次调用已顺带设置了新的冷却）
 */
function checkAndStartCooldown(map, plname, cooldownSec) {
    const now = Date.now();
    const next = map.get(plname) || 0;
    if (now < next) {
        return Math.ceil((next - now) / 1000);
    }
    if (cooldownSec > 0) map.set(plname, now + cooldownSec * 1000);
    return 0;
}

//自杀模块

if (CachePool.conf("Suicide")?.EnabledModule) {
let suicidecmd = mc.newCommand("suicide","自杀",PermType.Any)
suicidecmd.overload([])
suicidecmd.setCallback((cmd,ori,out,res)=>{
    let pl = ori.player
    const suicideCfg = CachePool.conf("Suicide") || {};

    let cd = Number(suicideCfg.cooldown) || 0;
    let remain = checkAndStartCooldown(suicideCooldownMap, pl.realName, cd);
    if (remain > 0) return pl.tell(info + CachePool.lang("suicide.cooldown").replace("${time}", remain));

    if(!economyCfg.isLLMoney){
            if(!smartMoneyCheck(pl.realName,suicideCfg.cost,"自杀指令")) { suicideCooldownMap.delete(pl.realName); return pl.tell(info + CachePool.lang("money.no.enough")); }
    }else{
            if(!smartMoneyCheck(pl.realName,suicideCfg.cost,"自杀指令")) { suicideCooldownMap.delete(pl.realName); return pl.tell(info + CachePool.lang("money.no.enough")); }
    }
    pl.tell(info + CachePool.lang("suicide.kill.ok"));
    pl.kill()

})
suicidecmd.setup()
} // end if (CachePool.conf("Suicide")?.EnabledModule)

function Motd(){
    // 清理旧的定时器，防止内存泄漏
    if (CachePool.conf("Motd")?.EnabledModule == 0 ) return;

    if (motdTimerId !== null) {
        clearInterval(motdTimerId);
        motdTimerId = null;
    }
    
    let motds = CachePool.conf("Motd").message;
    if (!motds || motds.length === 0) {
        logWarn(CachePool.lang("Motd.config.isemp"));
        return;
    }
    
    let index = 0;
    motdTimerId = setInterval(() => {
        mc.setMotd(motds[index]);
        index = (index + 1) % motds.length;
    }, 5000);
}

//维护模块
// 初始化维护状态变量，从配置读取

const Maintenance = {
    get config() { return CachePool.conf("wh") || { EnableModule: true, status: 0 }; },
    get isActive() { return this.config.status === 1; },
    setStatus: function(status) {
        let c = this.config;
        c.status = status ? 1 : 0;
        CachePool.setConf("wh", c);
        return status;
    }
};

let whcmd = mc.newCommand("wh", "维护模式", PermType.GameMasters)
whcmd.overload([])

whcmd.setCallback((cmd, ori, out, res) => {
    let pl = ori.player;
    if (!Maintenance.config.EnableModule) return out.error(CachePool.lang("module.no.Enabled"));
    const newState = Maintenance.setStatus(!Maintenance.isActive);
    if (!pl) {
    randomGradientLog(`维护模式已${newState ? "开启" : "关闭"}`);
    }else{
    pl.sendText(`维护模式已${newState ? "开启" : "关闭"}`);
    }
    if (newState) {
        // 开启维护模式时：停止MOTD轮播，设置维护信息
        if (motdTimerId !== null) {
            clearInterval(motdTimerId);
            motdTimerId = null;
        }
        const whConfig = CachePool.conf("wh");
        mc.setMotd(whConfig.whmotdmsg);
        CachePool.getOnlinePlayers().forEach((player) => {
            if (!player.isOP()) {
                player.kick(whConfig.whmotdmsg);
            }
        });
    } else {
        // 关闭维护模式时：恢复MOTD轮播
        Motd();
    }
})
whcmd.setup()

if (__YEST_FIRST_LOAD__) {
mc.listen("onPreJoin", (pl) => {
    // 检查模块是否启用
    let currentConfig = CachePool.conf("wh") || { EnableModule: true, status: 0 , whmotdmsg: "服务器维护中，请勿进入！", whgamemsg: "服务器正在维护中，请您稍后再来!"};
    if (!currentConfig.EnableModule) return;
    if (pl.isOP()) return;
    if (Maintenance.isActive) {
        pl.kick(currentConfig.whgamemsg);            
    }
})
}

function getUniqueTimestamp() {
    return system.getTimeStr() + "-" + system.randomUuid();
}

// moneys指令相关
const moneycmd = mc.newCommand("moneys", "金币", PermType.GameMasters);
moneycmd.mandatory("option", ParamType.String);
moneycmd.optional("player", ParamType.String);
moneycmd.optional("amount", ParamType.Int);
moneycmd.overload(["option", "player", "amount"]);
moneycmd.setCallback((cmd, ori, out, res) => {
    if (typeof res.player !== "string" || res.player.trim() === "") {
        return out.error(info + CachePool.lang("moneys.command.error"));
    }

    const targetPl = mc.getPlayer(res.player);
    if (!targetPl) return out.error(info + CachePool.lang("money.tr.noonline"));

    const coinName = economyCfg.coinName;

    const logAndNotify = (actionKey, successKey, economyMethod, amount) => {
        if (amount === undefined || amount === null) {
            return out.error(`§c请指定数量！用法: /moneys ${res.option} <玩家> <数量>`);
        }
        if (economyMethod === 'set' && amount < 0) {
            return out.error(info + CachePool.lang("key.not.number"));
        }
        if ((economyMethod === 'add' || economyMethod === 'reduce') && amount <= 0) {
            return out.error(info + CachePool.lang("key.not.number"));
        }
        if (!PlayerIdentity.key(targetPl)) return out.error(PlayerIdentity.unavailable());
        if (!Economy.admin(targetPl, economyMethod, amount)) return out.error(moneyError());
        const operatorName = ori.player ? ori.player.realName : "控制台";
        Logger.add(targetPl.realName, `${coinName}${CachePool.lang(actionKey)}${amount} (操作员: ${operatorName})`);
        out.success(info + CachePool.lang(successKey)
            .replace("${player}", res.player)
            .replace("${coin}", coinName)
            .replace("${amount}", amount));
    };

    const handlers = {
        set:     () => logAndNotify("money.op.set",    "moneys.set.success", "set",    res.amount),
        add:     () => logAndNotify("money.op.add",    "moneys.add.success", "add",    res.amount),
        del:     () => logAndNotify("money.op.remove", "moneys.del.success", "reduce", res.amount),
        get:     () => {
            out.success(info + CachePool.lang("moneys.get.result")
                .replace("${player}", res.player)
                .replace("${coin}", coinName)
                .replace("${amount}", Economy.get(targetPl)));
        },

        history: () => {
            // 统一调用
            showUnifiedHistory(ori.player, res.player); 
        }
    };

    const handler = handlers[res.option];
    if (handler) handler();
    else out.error(info + CachePool.lang("moneys.command.error"));
});
moneycmd.setup();
let moneygui = mc.newCommand("moneygui","金币", PermType.Any)
moneygui.overload([])
moneygui.setCallback((cmd,ori,out,res)=>{
    let pl = ori.player
    if(!pl) return out.error(CachePool.lang("warp.only.player"))
    if(pl.isOP()){
        OPMoneyGui(pl.realName)
    }else{
        MoneyGui(pl.realName)
    }

})
moneygui.setup()

function MoneyGui(plname){
    let pl = mc.getPlayer(plname)
    if(!pl) return

    // [fix] 一次读取，后续复用，避免每次 addButton 都重新读配置文件
    const econConf  = CachePool.conf("Economy");
    const coinName  = econConf.CoinName;
    const rpEnabled = CachePool.conf("RedPacket")?.EnabledModule == 1;

    let fm = mc.newSimpleForm()
    fm.setTitle(coinName)
    fm.addButton((CachePool.lang("money.query") || "查询") + coinName, "textures/ui/MCoin")
    fm.addButton((CachePool.lang("money.transfer") || "转账") + coinName, "textures/ui/trade_icon")
    fm.addButton(CachePool.lang("money.offline.transfer.btn") || "转账给离线玩家", "textures/ui/FriendsDiversity")
    fm.addButton((CachePool.lang("money.view") || "查看") + coinName + (CachePool.lang("money.history") || "历史记录"), "textures/ui/book_addtextpage_default")
    fm.addButton(coinName + (CachePool.lang("money.player.list") || "排行榜"), "textures/ui/icon_book_writable")
    if (rpEnabled){
        fm.addButton(CachePool.lang("rp.menu.1") || "红包", "textures/ui/gift_square")
    }
    pl.sendForm(fm,(pl,id)=>{
        if(id == null) return pl.tell(info + CachePool.lang("gui.exit"));
        
        let currentId = id;
        if (!rpEnabled && currentId >= 5) {
            currentId += 1;
        }

        switch(currentId){
           case 0:
                let fm = mc.newSimpleForm()
                fm.setTitle(CachePool.lang("money.query") + coinName)
                const content = displayMoneyInfo(pl, pl);
                fm.setContent(content);
                pl.sendForm(fm, (pl, id) => {
                if (id === null) return pl.runcmd("moneygui");
                });
                break;
            case 1:
                MoneyTransferGui(pl.realName)
                break;
            case 2:
                MoneyTransferOfflineGui(pl.realName)
                break;
            case 3:
                showUnifiedHistory(pl, pl.realName);
                break;
            case 4:
                ranking(pl.realName)
                break;
            case 5:
                redpacketgui(pl.realName)
                break
        }
    })
}
function redpacketgui(plname) {
    const pl = mc.getPlayer(plname);
    if (!pl) return;

    const fm = mc.newSimpleForm();
    fm.setTitle(CachePool.lang("rp.menu.1"));
    fm.addButton(CachePool.lang("rp.send.packet"), "textures/ui/trade_icon");
    fm.addButton(CachePool.lang("rp.open.packet"), "textures/ui/MCoin");
    fm.addButton(CachePool.lang("rp.all.help"), "textures/ui/book_addtextpage_default");

    pl.sendForm(fm, (pl, id) => {
        if (id === null) return pl.tell(info + CachePool.lang("gui.exit"));

        switch (id) {
            case 0: // 发红包界面
                const sendFm = mc.newCustomForm().setTitle(CachePool.lang("rp.send.packet"));
                sendFm.addDropdown(CachePool.lang("redpacket.type"), [
                    CachePool.lang("rp.random.packet"), 
                    CachePool.lang("rp.average.packet")
                ]);
                sendFm.addInput(CachePool.lang("rp.send.amount"), "请输入总金额", "1", CachePool.lang("rp.send.amount.tip") || "");
                sendFm.addInput(CachePool.lang("rp.send.count"), "请输入红包个数", "1", CachePool.lang("rp.send.count.tip") || "");

                pl.sendForm(sendFm, (pl, data) => {
                    if (data === null || data === undefined) return pl.runcmd("moneygui");
                    // 这里的索引必须严格对应上面的 add 顺序：
                    // data[0] -> Dropdown (类型)
                    // data[1] -> Input (金额)
                    // data[2] -> Input (个数)
                    const type = data[0];
                    let amountStr = data[1];
                    let countStr = data[2];

                    // 1. 金额验证
                    if (!amountStr) return pl.tell(info + CachePool.lang("money.tr.noinput"));
                    
                    let amount;
                    if (amountStr.toLowerCase() === "all") {
                        amount = Economy.get(pl);
                    } else if (/^\d+$/.test(amountStr)) {
                        amount = parseInt(amountStr);
                    } else {
                        return pl.tell(info + CachePool.lang("key.not.number"));
                    }

                    if (amount <= 0) return pl.tell(info + CachePool.lang("money.must.bigger0"));

                    // 2. 个数验证
                    if (!countStr) return pl.tell(info + CachePool.lang("money.tr.noinput"));
                    if (!/^\d+$/.test(countStr)) return pl.tell(info + CachePool.lang("key.not.number"));
                    
                    const count = parseInt(countStr);
                    if (count <= 0) return pl.tell(info + CachePool.lang("money.must.bigger0"));

                    // 3. 余额校验
                    const myMoney = Economy.get(pl);
                    if (amount > myMoney) {
                        return pl.sendText(info + CachePool.lang("rp.count.bigger.yourmoney") + CachePool.conf("Economy").CoinName);
                    }

                    // 4. 执行命令
                    // 假设红包系统通过指令触发，type 0 为随机红包，1 为普通(平均)红包
                    const cmdSuffix = (type === 0) ? "" : " average";
                    pl.runcmd(`rp send ${amount} ${count}${cmdSuffix}`);
                });
                break;

            case 1: // 领取/列表
                pl.runcmd("rp list");
                break;

            case 2: // 帮助
                showRpHelp(pl);
                break;
        }
    });
}

function OPMoneyGui(plname){
    let pl = mc.getPlayer(plname)
    if(!pl) return
    const coinName  = economyCfg.coinName;
    const rpEnabled  = CachePool.conf("RedPacket")?.EnabledModule == 1;
    let fm = mc.newSimpleForm()
    fm.setTitle("(OP)"+coinName)
    fm.addButton((CachePool.lang("money.op.add") || "增加玩家的") + coinName, "textures/ui/icon_best3")
    fm.addButton((CachePool.lang("money.op.remove") || "减少玩家的") + coinName, "textures/ui/redX1")
    fm.addButton((CachePool.lang("money.op.set") || "设置玩家的") + coinName, "textures/ui/gear")
    fm.addButton(CachePool.lang("money.op.offline.btn") || "对离线玩家进行金币操作", "textures/ui/FriendsDiversity")
    fm.addButton((CachePool.lang("money.op.look") || "查看玩家的") + coinName, "textures/ui/MCoin")
    fm.addButton("查看玩家的" + coinName + "历史记录", "textures/ui/book_addtextpage_default")
    fm.addButton("全服" + coinName + "排行榜", "textures/ui/icon_book_writable")
    if (rpEnabled){
        fm.addButton(CachePool.lang("rp.menu.1") || "红包", "textures/ui/gift_square")
    }
    fm.addButton(CachePool.lang("money.gui.useplayer") || "使用玩家的金钱菜单", "textures/ui/icon_multiplayer")
    
    pl.sendForm(fm,(pl,id)=>{
        if(id == null) return pl.tell(info + CachePool.lang("gui.exit"));
        
        let currentId = id;
        if (!rpEnabled && currentId >= 7) {
            currentId += 1;
        }

        switch(currentId){
            case 0:
                MoneyAddGui(pl.realName)
                break
            case 1:
                MoneyReduceGui(pl.realName)
                break
            case 2:
                MoneySetGui(pl.realName)
                break
            case 3:
                OPOfflineMoneyGui(pl.realName)
                break
            case 4:
                MoneyGetGui(pl.realName)
                break
            case 5:
                MoneyHistoryGui(pl.realName)
                break
            case 6:
                ranking(pl.realName)
                break
            case 7:
                redpacketgui(pl.realName)
                break
            case 8:
                MoneyGui(pl.realName)
                break
        }
    })
}

// 已修改：外部余额接口和 JSON 不共享事务。先记录待核对操作，再变更余额。
// 明确失败可撤销；异常或补偿失败保留记录，重启后也禁止自动重放。
const Settlement = {
    path: datapath + "Money/p0-pending.json",
    pending: null,
    busy: false,
    load() {
        if (this.pending !== null) return this.pending;
        const records = File.exists(this.path) ? JSON.parse(File.readFrom(this.path)) : {};
        if (!records || typeof records !== "object" || Array.isArray(records) ||
            Object.values(records).some(r => !r || !Array.isArray(r.keys) || !r.keys.length))
            throw new Error("待核对文件格式错误");
        this.pending = records;
        return records;
    },
    run(keys, kind, details, action) {
        if (this.busy) return false;
        this.busy = true;
        let id;
        try {
            // 同时匹配旧姓名与稳定身份，避免改名后重放未核对的结算。
            const accounts = keys.filter(k => k.startsWith("player:"))
                .map(k => PlayerIdentity.key(k.slice(7))).filter(Boolean).map(key => "player:" + key);
            keys = Array.from(new Set(keys.concat(accounts)));
            const old = this.load();
            for (const [key, record] of Object.entries(old)) {
                if (keys.some(k => record.keys.includes(k))) {
                    logWarn(`[Economy] ${kind} 暂停，存在待核对记录: ${key}`);
                    return false;
                }
            }
            id = system.randomUuid();
            const rec = { keys, kind, details, time: system.getTimeStr(), mode: economyCfg.mode };
            const next = { ...old, [id]: rec };
            WriteBackStore.writeSnapshot(this.path, next);
            this.pending = next;
            const ok = action();
            if (typeof ok !== "boolean") throw new Error("操作结果不确定");
            WriteBackStore.writeSnapshot(this.path, old);
            this.pending = old;
            if (!ok) logWarn(`[Economy] ${kind} 未完成: ${id}`);
            return ok;
        } catch (e) {
            logError(`[Economy] ${kind} 异常，请核对 p0-pending.json (${id || "读取失败"}): ${e.message || e}`);
            return false;
        } finally {
            this.busy = false;
        }
    }
};
globalThis.Settlement = Settlement;
function moneyError() {
    return info + CachePool.lang("money.settlement.failed");
}
function validMoney(type, amount) {
    return ["set", "add", "reduce"].includes(type) && Number.isSafeInteger(amount) &&
        amount >= 0 && (economyCfg.isLLMoney || amount <= 2147483647);
}

const OfflineMoneyCache = {
    _mem: null,
    load() {
        if (this._mem !== null) return this._mem;
        const obj = File.exists(offlineMoneyPath) ? JSON.parse(File.readFrom(offlineMoneyPath)) : {};
        if (!obj || typeof obj !== "object" || Array.isArray(obj) ||
            Object.values(obj).some(list => !Array.isArray(list))) throw new Error("离线队列格式错误");
        this._mem = Object.assign(Object.create(null), obj);
        return this._mem;
    },
    replace(name, list) {
        const next = Object.assign(Object.create(null), this.load());
        if (list.length) next[name] = list;
        else delete next[name];
        WriteBackStore.writeSnapshot(offlineMoneyPath, next);
        this._mem = next;
    },
    add(name, type, amount, message, boundKey) {
        if (!name || !validMoney(type, amount)) return false;
        try {
            const op = {type, amount, timestamp: system.getTimeStr(), message};
            const key = boundKey === undefined ? PlayerIdentity.key(name) : boundKey;
            if (!PlayerIdentity.isKey(key)) return false;
            const rows = this.load()[key] || [];
            this.replace(key, rows.concat(op));
            return true;
        } catch (e) {
            logError(`[Economy] 离线入队失败 (${name}): ${e.message}`);
            return false;
        }
    },
    get(name) {
        const db = this.load(), key = PlayerIdentity.key(name);
        return key ? db[key] || [] : [];
    },
    apply(player) {
        const name = player.realName, key = PlayerIdentity.key(player);
        // 只结算明确绑定本账号的队列。旧名队列即使同名也不能自动发放。
        if (!key) return false;
        const list = this.load()[key] || [];
        if (!list.length) return true;
        // 每批先持久化一条待核对记录。出错时只提交已完成的前缀，禁止跨过失败项。
        const batch = list.slice(0, 32);
        const done = [];
        const committed = Settlement.run(["player:" + name, "player:" + key], "离线结算",
            {name, key, batch, before: Economy.get(player)}, () => {
                for (const op of batch) {
                    if (!op || !validMoney(op.type, op.amount)) break;
                    if (!Economy.execute(player, op.type, op.amount, "离线期间变动", false, true)) break;
                    done.push({op, balance: Economy.get(player)});
                }
                if (!done.length) return false;
                if (this.load()[key] !== list) throw new Error("离线队列在结算期间发生变化");
                this.replace(key, list.slice(done.length));
                return true;
            });
        if (!committed) return false;
        for (const {op, balance} of done) {
            try {
                player.sendText(op.message || EconomyNotify.fmt.system(op.type, op.amount,
                    economyCfg.coinName, "离线期间变动 | 余额: " + balance));
            } catch (e) { logWarn(`[Economy] 离线变动通知失败: ${e.message}`); }
        }
        if (done.length < batch.length) {
            logWarn("[Economy] 离线结算中断，剩余记录已保留: " + name);
            return false;
        }
        if (this.load()[key]?.length) {
            setTimeout(() => {
                const online = mc.getPlayer(name);
                if (!online || PlayerIdentity.key(online) !== key) return;
                try { if (this.apply(online)) EconomyNotify.apply(online); }
                catch (e) { logError("[Economy] 离线队列续批失败: " + e.message); }
            }, 50);
            return false;
        }
        return true;
    }
};

// --- 改进的 Economy 核心 ---
const Economy = {
    isScoreboard: () => !economyCfg.isLLMoney,
    getObjName: () => economyCfg.scoreboard,
    
    // 获取余额
    get: (p) => {
        return Economy.isScoreboard() 
            ? p.getScore(Economy.getObjName()) 
            : p.getMoney();
    },
    
    // 在线/离线共用。只在明确拒绝入账时原额退回（含税），异常留待核对。
    transfer(sender, target, debit, credit, message, expectedKey) {
        const offline = typeof target === "string";
        const name = offline ? target : target.realName;
        const from = sender.realName;
        const senderKey = PlayerIdentity.key(sender), targetKey = PlayerIdentity.key(target);
        if (!senderKey || !targetKey || senderKey === targetKey || (expectedKey && expectedKey !== targetKey)) return false;
        if (!name || from === name || !validMoney("reduce", debit) || !validMoney("add", credit) ||
            credit <= 0 || credit > debit || (offline && mc.getPlayer(name))) return false;
        return Settlement.run(["player:" + from, "player:" + name], offline ? "离线转账" : "在线转账",
            { from, to: name, debit, credit }, () => {
                const balance = Economy.get(sender);
                if (!Number.isSafeInteger(balance) || balance < debit) return false;
                if (!Economy.execute(sender, "reduce", debit, null, true, true)) return false;
                const paid = offline ? OfflineMoneyCache.add(name, "add", credit, message, targetKey)
                    : Economy.execute(target, "add", credit, null, true, true);
                if (paid) return true;
                if (!Economy.execute(sender, "add", debit, null, true, true))
                    throw new Error(`退款失败: ${from} ${debit}`);
                return false;
            });
    },
    admin(target, type, amount) {
        if (!PlayerIdentity.key(target)) return false;
        const name = target.realName;
        return Settlement.run(["player:" + name], "管理员操作", {name, type, amount},
            () => Economy.execute(target, type, amount, null, true, true));
    },

    // 执行变更操作（自动处理在线/离线）
    // reason: 变动原因（记入 MoneyHistory）；skipLog=true 跳过自动记账（调用方自己记）；
    // skipNotify=true 跳过玩家余额变动提示（调用方自己通知，如转账/管理员操作）
    execute: (playerIdentifier, type, amount, reason, skipLog, skipNotify) => {
        if (!playerIdentifier || !validMoney(type, amount)) return false;
        // 如果是 Player 对象（在线玩家）
        if (typeof playerIdentifier === 'object' && playerIdentifier.getScore) {
            const p = playerIdentifier;
            const isScore = Economy.isScoreboard();
            const obj = Economy.getObjName();
            if (type === "add") {
                const before = Economy.get(p);
                if (before != null && (!Number.isSafeInteger(before + amount) ||
                    (isScore && before + amount > 2147483647))) return false;
            }
            let ok;
            switch (type) {
                case 'set': ok = isScore ? p.setScore(obj, amount) : p.setMoney(amount); break;
                case 'add': ok = isScore ? p.addScore(obj, amount) : p.addMoney(amount); break;
                case 'reduce': ok = isScore ? p.reduceScore(obj, amount) : p.reduceMoney(amount); break;
                default: return false;
            }
            // 变动成功后：记账（时间为变动发生时刻，余额为变动后的值）+ 通知玩家
            if (ok !== true) return false;
            let bal;
            try { bal = Economy.get(p); updateSinglePlayerCache(p, bal); }
            catch (e) { logWarn(`[Economy] 读取变动后余额失败: ${e.message}`); }
            if (amount !== 0 && (!skipLog || !skipNotify)) {
                const cn = economyCfg.coinName;
                if (!skipLog) {
                    try {
                        if (type === 'set') Logger.add(p, `=${amount} ${cn} 设定（${reason || "未注明"}）| 余额: ${bal}`);
                        else Logger.change(p, type === 'add' ? amount : -amount, reason, bal);
                    } catch (e) { logError(`[Economy] 记账失败: ${e.message}`); }
                }
                if (!skipNotify) {
                    try {
                        EconomyNotify.send(p, EconomyNotify.fmt.system(type, amount, cn, `${reason || "未注明"} | 余额: ${bal}`));
                    } catch (e) { logWarn(`[Economy] 通知失败: ${e.message}`); }
                }
            }
            return ok;
        }

        // 如果是字符串（玩家名） - 尝试获取在线玩家
        const playerName = typeof playerIdentifier === 'string' ? playerIdentifier : playerIdentifier.realName;
        const onlinePlayer = mc.getPlayer(playerName);

        if (onlinePlayer) {
            // 玩家在线，直接操作
            return Economy.execute(onlinePlayer, type, amount, reason, skipLog, skipNotify);
        } else {
            // 玩家离线，添加到缓存队列
            return OfflineMoneyCache.add(playerName, type, amount);
        }
    }
};

const EconomyManager = {
    getScoreboard: () => economyCfg.scoreboard,
    isLLMoney: () => !!economyCfg.isLLMoney,
    
    checkAndReduce: function(playerName, amount, reason) {
        const player = mc.getPlayer(playerName);
        if (!player) return false;
        let ok = false;
        if (this.isLLMoney()) {
            const balance = player.getMoney();
            if (balance === null || balance === undefined) {
                player.setMoney(0);
                return false;
            }
            if (balance < amount) return false;
            ok = player.reduceMoney(amount);
        } else {
            const sb = this.getScoreboard();
            const score = player.getScore(sb);
            if (score < amount) return false;
            ok = player.reduceScore(sb, amount);
        }
        // 扣款成功：记账（时间为变动时刻，余额为变动后的值）+ 通知玩家
        if (ok && amount > 0) {
            const bal = Economy.get(player);
            updateSinglePlayerCache(player, bal);
            try { Logger.change(playerName, -amount, reason || "消费", bal); }
            catch (e) { logError(`[Economy] 记账失败: ${e.message}`); }
            try { EconomyNotify.send(player, EconomyNotify.fmt.system("reduce", amount, economyCfg.coinName, `${reason || "消费"} | 余额: ${bal}`)); }
            catch (e) { logWarn(`[Economy] 通知失败: ${e.message}`); }
        }
        return ok;
    }
};


// ══════════════════════════════════════════════════════════════
// EconomyNotify - 经济操作通知系统
// 作用：对在线玩家直接推送余额变动消息；对离线玩家存入队列，
//       下次上线时在 onJoin 统一投递。
// ══════════════════════════════════════════════════════════════
const EconomyNotify = {

    // ── 磁盘读写 ─────────────────────────────────────────────
    // [perf-fix] 内存缓存：玩家每次进服都会调用 apply()，不再每次都读盘
    _mem: null,
    _load: () => {
        if (EconomyNotify._mem === null) {
            const json = File.exists(offlineNotifyPath) ? JSON.parse(File.readFrom(offlineNotifyPath)) : {};
            if (!json || Array.isArray(json) || typeof json !== "object") throw new Error("离线通知格式错误");
            EconomyNotify._mem = Object.assign(Object.create(null),json);
        }
        return EconomyNotify._mem;
    },
    _save: (data) => {
        WriteBackStore.writeSnapshot(offlineNotifyPath, data);
        EconomyNotify._mem = data;
    },

    // ── 将消息存入离线队列 ────────────────────────────────────
    addOffline: (playerName, msg) => {
        const db = Object.assign(Object.create(null), EconomyNotify._load());
        const key = PlayerIdentity.key(playerName);
        if (!key) return false;
        db[key] = (db[key] || []).concat(msg);
        EconomyNotify._save(db);
    },

    // ── 投递消息（在线则直发，离线则入队）───────────────────
    send: (playerOrName, msg) => {
        if (typeof playerOrName === "string") {
            const online = mc.getPlayer(playerOrName);
            if (online) { online.sendText(msg); }
            else        { EconomyNotify.addOffline(playerOrName, msg); }
        } else {
            // 直接是 Player 对象
            playerOrName.sendText(msg);
        }
    },

    // ── 玩家上线时统一投递积压通知 ───────────────────────────
    apply: (player) => {
        const name = player.realName, key = PlayerIdentity.key(player);
        const db = EconomyNotify._load();
        if (!key || !db[key]?.length) return;
        setTimeout(() => {
            try {
                const online = mc.getPlayer(name);
                if (!online || PlayerIdentity.key(online) !== key) return;
                const next = Object.assign(Object.create(null), EconomyNotify._load());
                if (!next[key]?.length) return;
                next[key].forEach(msg => online.sendText(msg));
                delete next[key];
                EconomyNotify._save(next);
            } catch (e) { logWarn("[Economy] 离线通知投递失败: " + e.message); }
        }, 1500);
    },

    // ── 格式化帮助函数（生成统一风格的余额变动提示）────────
    // type: 'add' | 'reduce' | 'set'
    fmt: {
        // 转账 - 发送方
        transferSend: (targetName, amount, tax, received, coinName, note) => {
            return `${info}§e转账成功 §7-> §f${targetName} §7| 转出 §c${amount} §7税 §e${tax} §7到账 §a${received} ${coinName}` +
                   (note ? ` §7| 备注：§f${note}` : "");
        },
        // 转账 - 收款方（在线）
        transferReceive: (senderName, received, tax, coinName, note) => {
            return `${info}§a收到转账 §7来自 §f${senderName} §7| 到账 §a${received} ${coinName}` +
                   (tax > 0 ? ` §7(发方缴税 §e${tax}§7)` : "") +
                   (note ? ` §7| 备注：§f${note}` : "");
        },
        // 离线转账 - 收款方（上线时投递）
        transferReceiveOffline: (senderName, received, tax, coinName, note) => {
            return `${info}§a离线转账到账 §7来自 §f${senderName} §7| 到账 §a${received} ${coinName}` +
                   (tax > 0 ? ` §7(发方缴税 §e${tax}§7)` : "") +
                   (note ? ` §7| 备注：§f${note}` : "");
        },
        // OP操作通知
        adminOp: (opType, amount, coinName, adminName, note) => {
            const colorMap = { add: "§a", reduce: "§c", set: "§e" };
            const wordMap  = { add: "+", reduce: "-", set: "=" };
            const c = colorMap[opType] || "§f";
            const s = wordMap[opType]  || "";
            return `${info}§7余额变动 ${c}${s}${amount} ${coinName} §7| 管理员 §f${adminName}` +
                   (note ? ` §7| 备注：§f${note}` : "");
        },
        // 系统自动操作
        system: (opType, amount, coinName, reason) => {
            const colorMap = { add: "§a", reduce: "§c" };
            const wordMap  = { add: "+", reduce: "-" };
            const c = colorMap[opType] || "§f";
            const s = wordMap[opType]  || "";
            return `${info}§7系统余额变动 ${c}${s}${amount} ${coinName} §7| ${reason}`;
        }
    }
};
globalThis.EconomyNotify = EconomyNotify;

// --- 玩家加入事件监听（v2.10.5：三处分散注册合并为一处）---
if (__YEST_FIRST_LOAD__) {
mc.listen("onJoin", (pl) => {
    CachePool.invalidatePlayerList();
    try {
        // ── 2. 初始化玩家数据 ──
        PlayerIdentity.bind(pl);
        rtpdata.init(pl.realName, {});

        // 初始化金币
        if (economyCfg.isLLMoney) {
            const currentMoney = pl.getMoney();
            if (currentMoney === null || currentMoney === undefined) pl.setMoney(0);
        } else {
            const score = pl.getScore(economyCfg.scoreboard);
            if (!score) pl.setScore(economyCfg.scoreboard, 0);
        }

        // ── 3. 离线货币 & 经济通知投递 ──
        if (OfflineMoneyCache.apply(pl)) EconomyNotify.apply(pl);
        updateSinglePlayerCache(pl);

    } catch (error) {
        logError(`[YEssential] 玩家 ${pl.realName} 加入事件处理失败: ${error.message}`);
    }
});
}
// 只在归档块成功校验后裁剪，界面仍读取最近 50 条。旧大文件每次最多拆一块。
const historyRetry = new Map();
function saveHistory(key, history) {
    const entries = Object.entries(history);
    if (entries.length > 256 && Date.now() >= (historyRetry.get(key) || 0)) {
        try {
            const rows = entries.slice(0, Math.min(512, entries.length - 128));
            const part = { owner: key, entries: rows };
            const text = JSON.stringify(part);
            const hash = data.toSHA1(text);
            if (!/^[a-f0-9]{40}$/i.test(hash)) throw new Error("归档摘要无效");
            const path = datapath + "Money/history-archive/" + hash.slice(0, 2) + "/" + hash + ".json";
            if (!File.exists(path)) WriteBackStore.writeSnapshot(path, part);
            if (File.readFrom(path) !== text) throw new Error("归档校验失败");
            history = Object.fromEntries(entries.slice(rows.length));
            historyRetry.delete(key);
        } catch (e) {
            historyRetry.set(key, Date.now() + 60000);
            logError("[Economy] 历史归档失败，保留原记录: " + e.message);
        }
    }
    MoneyHistory.set(key, history);
}
const Logger = {
    // 记录历史
    // targetName: 谁的钱变了
    // message: 变动记录内容
    add: (targetName, message) => {
        const owner = PlayerIdentity.key(targetName);
        if (!owner) return;
        const history = MoneyHistory.get(owner) || {};
        history[getUniqueTimestamp()] = message;
        saveHistory(owner, history);
    },
    /**
     * 记一笔经济变动（统一格式：±金额 收入/支出（原因）| 余额: X）
     * key 为变动发生时刻（system.getTimeStr），余额为变动后的值
     * @param {string} targetName        谁的钱变了
     * @param {number} delta             变动量（正=收入，负=支出）
     * @param {string} reason            变动原因
     * @param {number|null} balanceAfter 变动后余额（null/undefined 则不显示）
     */
    change: (targetName, delta, reason, balanceAfter) => {
        const cn = economyCfg.coinName;
        const sign = delta > 0 ? "+" : "-";
        const kind = delta > 0 ? "收入" : "支出";
        let msg = `${sign}${Math.abs(delta)} ${cn} ${kind}（${reason || "未注明"}）`;
        if (balanceAfter !== null && balanceAfter !== undefined) msg += ` | 余额: ${balanceAfter}`;
        Logger.add(targetName, msg);
    }
};

// ── 将 const 对象追加到 globalThis（必须在定义之后，不能提前引用）──
// 这样 Fcam / PVP 等模块在初始化时若需要这些接口，也能访问到
globalThis.Economy          = Economy;
globalThis.EconomyManager   = EconomyManager;
globalThis.OfflineMoneyCache = OfflineMoneyCache;
globalThis.Logger           = Logger;

// --- 2. UI 辅助工具 (消除重复的选人代码) ---

/**
 * 快速构建一个"选择在线玩家"的表单
 * @param {Player} pl 操作者
 * @param {string} title 表单标题
 * @param {Function} callback 回调函数 (targetPlayer) => {}
 */
function openPlayerSelectionGui(pl, title, callback) {
    const onlinePlayers = CachePool.getOnlinePlayers();
    const playerNames = onlinePlayers.map(p => p.realName);
    const playerKeys = onlinePlayers.map(p => PlayerIdentity.key(p));
    
    const fm = mc.newCustomForm();
    fm.setTitle(title);
    fm.addDropdown(CachePool.lang("choose") + CachePool.lang("player"), playerNames);
    
    pl.sendForm(fm, (player, data) => {
        if (data == null) return player.runcmd("moneygui");
        
        const target = mc.getPlayer(playerNames[data[0]]);
        if (!target) {
            return player.tell(info + CachePool.lang("money.tr.noonline"));
        }
        
        if (!playerKeys[data[0]] || playerKeys[data[0]] !== PlayerIdentity.key(target)) return player.tell(PlayerIdentity.unavailable());
        callback(target);
    });
}
/**
 * 统一金币历史记录查询 GUI 
 * @param {Player} viewer 发起查看请求的玩家
 * @param {string} targetName 被查询的目标玩家名
 */
function showUnifiedHistory(viewer, targetName) {
    if (!viewer) return;
    
    const coinName = economyCfg.coinName;
    const owner = PlayerIdentity.key(targetName);
    if (!owner) return viewer.tell(PlayerIdentity.unavailable());
    const historyData = MoneyHistory.get(owner) || {};
    const entries = Object.entries(historyData);
    const isOP = viewer.isOP();

    // 1. 获取最近的 50 条记录
    const recentEntries = entries.slice(-50).reverse();

    // 2. 动态获取“显示年份”
    // 如果有记录，从第一条（即最新的）记录的 key 中截取年份 (前 4 位)
    // 如果没记录，则使用当前系统年份
    let displayYear = new Date().getFullYear();
    if (recentEntries.length > 0) {
        // rawTime 格式通常为 "2024-05-20 12:00:00-0"
        displayYear = recentEntries[0][0].substring(0, 4); 
    }

    // 3. 格式化列表内容
    const listContent = recentEntries
        .map(([rawTime, val]) => {
            // 截取 月-日 时:分 (从索引 5 开始：05-20 12:00)
            const displayTime = rawTime.substring(5, 16); 
            return `§7[${displayTime}]§r ${val}`;
        })
        .join('\n') || "§c暂无历史记录";

    const fm = mc.newSimpleForm();
    fm.setTitle(`§l${targetName}§r 的 ${coinName} 历史`);
    
    // 4. 构造正文，使用提取出的真实年份 displayYear
    let mainContent = CachePool.lang("money.history")+`\n${"=".repeat(14)}${displayYear}${"=".repeat(14)}`;
    mainContent += `\n${listContent}`;
    fm.setContent(mainContent);
    
    // ... 后续按钮逻辑不变
    fm.addButton(CachePool.lang("money.callback.lastgui"), "textures/ui/back_button_default");
    fm.addButton(CachePool.lang("rp.list.close"), "textures/ui/close_X_button");
    viewer.sendForm(fm, (p, id) => {
        if (id === 0) {
            if (isOP && p.realName !== targetName) {
                // p.runcmd("moneyadmin");
            } else {
                p.runcmd("moneygui");
            }
        }
    });
}
/**
 * 通用的管理员金币操作逻辑 (设置/增加/减少)
 */
function handleAdminOp(pl, target, opType, actionText, inputLabel) {
    const fm = mc.newCustomForm();
    fm.setTitle(`${actionText} ${target.realName} 的 ${CachePool.conf("Economy").CoinName}`);
    fm.addInput(inputLabel, CachePool.lang("key.not.number"), "0", CachePool.lang("key.not.number.tip") || "");
    
    pl.sendForm(fm, (admin, data) => {
        if (data == null) return;
        
        const inputVal = String(data[0] ?? "").trim();
        if (!inputVal) {
            return admin.tell(info + CachePool.lang("money.setting.number")); // 使用原本的提示key
        }
        if (!/^\d+$/.test(inputVal)) return admin.tell(info + CachePool.lang("key.not.number"));
        const amount = parseInt(inputVal, 10);
        if (opType === 'set' && amount < 0) return admin.tell(info + CachePool.lang("money.must.biggerzero"));
        if ((opType === 'add' || opType === 'reduce') && amount <= 0) return admin.tell(info + CachePool.lang("money.must.biggerzero"));

        const coinName = economyCfg.coinName;
        
        // 执行经济操作
        if (!PlayerIdentity.key(target)) return admin.tell(PlayerIdentity.unavailable());
        if (!Economy.admin(target, opType, amount)) return admin.tell(moneyError());

        // 记录日志 (修复了原代码存错人的Bug)
        const logMsg = `${coinName}${actionText}${amount} (操作员: ${admin.realName})`;
        Logger.add(target.realName, logMsg);
        
        // ── 通知目标玩家（在线直发，离线入队）───────────────
        EconomyNotify.send(
            target,
            EconomyNotify.fmt.adminOp(opType, amount, coinName, admin.realName)
        );

        // 发送反馈给操作员
        admin.sendText(`${info}${CachePool.lang("success")}${CachePool.lang("to")}${CachePool.lang("player")}${target.realName}的${CachePool.conf("Economy").CoinName}${actionText}${amount}`);
        admin.sendText(`${info}玩家当前金币为：${Economy.get(target)}`);
    });
}
// --- 3. 功能入口函数 ---

// [查看历史]
function MoneyHistoryGui(plname) {
    const pl = mc.getPlayer(plname);
    if (!pl) return;

    openPlayerSelectionGui(pl, `查看玩家${CachePool.conf("Economy").CoinName}历史`, (target) => {
        pl.sendText(info + `玩家 ${target.realName} 的 ${CachePool.conf("Economy").CoinName} 历史记录`);
        // 统一调用
        showUnifiedHistory(pl, target.realName);
    });
}

// calcTax — 阶梯税率计算
/**
 * @param {number} amount  转账金额（用于计算税额）
 * @param {number} balance 玩家当前余额（用于匹配档位）
 * @returns {{ tax:number, rate:number, taxTip:string }}
 */
function calcTax(amount, balance) {
    const cfg = CachePool.conf("Economy").PayTaxRate;

    // 旧版兼容：单一数字
    if (typeof cfg === "number") {
        return { tax: Math.floor(amount * (cfg / 100)), rate: cfg, taxTip: `${cfg}%` };
    }

    // 新版阶梯数组 — 按余额匹配档位，对转账金额征税
    if (Array.isArray(cfg) && cfg.length > 0) {
        for (const tier of cfg) {
            if (balance >= tier.min && (tier.max === -1 || balance < tier.max)) {
                const taxTip = `${tier.rate}%`;
                return { tax: Math.floor(amount * (tier.rate / 100)), rate: tier.rate, taxTip };
            }
        }
    }

    return { tax: 0, rate: 0, taxTip: "0%" };
}

/**
 * 玩家转账 GUI
 * 优化点：封装经济接口、增强金额验证、加入备注支持、修复税率逻辑
 */
function MoneyTransferGui(plname) {
    const pl = mc.getPlayer(plname);
    if (!pl) return;
    const onlinePlayers = CachePool.getOnlinePlayers();
    const playerNames = onlinePlayers.map(p => p.realName);
    const playerKeys = onlinePlayers.map(p => PlayerIdentity.key(p));
    const myBalance = Economy.get(pl);
    const coinName = economyCfg.coinName;
    const { taxTip } = calcTax(0, myBalance);
    const fm = mc.newCustomForm();
    fm.setTitle(CachePool.lang("money.transfer.title") + coinName);
    fm.addLabel(CachePool.lang("money.transfer.balance")
        .replace("${balance}", myBalance)
        .replace("${coin}", coinName) + "\n" + 
        CachePool.lang("money.transfer.tax").replace("${rate}", taxTip));
    fm.addDropdown(CachePool.lang("choose") + CachePool.lang("one") + CachePool.lang("player"), playerNames);
    fm.addInput(CachePool.lang("money.tr.amount"), CachePool.lang("money.transfer.input.amount"), "0", CachePool.lang("money.tr.amount.tip") || "");
    fm.addInput(CachePool.lang("money.tr.beizhu"), CachePool.lang("money.tr.beizhu"), "无", CachePool.lang("money.tr.beizhu.tip") || "");

    pl.sendForm(fm, (player, data) => {
        if (data == null) return player.runcmd("moneygui");

        const [, targetIdx, inputAmount, note] = data;
        const target = mc.getPlayer(playerNames[targetIdx]);

        if (!target || player.realName === target.realName) {
            return player.tell(info + (player.realName === target?.realName
                ? CachePool.lang("money.tr.error2")
                : CachePool.lang("money.tr.error1")));
        }

        if (!PlayerIdentity.key(player) || !playerKeys[targetIdx] || playerKeys[targetIdx] !== PlayerIdentity.key(target))
            return player.tell(PlayerIdentity.unavailable());
        const amountStr = inputAmount.trim().toLowerCase();
        const finalAmount = amountStr === "all" 
            ? Economy.get(player) 
            : /^\d+$/.test(amountStr) ? parseInt(amountStr) : -1;

        if (finalAmount <= 0) {
            return player.tell(info + (finalAmount === -1 
                ? CachePool.lang("key.not.number") 
                : CachePool.lang("money.must.bigger0")));
        }

        const { tax } = calcTax(finalAmount, Economy.get(player));
        const actualReceived = finalAmount - tax;

        if (actualReceived <= 0 || Economy.get(player) < finalAmount) {
            return player.tell(info + (actualReceived <= 0 
                ? CachePool.lang("money.transfer.tax.notenough") 
                : CachePool.lang("money.no.enough")));
        }

        if (!Economy.transfer(player, target, finalAmount, actualReceived)) return player.tell(moneyError());

        const timeStr = system.getTimeStr();
        const noteMsg = note ? ` ${CachePool.lang("money.tr.beizhu")}: ${note}` : "";
        const coinName = economyCfg.coinName;
        
        Logger.add(player.realName, 
            `${timeStr} ${CachePool.lang("money.transfer.log.send")
                .replace("${target}", target.realName)
                .replace("${amount}", finalAmount)
                .replace("${received}", actualReceived)
                .replace("${tax}", tax)}${noteMsg}`
        );
        Logger.add(target.realName, 
            `${timeStr} ${CachePool.lang("money.transfer.log.receive")
                .replace("${sender}", player.realName)
                .replace("${amount}", finalAmount)
                .replace("${received}", actualReceived)
                .replace("${tax}", tax)}${noteMsg}`
        );

        // ── 通知双方 ─────────────────────────────────────────
        player.sendText(EconomyNotify.fmt.transferSend(
            target.realName, finalAmount, tax, actualReceived, coinName, note
        ));
        target.sendText(EconomyNotify.fmt.transferReceive(
            player.realName, actualReceived, tax, coinName, note
        ));
    });
}
// ══════════════════════════════════════════════════════════════
// MoneyTransferOfflineGui - 玩家版：转账给离线玩家
// ══════════════════════════════════════════════════════════════
function MoneyTransferOfflineGui(plname) {
    const pl = mc.getPlayer(plname);
    if (!pl) return;

    const coinName  = CachePool.conf("Economy").CoinName;
    const myBalance = Economy.get(pl);
    const { taxTip } = calcTax(0, myBalance);

    const fm = mc.newCustomForm();
    fm.setTitle(CachePool.lang("money.offline.transfer.title"));
    fm.addLabel(
        CachePool.lang("money.offline.transfer.label")
            .replace("${balance}", myBalance)
            .replace("${coin}", coinName)
            .replace("${rate}", taxTip)
    );
    fm.addInput(CachePool.lang("money.offline.transfer.input.target"), CachePool.lang("money.offline.transfer.input.target.hint"), "Steve", CachePool.lang("money.offline.transfer.input.target.tip") || "");
    fm.addInput(CachePool.lang("money.offline.transfer.input.amount"), CachePool.lang("money.offline.transfer.input.amount.hint"), "0", CachePool.lang("money.offline.transfer.input.amount.tip") || "");
    fm.addInput(CachePool.lang("money.offline.transfer.input.note"),   CachePool.lang("money.offline.transfer.input.note.hint"), "无", CachePool.lang("money.offline.transfer.input.note.tip") || "");

    pl.sendForm(fm, (player, data) => {
        if (data == null) return player.runcmd("moneygui");

        const [, rawTarget, rawAmount, note] = data;
        const targetName = (rawTarget || "").trim();
        if (PlayerIdentity.isKey(targetName)) return player.tell(info + CachePool.lang("money.tr.error1"));

        if (!targetName) return player.tell(info + CachePool.lang("money.offline.transfer.no.target"));
        if (targetName === player.realName) return player.tell(info + CachePool.lang("money.offline.transfer.self"));

        if (mc.getPlayer(targetName)) {
            return player.tell(info + CachePool.lang("money.offline.transfer.target.online"));
        }

        const targetKey = PlayerIdentity.key(targetName);
        if (!targetKey || !PlayerIdentity.key(player)) return player.tell(PlayerIdentity.unavailable());
        const amountStr = (rawAmount || "").trim().toLowerCase();
        const myBal     = Economy.get(player);
        let   finalAmount;
        if (amountStr === "all") {
            finalAmount = myBal;
        } else if (/^\d+$/.test(amountStr)) {
            finalAmount = parseInt(amountStr, 10);
        } else {
            return player.tell(info + CachePool.lang("key.not.number"));
        }

        if (finalAmount <= 0) return player.tell(info + CachePool.lang("money.must.bigger0"));

        const { tax, taxTip: confirmedTaxTip } = calcTax(finalAmount, myBal);
        const actualReceived = finalAmount - tax;

        if (actualReceived <= 0) return player.tell(info + CachePool.lang("money.transfer.tax.notenough"));
        if (myBal < finalAmount)  return player.tell(info + CachePool.lang("money.no.enough"));

        // ── 确认表单 ──────────────────────────────────────────
        const confirmFm = mc.newSimpleForm();
        confirmFm.setTitle(CachePool.lang("money.offline.transfer.confirm.title"));
        confirmFm.setContent(
            CachePool.lang("money.offline.transfer.confirm.content")
                .replace("${target}",   targetName)
                .replace("${amount}",   finalAmount)
                .split("${coin}").join(coinName)
                .replace("${tax}",      tax)
                .replace("${rate}",     confirmedTaxTip)
                .replace("${received}", actualReceived) +
            (note ? "\n" + CachePool.lang("notify.transfer.note").replace("${note}", note) : "") +
            "\n\n" + CachePool.lang("money.offline.transfer.confirm.warn")
        );
        confirmFm.addButton(CachePool.lang("money.offline.transfer.btn.confirm"), "textures/ui/realms_green_check");
        confirmFm.addButton(CachePool.lang("money.offline.transfer.btn.cancel"),  "textures/ui/cancel");

        player.sendForm(confirmFm, (pl2, btnId) => {
            if (btnId == null || btnId === 1) return pl2.tell(info + CachePool.lang("money.offline.transfer.cancelled"));

            if (Economy.get(pl2) < finalAmount) return pl2.tell(info + CachePool.lang("money.no.enough"));

            if (mc.getPlayer(targetName)) return pl2.tell(info + CachePool.lang("money.offline.transfer.target.online"));
            const receipt = EconomyNotify.fmt.transferReceiveOffline(pl2.realName, actualReceived, tax, coinName, note);
            if (!Economy.transfer(pl2, targetName, finalAmount, actualReceived, receipt, targetKey)) return pl2.tell(moneyError());

            const timeStr = system.getTimeStr();
            const noteMsg = note ? CachePool.lang("money.offline.transfer.note.suffix").replace("${note}", note) : "";
            Logger.add(pl2.realName,
                timeStr + " " + CachePool.lang("money.offline.transfer.log")
                    .replace("${target}",   targetName)
                    .replace("${amount}",   finalAmount)
                    .replace("${tax}",      tax)
                    .replace("${received}", actualReceived) + noteMsg
            );

            pl2.sendText(
                EconomyNotify.fmt.transferSend(targetName, finalAmount, tax, actualReceived, coinName, note) +
                "\n§7§o" + CachePool.lang("money.offline.transfer.sender.offline.tip") || ""
            );
        });
    });
}

// ══════════════════════════════════════════════════════════════
// OPOfflineMoneyGui -对离线玩家执行金币增/减/设置
// ══════════════════════════════════════════════════════════════
function OPOfflineMoneyGui(plname) {
    const pl = mc.getPlayer(plname);
    if (!pl) return;

    const coinName = economyCfg.coinName;

    const fm = mc.newCustomForm();
    fm.setTitle(CachePool.lang("money.op.offline.title"));
    fm.addLabel(CachePool.lang("money.op.offline.label"));
    fm.addInput(CachePool.lang("money.op.offline.input.target"), CachePool.lang("money.op.offline.input.target.hint"), "Steve", CachePool.lang("money.op.offline.input.target.tip") || "");
    fm.addDropdown(CachePool.lang("money.op.offline.dropdown"), [
        CachePool.lang("money.op.offline.type.add"),
        CachePool.lang("money.op.offline.type.reduce"),
        CachePool.lang("money.op.offline.type.set")
    ]);
    fm.addInput(CachePool.lang("money.op.offline.input.amount"), CachePool.lang("money.op.offline.input.amount.hint"), "0", CachePool.lang("money.op.offline.input.amount.tip") || "");
    fm.addInput(CachePool.lang("money.op.offline.input.note"), CachePool.lang("money.offline.transfer.input.note.hint"), "无", CachePool.lang("money.op.offline.input.note.tip") || "");

    pl.sendForm(fm, (admin, data) => {
        if (data == null) return admin.runcmd("moneygui");

        const [, rawTarget, opIdx, rawAmount, note] = data;
        const targetName = (rawTarget || "").trim();
        if (PlayerIdentity.isKey(targetName)) return admin.tell(info + CachePool.lang("money.tr.error1"));

        if (!targetName) return admin.tell(info + CachePool.lang("money.offline.transfer.no.target"));

        const targetKey = PlayerIdentity.key(targetName);
        if (!targetKey) return admin.tell(PlayerIdentity.unavailable());
        const opTypeMap = ['add', 'reduce', 'set'];
        const opWordMap = [
            CachePool.lang("money.op.offline.type.add"),
            CachePool.lang("money.op.offline.type.reduce"),
            CachePool.lang("money.op.offline.type.set")
        ];
        const opType = opTypeMap[opIdx];
        const opWord = opWordMap[opIdx];
        const amountStr = (rawAmount || "").trim();
        if (!/^\d+$/.test(amountStr)) return admin.tell(info + CachePool.lang("key.not.number"));
        const amount = parseInt(amountStr, 10);
        if (opType !== "set" && amount <= 0) return admin.tell(info + CachePool.lang("money.must.biggerzero"));
        if (opType === "set" && amount < 0) return admin.tell(info + CachePool.lang("money.must.biggerzero"));
        if (mc.getPlayer(targetName)) {
            return admin.tell(info + CachePool.lang("money.op.offline.target.online"));
        }
        // ── 确认表单 ──────────────────────────────────────────
        const confirmFm = mc.newSimpleForm();
        confirmFm.setTitle(CachePool.lang("money.op.offline.confirm.title"));
        confirmFm.setContent(
            CachePool.lang("money.op.offline.confirm.content")
                .replace("${target}", targetName)
                .replace("${opWord}", opWord)
                .replace("${amount}", amount)
                .replace("${coin}",   coinName) +
            (note ? "\n" + CachePool.lang("notify.transfer.note").replace("${note}", note) : "") +
            "\n\n" + CachePool.lang("money.op.offline.confirm.tip") || ""
        );
        confirmFm.addButton(CachePool.lang("money.offline.transfer.btn.confirm"), "textures/ui/realms_green_check");
        confirmFm.addButton(CachePool.lang("money.offline.transfer.btn.cancel"),  "textures/ui/cancel");

        admin.sendForm(confirmFm, (adm, btnId) => {
            if (btnId == null || btnId === 1) return adm.tell(info + CachePool.lang("money.op.offline.cancelled"));

            if (mc.getPlayer(targetName)) return adm.tell(info + CachePool.lang("money.op.offline.target.online"));
            const receipt = EconomyNotify.fmt.adminOp(opType, amount, coinName, adm.realName, note);
            if (PlayerIdentity.key(targetName) !== targetKey) return adm.tell(PlayerIdentity.unavailable());
            if (!OfflineMoneyCache.add(targetName, opType, amount, receipt, targetKey)) return adm.tell(moneyError());

            const timeStr = system.getTimeStr();
            const noteMsg = note ? CachePool.lang("money.offline.transfer.note.suffix").replace("${note}", note) : "";
            Logger.add(targetName,
                timeStr + " " + CachePool.lang("money.op.offline.log")
                    .replace("${opWord}", opWord)
                    .replace("${amount}", amount)
                    .replace("${coin}",   coinName)
                    .replace("${admin}",  adm.realName) + noteMsg
            );

            adm.sendText(
                info + CachePool.lang("money.op.offline.success")
                    .replace("${target}", targetName)
                    .replace("${opWord}", opWord)
                    .replace("${amount}", amount)
                    .replace("${coin}",   coinName)
            );
        });
    });
}

// [查询余额]
function MoneyGetGui(plname) {
    const pl = mc.getPlayer(plname);
    if (!pl) return;

    openPlayerSelectionGui(pl, CachePool.lang("money.op.look") + CachePool.conf("Economy").CoinName, (target) => {
        displayMoneyInfo(pl, target, false); 
    });
}

// [设置余额]
function MoneySetGui(plname) {
    const pl = mc.getPlayer(plname);
    if (!pl) return;

    openPlayerSelectionGui(pl, CachePool.lang("money.op.set") + CachePool.conf("Economy").CoinName, (target) => {
        handleAdminOp(
            pl, target, 'set', 
            "设置", 
            CachePool.lang("money.set.number") + CachePool.conf("Economy").CoinName
        );
    });
}

// [减少余额]
function MoneyReduceGui(plname) {
    const pl = mc.getPlayer(plname);
    if (!pl) return;

    // 修复了原代码第一行 const amount = Number(data[1]) 导致的崩溃
    openPlayerSelectionGui(pl, CachePool.lang("money.op.remove") + CachePool.conf("Economy").CoinName, (target) => {
        handleAdminOp(
            pl, target, 'reduce', 
            "减少", 
            CachePool.lang("money.decrease.number") + CachePool.conf("Economy").CoinName
        );
    });
}

// [增加余额]
function MoneyAddGui(plname) {
    const pl = mc.getPlayer(plname);
    if (!pl) return;

    openPlayerSelectionGui(pl, CachePool.lang("money.op.add") + CachePool.conf("Economy").CoinName, (target) => {
        handleAdminOp(
            pl, target, 'add', 
            "增加", 
            CachePool.lang("money.add.number") + CachePool.conf("Economy").CoinName
        );
    });
}



if (__YEST_FIRST_LOAD__) {
mc.listen("onRespawn",(pl)=>{
    if(CachePool.conf("Back").EnabledModule && CachePool.conf("Back").tipAfterDeath) {
         setTimeout(() => {
            BackGUI(pl.realName)
            }, 100);
    }
})
}
// 存储玩家死亡点数据
let deathPoints = {};

// 监听玩家死亡事件记录死亡点
if (__YEST_FIRST_LOAD__) {
mc.listen("onPlayerDie", function(pl, src) {
    let playerName = pl.realName;
    
    // 初始化玩家死亡点数组
    if (!deathPoints[playerName]) {
        deathPoints[playerName] = [];
    }
    
    // 修复：使用玩家当前位置作为死亡位置，而不是lastDeathPos
    let deathPos = pl.feetPos;
    if (!deathPos) return;
    
    // 创建死亡点记录
    let deathRecord = {
        pos: {
            x: deathPos.x,
            y: deathPos.y,
            z: deathPos.z,
            dimid: deathPos.dimid
        },
        time: new Date().toLocaleString(),
        dimension: transdimid[deathPos.dimid] || "未知维度"
    };
    
    // 添加到数组开头（最新的在前面）
    deathPoints[playerName].unshift(deathRecord);
    
    // 只保留最近3个死亡点
    if (deathPoints[playerName].length > 3) {
        deathPoints[playerName] = deathPoints[playerName].slice(0, 3);
    }
    
    pl.tell(info + CachePool.lang("back.helpinfo"));
});
}

if (CachePool.conf("Back")?.EnabledModule) {
let backcmd = mc.newCommand("back", "返回死亡点", PermType.Any)
backcmd.overload([])
backcmd.setCallback((cmd, ori, out, res) => {
    let pl = ori.player
    if (!pl) return out.error(CachePool.lang("warp.only.player"))
    const backCfg = CachePool.conf("Back") || {};

    let cd = Number(backCfg.cooldown) || 0;
    let next = backCooldownMap.get(pl.realName) || 0;
    if (Date.now() < next) {
        let remain = Math.ceil((next - Date.now()) / 1000);
        return pl.tell(info + CachePool.lang("back.cooldown").replace("${time}", remain));
    }
    BackGUI(pl.realName)
})
backcmd.setup()
} // end if (CachePool.conf("Back")?.EnabledModule)

function BackGUI(plname) {
    let pl = mc.getPlayer(plname)
    if (!pl) return
    
    let playerDeathPoints = deathPoints[pl.realName];
    if (!playerDeathPoints || playerDeathPoints.length === 0) {
        return pl.tell(info + CachePool.lang("back.list.Empty"));
    }
    
    // [fix] 一次读取 cost 和 coinName，避免回调内重复读配置
    let cost     = (CachePool.conf("Back") || {}).cost;
    let coinName = economyCfg.coinName;
    let fm = mc.newCustomForm()
    fm.setTitle(CachePool.lang("back.to.point"))
    fm.addLabel(CachePool.lang("back.choose"))
    
    // 显示所有死亡点信息
    playerDeathPoints.forEach((point, index) => {
        let pointInfo = `§e死亡点 ${index + 1}：\n`;
        pointInfo += `§7坐标：${Math.round(point.pos.x)}, ${Math.round(point.pos.y)}, ${Math.round(point.pos.z)}\n`;
        pointInfo += `§7维度：${point.dimension}\n`;
        pointInfo += `§7时间：${point.time}`;
        fm.addLabel(pointInfo);
    });
    
    // 添加下拉选择框
    let options = playerDeathPoints.map((point, index) => 
        `死亡点${index + 1} - ${point.dimension} (${Math.round(point.pos.x)}, ${Math.round(point.pos.y)}, ${Math.round(point.pos.z)})`
    );
    fm.addDropdown("选择要传送的死亡点", options, 0);
    
    fm.addLabel(displayMoneyInfo(pl, pl, true))
    fm.addLabel("传送需要花费" + cost + coinName)
    
    pl.sendForm(fm, (pl, data) => {
        // 修复：检查数据是否有效
        if (data === null || data === undefined) {
            return pl.tell(info + CachePool.lang("gui.exit"));
        }
        
        // 重新获取死亡点数据，确保数据最新
        let currentDeathPoints = deathPoints[pl.realName];
        if (!currentDeathPoints || currentDeathPoints.length === 0) {
            return pl.tell(info + "§c死亡点数据已失效！");
        }
        
        // 计算下拉框在表单数据中的索引位置
        let dropdownIndex = 1 + currentDeathPoints.length;
        let selectedIndex = data[dropdownIndex];
        
        // 修复：检查selectedIndex是否有效
        if (selectedIndex === undefined || selectedIndex === null) {
            return pl.tell(info + CachePool.lang("gui.exit"));
        }
        
        // 修复：确保索引在有效范围内
        if (selectedIndex < 0 || selectedIndex >= currentDeathPoints.length) {
            return pl.tell(info + CachePool.lang("back.choose.null"));
        }
        
        let selectedPoint = currentDeathPoints[selectedIndex];
        
        // 修复：检查选择的死亡点数据是否完整
        if (!selectedPoint || !selectedPoint.pos) {
            return pl.tell(info + CachePool.lang("back.deathlog.error"));
        }

        // 开关 + 冷却二次校验（防止玩家挂着表单跨过冷却窗口）
        const backCfg2 = CachePool.conf("Back") || {};
        if (backCfg2.EnabledModule === false) return pl.tell(info + CachePool.lang("back.disabled"));
        let backCd = Number(backCfg2.cooldown) || 0;
        let backNext = backCooldownMap.get(pl.realName) || 0;
        if (Date.now() < backNext) {
            let remain = Math.ceil((backNext - Date.now()) / 1000);
            return pl.tell(info + CachePool.lang("back.cooldown").replace("${time}", remain));
        }
        
        // 检查金钱
        if (!economyCfg.isLLMoney) {
            if (!smartMoneyCheck(pl.realName, backCfg2.cost, "返回死亡点")) return pl.tell(info + CachePool.lang("money.no.enough"));
        } else {
            if (!smartMoneyCheck(pl.realName, backCfg2.cost, "返回死亡点")) return pl.tell(info + CachePool.lang("money.no.enough"));
        }
        
        // 传送到选择的死亡点
        try {
            // 修复：直接使用坐标数字传参，而不是对象
            pl.teleport(
                selectedPoint.pos.x, 
                selectedPoint.pos.y, 
                selectedPoint.pos.z, 
                selectedPoint.pos.dimid
            );
            
            mc.runcmdEx("effect " + pl.realName + " resistance 15 255 true")
            
            // 传送成功才计入冷却
            if (backCd > 0) backCooldownMap.set(pl.realName, Date.now() + backCd * 1000);
            
            pl.tell(info + `§a已传送至死亡点${selectedIndex + 1}！`);
        } catch (e) {
            pl.tell(info + CachePool.lang("back.fail"));
            logger.error("Back System Error: " + e);
        }
    })
}



// 添加一个命令来查看死亡点列表（调试用）
let deathlistcmd = mc.newCommand("deathlog", "查看死亡历史记录", PermType.Any)
deathlistcmd.overload([])
deathlistcmd.setCallback((cmd, ori, out, res) => {
    let pl = ori.player
    if (!pl) return out.error(CachePool.lang("warp.only.player"))
    
    let playerDeathPoints = deathPoints[pl.realName];
    if (!playerDeathPoints || playerDeathPoints.length === 0) {
        return pl.tell(info + CachePool.lang("back.list.Empty"));
    }
    
    pl.tell("§6=== 您的死亡点列表 ===");
    playerDeathPoints.forEach((point, index) => {
        pl.tell(`§e死亡点 ${index + 1}：`);
        pl.tell(`§7坐标：${point.pos.x}, ${point.pos.y}, ${point.pos.z}`);
        pl.tell(`§7维度：${point.dimension}`);
        pl.tell(`§7时间：${point.time}`);
        pl.tell("§7-------------------");
    });
})
deathlistcmd.setup()

// 添加清理死亡点数据的函数
function clearDeathPoints(playerName) {
    if (deathPoints[playerName]) {
        delete deathPoints[playerName];
    }
}

// 获取玩家死亡点列表的函数
function getPlayerDeathPoints(playerName) {
    return deathPoints[playerName] || [];
}


// ======================
// Tpa指令
// ======================
if (CachePool.conf("tpa")?.EnabledModule) {
const tpacmd = mc.newCommand("tpa", "传送系统", PermType.Any);
tpacmd.overload([]);
tpacmd.setCallback((cmd, ori, out, res) => {
    const player = ori.player;
    if (!player) return out.error(CachePool.lang("warp.only.player"));
    showTpaMainMenu(player);
});
tpacmd.setup();
} // end TPA command registration
const pendingTpaRequests = {};

// TPA 主菜单
function showTpaMainMenu(player) {
    const fm = mc.newSimpleForm();
    fm.setTitle(CachePool.lang("tpa.main.title"));
    fm.setContent(CachePool.lang("tpa.main.content"));
    fm.addButton(CachePool.lang("tpa.btn.to"), "textures/items/ender_pearl");
    fm.addButton(CachePool.lang("tpa.btn.here"), "textures/ui/FriendsDiversity");
    fm.addButton(CachePool.lang("tpa.btn.prefs"), "textures/ui/settings_pause_menu_icon");
    player.sendForm(fm, (pl, id) => {
        if (id == null) return;
        if (id === 0) showTpaMenu(pl, "to");
        else if (id === 1) showTpaMenu(pl, "here");
        else if (id === 2) showTpaPrefsMenu(pl);
    });
}

function showTpaMenu(player, fixedDirection) {
    let cost = CachePool.conf("tpa").cost;
    let Scoreboard = economyCfg.scoreboard;
    let onlinePlayers = CachePool.getOnlinePlayers().filter(p => p.name !== player.name);
    if (onlinePlayers.length === 0) {
        player.tell(info + CachePool.lang("tpa.noplayer.online"));
        return;
    }
    let form = mc.newCustomForm();
    form.setTitle(CachePool.lang(fixedDirection === "to" ? "tpa.btn.to" : "tpa.btn.here"));
    let nameList = onlinePlayers.map(p => p.name);
    form.addDropdown(CachePool.lang("tpa.choose.player"), nameList);
    form.addLabel(CachePool.lang("tpa.cost").replace("${cost}", cost).replace("${Scoreboard}", Scoreboard));
    const tpaConfig = CachePool.conf("tpa") || {};
    let isDelayEnabled = tpaConfig.isDelayEnabled !== false;
    let maxD = Number(tpaConfig.maxDelay) || 20;
    
    let hasDelaySlider = false;
    if (isDelayEnabled) {
        form.addSlider((CachePool.lang("tpa.delay.slider") || "§e传送延迟(0~${max}秒)").replace("${max}", maxD), 0, maxD, 1, 0);
        hasDelaySlider = true;
    }
    
    let isOp = player.isOP();
    if (isOp) {
        form.addSwitch(CachePool.lang("tpa.op.msg"), false);
    }
    
    player.sendForm(form, (pl, data) => {
        if (!data) {
            pl.tell(info + CachePool.lang("tpa.exit"));
            return;
        }
        let idx = 0;
        let targetIndex = data[idx++];
        idx++; // 跳过标签
        
        let delaySec = 0;
        if (hasDelaySlider) delaySec = data[idx++];
        
        let manage = false;
        if (isOp) manage = data[idx++];
        
        if (manage === true) {
            showTpaManageForm(pl);
            return;
        }
        
        let targetName = nameList[targetIndex];
        sendTpaRequest(pl, targetName, fixedDirection, Math.floor(delaySec));
    });
}

// 玩家个人 TPA 偏好设置
// "个人偏好设置" 二级菜单：基础设置 / 传送黑名单
function showTpaPrefsMenu(player) {
    const fm = mc.newSimpleForm();
    fm.setTitle(CachePool.lang("tpa.prefs.title"));
    fm.setContent(CachePool.lang("tpa.prefs.menu.content"));
    fm.addButton(CachePool.lang("tpa.prefs.menu.btn.basic"), "textures/ui/settings_glyph_color_2x");
    fm.addButton(CachePool.lang("tpa.btn.blacklist"), "textures/blocks/barrier");
    fm.addButton(CachePool.lang("tpa.btn.back"), "textures/ui/back_button_default");

    player.sendForm(fm, (pl, id) => {
        if (id == null) return;
        if (id === 0) showTpaPrefsGui(pl);
        else if (id === 1) showTpaBlacklistMenu(pl);
        else if (id === 2) showTpaMainMenu(pl);
    });
}

function showTpaPrefsGui(player) {
    const prefs = tpacfg.get(player.realName) || {};
    const tpaConfig = CachePool.conf("tpa") || {};
    
    const fm = mc.newCustomForm();
    fm.setTitle(CachePool.lang("tpa.prefs.basic.title"));
    fm.addLabel(CachePool.lang("tpa.prefs.label"));
    fm.addSwitch(CachePool.lang("tpa.prefs.switch"), prefs.acceptTpaRequests !== false);
    fm.addDropdown(CachePool.lang("tpa.prefs.prompt"), [CachePool.lang("tpa.prefs.prompt.form"), CachePool.lang("tpa.prefs.prompt.text")],
        (prefs.promptType === "text" ? 1 : 0));
    fm.addInput("tpa请求有效时间/秒", "秒", String(prefs.requestTimeout || tpaConfig.requestTimeout || 60), CachePool.lang("tpa.timeout.tip") || "");
    
    player.sendForm(fm, (pl, data) => {
        if (!data) {
            showTpaPrefsMenu(pl);
            return;
        }
        const [, acceptSwitch, promptIdx, timeoutRaw] = data;
        const timeoutStr = String(timeoutRaw ?? "").trim();
        if (!/^\d+$/.test(timeoutStr)) {
            pl.tell(info + CachePool.lang("tpa.input.must.number"));
            return;
        }
        const timeout = parseInt(timeoutStr, 10);
        const newPrefs = {
            ...prefs,
            acceptTpaRequests: acceptSwitch,
            promptType: promptIdx === 0 ? "form" : "text",
            requestTimeout: isNaN(timeout) || timeout <= 0 ? (tpaConfig.requestTimeout || 60) : timeout
        };
        tpacfg.set(pl.realName, newPrefs);
        pl.tell(info + CachePool.lang("tpa.save.conf.ok"));
        showTpaPrefsMenu(pl);
    });
}

// 玩家个人 TPA 传送黑名单管理
function showTpaBlacklistMenu(player) {
    const prefs = tpacfg.get(player.realName) || {};
    const blacklist = Array.isArray(prefs.blacklist) ? prefs.blacklist : [];

    const fm = mc.newSimpleForm();
    fm.setTitle(CachePool.lang("tpa.blacklist.title"));
    fm.setContent(CachePool.lang("tpa.blacklist.content") +
        (blacklist.length === 0 ? "\n" + CachePool.lang("tpa.blacklist.empty") : ""));

    blacklist.forEach(name => fm.addButton(`§c${name}`, "textures/blocks/barrier"));
    fm.addButton(CachePool.lang("tpa.blacklist.btn.add"), "textures/ui/Add-Ons_Nav_Icon36x36");
    fm.addButton(CachePool.lang("tpa.btn.back"), "textures/ui/back_button_default");

    player.sendForm(fm, (pl, id) => {
        if (id == null) {
            showTpaPrefsMenu(pl);
            return;
        }
        if (id === blacklist.length + 1) {
            showTpaPrefsMenu(pl);
            return;
        }
        if (id === blacklist.length) {
            // 倒数第二个按钮固定为"添加玩家"
            showTpaBlacklistAddForm(pl);
            return;
        }
        // 点击某个已在黑名单中的玩家 -> 移出黑名单
        const removedName = blacklist[id];
        const curPrefs = tpacfg.get(pl.realName) || {};
        const curBlacklist = Array.isArray(curPrefs.blacklist) ? curPrefs.blacklist : [];
        const newBlacklist = curBlacklist.filter(n => n !== removedName);
        tpacfg.set(pl.realName, { ...curPrefs, blacklist: newBlacklist });
        pl.tell(info + CachePool.lang("tpa.blacklist.remove.ok").replace("${player}", removedName));
        showTpaBlacklistMenu(pl);
    });
}

function showTpaBlacklistAddForm(player) {
    const prefs = tpacfg.get(player.realName) || {};
    const blacklist = Array.isArray(prefs.blacklist) ? prefs.blacklist : [];
    const onlinePlayers = CachePool.getOnlinePlayers().filter(p => p.name !== player.name);
    const nameList = [CachePool.lang("tpa.blacklist.add.dropdown.none"), ...onlinePlayers.map(p => p.name)];

    const form = mc.newCustomForm();
    form.setTitle(CachePool.lang("tpa.blacklist.add.title"));
    form.addDropdown(CachePool.lang("tpa.blacklist.add.dropdown"), nameList, 0);
    form.addInput(CachePool.lang("tpa.blacklist.add.input"), "", "", CachePool.lang("tpa.blacklist.add.input.tip"));

    player.sendForm(form, (pl, data) => {
        if (!data) {
            showTpaBlacklistMenu(pl);
            return;
        }
        const [dropdownIdx, manualInput] = data;
        let targetName = (manualInput || "").trim();
        if (!targetName && dropdownIdx > 0) targetName = nameList[dropdownIdx];

        if (!targetName) {
            pl.tell(info + CachePool.lang("tpa.blacklist.add.empty"));
            showTpaBlacklistMenu(pl);
            return;
        }
        if (targetName === pl.realName || targetName === pl.name) {
            pl.tell(info + CachePool.lang("tpa.blacklist.add.self"));
            showTpaBlacklistMenu(pl);
            return;
        }

        const curPrefs = tpacfg.get(pl.realName) || {};
        const curBlacklist = Array.isArray(curPrefs.blacklist) ? curPrefs.blacklist : [];
        if (curBlacklist.includes(targetName)) {
            pl.tell(info + CachePool.lang("tpa.blacklist.add.exist"));
            showTpaBlacklistMenu(pl);
            return;
        }

        tpacfg.set(pl.realName, { ...curPrefs, blacklist: [...curBlacklist, targetName] });
        pl.tell(info + CachePool.lang("tpa.blacklist.add.ok").replace("${player}", targetName));
        showTpaBlacklistMenu(pl);
    });
}

function showTpaManageForm(player) {
    // 修复：从配置文件获取 tpa 配置节
    const tpaConfig = CachePool.conf("tpa") || {}; // <-- 添加这行
    let form = mc.newCustomForm();
    form.setTitle(CachePool.lang("tpa.op.menu"));
    form.addInput(CachePool.lang("tpa.send.time"),CachePool.lang("number"), "" + tpaConfig.requestTimeout, CachePool.lang("tpa.send.time.tip") || "");
    form.addDropdown(CachePool.lang("tpa.send.way"), [CachePool.lang("tpa.send.form"), CachePool.lang("tpa.send.bossbar")], (tpaConfig.promptType === "bossbar" ? 1 : 0));
    let isDelayOn = (tpaConfig.isDelayEnabled !== false);
    form.addSwitch(CachePool.lang("tpa.Enabled.lag"), isDelayOn);
    form.addInput(CachePool.lang("tpa.max.lagnumber"), CachePool.lang("number"), "" + (tpaConfig.maxDelay || 20), CachePool.lang("tpa.max.lagnumber.tip") || "");
    
    player.sendForm(form, (pl, data) => {
        if (!data) {
            pl.tell(CachePool.lang("tpa.exit"));
            return;
        }
        
        const timeoutStr = String(data[0] ?? "").trim();
        const delayStr = String(data[3] ?? "").trim();
        let promptIndex = data[1];
        let enableDelay = data[2];
        if (!/^\d+$/.test(timeoutStr)) {
            pl.tell(info + CachePool.lang("tpa.input.must.number"));
            return;
        }
        if (!/^\d+$/.test(delayStr)) {
            pl.tell(info + CachePool.lang("tpa.must.biggerzero"));
            return;
        }
        let newTimeout = parseInt(timeoutStr, 10);
        let newMaxDelay = parseInt(delayStr, 10);
        
        if (isNaN(newTimeout) || newTimeout <= 0) {
            pl.tell(info +CachePool.lang("tpa.input.must.number"));
            return;
        }
        
        if (isNaN(newMaxDelay) || newMaxDelay < 0) {
            pl.tell(info +CachePool.lang("tpa.must.biggerzero"));
            return;
        }
        
        let newPromptType = (promptIndex === 0 ? "form" : "bossbar");
        const updatedTpaConfig = {
            ...tpaConfig,
            requestTimeout: newTimeout,
            promptType: newPromptType,
            isDelayEnabled: enableDelay,
            maxDelay: newMaxDelay
        };
        CachePool.setConf("tpa", updatedTpaConfig); // 这行会自动保存
        
        pl.tell(info +CachePool.lang("tpa.save.conf.ok"));
    });
}

function sendTpaRequest(fromPlayer, toPlayerName, direction, delaySec) {
    // 确保 delaySec 是数字，如果不是则设为默认值 0
    if (isNaN(delaySec) || delaySec === undefined) {
        delaySec = 0;
    }
    
    let toPlayer = mc.getPlayer(toPlayerName);
    if (!toPlayer) {
        fromPlayer.tell(info + CachePool.lang("tpa.send.fail"));
        return;
    }
    // 检查目标玩家是否接受传送请求
    const toPlayerPrefs = tpacfg.get(toPlayerName) || {};
    if (toPlayerPrefs.acceptTpaRequests === false) {
        fromPlayer.tell(info + CachePool.lang("tpa.send.noway"));
        return;
    }
    // 检查目标玩家是否将发起者加入了传送黑名单
    const toPlayerBlacklist = Array.isArray(toPlayerPrefs.blacklist) ? toPlayerPrefs.blacklist : [];
    if (toPlayerBlacklist.includes(fromPlayer.realName) || toPlayerBlacklist.includes(fromPlayer.name)) {
        fromPlayer.tell(info + CachePool.lang("tpa.send.blocked"));
        return;
    }
    if (pendingTpaRequests[toPlayerName]) {
        fromPlayer.tell(info + CachePool.lang("tpa.no.callback"));
        return;
    }
    
    let uid = Math.floor(Math.random() * 1e8);
    let req = {
        from: fromPlayer,
        to: toPlayer,
        fromName: fromPlayer.name,
        toName: toPlayerName,
        direction: direction,
        delay: delaySec,
        bossbarId: uid,
        startTime: Date.now()
    };
    pendingTpaRequests[toPlayerName] = req;
    const tpaConfig = CachePool.conf("tpa") || {};
    const toPrefs = tpacfg.get(toPlayerName) || {};
    // 优先用目标玩家的个人偏好，没设置则用全局config
    let pType = toPrefs.promptType || tpaConfig.promptType || "form";
    let timeoutSec = toPrefs.requestTimeout || tpaConfig.requestTimeout || 60;
    toPlayer.tell(`${info}§e收到传送请求(${req.fromName}想${direction === "to" ? CachePool.lang("tpa.to.here"):CachePool.lang("tpa.to.he.she")})\n` +
                 (delaySec > 0 ? (CachePool.lang("tpa.delay.set") || "§6并设置了延迟: ${delay}秒").replace("${delay}", delaySec) + "\n" : "") +
                 `${CachePool.lang("tpa.a.and.d")}\n` +
                 (CachePool.lang("tpa.request.wait") || "§c请求最多等待${timeout}秒").replace("${timeout}", timeoutSec));
 //1816   
    fromPlayer.tell(info + (CachePool.lang("tpa.sent.request") || "§a已向 ${player} 发送请求(延迟=${delay}秒), 等待对方同意(最多${timeout}秒)").replace("${player}", toPlayerName).replace("${delay}", delaySec).replace("${timeout}", timeoutSec));
    
    if (pType === "form") {
        showTpaConfirmForm(req, timeoutSec);
    } else {
        showTpaBossbarPrompt(req, timeoutSec);
    }
}

function showTpaConfirmForm(req, timeoutSec) {
    let toPlayer = req.to;
    let fromName = req.fromName;
    let dirText = (req.direction === "to" ? CachePool.lang("tpa.to.here") : CachePool.lang("tpa.to.he.she"));
    let delayStr = (req.delay > 0 ? (CachePool.lang("tpa.delay.info") || "(延迟${delay}秒)").replace("${delay}", req.delay) + "\n" : "");
    
    let form = mc.newSimpleForm();
    form.setTitle(CachePool.lang("tpa.request"));
    form.setContent(`${info}§b[${fromName}] 请求${dirText}\n` +
                   `${delayStr}` +
                   `${CachePool.lang("tpa.a.and.d")}\n` +
                   `§e剩余时间: ${timeoutSec}s`);
    form.addButton(CachePool.lang("tpa.a"));
    form.addButton(CachePool.lang("tpa.d"));
    
    toPlayer.sendForm(form, (pl, id) => {
        if (id == null) return; 
        if (id === 0) acceptTpaRequest(pl.name);
        else denyTpaRequest(pl.name);
    });
    
    startTpaRequestCountdown(req, timeoutSec, false);
}

function showTpaBossbarPrompt(req, timeoutSec) {
    let toPlayer = req.to;
    let fromName = req.fromName;
    let dirText = (req.direction === "to" ? CachePool.lang("tpa.to.here"): CachePool.lang("tpa.to.he.she"));
    let delayStr = (req.delay > 0 ? (CachePool.lang("tpa.delay.info") || "(延迟${delay}秒)").replace("${delay}", req.delay) : "");
    let barId = req.bossbarId;
    
    toPlayer.setBossBar(barId,
        (CachePool.lang("tpa.bossbar.text") || "§a${from}请求${dir}§f${delay}\n§c(/tpayes同意 /tpano拒绝)")
            .replace("${from}", fromName).replace("${dir}", dirText).replace("${delay}", delayStr),
        100, 3
    );
    
    startTpaRequestCountdown(req, timeoutSec, true);
}

function startTpaRequestCountdown(req, timeoutSec, bossbarMode) {
    let remain = timeoutSec;
    // ✅ 提前捕获名字字符串，玩家下线后对象失效但字符串仍可用
    let toName   = req.to.name;
    let fromName = req.from.name;
    let barId    = req.bossbarId;

    let timerId = setInterval(() => {
        try {
            if (pendingTpaRequests[toName] !== req) {
                clearInterval(timerId);
                return;
            }
            remain--;

            // 用字符串查玩家，避免持有失效对象导致 "Wrong type of argument"
            const toPlayer   = mc.getPlayer(toName);
            const fromPlayer = mc.getPlayer(fromName);

            if (!toPlayer || !fromPlayer) {
                clearInterval(timerId);
                cancelTpaRequest(toName, CachePool.lang("tpa.player.offline"));
                return;
            }

            if (bossbarMode) {
                let percent = Math.floor((remain / timeoutSec) * 100);
                let dirText = (req.direction === "to" ? CachePool.lang("tpa.to.here") : CachePool.lang("tpa.to.he.she"));
                let delayStr = (req.delay > 0 ? `(延迟${req.delay}秒)` : "");
                toPlayer.setBossBar(barId,
                    (CachePool.lang("tpa.bossbar.countdown") || "§a${from}请求${dir}§f${delay}(/tpayes同意 /tpano拒绝),剩余${remain}s")
                        .replace("${from}", fromName).replace("${dir}", dirText).replace("${delay}", delayStr).replace("${remain}", remain),
                    percent, 3
                );
            }

            if (remain <= 0) {
                clearInterval(timerId);
                cancelTpaRequest(toName, info + CachePool.lang("tpa.request.timeout"));
            }
        } catch (e) {
            // 任何异常都清掉 interval，防止死循环刷错误
            clearInterval(timerId);
            logger.warn(`[TPA] 倒计时异常已清理 (${fromName} → ${toName}): ${e}`);
        }
    }, 1000);

    req.timer = timerId;
}

if (CachePool.conf("tpa")?.EnabledModule) {
const tpayescmd = mc.newCommand("tpayes", "同意传送请求", PermType.Any);
tpayescmd.overload([]);
tpayescmd.setCallback((cmd, ori, out, res) => {
    const pl = ori.player;
    if (!pl) return out.error(CachePool.lang("warp.only.player"));
    acceptTpaRequest(pl.name);
});
tpayescmd.setup();

const tpanocmd = mc.newCommand("tpano", "拒绝传送请求", PermType.Any);
tpanocmd.overload([]);
tpanocmd.setCallback((cmd, ori, out, res) => {
    const pl = ori.player;
    if (!pl) return out.error(CachePool.lang("warp.only.player"));
    denyTpaRequest(pl.name);
});
tpanocmd.setup();
} // end if (CachePool.conf("tpa")?.EnabledModule) — tpayes/tpano
// v2.10.5: /crash 命令已迁移至 modules/Crash.js

function refundTpaCost(playerOrName, cost) {
    const amount = Number(cost) || 0;
    if (amount < 1 || !playerOrName) return;
    try {
        Economy.execute(playerOrName, "add", amount, "tpa传送中断退回");
    } catch (e) {
        logger.error(`[TPA] 退回传送费失败: ${e}`);
    }
}

function acceptTpaRequest(targetName) {
    let cost = CachePool.conf("tpa").cost;
    let req = pendingTpaRequests[targetName];
    if (!req) {
        let p = mc.getPlayer(targetName);
        if (p) p.tell(info +CachePool.lang("tpa.no.request"));
        return;
    }
    
    clearTpaRequest(req);
    
    let from = req.from, to = req.to;
    let delay = req.delay;
    let dir = req.direction;
    let charged = false;

    if (cost >= 1) {
        if (!EconomyManager.checkAndReduce(from.realName, cost, "tpa传送")) {
            showInsufficientMoneyGui(from, cost);
            delete pendingTpaRequests[targetName];
            return false;
        }
        charged = true;
        from.sendText(info + `§e传送花费 ${cost}${CachePool.conf("Economy").CoinName}`);
    }

    to.tell(info +CachePool.lang("tpa.accpet.request"));
    from.tell(info + (delay > 0
        ? (CachePool.lang("tpa.accept.delay") || "§a对方已同意请求，将在${delay}秒后传送...").replace("${delay}", delay)
        : CachePool.lang("tpa.accept.now")));
    if (delay > 0) {
        let secondBarId = Math.floor(Math.random() * 1e9);
        let remain = delay;
        
    let fromName2 = from.name;
    let toName2   = to.name;

        let secondTid = setInterval(() => {
            try {
                remain--;

                const fromPlayer2 = mc.getPlayer(fromName2);
                const toPlayer2   = mc.getPlayer(toName2);

                if (!fromPlayer2 || !toPlayer2) {
                    clearInterval(secondTid);
                    try { from.removeBossBar(secondBarId); } catch(_) {}
                    try { to.removeBossBar(secondBarId); } catch(_) {}
                    if (charged) refundTpaCost(fromPlayer2 || fromName2, cost);
                    try {
                        const who = fromPlayer2 || toPlayer2;
                        if (who) who.tell(info + CachePool.lang("tpa.request.cut"));
                    } catch(_) {}
                    return;
                }

                let percent = Math.floor((remain / delay) * 100);
                const countdownText = (CachePool.lang("tpa.countdown.bar") || "§d传送倒计时: ${remain}s").replace("${remain}", remain);
                fromPlayer2.setBossBar(secondBarId, countdownText, percent, 1);
                toPlayer2.setBossBar(secondBarId, countdownText, percent, 1);

                if (remain <= 0) {
                    clearInterval(secondTid);
                    fromPlayer2.removeBossBar(secondBarId);
                    toPlayer2.removeBossBar(secondBarId);

                const mover = dir === "to" ? fromPlayer2 : toPlayer2;
                const dest = dir === "to" ? toPlayer2 : fromPlayer2;
                try {
                    mover.teleport(dest.feetPos);
                    fromPlayer2.tell(info + CachePool.lang("tpa.tp.okey"));
                    toPlayer2.tell(info + CachePool.lang("tpa.tp.okey"));
                } catch (e) {
                    if (charged) refundTpaCost(fromPlayer2, cost);
                    fromPlayer2.tell(info + CachePool.lang("tpa.tp.fail.noonline"));
                    logger.warn(`[TPA] 延迟传送失败 (${fromName2} → ${toName2}): ${e}`);
                }
            }
        } catch (e) {
            clearInterval(secondTid);
            if (charged) refundTpaCost(fromName2, cost);
            logger.warn(`[TPA] 延迟传送异常已清理 (${fromName2} → ${toName2}): ${e}`);
        }
        }, 1000);
    } else {
        const fromNow = mc.getPlayer(from.name);
        const toNow = mc.getPlayer(to.name);
        if (!fromNow || !toNow) {
            if (charged) refundTpaCost(fromNow || from.realName, cost);
            const who = fromNow || toNow || from;
            try { who.tell(info + CachePool.lang("tpa.tp.fail.noonline")); } catch (e) {}
            delete pendingTpaRequests[targetName];
            return;
        }

        const moverName = dir === "to" ? from.name : to.name;
        const destName = dir === "to" ? to.name : from.name;
        setTimeout(() => {
            const mover = mc.getPlayer(moverName);
            const dest = mc.getPlayer(destName);
            const payer = mc.getPlayer(from.name);
            if (!mover || !dest) {
                if (charged) refundTpaCost(payer || from.realName, cost);
                try { (payer || mover || dest).tell(info + CachePool.lang("tpa.tp.fail.noonline")); } catch (e) {}
                return;
            }
            try {
                mover.teleport(dest.feetPos);
                mover.tell(info + CachePool.lang("tpa.tp.okey"));
                dest.tell(info + CachePool.lang("tpa.tp.okey"));
            } catch (e) {
                if (charged) refundTpaCost(payer || from.realName, cost);
                try { mover.tell(info + CachePool.lang("tpa.tp.fail.noonline")); } catch (e2) {}
                logger.warn(`[TPA] 传送失败: ${e}`);
            }
        }, 500);
        const fadeName = dir === "to" ? from.realName : to.realName;
        mc.runcmdEx(`camera ${fadeName} fade time 0.15 0.5 0.35 color 0 0 0`);
    }
    
    delete pendingTpaRequests[targetName];
}

function denyTpaRequest(targetName) {
    let req = pendingTpaRequests[targetName];
    if (!req) {
        let p = mc.getPlayer(targetName);
        if (p) p.tell(info +CachePool.lang("tpa.no.request"));
        return;
    }
    
    clearTpaRequest(req);
    req.from.tell(info +CachePool.lang("tpa.d.request"));
    req.to.tell(info +CachePool.lang("tpa.d.request.you"));
    delete pendingTpaRequests[targetName];
}

function cancelTpaRequest(targetName, msg) {
    let req = pendingTpaRequests[targetName];
    if (!req) return;
    
    clearTpaRequest(req);
    req.from.tell(msg);
    delete pendingTpaRequests[targetName];
}

function clearTpaRequest(req) {
    if (req.timer) {
        clearInterval(req.timer);
    }
    
    let to = req.to;
    if (to && mc.getPlayer(to.name)) {
        to.removeBossBar(req.bossbarId);
    }
}

if (__YEST_FIRST_LOAD__) {
mc.listen("onLeft", (pl) => {
    CachePool.invalidatePlayerList();
    let pname = pl.name;
    
    for (let [key, request] of Object.entries(pendingTpaRequests)) {
        if (!request || !request.from || !request.to) continue;
        
        if (request.toName === pname) {
            clearTpaRequest(request);
            request.from.tell(info +CachePool.lang("tpa.player.offline"));
            delete pendingTpaRequests[key];
        } else if (request.fromName === pname) {
            let rec = request.to;
            if (rec) rec.tell(info +CachePool.lang("tpa.player.offline"));
            clearTpaRequest(request);
            delete pendingTpaRequests[key];
        }
    }
});
}
//经济检查模块
function smartMoneyCheck(plname, value, reason) {
    const pl = mc.getPlayer(plname);
    if (!pl) return false;
    const isLLMoney = economyCfg.isLLMoney;
    const scoreboard = economyCfg.scoreboard;
    let balance = isLLMoney ? pl.getMoney() : pl.getScore(scoreboard);
    if (balance === null || balance === undefined) {
        if (isLLMoney) pl.setMoney(0);
        else pl.setScore(scoreboard, 0);
        balance = 0;
    }
    if (balance < value) return false;
    const ok = isLLMoney ? pl.reduceMoney(value) : pl.reduceScore(scoreboard, value);
    // 扣款成功：记账（时间为变动时刻，余额为变动后的值）+ 通知玩家
    if (ok && value > 0) {
        const bal = Economy.get(pl);
        updateSinglePlayerCache(pl, bal);
        try { Logger.change(plname, -value, reason || "消费", bal); }
        catch (e) { logError(`[Economy] 记账失败: ${e.message}`); }
        try { EconomyNotify.send(pl, EconomyNotify.fmt.system("reduce", value, economyCfg.coinName, `${reason || "消费"} | 余额: ${bal}`)); }
        catch (e) { logWarn(`[Economy] 通知失败: ${e.message}`); }
    }
    return ok;
}
// ======================
// 红包系统已迁移至 modules/Redpacket.js
// ======================
function showInsufficientMoneyGui(pl, cost, returnCmd) {
    let fm = mc.newSimpleForm();
    fm.setTitle(CachePool.lang("gui.insufficient.money.title"));
    fm.setContent(CachePool.lang("gui.insufficient.money.content")
        .replace("${cost}", cost)
        .replace("${coin}", CachePool.conf("Economy").CoinName));
    fm.addButton(CachePool.lang("gui.button.confirm"));
    if (returnCmd) {
        fm.addButton(CachePool.lang("gui.button.back"));
    }
    pl.sendForm(fm, (p, id) => {
        if (id === 1 && returnCmd) {
            p.runcmd(returnCmd);
        }
    });
}
// 标记 listener 已注册
globalThis.__YEST_listeners_registered__ = true;


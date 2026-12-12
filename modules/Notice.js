/**
 * YEssential - 公告（Notice）模块
 * 功能：/notice 查看公告、/noticeset 编辑公告、玩家进服自动弹出
 *
 * 依赖全局变量（由主文件提供）：
 *   conf, lang, info, datapath, noticeconf, mc, file, File, logger,
 *   randomGradientLog
 */

// 注意：路径常量不能在模块顶层用 datapath 拼接（require 时 datapath 尚未注入 globalThis）
// 改为在 init() 后通过函数延迟求值
const NOTICE_DIR  = pluginpath + "data/NoticeSettingsData/";
const NOTICE_FILE = NOTICE_DIR + "notice.txt";
const NOTICE_BAK  = NOTICE_DIR + "notice.txt.bak";
// 公告更新只重置已绑定账号的偏好，未确认归属的名字记录原地保留。
function resetBoundNoticeSettings() {
    noticeconf.forEachEntry((value, key) => {
        if (PlayerIdentity.isKey(key)) noticeconf.delete(key);
    });
    noticeconf.flush();
}

module.exports = {
    init: function () {
        initNoticeModule();
    }
};

function initNoticeModule() {
    // ── 检查启动时公告是否有更新标记 ─────────────────────
    _checkNoticeUpdateFlag();

    // ── 注册 /notice 命令（玩家查看公告）────────────────
    _registerNoticeCmd();

    // ── 注册 /noticeset 命令（OP 编辑公告）──────────────
    _registerNoticeSetCmd();

    // ── 监听玩家进服，自动弹出公告 ───────────────────────
    _registerJoinListener();
}

// ─────────────────────────────────────────────────────────
// 内部函数
// ─────────────────────────────────────────────────────────

/** 启动时若 IsUpdate == 1，清空玩家阅读记录并重置标记 */
function _checkNoticeUpdateFlag() {
    const noticeCfg = CachePool.conf("Notice");
    if (!noticeCfg || noticeCfg.IsUpdate != 1) return;

    resetBoundNoticeSettings();
    randomGradientLog(CachePool.lang("notice.is.changed"));
    noticeCfg.IsUpdate = false;
    conf.set("Notice", noticeCfg);
}

/** /notice —— 玩家查看公告 */
function _registerNoticeCmd() {
    const cmd = mc.newCommand("notice", "公告", PermType.Any);
    cmd.overload([]);

    cmd.setCallback((_cmd, ori, _out, _res) => {
        const pl = ori.player;
        if (!pl) return;

        if (!CachePool.conf("Notice").EnableModule) {
            pl.tell(info + CachePool.lang("module.no.Enabled"));
            return;
        }

        // noticeconf 可能是 WriteBackStore.Store（无 .init 方法）或原始 JsonConfigFile
        // 统一用 has + set 实现「不存在时写入默认值」的语义
        const owner = PlayerIdentity.key(pl);
        if (owner && !noticeconf.has(owner)) {
            noticeconf.set(owner, 0);
        }

        // 若公告文件不存在，自动创建
        if (!file.exists(NOTICE_FILE)) {
            file.writeTo(NOTICE_FILE, " 这是一个公告");
        }

        const rawContent = file.readFrom(NOTICE_FILE) || "暂无公告";
        const lines = rawContent.split("\n");

        const fm = mc.newCustomForm()
            .setTitle(info + CachePool.lang("notice.for.server"));

        lines.forEach(line => {
            if (line.trim() !== "") fm.addLabel(line);
        });

        if (owner) fm.addSwitch(
            CachePool.lang("notice.dont.showagain"),
            noticeconf.get(owner) != 0
        );

        pl.sendForm(fm, (plr, data) => {
            if (data == null || !owner || PlayerIdentity.key(plr) !== owner) return;
            noticeconf.set(
                owner,
                data[data.length - 1] == 1 ? 1 : 0
            );
        });
    });

    cmd.setup();
}

/** /noticeset —— OP 多行编辑公告 */
function _registerNoticeSetCmd() {
    const noticeSetCmd = mc.newCommand("noticeset", "编辑公告内容", PermType.GameMasters);
    noticeSetCmd.overload([]);

    noticeSetCmd.setCallback((_cmd, ori, output) => {
        const pl = ori.player;
        if (!pl) return;

        if (!CachePool.conf("Notice").EnableModule) {
            pl.tell(info + CachePool.lang("module.no.Enabled"));
            return;
        }
        if (!pl.isOP()) {
            output.error(info + CachePool.lang("player.not.op"));
            return;
        }

        const currentNotice = file.exists(NOTICE_FILE)
            ? (file.readFrom(NOTICE_FILE) || "")
            : "";

        // 递归多行编辑表单
        const sendNoticeForm = (player, lines) => {
            const form = mc.newCustomForm()
                .setTitle(info + CachePool.lang("notice.editor"));

            lines.forEach((line, index) => {
                form.addInput(`§a行 ${index + 1}`, "", line || "");
            });

            form.addStepSlider("操作", ["完成编辑", "添加新行", "删除最后一行"], 0);

            player.sendForm(form, (plr, data) => {
                if (data === null || data === undefined) {
                    plr.tell(info + CachePool.lang("notice.exit.edit"));
                    return;
                }

                const action       = data.pop();
                const contentLines = data.map(val => val || "");

                switch (action) {
                    case 0: { // 完成编辑
                        const newContent = contentLines.join("\n");
                        if (newContent === currentNotice) {
                            plr.tell(info + CachePool.lang("notice.no.change"));
                            return;
                        }
                        // 备份旧公告
                        try {
                            if (file.exists(NOTICE_FILE)) {
                                if (file.exists(NOTICE_BAK)) file.delete(NOTICE_BAK);
                                file.rename(NOTICE_FILE, NOTICE_BAK);
                                plr.tell(info + CachePool.lang("notice.backupto"));
                            }
                        } catch (e) {
                            plr.tell(info + "§c备份失败: " + e);
                        }
                        // 保存新公告并重置阅读记录
                        file.writeTo(NOTICE_FILE, newContent);
                        plr.tell(info + CachePool.lang("notice.save.ok"));
                        resetBoundNoticeSettings();
                        randomGradientLog(CachePool.lang("notice.is.changed"));
                        // 重置更新标记
                        const noticeObj = CachePool.conf("Notice");
                        noticeObj.IsUpdate = false;
                        conf.set("Notice", noticeObj);
                        break;
                    }
                    case 1: // 添加新行
                        contentLines.push("");
                        sendNoticeForm(plr, contentLines);
                        break;

                    case 2: // 删除最后一行
                        if (contentLines.length > 1) {
                            contentLines.pop();
                            sendNoticeForm(plr, contentLines);
                        } else {
                            plr.tell(info + CachePool.lang("notice.cannot.del"));
                            sendNoticeForm(plr, contentLines);
                        }
                        break;
                }
            });
        };

        sendNoticeForm(pl, currentNotice.split("\n"));
    });

    noticeSetCmd.setup();
}

/** 监听 onJoin，自动弹出公告 */
function _registerJoinListener() {
    mc.listen("onJoin", (pl) => {
        const noticeCfg = CachePool.conf("Notice");
        if (!noticeCfg || !noticeCfg.EnableModule) return;
        if (!noticeCfg.Join_ShowNotice) return;

        setTimeout(() => {
            if (!mc.getPlayer(pl.realName)) return;
            const owner = PlayerIdentity.key(pl);
            if (owner && noticeconf.get(owner) == 1) return;
            pl.runcmd("notice");
        }, 1000);
    });
}

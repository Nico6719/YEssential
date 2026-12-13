/*
 * Redpacket.js - 红包系统模块
 * YEssential 子模块
 */

// ── 红包帮助弹窗（全局函数，供主文件直接调用）──────────────────
globalThis.showRpHelp = function showRpHelp(pl) {
    const helpKeys   = ["rp.send.packet","rp.open.packet","rp.help.view","rp.help.history.btn","rp.help.types.btn"];
    const detailKeys = ["rp.help.send.detail","rp.help.open.detail","rp.help.list.detail","rp.help.history.detail","rp.help.type.detail"];

    const L = globalThis.lang?.get?.bind(globalThis.lang) || (k => k);
    const f = mc.newSimpleForm()
        .setTitle(L("rp.all.help", "红包帮助"))
        .setContent(L("rp.help.content", ""));
    helpKeys.forEach(k => f.addButton(L(k, k)));

    pl.sendForm(f, (player, id) => {
        if (id == null) return;
        const df = mc.newCustomForm()
            .setTitle(L("rp.help.detail.title", "详情"))
            .addLabel(L(detailKeys[id], detailKeys[id]));
        pl.sendForm(df, () => {});
    });
}

module.exports = {
    init() {
        const _conf    = globalThis.conf;
        const _lang    = globalThis.lang;
        const _info    = globalThis.info;
        const _dp      = globalThis.datapath;
        const _eco     = globalThis.economyCfg;
        const _Economy = globalThis.Economy;
        const guard = globalThis.Settlement;
        const identity = globalThis.PlayerIdentity;
        function claimed(p, player) {
            return !!p.recipientKeys?.includes(identity.key(player));
        }
        function matches(p, player) {
            if (!identity.isKey(p.senderKey) || p.recipients.some((_, i) => !identity.isKey(p.recipientKeys?.[i]))) return false;
            return p.targetType !== "specific" || (identity.isKey(p.targetKey) && p.targetKey === identity.key(player));
        }
        function senderOnline(packet) {
            if (!identity.isKey(packet.senderKey)) return null;
            const pl = mc.getPlayer(packet.senderKey.slice(5));
            return pl && identity.key(pl) === packet.senderKey ? pl : null;
        }

        const failure = () => _info + L("money.settlement.failed", "§c未能确认结算，请联系管理员核对后再试。");

        function L(key, fallback) {
            const v = _lang.get(key);
            return (v && v !== key) ? v : (fallback || key);
        }


        // ════════════════════════════════════════════════════════
        // 数据层
        // ════════════════════════════════════════════════════════
        const DB = {
            path: _dp + "Redpacketdata/Redpacket.json",
            data: { nextId: 1, packets: {} },

            load() {
                if (!File.exists(this.path)) return true;
                try {
                    const data = JSON.parse(File.readFrom(this.path));
                    if (!data || !data.packets || typeof data.packets !== "object" ||
                        Array.isArray(data.packets) || !Number.isSafeInteger(data.nextId) ||
                        data.nextId < 1) throw new Error("红包数据格式错误");
                    for (const [key, p] of Object.entries(data.packets)) {
                        if (!p || String(p.id) !== key || !Number.isSafeInteger(p.id) ||
                            p.id >= data.nextId || !Array.isArray(p.recipients) ||
                            !Number.isSafeInteger(p.remaining) || !Number.isSafeInteger(p.remainingAmount) ||
                            p.remainingAmount < 0 || !Number.isFinite(p.expireAt) || !p.sender)
                            throw new Error("红包记录无效: " + key);
                    }
                    this.data = data;
                    return true;
                } catch (e) {
                    logError("[Redpacket] 加载失败，暂停红包结算: " + e.message);
                    return false;
                }
            },
            // 只提交新快照；失败时内存和磁盘都保留原记录。
            commit(id, packet, nextId = this.data.nextId) {
                const packets = { ...this.data.packets };
                const next = { ...this.data, packets, nextId };
                if (packet && packet.remaining > 0) {
                    packets[id] = packet;
                } else {
                    // 领完或退款后，同一快照移出活动池并归档；历史不参与领取和退款。
                    const ended = packet || packets[id];
                    delete packets[id];
                    const history = Array.isArray(this.data.history) ? this.data.history : [];
                    next.history = history.slice(-199).concat({ ...ended, remaining: 0 });
                }
                WriteBackStore.writeSnapshot(this.path, next);
                this.data = next;
            },
            allPackets() { return this.data.packets; }
        };
        globalThis.redpacketData = DB;
        if (!DB.load()) return;


        // ════════════════════════════════════════════════════════
        // 随机金额（二倍均值法）
        // ════════════════════════════════════════════════════════
        function calcRandom(remaining, remainingAmount) {
            if (remaining === 1) return remainingAmount;
            const safeMax = remainingAmount - (remaining - 1);
            if (safeMax <= 1) return 1;
            const maxAmt = Math.min(Math.floor((remainingAmount / remaining) * 2), safeMax);
            return Math.max(1, Math.floor(Math.random() * maxAmt) + 1);
        }

        // ════════════════════════════════════════════════════════
        // 过期/退款处理
        // ════════════════════════════════════════════════════════
        function expirePacket(packet) {
            if (!packet || !identity.isKey(packet.senderKey) || DB.allPackets()[packet.id] !== packet) return false;
            const refund = packet.remainingAmount;
            const name = packet.sender;
            const reason = L("rp.expired.reason", "红包 #${id} 过期退还").replace("${id}", packet.id);
            return guard.run(["rp:" + packet.id, "player:" + name, "player:" + (packet.senderKey || name)], "红包退款",
                { id: packet.id, name, refund }, () => {
                    if (refund > 0) {
                        const player = senderOnline(packet);
                        const ok = player
                            ? _Economy.execute(player, "add", refund, reason)
                            : globalThis.OfflineMoneyCache.add(name, "add", refund,
                                globalThis.EconomyNotify.fmt.system("add", refund, _eco.coinName, reason), packet.senderKey);
                        if (!ok) return false;
                    }
                    DB.commit(packet.id, null);
                    return true;
                });
        }

        // ════════════════════════════════════════════════════════
        // 发红包
        // ════════════════════════════════════════════════════════
        function cmdSend(pl, amount, count, targetPlayer, message, packetType) {
            packetType = packetType || "random";
            if (typeof targetPlayer === "string" &&
                (targetPlayer === "random" || targetPlayer === "average")) {
                packetType = targetPlayer; targetPlayer = ""; message = "";
            }
            if (typeof message === "string" &&
                (message === "random" || message === "average")) {
                packetType = message; message = "";
            }

            const cfg = _conf.get("RedPacket");
            if (!cfg || !cfg.EnabledModule)
                return pl.tell(_info + L("module.no.Enabled", "该模块未启用"));
            if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(count))
                return pl.tell(_info + L("rp.send.param.error", "参数必须为数字"));

            const { maxAmount, maxCount, minAmount } = cfg;

            if (amount < minAmount || amount > maxAmount)
                return pl.tell(_info +
                    L("rp.send.amount.range", `总金额需在 ${minAmount}~${maxAmount} 之间`)
                    .replace("${min}", minAmount).replace("${max}", maxAmount));

            if (count < 1 || count > maxCount)
                return pl.tell(_info +
                    L("rp.send.count.range", `个数需在 1~${maxCount} 之间`)
                    .replace("${max}", maxCount));

            if (amount < count)
                return pl.tell(_info +
                    `§c总金额(${amount})不能少于红包个数(${count})，每包至少 1 ${_eco.coinName}！`);

            const balance = _Economy.get(pl);
            if (balance === null || balance === undefined || balance < amount)
                return pl.tell(_info + L("rp.send.no.balance", "余额不足"));

            const id = DB.data.nextId;
            const isSpecific = !!(targetPlayer && targetPlayer.trim());
            if (isSpecific && identity.isKey(targetPlayer.trim())) return pl.tell(failure());
            const senderKey = identity.key(pl);
            const targetKey = isSpecific ? identity.key(targetPlayer.trim()) : null;
            if (!senderKey || (isSpecific && !targetKey)) return pl.tell(identity.unavailable());
            const packet = {
                id,
                sender:          pl.realName,
                senderKey,
                targetKey,
                amount,
                count,
                remaining:       count,
                remainingAmount: amount,
                recipients:      [],
                targetType:      isSpecific ? "specific" : "all",
                targetPlayer:    (targetPlayer || "").trim(),
                message:         message ||
                                 L("rp.default.message", `${pl.realName} 发来一个红包`)
                                 .replace("${sender}", pl.realName),
                packetType:      packetType === "average" ? "average" : "random",
                createdAt:       Date.now(),
                expireAt:        Date.now() + (cfg.expireTime * 1000)
            };

            if (!Number.isSafeInteger(id + 1) || !Number.isFinite(packet.expireAt))
                return pl.tell(failure());
            const ok = guard.run(["rp:" + id, "player:" + pl.realName], "发红包",
                {id, name: pl.realName, amount, count}, () => {
                    if (!_Economy.execute(pl, "reduce", amount, "发送红包", true, true)) return false;
                    try { DB.commit(id, packet, id + 1); }
                    catch (e) {
                        if (!_Economy.execute(pl, "add", amount, "红包退回", true, true))
                            throw new Error("红包保存和退款均失败: " + e.message);
                        logError("[Redpacket] 保存失败，已原额退款: " + e.message);
                        return false;
                    }
                    return true;
                });
            if (!ok) return pl.tell(failure());
            try { globalThis.Logger.change(pl.realName, -amount, "发送红包", _Economy.get(pl)); }
            catch (e) { logError("[Redpacket] 记账失败: " + e.message); }

            const typeName = L(
                packet.packetType === "random" ? "rp.type.random.short" : "rp.type.average.short",
                packet.packetType === "random" ? "拼手气" : "普通"
            );

            if (isSpecific) {
                const tgt = mc.getPlayer(packet.targetPlayer);
                if (tgt) {
                    tgt.tell(_info +
                        L("rp.send.notify.target", `${pl.realName} 给你发了一个${typeName}红包！`)
                        .replace("${sender}", pl.realName)
                        .replace("${type}",   typeName));
                }
                pl.tell(_info +
                    L("rp.send.success.specific",
                      `已向 ${packet.targetPlayer} 发送 ${typeName}红包：${amount} ${_eco.coinName} × ${count}`)
                    .replace("${player}", packet.targetPlayer)
                    .replace("${type}",   typeName)
                    .replace("${amount}", amount)
                    .replace("${count}",  count));
            } else {
                mc.broadcast(_info +
                    L("rp.send.broadcast", `${pl.realName} 发了一个${typeName}红包，快来抢！`)
                    .replace("${sender}", pl.realName)
                    .replace("${type}",   typeName));
                pl.tell(_info +
                    L("rp.send.success.all", `${typeName}红包发送成功：${amount} ${_eco.coinName} × ${count}`)
                    .replace("${type}",   typeName)
                    .replace("${amount}", amount)
                    .replace("${count}",  count));
            }
        }

        // ════════════════════════════════════════════════════════
        // 领红包
        // ════════════════════════════════════════════════════════
        function cmdOpen(pl) {
            if (!identity.key(pl)) return pl.tell(identity.unavailable());
            const now       = Date.now();
            // 快照防止遍历时删除元素导致跳过
            const allPkts   = Object.values(DB.allPackets());
            const available = [];

            for (const p of allPkts) {
                if (p.expireAt <= now)                       { expirePacket(p); continue; }
                if (p.remainingAmount < p.remaining)         { expirePacket(p); continue; }
                if (p.remaining <= 0)                        continue;
                if (claimed(p, pl) || !matches(p, pl)) continue;
                available.push(p);
            }

            if (available.length === 0)
                return pl.tell(_info + L("rp.open.none", "当前没有可领取的红包"));

            available.sort((a, b) => a.createdAt - b.createdAt);
            const packet = available[0];

            let amount = packet.packetType === "average"
                ? Math.max(1, Math.floor(packet.remainingAmount / packet.remaining))
                : calcRandom(packet.remaining, packet.remainingAmount);

            amount = Math.max(1, Math.min(amount, packet.remainingAmount));

            const updated = { ...packet,
                remaining: packet.remaining - 1,
                remainingAmount: packet.remainingAmount - amount,
                recipients: packet.recipients.concat(pl.realName),
                receivedAmounts: (packet.receivedAmounts || packet.recipients.map(() => null)).concat(amount),
                recipientKeys: (packet.recipientKeys || packet.recipients.map(() => null)).concat(identity.key(pl))
            };
            const ok = guard.run(["rp:" + packet.id, "player:" + pl.realName], "领红包",
                {id: packet.id, name: pl.realName, amount}, () => {
                    if (!_Economy.execute(pl, "add", amount, "领取红包", false, true)) return false;
                    DB.commit(packet.id, updated);
                    return true;
                });
            if (!ok) return pl.tell(failure());

            const typeName = L(
                packet.packetType === "random" ? "rp.type.random.short" : "rp.type.average.short",
                packet.packetType === "random" ? "拼手气" : "普通"
            );

            pl.tell(_info +
                L("rp.open.success",
                  `恭喜你领取到 ${packet.sender} 的${typeName}红包，获得 ${amount} ${_eco.coinName}！`)
                .replace("${sender}", packet.sender)
                .replace("${type}",   typeName)
                .replace("${amount}", amount)
                .replace("${coin}",   _eco.coinName));

            const sender = senderOnline(packet);
            if (sender && sender.realName !== pl.realName) {
                sender.tell(_info +
                    L("rp.open.notify.sender", `${pl.realName} 领取了你的红包，获得 ${amount} ${_eco.coinName}`)
                    .replace("${player}", pl.realName)
                    .replace("${amount}", amount)
                    .replace("${coin}",   _eco.coinName));
            }
        }

        // ════════════════════════════════════════════════════════
        // 红包列表 GUI
        // ════════════════════════════════════════════════════════
        function cmdList(pl) {
            if (!identity.key(pl)) return pl.tell(identity.unavailable());
            const now     = Date.now();
            const allPkts = Object.values(DB.allPackets()); // 快照
            const form    = mc.newSimpleForm()
                .setTitle(L("rp.list.title",    "可领红包"))
                .setContent(L("rp.list.content", "点击红包立即领取"));

            let hasAny = false;

            for (const p of allPkts) {
                if (p.expireAt <= now)                { expirePacket(p); continue; }
                if (p.remainingAmount < p.remaining)  { expirePacket(p); continue; }
                if (p.remaining <= 0)                 continue;
                if (claimed(p, pl) || !matches(p, pl)) continue;

                const sec   = Math.ceil((p.expireAt - now) / 1000);
                const tName = L(
                    p.packetType === "random" ? "rp.type.random.colored" : "rp.type.average.colored",
                    p.packetType === "random" ? "§c拼手气" : "§a普通"
                );
                form.addButton(
                    L("rp.list.button",
                      `${tName} §f${p.sender}的红包\n§7总额:§f${p.amount} 剩余:§a${p.remaining}/${p.count} 到期:§e${sec}s`)
                    .replace("${type}",      tName)
                    .replace("${sender}",    p.sender)
                    .replace("${amount}",    p.amount)
                    .replace("${remaining}", p.remaining)
                    .replace("${count}",     p.count)
                    .replace("${expire}",    sec)
                );
                hasAny = true;
            }

            if (!hasAny) {
                form.setContent(L("rp.open.none", "暂无可领红包"));
                form.addButton(L("rp.list.close", "关闭"));
                pl.sendForm(form, () => {});
                return;
            }

            pl.sendForm(form, (player, id) => {
                if (id != null) cmdOpen(pl);
            });
        }

        // ════════════════════════════════════════════════════════
        // 历史记录
        // ════════════════════════════════════════════════════════
        function cmdHistory(pl) {
            if (!identity.key(pl)) return pl.tell(identity.unavailable());
            const archived = Array.isArray(DB.data.history) ? DB.data.history : [];
            const history = Object.values(DB.allPackets()).concat(archived).filter(p => p && (
                (p.senderKey === identity.key(pl)) || claimed(p, pl)
            ));

            if (history.length === 0)
                return pl.tell(_info + L("rp.history.empty", "暂无红包历史"));

            history.sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);

            const form = mc.newSimpleForm()
                .setTitle(L("rp.history.title",    "红包历史"))
                .setContent(L("rp.history.content", "最近 10 条"));

            history.slice(0, 10).forEach(p => {
                const isSender = p.senderKey === identity.key(pl);
                const role      = L(isSender ? "rp.role.sender" : "rp.role.receiver", isSender ? "已发" : "已领");
                const typeTag   = L(p.packetType === "random" ? "rp.type.random.tag" : "rp.type.average.tag",
                                    p.packetType === "random" ? "[拼手气]" : "[普通]");
                const status    = L(p.remaining > 0 ? "rp.history.status.active" : "rp.history.status.ended",
                                    p.remaining > 0 ? "§a进行中" : "§7已结束");
                const disbursed = p.amount - Math.max(0, p.remainingAmount);
                const received = isSender ? null : p.receivedAmounts?.[p.recipientKeys.indexOf(identity.key(pl))];
                const detail    = isSender
                    ? L("rp.history.sent.amount", `已派发: ${disbursed}`).replace("${amount}", disbursed)
                    : L("rp.history.recv.amount", "已领取: ${amount}").replace("${amount}", received ?? "—");

                form.addButton(
                    `§l${role}${typeTag} §e${p.sender}的红包\n` +
                    `§7总额:§f${p.amount}  状态:${status}\n§7${detail}`
                );
            });

            pl.sendForm(form, (player, id) => {
                if (id != null) showDetail(pl, history[id]);
            });
        }

        // ── 红包详情 ───────────────────────────────────────────
        function showDetail(pl, p) {
            const coin = _eco.coinName;
            const form = mc.newCustomForm().setTitle(L("rp.detail.title", "红包详情"));

            form.addLabel(L("rp.detail.sender",      `发送者: ${p.sender}`).replace("${sender}", p.sender));
            form.addLabel(L("rp.detail.packet.type", `类型: ...`).replace("${type}",
                L(p.packetType === "random" ? "rp.random.packet" : "rp.average.packet", p.packetType)));
            form.addLabel(L("rp.detail.target.type", `范围: ...`).replace("${type}",
                L(p.targetType === "all" ? "rp.target.all" : "rp.target.specific", p.targetType)));
            if (p.targetType === "specific")
                form.addLabel(L("rp.detail.target.player", `指定玩家: ${p.targetPlayer}`)
                    .replace("${player}", p.targetPlayer));
            form.addLabel(L("rp.detail.amount",           `总金额: ${p.amount} ${coin}`)
                .replace("${amount}", p.amount).replace("${coin}", coin));
            form.addLabel(L("rp.detail.count",            `总个数: ${p.count}`).replace("${count}", p.count));
            form.addLabel(L("rp.detail.remaining.amount", `剩余金额: ${Math.max(0, p.remainingAmount)} ${coin}`)
                .replace("${amount}", Math.max(0, p.remainingAmount)).replace("${coin}", coin));
            form.addLabel(L("rp.detail.remaining.count",  `剩余个数: ${p.remaining}`)
                .replace("${count}", p.remaining));
            form.addLabel(L("rp.detail.message", `留言: ${p.message}`).replace("${msg}", p.message));
            form.addLabel(L("rp.detail.expire",  `到期: ...`)
                .replace("${time}", new Date(p.expireAt).toLocaleString()));

            if (p.recipients.length > 0) {
                form.addLabel(L("rp.detail.recipients", "已领取玩家："));
                p.recipients.forEach(name =>
                    form.addLabel(L("rp.detail.recipient.item", `  · ${name}`).replace("${name}", name))
                );
            }

            pl.sendForm(form, () => { pl.runcmd("moneygui"); });
        }

        // ════════════════════════════════════════════════════════
        // 注册指令  /rp
        // ════════════════════════════════════════════════════════
        const rpCmd = mc.newCommand("rp", "红包功能", PermType.Any);
        rpCmd.setEnum("sub",   ["send", "open", "list", "history", "help"]);
        rpCmd.setEnum("ptype", ["random", "average"]);

        rpCmd.mandatory("sub",   ParamType.Enum, "sub");
        rpCmd.optional("amount", ParamType.Int);
        rpCmd.optional("count",  ParamType.Int);
        rpCmd.optional("player", ParamType.String);
        rpCmd.optional("msg",    ParamType.String);
        rpCmd.optional("ptype",  ParamType.Enum, "ptype");

        rpCmd.overload(["sub", "amount", "count", "player", "msg", "ptype"]);
        rpCmd.overload(["sub", "amount", "count", "player", "msg"]);
        rpCmd.overload(["sub", "amount", "count"]);
        rpCmd.overload(["sub"]);

        rpCmd.setCallback((cmd, ori, out, res) => {
            const pl = ori.player;
            if (!pl) return;
            if (!_conf.get("RedPacket")?.EnabledModule)
                return pl.tell(_info + L("module.no.Enabled", "该模块未启用"));
            switch (res.sub) {
                case "send":    cmdSend(pl, res.amount, res.count, res.player, res.msg, res.ptype); break;
                case "open":    cmdOpen(pl);    break;
                case "list":    cmdList(pl);    break;
                case "help":    globalThis.showRpHelp(pl); break;
                case "history": cmdHistory(pl); break;
            }
        });
        rpCmd.setup();

        // ════════════════════════════════════════════════════════
        // 帮助指令  rphelp（聊天栏输入）
        // ════════════════════════════════════════════════════════
        if (_conf.get("RedPacket")?.EnabledModule) {
            const helpCmd = mc.newCommand("rphelp", L("rp.all.help", "红包帮助"), PermType.Any);
            helpCmd.overload([]);
            helpCmd.setCallback((cmd, ori) => {
                if (ori.player) globalThis.showRpHelp(ori.player);
            });
            helpCmd.setup();
        }

        // ════════════════════════════════════════════════════════
        // 过期检测（每 30 秒）
        // ════════════════════════════════════════════════════════
        setInterval(() => {
            // 每轮只扫描一次；明确失败的过期退款保留原包，下一轮再试。
            const now = Date.now();
            for (const p of Object.values(DB.allPackets())) {
                if (p.expireAt <= now || p.remainingAmount < p.remaining) expirePacket(p);
            }
        }, 30 * 1000);
    }
};

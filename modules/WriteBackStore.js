/** 已修改：每个脏存储每轮只替换一次完整快照。失败保留脏标记。 */

"use strict";

(function () {

    // LSE 0.23.1 File.writeTo 自动创建父目录；同目录 rename 替换目标，
    // 不先删除旧文件。校验临时文件，写入或替换失败时旧快照仍在。
    function writeSnapshot(path, value) {
        const tmp = path + ".p0.tmp";
        const text = JSON.stringify(value);
        if (typeof text !== "string" || File.writeTo(tmp, text) !== true ||
            File.readFrom(tmp) !== text) throw new Error("临时文件写入或校验失败: " + path);
        if (File.rename(tmp, path) !== true) throw new Error("快照替换失败: " + path);
    }

    // 只有首次载入带旧数据的版本，或版本变化时执行。不要把快照放入 data 或代码备份目录。
    function backupMessage(key) {
        const text = CachePool.lang(key);
        return text && text !== key ? text : (globalThis.defaultLangContent?.[key] || key);
    }

    // File.copy 是原生文件复制。按块复核二进制内容，避免把大流水文件整体读入 JS。
    function copyChecked(src, dst) {
        const size = File.getFileSize(src);
        if (!Number.isSafeInteger(size) || size < 0 || !File.copy(src, dst) ||
            !File.exists(dst) || File.getFileSize(dst) !== size) throw new Error(src);
        if (!size) return;
        const a = File.open(src, File.ReadMode, true);
        try {
            const b = File.open(dst, File.ReadMode, true);
            try {
                for (let left = size; left > 0;) {
                    const n = Math.min(left, 512 * 1024);
                    const x = a.readSync(n), y = b.readSync(n);
                    const digest = data.toSHA1(x);
                    if (x.byteLength !== n || y.byteLength !== n ||
                        !digest || digest !== data.toSHA1(y)) throw new Error(src);
                    left -= n;
                }
                if (File.getFileSize(src) !== size) throw new Error(src);
            } finally { b.close(); }
        } finally { a.close(); }
    }

    function copyTree(src, dst, depth = 0) {
        if (depth > 64 || !File.createDir(dst)) throw new Error(dst);
        const names = File.getFilesList(src);
        if (!Array.isArray(names)) throw new Error(src);
        for (const name of names) {
            const from = src + "/" + name, to = dst + "/" + name;
            if (File.checkIsDir(from)) copyTree(from, to, depth + 1);
            else copyChecked(from, to);
        }
    }

    // 仅对已校验的独立副本异步压缩。进程失败、插件卸载或未收到回调时保留目录。
    function compressSnapshot(folder) {
        const pending = folder + ".partial.7z", archive = folder + ".7z";
        const fallback = () => logWarn(backupMessage("backup.data.folder") + folder);
        function run(args, done) {
            const started = system.newProcess('".\\7za.exe" ' + args + ' -bso0 -bse0 -bsp0', code => {
                if (code !== 0) return fallback();
                try { done(); } catch (e) { fallback(); }
            });
            if (!started) fallback();
        }
        try {
            if (!File.exists("./7za.exe") || File.checkIsDir("./7za.exe")) return;
            if (/["\r\n]/.test(folder)) return fallback();
            // 路径中的 /./ 让 7za 从 data 开始保存相对路径，不把整段服务端目录写进压缩包。
            run('a -t7z -mx=1 -mmt=2 "' + pending + '" "' + folder + '/./data"', () => {
                if (!File.exists(pending) || File.getFileSize(pending) <= 0) return fallback();
                run('t -t7z "' + pending + '"', () => {
                    if (File.exists(archive) || !File.rename(pending, archive)) return fallback();
                    logInfo(backupMessage("backup.data.archive") + archive);
                    // 只删本次新建的快照目录，绝不对源 data 执行删除。
                    if (!File.delete(folder)) fallback();
                });
            });
        } catch (e) { fallback(); }
    }

    function backupOnUpgrade(root, version) {
        const marker = root + "Config/data-version.json";
        const source = root + "data";
        try {
            if (File.exists(marker)) {
                let previous;
                try { previous = JSON.parse(File.readFrom(marker)); } catch (_) { /* 缺失或损坏按首次升级处理 */ }
                if (previous?.version === version) return;
            }
            let folder;
            if (File.exists(source)) {
                const names = File.getFilesList(source);
                if (!Array.isArray(names)) throw new Error(source);
                if (names.length) {
                    const base = root + "backups/data/" + Date.now() + "_v" + version;
                    const partial = base + ".partial";
                    if ([base, partial, base + ".partial.7z", base + ".7z"].some(p => File.exists(p)))
                        throw new Error(base);
                    copyTree(source, partial + "/data");
                    if (!File.rename(partial, base)) throw new Error(base);
                    folder = base;
                    logInfo(backupMessage("backup.data.saved") + folder);
                }
            }
            // 首装无数据也记录版本，避免下次正常重启误判为升级。
            writeSnapshot(marker, { version });
            // LSE 仅在服务端运行后派发 newProcess 回调；复制已完成，等游戏刻开始再压缩。
            if (folder) setTimeout(() => compressSnapshot(folder), 1000);
        } catch (e) {
            throw new Error(backupMessage("backup.data.failed") + (e.message || e));
        }
    }

    const FLUSH_INTERVAL = 30000;

    class Store {
        constructor(jcf, name) {
            this._jcf = typeof jcf === "string" ? null : jcf;
            this._path = this._jcf ? jcf.getPath() : jcf;
            this._name   = name;
            this._data   = new Map();
            this._dirty  = false;
            this._loaded  = false;
            this._stats = { reads: 0, writes: 0, flushes: 0 };
            this._timer = null;
            this._listeners = new Set();
        }

        load() {
            if (this._loaded) return this;
            try {
                // LLSE JsonConfigFile 读取
                const raw = this._jcf ? this._jcf.read() :
                    (File.exists(this._path) ? File.readFrom(this._path) : "{}");
                const obj = JSON.parse(raw);
                if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("非 JSON 对象");
                for (const [k, v] of Object.entries(obj)) {
                    this._data.set(k, v);
                }
            } catch (e) {
                logError(`[WriteBackStore:${this._name}] 加载失败，已停止写入: ${e.message}`);
                throw e;
            }
            this._loaded = true;
            this._startTimer();
            return this;
        }

        _ensureLoaded() {
            if (!this._loaded) this.load();
        }

        get(key) {
            this._ensureLoaded();
            this._stats.reads++;
            return this._data.get(String(key));
        }

        has(key) {
            this._ensureLoaded();
            return this._data.has(String(key));
        }

        onChange(fn) { this._listeners.add(fn); }
        _changed(k, value) {
            for (const fn of this._listeners) fn(k, value);
        }

        forEachEntry(callback) {
            this._ensureLoaded();
            this._data.forEach((value, key) => callback(value, key));
        }

        getAll() {
            this._ensureLoaded();
            const obj = Object.create(null);
            for (const [k, v] of this._data) obj[k] = v;
            return obj;
        }

        set(key, value) {
            this._ensureLoaded();
            const k = String(key);
            this._data.set(k, value);
            this._changed(k, value);
            this._dirty = true;
            this._stats.writes++;
            return true;
        }

        delete(key) {
            this._ensureLoaded();
            const k = String(key);
            if (!this._data.has(k)) return false;
            this._data.delete(k);
            this._changed(k, undefined);
            this._dirty = true;
            this._stats.writes++;
            return true;
        }

        /**
         * 物理落盘逻辑
         */
        flush() {
            if (!this._dirty) return false;
            try {
                writeSnapshot(this._path, this.getAll());
                if (this._jcf && this._jcf.reload() !== true) throw new Error("JsonConfigFile.reload 失败");
                this._dirty = false;
                this._stats.flushes++;
                return true;
            } catch (e) {
                logError(`[WriteBackStore:${this._name}] 保存失败，保留待重试: ${e.message}`);
                return false;
            }
        }

        _startTimer() {
            if (this._timer) return;
            this._timer = setInterval(() => {
                if (this._dirty) {
                    this.flush();
                }
            }, FLUSH_INTERVAL);
        }

        stats() {
            return {
                name: this._name,
                totalKeys: this._data.size,
                dirty: this._dirty,
                reads: this._stats.reads,
                writes: this._stats.writes,
                flushes: this._stats.flushes
            };
        }
    }

    const WriteBackStore = {
        writeSnapshot,
        backupOnUpgrade,
        copyChecked,
        _stores: new Map(),

        create(jcf, name) {
            const store = new Store(jcf, name);
            store.load();
            this._stores.set(name, store);
            return store;
        },

        get(name) {
            return this._stores.get(name);
        },

        flushAll() {
            let count = 0;
            for (const store of this._stores.values()) {
                if (store.flush()) count++;
            }
            return count;
        }
    };

    globalThis.WriteBackStore = WriteBackStore;
    logInfo("[WriteBackStore] 回写系统初始化完成");
    module.exports = { WriteBackStore };
})();

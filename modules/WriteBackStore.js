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

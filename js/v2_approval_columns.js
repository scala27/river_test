/**
 * 《治水雲庫 V2》① 年度核定 — 個人化欄位管理模組 (window.V2ApprovalColumns)
 */
(function (global) {
    'use strict';

    var STORAGE_KEY = 'wra_v2_approval_cols_v1';
    var MODAL_ID = 'v2-approval-col-modal-backdrop';

    var DEFAULT_COLUMNS = [
        { key: 'year_phase', label: '年度／階段', visible: true, locked: false },
        { key: 'nature_cat', label: '性質／類別', visible: true, locked: false },
        { key: 'branch', label: '分署別', visible: true, locked: false },
        { key: 'name_loc', label: '案件名稱／縣市.溪別', visible: true, locked: true },
        { key: 'approved_budget', label: '核定經費', visible: true, locked: false },
        { key: 'usable_budget', label: '可支用經費', visible: true, locked: false },
        { key: 'eng_code', label: '工程編號', visible: true, locked: false },
        { key: 'exec_status', label: '狀態', visible: true, locked: false },
        { key: 'concern', label: '地方關切', visible: true, locked: false },
        { key: 'action', label: '操作', visible: true, locked: false, adminOnly: true },
        { key: 'county', label: '縣市', visible: false, locked: false },
        { key: 'water_system', label: '水系', visible: false, locked: false },
        { key: 'stream', label: '溪別', visible: false, locked: false },
        { key: 'remark', label: '備註資訊', visible: false, locked: false },
        { key: 'prev_code', label: '前次工程編號', visible: false, locked: false }
    ];

    function cloneColumn(col) {
        var copy = { key: col.key, label: col.label, visible: col.locked ? true : Boolean(col.visible), locked: Boolean(col.locked) };
        if (col.adminOnly) copy.adminOnly = true;
        return copy;
    }

    function loadColumns() {
        var defaultMap = Object.create(null);
        DEFAULT_COLUMNS.forEach(function (c) { defaultMap[c.key] = c; });
        var saved = null;
        try {
            var raw = global.localStorage.getItem(STORAGE_KEY);
            if (raw) saved = JSON.parse(raw);
        } catch (e) { saved = null; }
        if (!Array.isArray(saved)) return DEFAULT_COLUMNS.map(cloneColumn);

        var merged = [];
        var seen = Object.create(null);
        saved.forEach(function (item) {
            if (!item || typeof item.key !== 'string') return;
            var def = defaultMap[item.key];
            if (!def || seen[def.key]) return;
            seen[def.key] = true;
            var col = cloneColumn(def);
            col.visible = def.locked ? true : Boolean(item.visible);
            merged.push(col);
        });
        DEFAULT_COLUMNS.forEach(function (def) {
            if (!seen[def.key]) merged.push(cloneColumn(def));
        });
        return merged;
    }

    function saveColumns(cols) {
        try {
            var payload = cols.map(function (c) {
                return { key: c.key, visible: c.locked ? true : Boolean(c.visible) };
            });
            global.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        } catch (e) { /* 忽略隱私模式或配額例外 */ }
    }

    function createEl(tag, opts) {
        var node = document.createElement(tag);
        if (!opts) return node;
        if (opts.id) node.id = opts.id;
        if (opts.className) node.className = opts.className;
        if (opts.text) node.textContent = opts.text;
        if (opts.type) node.type = opts.type;
        if (opts.title) node.title = opts.title;
        if (opts.css) node.style.cssText = opts.css;
        if (opts.onClick) node.addEventListener('click', opts.onClick);
        return node;
    }

    var columns = loadColumns();
    var backdropEl = null;
    var listEl = null;
    var activeCallback = null;

    function notifyChange(cb) {
        var fn = typeof cb === 'function' ? cb : activeCallback;
        if (typeof fn === 'function') fn();
    }

    function handleKeyDown(e) {
        if (e.key === 'Escape') closePanel();
    }

    function toggleColumn(key) {
        for (var i = 0; i < columns.length; i++) {
            if (columns[i].key === key) {
                if (columns[i].locked) return;
                columns[i].visible = !columns[i].visible;
                saveColumns(columns);
                renderList();
                notifyChange();
                return;
            }
        }
    }

    function moveColumn(index, delta) {
        var target = index + delta;
        if (index < 0 || index >= columns.length || target < 0 || target >= columns.length) return;
        var tmp = columns[index];
        columns[index] = columns[target];
        columns[target] = tmp;
        saveColumns(columns);
        renderList();
        notifyChange();
    }

    function renderList() {
        if (!listEl) return;
        listEl.textContent = '';
        columns.forEach(function (col, idx) {
            var row = createEl('div', { className: 'v2-col-row' });
            var labelWrap = createEl('label', {
                css: 'display:flex;align-items:center;gap:8px;flex:1;user-select:none;cursor:' + (col.locked ? 'default' : 'pointer') + ';'
            });
            var cb = createEl('input', { type: 'checkbox' });
            cb.checked = col.locked ? true : Boolean(col.visible);
            cb.disabled = Boolean(col.locked);
            cb.addEventListener('change', function () { toggleColumn(col.key); });
            labelWrap.appendChild(cb);
            labelWrap.appendChild(createEl('span', { text: col.label }));
            if (col.locked) {
                labelWrap.appendChild(createEl('span', {
                    text: '固定',
                    css: 'font-size:11px;padding:1px 6px;border-radius:4px;background:#e2e8f0;color:#475569;margin-left:4px;'
                }));
            }

            var btnGroup = createEl('div', { css: 'display:flex;align-items:center;gap:4px;' });
            var upBtn = createEl('button', {
                type: 'button', className: 'v2-col-move-btn', text: '↑', title: '上移',
                onClick: function () { moveColumn(idx, -1); }
            });
            upBtn.disabled = idx === 0;
            var downBtn = createEl('button', {
                type: 'button', className: 'v2-col-move-btn', text: '↓', title: '下移',
                onClick: function () { moveColumn(idx, 1); }
            });
            downBtn.disabled = idx === columns.length - 1;
            btnGroup.appendChild(upBtn);
            btnGroup.appendChild(downBtn);
            row.appendChild(labelWrap);
            row.appendChild(btnGroup);
            listEl.appendChild(row);
        });
    }

    function ensureModal() {
        if (backdropEl && document.body.contains(backdropEl)) return;
        backdropEl = createEl('div', {
            id: MODAL_ID, className: 'v2-col-modal-backdrop', css: 'display:none;',
            onClick: function (e) { if (e.target === backdropEl) closePanel(); }
        });
        var modal = createEl('div', { className: 'v2-col-modal' });
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-label', '個人化欄位設定');

        var header = createEl('div', { className: 'v2-col-modal-header' });
        header.appendChild(createEl('h3', { text: '顯示欄位與排序設定', css: 'margin:0;font-size:15px;font-weight:600;color:#fff;' }));
        header.appendChild(createEl('button', {
            type: 'button', text: '×', title: '關閉', onClick: closePanel,
            css: 'background:none;border:none;font-size:20px;line-height:1;cursor:pointer;color:#fff;padding:2px 6px;'
        }));

        listEl = createEl('div', { className: 'v2-col-modal-body' });

        var footer = createEl('div', { className: 'v2-col-modal-footer' });
        footer.appendChild(createEl('button', {
            type: 'button', text: '恢復預設', onClick: function () { resetDefaults(); },
            css: 'padding:6px 12px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#334155;cursor:pointer;font-size:13px;'
        }));
        footer.appendChild(createEl('button', {
            type: 'button', text: '關閉', onClick: closePanel,
            css: 'padding:6px 16px;border-radius:6px;border:none;background:#1D3557;color:#fff;cursor:pointer;font-size:13px;'
        }));

        modal.appendChild(header);
        modal.appendChild(listEl);
        modal.appendChild(footer);
        backdropEl.appendChild(modal);
        document.body.appendChild(backdropEl);
    }

    function getColumns() { return columns.map(cloneColumn); }

    function getVisibleColumns(isAdmin) {
        return columns.filter(function (c) {
            return c.visible && (!c.adminOnly || Boolean(isAdmin));
        }).map(cloneColumn);
    }

    function openPanel(onChangeCallback) {
        if (typeof onChangeCallback === 'function') activeCallback = onChangeCallback;
        ensureModal();
        renderList();
        backdropEl.classList.add('open');
        backdropEl.style.display = 'flex';
        document.addEventListener('keydown', handleKeyDown);
    }

    function closePanel() {
        if (backdropEl) {
            backdropEl.classList.remove('open');
            backdropEl.style.display = 'none';
        }
        document.removeEventListener('keydown', handleKeyDown);
    }

    function resetDefaults(onChangeCallback) {
        columns = DEFAULT_COLUMNS.map(cloneColumn);
        saveColumns(columns);
        renderList();
        notifyChange(onChangeCallback);
    }

    global.V2ApprovalColumns = {
        getColumns: getColumns,
        getVisibleColumns: getVisibleColumns,
        openPanel: openPanel,
        closePanel: closePanel,
        resetDefaults: resetDefaults
    };
})(window);

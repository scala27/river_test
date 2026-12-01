/**
 * 治水雲庫 V2 — ① 年度核定專屬彈窗 DOM 建構模組
 */
function ensureV2ApprovalModals() {
  if (!document.getElementById("modalV2PullMaster")) {
    const d = document.createElement("div");
    d.innerHTML = `
      <div id="modalV2PullMaster" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
        <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-md space-y-3 text-xs">
          <h2 class="text-base font-bold text-[#1D3557]">帶入總庫年度案件</h2>
          <div>
            <label class="font-bold text-[#1D3557] block mb-1">年度</label>
            <select id="selV2PullMasterYear" onchange="updateV2PullMasterPreview()" class="w-full border border-[#1D3557]/20 rounded px-2 py-1.5 bg-white text-[#1D3557] font-bold"></select>
          </div>
          <div>
            <label class="font-bold text-[#1D3557] block mb-1">梯次</label>
            <select id="selV2PullMasterPhase" class="w-full border border-[#1D3557]/20 rounded px-2 py-1.5 bg-white text-[#1D3557]">
              <option value="先期">先期</option>
              <option value="增辦">增辦</option>
              <option value="期中">期中</option>
            </select>
          </div>
          <div id="lblV2PullMasterCount" class="bg-[#FAF3E0] text-[#1D3557] border border-[#1D3557]/15 rounded p-2 font-medium"></div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="document.getElementById('modalV2PullMaster').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button>
            <button type="button" id="btnConfirmV2PullMaster" onclick="confirmV2PullFromMaster()" class="px-4 py-1.5 bg-[#ED6D35] text-white rounded font-bold">確認帶入</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(d.firstElementChild);
  }

  if (!document.getElementById("modalV2AppImport")) {
    const d = document.createElement("div");
    d.innerHTML = `
      <div id="modalV2AppImport" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
        <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-6xl space-y-3 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-bold text-[#ED6D35]">核定 Excel 匯入預覽（支援跨年重新核定綁定原 case_uid）</h2>
            <div class="flex items-center gap-1.5">
              <label class="font-bold text-[#1D3557]">梯次：</label>
              <select id="selV2ImportPhase" class="border border-[#1D3557]/25 rounded px-2 py-1 bg-white text-[#1D3557] font-bold">
                <option value="先期">先期</option>
                <option value="增辦">增辦</option>
                <option value="期中">期中</option>
              </select>
            </div>
          </div>
          <p id="lblV2AppImportSummary" class="font-bold text-[#1D3557]"></p>
          <div class="max-h-[360px] overflow-y-auto bg-white border border-[#1D3557]/15 rounded">
            <table class="w-full text-xs border-collapse">
              <thead><tr><th class="p-2">年度</th><th class="p-2">分署</th><th class="p-2">縣市鄉鎮</th><th class="p-2">水系 / 溪別</th><th class="p-2">案件名稱</th><th class="p-2 text-right">核定經費</th><th class="p-2">案件歸屬 / 綁定方式</th></tr></thead>
              <tbody id="tbodyV2AppImport" class="divide-y divide-slate-200"></tbody>
            </table>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button onclick="document.getElementById('modalV2AppImport').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button>
            <button id="btnConfirmV2AppImport" onclick="confirmV2ApprovalImport()" class="px-4 py-1.5 bg-[#ED6D35] text-white rounded font-bold">確認匯入</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(d.firstElementChild);
  }

  if (!document.getElementById("modalV2AppEdit")) {
    const branchOpts = V2_BRANCH_KEYS.map(b => `<option value="${v2DisplayBranch(b)}">${v2DisplayBranch(b)}</option>`).join("");
    const natureOpts = v2GetCurrentNaturesList()
      .map(n => `<option value="${escapeHtmlAttr(n)}">${escapeHtmlAttr(n)}</option>`).join("");
    const catOpts = (typeof CATEGORIES_LIST !== "undefined" ? CATEGORIES_LIST : ["工程", "維修改善工程", "委託設計/監造", "用地取得", "用地先期作業", "橋梁改建/補助", "補助案件", "逕流分擔/補助"])
      .map(c => `<option value="${c}">${c}</option>`).join("");

    const d = document.createElement("div");
    d.innerHTML = `
      <div id="modalV2AppEdit" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
        <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-3 text-xs">
          <div class="flex items-center justify-between border-b border-[#1D3557]/15 pb-2">
            <h2 id="v2EdModalTitle" class="text-base font-bold text-[#1D3557]">編輯核定案件</h2>
            <span id="v2EdUidBadge" class="font-mono font-bold text-[#004E89]"></span>
          </div>
          <input type="hidden" id="v2EdUid" />

          <!-- 區段 1：案件資訊 -->
          <div class="bg-white border border-[#1D3557]/12 rounded p-3 space-y-2.5">
            <div class="flex items-center justify-between border-b border-slate-100 pb-1">
              <span class="font-bold text-[#004E89]">1. 案件資訊</span>
              <button type="button" id="btnToggleReapprovePanel" onclick="toggleV2ReapprovePanel()" class="px-2.5 py-0.5 rounded bg-[#FAF3E0] hover:bg-[#ED6D35] text-[#ED6D35] hover:text-white border border-[#ED6D35]/40 font-bold text-[11px] transition">
                辦理跨年度重新核定（換號）
              </button>
            </div>

            <!-- 跨年度重新核定（換號）展開面板 -->
            <div id="v2ReapprovePanel" class="hidden bg-[#FAF3E0] border border-[#ED6D35]/40 rounded p-2.5 space-y-2">
              <div class="font-bold text-[#ED6D35]">跨年度重新核定（前年度未發生權責換號 — 保留原 case_uid 終身身分）</div>
              <div class="grid grid-cols-3 gap-2">
                <div>
                  <label class="font-bold block mb-0.5">新核定年度</label>
                  <input id="v2ReappYear" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
                </div>
                <div>
                  <label class="font-bold block mb-0.5">新梯次</label>
                  <select id="v2ReappPhase" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1">
                    <option value="先期">先期</option>
                    <option value="增辦">增辦</option>
                    <option value="期中">期中</option>
                  </select>
                </div>
                <div>
                  <label class="font-bold block mb-0.5">新工程編號</label>
                  <input id="v2ReappCode" type="text" placeholder="輸入新年度工程編號" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
                </div>
              </div>
              <div class="grid grid-cols-3 gap-2">
                <div>
                  <label class="font-bold block mb-0.5">新核定文號</label>
                  <input id="v2ReappDocNo" type="text" placeholder="新核定文號" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
                </div>
                <div>
                  <label class="font-bold block mb-0.5">新核定經費 (千元)</label>
                  <input id="v2ReappApproved" type="number" step="0.001" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
                </div>
                <div>
                  <label class="font-bold block mb-0.5">新可支用經費 (千元)</label>
                  <input id="v2ReappUsable" type="number" step="0.001" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
                </div>
              </div>
              <div class="flex items-center gap-2">
                <input id="v2ReappRemark" type="text" placeholder="重核定備註說明（選填，如：114年底未發生權責重核定）" class="flex-1 border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
                <button type="button" id="btnConfirmV2Reapprove" onclick="submitV2ReapproveCase()" class="px-3 py-1 bg-[#ED6D35] hover:bg-[#D65A24] text-white rounded font-bold shrink-0">確認辦理跨年重核定</button>
              </div>
            </div>

            <!-- 歷次跨年換號軌跡唯讀提示 -->
            <div id="v2ReapproveHistoryBox" class="hidden bg-[#F7F5F0] border border-[#004E89]/25 rounded px-2.5 py-1.5 text-[11px] space-y-0.5">
              <div><span class="font-bold text-[#004E89]">前次工程編號：</span><span id="lblV2PrevCodes" class="font-mono text-[#1D3557]"></span></div>
              <div><span class="font-bold text-[#004E89]">重新核定歷程：</span><span id="lblV2ReapprLog" class="text-[#1D3557]/85"></span></div>
            </div>

            <div class="grid grid-cols-3 gap-2.5">
              <div>
                <label class="font-bold block mb-1">核定年度</label>
                <input id="v2EdYear" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
              </div>
              <div>
                <label class="font-bold block mb-1">梯次</label>
                <select id="v2EdPhase" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1">
                  <option value="先期">先期</option>
                  <option value="增辦">增辦</option>
                  <option value="期中">期中</option>
                </select>
              </div>
              <div>
                <label class="font-bold block mb-1">案件狀態</label>
                <select id="v2EdStage" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-bold text-[#1D3557]">
                  <option value="執行管考中">執行中</option>
                  <option value="已結案">已結案</option>
                  <option value="撤案">撤案</option>
                </select>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="font-bold block mb-1 text-[#ED6D35]">工程編號</label>
                <input id="v2EdCode" type="text" placeholder="輸入工程編號" class="w-full border border-[#ED6D35]/50 bg-white rounded px-2 py-1 font-mono" />
              </div>
              <div>
                <label class="font-bold block mb-1">核定文號</label>
                <input id="v2EdDocNo" type="text" placeholder="例：經水河字第..." class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
              </div>
            </div>
          </div>

          <!-- 區段 2：基本資料 -->
          <div class="bg-white border border-[#1D3557]/12 rounded p-3 space-y-2.5">
            <div class="font-bold text-[#004E89] border-b border-slate-100 pb-1">2. 基本資料</div>
            <div class="grid grid-cols-3 gap-2.5">
              <div>
                <label class="font-bold block mb-1">分署別</label>
                <select id="v2EdBranch" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1">${branchOpts}</select>
              </div>
              <div>
                <label class="font-bold block mb-1">性質</label>
                <select id="v2EdNature" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1">${natureOpts}</select>
              </div>
              <div>
                <label class="font-bold block mb-1">類別</label>
                <select id="v2EdCategory" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1">${catOpts}</select>
              </div>
            </div>
            <div class="grid grid-cols-4 gap-2">
              <div>
                <label class="font-bold block mb-1">縣市</label>
                <input id="v2EdCounty" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
              </div>
              <div>
                <label class="font-bold block mb-1">鄉鎮</label>
                <input id="v2EdTown" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
              </div>
              <div>
                <label class="font-bold block mb-1">水系</label>
                <input id="v2EdWater" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
              </div>
              <div>
                <label class="font-bold block mb-1">溪別</label>
                <input id="v2EdStream" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
              </div>
            </div>
            <div class="grid grid-cols-3 gap-2.5">
              <div class="col-span-2">
                <label class="font-bold block mb-1">案件名稱</label>
                <input id="v2EdName" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
              </div>
              <div>
                <label class="font-bold block mb-1">座標點位</label>
                <input id="v2EdCoords" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
              </div>
            </div>
          </div>

          <!-- 區段 3：經費支用（單位：千元） -->
          <div class="bg-white border border-[#1D3557]/12 rounded p-3 space-y-2.5">
            <div class="font-bold text-[#004E89] border-b border-slate-100 pb-1">3. 經費支用（單位：千元）</div>
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="font-bold block mb-1">核定經費 (千元)</label>
                <input id="v2EdApproved" type="number" step="0.001" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
              </div>
              <div>
                <label class="font-bold block mb-1">可支用經費 (千元)</label>
                <input id="v2EdUsable" type="number" step="0.001" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
              </div>
            </div>
          </div>

          <!-- 區段 4：工程內容及備註 -->
          <div class="bg-white border border-[#1D3557]/12 rounded p-3 space-y-2.5">
            <div class="font-bold text-[#004E89] border-b border-slate-100 pb-1">4. 工程內容及備註</div>
            <div class="grid grid-cols-4 gap-2">
              <div>
                <label class="font-bold block mb-1">堤防 (m)</label>
                <input id="v2EdLevee" type="number" step="0.1" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
              </div>
              <div>
                <label class="font-bold block mb-1">護岸 (m)</label>
                <input id="v2EdRevet" type="number" step="0.1" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
              </div>
              <div>
                <label class="font-bold block mb-1">水門 (座)</label>
                <input id="v2EdGate" type="number" step="1" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
              </div>
              <div>
                <label class="font-bold block mb-1">水防道路 (m²)</label>
                <input id="v2EdRoad" type="number" step="0.1" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="font-bold block mb-1">其他結構說明</label>
                <input id="v2EdOther" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
              </div>
              <div>
                <label class="font-bold block mb-1">地方關切</label>
                <input id="v2EdConcern" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" />
              </div>
            </div>
            <div>
              <label class="font-bold block mb-1">備註資訊</label>
              <textarea id="v2EdRemark" rows="2" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1"></textarea>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-1">
            <button type="button" onclick="document.getElementById('modalV2AppEdit').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button>
            <button type="button" id="btnSaveV2ApprovalEdit" onclick="saveV2ApprovalEdit()" class="px-4 py-1.5 bg-[#ED6D35] text-white rounded font-bold">儲存</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(d.firstElementChild);
  }
}

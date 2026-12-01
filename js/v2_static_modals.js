/**
 * 靜態系統彈窗模組（由 index.html 抽離以嚴守 350 行模組上限）
 * 包含：四軌身分權限登入 Modal（#modalAdmin）與歷年總庫單筆編輯 Modal（#modalEdit）
 * 於腳本載入時同步掛載至 document.body，確保所有後續腳本皆可直接存取 DOM ID。
 */
(function mountV2StaticModals() {
  if (!document.body) return;

  if (!document.getElementById("modalAdmin")) {
    const adminHtml = `
  <div id="modalAdmin" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
    <div class="bg-[#F7F5F0] rounded-lg shadow-xl border border-white/20 p-5 w-full max-w-md">
      <div class="flex items-center justify-between border-b border-[#1D3557]/15 pb-2 mb-3">
        <h2 class="text-sm font-bold text-[#1D3557]">身分登入與權限驗證</h2>
        <button type="button" onclick="closeAdminModal()" class="text-xs text-[#1D3557]/60 hover:text-[#1D3557] font-bold">✕</button>
      </div>
      <div class="grid grid-cols-4 gap-1 p-1 bg-[#FAF3E0] border border-[#1D3557]/15 rounded-md mb-3 text-xs font-bold">
        <button type="button" id="btnRoleAdmin" onclick="switchLoginRole('admin')" class="py-1.5 rounded bg-[#ED6D35] text-white transition">系統管理</button>
        <button type="button" id="btnRoleBudget" onclick="switchLoginRole('budget')" class="py-1.5 rounded text-[#1D3557] transition">經費登載</button>
        <button type="button" id="btnRoleProgress" onclick="switchLoginRole('progress')" class="py-1.5 rounded text-[#1D3557] transition">工程管考</button>
        <button type="button" id="btnRoleBranch" onclick="switchLoginRole('branch')" class="py-1.5 rounded text-[#1D3557] transition">河川分署</button>
      </div>
      <div id="panelRoleAdmin" class="space-y-3">
        <div class="text-[11px] text-[#1D3557]/75 bg-white border border-[#1D3557]/10 rounded px-2.5 py-1.5">
          最高權限：可編輯年度核定案件、工程進度管考、案件經費登載、生態檢核案件與歷年資料庫。
        </div>
        <input id="inputAdminPass" type="password" onkeyup="if(event.key==='Enter') submitV2Login()" placeholder="輸入系統管理密碼" class="w-full border border-[#1D3557]/20 bg-white rounded px-3 py-1.5 text-sm" />
      </div>
      <div id="panelRoleBudget" class="hidden space-y-3">
        <div class="text-[11px] text-[#004E89] bg-white border border-[#004E89]/15 rounded px-2.5 py-1.5">
          專責權限：僅可編輯「案件經費登載」功能，其餘頁面為唯讀檢視。
        </div>
        <input id="inputBudgetPass" type="password" onkeyup="if(event.key==='Enter') submitV2Login()" placeholder="輸入經費登載密碼" class="w-full border border-[#1D3557]/20 bg-white rounded px-3 py-1.5 text-sm" />
      </div>
      <div id="panelRoleProgress" class="hidden space-y-3">
        <div class="text-[11px] text-[#004E89] bg-white border border-[#004E89]/15 rounded px-2.5 py-1.5">
          專責權限：可編輯全署「工程進度管考」與月報通報稽催設定，其餘頁面為唯讀檢視。
        </div>
        <input id="inputProgressPass" type="password" onkeyup="if(event.key==='Enter') submitV2Login()" placeholder="輸入工程管考密碼" class="w-full border border-[#1D3557]/20 bg-white rounded px-3 py-1.5 text-sm" />
      </div>
      <div id="panelRoleBranch" class="hidden space-y-2.5">
        <div class="text-[11px] text-[#004E89] bg-white border border-[#004E89]/15 rounded px-2.5 py-1.5">
          分署專責權限：可填報該分署所屬工程期程與進度並簽認，亦可維護生態檢核執行廠商與經費。
        </div>
        <select id="selLoginBranch" class="w-full border border-[#1D3557]/20 rounded px-3 py-1.5 text-sm bg-white text-[#1D3557]">
          <option value="一">第一河川分署</option><option value="二">第二河川分署</option><option value="三">第三河川分署</option>
          <option value="四">第四河川分署</option><option value="五">第五河川分署</option><option value="六">第六河川分署</option>
          <option value="七">第七河川分署</option><option value="八">第八河川分署</option><option value="九">第九河川分署</option>
          <option value="十">第十河川分署</option><option value="水規分署">水利規劃分署</option>
        </select>
        <input id="inputBranchPass" type="password" onkeyup="if(event.key==='Enter') submitV2Login()" placeholder="輸入分署通行碼" class="w-full border border-[#1D3557]/20 bg-white rounded px-3 py-1.5 text-sm" />
      </div>
      <div class="flex justify-end gap-2 mt-4">
        <button type="button" onclick="closeAdminModal()" class="px-3 py-1.5 text-xs bg-white border border-[#1D3557]/20 text-[#1D3557] rounded font-bold">取消</button>
        <button type="button" id="btnSubmitV2Login" onclick="submitV2Login()" class="px-4 py-1.5 text-xs bg-[#ED6D35] text-white rounded font-bold">確認登入</button>
      </div>
    </div>
  </div>`;
    document.body.insertAdjacentHTML("beforeend", adminHtml);
  }

  if (!document.getElementById("modalEdit")) {
    const editHtml = `
  <div id="modalEdit" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
    <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-3 text-xs">
      <h2 class="text-base font-bold text-[#1D3557]">編輯歷年案件</h2>
      <input type="hidden" id="editId" />
      <div class="grid grid-cols-2 gap-3">
        <div><label class="font-bold block mb-1">年度</label><input id="editYear" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
        <div><label class="font-bold block mb-1">分署</label><input id="editBranch" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
        <div><label class="font-bold block mb-1">縣市</label><input id="editCounty" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
        <div><label class="font-bold block mb-1">水系</label><input id="editWater" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
      </div>
      <div><label class="font-bold block mb-1">案件名稱</label><input id="editName" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="font-bold block mb-1">核定經費 (千元)</label><input id="editApproved" type="number" step="0.001" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
        <div><label class="font-bold block mb-1">可支用經費 (千元)</label><input id="editUsable" type="number" step="0.001" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
        <div><label class="font-bold block mb-1">工程編號</label><input id="editCode" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
        <div><label class="font-bold block mb-1">座標點位</label><input id="editCoords" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
      </div>
      <div><label class="font-bold block mb-1">地方關切</label><input id="editConcern" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
      <div><label class="font-bold block mb-1">備註資訊</label><textarea id="editRemark" rows="2" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1"></textarea></div>
      <div class="flex justify-end gap-2 pt-2">
        <button onclick="document.getElementById('modalEdit').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button>
        <button onclick="saveEditedProject()" class="px-4 py-1.5 bg-[#ED6D35] text-white rounded font-bold">儲存</button>
      </div>
    </div>
  </div>`;
    document.body.insertAdjacentHTML("beforeend", editHtml);
  }
})();

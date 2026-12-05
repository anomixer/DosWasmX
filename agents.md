# DOS Wasm X — AI Agents 開發與優化歷程記錄

此文件記錄了 AI Agents 在協助將 Roland MT-32 模擬整合進 `DosWasmX` 專案中的開發、除錯與效能優化歷程。

---

## 🚀 專案目標與背景

本專案旨在將 **Roland MT-32 音效模擬器（Munt/mt32emu 函式庫）** 整合進 Emscripten 移植版的 DOSBox-X 模擬器中，讓使用者能直接在網頁端（WebAssembly）播放高品質的 MT-32 MIDI 遊戲配樂。

---

## 🛠️ 開發與優化歷程

AI Agents 主要參與並解決了以下各階段的挑戰：

### 階段 1：MT-32 核心代碼整合與音訊掛載
- **核心整合**：下載 Munt/mt32emu 完整原始碼，將其置於 `code/src/libs/mt32/`，並加入手寫的 `code/Makefile` 中，採用內建的重新採樣器（`InternalResampler`）以避免對 Emscripten 尚未移植的 `libsoxr`/`libsamplerate` 之相依性。
- **ROM 檔案自動載入**：
  - 修改 `dist/script.js`，在模擬器啟動前自動透過 `fetch` 載入 `MT32_CONTROL.ROM` 與 `MT32_PCM.ROM`，並透過 Emscripten 的 `FS.writeFile` 寫入虛擬檔案系統（VFS）的根目錄 `/` 下。
  - 調整 `dist/dosbox-x-for-web.conf` 檔案，設定 `mididevice=mt32` 以及 `mt32.romdir=.`，確保 DOSBox-X 能正確抓取並初始化 Munt 模擬。

---

### 階段 2：解決 Runtime `unreachable` 崩潰與連結問題
這是移植過程中遇到的最大技術瓶頸，其成因與修復如下：

#### 1. JavaScript Exceptions 與 Asyncify 衝突（Runtime 崩潰）
- **現象**：若在 Makefile 中使用傳統 JavaScript 例外處理 `-fexceptions`，當網頁執行 DOS 指令（例如自動執行的 `XCOPY`）時，網頁會拋出 `Uncaught RuntimeError: unreachable` 並卡死。
- **成因**：DOSBox-X 中許多 CPU 回圈與 Page Fault 處理均高度依賴 C++ 例外機制。在 JS-based 例外模式下，Emscripten 的 try-catch 包裝函式在與 `ASYNCIFY`（用於實作 JS 睡眠暫停與喚醒）的 stack unwind/rewind 交互時，會使執行緒狀態混亂，導致恢復執行時走入 unreachable 分支。
- **解決方案**：必須強制使用 WebAssembly 原生異常處理選項 `-fwasm-exceptions`。

#### 2. Wasm Exceptions 與 Asyncify 在 wasm-opt 中的相容性錯誤（連結失敗）
- **現象**：啟用 `-fwasm-exceptions` 進行連結時，`emsdk` 中的 `wasm-opt` 會報出 fatal error：`__asyncify_get_call_index does not exist`。這是 Binaryen 對原生 Exception 與 Asyncify 同時啟用時的已知 bug。
- **解決方案**：
  - 原作者在 `code/` 下提供了一個特製的 Linux 版本 `wasm-opt`。由於 Windows 宿主機無法直接執行此 ELF 二進位檔，我們轉為使用 **WSL (Windows Subsystem for Linux - Ubuntu)** 環境，並安裝 `emsdk 3.1.49`。
  - 將專案特製的 `wasm-opt` 替換至 WSL 的 emsdk 中。

#### 3. 新版 `emcc` 連結選項與特製版 Binaryen 參數不相容（連結失敗）
- **現象**：新版 `emcc` 連結器在調用 `wasm-opt` 和 `wasm-metadce` 時，會自動附加 `--enable-bulk-memory-opt` 與 `--enable-call-indirect-overlong` 參數。但特製版 Binaryen 的版本較舊，不認識這些參數，導致連結中斷。
- **解決方案**：
  - 我們在 WSL 的 `emsdk/upstream/bin/` 目錄中，為 `wasm-opt` 與 `wasm-metadce` 編寫了 **參數過濾 Wrapper 腳本**。
  - Wrapper 會攔截所有命令列引數，過濾掉上述兩個不支持的參數，再將剩下的參數轉交給真正的特製 Binaryen 二進位檔執行。
  - 這完美解決了不相容問題，在 WASMExceptions + Asyncify 的組合下成功完成了極致的二進位優化！

---

### 階段 3：MT-32 音訊品質與效能優化
在首次編譯成功後，發現 MT-32 聲音播放有卡頓、部分遊戲有「粒子感」爆音等問題，我們進行了以下優化：

#### 1. 釋放 CPU 效能（移除 `-Oz`）
- **現象**：在 `Zeliard` 播放音樂到中途會嚴重卡頓數秒，且 `Indianapolis 500` 執行不夠順暢。
- **成因**：Makefile 原先同時設置了 `-O3` 與 `-Oz`。`-Oz` 會為了極限壓縮 binary 大小而停用大量效能優化（如 Inline、Loop Unrolling 等）。然而，Munt 音訊合成是非常消耗 CPU 的密集運算，這導致執行效率低落，運算速度跟不上音訊播放速度。
- **解決方案**：移除 Makefile 中所有的 `-Oz` 旗標，僅保留 `-O3` 進行全速優化編譯，大幅提升運算速度，消除卡頓。

#### 2. 增大前端音訊緩衝區大小（解決粒子感爆音與前台卡頓）
- **現象**：`Budokan` 等遊戲播放時帶有劈啪的「粒子感」爆音，且像 `Indianapolis 500` 等高度消耗 CPU 的遊戲在前台執行時可能偶有卡頓。
- **成因**：前端 `AUDIOBUFFSIZE` 原先設定為 `1024`（約 21ms 的播放延遲時間）。當非同步 WebAssembly 遇到微小執行緒負載波動時，極易發生緩衝區耗盡（underrun），音訊突然中斷歸零，導致連續波形被切斷而產生粒子爆音。
- **解決方案**：將 `AUDIOBUFFSIZE` 增加到 `4096`（約 85ms 的播放延遲時間，人耳幾乎無法察覺），為 Web Audio API 提供四倍的緩衝時間，順利消除了前台卡頓與爆音問題。

#### 3. CPU Timing 平衡調度優化（強制 Yield）
- **現象**：在高 CPU 週期或 `cpu:max` 模式下，模擬器長時間狂奔霸佔主執行緒，導致 Web Audio 播送執行緒無暇執行（音訊緩衝區斷炊），進而造成 Adlib 與 MT-32 聲音斷續卡頓。
- **解決方案**：在 `increaseticks()` 中引入時間差判定，若距離上一次 sleep 過去超過 10 毫秒，即強制執行一次 `asyncify_sleep(1, true)` 釋放執行緒，讓出控制權給瀏覽器事件循環，徹底防範音訊斷炊。

---

### 階段 4：解決 CPU Timing 優化引起的 C++ 指令執行 Asyncify 崩潰（Runtime 崩潰與黑屏凍結）
- **現象**：
  1. 當使用者執行 `imgmount` 或 `xcopy` 等 DOS 內建指令時，若在執行中途觸發 10ms 強制 Yield 睡眠，會因為 stack 包含未儀裝的 C++ 函式（如 `MountFat`、`DOS_FindFirst` 等）而導致 `unreachable` 或 `null function` 崩潰。
  2. 若強制將睡眠限制在最外層 `normal_loop_recursion == 1`，則會導致 DOS 殼層在等待鍵盤輸入（此時執行處於 nested `Normal_Loop` 且 `recursion == 2`）時，睡眠被永久繞過，進而使 CPU 陷入死循環、瀏覽器主執行緒卡死，網頁呈現一片漆黑。
- **解決方案**：
  - 放棄依賴容易受 Asyncify stack 影響的 RAII 遞迴深度計數器。
  - 引入全域開關 `asyncify_suspend_disabled`。
  - 在 [programs.cpp](file:///c:/dev/DosWasmX/code/src/misc/programs.cpp#L145-L174) 的 `PROGRAMS_Handler` 中，在程式執行入口將該開關設為 `true`，並於執行結束（含 catch 異常）時還原為原值。
  - 在 `increaseticks()` 與 `Normal_Loop()` 中，只要 `asyncify_suspend_disabled` 為 `true` 就不允許執行 `asyncify_sleep`。
  - 這既能保證在執行內建命令（如 `imgmount`、`xcopy`）等不安全呼叫棧時完全不睡眠，又能保證在 DOS 殼層等待輸入、或普通遊戲執行時允許正常睡眠，完美兼顧了高穩定性、畫面流暢渲染與音訊調度效能！

---

### 階段 5：解決 Firefox 瀏覽器音訊 Autoplay 限制
- **現象**：在 Firefox 或部分瀏覽器中，載入模擬器後完全沒有聲音。
- **成因**：瀏覽器的 Autoplay 安全政策規定，若 `AudioContext` 建立時不處於直接的使用者互動事件 callstack 內，會預設進入 `"suspended"`（暫停）狀態。由於專案在 `FileReader.onload` 非同步回呼後才啟動音訊初始化，因此會被 Firefox 判定為非主動互動而直接禁音。
- **解決方案**：
  - 在 `initAudio()` 中，為 `document` 註冊全域的 `click` 與 `keydown` 事件監聽器。
  - 當使用者點擊網頁或按鍵時，若檢查到 `audioContext.state === 'suspended'`，則主動調用 `audioContext.resume()` 以啟用音訊。
  - 此機制成功繞過瀏覽器限制，使 Firefox 也能流暢播放 MT-32 音效。

---

### 階段 6：配置 GitHub Actions 自動部署流程
- **目標**：為了讓專案能夠快速發佈，配置了 GitHub Actions 自動將 `./dist` 目錄部署至 GitHub Pages 的靜態服務中。
- **解決方案**：
  - 在 `.github/workflows/deploy.yml` 寫入自動部署腳本，並在部署步驟前加入從 archive.org 自動下載 Roland MT-32 ROM 檔案並解壓縮至 `./dist` 的指令（以避免在 Git 倉庫中直接存放有版權爭議的 ROM 檔），每當 `git push` 到 `master` 分支時即會自動觸發部署。
  - 提醒使用者手動於 GitHub 倉庫的 `Settings -> Pages -> Build and deployment -> Source` 改選為 `GitHub Actions` 即可正常運作。
  - 同步更新本地 `run.bat`：若偵測到 `dist/` 目錄下缺少 ROM 檔，會自動從 archive.org 下載並解壓縮，確保本地開發與線上部署均可無縫使用 MT-32。

---

### 階段 7：MT-32 LCD 訊息即時顯示
- **目標**：在網頁標題列右側新增「MT-32 LCD Messages: xxxxxxxxx」即時顯示區塊，讓使用者能看見遊戲透過 MIDI SysEx 傳送給 MT-32 的 LCD 訊息（例如歌曲標題或音色名稱）。
- **C++ 端實作**：
  - 在 [midi_mt32.h](file:///c:/dev/DosWasmX/code/src/gui/midi_mt32.h) 中以 `extern "C"` 區塊定義全域字元陣列 `neil_mt32_lcd_message[128]`，並在 Munt 的 `showLCDMessage()` 回呼中以 `strncpy` 將訊息寫入；於 `Close()` 時清空以避免殘留顯示。
  - 在 [sdlmain.cpp](file:///c:/dev/DosWasmX/code/src/gui/sdlmain.cpp) 中以 `extern char neil_mt32_lcd_message[128]` 宣告並實作 `EMSCRIPTEN_KEEPALIVE const char* neil_get_mt32_lcd_message()`，回傳字串指針供 JavaScript 端輪詢。
  - 在 [Makefile](file:///c:/dev/DosWasmX/code/Makefile) 的 `EXPORTED_FUNCTIONS` 中加入 `'_neil_get_mt32_lcd_message'`。
- **前端實作**：
  - 在 [index.html](file:///c:/dev/DosWasmX/dist/index.html) 的 `<h1>` 標題旁新增 `#mt32-lcd` 容器與 `#mt32-lcd-text` 文字元素，以螢光綠（`#00ffcc`）monospace 字型搭配深色背景展示，預設隱藏。
  - 在 [script.js](file:///c:/dev/DosWasmX/dist/script.js) 中透過 `Module.cwrap` 綁定 `neil_get_mt32_lcd_message`，並在 `configureEmulator()` 後啟動 200ms 輪詢的 `setInterval`，有訊息時顯示 LCD 區塊，空白時隱藏。
- **編譯**：於 WSL 中執行 `make clean && make -j$(nproc)` 完整重新編譯，確保符號表一致，避免增量編譯導致的 function table 偏移問題。

---

### 階段 8：修復 `cwrap` 參數列表錯誤導致的 `function signature mismatch` 崩潰
- **現象**：在加入 MT-32 LCD 功能並重新編譯後，每次啟動模擬器都立即崩潰，出現 `RuntimeError: function signature mismatch at dynCall_viiiii`，定位在 `callMain()` 之後。
- **成因**：`dist/script.js` 中 `neil_send_dos_controls` 的 `Module.cwrap` 宣告：
  ```js
  // 錯誤：7 個參數
  ['string', 'string', 'string', 'array', 'number', 'string', 'string']
  ```
  但 C++ 函式實際只有 **5 個參數**：`controls, axis0, axis1, keyArray, keyLength`。多出的兩個 `'string'` 使 Emscripten 在呼叫時向 stack 推入額外的字串指針，導致 WASM 函式表的簽名比對失敗。  
  此 bug 源於先前某次手動編輯 `script.js` 時不慎多加了兩個型別。
- **解決方案**：將 `cwrap` 的參數列表修正為：
  ```js
  // 正確：5 個參數
  ['string', 'string', 'string', 'array', 'number']
  ```
- **教訓**：`cwrap` 的參數型別列表必須與 C/C++ 函式簽名**完全一致**。任何多餘或缺少的型別都會導致 WASM indirect call table 的簽名校驗失敗，產生難以追蹤的 `function signature mismatch` 崩潰，且錯誤堆疊無法直接指出是哪個函式出錯。在修改 `cwrap` 綁定時，務必對照 C++ 原始碼確認參數數量。

---

### 階段 9：修復「Privateer 片頭動畫中 `unreachable` 崩潰」（Asyncify 白名單）

#### 現象
- `WCPRIV.iso`（Wing Commander: Privateer CD）安裝完成後執行 `PRIV`，片頭動畫播到約 **36 秒**時崩潰：`Uncaught RuntimeError: unreachable`。
- 崩潰報告的關鍵行：`Asyncify.state: 2 (REWIND)`；堆疊末端是
  `Normal_Loop` ← `DOSBOX_RunMachine` ← `CALLBACK_RunRealInt` ← `DOS_Shell::Execute` ← … ← `SHELL_Run` ← `BIOS::cb_bios_boot__func` ← `Normal_Loop`。

#### 診斷（可重現）
1. **Playwright 重現**：persistent profile 先跑一次安裝並 `myApp.saveDrive()`，之後每次只「Start Computer → `imgmount d WCPRIV.iso -t iso` → `c:` → `cd \privater` → `priv`」，約 1 分鐘即可重現。
2. **wasm 反組譯**：`global 0` = `__stack_pointer`，`global 1` = `__asyncify_state`，`global 2` = asyncify data 指標。trap 落在 `Normal_Loop()` 函式尾端：
   ```wat
   global.get 1 ; i32.eqz ; if
     local.get 4 ; i32.const 32 ; i32.add ; global.set 0   ;; 還原 sp
     local.get 0 ; return
   end
   unreachable         ;; state != 0 時走到這裡
   ```
   這是 Asyncify 產生的 epilogue：**rewind 還沒回到 suspend 點就到了函式結尾**。
3. **執行期計數**（攔截 `_asyncify_start/stop_unwind/rewind`）：`start_rewind` 比 `stop_rewind` **恰好多 1**；asyncify 資料棧峰值僅 776 / 4096 bytes → **不是溢位**。
4. **比對 frame 內容**：正常 suspend 的 chain 固定 532 bytes；崩潰那次是 812 bytes，**多出 280 bytes**，正好等於
   `DOS_Shell::Run(96) + ParseLine(56) + DoCommand(40) + Execute(32) + CALLBACK_RunRealInt(8) + Normal_Loop(48)` —— 也就是多了一整層「shell 執行 → 巢狀 CPU 迴圈」。緩衝區尾端完全相同，差異插入在中間，證明 **unwind 記下的呼叫鏈與 rewind 回放的呼叫鏈不一致**。

#### 曾被證偽的假設（不要再走回頭路）
- ❌ 「suspend 落在 C++ `try` 內」：把 `Normal_Loop()` 的 `try/catch` 全刪掉，**崩得更快**（1 秒）。
- ❌ 「暫停迴圈的 `emscripten_sleep(100)` 被全域 `togglePauseRequested` 包住」：拿掉後仍崩，只是時間從 2 秒變成 98 秒。
- ❌ 「只讓最外層 `Normal_Loop` 讓出」：用 flag / 深度計數包住 `CALLBACK_RunReal*` 與 `paging.cpp` 的重入點——flag 會被其他 callback 分派重置；計數在例外路徑不平衡，反而讓主執行緒卡死。
- ❌ 「JS 在 suspend 期間呼叫 wasm（MT-32 LCD 每 200ms 輪詢）造成重入」：關掉輪詢後照樣崩。

#### 真正根因
`code/Makefile` 原本帶
```
-sASYNCIFY_WHITELIST=@asyncify.txt
```
`asyncify.txt` 是手工維護的 about-list（約 178 個函式）。**Asyncify 只對清單內的函式插樁**；Privateer 的路徑會進入清單未涵蓋／匹配不到的 frame（如 `DOS_Shell::Execute → CALLBACK_RunRealInt → DOSBOX_RunMachine → Normal_Loop` 的巢狀組合）。於是 unwind 記錄的 frame 數量隨執行路徑變化，rewind 的 call index 對不上目前堆疊 → binaryen 的 `unreachable` 被觸發，`Asyncify.state` 卡在 2。

#### 修補（唯一必要的一行）
- **`code/Makefile`：移除 `-sASYNCIFY_WHITELIST=@asyncify.txt`**，讓 Binaryen 對完整可達呼叫圖插樁。代價：`main.wasm` 由 13.1 MB 增到 16.3 MB。
- **`code/Makefile`：最終連結由 `emcc` 改為 `em++`**。Emscripten 6.x 的 `emcc` 不再為這種混合 C/C++ 專案自動連結 libc++（`operator new` 等 undefined symbol）；`em++` 在 WSL 也同樣可用。
- **C++ 原始碼全部維持 git HEAD**（先前那些 `dosbox.cpp` / `shell.cpp` / `callback.cpp` 的推測性修改已全部還原，不要再套用）。

#### 驗證
在 Windows `C://dev//emsdk`（Emscripten 6.0.13）執行 `make clean && make -j8`，以 `.workbuddy-ai/tmp/run4.js` 連跑 **4 次 × 140 秒**：全部 `NO CRASH`，結尾畫面是 Privateer 主選單（片頭動畫正常播完）。

**完整路徑驗證（使用者實際情境）**：`.workbuddy-ai/tmp/wcdrive.js`（交互式 driver + persistent profile）跑完整流程：installer 選 **General MIDI** → `Install Complete!` → `saveDrive()` → `priv` → intro 播到主選單 → 按 `n`（KBD_n=35）選 NEW → 輸入 name/callsign → Launch → 進遊戲駕駛艙。全程每個檢查點 `Asyncify.state == 0`、`__crashLog` 無 unreachable、遊戲內再跑 150 秒畫面持續更新無凍結。MT-32 確認有出聲：`mididevice=mt32`、ROM 已寫入 FS、`_neilGetAudioWritePosition` 持續增加；GM 模式不送 MT-32 LCD sysex，LCD 文字空是正常，不是沒音樂。也就是說使用者回報的「選 General MIDI、intro 播一半當機」在移除白名單後已消失。

測試用 `.workbuddy-ai/tmp/run4.js`；需要 frame 層級資料時可先用 `.workbuddy-ai/tmp/patchjs.py` 對 `dist/main.js` 注入 `Module.__aw` / `Module.__Asyncify` / `Module.__impCalls` 診斷（**重新 make 會覆蓋，正式產物不含這些**）。

#### 鐵則（未來改動必守）
- **絕對不要再手動維護 Asyncify 白名單**。`asyncify.txt` 保留在 repo 裡僅供參考，不得加回 `-sASYNCIFY_WHITELIST`。
- 新增 `emscripten_sleep()` / `asyncify_sleep()` 前，確認它外層的 cond 是 Asyncify 會保存的狀態（區域變數），不是全域旗標或計數器。
- 切換工具鏈／EH 模型（native wasm EH ↔ legacy EH）時必須 `make clean`，混用舊 `.o` 會出現 `_Unwind_CallPersonality` undefined。
- `dist/main.wasm` 必須比 `code/src/*.cpp`、`code/Makefile` 新，否則修改等於沒做。

---

## 階段 10：MT-32 遊戲目錄（前端功能，未更動核心）

需求：讓使用者從目錄點一款遊戲就直接帶入 DOS Wasm X 玩，並標示 MT-32 支援類型。

#### 資料來源與分類
- 權威清單：**VOGONS Wiki「List of MT-32-compatible computer games」**（維基百科 Roland MT-32 條目的外部連結）。抓原始 HTML 後解析 IBM PC compatibles 表格，得到 **703 列 / 511 款有 MT-32 家族支援標記**的遊戲。
- 欄位：`im`（Intelligent Mode）、`cs`（CM-Series）、`nm`（MT-32 New）、`no`（MT-32 Old），另外保留原始 notes。
- **WCPRIV 不在原生清單內**：它走 General MIDI 音軌，經 `mididevice=mt32` 由 MT-32 合成播放。故目錄另有 `cat: 'gm'` 分類，並把 WCPRIV 列為精選。
- 產生器：`.workbuddy-ai/tmp/gen_mt32_js.py`（讀 `parse_mt32.py` 輸出的 JSON）→ `dist/mt32-games.js`（511 + 1 = 512 款，含 33 款精選中繼資料）。**重新產生用產生器，不要手改資料檔。**

#### 實作（最小改動，`script.js` 一行都沒動）
- `dist/mt32-catalog.js`：overlay 渲染、搜尋、分類/排序、分頁（每次 60 款）、「本地資源匯入」。
- `dist/index.html`：啟動頁新增 `MT-32 Games` 按鈕、選中遊戲提示 banner、catalog overlay markup，並載入上面兩個新 JS。
- **點擊即匯入的關鍵**：在真實 click handler 內呼叫既有 `myApp.uploadBrowse()`，因此瀏覽器仍允許檔案選擇器開啟；之後沿用既有 `uploadRom → LoadEmulator → autoexec` 流程。若遊戲日後有合法托管 URL，可擴充為直接呼叫 `loadRom()`，但目前刻意留空，不散佈遊戲影像。
- 授權界線：目錄只放遊戲資訊與 MobyGames 搜尋連結，**不含遊戲影像、ROM 或盜版下載連結**；頁面明確提示自備合法檔案。

#### 驗證
- `.workbuddy-ai/tmp/test-catalog.js`（file:// 只測 UI）：512 款載入、搜尋 privateer 命中 1 款、點選後 banner 出現且 `#file-upload` 被 click 一次。
- `.workbuddy-ai/tmp/test-catalog-e2e.js`（http://127.0.0.1:8100）：catalog → Privateer → 上傳 `WCPRIV.iso` → 模擬器自動啟動，到 `D:\>`，`Asyncify.state=0`、`lblError` 空、無 crash。測完已關閉測試伺服器。
- 注意：上傳 ISO 後**不需要再按 Start Computer**（`beforeEmulatorStarted` 已自動變 false）；目錄提示文字仍寫「按 Start Computer」是相容舊流程的安全說明。

#### 後續強化（同日）
- **EN/中 切換**：overlay 右上角與啟動頁各有切換鈕，`localStorage['mt32catalog.lang']` 記憶選擇。所有 UI 字串集中在 `mt32-catalog.js` 的 `I18N`，`data-i18n` / `data-i18n-placeholder` 靜態元素由 `applyLang()` 更新；類型標籤另有 `GENRE_EN` 對照。
- **玩家視角簡介**：從 Wikipedia MediaWiki 批次 API 抓 512 款 intro（`fetch_all_descs2.py`，東方 slow + resume + 429 backoff），產生 `dist/mt32-descs.js`。覆蓋：英文 357 / 中文 102；33 款精選由 `fix_featured_descs.py` 全數補上中文簡介並修正抓錯條目（例如 Wing Commander 誤抓空軍軍銜、KQ6 誤抓 KQ5）。VOGONS 的硬體技術備註改收進 `<details>`，不再是卡片主描述。
- **網路資源匯入外部來源**：來源是 `C:\dev\chinese-dos-games-web` 的 `static/games/games.json`（1898 款，唯一實際下載源 `dos-bin.zczc.cz`），前端走 `https://cdg-stream-proxy.johantw.workers.dev/stream/<id>.zip?v=<sha前8>`。**CORS 實測正常（`Access-Control-Allow-Origin: *`），不需要 corsfix。**
  - `gen_sources.py` 第一版用中文別名表對應 **23 款**（國王密使 1/4/5/6、猴島 2、波斯王子 1/2、沙丘 2、銀河飛將 1/2/訓練營、印第安那瓊斯、警察故事 3、B-17、紅色男爵、太平洋王牌、SimCity 2000、X-Wing、Ultima VI/VII、Might & Magic III/IV/V）→ `dist/mt32-sources.js`。`name.en` 只有 42/1898，所以靠中文別名比對。（後來擴到 137 款，見下方「外部來源擴充」）
  - `playRemote()` **不能碰 `#romselect`**（未登入時 rivets 已移除）。做法是重現 `loadRom()` 的步驟：`app.Run()` → 設 ASCII `rom_name`（`g.id + '.zip'`，避免中文檔名被 `sanitizeName()` 變成隨機數字目錄）→ `extractBaseName()` → 把外部庫的 `executable` 寫進 `configuration.startupScript` → `app.load_file(url)`。
  - 實測：波斯王子由網路資源匯入後直接出現 Jordan Mechner 標題畫面，`Asyncify.state=0`、無錯誤。
  - 授權：外部遊戲影像不由 DOS Wasm X 散佈，頁面與 agents.md 均註明尊重原作者。
- **主畫面全面中文化**：`add_main_i18n2.py` 掃過 `dist/index.html` 全部可見文字（按鈕、提示、拖放區、CPU 選項、Advanced 下拉、Settings/Import/Export/Login Modal、crash 面板、mobile 按鈕），共 110 個 key 加 `data-i18n` / `data-i18n-placeholder`，翻譯集中在 `dist/mt32-i18n.js`（`gen_main_i18n2.py` 從原始英文自動產生 EN 值 + 手寫 ZH 值）。`mt32-catalog.js` 用 `Object.assign(EXTRA_I18N, CATALOG_I18N)` 合併，`applyLang()` 一次更新全部。
  - **坑 1**：`importWarn` 原文塊內含 `rv-hide` / `rv-if` 子元素，`innerHTML` 翻譯會毀掉 rivets 綁定 → 拆成三個 `<span data-i18n>`，外層 rv-* 保留。
  - **坑 2**：啟動頁的語言鈕在 `rv-if="data.beforeEmulatorStarted"` 裡，進模擬器後被移除就切不回英文 → 另加 fixed 右上角 `#mt32LangFloat`（`.lang-toggle`，z-index 4000），任何狀態都能切；最終只保留右上角固定鈕（`.lang-toggle` 唯一一個），主頁按鈕列與目錄左上角重複的都已移除；關閉鈕 `margin-right:72px` 讓開，實測兩者不重疊。`test-lang-buttons.js` 驗證 TOGGLE_COUNT=1、OVERLAP=false。
  - **坑 3**：`CPU: { data.cpu }` 含 rivets 文字綁定，改成 `CPU<span data-i18n="cpuSep">: </span>{ data.cpu }`，只翻分隔符號，`{ data.cpu }` 保留。實測改 `rivetsData.cpu='max'` 後標籤仍更新。
  - **坑 4**：`saveHint` 的 `data-i18n` 最初被加在 `<br>`（void element）上，`applyLang()` 用 `innerHTML` 改不到後面的兄弟文字節點 → 底部提示永遠英文（使用者截圖回饋）。正解：把標記移到包住整段文字的 `<span>`，前導 `<br>` 留在外面，外層 `rv-if` 保留。`test-save-hint.js` 驗證 ZH/EN/ZH 三輪皆正確。全域檢查已無 `data-i18n` 掛在 void element 上。
  - 驗證：`test-main-i18n.js`（啟動前）、`test-main-i18n2.js`（啟動後 + Modal + 下拉）雙語來回皆通過。
- **匯入按鈕文案與順序**：「一鍵匯入」→「網路資源匯入」、「選擇檔案並載入」→「本地資源匯入」（EN 同步為 `Online source import` / `Local file import`）；`subtitle`、`sourceNote2` 的舊詞也一起換，HTML 初始靜態文字與 i18n 字典都要改。卡片按鈕統一「本地 → 網路 → 資訊」由左到右，容器用 `gap:8px` 靠左對齊（不再用 `justify-content-between`），避免有無外部來源時本地鈕位置跳動。
- **英文模式殘留中文**：`g.tip` 在 `mt32-games.js` 是寫死中文（33 款精選），新增 `TIPS_EN`（按 game id 對照）與 `tipOf(g)`，卡片與 selected banner 共用；tip 標籤冒號隨語系切全形/半形。遠端按鈕 tooltip 改用英文遊戲名而非 `src.name`（中文檔名）。`test-tip-i18n.js` / `test-button-order.js` 雙語驗證 EN 卡片 `chineseInCard=false`。
- **字級可讀性**：卡片 badge（Native MT-32 / Intelligent / Featured 等）Bootstrap 預設只有 75%（約 10px），改為 `font-size:12px;padding:4px 8px;font-weight:600`；分類與排序下拉加 `font-size:15px`。`test-badge-size.js` 實測 badge 12px、下拉 15px。
- **語言鈕被捲軸裁切**：`#mt32LangFloat` 原本 `right:12px`，Windows 傳統捲軸會蓋住右側 → 改 `right:36px`（遠離捲軸 15–17px 仍安全）。`test-lang-scrollbar.js` 實測 float 右緣 1052、關閉鈕右緣 988、無裁切無重疊。
- **GitHub logo 移到右上角**：從 `<h1 id="header">` 移到 fixed 定位（`top:9px;right:116px;z-index:4000`，id `githubFloat`），落在主題鈕右邊、EN 左邊；目錄關閉鈕 `margin-right` 最終 156px 讓位。`test-github-pos.js` 實測 github/theme/EN/close 皆不重疊，標題列已無 logo。
  - **坑**：原圖黑色，反色規則本來是 `.darkMode #header img { filter:invert(1); }`（亮色原圖、暗色反白）。剛移出 header 時失去規則，我誤加 inline `filter:invert(1)` 導致亮色主題白底白圖看不見（使用者截圖回饋）。正解：把 CSS 選擇器改成 `#header img, #githubFloat img`，logo 本身不加 inline filter，比照原本邏輯由 `.darkMode` 自動切。`test-github-theme.js` 實測 LIGHT filter=none / DARK filter=invert(1)，兩主題截圖皆清楚。
- **右上角主題切換鈕**：GitHub logo 左邊新增 `#themeFloat`（fixed `top:8px;right:80px`），直接呼叫現成 `myApp.btnDarkMode()`，`script.js` 一行沒改。圖示 ☀（暗色時顯示，點了變亮）/ ☾（亮色時顯示）用 CSS `body:not(.darkMode) #themeFloat .theme-sun` 與 `body.darkMode #themeFloat .theme-moon` 自動切。關閉鈕 `margin-right` 再從 116 → 156px 讓位。
  - **坑**：這兩條規則最初誤放在 `.darkMode { ... }` 巢狀區塊**內**，變成 `.darkMode body.darkMode ...` 永遠不命中（兩個圖示同時顯示）。必須放在 `.darkMode {}` 外面（第 82 行後）。`test-theme-toggle.js` 實測 INIT dark=true sun-only → click 亮 moon-only → click 暗 sun-only，四個右上角元素（theme/github/EN/close）皆不重疊。
  - 最終排列（使用者要求）：GitHub logo（`right:116px`）→ 主題鈕（`right:80px`）→ EN（`right:36px`），關閉鈕 `margin-right:156px` 在最左讓位。只對調兩個 fixed 元素的 right 值即可，其餘邏輯不變。
- **初始語言照瀏覽器**：`dist/mt32-catalog.js` 的 `detectLang()` 順序 — ① `localStorage['mt32catalog.lang']` 有記過就用（zh/en），② 否則看 `navigator.languages[0]` / `navigator.language`，`zh*` 開頭 → 中文，③ 其他語言或 navigator 拿不到 → 英文（使用者明確指定 fallback 英文，不再是原本的寫死 zh）。`test-lang-detect.js` 驗證 zh-TW/zh-CN→中文、en/fr/ja→英文、記憶優先、no-navigator→英文，8 情境全對。
- **目錄跟著主題切換**：原本 catalog overlay 與卡片全部寫死暗色（`#0d1117`/`#161b22`/`#e6edf3`），切亮色主題時目錄仍是暗的（使用者發現）。解法：在 `index.html` 的 `<style>` 定義 `--cat-*` CSS 變數兩組（`:root` 亮色 / `body.darkMode` 暗色：bg/fg/card-bg/card-border/muted/faint/title/link/tip/alert-bg），把 HTML 與 `mt32-catalog.js` 卡片渲染的寫死顏色全換成 `var(--cat-*)`。這樣跟 `btnDarkMode()` 的 class 切換連動，`script.js` 不用改。關閉鈕最終改成 `btn btn-cat-close`（class 設 `color:var(--cat-fg)`、`background:transparent`、`border:1px solid var(--cat-card-border)`）。`test-catalog-theme.js` 實測 DARK/LIGHT/DARK2 三輪 all bg/fg/card/title/alert/count 皆正確，截圖亮色清楚可讀。
  - **坑**：只加 inline `color/border` 不夠 — Bootstrap `.btn` 預設 `background:#f0f0f0`，暗色下變「白底白字」（使用者截圖回饋，我第一次驗證只查 color/border 沒查 background 才漏掉）。正解：改用 `btn-cat-close` class，CSS 明確設 `background:transparent` 並涵蓋 `:hover/:focus/:active`，避免 Bootstrap 狀態樣式覆蓋。實測兩主題 bg 皆 `rgba(0,0,0,0)`。
- **可匯入遊戲的 MT-32 設定指引**：使用者指出網路資源匯入的遊戲多數音效設定是 SoundBlaster/AdLib 而非 MT-32，討論後採「分層提示 + 少量自動」而非全自動跑 setup（原因：外部庫 1898 款僅 3 款有 setup 執行檔、這 23 款全無；且多數問題是版本/patch/硬體型號，非設定）。
  - `dist/mt32-hints.js`（`window.MT32_HINTS`）：23 款逐一分級 `ok`（4 款，可直接玩）/ `manual`（6 款，需特定版本或 patch）/ `limited`（13 款，New 或 Old MT-32 有已知失真），中英玩家提示各一，`args` 欄位只給兩款命令列可切換的（Monkey Island 2、Indy Atlantis → `r`）。
  - `mt32-catalog.js` 的 `hintHtml(g)`：只在有外部來源的卡片顯示，放在 `<details>` 外（玩家一進來就看到），左側 3px 色條 + 色碼標籤（綠 `#3fb950` / 黃 `#d29922` / 紅 `#f85149`）。
  - `playRemote()` 自動把 `args` 接在執行檔後（`monkey2 r`、`atlantis r`），寫進 `startupScript`；其餘 21 款不自動改設定，只給提示。
  - 選檔 banner 也附上同一段提示。`test-mt32-hints.js` 驗證三級色碼、中英雙語、提示在 details 外、只有兩款有 args。
  - 按鈕圖示：本地匯入用資料夾 SVG（`ICON_FOLDER`）、網路匯入用地球 SVG（`ICON_GLOBE`，circle + 經緯 ellipse + 赤道線），皆 `fill/stroke:currentColor` 隨按鈕文字色走，深淺主題都正確；取代原本的 ▶ / ⇩ 字元。
  - **坑**：三顆按鈕（本地／網路／資訊）在窄卡片會超出邊界（使用者截圖：Indiana Jones 的 Info 被擠到卡片外）。容器原本 `d-flex ... gap:8px` 不換行 → 加 `flex-wrap`，寬度不足時整顆按鈕換行。多寬度實測（1440/1088/900/760）`overflowing` 皆 0。
- **排序欄補 Z→A 與 Year (Oldest)**（使用者要求）：`#mt32Sort` 從 3 個選項變 5 個 —— `featured` / `title`（A-Z）/ `titleDesc`（Z-A）/ `year`（新→舊）/ `yearAsc`（舊→新），`filtered()` 各加一條分支。
  - **關鍵坑：年份資料只有 33/512**（`mt32-games.js` 的 `y` 欄位，479 款是 `undefined`）。原本 `(a.y||0)-(b.y||0)` 會把沒年份的當成 0，排序「舊→新」時 479 款無年份的全部擠到最前面、看起來像壞掉。
  - 正解：無年份一律視為 `Infinity`，且**兩個方向都排到最後** —— 先判 `ya===yb` 走名稱 tie-break，再判 `ya===Infinity` return 1、`yb===Infinity` return -1，最後才 `(ya-yb)*dir`。若直接把 `Infinity` 丟進 `*dir`，`dir=-1` 會讓無年份的跑到最前面。
  - 驗證（`test-sort-stores.js`）：`titleDesc` 首筆 `Zool`、`yearAsc` 首筆 King's Quest IV（1988）、`year` 首筆 3D Lemmings（1995），中英選項標籤皆 5 個、`pageerror` 0。
- **GOG / Steam 簡介評估（使用者提議）**：API 可抓（`https://catalog.gog.com/v1/catalog?query=like:<title>` 找 id → `https://api.gog.com/products/<id>?expand=description` 拿 HTML 描述；Steam `storesearch` + `appdetails?l=schinese` 拿中文）。但**不適合自動帶入**：GOG 以《Prince of Persia》為例商品名是 DOS 原版、desc 卻是 2008 remake 的 Elika 劇情；60 款缺 Wikipedia 條目的遊戲做嚴格同名比對只命中 2 款。改為在每張卡片附上 **GOG / Steam 搜尋連結**（`https://www.gog.com/en/games?query=...`、`https://store.steampowered.com/search/?term=...`，均已實測 200），讓玩家自行看商店介紹與截圖；簡介仍以 Wikipedia + 精選手寫中文為主。
  - **後來整條拿掉（使用者：「Store info: GOG · Steam 拿掉好了，幾乎都很難 search 到」）**：搜尋連結命中率太低 —— 老 DOS 遊戲在 GOG 常常只有重製版或根本沒上架，按了只會看到一堆無關結果，比沒有連結更差。`card()` 的那段 `<div>` 連同 `stores` 這個 i18n key 一起刪（中英各一），`#mt32Grid` 內 `a[href*=gog.com]` / `a[href*=steampowered]` 實測皆 0。頁首的 `legal` 說明仍保留「正版可在 GOG 等平台購買」，因為那是敘述不是連結。卡片底部現在只剩「本地 → 網路 → 資訊」三顆按鈕。

  - **第二輪去推估**（使用者：「能不推估就盡量別」）：59 款 estimated → **12 款**。
    - **最有效來源**：`old-games.com/search/?s=<title>`（表單參數是 `s` 不是 `q`），結果列直接帶 `<em class="gen">1993</em>`，59 款查下來 **23 款精確命中 + 14 款人工審過的近似命中**（例如 `Gold of the Aztecs` → `The Gold of the Aztecs`、`Chess Maniac 5 Billion and One` → `National Lampoon's...`、`Origin FX` → `Origin FX Screensaver`）。
    - 其他補充：`de.wikipedia` 查到 `Die Fugger II` 其實是 **1996**（不是推估的 1994）；`abware.net` 的字母索引補 5 款（`Jurassic Chess` 1994、`Micro! Deluxe` 1995、`The Mutanoid Word Challenge` 1992、`Zis the Adventure` 1995、`International Rugby Challenge` 1993）；`gamebase.otaku-dojo.com` + bangumi 查到 `瘋狂雙響炮` 1993；`PC Magazine` 1993 書評查到 `EA*Kids Theater` 1993；Kotaku 查到 `Tokio: Tokyo-to Dai 24-ku` 1992；CRPG Book 查到 `The Bard's Quest` 1994、`The Bard's Lore` 1/2 是 **late 90s**（原本推 1994 太早，改 1998）。
    - **失效來源**：Wikimedia 多語 API（de/fr/ja/it/es/nl 各查一次）4 分鐘只處理 6 款、唯一命中還是假朋友（`Battle Europe` → `Tru Cru` 2007），已放棄；MobyGames 403、DBpedia maintenance、LaunchBox 無公開 API。`wiki-multilang.py` 保留但不再跑。
    - **merge 腳本坑**：改完 `manual-years.json` 直接重跑 `merge-years.py` 會得到 `BY SOURCE {'curated': 512}` —— 因為它讀的是**已經補過年份的** `dist/mt32-games.js`，每款都像 curated。已改成讀改年份前的快照 `.workbuddy-ai/tmp/mt32-games-before-years.js`，重跑才會重新套用來源。
    - 最終來源分佈：curated 33 / wikipedia-index 310 / pcgamingwiki-dos 45 / old-games 37 / manual 28 / title 13 / wikipedia-article 12 / dosgamesarchive 12 / abware 5 / **estimated 12** / 其他 7（dewiki、pcmag、gamebase、indienova、kotaku 各 1）。仍舊 512/512 有年份、非年份欄位差異 0。

- **補齊 512 款發行年份**（使用者指定的 `List of PC games (A)–(Z)` 失效後改走其他來源）
  - **使用者給的來源不夠**：27 頁「List of PC games」加起來只有 1702 筆，跟 512 款標題精確比對只中 **20 款（3.9%）** —— 那份清單是精選，不是完整索引。
  - **真正有用的來源**：Wikipedia 的 **`Index of DOS games (0–9)/(A)–(Z)`**（注意是 Index 不是 List，且 `List of DOS games` 只是轉址頁）。27 頁共 **2423 款**，每列都有 `Released` 年份；精確比對直接命中 **310 款**。抓取時要 `urllib.parse.quote("Index_of_DOS_games_(0–9)")`，en-dash 沒編碼會 5 次重試全失敗。
  - 其他來源：`pcgw-years.py` 抓 PCGamingWiki 的 `|release dates=` → `{{Infobox game/row/date|DOS|1990}}`，**直接取 DOS 那列**、不取其他平台，命中 45 款；`dga-scrape.py` 抓 dosgamesarchive.com 72 頁（1691 款）命中 12 款； Wikipedia 條目 infobox 命中 12 款。
  - **Wikimedia API 會因為共用 IP 被 429**：8 workers 併發打 `en.wikipedia.org/w/api.php` 直接吃到 `x-envoy-ratelimited`，大量重試讓 512 款跑了 25 分鐘才 175 款。改成單執行緒 + 0.6 秒延遲抓 27 個 wiki 頁，1.5 分鐘就完成。DBpedia 當日顯示 maintenance，MobyGames 403 Cloudflare，LaunchBox 無公開 API。
  - **最後 100 款**：`difflib.get_close_matches` 高閾值人工審核救回 13 款（標題含年份的可直接取，如 `Balance (1993)`、`Xmas Demo 1992`、`Striker '95`）；其餘寫在 `manual-years.json`，用 `manual` / `estimated` 標記來源，**不要混充已驗證**。
  - **注意假朋友**：`King's Quest I: Quest for the Crown` 模糊匹配到 Wikipedia 的 1984 原始版，但 catalog 指的是 1990 VGA 重製版；`Space Quest I` 同理（1986 → 1991）。`Golden Eagle` 匹配到 `Golden Axe`、`Tony La Russa Baseball II` 匹配到第 3 代，都已駁回。
  - `merge-years.py` 優先序：`curated`（原有 33 款，永不覆蓋）→ wikipedia-index → pcgamingwiki-dos → wikipedia-article → pcgamingwiki-any → DGA → wikipedia-pc-list → manual/estimated，產出 `mt32-years.json`。
  - `gen_mt32_js.py` 讀 `mt32-years.json`，只在 `FEATURED` 沒給年份時補 `y`。驗證：512/512 有年份、`curated` 33 款完全沒變、比對新舊 JSON 除 `y` 外差異為 0、`node --check` 通過、瀏覽器 `yearAsc` 首筆 1979 / `year` 首筆 2016、`pageerror` 0。

#### 外部來源擴充：23 → 137 款（使用者：「你再掃掃網路的 mt32 dos 包，可直接匯入的…只是你要轉換成英文」）

使用者要求把 `C:\dev\chinese-dos-games-web`（1898 款）再掃一遍，只留「真的能直接匯入」的，且卡片名稱要英文。做法分四步，全程可重跑：

1. **配對**（`.workbuddy-ai/tmp/resolve-pairs.js`）
   - 手寫 149 組 `[catalog 標題, 中文庫名]` 對照，再用 `byName` 反查 identifier。
   - **坑**：`games.json` 的 key 是**簡體** identifier（`国王密使1皇冠探求`），但對照表寫的是繁體 → `byName` 必須同時索引 `zh-Hant` / `zh-Hans` / `id` 三個 key，否則一半查不到。
   - **坑**：`SimCity 2000` 在庫裡是 `模擬城市 2000`（**有空格**），名稱比對要做 normalize。
   - 輸出 `pairs.json`（149 筆）。
2. **遠端結構驗證**（`dump-names.py` + `analyze-zips.py`）
   - 不下載整個 zip：用 `curl -r -<bytes>` 抓尾端 1.5–4 MB，掃 `PK\x01\x02`（central directory）取檔名、`PK\x05\x06`（EOCD）確認 CD 完整；檔名在 offset+46、長度 +28（2B LE）、extra 長度 +30，用 `cp437` 解碼（中文檔名會亂碼，但不影響英文 exe 比對）。結果快取在 `zipnames.json.gz`，支援續抓。
   - **坑**：`urllib` 對 worker 代理會拿到 403（`curl` 正常）→ 一律用 `subprocess.run(['curl', ...])`。
   - **坑**：宣告的 `executable` 常沒有副檔名（`kq6` / `prince` / `bacon`），實際是 `kq6.bat` / `prince.exe`。比對規則改成「先找完全同名，再找主檔名相同且副檔名 ∈ {exe, com, bat}」，誤判從 39 款降到 0。
   - 149/149 全部 `ok`。
3. **實際啟動煙霧測試**（`smoke5.js`，Playwright）
   - 每款**獨立 `browser.newContext()`**（共用 page 會殘留前一款的 canvas）。
   - 必須 `headless:false` + `--disable-backgrounding-occluded-windows` / `--disable-renderer-backgrounding` / `--disable-features=CalculateNativeWinOcclusion`，否則 rAF 被節流到 1 fps，遊戲永遠停在開頭。
   - **關鍵等待**：`waitForFunction(() => window.MT32Catalog && window.myApp && window.Module && window.Module.FS)` 之後才能 `playRemote()`；太早呼叫會讓 `Module.FS.mkdir` 拋錯、被 `alert()` 吞掉，看起來像「沒反應」。同時掛 `page.on('dialog')` 攔截。
   - 截圖裁 `#canvas` 的 `boundingBox()`，在頁內用 `Image` + `canvas` 算像素統計。判定：`colors<=3 && dark>0.97` → BLACK；`colors<=26 && dark>0.9` → TEXT（DOS 文字模式 16 色，門檻不能設 6）；其餘 GAME。
   - 149 款跑完：GAME 99、TEXT/BLACK 50；50 張縮圖總覽目視後，39 款其實正常（只是標題畫面字多、或開頭 logo 黑底），**真正開不起來 12 款**（見下）。
   - **坑**：很多「黑畫面」只是載入慢 —— `waxworks`、`protostar`、`heart-of-china`、`willy-beamish`、`rise-of-the-dragon` 都要 30–45 秒才出標題（`smoke4.js` 是 45 秒 + 按 Enter 複驗版）。
   - **坑**：`smoke.js` 第一版全程 GAME 是假陽性 —— 原因是上面的「共用 page + `Module.FS` 未就緒」兩個 bug 疊加，畫面其實一直是 DOS Wasm X 首頁（`dark:0.853, bright:0.139, colors:372` 這組數字一模一樣就是線索）。
   - **坑**：`page.evaluate(statsOf(), b64)` 不能把參數塞在函式字串裡，要寫 `page.evaluate(async (data) => {...}, b64)`。
4. **產出**（`gen_sources2.py`）
   - 合併 `pairs.json` + `analysis.json`，排除 `drop-ids.json` 的 12 款 → **137 款**。
   - 欄位改為 `en`（英文標題）+ `zh`（繁體庫名）雙欄，取代舊的單一 `name`（原本存的是中文，英文模式會露中文）。
   - `OVERRIDE` 表處理特殊 exe：`death-gate → dgate/dgate.exe`（子目錄，靠 `src.dir`）、`hook → roland.bat`。
   - `mt32-catalog.js` 的 `playRemote()` 新增 `src.dir` 支援：`launch = 'cd ' + src.dir + ';' + exe`。目前 137 款都沒有子目錄（唯一需要的 death-gate 已排除），此欄位保留給未來。
   - 總量 798.7 MB、平均 5.83 MB；全部 `cat` 為 `native`。
   - **UI 驗證**（`test-sources-138.js`，實際載入 `dist/index.html`）：EN 模式下 512 張卡片全部渲染、`button[onclick*=playRemote]` 正好 **137** 個（與 `MT32_SOURCES` 數量一致）、卡片標題零 CJK 殘留、`pageerror` 0；搜尋 `Might and Magic` 5 張中 4 張有網路鈕、`Carmen Sandiego` 4/4、`Leisure Suit` 5/5。
   - **簡體字複驗**：`occtool/scan3.js` 掃 `dist/` 回報 `DISTINCT SIMPLIFIED CHARS: 0`（`zh` 欄位取自 `games.json` 的 `zh-Hant`，本來就是繁體）。
   - **`dist/mt32-hints.js` 沒動**：仍是原本 23 款的 MT-32 相容性分級。其中 4 款（`star-wars-x-wing`、`wing-commander-academy`、`ultima-vii-the-black-gate`、`might-and-magic-iii-isles-of-terra`）已被排除、變成孤兒資料，但 `hintHtml(g)` 只在有 `src` 時才呼叫，不會顯示也不會報錯；留著是為了日後若重新收錄可無縫還原。新增的 114 款沒有 VOGONS 實測備註，**刻意不猜**，卡片就不顯示色條。
5. **排除清單與原因**（`.workbuddy-ai/tmp/drop-ids.json`）—— 測過真的開不起來：
   - 需 CD-ROM：`crusade`、`star-wars-x-wing`、`death-gate`、`the-hunt-for-red-october-1990`
   - EMS/XMS 檢查不過：`ultima-vii-the-black-gate`、`ultima-vii-part-two-serpent-isle`、`jagged-alliance-deadly-games`
   - 缺檔／跑 installer／全黑：`warlords-ii-deluxe`（跑 install）、`z`（找不到 `mane.lbm`）、`wing-commander-academy`（找不到檔案）、`wrath-of-the-demon`（全黑）、`might-and-magic-iii-isles-of-terra`（全黑，見下）
6. **兩款一度待決的複驗結果**（`smoke6.js` 換 exe、`smoke7.js` 拉到 110 秒）
   - `jurassic-park`：`jp.exe` 正常（SPRITES 工作人員字幕），保留。原本被判黑只是 17 秒不夠。
   - `might-and-magic-iii-isles-of-terra`：三個入口全失敗 → **排除**。`play.bat` 內容是 `mark 10 >nul / mm3a / mm3b`（`mark` 是記憶體標記 TSR）；`mm3a.exe`（7 KB 前置載入器）與 `mm3b.exe`（278 KB 主程式）單獨跑，畫面都凍在初始 `xcopy D: C:\MIGHTA /I /E` 那幀（`dark:0.897, colors:11` 四次取樣完全不變）；`play.bat` 則是 `cls` 後純黑（`dark:1, colors:1`，90 秒那次 7 色只是游標閃爍）。判定為在模擬器內無法啟動。
   - **教訓**：`colors<=3 && dark>0.97` 判 BLACK 會把「凍住的文字畫面」和「還沒開始載入」混在一起 —— 連續多次取樣數字**完全相同**才是「卡死」，數字會變才是「載入慢」。

- **MT-32 音樂斷斷續續（根因：取樣率不匹配）**：使用者回報 MT-32 播放「音樂有點斷斷續續、不夠流暢」。追查後找到兩個真實缺陷。
  - **主因**：`initAudio()` 用 `new AudioContext({ sampleRate: 48000 })`，但 Emscripten SDL 開音訊裝置時實際拿到 **44100**，`mixer.cpp:1272` 的 `mixer.freq=(unsigned int)obtained.freq` 又把設定值覆蓋成 44100。於是 SDL 那層 callback 每秒只生產 **88,200** 個取樣，專案的 ScriptProcessor 卻每秒要 **96,000** 個 → 環形緩衝區每秒被掏空 **8.16%**，大約每 1.2 秒必定 underrun 一次。改成 `sampleRate: 44100` 後生產/消費完全對齊。
  - **次因**：`AudioProcessRecurring()` 每次 callback 都跑一個 **64,000 次**的迴圈去算 `audioBufferRemaining`，而該值從未被任何程式碼讀取（每 callback 約 0.2ms，10.7 次/秒 ≈ 每秒 68 萬次空轉）。而這條迴圈跑的正是「音訊 callback 所依賴的主執行緒」。改為 O(1) 的環形差值（`(write - read + 64000) % 64000`），並存到 `this.audioBufferRemaining` 方便除錯。
  - **架構**：SDL 自己的 ScriptProcessor（buffer 1024，43.07 次/秒）跑 `MIXER_CallBack`，把混音結果寫進 `resampled_out_buf[64000]`，同時對 `stream` 寫 0（真正的輸出交給 JS 讀）。專案的 ScriptProcessor（`AUDIOBUFFSIZE=4096`，10.77 次/秒）再從同一 ring buffer 讀出來送 gainNode。兩層都在主執行緒，時間軸一不對齊就是破音。
  - **修復前後（Privateer / WCPRIV.iso，各 100 秒）**：生產 88,255 → 88,312（期望 88,200）；消費 60,457 → 87,686；underrun callback 比例 5.7% → **0%（0/1,080）**；callback 頻率 7.05~8.04 次/秒 → 穩定 10.7~10.8 次/秒（期望 10.77）。
  - **量測陷阱（很重要，否則會得到完全錯誤的結論）**：Chrome 對「被遮蔽/離螢幕」的視窗會把 `requestAnimationFrame` 節流到 **1 fps**，連帶讓 `AudioContext` 時鐘只跑 0.69×、ScriptProcessor callback 掉到 8 次/秒。第一輪 headless 與 `--window-position=-2400,-2400` 的 headful 量測全部踩到這個坑（`rafP50=1000.4ms`、`audioClockRatio=0.69`）。正確做法是加 `--disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-features=CalculateNativeWinOcclusion` 並用可見視窗；健康的基準是 `rafP50≈15.1ms`、`audioClockRatio≈1.0001`。
  - **排除項**：純環境下 `createScriptProcessor(4096)` 在 44100 的 callback 頻率是 10.97 次/秒（期望 10.77，ratio 1.02），即使主執行緒忙 8ms 也不掉 → 掉 callback 不是 Chrome 對 ScriptProcessor 的先天限制，而是取樣率不匹配造成的 buffer 掏空。
  - **殘留特性 → 已於同日修正（見下節「播放中突然跳針」）**：穩態下 ring buffer 佔用率原本會爬到 34,000~55,000 個取樣（≈0.4~0.6 秒延遲），且沒有上限保護。
- **播放中突然跳針（根因：環形緩衝區被生產端繞過）**：使用者回報 Budokan、Loom 等 title「音樂播放到一半會突然跳掉一小段」。
  - **機制**：生產端（SDL 的 ScriptProcessor）與消費端（本專案的 ScriptProcessor）是兩個各自獨立的 callback。只要瀏覽器漏掉一次消費端 callback，讀取指標就**永久落後**——原本的程式碼沒有任何機制把它追回來。於是佇列單向累積，等生產端繞過讀取指標（lap）時，**整個環形緩衝區最多 0.7 秒的音訊被一次丟掉**，聽起來就是「跳掉一小段」。實測軌跡：佔用率 15,000 → 54,236 只用 36 秒，然後 `from 55278 to 0`（wrap 繞過）→ 一次丟掉約 0.6 秒。
  - **修法（`AudioProcessRecurring`，純 JS，不需重編 wasm）**：加入延遲伺服器 + 分數讀取位置。
    ① 目標佔用率 `TARGET=16384`（≈186ms）、死區 `DEADBAND=3000`：誤差在死區內 `step=1`，播放**位元級不變**（單元測試驗證 `maxErr=0`）。
    ② 誤差超出死區時把 `step` 微調 `1 ± min(0.02, (|err|-DEADBAND)/1800000)`，用**線性插值**改變播放速率，而不是丟樣本——所以是聽不出來的極輕微音高偏移，不是爆音。
    ③ 最後防線：佔用率 > 60,000 時才強制 resync 到 TARGET（`audioResyncs` 計數，實測全程 **0 次**）。
  - **實測（150 秒，WCPRIV）**：佔用率穩定在 15,216~23,816（**不再接近 64,000**）、`resyncs=0`、`underruns` 固定 3（全在開機瞬間）、callback 10.73 次/秒。Budokan 90 秒同樣穩定在 9,000~17,000。
  - **效能**：插值迴圈每 callback 平均 **0.03ms**（214 次共 7ms），比修正前那段 64,000 次空轉迴圈的 0.2ms 還快。
  - **單元測試** `.workbuddy-ai/tmp/test-resampler.js`（8/8 通過）：`step=1` 位元級相等、`step=1.01/0.99` 波形連續（最大跳幅低於正弦斜率上限）、環形接縫連續、DC 訊號不因插值失真。
  - **端到端驗證（真實音訊，Budokan，同機同片 A/B）**：關鍵前提是遊戲要真的啟動——`sendDosCommands` 會把**反斜線吃掉**（`cd \budokan\budokan` 在畫面上變成 `cd BUDOKA`），先前用絕對路徑的測試其實全是靜音。改用相對路徑：`c:\ncd budokan\nrun\n`（`RUN.BAT` = `budo mt32`）、Loom 是 `cd loom` 兩次（解壓後多一層 `C:\LOOM\LOOM\`）。
    | | 修正前 | 修正後 |
    |---|---|---|
    | 佔用率 P50（每 15 秒） | 30250 → 34484 → 40698 → 44592 → 48742 → **52786** | 17554 → 16307 → 16034 → 15581 → 16679 → **17564** |
    | 趨勢 | 單向爬升 ≈300 取樣/秒，外推約 127 秒繞過 64000 | 鎖在 TARGET 16384 附近 |
    | resyncs / jumps | — | **0 / 0** |
    | 150 秒延長 | — | P50 16260~17940、min 13335 / max 19781、resyncs=0、jumps=0、rafP50=15.1、clock=1.0 |
    `rms≈0.17`、`peak≈0.8` 確認音樂確實在播，不是靜音下的假陽性。
  - **坑**：接縫測試一開始失敗（maxJump 0.608）—— 是**測試本身錯**，440 Hz 在 32000 格環形裡不是整數週期（319.27 個），接縫處的斷差來自測試資料。改用 `44100*1000/32000 = 1378.125 Hz`（剛好 1000 個週期）後通過。寫環形緩衝區測試時務必用整數週期的訊號。

---


## 📈 現有專案架構與維護建議

- **編譯**：Windows 可用 `C://dev//emsdk`（Emscripten 6.0.13，`em++` 連結）；WSL 則用 `emsdk 3.1.49`。於 `code/` 目錄執行 `make clean && make -j8`。每次修改 C++ 後務必執行 `make clean && make` 以避免增量編譯造成的 function table 偏移。
- **音訊緩衝與效能**：若後續遇到更複雜的 3D 遊戲音訊延遲，可適度調整 `dist/script.js` 中的 `AUDIOBUFFSIZE`，但以 `4096` 為最佳效能平衡點。**`AudioContext` 的 `sampleRate` 必須是 44100**，與 SDL 實際取得的裝置取樣率一致；改成 48000 會讓消費端比生產端快 8.16%，環形緩衝區每秒被掏空，音樂必定斷續（見階段 10）。
- **cwrap 綁定注意事項**：新增或修改 `EMSCRIPTEN_KEEPALIVE` 函式後，必須同步更新 `script.js` 中對應的 `Module.cwrap` 型別列表，並確保參數數量與型別和 C++ 簽名完全一致。
- **MT-32 ROM 管理**：ROM 檔案（`MT32_CONTROL.ROM`、`MT32_PCM.ROM`）不應提交至 Git 倉庫。本地使用 `run.bat` 自動下載，線上部署透過 GitHub Actions 自動下載。
- **Asyncify 白名單**：見階段 9。`code/Makefile` 不得加回 `-sASYNCIFY_WHITELIST`；少了 frame 的呼叫鏈會讓 rewind 以 `Asyncify.state == 2` 觸發 `unreachable`，而且常常要跑幾十秒才爆。
- **驗證流程**：C++ 改動必須重新編譯 `dist/main.wasm` 才會生效；請以檔案時間戳確認（`dist/main.wasm` 必須比 `code/src/*.cpp` 新），否則會誤以為「修了沒用」。

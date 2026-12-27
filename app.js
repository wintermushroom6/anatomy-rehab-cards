(function () {
  'use strict';

  const STORAGE_KEY = 'anatomy_rehab_cards_v1';
  const DATA_URL = './data/anatomy_terms.json';

  const STATUS_META = {
    new: { label: '未学', cls: '' },
    again: { label: '不会', cls: 'is-again' },
    fuzzy: { label: '模糊', cls: 'is-fuzzy' },
    mastered: { label: '已掌握', cls: 'is-mastered' }
  };

  function defaultState() {
    return {
      progress: {},
      verifiedOverrides: {},
      deletedIds: [],
      filter: 'all',
      currentId: null,
      order: []
    };
  }

  let terms = [];
  let state = loadState();
  let isRevealed = false;
  let exportFormat = 'md';
  let exportScope = 'current';
  let pendingConfirmAction = null;
  let toastTimer = null;
  let touchStartX = null;
  let touchStartY = null;

  const el = {
    progressSummary: document.getElementById('progressSummary'),
    progressBar: document.getElementById('progressBar'),
    progressFill: document.getElementById('progressFill'),
    filterBar: document.getElementById('filterBar'),
    cardStage: document.getElementById('cardStage'),
    loadingState: document.getElementById('loadingState'),
    emptyState: document.getElementById('emptyState'),
    emptyTitle: document.getElementById('emptyTitle'),
    emptyDesc: document.getElementById('emptyDesc'),
    btnResetFilter: document.getElementById('btnResetFilter'),
    btnRetryLoad: document.getElementById('btnRetryLoad'),
    flashcard: document.getElementById('flashcard'),
    cardCategory: document.getElementById('cardCategory'),
    cardStatusBadge: document.getElementById('cardStatusBadge'),
    cardWrongBadge: document.getElementById('cardWrongBadge'),
    cardVerifiedBadge: document.getElementById('cardVerifiedBadge'),
    cardIndex: document.getElementById('cardIndex'),
    cardTerm: document.getElementById('cardTerm'),
    cardIpa: document.getElementById('cardIpa'),
    btnSpeakTerm: document.getElementById('btnSpeakTerm'),
    frontHint: document.getElementById('frontHint'),
    cardBack: document.getElementById('cardBack'),
    cardCnName: document.getElementById('cardCnName'),
    cardRoots: document.getElementById('cardRoots'),
    btnToggleVerified: document.getElementById('btnToggleVerified'),
    cardOrigin: document.getElementById('cardOrigin'),
    cardInsertion: document.getElementById('cardInsertion'),
    cardAction: document.getElementById('cardAction'),
    cardSynergy: document.getElementById('cardSynergy'),
    cardRehab: document.getElementById('cardRehab'),
    btnSpeakExample: document.getElementById('btnSpeakExample'),
    cardExample: document.getElementById('cardExample'),
    cardReviewStat: document.getElementById('cardReviewStat'),
    btnDeleteCard: document.getElementById('btnDeleteCard'),
    dockFront: document.getElementById('dockFront'),
    dockBack: document.getElementById('dockBack'),
    btnPrevFront: document.getElementById('btnPrevFront'),
    btnReveal: document.getElementById('btnReveal'),
    btnNextFront: document.getElementById('btnNextFront'),
    btnRateAgain: document.getElementById('btnRateAgain'),
    btnRateFuzzy: document.getElementById('btnRateFuzzy'),
    btnRateMastered: document.getElementById('btnRateMastered'),
    btnPrevBack: document.getElementById('btnPrevBack'),
    btnFlipBack: document.getElementById('btnFlipBack'),
    btnNextBack: document.getElementById('btnNextBack'),
    btnOpenExport: document.getElementById('btnOpenExport'),
    btnOpenManage: document.getElementById('btnOpenManage'),
    exportModal: document.getElementById('exportModal'),
    exportCountHint: document.getElementById('exportCountHint'),
    exportPreview: document.getElementById('exportPreview'),
    btnDownloadExport: document.getElementById('btnDownloadExport'),
    btnCopyExport: document.getElementById('btnCopyExport'),
    manageModal: document.getElementById('manageModal'),
    statsGrid: document.getElementById('statsGrid'),
    btnShuffle: document.getElementById('btnShuffle'),
    restoreRemovedRow: document.getElementById('restoreRemovedRow'),
    restoreRemovedTitle: document.getElementById('restoreRemovedTitle'),
    btnRestoreRemoved: document.getElementById('btnRestoreRemoved'),
    btnClearProgress: document.getElementById('btnClearProgress'),
    btnResetAll: document.getElementById('btnResetAll'),
    offlineStatus: document.getElementById('offlineStatus'),
    confirmModal: document.getElementById('confirmModal'),
    confirmTitle: document.getElementById('confirmTitle'),
    confirmMessage: document.getElementById('confirmMessage'),
    btnConfirmCancel: document.getElementById('btnConfirmCancel'),
    btnConfirmOk: document.getElementById('btnConfirmOk'),
    toast: document.getElementById('toast')
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        progress: parsed && typeof parsed.progress === 'object' ? parsed.progress : {},
        verifiedOverrides: parsed && typeof parsed.verifiedOverrides === 'object' ? parsed.verifiedOverrides : {},
        deletedIds: Array.isArray(parsed && parsed.deletedIds) ? parsed.deletedIds : [],
        filter: typeof (parsed && parsed.filter) === 'string' ? parsed.filter : 'all',
        currentId: typeof (parsed && parsed.currentId) === 'string' ? parsed.currentId : null,
        order: Array.isArray(parsed && parsed.order) ? parsed.order : []
      };
    } catch (_err) {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      showToast('本地存储空间不足，进度未能保存');
    }
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('show');
    }, 2000);
  }

  function getProgress(id) {
    const entry = state.progress[id];
    if (!entry) {
      return { status: 'new', wrongCount: 0, reviewCount: 0, lastReviewed: 0 };
    }
    return {
      status: STATUS_META[entry.status] ? entry.status : 'new',
      wrongCount: Number(entry.wrongCount) || 0,
      reviewCount: Number(entry.reviewCount) || 0,
      lastReviewed: Number(entry.lastReviewed) || 0
    };
  }

  function isVerified(term) {
    if (Object.prototype.hasOwnProperty.call(state.verifiedOverrides, term.id)) {
      return Boolean(state.verifiedOverrides[term.id]);
    }
    return Boolean(term.verified);
  }

  function getActiveTerms() {
    const deleted = new Set(state.deletedIds);
    const alive = terms.filter((t) => !deleted.has(t.id));
    if (!state.order.length) return alive;
    const rank = new Map(state.order.map((id, idx) => [id, idx]));
    return alive.slice().sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id) : 9999;
      const rb = rank.has(b.id) ? rank.get(b.id) : 9999;
      return ra - rb;
    });
  }

  function getFilteredTerms(filterKey) {
    const key = filterKey !== undefined ? filterKey : state.filter;
    const active = getActiveTerms();
    if (key === 'all') return active;
    if (key === 'wrong') {
      return active.filter((t) => {
        const p = getProgress(t.id);
        return p.wrongCount > 0 || p.status === 'again';
      });
    }
    if (key === 'unverified') {
      return active.filter((t) => !isVerified(t));
    }
    if (key.startsWith('cat:')) {
      const cat = key.slice(4);
      return active.filter((t) => t.category === cat);
    }
    return active;
  }

  function getCurrentCard() {
    const list = getFilteredTerms();
    if (!list.length) return { list, index: -1, card: null };
    let idx = list.findIndex((t) => t.id === state.currentId);
    if (idx < 0) {
      idx = 0;
      state.currentId = list[0].id;
    }
    return { list, index: idx, card: list[idx] };
  }

  function getCategories() {
    const seen = new Set();
    const result = [];
    for (const t of getActiveTerms()) {
      if (t.category && !seen.has(t.category)) {
        seen.add(t.category);
        result.push(t.category);
      }
    }
    return result;
  }

  function renderProgress() {
    const active = getActiveTerms();
    const total = active.length;
    let mastered = 0;
    let wrong = 0;
    let verified = 0;

    for (const t of active) {
      const p = getProgress(t.id);
      if (p.status === 'mastered') mastered++;
      if (p.wrongCount > 0 || p.status === 'again') wrong++;
      if (isVerified(t)) verified++;
    }

    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
    el.progressSummary.textContent = `已掌握 ${mastered}/${total} (${pct}%) · 错题 ${wrong} · 已校对 ${verified}`;
    el.progressFill.style.width = `${pct}%`;
    el.progressBar.setAttribute('aria-valuenow', String(pct));
  }

  function renderFilters() {
    const active = getActiveTerms();
    const wrongCount = active.filter((t) => {
      const p = getProgress(t.id);
      return p.wrongCount > 0 || p.status === 'again';
    }).length;
    const unverifiedCount = active.filter((t) => !isVerified(t)).length;

    const chips = [
      { key: 'all', label: '全部', count: active.length },
      { key: 'wrong', label: '错题', count: wrongCount },
      { key: 'unverified', label: '未核对', count: unverifiedCount }
    ];

    for (const cat of getCategories()) {
      chips.push({
        key: `cat:${cat}`,
        label: cat,
        count: active.filter((t) => t.category === cat).length
      });
    }

    if (!chips.some((c) => c.key === state.filter)) {
      state.filter = 'all';
    }

    const frag = document.createDocumentFragment();
    for (const chip of chips) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-chip${state.filter === chip.key ? ' active' : ''}`;
      btn.setAttribute('aria-pressed', state.filter === chip.key ? 'true' : 'false');

      const labelSpan = document.createElement('span');
      labelSpan.textContent = chip.label;
      const countSpan = document.createElement('span');
      countSpan.className = 'filter-count';
      countSpan.textContent = String(chip.count);

      btn.appendChild(labelSpan);
      btn.appendChild(countSpan);
      btn.addEventListener('click', () => {
        state.filter = chip.key;
        const nextList = getFilteredTerms();
        state.currentId = nextList.length ? nextList[0].id : null;
        isRevealed = false;
        saveState();
        renderAll();
        el.cardStage.scrollTop = 0;
      });
      frag.appendChild(btn);
    }

    el.filterBar.textContent = '';
    el.filterBar.appendChild(frag);
  }

  function setDockMode(hasCard) {
    const disabled = !hasCard;
    el.btnPrevFront.disabled = disabled;
    el.btnReveal.disabled = disabled;
    el.btnNextFront.disabled = disabled;
    el.btnRateAgain.disabled = disabled;
    el.btnRateFuzzy.disabled = disabled;
    el.btnRateMastered.disabled = disabled;
    el.btnPrevBack.disabled = disabled;
    el.btnFlipBack.disabled = disabled;
    el.btnNextBack.disabled = disabled;

    if (hasCard && isRevealed) {
      el.dockFront.classList.add('hidden');
      el.dockBack.classList.remove('hidden');
    } else {
      el.dockFront.classList.remove('hidden');
      el.dockBack.classList.add('hidden');
    }
  }

  function renderCard() {
    el.loadingState.classList.add('hidden');
    const { list, index, card } = getCurrentCard();

    if (!card) {
      el.flashcard.classList.add('hidden');
      el.emptyState.classList.remove('hidden');
      el.btnRetryLoad.classList.add('hidden');
      el.btnResetFilter.classList.remove('hidden');

      if (state.filter === 'wrong') {
        el.emptyTitle.textContent = '目前没有错题记录';
        el.emptyDesc.textContent = '标记过「不会」的词条会自动汇总到这里，方便考前集中刷。';
      } else if (state.filter === 'unverified') {
        el.emptyTitle.textContent = '全部词条已校对完毕';
        el.emptyDesc.textContent = '做得好！你可以切回「全部」继续复习。';
      } else if (getActiveTerms().length === 0 && terms.length > 0) {
        el.emptyTitle.textContent = '全部词条已在本地移除';
        el.emptyDesc.textContent = '可在右上角「管理」中恢复已移除的条目。';
        el.btnResetFilter.classList.add('hidden');
      } else {
        el.emptyTitle.textContent = '当前筛选下没有词条';
        el.emptyDesc.textContent = '请切换顶部分类标签继续学习。';
      }
      setDockMode(false);
      return;
    }

    el.emptyState.classList.add('hidden');
    el.flashcard.classList.remove('hidden');

    const p = getProgress(card.id);
    const sMeta = STATUS_META[p.status];
    const verified = isVerified(card);

    el.cardCategory.textContent = card.category;
    el.cardStatusBadge.textContent = sMeta.label;
    el.cardStatusBadge.className = `badge badge-status ${sMeta.cls}`.trim();

    if (p.wrongCount > 0) {
      el.cardWrongBadge.textContent = `错 ${p.wrongCount} 次`;
      el.cardWrongBadge.classList.remove('hidden');
    } else {
      el.cardWrongBadge.classList.add('hidden');
    }

    el.cardVerifiedBadge.classList.toggle('hidden', !verified);
    el.cardIndex.textContent = `${index + 1} / ${list.length}`;

    el.cardTerm.textContent = card.term;
    el.cardIpa.textContent = card.ipa_us || '';
    el.btnSpeakTerm.classList.toggle('hidden', !card.term);

    el.cardCnName.textContent = card.cn_name;
    el.cardRoots.textContent = card.roots ? `词根拆解：${card.roots}` : '';
    el.cardOrigin.textContent = card.origin;
    el.cardInsertion.textContent = card.insertion;
    el.cardAction.textContent = card.action;
    el.cardSynergy.textContent = card.synergy_antagonist;
    el.cardRehab.textContent = card.rehab_note;
    el.cardExample.textContent = card.example_en;

    el.btnToggleVerified.textContent = verified ? '已校对 ✓' : '标记已校对';
    el.btnToggleVerified.classList.toggle('is-verified', verified);
    el.btnToggleVerified.setAttribute('aria-pressed', verified ? 'true' : 'false');

    el.cardReviewStat.textContent =
      p.reviewCount > 0 ? `已复习 ${p.reviewCount} 次` : '首次学习';

    el.frontHint.classList.toggle('hidden', isRevealed);
    el.cardBack.classList.toggle('hidden', !isRevealed);
    setDockMode(true);
  }

  function renderAll() {
    renderProgress();
    renderFilters();
    renderCard();
  }

  function moveCard(step) {
    const { list, index } = getCurrentCard();
    if (!list.length) return;
    const nextIdx = (index + step + list.length) % list.length;
    state.currentId = list[nextIdx].id;
    isRevealed = false;
    saveState();
    renderCard();
    el.cardStage.scrollTop = 0;
  }

  function rateCard(status) {
    const { list, index, card } = getCurrentCard();
    if (!card) return;

    const prev = getProgress(card.id);
    const next = {
      status,
      wrongCount: status === 'again' ? prev.wrongCount + 1 : prev.wrongCount,
      reviewCount: prev.reviewCount + 1,
      lastReviewed: Date.now()
    };
    state.progress[card.id] = next;

    const labels = {
      again: `已标「不会」（错 ${next.wrongCount} 次）`,
      fuzzy: '已标「模糊」，稍后再巩固',
      mastered: '已掌握'
    };
    showToast(labels[status]);

    // 切到下一题（若当前筛选下还有词条）
    if (list.length > 1) {
      const nextIdx = (index + 1) % list.length;
      state.currentId = list[nextIdx].id;
    }
    isRevealed = false;
    saveState();
    renderAll();
    el.cardStage.scrollTop = 0;
  }

  function toggleVerifiedCurrent() {
    const { card } = getCurrentCard();
    if (!card) return;
    const nextVal = !isVerified(card);
    state.verifiedOverrides[card.id] = nextVal;
    saveState();
    renderAll();
    showToast(nextVal ? '已标记为校对完成' : '已改回未核对');
  }

  function openConfirm(title, message, okLabel, onConfirm) {
    el.confirmTitle.textContent = title;
    el.confirmMessage.textContent = message;
    el.btnConfirmOk.textContent = okLabel || '确认';
    pendingConfirmAction = onConfirm;
    showDialog(el.confirmModal);
  }

  function showDialog(dialog) {
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', 'open');
    }
  }

  function closeDialog(dialog) {
    if (typeof dialog.close === 'function') {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  }

  function requestDeleteCurrent() {
    const { card } = getCurrentCard();
    if (!card) return;
    openConfirm(
      '确认移除此条词卡？',
      `将从本地列表隐藏「${card.term}（${card.cn_name}）」。不会修改原始 data/anatomy_terms.json，之后可在「管理」中一键恢复。`,
      '确认移除',
      () => {
        if (!state.deletedIds.includes(card.id)) {
          state.deletedIds.push(card.id);
        }
        const remaining = getFilteredTerms();
        state.currentId = remaining.length ? remaining[0].id : null;
        isRevealed = false;
        saveState();
        renderAll();
        showToast('已在本地移除该词条');
      }
    );
  }

  function speakText(text) {
    if (!text) return;
    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') {
      showToast('当前浏览器不支持语音朗读');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.replace(/\s*·\s*/g, ', '));
      utter.lang = 'en-US';
      utter.rate = 0.92;
      const voices = window.speechSynthesis.getVoices();
      const usVoice =
        voices.find((v) => v.lang === 'en-US' && !/compact/i.test(v.name)) ||
        voices.find((v) => /^en[-_]US/i.test(v.lang)) ||
        voices.find((v) => /^en/i.test(v.lang));
      if (usVoice) utter.voice = usVoice;
      window.speechSynthesis.speak(utter);
    } catch (_err) {
      showToast('朗读启动失败，请重试');
    }
  }

  function buildExportText() {
    const list =
      exportScope === 'all'
        ? getActiveTerms()
        : exportScope === 'wrong'
          ? getFilteredTerms('wrong')
          : getFilteredTerms();

    const scopeLabel =
      exportScope === 'all' ? '全部词条' : exportScope === 'wrong' ? '错题汇总' : '当前筛选';

    const today = new Date().toISOString().slice(0, 10);

    if (!list.length) {
      return { count: 0, text: `（${scopeLabel}暂无可导出的词条）` };
    }

    if (exportFormat === 'md') {
      const lines = [
        `# 功能解剖学与体态康复 · 复习单（${scopeLabel}）`,
        '',
        `> 生成日期：${today} ｜ 条目数：${list.length}`,
        ''
      ];
      list.forEach((t, i) => {
        const p = getProgress(t.id);
        const sLabel = STATUS_META[p.status].label;
        const verLabel = isVerified(t) ? '已校对' : '未核对';
        const wrongPart = p.wrongCount > 0 ? ` · 错 ${p.wrongCount} 次` : '';
        lines.push(`## ${i + 1}. ${t.term} — ${t.cn_name}`);
        lines.push(`- **音标(美)**：\`${t.ipa_us}\` ｜ **分类**：${t.category} ｜ **状态**：${sLabel}${wrongPart}（${verLabel}）`);
        lines.push(`- **词根**：${t.roots}`);
        lines.push(`- **起点**：${t.origin}`);
        lines.push(`- **止点**：${t.insertion}`);
        lines.push(`- **功能**：${t.action}`);
        lines.push(`- **协同/拮抗**：${t.synergy_antagonist}`);
        lines.push(`- **体态康复要点**：${t.rehab_note}`);
        lines.push(`- **例句**：${t.example_en}`);
        lines.push('');
      });
      return { count: list.length, text: lines.join('\n') };
    }

    const lines = [
      `功能解剖学与体态康复 · 纯文本复习单（${scopeLabel}）`,
      `生成日期：${today} | 条目数：${list.length}`,
      '========================================',
      ''
    ];
    list.forEach((t, i) => {
      const p = getProgress(t.id);
      const sLabel = STATUS_META[p.status].label;
      const verLabel = isVerified(t) ? '已校对' : '未核对';
      const wrongPart = p.wrongCount > 0 ? ` / 错${p.wrongCount}次` : '';
      lines.push(`[${i + 1}] ${t.term} ${t.ipa_us} — ${t.cn_name}`);
      lines.push(`分类：${t.category} | 状态：${sLabel}${wrongPart} | ${verLabel}`);
      lines.push(`词根：${t.roots}`);
      lines.push(`起点：${t.origin}`);
      lines.push(`止点：${t.insertion}`);
      lines.push(`功能：${t.action}`);
      lines.push(`协同/拮抗：${t.synergy_antagonist}`);
      lines.push(`康复要点：${t.rehab_note}`);
      lines.push(`例句：${t.example_en}`);
      lines.push('----------------------------------------');
    });
    return { count: list.length, text: lines.join('\n') };
  }

  function refreshExportPreview() {
    const { count, text } = buildExportText();
    el.exportCountHint.textContent = `共 ${count} 条（支持直接复制或下载离线阅读）`;
    el.exportPreview.value = text;
  }

  function copyExportText() {
    const text = el.exportPreview.value;
    if (!text) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(
        () => showToast('已复制到剪贴板'),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    el.exportPreview.focus();
    el.exportPreview.select();
    try {
      const ok = document.execCommand('copy');
      showToast(ok ? '已复制到剪贴板' : '请长按文本框手动全选复制');
    } catch (_err) {
      showToast('请长按文本框手动全选复制');
    }
  }

  function downloadExportText() {
    const { count, text } = buildExportText();
    if (!count) {
      showToast('暂无可导出内容');
      return;
    }
    const ext = exportFormat === 'md' ? 'md' : 'txt';
    const mime = exportFormat === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anatomy-rehab-review.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`已触发下载 .${ext} 文件`);
  }

  function renderManageModal() {
    const active = getActiveTerms();
    let mastered = 0;
    let fuzzy = 0;
    let wrong = 0;
    let verified = 0;
    for (const t of active) {
      const p = getProgress(t.id);
      if (p.status === 'mastered') mastered++;
      if (p.status === 'fuzzy') fuzzy++;
      if (p.wrongCount > 0 || p.status === 'again') wrong++;
      if (isVerified(t)) verified++;
    }

    const items = [
      { label: '已掌握', val: mastered, cls: 'stat-ok' },
      { label: '模糊', val: fuzzy, cls: 'stat-warn' },
      { label: '错题', val: wrong, cls: 'stat-danger' },
      { label: '已校对', val: verified, cls: 'stat-accent' }
    ];

    const frag = document.createDocumentFragment();
    for (const it of items) {
      const box = document.createElement('div');
      box.className = `stat-box ${it.cls}`;
      const num = document.createElement('div');
      num.className = 'stat-num';
      num.textContent = String(it.val);
      const lbl = document.createElement('div');
      lbl.className = 'stat-label';
      lbl.textContent = it.label;
      box.appendChild(num);
      box.appendChild(lbl);
      frag.appendChild(box);
    }
    el.statsGrid.textContent = '';
    el.statsGrid.appendChild(frag);

    const removedCount = state.deletedIds.length;
    if (removedCount > 0) {
      el.restoreRemovedTitle.textContent = `已移除条目（${removedCount} 条）`;
      el.restoreRemovedRow.classList.remove('hidden');
    } else {
      el.restoreRemovedRow.classList.add('hidden');
    }

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      el.offlineStatus.textContent = '离线缓存已就绪：断网亦可正常刷卡与导出。';
    } else if (location.protocol.startsWith('http')) {
      el.offlineStatus.textContent = '正在准备离线缓存，刷新一次后即可离线打开。';
    } else {
      el.offlineStatus.textContent = '当前为本地文件模式，部署到 HTTPS 后自动启用离线缓存。';
    }
  }

  function shuffleOrder() {
    const ids = terms.map((t) => t.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = ids[i];
      ids[i] = ids[j];
      ids[j] = tmp;
    }
    state.order = ids;
    const list = getFilteredTerms();
    state.currentId = list.length ? list[0].id : null;
    isRevealed = false;
    saveState();
    renderAll();
    closeDialog(el.manageModal);
    showToast('已打乱卡片顺序');
  }

  async function loadTerms() {
    el.loadingState.classList.remove('hidden');
    el.emptyState.classList.add('hidden');
    el.flashcard.classList.add('hidden');
    setDockMode(false);

    try {
      const res = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data) || !data.length) {
        throw new Error('词库 JSON 为空或格式无效');
      }
      terms = data;
      renderAll();
    } catch (err) {
      el.loadingState.classList.add('hidden');
      el.emptyState.classList.remove('hidden');
      el.emptyTitle.textContent = '词库加载失败';
      el.emptyDesc.textContent = `无法读取 ${DATA_URL}（${err.message}）。请确认网络或通过本地/GitHub Pages 服务打开。`;
      el.btnResetFilter.classList.add('hidden');
      el.btnRetryLoad.classList.remove('hidden');
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // 忽略注册失败，不影响主体使用
      });
    }
  }

  function bindEvents() {
    el.btnReveal.addEventListener('click', () => {
      isRevealed = true;
      renderCard();
    });
    el.btnFlipBack.addEventListener('click', () => {
      isRevealed = false;
      renderCard();
      el.cardStage.scrollTop = 0;
    });

    el.btnPrevFront.addEventListener('click', () => moveCard(-1));
    el.btnNextFront.addEventListener('click', () => moveCard(1));
    el.btnPrevBack.addEventListener('click', () => moveCard(-1));
    el.btnNextBack.addEventListener('click', () => moveCard(1));

    el.btnRateAgain.addEventListener('click', () => rateCard('again'));
    el.btnRateFuzzy.addEventListener('click', () => rateCard('fuzzy'));
    el.btnRateMastered.addEventListener('click', () => rateCard('mastered'));

    el.btnToggleVerified.addEventListener('click', toggleVerifiedCurrent);
    el.btnDeleteCard.addEventListener('click', requestDeleteCurrent);

    el.btnSpeakTerm.addEventListener('click', () => {
      const { card } = getCurrentCard();
      if (card) speakText(card.term);
    });
    el.btnSpeakExample.addEventListener('click', () => {
      const { card } = getCurrentCard();
      if (card) speakText(card.example_en);
    });

    el.btnResetFilter.addEventListener('click', () => {
      state.filter = 'all';
      const list = getFilteredTerms();
      state.currentId = list.length ? list[0].id : null;
      isRevealed = false;
      saveState();
      renderAll();
    });
    el.btnRetryLoad.addEventListener('click', loadTerms);

    // 导出弹窗
    el.btnOpenExport.addEventListener('click', () => {
      refreshExportPreview();
      showDialog(el.exportModal);
    });
    document.querySelectorAll('[data-export-format]').forEach((btn) => {
      btn.addEventListener('click', () => {
        exportFormat = btn.getAttribute('data-export-format');
        document.querySelectorAll('[data-export-format]').forEach((b) => b.classList.toggle('active', b === btn));
        refreshExportPreview();
      });
    });
    document.querySelectorAll('[data-export-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        exportScope = btn.getAttribute('data-export-scope');
        document.querySelectorAll('[data-export-scope]').forEach((b) => b.classList.toggle('active', b === btn));
        refreshExportPreview();
      });
    });
    el.btnCopyExport.addEventListener('click', copyExportText);
    el.btnDownloadExport.addEventListener('click', downloadExportText);

    // 管理弹窗
    el.btnOpenManage.addEventListener('click', () => {
      renderManageModal();
      showDialog(el.manageModal);
    });
    el.btnShuffle.addEventListener('click', shuffleOrder);
    el.btnRestoreRemoved.addEventListener('click', () => {
      state.deletedIds = [];
      saveState();
      renderAll();
      renderManageModal();
      showToast('已恢复全部移除词条');
    });
    el.btnClearProgress.addEventListener('click', () => {
      openConfirm(
        '确认清空学习进度？',
        '所有「已掌握 / 模糊 / 不会」状态和错题计数将被清空，无法撤销（保留「已校对」状态）。',
        '确认清空',
        () => {
          state.progress = {};
          isRevealed = false;
          saveState();
          renderAll();
          renderManageModal();
          showToast('已清空学习进度');
        }
      );
    });
    el.btnResetAll.addEventListener('click', () => {
      openConfirm(
        '确认重置全部本地数据？',
        '将清除所有学习进度、错题计数、已校对开关，并恢复已移除条目，回到初始状态。',
        '确认重置',
        () => {
          state = defaultState();
          isRevealed = false;
          saveState();
          renderAll();
          renderManageModal();
          showToast('已重置全部本地数据');
        }
      );
    });

    // 关闭弹窗按钮与遮罩点击
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.getAttribute('data-close'));
        if (target) closeDialog(target);
      });
    });
    [el.exportModal, el.manageModal, el.confirmModal].forEach((dlg) => {
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) {
          closeDialog(dlg);
          if (dlg === el.confirmModal) pendingConfirmAction = null;
        }
      });
    });

    // 二次确认按钮
    el.btnConfirmCancel.addEventListener('click', () => {
      pendingConfirmAction = null;
      closeDialog(el.confirmModal);
    });
    el.btnConfirmOk.addEventListener('click', () => {
      const action = pendingConfirmAction;
      pendingConfirmAction = null;
      closeDialog(el.confirmModal);
      if (typeof action === 'function') action();
    });

    // 卡片左右轻滑切题（不影响纵向阅读滚动）
    el.flashcard.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    el.flashcard.addEventListener('touchend', (e) => {
      if (touchStartX === null || touchStartY === null || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        moveCard(dx < 0 ? 1 : -1);
      }
    }, { passive: true });

    // 桌面快捷键
    document.addEventListener('keydown', (e) => {
      if (el.exportModal.open || el.manageModal.open || el.confirmModal.open) return;
      if (e.key === ' ' || e.key === 'Enter') {
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
        e.preventDefault();
        isRevealed = !isRevealed;
        renderCard();
      } else if (e.key === 'ArrowLeft') {
        moveCard(-1);
      } else if (e.key === 'ArrowRight') {
        moveCard(1);
      } else if (isRevealed && e.key === '1') {
        rateCard('again');
      } else if (isRevealed && e.key === '2') {
        rateCard('fuzzy');
      } else if (isRevealed && e.key === '3') {
        rateCard('mastered');
      }
    });
  }

  bindEvents();
  registerServiceWorker();
  loadTerms();
})();

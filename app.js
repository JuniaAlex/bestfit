/* ═══════════════════════════════════════════════════════════════
   Memory Management Simulator — Best Fit Allocation
   ═══════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  // ─── State ───
  let memoryBlocks = [];      // { size, originalSize, processId, status }
  let processes = [];          // { id, size, blockIndex, status }
  let initialized = false;

  // ─── DOM References ───
  const elProcessId       = document.getElementById('processId');
  const elProcessSize     = document.getElementById('processSize');
  const elMemoryBlocks    = document.getElementById('memoryBlocks');
  const elPartitionType   = document.getElementById('partitionType');
  const elBtnAllocate     = document.getElementById('btnAllocate');
  const elBtnNext         = document.getElementById('btnNext');
  const elBtnReset        = document.getElementById('btnReset');
  const elMemoryContainer = document.getElementById('memoryContainer');
  const elEmptyState      = document.getElementById('emptyState');
  const elLogContainer    = document.getElementById('logContainer');
  const elProcessTableBody = document.getElementById('processTableBody');
  const elFragSummary     = document.getElementById('fragSummary');
  const elBgParticles     = document.getElementById('bgParticles');

  // ─── Init ───
  createParticles();
  elBtnAllocate.addEventListener('click', handleAllocate);
  elBtnNext.addEventListener('click', handleNext);
  elBtnReset.addEventListener('click', handleReset);

  // ═══════════════════════════════════════════════════════════════
  // Background Particles
  // ═══════════════════════════════════════════════════════════════
  function createParticles() {
    const colors = ['#c67b3c', '#4682b4', '#2e8b57', '#d4944f', '#b8860b'];
    for (let i = 0; i < 30; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      const size = Math.random() * 6 + 2;
      const color = colors[Math.floor(Math.random() * colors.length)];
      p.style.cssText = `
        width: ${size}px; height: ${size}px;
        background: ${color};
        left: ${Math.random() * 100}%;
        animation-duration: ${Math.random() * 20 + 15}s;
        animation-delay: ${Math.random() * 15}s;
      `;
      elBgParticles.appendChild(p);
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // Toast Notifications
  // ═══════════════════════════════════════════════════════════════
  function showToast(message, type = 'info') {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
  }

  // ═══════════════════════════════════════════════════════════════
  // Validation
  // ═══════════════════════════════════════════════════════════════
  function validate() {
    const pid = elProcessId.value.trim();
    const psize = parseInt(elProcessSize.value, 10);
    const blocksRaw = elMemoryBlocks.value.trim();

    if (!pid) { showToast('Please enter a Process ID.', 'error'); return null; }
    if (isNaN(psize) || psize <= 0) { showToast('Please enter a valid Process Size.', 'error'); return null; }

    // Only parse blocks if not yet initialized
    if (!initialized) {
      if (!blocksRaw) { showToast('Please enter Memory Block Sizes.', 'error'); return null; }
      const sizes = blocksRaw.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n) && n > 0);
      if (sizes.length < 4) { showToast('Enter at least 4 valid memory block sizes.', 'error'); return null; }
      return { pid, psize, sizes };
    }

    // Check for duplicate process ID
    if (processes.some(p => p.id === pid)) {
      showToast(`Process ${pid} already exists. Use a unique ID.`, 'error');
      return null;
    }

    return { pid, psize, sizes: null };
  }

  // ═══════════════════════════════════════════════════════════════
  // Initialize Memory Blocks
  // ═══════════════════════════════════════════════════════════════
  function initMemory(sizes) {
    memoryBlocks = sizes.map(size => ({
      size,
      originalSize: size,
      processId: null,
      status: 'free',               // free | allocated | internal-frag | external-frag
      internalFrag: 0,
    }));
    initialized = true;
    elMemoryBlocks.disabled = true;
    elPartitionType.disabled = true;
  }

  // ═══════════════════════════════════════════════════════════════
  // Best Fit Allocation
  // ═══════════════════════════════════════════════════════════════
  function allocateBestFit(pid, psize) {
    const partitionType = elPartitionType.value;

    // Find the best-fit block: smallest free block that is >= psize
    let bestIdx = -1;
    let bestLeftover = Infinity;

    for (let i = 0; i < memoryBlocks.length; i++) {
      const block = memoryBlocks[i];
      if (block.status !== 'free') continue;
      if (block.size < psize) continue;

      const leftover = block.size - psize;
      if (leftover < bestLeftover) {
        bestLeftover = leftover;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) {
      // Allocation failed — no suitable block found
      processes.push({ id: pid, size: psize, blockIndex: '-', status: 'failed' });
      addLog(`❌ Process ${pid} (${psize} KB) — Allocation failed! No suitable block found.`, 'error');
      showToast(`❌ Memory allocation failed for ${pid}!`, 'error');
      return false;
    }

    const block = memoryBlocks[bestIdx];

    // ── Fixed Partitioning ──
    if (partitionType === 'fixed') {
      block.processId = pid;
      block.status = 'allocated';
      block.internalFrag = block.size - psize;

      processes.push({ id: pid, size: psize, blockIndex: bestIdx, status: 'allocated' });
      addLog(`✅ Process ${pid} (${psize} KB) allocated to Block #${bestIdx} (${block.originalSize} KB) [Best Fit]`, 'success');

      if (block.internalFrag > 0) {
        addLog(`⚠️ Internal fragmentation in Block #${bestIdx}: ${block.internalFrag} KB wasted`, 'info');
      }

      showToast(`✅ Process ${pid} allocated successfully!`, 'success');
      return true;
    }

    // ── Variable Partitioning ──
    if (partitionType === 'variable') {
      const remaining = block.size - psize;

      block.processId = pid;
      block.status = 'allocated';
      block.size = psize;
      block.internalFrag = 0;

      if (remaining > 0) {
        memoryBlocks.splice(bestIdx + 1, 0, {
          size: remaining,
          originalSize: remaining,
          processId: null,
          status: 'free',
          internalFrag: 0,
        });
      }

      processes.push({ id: pid, size: psize, blockIndex: bestIdx, status: 'allocated' });
      addLog(`✅ Process ${pid} (${psize} KB) allocated to Block #${bestIdx} [Best Fit]`, 'success');

      if (remaining > 0) {
        addLog(`📐 Block split: ${psize} KB used, ${remaining} KB remains free`, 'info');
      }

      showToast(`✅ Process ${pid} allocated successfully!`, 'success');
      return true;
    }

    return false;
  }

  // ═══════════════════════════════════════════════════════════════
  // Handlers
  // ═══════════════════════════════════════════════════════════════
  function handleAllocate() {
    const data = validate();
    if (!data) return;

    if (!initialized) {
      initMemory(data.sizes);
    }

    allocateBestFit(data.pid, data.psize);
    render();
  }

  function handleNext() {
    if (!initialized) {
      showToast('Allocate at least one process first.', 'error');
      return;
    }
    elProcessId.value = '';
    elProcessSize.value = '';
    elProcessId.focus();
    showToast('Ready for the next process request.', 'info');
  }

  function handleReset() {
    memoryBlocks = [];
    processes = [];
    initialized = false;

    elProcessId.value = '';
    elProcessSize.value = '';
    elMemoryBlocks.value = '';
    elMemoryBlocks.disabled = false;
    elPartitionType.disabled = false;

    elMemoryContainer.innerHTML = '';
    elMemoryContainer.appendChild(elEmptyState);
    elEmptyState.style.display = 'flex';

    elLogContainer.innerHTML = '<div class="log-empty">No allocations yet.</div>';
    elProcessTableBody.innerHTML = '';
    elFragSummary.innerHTML = '<p class="frag-empty">No fragmentation data yet.</p>';

    showToast('🔄 Simulator reset.', 'info');
  }

  // ═══════════════════════════════════════════════════════════════
  // Rendering
  // ═══════════════════════════════════════════════════════════════
  function render() {
    renderMemoryBlocks();
    renderProcessTable();
    renderFragSummary();
  }

  function renderMemoryBlocks() {
    elEmptyState.style.display = 'none';

    // Keep the empty state element but clear others
    const children = Array.from(elMemoryContainer.children);
    children.forEach(c => { if (c !== elEmptyState) c.remove(); });

    const maxSize = Math.max(...memoryBlocks.map(b => b.originalSize), ...memoryBlocks.map(b => b.size));
    const partitionType = elPartitionType.value;

    memoryBlocks.forEach((block, idx) => {
      if (block.status === 'allocated' && partitionType === 'fixed' && block.internalFrag > 0) {
        // Show allocated portion
        const allocEl = createBlockElement(idx, block.size - block.internalFrag, maxSize, 'allocated', block.processId, block.size - block.internalFrag);
        allocEl.style.animationDelay = `${idx * 0.06}s`;
        elMemoryContainer.appendChild(allocEl);

        // Show internal fragmentation
        const fragEl = createBlockElement('', block.internalFrag, maxSize, 'internal-frag', null, block.internalFrag);
        fragEl.style.animationDelay = `${idx * 0.06 + 0.03}s`;
        fragEl.querySelector('.block-index').textContent = '';
        fragEl.querySelector('.block-label').innerHTML = `<span style="color:var(--accent-red)">Frag: ${block.internalFrag} KB</span>`;
        elMemoryContainer.appendChild(fragEl);

      } else {
        const type = block.status === 'free' ? 'free' : 'allocated';
        const el = createBlockElement(idx, block.size, maxSize, type, block.processId, block.size);
        el.style.animationDelay = `${idx * 0.06}s`;
        elMemoryContainer.appendChild(el);
      }
    });

    // For variable partitioning, check for external fragmentation
    if (partitionType === 'variable') {
      // Mark small free blocks that can't serve any queued process as external fragmentation visually
      const failedProcesses = processes.filter(p => p.status === 'failed');
      if (failedProcesses.length > 0) {
        const minFailed = Math.min(...failedProcesses.map(p => p.size));
        // Re-render free blocks that are smaller than the minimum failed process as external frag
        const updatedChildren = Array.from(elMemoryContainer.children);
        let blockIdx = 0;
        updatedChildren.forEach(child => {
          if (child === elEmptyState) return;
          if (child.dataset.type === 'free') {
            const blockSize = parseInt(child.dataset.size, 10);
            if (blockSize < minFailed) {
              child.className = 'mem-block type-external-frag';
              const label = child.querySelector('.block-label');
              label.innerHTML = `<span style="color:var(--accent-yellow)">Ext. Frag: ${blockSize} KB</span>`;
              const fill = child.querySelector('.block-fill');
              fill.style.background = 'linear-gradient(90deg, #fbbf24, #f59e0b)';
              fill.style.boxShadow = '0 0 10px rgba(251,191,36,0.3)';
            }
          }
          blockIdx++;
        });
      }
    }
  }

  function createBlockElement(index, size, maxSize, type, processId, displaySize) {
    const el = document.createElement('div');
    el.className = `mem-block type-${type}`;
    el.dataset.type = type;
    el.dataset.size = size;

    const widthPct = Math.max((size / maxSize) * 100, 12);

    const labelText = type === 'allocated'
      ? `${processId} — ${displaySize} KB`
      : type === 'free'
        ? `Free — ${displaySize} KB`
        : `Frag — ${displaySize} KB`;

    el.innerHTML = `
      <span class="block-index">${index !== '' ? '#' + index : ''}</span>
      <div class="block-bar">
        <div class="block-fill" style="width: ${widthPct}%"></div>
      </div>
      <span class="block-label">${labelText}</span>
    `;

    return el;
  }

  function renderProcessTable() {
    elProcessTableBody.innerHTML = '';

    processes.forEach(p => {
      const tr = document.createElement('tr');
      const statusClass = p.status === 'allocated' ? 'allocated' : 'failed';
      const statusText = p.status === 'allocated' ? 'Allocated' : 'Failed';
      tr.innerHTML = `
        <td style="font-family:var(--font-mono);font-weight:600;">${p.id}</td>
        <td>${p.size} KB</td>
        <td style="font-family:var(--font-mono);">${p.blockIndex !== '-' ? '#' + p.blockIndex : '—'}</td>
        <td><span class="status-badge ${statusClass}">${statusText}</span></td>
      `;
      elProcessTableBody.appendChild(tr);
    });
  }

  function renderFragSummary() {
    const partitionType = elPartitionType.value;
    elFragSummary.innerHTML = '';

    if (partitionType === 'fixed') {
      // Internal fragmentation
      const totalInternal = memoryBlocks.reduce((sum, b) => sum + (b.internalFrag || 0), 0);
      const internalBlocks = memoryBlocks.filter(b => b.internalFrag > 0);

      if (internalBlocks.length > 0) {
        const card = document.createElement('div');
        card.className = 'frag-card internal';
        card.innerHTML = `
          <div class="frag-title">Internal Fragmentation</div>
          <div class="frag-value">${totalInternal} KB total</div>
          <div class="frag-detail">${internalBlocks.length} block(s) with wasted space</div>
        `;
        elFragSummary.appendChild(card);
      } else {
        elFragSummary.innerHTML = '<p class="frag-empty">No internal fragmentation detected.</p>';
      }

    } else if (partitionType === 'variable') {
      // External fragmentation
      const freeBlocks = memoryBlocks.filter(b => b.status === 'free');
      const totalFree = freeBlocks.reduce((sum, b) => sum + b.size, 0);
      const failedProcesses = processes.filter(p => p.status === 'failed');

      if (failedProcesses.length > 0 && freeBlocks.length > 0) {
        const card = document.createElement('div');
        card.className = 'frag-card external';
        card.innerHTML = `
          <div class="frag-title">External Fragmentation</div>
          <div class="frag-value">${totalFree} KB scattered free</div>
          <div class="frag-detail">${freeBlocks.length} free block(s), but none large enough for pending processes</div>
        `;
        elFragSummary.appendChild(card);
      } else if (freeBlocks.length > 0) {
        const card = document.createElement('div');
        card.className = 'frag-card external';
        card.innerHTML = `
          <div class="frag-title">Free Space Available</div>
          <div class="frag-value">${totalFree} KB free</div>
          <div class="frag-detail">${freeBlocks.length} free block(s) available</div>
        `;
        elFragSummary.appendChild(card);
      } else {
        elFragSummary.innerHTML = '<p class="frag-empty">All memory allocated. No free blocks remain.</p>';
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // Log
  // ═══════════════════════════════════════════════════════════════
  function addLog(message, type = 'info') {
    // Remove the "no allocations" placeholder
    const empty = elLogContainer.querySelector('.log-empty');
    if (empty) empty.remove();

    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    entry.textContent = message;
    elLogContainer.prepend(entry);
  }

})();

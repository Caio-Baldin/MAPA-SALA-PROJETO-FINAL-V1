// JavaScript/calendar.js
// Calendário: as ocorrências são linhas coloridas; ao clicar na linha abre modal compacto com detalhes.

(function () {
  const calendarEl = document.getElementById('calendar');
  const monthSelect = document.getElementById('view-month');
  const yearSelect = document.getElementById('view-year');
  const prevBtn = document.getElementById('prev-month');
  const nextBtn = document.getElementById('next-month');

  let currentDate = new Date();
  let activeMenuEl = null;
  let modalOverlay = null;

  function initControls() {
    const months = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    monthSelect.innerHTML = '';
    for (let i=0;i<12;i++){
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = months[i];
      monthSelect.appendChild(opt);
    }
    const cy = currentDate.getFullYear();
    yearSelect.innerHTML = '';
    for (let y = cy-3; y <= cy+10; y++) {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      yearSelect.appendChild(opt);
    }
    monthSelect.value = currentDate.getMonth();
    yearSelect.value = currentDate.getFullYear();

    monthSelect.addEventListener('change', () => { currentDate.setMonth(Number(monthSelect.value)); render(); });
    yearSelect.addEventListener('change', () => { currentDate.setFullYear(Number(yearSelect.value)); render(); });
    prevBtn.addEventListener('click', () => { currentDate.setMonth(currentDate.getMonth()-1); syncControls(); render(); });
    nextBtn.addEventListener('click', () => { currentDate.setMonth(currentDate.getMonth()+1); syncControls(); render(); });

    document.addEventListener('click', (e) => {
      if (activeMenuEl && !activeMenuEl.contains(e.target)) removeActiveMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { removeActiveMenu(); closeModal(); }
    });
  }

  function syncControls() {
    monthSelect.value = currentDate.getMonth();
    yearSelect.value = currentDate.getFullYear();
  }

  function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function endOfMonth(d) { return new Date(d.getFullYear(), d.getMonth()+1, 0); }
  function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }

  function mondayOfWeekContaining(date1) {
    const dow = (date1.getDay() + 6) % 7; // Mon=0
    return addDays(date1, -dow);
  }
  function sundayOfWeekContaining(date1) {
    const dow = (date1.getDay() + 6) % 7;
    return addDays(date1, 6 - dow);
  }

  // color helpers
  function disciplineToCssVar(discipline) {
    if (!discipline) return '--disc-default';
    return '--disc-' + discipline.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, '');
  }
  function parseCssColor(value) {
    if (!value) return null;
    const v = value.trim();
    if (!v) return null;
    if (v[0] === '#') {
      const hex = v.slice(1);
      const h = hex.length === 3 ? hex.split('').map(c=>c+c).join('') : hex;
      const num = parseInt(h,16);
      return { r: (num>>16)&255, g: (num>>8)&255, b: num&255 };
    }
    const m = v.match(/rgba?\(\s*([0-9]{1,3})\s*[, ]\s*([0-9]{1,3})\s*[, ]\s*([0-9]{1,3})/i);
    if (m) return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
    return null;
  }
  function getContrastFromCssColor(cssColorValue) {
    const c = parseCssColor(cssColorValue);
    if (!c) return '#000000';
    const [R, G, B] = [c.r/255, c.g/255, c.b/255].map(cc => (cc <= 0.03928) ? (cc/12.92) : Math.pow((cc+0.055)/1.055, 2.4));
    const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    return L > 0.5 ? '#000000' : '#ffffff';
  }

  // remove floating menu
  function removeActiveMenu() {
    if (activeMenuEl && activeMenuEl.parentNode) activeMenuEl.parentNode.removeChild(activeMenuEl);
    activeMenuEl = null;
  }

  // create and show modal overlay with details
  function openOccurrenceModal(occEl, occObject) {
    closeModal(); // close existing

    // modal overlay
    const overlay = document.createElement('div');
    overlay.className = 'occ-modal-overlay';
    overlay.tabIndex = -1;

    // modal container (size similar to card width)
    const modal = document.createElement('div');
    modal.className = 'occ-modal';

    // try to match card width
    const cardRect = occEl.getBoundingClientRect();
    const desiredWidth = Math.max(300, Math.min(window.innerWidth - 40, Math.round(cardRect.width || 360)));
    modal.style.width = desiredWidth + 'px';

    // content
    const title = document.createElement('div');
    title.className = 'occ-modal-title';
    title.textContent = occObject.courseName || 'Agendamento';

    const meta = document.createElement('div');
    meta.className = 'occ-modal-meta';
    meta.innerHTML = `<div class="discipline">${occObject.discipline || ''}</div>
                      <div class="date">${occObject.date}</div>`;

    const time = document.createElement('div');
    time.className = 'occ-modal-time';
    time.textContent = occObject.startTime ? `${occObject.startTime}${occObject.endTime ? ' – '+occObject.endTime : ''}` : 'Dia todo';

    const rooms = document.createElement('div');
    rooms.className = 'occ-modal-rooms';
    const data = Storage.load();
    const allRooms = data.rooms || [];
    const roomCodes = (occObject.roomsAssigned || []).map(id => {
      const r = allRooms.find(x=>x.id===id);
      return r ? r.code : id;
    }).join(', ');
    rooms.textContent = roomCodes ? `Salas: ${roomCodes}` : 'Sem salas atribuídas';

    const extra = document.createElement('div');
    extra.className = 'occ-modal-extra';
    extra.innerHTML = `<div>Curso ID: ${occObject.courseId || '(n/a)'}</div>`;

    // actions row (Delete one, Delete all, Close)
    const actions = document.createElement('div');
    actions.className = 'occ-modal-actions';
    const btnDeleteOne = document.createElement('button');
    btnDeleteOne.className = 'btn';
    btnDeleteOne.textContent = 'Excluir ocorrência';
    const btnDeleteAll = document.createElement('button');
    btnDeleteAll.className = 'btn';
    btnDeleteAll.textContent = 'Excluir turma (todas)';
    const btnClose = document.createElement('button');
    btnClose.className = 'btn';
    btnClose.textContent = 'Fechar';

    actions.appendChild(btnDeleteOne);
    actions.appendChild(btnDeleteAll);
    actions.appendChild(btnClose);

    // assemble modal
    modal.appendChild(title);
    modal.appendChild(meta);
    modal.appendChild(time);
    modal.appendChild(rooms);
    modal.appendChild(extra);
    modal.appendChild(actions);

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    modalOverlay = overlay;

    // position modal centered vertically; keep it visible even if card near bottom
    modal.style.maxHeight = Math.min(window.innerHeight - 80, 520) + 'px';
    modal.style.left = Math.round((window.innerWidth - desiredWidth) / 2) + 'px';
    modal.style.top = Math.round(Math.max(40, (window.innerHeight - modal.offsetHeight) / 2)) + 'px';

    // set modal color header or accent: apply bar color as accent background for title area (read CSS var)
    const varName = disciplineToCssVar(occObject.discipline);
    const docStyle = getComputedStyle(document.documentElement);
    let cssVal = docStyle.getPropertyValue(varName).trim();
    if (!cssVal) cssVal = docStyle.getPropertyValue('--disc-default').trim();
    // apply as small colored strip at top (via border-left or top strip)
    modal.style.borderTop = `6px solid ${cssVal}`;

    // compute contrast for text inside if needed
    const contrast = getContrastFromCssColor(cssVal);
    title.style.color = contrast === '#ffffff' ? '#ffffff' : '#07304b';
    // actions colors: keep default buttons

    // handlers
    function doClose() { closeModal(); }
    btnClose.addEventListener('click', doClose);

    btnDeleteOne.addEventListener('click', () => {
      const confirmed = confirm('Confirmar exclusão desta ocorrência?');
      if (!confirmed) return;
      removeSingleOccurrence(occObject.date, occObject.courseId);
      closeModal();
    });

    btnDeleteAll.addEventListener('click', () => {
      const confirmed = confirm('Confirmar exclusão de TODAS as ocorrências desta turma?');
      if (!confirmed) return;
      removeAnchoredOccurrences(occObject.courseId);
      closeModal();
    });

    // clicking outside modal closes
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });

    // focus
    btnClose.focus();
  }

  function closeModal() {
    if (modalOverlay && modalOverlay.parentNode) modalOverlay.parentNode.removeChild(modalOverlay);
    modalOverlay = null;
  }

  // menu for delete (kept for other UI flows)
  function showOccurrenceMenu(anchorEl, courseId, dateStr) {
    removeActiveMenu();
    const menu = document.createElement('div');
    menu.className = 'occ-menu';
    menu.innerHTML = `
      <button type="button" class="occ-menu-btn" data-action="delete-one">Excluir ocorrência</button>
      <button type="button" class="occ-menu-btn" data-action="delete-all">Excluir turma</button>
    `;
    document.body.appendChild(menu);
    activeMenuEl = menu;

    const rect = anchorEl.getBoundingClientRect();
    const top = rect.top + rect.height + window.scrollY + 6;
    let left = rect.left + window.scrollX;
    const menuWidthEstimate = 220;
    if (left + menuWidthEstimate > window.innerWidth - 8) left = window.innerWidth - menuWidthEstimate - 8;
    menu.style.position = 'absolute';
    menu.style.top = `${top}px`;
    menu.style.left = `${left}px`;
    menu.style.zIndex = 2000;

    menu.querySelector('[data-action="delete-one"]').addEventListener('click', () => {
      removeSingleOccurrence(dateStr, courseId);
      removeActiveMenu();
    });
    menu.querySelector('[data-action="delete-all"]').addEventListener('click', () => {
      removeAnchoredOccurrences(courseId);
      removeActiveMenu();
    });
  }

  function removeSingleOccurrence(dateStr, courseId) {
    const data = Storage.load();
    const prevLen = (data.occurrences || []).length;
    data.occurrences = (data.occurrences || []).filter(o => !(o.date === dateStr && o.courseId === courseId));
    Storage.save(data);
    if (prevLen !== (data.occurrences || []).length) {
      render();
    } else {
      alert('Nenhuma ocorrência encontrada para remover.');
    }
  }

  function removeAnchoredOccurrences(courseId) {
    const data = Storage.load();
    const prevOccLen = (data.occurrences || []).length;
    data.occurrences = (data.occurrences || []).filter(o => o.courseId !== courseId);
    const prevCoursesLen = (data.courses || []).length;
    data.courses = (data.courses || []).filter(c => c.id !== courseId);
    Storage.save(data);
    render();
    alert(`Removidas ${prevOccLen - (data.occurrences||[]).length} ocorrências e ${prevCoursesLen - (data.courses||[]).length} turmas.`);
  }

  function render() {
    removeActiveMenu();
    closeModal();

    if (!calendarEl) return;
    calendarEl.innerHTML = '';
    const startMonth = startOfMonth(currentDate);
    const endMonth = endOfMonth(currentDate);

    const gridStart = mondayOfWeekContaining(startMonth);
    const gridEnd = sundayOfWeekContaining(endMonth);

    // weekday headers
    const headers = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
    for (const h of headers) {
      const hd = document.createElement('div');
      hd.className = 'day day-header-cell';
      hd.textContent = h;
      calendarEl.appendChild(hd);
    }

    const data = Storage.load();
    const occs = data.occurrences || [];
    const rooms = data.rooms || [];
    const map = new Map();
    for (const o of occs) {
      if (!map.has(o.date)) map.set(o.date, []);
      map.get(o.date).push(o);
    }

    let d = new Date(gridStart);
    while (d <= gridEnd) {
      const dateStr = Scheduler && Scheduler.fmtYMD ? Scheduler.fmtYMD(d) : (() => {
        const y = d.getFullYear(), m = String(d.getMonth()+1).padStart(2,'0'), day = String(d.getDate()).padStart(2,'0');
        return `${y}-${m}-${day}`;
      })();

      const cell = document.createElement('div');
      cell.className = 'day';
      if (d.getMonth() !== currentDate.getMonth()) cell.classList.add('other-month');

      const header = document.createElement('div');
      header.className = 'day-header';
      header.innerHTML = `<span>${d.getDate()}</span>`;
      cell.appendChild(header);

      const list = document.createElement('div');
      list.className = 'occ-list';
      let dayOcc = map.get(dateStr) || [];

      // apply sidebar filters
      if (window.SidebarUI && typeof window.SidebarUI.getSelectedDisciplines === 'function') {
        const sel = window.SidebarUI.getSelectedDisciplines();
        if (sel && sel.size > 0) dayOcc = dayOcc.filter(o => sel.has(o.discipline));
      }

      for (const o of dayOcc) {
        const occEl = document.createElement('div');
        occEl.className = 'occ' + (o.conflict ? ' conflict' : '');
        occEl.dataset.courseId = o.courseId || '';
        occEl.dataset.date = o.date || '';
        if (o.discipline) occEl.dataset.disc = o.discipline;

        // bar
        const bar = document.createElement('div');
        bar.className = 'occ-bar';

        // resolve color var
        const varName = disciplineToCssVar(o.discipline);
        const docStyle = getComputedStyle(document.documentElement);
        let cssVal = docStyle.getPropertyValue(varName).trim();
        if (!cssVal) cssVal = docStyle.getPropertyValue('--disc-default').trim();

        if (!o.conflict) {
          bar.style.background = `var(${varName})`;
        }

        bar.setAttribute('tabindex','0');
        bar.setAttribute('role','button');
        bar.setAttribute('aria-label', `${o.courseName} — ${o.discipline || ''}`);

        // actions button (open modal or menu)
        const actions = document.createElement('button');
        actions.className = 'occ-actions';
        actions.type = 'button';
        actions.title = 'Ações';
        actions.innerText = '⋯';
        occEl.style.position = 'relative';

        // Click on bar opens modal with details
        bar.addEventListener('click', (ev) => {
          ev.stopPropagation();
          openOccurrenceModal(occEl, o);
        });
        bar.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            bar.click();
          }
        });

        // actions opens small menu as before
        actions.addEventListener('click', (ev) => {
          ev.stopPropagation();
          showOccurrenceMenu(actions, occEl.dataset.courseId, occEl.dataset.date);
        });

        occEl.appendChild(bar);
        occEl.appendChild(actions);
        list.appendChild(occEl);
      }

      if (dayOcc.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = '—';
        list.appendChild(empty);
      }

      cell.appendChild(list);
      calendarEl.appendChild(cell);
      d = addDays(d, 1);
    }
  }

  function init() {
    initControls();
    render();
  }

  window.CalendarUI = window.CalendarUI || {};
  window.CalendarUI.init = init;
  window.CalendarUI.render = render;
  window.CalendarUI.goToDate = function(d) {
    currentDate = new Date(d);
    syncControls();
    render();
  };
  window.CalendarUI._setCurrentDate = function(d) { currentDate = new Date(d); };

})();
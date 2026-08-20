// calendar/calendar.js (atualizado: adiciona menu ao clicar em agendamento para excluir ocorrência única ou ancorada)
(function () {
  const calendarEl = document.getElementById('calendar');
  const monthSelect = document.getElementById('view-month');
  const yearSelect = document.getElementById('view-year');
  const prevBtn = document.getElementById('prev-month');
  const nextBtn = document.getElementById('next-month');

  let currentDate = new Date();
  let activeMenuEl = null; // referência ao menu flutuante atual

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

    // fechar menu ao clicar fora
    document.addEventListener('click', (e) => {
      if (activeMenuEl && !activeMenuEl.contains(e.target)) removeActiveMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') removeActiveMenu();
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

  // helpers de cor (mantidos do código anterior)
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

  // Remove menu ativo, se houver
  function removeActiveMenu() {
    if (activeMenuEl && activeMenuEl.parentNode) activeMenuEl.parentNode.removeChild(activeMenuEl);
    activeMenuEl = null;
  }

  // Cria e mostra menu de ações para um pill (posiciona próximo ao elemento)
  function showOccurrenceMenu(pillEl, courseId, dateStr) {
    removeActiveMenu();

    const menu = document.createElement('div');
    menu.className = 'occ-menu';
    menu.innerHTML = `
      <button type="button" class="occ-menu-btn" data-action="delete-one">Excluir ocorrência (somente este dia)</button>
      <button type="button" class="occ-menu-btn" data-action="delete-all">Excluir turma (todas as ocorrências)</button>
    `;
    document.body.appendChild(menu);
    activeMenuEl = menu;

    // posicionar menu próximo ao pill
    const rect = pillEl.getBoundingClientRect();
    // tenta posicionar abaixo do pill; se ultrapassar a viewport, ajusta
    const top = rect.bottom + 6;
    let left = rect.left;
    // ajustar se menu sair à direita
    const menuWidthEstimate = 220;
    if (left + menuWidthEstimate > window.innerWidth - 8) left = window.innerWidth - menuWidthEstimate - 8;
    menu.style.position = 'absolute';
    menu.style.top = `${top + window.scrollY}px`;
    menu.style.left = `${left + window.scrollX}px`;
    menu.style.zIndex = 2000;

    // handlers
    menu.querySelector('[data-action="delete-one"]').addEventListener('click', () => {
      removeSingleOccurrence(dateStr, courseId);
      removeActiveMenu();
    });
    menu.querySelector('[data-action="delete-all"]').addEventListener('click', () => {
      removeAnchoredOccurrences(courseId);
      removeActiveMenu();
    });
  }

  // Remove ocorrência única (data + courseId)
  function removeSingleOccurrence(dateStr, courseId) {
    const data = Storage.load();
    const prevLen = (data.occurrences || []).length;
    data.occurrences = (data.occurrences || []).filter(o => !(o.date === dateStr && o.courseId === courseId));
    Storage.save(data);
    const removed = prevLen - data.occurrences.length;
    if (removed > 0) {
      // re-render calendar
      render();
    } else {
      alert('Nenhuma ocorrência encontrada para remover.');
    }
  }

  // Remove todas as ocorrências da turma (anchored) e remove o course da lista de cursos
  function removeAnchoredOccurrences(courseId) {
    const data = Storage.load();
    const prevOccLen = (data.occurrences || []).length;
    data.occurrences = (data.occurrences || []).filter(o => o.courseId !== courseId);
    const removedOcc = prevOccLen - data.occurrences.length;

    const prevCoursesLen = (data.courses || []).length;
    data.courses = (data.courses || []).filter(c => c.id !== courseId);
    const removedCourses = prevCoursesLen - data.courses.length;

    Storage.save(data);
    render();
    alert(`Removidas ${removedOcc} ocorrências e ${removedCourses} turmas relacionadas.`);
  }

  function render() {
    removeActiveMenu(); // garante que menu seja fechado quando re-renderiza
    calendarEl.innerHTML = '';
    const startMonth = startOfMonth(currentDate);
    const endMonth = endOfMonth(currentDate);

    const gridStart = mondayOfWeekContaining(startMonth);
    const gridEnd = sundayOfWeekContaining(endMonth);

    // header row with centered weekday names
    const headers = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
    for (const h of headers) {
      const hd = document.createElement('div');
      hd.className = 'day day-header-cell';
      hd.style.fontWeight = '600';
      hd.style.background = '#fafafa';
      hd.style.border = 'none';
      hd.style.display = 'flex';
      hd.style.justifyContent = 'center';
      hd.style.alignItems = 'center';
      hd.textContent = h;
      calendarEl.appendChild(hd);
    }

    // build a map of occurrences by date
    const data = Storage.load();
    const occs = data.occurrences || [];
    const rooms = data.rooms || [];
    const map = new Map();
    for (const o of occs) {
      if (!map.has(o.date)) map.set(o.date, []);
      map.get(o.date).push(o);
    }

    // iterate days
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
      // aplicar filtro da sidebar (se existir)
        if (window.SidebarUI && typeof window.SidebarUI.getSelectedDisciplines === 'function') {
        const sel = window.SidebarUI.getSelectedDisciplines();
      // se Set vazio: mostrar nada; se null->mostrar todos
        dayOcc = dayOcc.filter(o => sel.size === 0 ? false : sel.has(o.discipline));
}
      for (const o of dayOcc) {
        const pill = document.createElement('div');
        pill.className = 'occ' + (o.conflict ? ' conflict' : '');

        // identificar pill para ações
        pill.dataset.courseId = o.courseId || '';
        pill.dataset.date = o.date || '';

        // aplicar cor via CSS var
        const varName = disciplineToCssVar(o.discipline);
        const docStyle = getComputedStyle(document.documentElement);
        let cssVal = docStyle.getPropertyValue(varName).trim();
        if (!cssVal) cssVal = docStyle.getPropertyValue('--disc-default').trim();

        if (!o.conflict) {
          pill.style.background = `var(${varName})`;
          const contrast = getContrastFromCssColor(cssVal);
          pill.style.color = contrast;
          const parsed = parseCssColor(cssVal);
          if (parsed) {
            pill.style.border = `1px solid rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, 0.18)`;
            pill.style.boxShadow = '0 6px 16px rgba(8,24,48,0.06)';
          }
        }

        const left = document.createElement('div');
        left.className = 'left';
        const right = document.createElement('div');
        right.className = 'right';

        left.innerHTML = `<div style="font-weight:700">${o.courseName}</div><div style="font-size:12px;color:var(--muted)">${o.discipline || ''}</div>`;
        const timeTxt = o.startTime ? `${o.startTime}${o.endTime ? '–'+o.endTime : ''}` : '';
        const roomCodes = (o.roomsAssigned || []).map(id => {
          const r = rooms.find(x=>x.id===id);
          return r ? r.code : id;
        }).join(', ');
        right.textContent = `${timeTxt}${roomCodes ? ' • '+roomCodes : ''}`;

        if (o.conflict) {
          pill.style.background = '';
          pill.style.color = '';
          pill.style.border = '';
          pill.style.boxShadow = '';
        }

        pill.appendChild(left);
        pill.appendChild(right);

        // clique para abrir menu de ações
        pill.addEventListener('click', (ev) => {
          ev.stopPropagation();
          showOccurrenceMenu(pill, pill.dataset.courseId, pill.dataset.date);
        });

        list.appendChild(pill);
      }

      if (dayOcc.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'small-muted';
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
})();
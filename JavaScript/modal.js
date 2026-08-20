// modal/modal.js
// Modal (single panel) com toggle de ancoragem.
// Se ancorado = repete os dias selecionados durante TODO o período.
// Se não ancorado = gera apenas para o mês inicial.
// Compatível com Storage (global) e Scheduler (global).

(function () {
  const modalRoot = document.getElementById('modal-root');

  function openNewCourseModal(onSaveCallback) {
    if (!modalRoot) {
      console.error('Modal root não encontrado (#modal-root)');
      return;
    }

    const dataStore = Storage.load();
    const rooms = dataStore.rooms || [];

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="Criar nova turma">
        <div class="modal-body" style="max-height:520px; overflow:auto;">
          <h2 style="margin-top:0;margin-bottom:12px;">Criar Nova Turma</h2>

          <div class="form-row">
            <label>Disciplina</label>
            <div class="field">
              <select id="fld-discipline">
                <option value="">-- selecione --</option>
                <option>Dermatologia</option>
                <option>Endocrinologia</option>
                <option>Nutrologia</option>
                <option>Neuropediatria</option>
                <option>Oftalmologia</option>
                <option>Pediatria</option>
                <option>Psiquiatria</option>
              </select>
            </div>
          </div>

          <div class="form-row">
            <label>Nome da turma</label>
            <div class="field"><input id="fld-name" type="text" placeholder="Turma A"></div>
          </div>

          <div class="form-row">
            <label>N° de alunos</label>
            <div class="field"><input id="fld-students" type="number" min="0" value="10"></div>
          </div>

          <div class="form-row">
            <label>Escolher Sala (preferencial)</label>
            <div class="field">
              <div class="radio-group">
                ${rooms.map((r,i)=>`<label style="margin-right:12px;"><input type="radio" name="room" value="${r.id}" ${i===0 ? 'checked' : ''}> ${r.code}</label>`).join('')}
              </div>
              <div class="small-muted">Sala preferencial (o sistema aloca conforme capacidade e disponibilidade).</div>
            </div>
          </div>

          <div class="form-row">
            <label>Período</label>
            <div class="field">
              <input id="fld-start" type="date"> &nbsp; até &nbsp; <input id="fld-end" type="date">
            </div>
          </div>

          <div class="form-row" style="align-items:flex-start;">
            <label>Quais dias</label>
            <div class="field">
              <div class="weekdays" id="weekdays-group" role="group" aria-label="Seleção de dias da semana">
                <button type="button" class="day-btn" data-day="0" aria-pressed="false">Seg</button>
                <button type="button" class="day-btn" data-day="1" aria-pressed="false">Ter</button>
                <button type="button" class="day-btn" data-day="2" aria-pressed="false">Qua</button>
                <button type="button" class="day-btn" data-day="3" aria-pressed="false">Qui</button>
                <button type="button" class="day-btn" data-day="4" aria-pressed="false">Sex</button>
                <button type="button" class="day-btn" data-day="5" aria-pressed="false">Sáb</button>
                <button type="button" class="day-btn" data-day="6" aria-pressed="false">Dom</button>
              </div>
              <div class="small-muted" style="margin-top:6px;">Marque os dias da semana que a turma precisará — o sistema usará exatamente esses dias.</div>
            </div>
          </div>

          <div class="form-row">
            <label>Ancorar</label>
            <div class="field">
              <button type="button" id="btn-anchor-toggle" class="day-btn" aria-pressed="false">Ancorar: Não</button>
              <div class="small-muted" style="margin-top:6px;">Ative para repetir os dias selecionados nos próximos meses até o fim do período.</div>
            </div>
          </div>

          <div class="form-row">
            <label>Horário início</label>
            <div class="field"><input id="fld-start-time" type="time" value="19:00"></div>
          </div>

          <div class="form-row">
            <label>Horário fim</label>
            <div class="field"><input id="fld-end-time" type="time" value="22:00"></div>
          </div>

          <div id="modal-preview" class="small-muted" style="margin-top:8px;">Preencha os campos e clique em "Verificar Disponibilidade".</div>
        </div>

        <div class="modal-footer" style="padding:12px;">
          <button id="btn-check" class="btn">Verificar Disponibilidade</button>
          <button id="btn-clear" class="btn">Limpar dias salvos</button>
          <button id="btn-cancel" class="btn">Cancelar</button>
          <button id="btn-save" class="btn primary">Salvar Turma</button>
        </div>
      </div>
    `;

    modalRoot.appendChild(modal);

    // definir datas padrão
    const today = new Date();
    const startInput = modal.querySelector('#fld-start');
    const endInput = modal.querySelector('#fld-end');
    const y = today.getFullYear(), m = String(today.getMonth()+1).padStart(2,'0'), d = String(today.getDate()).padStart(2,'0');
    startInput.value = `${y}-${m}-${d}`;
    endInput.value = `${y+1}-${m}-${d}`;

    // handlers
    function close() { modalRoot.removeChild(modal); }
    modal.querySelector('#btn-cancel').addEventListener('click', close);

    // day buttons behavior
    const dayButtons = Array.from(modal.querySelectorAll('.day-btn')).filter(b => b.id !== 'btn-anchor-toggle');
    dayButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const isActive = btn.classList.toggle('active');
        btn.setAttribute('aria-pressed', String(isActive));
      });
    });

    // anchor toggle behavior
    const anchorBtn = modal.querySelector('#btn-anchor-toggle');
    anchorBtn.addEventListener('click', () => {
      const active = anchorBtn.classList.toggle('active');
      anchorBtn.setAttribute('aria-pressed', String(active));
      anchorBtn.textContent = active ? 'Ancorar: Sim' : 'Ancorar: Não';
    });

    // verificar disponibilidade
    modal.querySelector('#btn-check').addEventListener('click', () => {
      const schedule = collectForm();
      if (!validate(schedule)) return;
      const data = Storage.load();
      const existing = data.occurrences || [];
      const roomsLocal = data.rooms || rooms;
      const occ = Scheduler.generateOccurrences(schedule, existing, roomsLocal);
      const conflicts = occ.filter(o => o.conflict);
      const previewEl = modal.querySelector('#modal-preview');
      let sample = occ.slice(0,8).map(o=>`${o.date} ${o.startTime ? o.startTime+'-'+o.endTime : ''} ${ o.roomsAssigned.length ? 'Sala(s): '+o.roomsAssigned.join(',') : 'SEM SALA' }${o.conflict ? ' (CONFLITO)':''}`).join('\n');
      previewEl.textContent = `Geradas ${occ.length} ocorrências. Conflitos: ${conflicts.length}.\n` + sample;
    });

    // limpar ocorrências/cursos (botão)
    modal.querySelector('#btn-clear').addEventListener('click', () => {
      const name = modal.querySelector('#fld-name').value.trim();
      const discipline = modal.querySelector('#fld-discipline').value.trim();

      const data = Storage.load();
      if (!name && !discipline) {
        const ok = confirm('Você não preencheu disciplina nem nome da turma. Deseja apagar TODOS os cursos e ocorrências (ação irreversível)?');
        if (!ok) return;
        data.courses = [];
        data.occurrences = [];
        Storage.save(data);
        if (typeof onSaveCallback === 'function') onSaveCallback();
        modal.querySelector('#modal-preview').textContent = 'Todos os dados removidos.';
        return;
      }

      if (name) {
        const prevCoursesLen = (data.courses || []).length;
        data.courses = (data.courses || []).filter(c => c.courseName !== name);
        const prevOccLen = (data.occurrences || []).length;
        data.occurrences = (data.occurrences || []).filter(o => o.courseName !== name);
        Storage.save(data);
        modal.querySelector('#modal-preview').textContent = `Removidas ${(prevCoursesLen - data.courses.length)} turmas e ${(prevOccLen - data.occurrences.length)} ocorrências com nome "${name}".`;
        if (typeof onSaveCallback === 'function') onSaveCallback();
        return;
      }

      if (discipline) {
        const prevCoursesLen = (data.courses || []).length;
        data.courses = (data.courses || []).filter(c => c.discipline !== discipline);
        const prevOccLen = (data.occurrences || []).length;
        data.occurrences = (data.occurrences || []).filter(o => o.discipline !== discipline);
        Storage.save(data);
        modal.querySelector('#modal-preview').textContent = `Removidas ${(prevCoursesLen - data.courses.length)} turmas e ${(prevOccLen - data.occurrences.length)} ocorrências da disciplina "${discipline}".`;
        if (typeof onSaveCallback === 'function') onSaveCallback();
        return;
      }
    });

    // salvar turma
    modal.querySelector('#btn-save').addEventListener('click', () => {
      const schedule = collectForm();
      if (!validate(schedule)) return;
      const data = Storage.load();
      const existing = data.occurrences || [];
      const roomsLocal = data.rooms || rooms;
      const occ = Scheduler.generateOccurrences(schedule, existing, roomsLocal);

      // persistir curso e ocorrências
      data.courses = data.courses || [];
      data.occurrences = data.occurrences || [];
      data.courses.push({
        id: schedule.id,
        courseName: schedule.courseName,
        discipline: schedule.discipline,
        students: schedule.students
      });
      for (const o of occ) {
        data.occurrences.push({
          date: o.date,
          courseId: o.courseId,
          courseName: o.courseName,
          roomsAssigned: o.roomsAssigned,
          conflict: o.conflict,
          startTime: o.startTime,
          endTime: o.endTime,
          discipline: o.discipline || ''
        });
      }
      Storage.save(data);
      close();
      if (typeof onSaveCallback === 'function') onSaveCallback();
    });

    // coletar dados do formulário
    function collectForm() {
      const discipline = modal.querySelector('#fld-discipline').value.trim();
      const name = modal.querySelector('#fld-name').value.trim() || `${discipline} Turma`;
      const students = Number(modal.querySelector('#fld-students').value) || 0;
      const startDate = modal.querySelector('#fld-start').value;
      const endDate = modal.querySelector('#fld-end').value;
      const selectedWeekdays = dayButtons.filter(b => b.classList.contains('active')).map(b => Number(b.dataset.day));
      const anchorToggle = !!anchorBtn.classList.contains('active'); // true => repeat for full period
      const roomPref = modal.querySelector('input[name="room"]:checked')?.value || null;
      const startTime = modal.querySelector('#fld-start-time').value || null;
      const endTime = modal.querySelector('#fld-end-time').value || null;
      return {
        id: 'c-' + Date.now(),
        courseName: name,
        discipline,
        students,
        startDate,
        endDate,
        weekdays: selectedWeekdays,
        anchor: anchorToggle, // boolean
        roomPref,
        startTime,
        endTime
      };
    }

    function validate(sch) {
      if (!sch.discipline) { alert('Informe a disciplina'); return false; }
      if (!sch.startDate || !sch.endDate) { alert('Informe período'); return false; }
      if (new Date(sch.endDate) < new Date(sch.startDate)) { alert('Data final menor que inicial'); return false; }
      if (!Array.isArray(sch.weekdays) || sch.weekdays.length === 0) { alert('Selecione ao menos um dia da semana'); return false; }
      if (sch.startTime && sch.endTime && sch.endTime <= sch.startTime) { alert('Horário final deve ser maior que início'); return false; }
      return true;
    }
  }

  // expõe no global (compatibilidade com app.js)
  window.UI = window.UI || {};
  window.UI.openNewCourseModal = openNewCourseModal;
})();
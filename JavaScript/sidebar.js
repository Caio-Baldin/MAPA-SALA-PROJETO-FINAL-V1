// JavaScript/sidebar.js
// Sidebar: mini-calendar + lista de disciplinas (defensivo).
(function () {
  try {
    const DEFAULT_DISCIPLINES = ['Dermatologia','Endocrinologia','Nutrologia','Neuropediatria','Oftalmologia','Pediatria','Psiquiatria'];

    function disciplineToCssVar(discipline) {
      if (!discipline) return '--disc-default';
      return '--disc-' + discipline.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, '');
    }

    // mini-calendar component (defensivo)
    const mini = {
      currentDate: new Date(),
      selectedDate: null,
      init() {
        this.el = document.getElementById('mini-calendar');
        this.header = document.getElementById('mini-month-year');
        this.btnPrev = document.getElementById('mini-prev');
        this.btnNext = document.getElementById('mini-next');

        if (!this.el) return;
        if (this.btnPrev) this.btnPrev.addEventListener('click', () => { this.currentDate.setMonth(this.currentDate.getMonth() - 1); this.render(); });
        if (this.btnNext) this.btnNext.addEventListener('click', () => { this.currentDate.setMonth(this.currentDate.getMonth() + 1); this.render(); });

        this.render();
      },
      render() {
        if (!this.el) return;
        this.el.innerHTML = '';
        const months = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
        const m = this.currentDate.getMonth();
        const y = this.currentDate.getFullYear();
        if (this.header) this.header.textContent = `${months[m]} ${y}`;

        const first = new Date(y, m, 1);
        const dow = (first.getDay() + 6) % 7;
        const gridStart = new Date(first);
        gridStart.setDate(first.getDate() - dow);

        const today = new Date();
        let d = new Date(gridStart);
        for (let i = 0; i < 42; i++) {
          const cell = document.createElement('div');
          cell.className = 'mini-day';
          if (d.getMonth() !== m) cell.classList.add('other-month');
          const isToday = (d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate());
          if (isToday) cell.classList.add('today');

          cell.textContent = d.getDate();
          const dateStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
          cell.dataset.date = dateStr;

          cell.addEventListener('click', () => {
            this.selectedDate = new Date(d);
            try {
              if (window.CalendarUI && typeof window.CalendarUI.goToDate === 'function') {
                window.CalendarUI.goToDate(new Date(d));
              } else if (window.CalendarUI && typeof window.CalendarUI._setCurrentDate === 'function') {
                window.CalendarUI._setCurrentDate(new Date(d));
                if (typeof window.CalendarUI.render === 'function') window.CalendarUI.render();
              }
            } catch (e) {
              console.warn('Mini-calendar: erro ao tentar navegar calendário principal', e);
            }
            this.render();
          });

          this.el.appendChild(cell);
          d.setDate(d.getDate() + 1);
        }

        if (this.selectedDate) {
          const nodes = this.el.querySelectorAll('.mini-day');
          nodes.forEach(n => {
            if (n.dataset.date === `${this.selectedDate.getFullYear()}-${String(this.selectedDate.getMonth()+1).padStart(2,'0')}-${String(this.selectedDate.getDate()).padStart(2,'0')}`) {
              n.classList.add('selected');
            } else n.classList.remove('selected');
          });
        }
      }
    };

    // sidebar filters
    const sidebar = {
      selected: new Set(),
      disciplinesList: [],
      container: null,
      init() {
        this.container = document.getElementById('disc-list');
        this.buildDisciplinesList();
        this.renderDisciplines();
        mini.init();
        if (window.CalendarUI && typeof window.CalendarUI.render === 'function') window.CalendarUI.render();
      },
      buildDisciplinesList() {
        let data = null;
        try { data = (typeof Storage !== 'undefined' && Storage.load) ? Storage.load() : null; } catch(e){ data = null; }
        const found = [];
        if (data && Array.isArray(data.courses)) {
          for (const c of data.courses) {
            if (c && c.discipline && !found.includes(c.discipline)) found.push(c.discipline);
          }
        }
        const out = [];
        const seen = new Set();
        for (const d of DEFAULT_DISCIPLINES) { out.push(d); seen.add(d); }
        for (const f of found) { if (!seen.has(f)) { out.push(f); seen.add(f); } }
        this.disciplinesList = out.length ? out : DEFAULT_DISCIPLINES.slice();
      },
      renderDisciplines() {
        if (!this.container) return;
        this.container.innerHTML = '';
        this.selected.clear();
        for (const disc of this.disciplinesList) {
          const item = document.createElement('label');
          item.className = 'disc-item';
          item.title = disc;
          const sw = document.createElement('span');
          sw.className = 'disc-swatch';
          sw.style.background = `var(${disciplineToCssVar(disc)})`;

          const label = document.createElement('span');
          label.className = 'disc-label';
          label.textContent = disc;

          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.checked = true;
          chk.className = 'disc-checkbox';
          chk.dataset.discipline = disc;

          item.appendChild(sw);
          item.appendChild(label);
          item.appendChild(chk);

          this.container.appendChild(item);

          this.selected.add(disc);

          chk.addEventListener('change', (e) => {
            const dname = e.target.dataset.discipline;
            if (e.target.checked) {
              this.selected.add(dname);
              label.classList.remove('off');
            } else {
              this.selected.delete(dname);
              label.classList.add('off');
            }
            if (window.CalendarUI && typeof window.CalendarUI.render === 'function') window.CalendarUI.render();
          });

          item.addEventListener('click', (ev) => {
            if (ev.target === chk) return;
            chk.checked = !chk.checked;
            chk.dispatchEvent(new Event('change'));
          });
        }
      },
      getSelectedDisciplines() {
        return new Set(this.selected);
      },
      refresh: function() {
        this.buildDisciplinesList();
        this.renderDisciplines();
        if (window.CalendarUI && typeof window.CalendarUI.render === 'function') window.CalendarUI.render();
      }
    };

    window.SidebarUI = {
      init: () => sidebar.init(),
      getSelectedDisciplines: () => sidebar.getSelectedDisciplines(),
      mini,
      refresh: () => sidebar.refresh()
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { setTimeout(() => { try { window.SidebarUI.init(); } catch(e){ console.error(e); } }, 40); });
    } else {
      setTimeout(() => { try { window.SidebarUI.init(); } catch(e){ console.error(e); } }, 40);
    }

  } catch (err) {
    console.error('sidebar.js: erro na inicialização', err);
  }
})();
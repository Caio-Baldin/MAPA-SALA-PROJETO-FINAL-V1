// scheduler/scheduler.js
// Scheduler com checagem de conflitos por horário (startTime/endTime).
// Garante que múltiplas turmas possam existir no mesmo dia se os horários não conflitam.

const Scheduler = (function () {

  // helpers de data (strings YYYY-MM-DD)
  function parseYMD(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1]-1, p[2]); }
  function fmtYMD(d) {
    const y = d.getFullYear(), m = String(d.getMonth()+1).padStart(2,'0'), day = String(d.getDate()).padStart(2,'0');
    return `${y}-${m}-${day}`;
  }
  function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }

  // retorna array de months entre start e end inclusive: [{y, m}]
  function monthsBetween(start, end) {
    const res = [];
    const cur = new Date(start.getFullYear(), start.getMonth(), 1);
    const last = new Date(end.getFullYear(), end.getMonth(), 1);
    while (cur <= last) {
      res.push({ y: cur.getFullYear(), m: cur.getMonth() });
      cur.setMonth(cur.getMonth() + 1);
    }
    return res;
  }

  // gera todas as datas que caem em weekdays entre start e end (sem âncora)
  // weekdays: Monday=0..Sunday=6 (interno do protótipo)
  function generateWeeklyDates(start, end, weekdays) {
    const out = [];
    let d = new Date(start);
    while (d <= end) {
      const dow = (d.getDay() + 6) % 7; // converter JS 0=Dom -> Mon=0
      if (weekdays.includes(dow)) out.push(new Date(d));
      d = addDays(d, 1);
    }
    return out;
  }

  function mondayOfWeekContaining(date1) {
    const dow = (date1.getDay() + 6) % 7; // Monday=0
    return addDays(date1, -dow);
  }

  // gera datas ancoradas na "primeira semana do mês" (semana que contém o dia 1)
  function generateFirstWeekDates(start, end, weekdays) {
    const out = [];
    const months = monthsBetween(start, end);
    for (const {y, m} of months) {
      const firstOfMonth = new Date(y, m, 1);
      const weekStart = mondayOfWeekContaining(firstOfMonth); // Monday..Sunday
      for (let i=0;i<7;i++) {
        const day = addDays(weekStart, i);
        if (day.getMonth() !== m) continue;
        const dow = (day.getDay() + 6) % 7;
        if (weekdays.includes(dow) && day >= start && day <= end) out.push(new Date(day));
      }
    }
    return out;
  }

  // gera datas ancoradas na "primeira ocorrência do weekday no mês" (opção legacy)
  function generateFirstWeekdayDates(start, end, weekdays) {
    const out = [];
    const months = monthsBetween(start, end);
    for (const {y, m} of months) {
      for (const w of weekdays) {
        let d = new Date(y, m, 1);
        while (((d.getDay() + 6) % 7) !== w) d = addDays(d, 1);
        if (d >= start && d <= end) out.push(new Date(d));
      }
    }
    out.sort((a,b)=>a-b);
    return out;
  }

  // fallback: compute weekdays from count (if needed) - kept for legacy
  function computeWeekdaysFromCount(daysPerWeek, distribution) {
    const n = Math.max(1, Math.min(7, Number(daysPerWeek) || 1));
    if (n === 7) return [0,1,2,3,4,5,6];
    if (distribution === 'consecutive') {
      return Array.from({length:n}, (_,i)=>i);
    } else {
      const res = new Set();
      const interval = 7 / n;
      for (let i=0;i<n;i++) {
        let idx = Math.round(i * interval);
        if (idx > 6) idx = 6;
        while (res.has(idx)) idx = (idx + 1) % 7;
        res.add(idx);
      }
      return Array.from(res).sort((a,b)=>a-b);
    }
  }

  // --- Helpers de horário ---
  // converte "HH:MM" para minutos desde meia-noite
  function timeToMinutes(t) {
    if (!t) return null;
    const parts = String(t).split(':').map(Number);
    if (parts.length < 2) return null;
    return parts[0] * 60 + parts[1];
  }

  // verifica se dois intervalos [s1,e1) e [s2,e2) se sobrepõem
  // valores em minutos. Se algum for null -> trata como ocupação dia inteiro e considera overlap.
  function intervalsOverlap(s1, e1, s2, e2) {
    if (s1 === null || e1 === null || s2 === null || e2 === null) {
      // algum sem horário definido => considera conflito (ocupação full-day)
      return true;
    }
    return (s1 < e2) && (s2 < e1);
  }

  // --- Alocação considerando horários ---
  // dates: array de Date objects
  // schedule: objeto com startTime/endTime (strings "HH:MM" ou null), students, roomPref, reserveAllRooms flag
  // existingOccurrencesByDate: Map(dateStr => array of existing occurrences (each with roomsAssigned, startTime, endTime) )
  // rooms: [{id, code, capacity}]
  function allocateOccurrences(dates, schedule, existingOccurrencesByDate, rooms) {
    const out = [];

    // convert schedule time to minutes once
    const schStart = timeToMinutes(schedule.startTime);
    const schEnd = timeToMinutes(schedule.endTime);

    for (const d of dates) {
      const dateStr = fmtYMD(d);
      const already = existingOccurrencesByDate.get(dateStr) || [];

      // build map roomId => list of intervals (minutes) already booked on that room for this date
      const roomBookedIntervals = new Map();
      for (const r of rooms) roomBookedIntervals.set(r.id, []);
      for (const ex of already) {
        const exStart = timeToMinutes(ex.startTime);
        const exEnd = timeToMinutes(ex.endTime);
        const assigned = ex.roomsAssigned || [];
        for (const rid of assigned) {
          if (!roomBookedIntervals.has(rid)) roomBookedIntervals.set(rid, []);
          roomBookedIntervals.get(rid).push([exStart, exEnd]);
        }
      }

      // helper: check if a room is free for schedule interval
      function isRoomFreeAtInterval(roomId) {
        const intervals = roomBookedIntervals.get(roomId) || [];
        for (const [a,b] of intervals) {
          if (intervalsOverlap(a,b, schStart, schEnd)) return false;
        }
        return true;
      }

      const roomsAssigned = [];
      const students = schedule.students || 0;

      // gather free rooms at that time
      const freeRooms = rooms.filter(r => isRoomFreeAtInterval(r.id));

      if (schedule.reserveAllRooms) {
        // reserve all free rooms for that time
        for (const r of freeRooms) roomsAssigned.push(r.id);
      } else {
        // allocate pref if provided and free
        if (students <= 0) {
          if (freeRooms.length > 0) roomsAssigned.push(freeRooms[0].id);
        } else {
          // try prefer roomPref if it fits and is free
          let prefUsed = false;
          if (schedule.roomPref) {
            const prefRoom = freeRooms.find(r => r.id === schedule.roomPref);
            if (prefRoom) {
              if (prefRoom.capacity >= students) {
                roomsAssigned.push(prefRoom.id);
                prefUsed = true;
              } else {
                // use pref plus additional free rooms until capacity reached
                roomsAssigned.push(prefRoom.id);
                let sum = prefRoom.capacity;
                for (const r of freeRooms) {
                  if (r.id === prefRoom.id) continue;
                  roomsAssigned.push(r.id);
                  sum += r.capacity;
                  if (sum >= students) break;
                }
                prefUsed = true;
              }
            }
          }

          if (!prefUsed) {
            // try single free room that fits
            const fit = freeRooms.find(r => r.capacity >= students);
            if (fit) {
              roomsAssigned.push(fit.id);
            } else {
              // combine free rooms until capacity satisfied
              let sum = 0;
              for (const r of freeRooms) {
                roomsAssigned.push(r.id);
                sum += r.capacity;
                if (sum >= students) break;
              }
            }
          }
        }
      }

      const totalCap = roomsAssigned.reduce((s, id) => s + (rooms.find(r=>r.id===id)?.capacity||0), 0);
      const conflict = (roomsAssigned.length === 0) || (totalCap < students);

      // mark these rooms as booked for this date/time in our local map so subsequent allocations in same run consider them
      for (const rid of roomsAssigned) {
        if (!roomBookedIntervals.has(rid)) roomBookedIntervals.set(rid, []);
        roomBookedIntervals.get(rid).push([schStart, schEnd]);
      }

      out.push({
        date: dateStr,
        courseId: schedule.id,
        courseName: schedule.courseName,
        roomsAssigned,
        conflict,
        startTime: schedule.startTime || null,
        endTime: schedule.endTime || null,
        discipline: schedule.discipline || ''
      });
    }
    return out;
  }

  // util: end of month date
  function endOfMonthDate(d) {
    return new Date(d.getFullYear(), d.getMonth()+1, 0);
  }

  // public generateOccurrences
  function generateOccurrences(schedule, existingOccurrences, rooms) {
    // prefer explicit weekdays
    let weekdays = Array.isArray(schedule.weekdays) && schedule.weekdays.length ? schedule.weekdays.slice() : null;
    if ((!weekdays || weekdays.length === 0) && schedule.daysPerWeek) {
      weekdays = computeWeekdaysFromCount(schedule.daysPerWeek, schedule.distribution || 'consecutive');
    }
    if (!weekdays || weekdays.length === 0) return [];

    const start = parseYMD(schedule.startDate);
    let end = parseYMD(schedule.endDate);

    // interpret anchor logic (legacy strings or boolean)
    const anchorVal = schedule.anchor;
    const usingLegacyFirstWeek = (anchorVal === 'first_week');
    const usingLegacyFirstWeekday = (anchorVal === 'first_weekday');

    if (anchorVal === false || anchorVal === 'none' || anchorVal === undefined || anchorVal === null) {
      // limit to end of start month
      const limited = endOfMonthDate(start);
      if (limited < end) end = limited;
    } else {
      // anchor true or legacy strings -> keep end as provided
      // no-op
    }

    let dates = [];

    // If legacy anchors specified, honor them (monthly patterns)
    if (usingLegacyFirstWeek) {
      dates = generateFirstWeekDates(start, end, weekdays);
    } else if (usingLegacyFirstWeekday) {
      dates = generateFirstWeekdayDates(start, end, weekdays);
    } else {
      // default weekly recurrence across [start..end]
      dates = generateWeeklyDates(start, end, weekdays);
    }

    // prepare existing map
    const map = new Map();
    for (const o of existingOccurrences || []) {
      if (!map.has(o.date)) map.set(o.date, []);
      map.get(o.date).push(o);
    }
    const allocated = allocateOccurrences(dates, schedule, map, rooms);
    return allocated;
  }

  return {
    generateOccurrences,
    fmtYMD
  };
})();
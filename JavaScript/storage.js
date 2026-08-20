// simples camada localStorage para protótipo
const Storage = (function () {
  const KEY = 'protocal_calendar_v1';

  function load() {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { courses: [], occurrences: [], rooms: defaultRooms() };
    try { return JSON.parse(raw); } catch { return { courses: [], occurrences: [], rooms: defaultRooms() }; }
  }

  function save(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  function defaultRooms() {
    // 2 salas com códigos S01 e S02
    return [
      { id: 's01', code: 'S01', name: 'Sala S01', capacity: 20 },
      { id: 's02', code: 'S02', name: 'Sala S02', capacity: 20 }
    ];
  }

  return { load, save, defaultRooms };
})();
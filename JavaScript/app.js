// inicialização e ligação de UI
document.addEventListener('DOMContentLoaded', () => {
  // inicializa storage defaults se vazio
  const data = Storage.load();
  if (!data.rooms) { data.rooms = Storage.defaultRooms(); Storage.save(data); }

  // iniciar calendário
  CalendarUI.init();

  document.getElementById('new-course-btn').addEventListener('click', () => {
    UI.openNewCourseModal(() => {
      CalendarUI.render();
    }, Storage.load().rooms);
  });

  // render inicial
  CalendarUI.render();
});
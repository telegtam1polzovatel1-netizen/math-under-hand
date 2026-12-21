/* Математика под рукой — логика интерфейса */

const { courses, lessons, books } = window.MATH_DATA;
const practice = window.MATH_PRACTICE || {};

// Состояние приложения и сохранённые предпочтения
const page = document.getElementById('appPage');
const searchInput = document.getElementById('searchInput');
const toastNode = document.getElementById('toast');

let view = 'home';
let currentLesson = null;
let selectedCourse = 'all';
let savedLessons = new Set(readArray('mathSaved'));
let completedLessons = new Set(readArray('mathDone'));
let theme = readPreference('mathTheme', 'light');
let holidayMode = readPreference('mathHoliday', 'off') === 'on';

function readArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch (_) {
    return [];
  }
}

function readPreference(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch (_) {
    return fallback;
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (_) {
    // Встроенный предпросмотр может блокировать хранилище; интерфейс всё равно работает.
  }
}

function persistProgress() {
  savePreference('mathSaved', JSON.stringify([...savedLessons]));
  savePreference('mathDone', JSON.stringify([...completedLessons]));
  updateSavedCount();
}

function escapeHTML(value) {
  return String(value).replace(/[&<>\"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

// Кроссбраузерная запись предела: условие располагается под lim через обычную HTML-разметку.
function formatMathText(value) {
  const source = String(value);
  const pattern = /lim\(([^)]+)\)/g;
  let result = '';
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(source))) {
    result += escapeHTML(source.slice(lastIndex, match.index));
    const condition = match[1].trim();
    const arrow = condition.indexOf('→');
    let subscript = escapeHTML(condition);
    if (arrow > 0) {
      const variable = condition.slice(0, arrow).trim();
      const target = condition.slice(arrow + 1).trim();
      subscript = `${escapeHTML(variable)}<span class="limit-arrow">→</span>${escapeHTML(target)}`;
    }
    result += `<span class="limit-notation" role="math" aria-label="предел при ${escapeHTML(condition)}"><span class="limit-operator">lim</span><span class="limit-sub">${subscript}</span></span>`;
    lastIndex = pattern.lastIndex;
  }

  return result + escapeHTML(source.slice(lastIndex));
}

function showToast(message) {
  toastNode.textContent = message;
  toastNode.classList.add('show');
  window.setTimeout(() => toastNode.classList.remove('show'), 2100);
}

function findCourseName(courseId) {
  return courses.find(course => course.id === courseId)?.name || '';
}

function topicWord(count) {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return 'тем';
  if (last === 1) return 'тема';
  if (last >= 2 && last <= 4) return 'темы';
  return 'тем';
}

function updateSavedCount() {
  const count = document.getElementById('savedCount');
  if (count) count.textContent = savedLessons.size;
  document.querySelectorAll('[data-view="books"] .nav-count').forEach(node => {
    node.textContent = books.length;
  });
}

// Внешний вид: светлая/тёмная тема и праздничное оформление
function applyAppearance() {
  document.body.dataset.theme = theme;
  document.body.dataset.holiday = holidayMode ? 'on' : 'off';
  const themeButton = document.getElementById('themeToggle');
  if (themeButton) {
    themeButton.textContent = theme === 'dark' ? '☀' : '☾';
    themeButton.setAttribute('aria-label', theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  }
}

function setTheme(nextTheme) {
  theme = nextTheme;
  savePreference('mathTheme', theme);
  applyAppearance();
  if (view === 'settings') renderSettings();
}

function toggleTheme() {
  setTheme(theme === 'dark' ? 'light' : 'dark');
}

function setHolidayMode(enabled) {
  holidayMode = enabled;
  savePreference('mathHoliday', holidayMode ? 'on' : 'off');
  applyAppearance();
  if (view === 'settings') renderSettings();
  showToast(holidayMode ? 'Новогодний режим включён 🎄' : 'Новогодний режим выключен');
}

// Навигация и общие элементы списка тем
function updateNavigation() {
  document.querySelectorAll('[data-view]').forEach(button => {
    const activeView = view === 'reader' ? 'courses' : view;
    button.classList.toggle('active', button.dataset.view === activeView);
  });

  const labels = {
    home: 'Главная', courses: 'Все курсы', saved: 'Закладки',
    books: 'Книги', search: 'Поиск', settings: 'Настройки', reader: 'Материал'
  };
  const label = labels[view] || 'Главная';
  const detail = currentLesson ? `　/　${escapeHTML(currentLesson.title)}` : '　/　Математика под рукой';
  document.getElementById('crumb').innerHTML = `<b>${label}</b>${detail}`;
}

function topicRow(lesson) {
  const isSaved = savedLessons.has(lesson.id);
  const isDone = completedLessons.has(lesson.id);
  return `
    <div class="topic-row" data-topic="${lesson.id}">
      <div class="topic-symbol ${lesson.symbol.length > 2 ? 'topic-symbol-word' : ''}">${lesson.symbol}</div>
      <div class="topic-row-main">
        <b>${escapeHTML(lesson.title)}${isDone ? '　✓' : ''}</b>
        <small>${escapeHTML(findCourseName(lesson.course))} · 8 минут</small>
      </div>
      <button class="bookmark-btn ${isSaved ? 'saved' : ''}" data-save="${lesson.id}" aria-label="${isSaved ? 'Убрать из' : 'Добавить в'} закладки">${isSaved ? '★' : '☆'}</button>
      <span class="topic-arrow">›</span>
    </div>`;
}

function renderHome() {
  const completedCount = lessons.filter(lesson => completedLessons.has(lesson.id)).length;
  page.innerHTML = `
    <div class="welcome">
      <div><h1>Привет, давай разберёмся 👋</h1><p>Немного математики сегодня — уверенность на экзамене завтра.</p></div>
      <div class="welcome-date">Твоя учебная среда</div>
    </div>
    <section class="hero-card">
      <div class="hero-copy">
        <div class="hero-eyebrow">Учебные заметки · для 1 курса</div>
        <h2>Сложная математика<br>становится ближе.</h2>
        <p>Краткие объяснения, формулы и разобранные примеры по трём разделам. Материалы подготовлены по рекомендованным пособиям; сверяй их с программой преподавателя.</p>
        <button class="primary-btn" data-view="courses">Выбрать тему　→</button>
      </div>
      <div class="hero-doodle">∫x dx</div>
    </section>
    <div class="stat-row">
      <div class="stat-card"><div class="stat-icon">▦</div><div><strong>${lessons.length}</strong><small>учебных тем</small></div></div>
      <div class="stat-card"><div class="stat-icon mint">✓</div><div><strong>${completedCount} / ${lessons.length}</strong><small>тем изучено</small></div></div>
      <div class="stat-card"><div class="stat-icon peach">♡</div><div><strong>${savedLessons.size}</strong><small>в закладках</small></div></div>
    </div>
    <div class="section-head"><h2>Три раздела математики</h2><button class="text-link" data-view="courses">Все курсы →</button></div>
    <div class="course-grid">${courses.map(courseCard).join('')}</div>
    <div class="section-head section-head-spaced"><h2>Линейная алгебра для ИТ</h2><button class="text-link" data-view="courses">Все темы →</button></div>
    <div class="topics-list">${lessons.filter(lesson => lesson.course === 'algebra').slice(0, 3).map(topicRow).join('')}</div>`;
}

function courseCard(course) {
  const count = course.topics.filter(id => completedLessons.has(id)).length;
  const percent = Math.round(count / course.topics.length * 100);
  return `
    <article class="course-card" data-course="${course.id}">
      <div class="course-mark">${course.mark}</div><h3>${escapeHTML(course.name)}</h3><p>${escapeHTML(course.short)}</p>
      <div class="course-meta"><span>${course.topics.length} ${topicWord(course.topics.length)}</span><span>${percent}%</span><div class="progress-line"><i style="width:${percent}%"></i></div></div>
    </article>`;
}

function renderCourses() {
  const selected = selectedCourse === 'all' ? '' : renderCourseTopics(selectedCourse);
  page.innerHTML = `
    <div class="view-title"><h1>Все курсы</h1><p>Выбери раздел и изучай темы в удобном темпе.</p></div>
    <div class="course-grid">${courses.map(course => `
      <article class="course-card" data-course="${course.id}">
        <div class="course-mark">${course.mark}</div><h3>${escapeHTML(course.name)}</h3><p>${escapeHTML(course.short)}</p>
        <div class="course-meta"><span>${course.topics.length} ${topicWord(course.topics.length)}</span><span>${course.topics.filter(id => completedLessons.has(id)).length}/${course.topics.length} изучено</span></div>
      </article>`).join('')}
    </div><div class="course-topics" id="courseTopics">${selected}</div>`;
}

function renderCourseTopics(courseId) {
  const course = courses.find(item => item.id === courseId);
  if (!course) return '';
  const items = course.topics.map(id => lessons.find(lesson => lesson.id === id)).filter(Boolean);
  return `<div class="section-head"><h2>${escapeHTML(course.name)}</h2><button class="text-link" data-reset-filter>Все разделы</button></div><div class="topics-list">${items.map(topicRow).join('')}</div>`;
}

function renderSaved() {
  const items = lessons.filter(lesson => savedLessons.has(lesson.id));
  page.innerHTML = `
    <div class="view-title"><h1>Закладки</h1><p>Сохранённые темы всегда под рукой.</p></div>
    ${items.length
      ? `<div class="topics-list">${items.map(topicRow).join('')}</div>`
      : '<div class="empty-state"><div class="empty-icon">☆</div><b>Здесь пока пусто</b><p>Нажми на звёздочку рядом с темой, чтобы сохранить её для повторения.</p></div>'}`;
}

function renderSearch() {
  const query = searchInput.value.trim().toLocaleLowerCase('ru');
  const items = query
    ? lessons.filter(lesson => `${lesson.title} ${lesson.desc} ${findCourseName(lesson.course)} ${lesson.summary}`.toLocaleLowerCase('ru').includes(query))
    : lessons;
  page.innerHTML = `
    <div class="view-title"><h1>Поиск по материалам</h1><p>${query ? `Результаты по запросу «${escapeHTML(query)}»` : 'Найди определение, тему или раздел.'}</p></div>
    ${items.length
      ? `<div class="topics-list">${items.map(topicRow).join('')}</div>`
      : '<div class="empty-state"><div class="empty-icon">⌕</div><b>Ничего не нашли</b><p>Проверь запрос или попробуй другое слово.</p></div>'}`;
}

function renderSettings() {
  page.innerHTML = `
    <div class="view-title"><h1>Настройки</h1><p>Настрой внешний вид приложения под себя.</p></div>
    <section class="settings-section">
      <div class="settings-heading"><span class="settings-icon">◐</span><div><h2>Оформление</h2><p>Выбери комфортную тему для занятий.</p></div></div>
      <div class="theme-options">
        <button class="theme-option ${theme === 'light' ? 'selected' : ''}" data-theme-choice="light" aria-pressed="${theme === 'light'}"><span class="theme-preview light-preview">☀</span><span><b>Светлая</b><small>светлый фон</small></span><i>${theme === 'light' ? '✓' : ''}</i></button>
        <button class="theme-option ${theme === 'dark' ? 'selected' : ''}" data-theme-choice="dark" aria-pressed="${theme === 'dark'}"><span class="theme-preview dark-preview">☾</span><span><b>Тёмная</b><small>Комфортно в темноте</small></span><i>${theme === 'dark' ? '✓' : ''}</i></button>
      </div>
    </section>
    <section class="settings-section holiday-settings ${holidayMode ? 'holiday-active' : ''}">
      <div class="settings-heading"><span class="settings-icon holiday-icon">❄</span><div><h2>Новогодний режим</h2><p>Добавит зимнее настроение: снежинки и праздничные детали.</p></div></div>
      <button class="toggle-row" id="holidayToggle" type="button" aria-pressed="${holidayMode}">
        <span><b>${holidayMode ? 'Режим включён' : 'Включить новогоднее оформление'}</b><small>Настройка сохранится на этом устройстве.</small></span>
        <span class="switch ${holidayMode ? 'on' : ''}" aria-hidden="true"><i></i></span>
      </button>
      <div class="holiday-note">🎄 Содержание уроков не меняется — только оформление сайта.</div>
    </section>
    <section class="settings-section about-settings">
      <div class="settings-heading"><span class="settings-icon">ⓘ</span><div><h2>О приложении</h2><p>Учебный сайт для студентов первого курса. Тексты карточек составлены своими словами и требуют сверки с программой вашего вуза.</p></div></div>
      <div class="about-meta"><span>${lessons.length} тем</span><span>${courses.length} учебных раздела</span><span>Работа офлайн после загрузки</span></div>
    </section>`;
}

function renderSourceLinks(ids) {
  return ids.map(sourceId => {
    const source = books.find(book => book.id === sourceId);
    return source ? `<a href="${source.url}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.authors)} · ${escapeHTML(source.title)} ↗</a>` : '';
  }).join('');
}

function renderReader(lesson) {
  currentLesson = lesson;
  const isSaved = savedLessons.has(lesson.id);
  const isComplete = completedLessons.has(lesson.id);
  const tasks = practice[lesson.id] || [];
  page.innerHTML = `
    <button class="reader-back" data-back>← Назад к курсу</button>
    <div class="reader-head">
      <div class="reader-kicker">${escapeHTML(findCourseName(lesson.course))}　·　8 минут</div>
      <h1>${escapeHTML(lesson.title)}</h1><p>${escapeHTML(lesson.desc)}</p>
      <div class="lesson-path" aria-label="План темы">
        <button data-scroll="part-theory"><i>1</i>Теория</button>
        <button data-scroll="part-example"><i>2</i>Разбор примера</button>
        <button data-scroll="part-check"><i>3</i>Проверь себя</button>
      </div>
      <div class="reader-actions">
        <button class="soft-btn ${isSaved ? 'is-saved' : ''}" data-save="${lesson.id}">${isSaved ? '★ В закладках' : '☆ Добавить в закладки'}</button>
        <button class="soft-btn" data-done="${lesson.id}">${isComplete ? '✓ Тема изучена' : '✓ Отметить изученной'}</button>
      </div>
    </div>
    <div class="content-layout">
      <div class="main-col">
        <section class="lesson-part" id="part-theory">
          <div class="part-title"><span>1</span><div><h2>Изучаем тему</h2><small>Идея, определение и основные факты</small></div></div>
          <article class="lesson-block"><h3>Главная идея</h3><p>${formatMathText(lesson.summary)}</p></article>
          <article class="lesson-block"><h3>Определение</h3><div class="definition">${formatMathText(lesson.definition)}</div><p class="theory-copy">${formatMathText(lesson.theory)}</p><div class="tip"><b>Важно:</b> ${formatMathText(lesson.tip)}</div></article>
        </section>
        <section class="lesson-part" id="part-example">
          <div class="part-title"><span>2</span><div><h2>Разбираем пример</h2><small>Посмотри ход решения шаг за шагом</small></div></div>
          <article class="lesson-block"><p class="example-task">${formatMathText(lesson.example)}</p>
            ${lesson.steps.map((step, index) => `<div class="step"><span class="step-num">${index + 1}</span><p>${formatMathText(step)}</p></div>`).join('')}
            <p class="math">${formatMathText(lesson.answer)}</p>
          </article>
        </section>
        <section class="lesson-part" id="part-check">
          <div class="part-title"><span>3</span><div><h2>Проверь себя</h2><small>Быстрый тест и задачи для самостоятельного решения</small></div></div>
          <article class="lesson-block quiz"><h3>Быстрый вопрос</h3><p>${formatMathText(lesson.quiz.q)}</p>
            <div>${lesson.quiz.options.map((option, index) => `<button data-answer="${index}" data-correct="${lesson.quiz.correct}">${escapeHTML(option)}</button>`).join('')}</div>
            <p class="quiz-result" aria-live="polite"></p>
          </article>
          ${tasks.length ? `<article class="lesson-block"><h3>Реши сам</h3><p class="practice-note">Сначала реши в тетради, потом открой ответ.</p>
            ${tasks.map((task, index) => `<div class="practice-item"><div class="practice-q"><span>${index + 1}</span><p>${formatMathText(task.q)}</p></div>
              <details class="answer-box"><summary>Подсказка</summary><p>${formatMathText(task.hint)}</p></details>
              <details class="answer-box answer-final"><summary>Показать ответ</summary><p>${formatMathText(task.a)}</p></details></div>`).join('')}
          </article>` : ''}
          <div class="finish-card"><div><b>Всё получилось?</b><small>Отметь тему изученной — прогресс сохранится на этом устройстве.</small></div><button class="primary-btn" data-done="${lesson.id}">${isComplete ? '✓ Изучено' : 'Отметить изученной'}</button></div>
        </section>
      </div>
      <aside class="side-col">
        <article class="side-panel"><h3>План темы</h3><div class="outline"><button data-scroll="part-theory"><i>1</i>Теория</button><button data-scroll="part-example"><i>2</i>Разбор примера</button><button data-scroll="part-check"><i>3</i>Проверь себя</button></div></article>
        <article class="side-panel source-panel"><h3>По каким книгам</h3><div class="source-links">${renderSourceLinks(lesson.sources)}</div><button class="text-link side-link" data-view="books">Все книги →</button><p class="source-disclaimer">Конспект составлен своими словами; это не дословная выдержка из книги.</p></article>
      </aside>
    </div>`;
}

function renderBooks() {
  page.innerHTML = `
    <div class="view-title"><h1>Книги</h1><p>Учебные пособия, по тематике которых подготовлены темы сайта. Тексты книг здесь не копируются — по ссылкам открываются записи электронных библиотек.</p></div>
    <div class="book-grid">${books.map((book, index) => {
      const related = lessons.filter(lesson => lesson.sources.includes(book.id));
      const covers = [
        { label: 'УрФУ', mark: 'I' }, { label: 'УрФУ', mark: 'II' },
        { label: 'Гусак', mark: 'т. 1' },
        { label: 'МФТИ', mark: '2025' }
      ];
      const cover = covers[index] || { label: 'Учебник', mark: 'ЛА' };
      return `
      <article class="book-card">
        <div class="book-cover cover-${Math.min(index + 1, 5)}"><span>${escapeHTML(cover.label)}</span><b>${escapeHTML(cover.mark)}</b></div>
        <div class="book-info">
          <h2>${escapeHTML(book.title)}</h2>
          <p class="book-authors">${escapeHTML(book.authors)} · ${escapeHTML(book.publisher)}</p>
          <p>${escapeHTML(book.topics)}</p>
          <div class="related"><small>Темы сайта по этой книге · ${related.length}</small><div>${related.map(lesson => `<button data-topic="${lesson.id}">${escapeHTML(lesson.title)}</button>`).join('')}</div></div>
          <a class="book-link" href="${book.url}" target="_blank" rel="noopener noreferrer">Открыть запись в библиотеке ↗</a>
        </div>
      </article>`;
    }).join('')}</div>
    <p class="source-disclaimer books-disclaimer">Права на книги принадлежат авторам и издателям. Объяснения, примеры и задачи сайта написаны отдельно и не заменяют учебник.</p>`;
}

function render() {
  updateNavigation();
  if (view === 'reader' && currentLesson) return renderReader(currentLesson);
  if (view === 'courses') return renderCourses();
  if (view === 'saved') return renderSaved();
  if (view === 'books') return renderBooks();
  if (view === 'search') return renderSearch();
  if (view === 'settings') return renderSettings();
  return renderHome();
}

function setView(nextView) {
  view = nextView;
  currentLesson = null;
  render();
  window.scrollTo(0, 0);
  if (view === 'search') window.setTimeout(() => searchInput.focus(), 20);
}

function openLesson(id) {
  const lesson = lessons.find(item => item.id === id);
  if (!lesson) return;
  currentLesson = lesson;
  view = 'reader';
  render();
  window.scrollTo(0, 0);
}

// Действия интерфейса — один делегированный обработчик кликов
 document.addEventListener('click', event => {
  if (event.target.closest('#themeToggle')) {
    toggleTheme();
    return;
  }

  const viewButton = event.target.closest('[data-view]');
  if (viewButton) {
    event.preventDefault();
    setView(viewButton.dataset.view);
    return;
  }

  if (event.target.closest('[data-theme-choice="light"]')) {
    setTheme('light');
    return;
  }
  if (event.target.closest('[data-theme-choice="dark"]')) {
    setTheme('dark');
    return;
  }
  if (event.target.closest('#holidayToggle')) {
    setHolidayMode(!holidayMode);
    return;
  }

  const scrollButton = event.target.closest('[data-scroll]');
  if (scrollButton) {
    document.getElementById(scrollButton.dataset.scroll)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  const saveButton = event.target.closest('[data-save]');
  if (saveButton) {
    const id = saveButton.dataset.save;
    savedLessons.has(id) ? savedLessons.delete(id) : savedLessons.add(id);
    persistProgress();
    render();
    showToast(savedLessons.has(id) ? 'Добавлено в закладки' : 'Убрано из закладок');
    return;
  }

  const topic = event.target.closest('[data-topic]');
  if (topic) {
    openLesson(topic.dataset.topic);
    return;
  }

  const course = event.target.closest('[data-course]');
  if (course) {
    selectedCourse = course.dataset.course;
    view = 'courses';
    render();
    document.getElementById('courseTopics')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  if (event.target.closest('[data-reset-filter]')) {
    selectedCourse = 'all';
    render();
    return;
  }

  if (event.target.closest('[data-back]')) {
    selectedCourse = currentLesson?.course || 'all';
    currentLesson = null;
    view = 'courses';
    render();
    return;
  }

  const doneButton = event.target.closest('[data-done]');
  if (doneButton) {
    const id = doneButton.dataset.done;
    completedLessons.has(id) ? completedLessons.delete(id) : completedLessons.add(id);
    persistProgress();
    renderReader(lessons.find(item => item.id === id));
    showToast(completedLessons.has(id) ? 'Тема отмечена как изученная' : 'Отметка снята');
    return;
  }

  const answerButton = event.target.closest('[data-answer]');
  if (answerButton) {
    const correctAnswer = Number(answerButton.dataset.correct);
    const selectedAnswer = Number(answerButton.dataset.answer);
    const answerButtons = answerButton.parentElement.querySelectorAll('button');
    answerButtons.forEach(button => {
      button.disabled = true;
      if (Number(button.dataset.answer) === correctAnswer) button.classList.add('correct');
    });
    if (selectedAnswer !== correctAnswer) answerButton.classList.add('wrong');
    const result = answerButton.closest('.quiz').querySelector('.quiz-result');
    result.textContent = selectedAnswer === correctAnswer
      ? 'Верно! Отличная работа.'
      : 'Пока неверно — повтори пример и попробуй ещё раз.';
    result.classList.add(selectedAnswer === correctAnswer ? 'answer-correct' : 'answer-wrong');
  }
});

searchInput.addEventListener('input', () => {
  if (searchInput.value.trim()) {
    view = 'search';
    currentLesson = null;
    render();
  } else if (view === 'search') {
    render();
  }
});

// Инициализация
applyAppearance();
updateSavedCount();
render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

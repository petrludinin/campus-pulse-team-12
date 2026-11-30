import './style.css';
import { supabase } from './supabaseClient.js';

const CATEGORIES = [
  'Лекция',
  'Хакатон',
  'Спорт',
  'Культура',
  'Встреча',
  'Мастер-класс',
];

const state = {
  user: null,
  events: [],
  loading: false,
  error: null,
  search: '',
  category: 'all',
  onlyFuture: false,
  sortOrder: 'starts_asc', // 'starts_asc' | 'starts_desc'
  activeTab: 'catalog', // 'catalog' | 'my-events'
  editingId: null,
  selectedEventId: null,
};

const app = document.querySelector('#app');

function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatLocalDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  return d.toLocaleString('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function toDatetimeLocalValue(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function humanAuthError(err) {
  const msg = (err?.message || '').toLowerCase();
  if (msg.includes('invalid login credentials')) return 'Неверный email или пароль';
  if (msg.includes('email not confirmed')) return 'Подтвердите email перед входом';
  if (msg.includes('fetch') || msg.includes('network')) return 'Нет соединения с сервером. Проверьте сеть';
  return err?.message || 'Ошибка авторизации';
}

async function loadEvents() {
  state.loading = true;
  state.error = null;
  render();

  try {
    let query = supabase
      .from('events')
      .select(`
        id,
        creator_id,
        title,
        description,
        category,
        starts_at,
        location,
        cover_style,
        status,
        created_at,
        event_members (user_id)
      `);

    if (state.sortOrder === 'starts_desc') {
      query = query.order('starts_at', { ascending: false });
    } else {
      query = query.order('starts_at', { ascending: true });
    }

    if (state.category !== 'all') {
      query = query.eq('category', state.category);
    }

    if (state.onlyFuture) {
      query = query.gt('starts_at', new Date().toISOString());
    }

    if (state.search.trim()) {
      query = query.ilike('title', `%${state.search.trim()}%`);
    }

    const { data, error } = await query;
    if (error) throw error;

    state.events = data || [];
  } catch (err) {
    const isNetwork =
      !navigator.onLine ||
      String(err?.message || '').toLowerCase().includes('fetch') ||
      String(err?.message || '').toLowerCase().includes('network');
    state.error = isNetwork
      ? 'Ошибка сети: не удалось загрузить мероприятия.'
      : `Ошибка загрузки: ${err.message || 'неизвестная ошибка'}`;
  } finally {
    state.loading = false;
    render();
  }
}

function getDisplayedEvents() {
  if (state.activeTab === 'my-events') {
    if (!state.user) return [];
    return state.events.filter((ev) => ev.creator_id === state.user.id);
  }
  // В каталоге показываем опубликованные события
  return state.events.filter((ev) => ev.status === 'published');
}

function render() {
  const displayed = getDisplayedEvents();
  const selectedEvent = state.events.find((e) => e.id === state.selectedEventId) || null;
  const editingEvent = state.editingId
    ? state.events.find((e) => e.id === state.editingId) || null
    : null;

  app.innerHTML = `
    <div class="container">
      <header class="header">
        <div>
          <h1>CAMPUS PULSE</h1>
          <p class="subtitle">Афиша событий кампуса</p>
        </div>
        <div class="auth-box">
          ${
            state.user
              ? `
                <span class="session-badge">Вход: <strong>${escapeHtml(state.user.email)}</strong></span>
                <button id="logoutBtn" class="btn btn-secondary">Выйти</button>
              `
              : `<span class="session-badge guest">Режим гостя</span>`
          }
        </div>
      </header>

      ${
        !state.user
          ? `
            <section class="card auth-panel">
              <h2>Вход или регистрация</h2>
              <form id="authForm" class="auth-form" novalidate>
                <input id="authEmail" type="email" placeholder="Email" required />
                <input id="authPassword" type="password" placeholder="Пароль (мин. 6 символов)" required />
                <div class="btn-row">
                  <button type="submit" data-mode="login" class="btn btn-primary">Войти</button>
                  <button type="submit" data-mode="signup" class="btn btn-secondary">Зарегистрироваться</button>
                </div>
              </form>
              <div id="authMessage" class="feedback" role="status"></div>
            </section>
          `
          : `
            <nav class="tabs">
              <button class="tab ${state.activeTab === 'catalog' ? 'active' : ''}" data-tab="catalog">Каталог</button>
              <button class="tab ${state.activeTab === 'my-events' ? 'active' : ''}" data-tab="my-events">Мои события</button>
            </nav>
          `
      }

      ${
        state.user
          ? `
            <section class="card">
              <h2>${editingEvent ? 'Редактировать событие' : 'Создать событие'}</h2>
              <form id="eventForm" class="event-form" novalidate>
                <label>
                  Название (5–80 символов) *
                  <input name="title" type="text" maxlength="80" value="${escapeHtml(editingEvent?.title || '')}" required />
                </label>

                <label>
                  Категория *
                  <select name="category" required>
                    ${CATEGORIES.map(
                      (c) => `<option value="${escapeHtml(c)}" ${editingEvent?.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
                    ).join('')}
                  </select>
                </label>

                <label>
                  Дата и время начала *
                  <input name="starts_at" type="datetime-local" value="${editingEvent ? toDatetimeLocalValue(editingEvent.starts_at) : ''}" required />
                </label>

                <label>
                  Место проведения *
                  <input name="location" type="text" value="${escapeHtml(editingEvent?.location || '')}" required />
                </label>

                <label>
                  Оформление карточки
                  <select name="cover_style">
                    <option value="default" ${editingEvent?.cover_style === 'default' ? 'selected' : ''}>Классическое</option>
                    <option value="accent" ${editingEvent?.cover_style === 'accent' ? 'selected' : ''}>Акцентное</option>
                    <option value="minimal" ${editingEvent?.cover_style === 'minimal' ? 'selected' : ''}>Минимализм</option>
                  </select>
                </label>

                <label>
                  Статус события
                  <select name="status">
                    <option value="published" ${(editingEvent?.status || 'published') === 'published' ? 'selected' : ''}>published (опубликовано)</option>
                    <option value="draft" ${editingEvent?.status === 'draft' ? 'selected' : ''}>draft (черновик)</option>
                    <option value="cancelled" ${editingEvent?.status === 'cancelled' ? 'selected' : ''}>cancelled (отменено)</option>
                  </select>
                </label>

                <label class="full-width">
                  Описание (15–600 символов) *
                  <textarea name="description" rows="3" maxlength="600" required>${escapeHtml(editingEvent?.description || '')}</textarea>
                </label>

                <div class="btn-row full-width">
                  <button type="submit" class="btn btn-primary">${editingEvent ? 'Сохранить изменения' : 'Опубликовать / Сохранить'}</button>
                  ${editingEvent ? `<button type="button" id="cancelEditBtn" class="btn btn-secondary">Отмена</button>` : ''}
                </div>
              </form>
              <div id="eventFormMessage" class="feedback" role="status"></div>
            </section>
          `
          : ''
      }

      <section class="card filters">
        <input id="searchInput" type="search" placeholder="Поиск по названию..." value="${escapeHtml(state.search)}" />
        <select id="categoryFilter">
          <option value="all" ${state.category === 'all' ? 'selected' : ''}>Все категории</option>
          ${CATEGORIES.map(
            (c) => `<option value="${escapeHtml(c)}" ${state.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
          ).join('')}
        </select>
        <select id="sortSelect">
          <option value="starts_asc" ${state.sortOrder === 'starts_asc' ? 'selected' : ''}>Дата: сначала ближайшие</option>
          <option value="starts_desc" ${state.sortOrder === 'starts_desc' ? 'selected' : ''}>Дата: сначала поздние</option>
        </select>
        <label class="checkbox-label">
          <input id="onlyFutureCheckbox" type="checkbox" ${state.onlyFuture ? 'checked' : ''} />
          Только будущие
        </label>
      </section>

      <div id="globalActionMessage" class="feedback" role="status"></div>

      <section class="catalog-section">
        ${
          state.loading
            ? `<div class="card status-box">Загрузка мероприятий...</div>`
            : state.error
              ? `
                <div class="card status-box error">
                  <p>${escapeHtml(state.error)}</p>
                  <button id="retryBtn" class="btn btn-primary">Повторить</button>
                </div>
              `
              : displayed.length === 0
                ? `<div class="card status-box">Мероприятий пока нет или ничего не найдено по фильтрам.</div>`
                : `
                  <div class="grid">
                    ${displayed.map((ev) => renderEventCard(ev)).join('')}
                  </div>
                `
        }
      </section>

      ${
        selectedEvent
          ? `
            <div class="modal-backdrop" id="modalBackdrop">
              <div class="modal card" role="dialog" aria-modal="true">
                <button id="closeModalBtn" class="modal-close" aria-label="Закрыть">✕</button>
                <span class="badge">${escapeHtml(selectedEvent.category)}</span>
                <h2>${escapeHtml(selectedEvent.title)}</h2>
                <p><strong>Когда:</strong> ${escapeHtml(formatLocalDate(selectedEvent.starts_at))}</p>
                <p><strong>Где:</strong> ${escapeHtml(selectedEvent.location)}</p>
                <p><strong>Статус:</strong> ${escapeHtml(selectedEvent.status)}</p>
                <p class="modal-desc">${escapeHtml(selectedEvent.description)}</p>
                <p><strong>Участников:</strong> ${(selectedEvent.event_members || []).length}</p>
                ${
                  !state.user
                    ? `<p class="hint">Войдите через форму выше, чтобы записаться на мероприятие.</p>`
                    : renderRegistrationActions(selectedEvent)
                }
              </div>
            </div>
          `
          : ''
      }
    </div>
  `;

  attachHandlers();
}

function renderEventCard(ev) {
  const members = ev.event_members || [];
  const count = members.length;
  const isJoined = Boolean(state.user && members.some((m) => m.user_id === state.user.id));
  const isOwner = Boolean(state.user && ev.creator_id === state.user.id);
  const isCancelled = ev.status === 'cancelled';

  return `
    <article class="card event-card style-${escapeHtml(ev.cover_style || 'default')}">
      <div class="card-top">
        <span class="badge">${escapeHtml(ev.category)}</span>
        ${state.activeTab === 'my-events' ? `<span class="status-pill status-${escapeHtml(ev.status)}">${escapeHtml(ev.status)}</span>` : ''}
      </div>
      <h3 class="event-title" data-open-id="${ev.id}">${escapeHtml(ev.title)}</h3>
      <p class="meta"><strong>Дата:</strong> ${escapeHtml(formatLocalDate(ev.starts_at))}</p>
      <p class="meta"><strong>Место:</strong> ${escapeHtml(ev.location)}</p>
      <p class="meta"><strong>Участников:</strong> <span data-count-id="${ev.id}">${count}</span></p>

      <div class="card-actions">
        <button class="btn btn-secondary btn-sm" data-open-id="${ev.id}">Подробнее</button>
        ${renderRegistrationActions(ev, isJoined, isCancelled)}
        ${
          isOwner
            ? `
              <button class="btn btn-secondary btn-sm" data-edit-id="${ev.id}">Редактировать</button>
              <button class="btn btn-danger btn-sm" data-delete-id="${ev.id}">Удалить</button>
            `
            : ''
        }
      </div>
    </article>
  `;
}

function renderRegistrationActions(
  ev,
  isJoined = Boolean(state.user && (ev.event_members || []).some((m) => m.user_id === state.user.id)),
  isCancelled = ev.status === 'cancelled'
) {
  if (!state.user) {
    return `<span class="guest-note">Войдите, чтобы записаться</span>`;
  }
  if (isJoined) {
    return `
      <span class="joined-tag">Вы записаны</span>
      <button class="btn btn-secondary btn-sm" data-leave-id="${ev.id}">Отменить запись</button>
    `;
  }
  if (isCancelled) {
    return `<button class="btn btn-primary btn-sm" disabled>Запись закрыта (отменено)</button>`;
  }
  return `<button class="btn btn-primary btn-sm" data-join-id="${ev.id}">Записаться</button>`;
}

function showGlobalMessage(text, isError = false) {
  const el = document.querySelector('#globalActionMessage');
  if (!el) return;
  el.textContent = text;
  el.className = `feedback ${isError ? 'error-text' : 'ok-text'}`;
}

function attachHandlers() {
  // Авторизация
  const authForm = document.querySelector('#authForm');
  if (authForm) {
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const mode = e.submitter?.dataset?.mode || 'login';
      const email = document.querySelector('#authEmail').value.trim();
      const password = document.querySelector('#authPassword').value;
      const msgEl = document.querySelector('#authMessage');

      if (!email || !password) {
        msgEl.textContent = 'Заполните обязательные поля: email и пароль.';
        msgEl.className = 'feedback error-text';
        return;
      }

      msgEl.textContent = mode === 'signup' ? 'Регистрация...' : 'Вход...';
      msgEl.className = 'feedback';

      try {
        if (mode === 'signup') {
          const { error } = await supabase.auth.signUp({ email, password });
          if (error) throw error;
          msgEl.textContent = 'Регистрация выполнена. Если включено подтверждение почты — проверьте письмо, иначе можно войти.';
          msgEl.className = 'feedback ok-text';
        } else {
          const { error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw error;
          msgEl.textContent = 'Вход выполнен.';
          msgEl.className = 'feedback ok-text';
        }
      } catch (err) {
        msgEl.textContent = humanAuthError(err);
        msgEl.className = 'feedback error-text';
      }
    });
  }

  const logoutBtn = document.querySelector('#logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await supabase.auth.signOut();
      state.activeTab = 'catalog';
      state.editingId = null;
      showGlobalMessage('Вы вышли из аккаунта.');
      render();
    });
  }

  // Вкладки Каталог / Мои события
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      render();
    });
  });

  // Создание / редактирование события
  const eventForm = document.querySelector('#eventForm');
  if (eventForm) {
    eventForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msgEl = document.querySelector('#eventFormMessage');
      if (!state.user) return;

      const fd = new FormData(eventForm);
      const title = String(fd.get('title') || '').trim();
      const description = String(fd.get('description') || '').trim();
      const category = String(fd.get('category') || '');
      const startsAtRaw = String(fd.get('starts_at') || '');
      const location = String(fd.get('location') || '').trim();
      const coverStyle = String(fd.get('cover_style') || 'default');
      const status = String(fd.get('status') || 'published');

      if (!title || !description || !category || !startsAtRaw || !location) {
        msgEl.textContent = 'Заполните все обязательные поля.';
        msgEl.className = 'feedback error-text';
        return;
      }
      if (title.length < 5 || title.length > 80) {
        msgEl.textContent = 'Название должно быть длиной от 5 до 80 символов.';
        msgEl.className = 'feedback error-text';
        return;
      }
      if (description.length < 15 || description.length > 600) {
        msgEl.textContent = 'Описание должно быть длиной от 15 до 600 символов.';
        msgEl.className = 'feedback error-text';
        return;
      }

      const startsDate = new Date(startsAtRaw);
      if (Number.isNaN(startsDate.getTime()) || startsDate <= new Date()) {
        msgEl.textContent = 'Нельзя опубликовать или сохранить событие с датой в прошлом.';
        msgEl.className = 'feedback error-text';
        return;
      }

      const payload = {
        title,
        description,
        category,
        starts_at: startsDate.toISOString(),
        location,
        cover_style: coverStyle,
        status,
      };

      try {
        if (state.editingId) {
          const { error } = await supabase
            .from('events')
            .update(payload)
            .eq('id', state.editingId)
            .eq('creator_id', state.user.id);
          if (error) throw error;
          state.editingId = null;
          showGlobalMessage('Событие обновлено.');
        } else {
          const { error } = await supabase
            .from('events')
            .insert({ ...payload, creator_id: state.user.id });
          if (error) throw error;
          showGlobalMessage('Событие создано.');
        }
        await loadEvents();
      } catch (err) {
        msgEl.textContent = `Ошибка сохранения: ${err.message}`;
        msgEl.className = 'feedback error-text';
      }
    });
  }

  const cancelEditBtn = document.querySelector('#cancelEditBtn');
  if (cancelEditBtn) {
    cancelEditBtn.addEventListener('click', () => {
      state.editingId = null;
      render();
    });
  }

  // Фильтры, поиск, сортировка
  document.querySelector('#searchInput')?.addEventListener('input', (e) => {
    state.search = e.target.value;
    loadEvents();
  });
  document.querySelector('#categoryFilter')?.addEventListener('change', (e) => {
    state.category = e.target.value;
    loadEvents();
  });
  document.querySelector('#sortSelect')?.addEventListener('change', (e) => {
    state.sortOrder = e.target.value;
    loadEvents();
  });
  document.querySelector('#onlyFutureCheckbox')?.addEventListener('change', (e) => {
    state.onlyFuture = e.target.checked;
    loadEvents();
  });
  document.querySelector('#retryBtn')?.addEventListener('click', () => {
    loadEvents();
  });

  // Карточки: подробности, редактирование, удаление, запись, отмена
  document.querySelectorAll('[data-open-id]').forEach((el) => {
    el.addEventListener('click', () => {
      state.selectedEventId = el.dataset.openId;
      render();
    });
  });

  document.querySelectorAll('[data-edit-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editingId = btn.dataset.editId;
      render();
      document.querySelector('#eventForm')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  document.querySelectorAll('[data-delete-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!state.user) return;
      if (!confirm('Удалить это событие? Связанные записи участников также будут удалены.')) return;
      try {
        const { error } = await supabase
          .from('events')
          .delete()
          .eq('id', btn.dataset.deleteId)
          .eq('creator_id', state.user.id);
        if (error) throw error;
        if (state.selectedEventId === btn.dataset.deleteId) state.selectedEventId = null;
        showGlobalMessage('Событие удалено.');
        await loadEvents();
      } catch (err) {
        showGlobalMessage(`Ошибка удаления: ${err.message}`, true);
      }
    });
  });

  document.querySelectorAll('[data-join-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!state.user) return;
      try {
        const { error } = await supabase
          .from('event_members')
          .insert({ event_id: btn.dataset.joinId, user_id: state.user.id });
        if (error) {
          // Код 23505 — нарушение уникальности PK (уже записан)
          if (error.code === '23505') {
            showGlobalMessage('Вы уже записаны на это событие.');
            await loadEvents();
            return;
          }
          throw error;
        }
        showGlobalMessage('Вы успешно записались на событие.');
        await loadEvents();
      } catch (err) {
        showGlobalMessage(`Не удалось записаться: ${err.message}`, true);
      }
    });
  });

  document.querySelectorAll('[data-leave-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!state.user) return;
      try {
        const { error } = await supabase
          .from('event_members')
          .delete()
          .match({ event_id: btn.dataset.leaveId, user_id: state.user.id });
        if (error) throw error;
        showGlobalMessage('Запись отменена.');
        await loadEvents();
      } catch (err) {
        showGlobalMessage(`Ошибка при отмене записи: ${err.message}`, true);
      }
    });
  });

  // Закрытие модального окна
  document.querySelector('#closeModalBtn')?.addEventListener('click', () => {
    state.selectedEventId = null;
    render();
  });
  document.querySelector('#modalBackdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') {
      state.selectedEventId = null;
      render();
    }
  });
}

// Инициализация сессии и подписка на изменения
const { data: sessionData } = await supabase.auth.getSession();
state.user = sessionData?.session?.user || null;

supabase.auth.onAuthStateChange((_event, session) => {
  state.user = session?.user || null;
  render();
  loadEvents();
});

await loadEvents();
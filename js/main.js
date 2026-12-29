/* ==========================================================================
   ЛОКСЕРВИС — логика сайта (vanilla JS, без зависимостей)
   --------------------------------------------------------------------------
   01. Контакты из config.js
   02. Маска и валидация белорусского телефона
   03. Формы заявок: валидация, загрузка, успех, отправка
   04. Диалоги, меню, плавный скролл
   05. Шапка, scroll spy, кнопка «Наверх»
   06. Reveal-анимации при скролле
   07. Аккордеон FAQ
   08. Вкладки цен
   09. Фильтр работ и лайтбокс
   ========================================================================== */

(() => {
  'use strict';

  const CONFIG = window.SITE_CONFIG || {};
  const CONTACTS = Object.assign(
    {
      person: 'Александр',
      phoneDisplay: '+375 (25) 906-07-07',
      phoneHref: 'tel:+375259060707',
      phoneDigits: '375259060707',
      telegram: 'https://t.me/+375259060707',
      viber: 'viber://chat?number=%2B375259060707',
      whatsapp: 'https://wa.me/375259060707'
    },
    CONFIG.contacts || {}
  );
  const FORM_CONFIG = Object.assign(
    {
      mode: 'demo',
      endpoint: '',
      emailEndpoint: '',
      emailAccessKey: '',
      telegramBotToken: '',
      telegramChatId: '',
      demoDelayMs: 900
    },
    CONFIG.form || {}
  );

  const $ = (selector, context = document) => context.querySelector(selector);
  const $$ = (selector, context = document) => Array.from(context.querySelectorAll(selector));
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefersReducedMotion = () => motionQuery.matches;

  /* ========================================================================
     01. КОНТАКТЫ
     ======================================================================== */
  function applyContactConfig() {
    $$('[data-contact="phone-link"]').forEach((el) => {
      if (el.tagName === 'A' && CONTACTS.phoneHref) el.setAttribute('href', CONTACTS.phoneHref);
    });
    $$('[data-contact="phone-text"], [data-contact-text="phone-text"]').forEach((el) => {
      el.textContent = CONTACTS.phoneDisplay;
    });
    ['telegram', 'viber', 'whatsapp'].forEach((key) => {
      if (!CONTACTS[key]) return;
      $$(`[data-contact="${key}"]`).forEach((el) => {
        if (el.tagName === 'A') el.setAttribute('href', CONTACTS[key]);
      });
    });
    $$('[data-contact="person"]').forEach((el) => {
      el.textContent = CONTACTS.person;
    });
  }

  /* ========================================================================
     02. ТЕЛЕФОН: маска +375 (XX) XXX-XX-XX и проверка
     ======================================================================== */
  const BELARUS_CODES = ['25', '29', '33', '44'];

  function extractNationalDigits(value) {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.startsWith('375')) digits = digits.slice(3);
    else if (digits.startsWith('80')) digits = digits.slice(2);
    return digits.slice(0, 9);
  }

  function formatBelarusPhone(national) {
    const digits = String(national || '').replace(/\D/g, '').slice(0, 9);
    if (!digits) return '';
    let out = '+375 (' + digits.slice(0, 2);
    if (digits.length >= 2) out += ')';
    if (digits.length > 2) out += ' ' + digits.slice(2, 5);
    if (digits.length > 5) out += '-' + digits.slice(5, 7);
    if (digits.length > 7) out += '-' + digits.slice(7, 9);
    return out;
  }

  /* Позиция каретки после count национальных цифр в отформатированной строке */
  function caretPositionForDigits(formatted, count) {
    if (count <= 0) return Math.min(6, formatted.length);
    let seen = 0;
    for (let i = 6; i < formatted.length; i += 1) {
      if (/\d/.test(formatted[i])) {
        seen += 1;
        if (seen >= count) return i + 1;
      }
    }
    return formatted.length;
  }

  function setCaret(input, position) {
    try {
      input.setSelectionRange(position, position);
    } catch (_) {
      /* некоторые типы input не поддерживают setSelectionRange — игнорируем */
    }
  }

  function getNationalPhone(input) {
    return extractNationalDigits(input.value);
  }

  function getPhoneError(input) {
    const digits = getNationalPhone(input);
    if (!digits) return 'Укажите номер телефона.';
    if (digits.length < 9) return 'Введите номер полностью: +375 (29) 123-45-67.';
    if (!BELARUS_CODES.includes(digits.slice(0, 2))) {
      return 'Проверьте код оператора: 25, 29, 33 или 44.';
    }
    return '';
  }

  function handlePhoneFocus(input) {
    if (getNationalPhone(input).length === 0) {
      input.value = '+375 (';
      requestAnimationFrame(() => setCaret(input, input.value.length));
    }
  }

  function handlePhoneInput(input) {
    const caret = input.selectionStart == null ? input.value.length : input.selectionStart;
    const beforeDigits = extractNationalDigits(input.value.slice(0, caret)).length;
    const national = extractNationalDigits(input.value);
    const formatted = formatBelarusPhone(national);
    input.value = formatted || '+375 (';
    const safeCount = Math.min(beforeDigits, national.length);
    const position = national ? caretPositionForDigits(input.value, safeCount) : input.value.length;
    setCaret(input, position);
  }

  function handlePhoneBlur(input) {
    const national = getNationalPhone(input);
    input.value = national ? formatBelarusPhone(national) : '';
  }

  /* ========================================================================
     03. ФОРМЫ ЗАЯВОК
     ======================================================================== */

  /* Отправка заявки. Режимы описаны в js/config.js и README.md */
  async function sendLead(data) {
    const mode = FORM_CONFIG.mode || 'demo';

    if (mode === 'api' && FORM_CONFIG.endpoint) {
      const response = await fetch(FORM_CONFIG.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const result = await response.json().catch(() => null);
        if (result && result.ok === false) throw new Error(result.error || 'Request rejected');
        return result || { ok: true };
      }
      return { ok: true };
    }

    if (mode === 'email' && FORM_CONFIG.emailEndpoint) {
      /* Совместимо с Formspree, Web3Forms, Getform и аналогичными сервисами */
      const emailPayload = Object.assign({}, data, {
        subject: `Заявка с сайта — ${data.name}`,
        from_name: data.name,
        replyto: data.phone
      });
      if (FORM_CONFIG.emailAccessKey) emailPayload.access_key = FORM_CONFIG.emailAccessKey;

      const response = await fetch(FORM_CONFIG.emailEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(emailPayload)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const result = await response.json().catch(() => null);
      if (result && (result.ok === false || result.success === false)) {
        throw new Error(result.error || result.message || 'Request rejected');
      }
      return result || { ok: true };
    }

    if (mode === 'telegram' && FORM_CONFIG.telegramBotToken && FORM_CONFIG.telegramChatId) {
      const lines = [
        `Новая заявка — ${CONFIG.brand || 'ЛОКСЕРВИС'}`,
        `Имя: ${data.name}`,
        `Телефон: ${data.phone}`,
        data.service ? `Услуга: ${data.service}` : null,
        data.comment ? `Комментарий: ${data.comment}` : null,
        `Источник: ${data.source}`,
        `Время: ${data.createdAtLocal}`
      ].filter(Boolean);

      const url = `https://api.telegram.org/bot${FORM_CONFIG.telegramBotToken}/sendMessage`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: FORM_CONFIG.telegramChatId,
          text: lines.join('\n'),
          disable_web_page_preview: true
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result || result.ok !== true) {
        throw new Error((result && result.description) || 'Telegram API error');
      }
      return result;
    }

    if (mode !== 'demo') {
      console.warn('[ЛОКСЕРВИС] Не заполнены настройки формы в js/config.js — используется демо-режим.');
    }

    const delay = Math.max(0, Number(FORM_CONFIG.demoDelayMs) || 0);
    return new Promise((resolve) => {
      window.setTimeout(() => {
        console.info('[ЛОКСЕРВИС] Демо-заявка (режим demo). Данные для проверки:', data);
        resolve({ ok: true, demo: true });
      }, delay);
    });
  }

  /* Инициализация одной формы (секция или модальное окно) */
  function setupLeadForm(form) {
    if (!form || form.__leadController) return form ? form.__leadController : null;

    const block = form.closest('[data-lead-block]');
    const success = block ? $('[data-form-success]', block) : null;
    const successTitle = success ? $('.form-success__title', success) : null;
    const successPhone = success ? $('[data-success-phone]', success) : null;
    const againButton = success ? $('[data-form-again]', success) : null;
    const submitButton = $('.lead-form__submit', form);
    const labelEl = submitButton ? $('.btn__label', submitButton) : null;
    const statusEl = $('.form-status', form);

    const fields = {
      name: form.elements.name,
      phone: form.elements.phone,
      comment: form.elements.comment
    };

    const DEFAULT_LABEL = labelEl ? labelEl.textContent.trim() : 'Вызвать мастера';
    const state = { attempted: false, touched: { name: false, phone: false } };

    const fieldWrap = (key) => (fields[key] ? fields[key].closest('.field') : null);
    const errorEl = (key) => {
      const wrap = fieldWrap(key);
      return wrap ? $('.field__error', wrap) : null;
    };

    function setError(key, message) {
      const input = fields[key];
      const wrap = fieldWrap(key);
      const error = errorEl(key);
      if (!input || !wrap || !error) return;
      if (message) {
        wrap.classList.add('is-invalid');
        input.setAttribute('aria-invalid', 'true');
        error.textContent = message;
        error.hidden = false;
      } else {
        wrap.classList.remove('is-invalid');
        input.removeAttribute('aria-invalid');
        error.textContent = '';
        error.hidden = true;
      }
    }

    function getNameError() {
      const value = fields.name.value.trim().replace(/\s+/g, ' ');
      if (!value) return 'Пожалуйста, укажите имя.';
      if (value.length < 2) return 'Имя должно содержать минимум 2 символа.';
      if (value.length > 60) return 'Слишком длинное имя — сократите до 60 символов.';
      return '';
    }

    function validateAll() {
      const nameMessage = getNameError();
      const phoneMessage = getPhoneError(fields.phone);
      setError('name', nameMessage);
      setError('phone', phoneMessage);
      if (nameMessage) return fields.name;
      if (phoneMessage) return fields.phone;
      return null;
    }

    function hideStatus() {
      if (!statusEl) return;
      statusEl.hidden = true;
      statusEl.textContent = '';
    }

    function showStatus(message) {
      if (!statusEl) return;
      statusEl.textContent = message;
      statusEl.hidden = false;
    }

    function setLoading(isLoading) {
      if (!submitButton) return;
      submitButton.disabled = isLoading;
      submitButton.classList.toggle('is-loading', isLoading);
      if (isLoading) {
        form.setAttribute('aria-busy', 'true');
        if (labelEl) labelEl.textContent = 'Отправляем заявку…';
      } else {
        form.removeAttribute('aria-busy');
        if (labelEl) labelEl.textContent = DEFAULT_LABEL;
      }
    }

    function resetForm() {
      form.reset();
      state.attempted = false;
      state.touched.name = false;
      state.touched.phone = false;
      setError('name', '');
      setError('phone', '');
      hideStatus();
      setLoading(false);
      if (success) success.hidden = true;
      form.hidden = false;
      if (block) block.classList.remove('is-success');
      if (labelEl) labelEl.textContent = DEFAULT_LABEL;
    }

    function setService(service) {
      const serviceValue = String(service || '').trim();
      const serviceInput = form.elements.service;
      if (serviceInput) {
        serviceInput.value = serviceValue;
        serviceInput.defaultValue = serviceValue;
      }
      if (fields.comment) {
        fields.comment.placeholder = serviceValue
          ? 'Уточните детали: адрес, тип замка, удобное время'
          : 'Что случилось и по какому адресу? Например: захлопнулась дверь, два замка, Малиновка';
      }
    }

    /* --- Имя --- */
    fields.name.addEventListener('input', () => {
      if (state.attempted || state.touched.name) setError('name', getNameError());
    });
    fields.name.addEventListener('blur', () => {
      if (!fields.name.value.trim() && !state.attempted) return;
      state.touched.name = true;
      setError('name', getNameError());
    });

    /* --- Телефон --- */
    fields.phone.addEventListener('focus', () => handlePhoneFocus(fields.phone));
    fields.phone.addEventListener('input', () => {
      handlePhoneInput(fields.phone);
      if (state.attempted || state.touched.phone) setError('phone', getPhoneError(fields.phone));
    });
    fields.phone.addEventListener('blur', () => {
      handlePhoneBlur(fields.phone);
      if (!fields.phone.value && !state.attempted) return;
      state.touched.phone = true;
      setError('phone', getPhoneError(fields.phone));
    });
    fields.phone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });

    /* --- Комментарий: просто снимаем пробелы по краям при уходе --- */
    if (fields.comment) {
      fields.comment.addEventListener('blur', () => {
        fields.comment.value = fields.comment.value.replace(/\s+$/, '');
      });
    }

    /* --- Отправка --- */
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      state.attempted = true;
      hideStatus();

      const firstInvalid = validateAll();
      if (firstInvalid) {
        firstInvalid.focus({ preventScroll: false });
        return;
      }

      const national = getNationalPhone(fields.phone);
      const formattedPhone = formatBelarusPhone(national);
      fields.phone.value = formattedPhone;

      const now = new Date();
      let localTime = now.toISOString();
      try {
        localTime = new Intl.DateTimeFormat('ru-RU', {
          dateStyle: 'short',
          timeStyle: 'short',
          timeZone: 'Europe/Minsk'
        }).format(now);
      } catch (_) {
        /* оставляем ISO-строку */
      }

      const payload = {
        name: fields.name.value.trim().replace(/\s+/g, ' '),
        phone: formattedPhone,
        phoneRaw: `+375${national}`,
        comment: fields.comment ? fields.comment.value.trim() : '',
        service: form.elements.service ? form.elements.service.value.trim() : '',
        source: form.elements.source ? form.elements.source.value.trim() : 'Сайт',
        page: window.location.href,
        createdAt: now.toISOString(),
        createdAtLocal: localTime
      };

      setLoading(true);

      try {
        await sendLead(payload);
        if (block && success) {
          if (successPhone) successPhone.textContent = payload.phone;
          form.hidden = true;
          success.hidden = false;
          block.classList.add('is-success');
          setLoading(false);
          if (successTitle) successTitle.focus({ preventScroll: false });
        }
      } catch (error) {
        console.error('[ЛОКСЕРВИС] Не удалось отправить заявку:', error);
        setLoading(false);
        showStatus(
          `Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам: ${CONTACTS.phoneDisplay}.`
        );
      }
    });

    if (againButton) {
      againButton.addEventListener('click', () => {
        resetForm();
        fields.name.focus({ preventScroll: false });
      });
    }

    const controller = {
      form,
      block,
      reset: resetForm,
      setService,
      focusName: () => fields.name.focus({ preventScroll: false })
    };
    form.__leadController = controller;
    return controller;
  }

  function rewriteClonedIds(clone, suffix) {
    clone.querySelectorAll('[id]').forEach((el) => {
      el.id = `${el.id}${suffix}`;
    });
    clone.querySelectorAll('label[for]').forEach((label) => {
      label.htmlFor = `${label.htmlFor}${suffix}`;
    });
    clone.querySelectorAll('[aria-describedby], [aria-labelledby], [aria-controls]').forEach((el) => {
      ['aria-describedby', 'aria-labelledby', 'aria-controls'].forEach((attr) => {
        const value = el.getAttribute(attr);
        if (!value) return;
        el.setAttribute(
          attr,
          value
            .split(/\s+/)
            .map((id) => `${id}${suffix}`)
            .join(' ')
        );
      });
    });
  }

  /* ========================================================================
     04. ДИАЛОГИ, МЕНЮ, ПЛАВНЫЙ СКРОЛЛ
     ======================================================================== */
  const leadDialog = $('#lead-dialog');
  const menuDialog = $('#mobile-menu');
  const messengerSheet = $('#messenger-sheet');
  const lightbox = $('#lightbox');
  const menuOpenButtons = $$('[data-open-menu]');

  let modalLeadController = null;
  let lastLeadTrigger = null;

  /* --- Блокировка фонового скролла при открытых диалогах ---
     Фиксируем body на текущей позиции: это надёжно работает в iOS Safari,
     где overflow: hidden у html не останавливает прокрутку страницы. */
  const scrollLock = { locked: false, y: 0 };

  function lockPageScroll() {
    if (scrollLock.locked || !document.body) return;
    scrollLock.y = window.pageYOffset || document.documentElement.scrollTop || 0;
    scrollLock.locked = true;
    document.documentElement.style.setProperty('--scroll-lock-y', `${scrollLock.y}px`);
    document.body.classList.add('is-scroll-locked');
  }

  function unlockPageScroll() {
    if (!scrollLock.locked) return;
    const y = scrollLock.y;
    scrollLock.locked = false;
    document.body.classList.remove('is-scroll-locked');
    document.documentElement.style.removeProperty('--scroll-lock-y');
    const html = document.documentElement;
    const previousBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    window.scrollTo(0, y);
    html.style.scrollBehavior = previousBehavior;
  }

  /* --- Состояние мобильного меню --- */
  let menuIsClosing = false;
  let menuCloseTimer = 0;
  let menuCloseCallback = null;
  let menuEndHandler = null;
  let menuOpenFinishTimer = 0;

  function isMenuActive() {
    return Boolean(menuDialog && (menuDialog.open || menuDialog.classList.contains('is-closing')));
  }

  function syncDialogState() {
    const active = Boolean(document.querySelector('dialog[open]')) || isMenuActive();
    document.documentElement.classList.toggle('has-dialog', active);
    if (active) lockPageScroll();
    else unlockPageScroll();
  }

  function openDialog(dialog) {
    if (!dialog || dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    syncDialogState();
  }

  function closeDialog(dialog) {
    if (!dialog || !dialog.open) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    syncDialogState();
  }

  function getMenuInner() {
    return menuDialog ? $('.menu-drawer__inner', menuDialog) : null;
  }

  function clearMenuTimers() {
    if (menuCloseTimer) {
      window.clearTimeout(menuCloseTimer);
      menuCloseTimer = 0;
    }
    if (menuOpenFinishTimer) {
      window.clearTimeout(menuOpenFinishTimer);
      menuOpenFinishTimer = 0;
    }
    const inner = getMenuInner();
    if (inner && menuEndHandler) {
      inner.removeEventListener('transitionend', menuEndHandler);
      menuEndHandler = null;
    }
  }

  function openMenu() {
    if (!menuDialog) return;

    /* Если меню ещё закрывается — отменяем закрытие и возвращаем панель обратно */
    if (menuIsClosing) {
      clearMenuTimers();
      menuIsClosing = false;
      menuCloseCallback = null;
      menuDialog.classList.remove('is-closing', 'is-open');
    }
    if (menuDialog.open && menuDialog.classList.contains('is-open')) return;

    if (!menuDialog.open) {
      /* Фиксируем высоту по реально видимой области в момент открытия:
         если Safari из-за блокировки скролла начнёт прятать/показывать адресную
         строку, панель не будет «прыгать» посреди анимации. */
      const viewportHeight = Math.round(
        window.visualViewport ? window.visualViewport.height : window.innerHeight
      );
      if (viewportHeight > 0) menuDialog.style.height = `${viewportHeight}px`;

      if (typeof menuDialog.showModal === 'function') {
        try {
          menuDialog.showModal();
        } catch (_) {
          menuDialog.setAttribute('open', '');
        }
      } else {
        menuDialog.setAttribute('open', '');
      }
    }

    document.documentElement.classList.add('has-menu-open');

    /* Сброс в исходное положение → блокируем фон → один reflow → запуск CSS-transition.
       Никаких keyframes и backdrop-filter: только compositor-friendly transform. */
    menuDialog.classList.add('is-animating');
    menuDialog.classList.remove('is-open');
    menuOpenButtons.forEach((button) => button.setAttribute('aria-expanded', 'true'));
    syncDialogState();
    void menuDialog.offsetWidth;
    menuDialog.classList.add('is-open');

    menuOpenFinishTimer = window.setTimeout(() => {
      menuOpenFinishTimer = 0;
      if (!menuIsClosing && menuDialog.classList.contains('is-open')) {
        menuDialog.classList.remove('is-animating');
      }
    }, 340);
  }

  function closeMenu(options = {}) {
    if (!menuDialog || !menuDialog.open) {
      if (typeof options.afterClose === 'function') options.afterClose();
      return;
    }
    if (menuIsClosing) {
      if (typeof options.afterClose === 'function') menuCloseCallback = options.afterClose;
      return;
    }

    clearMenuTimers();
    menuIsClosing = true;
    menuCloseCallback = typeof options.afterClose === 'function' ? options.afterClose : null;
    const restoreFocus = options.restoreFocus !== false;
    const inner = getMenuInner();

    if (prefersReducedMotion() || !inner) {
      finishMenuClose(restoreFocus);
      return;
    }

    const finish = () => finishMenuClose(restoreFocus);
    menuDialog.classList.add('is-animating', 'is-closing');
    menuDialog.classList.remove('is-open');

    menuEndHandler = (event) => {
      if (event.target !== inner) return;
      if (event.propertyName !== 'transform' && event.propertyName !== '-webkit-transform') return;
      finish();
    };
    inner.addEventListener('transitionend', menuEndHandler);
    /* Страховка на случай, если transitionend не сработает (например, в фоне) */
    menuCloseTimer = window.setTimeout(finish, 300);
  }

  function finishMenuClose(restoreFocus) {
    if (!menuIsClosing || !menuDialog) return;
    clearMenuTimers();
    menuIsClosing = false;
    menuDialog.classList.remove('is-open', 'is-closing', 'is-animating');

    if (menuDialog.open) {
      if (typeof menuDialog.close === 'function') menuDialog.close();
      else menuDialog.removeAttribute('open');
    }
    menuDialog.style.height = '';
    document.documentElement.classList.remove('has-menu-open');
    menuOpenButtons.forEach((button) => button.setAttribute('aria-expanded', 'false'));
    syncDialogState();

    const callback = menuCloseCallback;
    menuCloseCallback = null;

    if (callback) {
      callback();
      return;
    }

    if (restoreFocus) {
      const burger = $('[data-open-menu]');
      if (burger && burger.getClientRects().length > 0) burger.focus({ preventScroll: true });
    }
  }

  function initDialogs() {
    $$('dialog').forEach((dialog) => {
      if (dialog === menuDialog) {
        dialog.addEventListener('cancel', (event) => {
          /* Esc: не даём браузеру закрыть меню мгновенно — сначала анимация */
          event.preventDefault();
          closeMenu();
        });
        dialog.addEventListener('close', () => {
          /* Закрытие вне нашего сценария (вызов close() извне и т. п.) */
          if (!menuIsClosing) {
            menuDialog.classList.remove('is-open', 'is-closing', 'is-animating');
            menuDialog.style.height = '';
            document.documentElement.classList.remove('has-menu-open');
            menuOpenButtons.forEach((button) => button.setAttribute('aria-expanded', 'false'));
          }
          syncDialogState();
        });
      } else {
        dialog.addEventListener('close', syncDialogState);
        dialog.addEventListener('cancel', () => {
          /* нативное закрытие по Esc: синхронизация после события close */
          window.setTimeout(syncDialogState, 0);
        });
      }

      dialog.addEventListener('click', (event) => {
        /* Клик по затемнённому фону (сам элемент dialog, не панель) закрывает окно */
        if (event.target !== dialog) return;
        if (dialog === menuDialog) closeMenu();
        else closeDialog(dialog);
      });
    });

    document.addEventListener('click', (event) => {
      const closeButton = event.target.closest('[data-close-dialog], [data-close-menu]');
      if (!closeButton) return;
      const dialog = closeButton.closest('dialog');
      if (dialog === menuDialog) closeMenu();
      else closeDialog(dialog);
    });

    /* Меню */
    menuOpenButtons.forEach((button) => {
      button.addEventListener('click', openMenu);
    });
    if (menuDialog) {
      const desktopQuery = window.matchMedia('(min-width: 1120px)');
      const handleDesktop = (event) => {
        if (event.matches && menuDialog.open && !menuIsClosing) closeMenu({ restoreFocus: false });
      };
      if (desktopQuery.addEventListener) desktopQuery.addEventListener('change', handleDesktop);
      else if (desktopQuery.addListener) desktopQuery.addListener(handleDesktop);

      /* При повороте экрана обновляем зафиксированную высоту открытого меню */
      window.addEventListener('orientationchange', () => {
        window.setTimeout(() => {
          if (!menuDialog.open || menuIsClosing) return;
          const nextHeight = Math.round(
            window.visualViewport ? window.visualViewport.height : window.innerHeight
          );
          if (nextHeight > 0) menuDialog.style.height = `${nextHeight}px`;
        }, 180);
      }, { passive: true });
    }

    /* Шторка мессенджеров */
    $$('[data-open-messengers]').forEach((button) => {
      button.addEventListener('click', () => openDialog(messengerSheet));
    });
    if (messengerSheet) {
      $$('a', messengerSheet).forEach((link) => {
        link.addEventListener('click', () => closeDialog(messengerSheet));
      });
    }
  }

  function scrollToTarget(target, hash) {
    if (!target) return;
    const header = $('#site-header');
    const headerHeight = header ? header.getBoundingClientRect().height : 0;
    const isTop = target.id === 'top';
    const top = isTop
      ? 0
      : Math.max(0, Math.round(target.getBoundingClientRect().top + window.pageYOffset - headerHeight - 8));
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';

    try {
      window.scrollTo({ top, behavior });
    } catch (_) {
      window.scrollTo(0, top);
    }

    if (target.tagName !== 'BODY') {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }

    if (hash && window.history && typeof window.history.pushState === 'function') {
      if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    }
  }

  function initAnchors() {
    document.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const link = event.target.closest('a[href]');
      if (!link) return;
      const href = link.getAttribute('href');
      if (!href || !href.startsWith('#') || href === '#') return;

      let target = null;
      try {
        target = document.querySelector(href);
      } catch (_) {
        return;
      }
      if (!target) return;

      event.preventDefault();

      /* Ссылка внутри мобильного меню: сначала плавно закрываем его,
         затем прокручиваем страницу к нужной секции. */
      if (menuDialog && link.closest('#mobile-menu')) {
        closeMenu({
          restoreFocus: false,
          afterClose: () => scrollToTarget(target, href)
        });
        return;
      }

      scrollToTarget(target, href);
    });
  }

  function initLeadDialog() {
    const slot = $('#modal-form-slot');
    const sourceBlock = $('#lead-form-slot [data-lead-block]');
    const context = $('#lead-dialog-context');
    const contextText = $('[data-lead-context]', context || document);

    if (leadDialog && slot && sourceBlock) {
      const clone = sourceBlock.cloneNode(true);
      rewriteClonedIds(clone, '-modal');
      const sourceInput = $('input[name="source"]', clone);
      if (sourceInput) {
        sourceInput.value = 'Модальное окно';
        sourceInput.defaultValue = 'Модальное окно';
      }
      slot.appendChild(clone);
      const modalForm = $('[data-lead-form]', clone);
      modalLeadController = setupLeadForm(modalForm);
    }

    function openLeadDialog(service, trigger) {
      if (!leadDialog || !modalLeadController) return;

      /* Если форма вызывается из мобильного меню — сначала анимированно
         закрываем меню, затем открываем модальное окно (без прыжка страницы). */
      if (isMenuActive()) {
        closeMenu({
          restoreFocus: false,
          afterClose: () => openLeadDialog(service, trigger)
        });
        return;
      }

      const serviceValue = String(service || '').trim();
      modalLeadController.reset();
      modalLeadController.setService(serviceValue);

      if (context && contextText) {
        if (serviceValue) {
          contextText.textContent = serviceValue;
          context.hidden = false;
        } else {
          contextText.textContent = '';
          context.hidden = true;
        }
      }

      lastLeadTrigger = trigger || null;
      openDialog(leadDialog);

      /* На устройствах с мышью сразу ставим фокус в поле имени; на сенсорных оставляем фокус на кнопке закрытия, чтобы не вызывать клавиатуру */
      const finePointer = window.matchMedia('(pointer: fine)').matches;
      if (finePointer) {
        requestAnimationFrame(() => {
          window.setTimeout(() => modalLeadController.focusName(), 60);
        });
      }
    }

    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-open-lead]');
      if (!trigger) return;
      event.preventDefault();
      openLeadDialog(trigger.getAttribute('data-service') || '', trigger);
    });

    if (leadDialog) {
      leadDialog.addEventListener('close', () => {
        if (!lastLeadTrigger) return;
        const triggerDialog = lastLeadTrigger.closest('dialog');
        if (triggerDialog && !triggerDialog.open) {
          const burger = $('[data-open-menu]');
          if (burger && burger.getClientRects().length > 0) burger.focus({ preventScroll: true });
        }
        lastLeadTrigger = null;
      });
    }
  }

  /* ========================================================================
     05. ШАПКА, SCROLL SPY, КНОПКА «НАВЕРХ»
     ======================================================================== */
  function initHeaderAndScroll() {
    const header = $('#site-header');
    const toTop = $('[data-to-top]');
    const navLinks = new Map();
    $$('.main-nav a[href^="#"]').forEach((link) => {
      navLinks.set(link.getAttribute('href').slice(1), link);
    });

    const spySections = ['services', 'prices', 'works', 'process', 'reviews', 'faq']
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    let ticking = false;

    function update() {
      ticking = false;
      const y = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (header) header.classList.toggle('is-scrolled', y > 14);
      if (toTop) toTop.classList.toggle('is-visible', y > 700);

      if (spySections.length) {
        const marker = window.innerHeight * 0.38;
        let activeId = '';
        for (const section of spySections) {
          const rect = section.getBoundingClientRect();
          if (rect.top <= marker && rect.bottom > marker) {
            activeId = section.id;
            break;
          }
        }
        navLinks.forEach((link, id) => {
          const isActive = id === activeId;
          link.classList.toggle('is-active', isActive);
          if (isActive) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      }
    }

    function requestUpdate() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate, { passive: true });
    update();

    if (toTop) {
      toTop.addEventListener('click', () => {
        try {
          window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        } catch (_) {
          window.scrollTo(0, 0);
        }
      });
    }
  }

  /* ========================================================================
     06. REVEAL-АНИМАЦИИ
     ======================================================================== */
  function initReveal() {
    const elements = $$('[data-reveal]');
    if (!elements.length) return;

    if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
      elements.forEach((el) => el.classList.add('is-revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-revealed');
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    );

    elements.forEach((el) => observer.observe(el));
  }

  /* ========================================================================
     07. FAQ-АККОРДЕОН
     ======================================================================== */
  function initAccordions() {
    $$('[data-accordion]').forEach((accordion) => {
      const triggers = $$('.faq-item__trigger', accordion);
      const items = triggers.map((trigger) => trigger.closest('.faq-item')).filter(Boolean);

      const closeItem = (item) => {
        item.classList.remove('is-open');
        const trigger = $('.faq-item__trigger', item);
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
      };

      const openItem = (item) => {
        item.classList.add('is-open');
        const trigger = $('.faq-item__trigger', item);
        if (trigger) trigger.setAttribute('aria-expanded', 'true');
      };

      triggers.forEach((trigger, index) => {
        const item = items[index];
        trigger.addEventListener('click', () => {
          const isOpen = item.classList.contains('is-open');
          items.forEach((other) => {
            if (other !== item) closeItem(other);
          });
          if (isOpen) closeItem(item);
          else openItem(item);
        });

        trigger.addEventListener('keydown', (event) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          let nextIndex = index;
          if (event.key === 'ArrowDown') nextIndex = (index + 1) % triggers.length;
          if (event.key === 'ArrowUp') nextIndex = (index - 1 + triggers.length) % triggers.length;
          if (event.key === 'Home') nextIndex = 0;
          if (event.key === 'End') nextIndex = triggers.length - 1;
          triggers[nextIndex].focus();
        });
      });
    });
  }

  /* ========================================================================
     08. ВКЛАДКИ ЦЕН (ARIA tabs)
     ======================================================================== */
  function initPriceTabs() {
    const tablist = $('.price-tabs');
    if (!tablist) return;

    const tabs = $$('[role="tab"]', tablist);
    if (!tabs.length) return;

    const panels = tabs
      .map((tab) => document.getElementById(tab.getAttribute('aria-controls')))
      .filter(Boolean);

    function activate(tab, moveFocus) {
      tabs.forEach((item) => {
        const selected = item === tab;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
      });
      panels.forEach((panel) => {
        panel.hidden = panel.id !== tab.getAttribute('aria-controls');
      });
      if (moveFocus) tab.focus();
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activate(tab, false));
      tab.addEventListener('keydown', (event) => {
        let nextIndex = index;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = tabs.length - 1;
        else return;
        event.preventDefault();
        activate(tabs[nextIndex], true);
      });
    });
  }

  /* ========================================================================
     09. ФИЛЬТР РАБОТ И ЛАЙТБОКС
     ======================================================================== */
  function pluralize(count, forms) {
    const n = Math.abs(count) % 100;
    const n1 = n % 10;
    if (n > 10 && n < 20) return forms[2];
    if (n1 > 1 && n1 < 5) return forms[1];
    if (n1 === 1) return forms[0];
    return forms[2];
  }

  function initWorks() {
    const grid = $('#works-grid');
    if (!grid) return;

    const cards = $$('.work-card', grid);
    const filterButtons = $$('[data-filter]');
    const countEl = $('#works-count');

    /* --- Фильтр --- */
    function applyFilter(filter) {
      let shown = 0;
      cards.forEach((card) => {
        const show = filter === 'all' || card.dataset.category === filter;
        card.hidden = !show;
        if (show) {
          shown += 1;
          card.classList.add('is-revealed');
          card.classList.remove('is-entering');
          void card.offsetWidth;
          card.classList.add('is-entering');
        } else {
          card.classList.remove('is-entering');
        }
      });
      if (countEl) {
        countEl.textContent = `${shown} ${pluralize(shown, ['кейс', 'кейса', 'кейсов'])}`;
      }
    }

    filterButtons.forEach((button) => {
      button.addEventListener('click', () => {
        filterButtons.forEach((item) => {
          const active = item === button;
          item.classList.toggle('is-active', active);
          item.setAttribute('aria-pressed', String(active));
        });
        applyFilter(button.dataset.filter || 'all');
      });
    });

    /* --- Лайтбокс --- */
    const lbImg = $('#lightbox-img');
    const lbTitle = $('#lightbox-title');
    const lbText = $('#lightbox-text');
    const lbTag = $('#lightbox-tag');
    const lbLocation = $('#lightbox-location');
    const lbTime = $('#lightbox-time');
    const lbCounter = $('#lightbox-counter');
    const lbPrev = $('#lightbox-prev');
    const lbNext = $('#lightbox-next');

    let items = [];
    let index = 0;

    const visibleCards = () => cards.filter((card) => !card.hidden);
    const text = (card, selector) => {
      const el = $(selector, card);
      return el ? el.textContent.trim() : '';
    };

    function renderLightbox() {
      const card = items[index];
      if (!card || !lbImg) return;
      const img = $('img', card);
      const timeIcon = $('.work-card__time', card);
      if (img) {
        lbImg.src = img.getAttribute('src') || img.currentSrc || img.src;
        lbImg.alt = img.alt || '';
      }
      if (lbTitle) lbTitle.textContent = text(card, '[data-work-title]');
      if (lbText) lbText.textContent = text(card, '[data-work-text]');
      if (lbTag) lbTag.textContent = text(card, '[data-work-tag]');
      if (lbLocation) lbLocation.textContent = text(card, '[data-work-location]');
      if (lbTime) {
        const timeEl = timeIcon ? $('[data-work-time]', timeIcon) : null;
        lbTime.textContent = timeEl ? timeEl.textContent.trim() : '';
      }
      if (lbCounter) lbCounter.textContent = `${index + 1} / ${items.length}`;
      const multiple = items.length > 1;
      if (lbPrev) lbPrev.disabled = !multiple;
      if (lbNext) lbNext.disabled = !multiple;
    }

    function moveLightbox(delta) {
      if (items.length < 2) return;
      index = (index + delta + items.length) % items.length;
      renderLightbox();
    }

    function openLightbox(card) {
      if (!lightbox) return;
      items = visibleCards();
      index = Math.max(0, items.indexOf(card));
      renderLightbox();
      openDialog(lightbox);
    }

    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-lightbox]');
      if (!trigger) return;
      event.preventDefault();
      const card = trigger.closest('.work-card');
      if (card) openLightbox(card);
    });

    if (lbPrev) lbPrev.addEventListener('click', () => moveLightbox(-1));
    if (lbNext) lbNext.addEventListener('click', () => moveLightbox(1));
    if (lightbox) {
      lightbox.addEventListener('keydown', (event) => {
        if (!lightbox.open) return;
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          moveLightbox(-1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          moveLightbox(1);
        }
      });
      lightbox.addEventListener('close', () => {
        if (lbImg) lbImg.removeAttribute('src');
      });
    }
  }

  /* ========================================================================
     ИНИЦИАЛИЗАЦИЯ
     ======================================================================== */
  function init() {
    applyContactConfig();

    /* Обычные формы (в секции контактов) */
    $$('[data-lead-form]').forEach((form) => setupLeadForm(form));

    initDialogs();
    initAnchors();
    initLeadDialog();
    initHeaderAndScroll();
    initReveal();
    initAccordions();
    initPriceTabs();
    initWorks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

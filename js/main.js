/* ==========================================================================
   alohomora.by — логика сайта (vanilla JS, без зависимостей)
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
      person: 'Мастер',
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

  /* Реквизиты исполнителя из js/config.js → legal. Пока пусто — блоки скрыты. */
  function applyLegalInfo() {
    const legal = CONFIG.legal || {};
    if (!legal.operator) {
      $$('[data-legal-info]').forEach((el) => { el.hidden = true; });
      return;
    }
    const parts = [`Исполнитель: ${legal.operator}`];
    if (legal.unp) parts.push(`УНП ${legal.unp}`);
    if (legal.address) parts.push(legal.address);

    const bank = [];
    if (legal.bankAccount) {
      bank.push(`Р/с ${legal.bankAccount}${legal.bankCurrency ? ` (${legal.bankCurrency})` : ''}`);
    }
    if (legal.bankName) bank.push(legal.bankName);
    if (legal.bankCode) bank.push(`код банка ${legal.bankCode}`);
    if (legal.bankUnp) bank.push(`УНП банка ${legal.bankUnp}`);
    if (legal.bankAddress) bank.push(`адрес банка: ${legal.bankAddress}`);
    if (bank.length) parts.push(`Банковские реквизиты: ${bank.join(', ')}`);

    $$('[data-legal-info]').forEach((el) => {
      el.textContent = `${parts.join('. ')}.`;
      el.hidden = false;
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
      /* Совместимо с Formspree, Web3Forms, Getform и аналогичными сервисами.
         replyto не передаём: Web3Forms ждёт там e-mail, а не телефон. */
      const emailPayload = Object.assign({}, data, {
        subject: `Заявка с сайта — ${data.name || 'без имени'}`,
        from_name: data.name || 'Клиент'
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
        `Новая заявка — ${CONFIG.brand || 'alohomora.by'}`,
        `Имя: ${data.name || 'не указано'}`,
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
      console.warn('[alohomora.by] Не заполнены настройки формы в js/config.js — используется демо-режим.');
    }

    const delay = Math.max(0, Number(FORM_CONFIG.demoDelayMs) || 0);
    return new Promise((resolve) => {
      window.setTimeout(() => {
        console.info('[alohomora.by] Демо-заявка (режим demo). Данные для проверки:', data);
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
      /* Имя необязательно: проверяем только если его указали */
      if (!value) return '';
      if (value.length < 2) return 'Если указываете имя — минимум 2 символа.';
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
        botcheck: Boolean(form.elements.botcheck && form.elements.botcheck.checked),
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
        console.error('[alohomora.by] Не удалось отправить заявку:', error);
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
  const menuDialog = $('#mobile-menu'); // fixed-оверлей меню (не <dialog>)
  const menuInner = menuDialog ? $('.menu-drawer__inner', menuDialog) : null;
  const menuBackdrop = menuDialog ? $('.menu-drawer__backdrop', menuDialog) : null;
  const messengerSheet = $('#messenger-sheet');
  const menuOpenButtons = $$('[data-open-menu]');
  const pageInertTargets = ['#main', '.site-header', '.site-footer', '.mobile-bar', '.to-top', '.skip-link']
    .map((selector) => $(selector))
    .filter(Boolean);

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

  function syncDialogState() {
    /* Нативные <dialog> (форма, лайтбокс, шторка) блокируют фон через body;
       мобильное меню работает как отдельный оверлей и фон не фиксирует. */
    const active = Boolean(document.querySelector('dialog[open]'));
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

  /* ========================================================================
     МОБИЛЬНОЕ МЕНЮ — собственный fixed-оверлей (не <dialog>)
     ------------------------------------------------------------------------
     Панель постоянно находится в DOM и заранее вынесена в композитный слой.
     Открытие/закрытие — только переключение классов и transform:
     без showModal(), ::backdrop, фиксации body и перерисовки страницы.
     ======================================================================== */
  let menuIsClosing = false;
  let menuCloseTimer = 0;
  let menuCloseCallback = null;
  let menuEndHandler = null;
  let menuLastFocused = null;

  function isMenuActive() {
    return Boolean(
      menuDialog &&
      (menuDialog.classList.contains('is-open') || menuDialog.classList.contains('is-closing'))
    );
  }

  function clearMenuTimers() {
    if (menuCloseTimer) {
      window.clearTimeout(menuCloseTimer);
      menuCloseTimer = 0;
    }
    if (menuInner && menuEndHandler) {
      menuInner.removeEventListener('transitionend', menuEndHandler);
      menuEndHandler = null;
    }
  }

  /* Высота панели фиксируется по реально видимой области в момент открытия:
     если Safari из-за смены тулбара изменит вьюпорт, панель не будет прыгать. */
  function setMenuPanelHeight() {
    if (!menuInner) return;
    const height = Math.round(
      window.visualViewport ? window.visualViewport.height : window.innerHeight
    );
    if (height > 0 && menuInner.style.height !== `${height}px`) {
      menuInner.style.height = `${height}px`;
    }
  }

  function setBackgroundInert(isInert) {
    pageInertTargets.forEach((el) => {
      if (isInert) el.setAttribute('inert', '');
      else el.removeAttribute('inert');
    });
  }

  function openMenu() {
    if (!menuDialog || !menuInner) return;

    /* Повторное открытие во время закрытия: возвращаем панель обратно без рывка */
    if (menuIsClosing) {
      clearMenuTimers();
      menuIsClosing = false;
      menuCloseCallback = null;
      menuDialog.classList.remove('is-closing');
      menuDialog.classList.add('is-open');
      return;
    }
    if (menuDialog.classList.contains('is-open')) return;

    menuLastFocused =
      document.activeElement && document.activeElement !== document.body
        ? document.activeElement
        : menuOpenButtons[0] || null;

    setMenuPanelHeight();

    /* Снимаем inert с меню и переводим фон в inert: фокус и клики остаются внутри оверлея */
    menuDialog.removeAttribute('inert');
    menuDialog.setAttribute('aria-hidden', 'false');
    setBackgroundInert(true);

    /* Только переключение класса: слой панели уже прогрет, transform идёт на композиторе */
    menuDialog.classList.add('is-open');
    document.documentElement.classList.add('has-menu-open');
    menuOpenButtons.forEach((button) => button.setAttribute('aria-expanded', 'true'));

    const closeButton = $('[data-close-menu]', menuDialog);
    if (closeButton) closeButton.focus({ preventScroll: true });
  }

  function closeMenu(options = {}) {
    if (!menuDialog || !menuInner) {
      if (typeof options.afterClose === 'function') options.afterClose();
      return;
    }
    if (!menuDialog.classList.contains('is-open') && !menuIsClosing) {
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

    if (prefersReducedMotion()) {
      finishMenuClose(restoreFocus);
      return;
    }

    const finish = () => finishMenuClose(restoreFocus);
    menuDialog.classList.add('is-closing');
    menuDialog.classList.remove('is-open');

    menuEndHandler = (event) => {
      if (event.target !== menuInner) return;
      if (event.propertyName !== 'transform' && event.propertyName !== '-webkit-transform') return;
      finish();
    };
    menuInner.addEventListener('transitionend', menuEndHandler);
    /* Страховка на случай, если transitionend не сработает (например, в фоне) */
    menuCloseTimer = window.setTimeout(finish, 320);
  }

  function finishMenuClose(restoreFocus) {
    if (!menuIsClosing || !menuDialog) return;
    clearMenuTimers();
    menuIsClosing = false;
    menuDialog.classList.remove('is-open', 'is-closing');
    menuDialog.setAttribute('aria-hidden', 'true');
    menuDialog.setAttribute('inert', '');
    setBackgroundInert(false);
    document.documentElement.classList.remove('has-menu-open');
    menuOpenButtons.forEach((button) => button.setAttribute('aria-expanded', 'false'));

    const callback = menuCloseCallback;
    menuCloseCallback = null;

    if (callback) {
      callback();
      menuLastFocused = null;
      return;
    }

    if (restoreFocus) {
      const target =
        menuLastFocused && menuLastFocused.getClientRects().length
          ? menuLastFocused
          : menuOpenButtons[0];
      if (target) target.focus({ preventScroll: true });
    }
    menuLastFocused = null;
  }

  function initMenu() {
    if (!menuDialog || !menuInner) return;

    menuOpenButtons.forEach((button) => button.addEventListener('click', openMenu));

    /* Крестик и клик по свободному фону (планшет / узкое окно десктопа) */
    menuDialog.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-menu]')) {
        closeMenu();
        return;
      }
      if (event.target === menuDialog || event.target === menuBackdrop) closeMenu();
    });

    /* Клавиатура: Esc, focus trap по Tab, защита от прокрутки фона клавишами */
    menuDialog.addEventListener('keydown', (event) => {
      if (!menuDialog.classList.contains('is-open')) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
        return;
      }
      if (['PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusables = $$('a[href], button:not([disabled])', menuInner).filter(
        (el) => el.getClientRects().length > 0 && !el.closest('[hidden]')
      );
      if (!focusables.length) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !menuInner.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !menuInner.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    });

    /* На десктопной ширине меню закрывается автоматически */
    const desktopQuery = window.matchMedia('(min-width: 1120px)');
    const handleDesktop = (event) => {
      if (event.matches && menuDialog.classList.contains('is-open') && !menuIsClosing) {
        closeMenu({ restoreFocus: false });
      }
    };
    if (desktopQuery.addEventListener) desktopQuery.addEventListener('change', handleDesktop);
    else if (desktopQuery.addListener) desktopQuery.addListener(handleDesktop);

    /* Поворот экрана: пересчитываем зафиксированную высоту открытой панели */
    window.addEventListener('orientationchange', () => {
      window.setTimeout(() => {
        if (menuDialog.classList.contains('is-open')) setMenuPanelHeight();
      }, 180);
    }, { passive: true });
  }

  /* Защита от прокрутки страницы под открытым меню без фиксации body:
     тач и колесо мыши блокируются вне прокручиваемого списка ссылок. */
  document.addEventListener('touchmove', (event) => {
    if (!isMenuActive()) return;
    const target = event.target;
    const nav = target && typeof target.closest === 'function' ? target.closest('.menu-drawer__nav') : null;
    if (nav && nav.scrollHeight > nav.clientHeight + 1) return;
    if (event.cancelable) event.preventDefault();
  }, { passive: false });

  document.addEventListener('wheel', (event) => {
    if (!isMenuActive()) return;
    const target = event.target;
    const nav = target && typeof target.closest === 'function' ? target.closest('.menu-drawer__nav') : null;
    if (nav && nav.scrollHeight > nav.clientHeight + 1) {
      const atTop = nav.scrollTop <= 0;
      const atBottom = nav.scrollTop + nav.clientHeight >= nav.scrollHeight - 1;
      if (!((event.deltaY < 0 && atTop) || (event.deltaY > 0 && atBottom))) return;
    }
    if (event.cancelable) event.preventDefault();
  }, { passive: false });

  function initDialogs() {
    $$('dialog').forEach((dialog) => {
      dialog.addEventListener('close', syncDialogState);
      dialog.addEventListener('cancel', () => {
        /* нативное закрытие по Esc: синхронизация после события close */
        window.setTimeout(syncDialogState, 0);
      });
      dialog.addEventListener('click', (event) => {
        /* Клик по затемнённому фону (сам элемент dialog, не панель) закрывает окно */
        if (event.target !== dialog) return;
        closeDialog(dialog);
      });
    });

    document.addEventListener('click', (event) => {
      const closeButton = event.target.closest('[data-close-dialog]');
      if (!closeButton) return;
      closeDialog(closeButton.closest('dialog'));
    });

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
        const triggerInMenu = Boolean(lastLeadTrigger.closest('#mobile-menu'));
        if (triggerInMenu || (triggerDialog && !triggerDialog.open)) {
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

    const spySections = ['services', 'prices', 'guarantees', 'process', 'faq']
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    function setActiveNav(activeId) {
      navLinks.forEach((link, id) => {
        const isActive = id === activeId;
        link.classList.toggle('is-active', isActive);
        if (isActive) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }

    /* Подсветка пунктов меню через IntersectionObserver:
       без чтения геометрии секций на каждом кадре и без принудительного layout при запуске. */
    if (spySections.length && 'IntersectionObserver' in window) {
      const visibleSections = new Set();
      const spyObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) visibleSections.add(entry.target.id);
          else visibleSections.delete(entry.target.id);
        });
        let activeId = '';
        spySections.forEach((section) => {
          if (visibleSections.has(section.id)) activeId = section.id;
        });
        setActiveNav(activeId);
      }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
      spySections.forEach((section) => spyObserver.observe(section));
    }

    /* Шапка и кнопка «Наверх»: только чтение scrollY, без layout-метрик */
    let ticking = false;
    function updateOnScroll() {
      ticking = false;
      const y = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (header) header.classList.toggle('is-scrolled', y > 14);
      if (toTop) toTop.classList.toggle('is-visible', y > 700);
    }
    function requestUpdate() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(updateOnScroll);
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    updateOnScroll();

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
     09. МАГИЯ: ЗОЛОТАЯ ПЫЛЬ В HERO И ИСКРЫ ПРИ КЛИКЕ
     ======================================================================== */
  function initMagicDust() {
    if (prefersReducedMotion()) return;
    const host = $('.hero__bg');
    if (!host) return;

    const layer = document.createElement('div');
    layer.className = 'hero__motes';
    layer.setAttribute('aria-hidden', 'true');

    const count = window.matchMedia('(max-width: 640px)').matches ? 10 : 16;
    for (let i = 0; i < count; i += 1) {
      const mote = document.createElement('i');
      mote.className = 'hero__mote';
      const size = 2 + Math.random() * 3.5;
      mote.style.left = `${(2 + Math.random() * 96).toFixed(2)}%`;
      mote.style.top = `${(8 + Math.random() * 82).toFixed(2)}%`;
      mote.style.width = `${size.toFixed(2)}px`;
      mote.style.height = `${size.toFixed(2)}px`;
      mote.style.setProperty('--dur', `${(10 + Math.random() * 10).toFixed(1)}s`);
      mote.style.setProperty('--delay', `-${(Math.random() * 18).toFixed(1)}s`);
      mote.style.setProperty('--drift', `${(Math.random() * 70 - 35).toFixed(0)}px`);
      mote.style.setProperty('--rise', `-${(110 + Math.random() * 190).toFixed(0)}px`);
      mote.style.setProperty('--max-o', (0.35 + Math.random() * 0.5).toFixed(2));
      layer.appendChild(mote);
    }
    host.appendChild(layer);
  }

  function initMagicSparks() {
    const selector = '.btn, .service-card__link, .price-tab, .contact-call, .social-btn, .chip, .header-phone, .icon-btn';
    document.addEventListener('pointerdown', (event) => {
      if (prefersReducedMotion()) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const target = event.target instanceof Element ? event.target.closest(selector) : null;
      if (!target) return;

      const burst = document.createElement('span');
      burst.className = 'magic-burst';
      burst.setAttribute('aria-hidden', 'true');
      const rect = target.getBoundingClientRect();
      const x = event.clientX || rect.left + rect.width / 2;
      const y = event.clientY || rect.top + rect.height / 2;
      burst.style.left = `${x}px`;
      burst.style.top = `${y}px`;

      for (let i = 0; i < 7; i += 1) {
        const spark = document.createElement('i');
        const angle = (Math.PI * 2 * i) / 7 + Math.random() * 0.7;
        const distance = 18 + Math.random() * 24;
        spark.style.setProperty('--dx', `${(Math.cos(angle) * distance).toFixed(1)}px`);
        spark.style.setProperty('--dy', `${(Math.sin(angle) * distance - 8).toFixed(1)}px`);
        spark.style.setProperty('--sz', `${(3 + Math.random() * 4).toFixed(1)}px`);
        burst.appendChild(spark);
      }
      document.body.appendChild(burst);
      window.setTimeout(() => burst.remove(), 750);
    }, { passive: true });
  }

  /* ========================================================================
     ИНИЦИАЛИЗАЦИЯ
     ======================================================================== */
  function init() {
    applyContactConfig();
    applyLegalInfo();

    /* Обычные формы (в секции контактов) */
    $$('[data-lead-form]').forEach((form) => setupLeadForm(form));

    initMenu();
    initDialogs();
    initAnchors();
    initLeadDialog();
    initHeaderAndScroll();
    initReveal();
    initAccordions();
    initPriceTabs();
    initMagicDust();
    initMagicSparks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

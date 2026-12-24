const конфиг = window.НАСТРОЙКИ_САЙТА;
if (!конфиг) {
  console.error('НАСТРОЙКИ.js не загружен — сайт не может работать');
  document.body.innerHTML = '<div style="padding:2rem;text-align:center;font-family:sans-serif">Не удалось загрузить настройки сайта. Обновите страницу.</div>';
  throw new Error('CONFIG_MISSING');
}
const заголовки = конфиг.ЗАГОЛОВКИ;
const организаторы = конфиг.ОРГАНИЗАТОРЫ || new Array();
const чистыйТелефон = (тел) => '+' + String(тел).replace(/\D/g, '');
/* === CLIPBOARD SAFE COPY === */
function copyTextSafe(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, 99999);
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    document.body.removeChild(ta);
    try { window.getSelection()?.removeAllRanges(); } catch {}
    if (!copied && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
        copied = true;
    }
    return copied;
}

/* === MAX HELP MODAL === */
function showMaxHelpModal(titleText, descText, targetUrl) {
    const finalUrl = targetUrl || ('https://web.max' + '.ru');
    let box = document.getElementById('maxHelpOverlay');
    if (!box) {
        box = document.createElement('div');
        box.id = 'maxHelpOverlay';
        box.className = 'max-help-overlay';
        box.innerHTML = `
            <div class="max-help-card" role="dialog" aria-modal="true">
                <div class="max-help-icon">📋</div>
                <h4 class="max-help-title" id="maxHelpTitle"></h4>
                <p class="max-help-desc" id="maxHelpDesc"></p>
                <p class="max-help-timer" id="maxHelpTimer"></p>
                <div class="max-help-actions">
                    <a href="https://max.ru" target="_blank" rel="noopener" class="btn btn-full" id="maxHelpGoBtn">Открыть MAX сейчас ↗</a>
                    <button type="button" class="btn-ghost btn-full" id="maxHelpCloseBtn">Отмена / закрыть</button>
                </div>
            </div>
        `;
        document.body.appendChild(box);
        const closeBox = () => {
            clearInterval(box._countdownTimer);
            box.classList.remove('is-open');
        };
        box.addEventListener('click', (e) => { if (e.target === box) closeBox(); });
        box.querySelector('#maxHelpCloseBtn').addEventListener('click', closeBox);
        box.querySelector('#maxHelpGoBtn').addEventListener('click', () => {
            clearInterval(box._countdownTimer);
            setTimeout(closeBox, 450);
        });
    }
    clearInterval(box._countdownTimer);
    box.querySelector('#maxHelpTitle').textContent = titleText;
    box.querySelector('#maxHelpDesc').textContent = descText;
    const goBtn = box.querySelector('#maxHelpGoBtn');
    const timerEl = box.querySelector('#maxHelpTimer');
    goBtn.href = finalUrl;

    let secLeft = 3;
    timerEl.textContent = `MAX откроется автоматически через ${secLeft} сек…`;
    box.classList.remove('is-open');
    requestAnimationFrame(() => {
        requestAnimationFrame(() => box.classList.add('is-open'));
    });

    box._countdownTimer = setInterval(() => {
        secLeft -= 1;
        if (secLeft > 0) {
            timerEl.textContent = `MAX откроется автоматически через ${secLeft} сек…`;
        } else {
            clearInterval(box._countdownTimer);
            timerEl.textContent = 'Открываем MAX… (если вкладка не открылась, нажмите кнопку ниже)';
            window.open(finalUrl, '_blank', 'noopener');
        }
    }, 1000);
}

const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/* === SHOW DEEPLINK: BASE URL === */
function getBasePublicUrl() {
    const og = document.querySelector('meta[property="og:url"]');
    return window.location.protocol.startsWith('http')
        ? window.location.href.split('#')[0].split('?')[0]
        : (og ? og.content : window.location.href.split('#')[0].split('?')[0]);
}

/* === SHOW DEEPLINK: SLUG === */
function getShowSlug(показ, idx) {
    const m = String(показ.дата_iso || '').match(/^(\d{4}-\d{2}-\d{2})/);
    const base = m ? m[1] : String(idx + 1);
    const sameDay = (Array.isArray(конфиг.ПОКАЗЫ) ? конфиг.ПОКАЗЫ : [])
        .filter((p) => String(p.дата_iso || '').startsWith(base));
    return sameDay.length > 1 ? `${base}-${idx + 1}` : base;
}

/* === SHOW DEEPLINK: BUILD URL === */
function buildShowShareUrl(показ, idx) {
    const base = getBasePublicUrl();
    const slug = getShowSlug(показ, idx);
    return `${base}?show=${encodeURIComponent(slug)}`;
}

/* === SHOW DEEPLINK: BUILD SHARE TEXT === */
function buildShowShareText(показ) {
    const адрес = String(показ.адрес || '').trim();
    const адресСтрока = адрес && !/уточня/i.test(адрес) ? ` (${адрес})` : '';
    return [
        `Приглашаем на добрую новогоднюю сказку ${заголовки.название} (0+)!`,
        `📅 ${показ.дата_полно}`,
        `📍 ${показ.место_полно}${адресСтрока}`,
        `Вход свободный!`
    ].join('\n');
}

/* === PHOTO GALLERY DATA === */
function getShowPhotos(показ, idx) {
    const map = (window.ФОТО_ГАЛЕРЕЯ && typeof window.ФОТО_ГАЛЕРЕЯ === 'object') ? window.ФОТО_ГАЛЕРЕЯ : {};
    const slug = getShowSlug(показ, idx);
    const dateKey = String(показ.дата_iso || '').slice(0, 10);
    const key = Array.isArray(map[slug]) && map[slug].length
        ? slug
        : (Array.isArray(map[dateKey]) && map[dateKey].length ? dateKey : '');
    if (!key) return null;
    return { slug: key, files: map[key] };
}

function shouldUseCompactPhotos() {
    return isMobile || isSlowNet || window.innerWidth <= 768;
}

const TOMSK_OFFSET = '+07:00';
const длительностьПоказаМин = Number(конфиг.ДЛИТЕЛЬНОСТЬ_ПОКАЗА_МИН) || 90;
/* === DATE PARSING === */
function parseEventDate(iso) {
  const s = String(iso).trim();
  if (/[zZ]$/.test(s) || /[+-]\d{2}:?\d{2}$/.test(s)) return new Date(s);
  return new Date(s + TOMSK_OFFSET);
}
/* === ICS CALENDAR EXPORT === */
function icsLocalFromDate(d) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tomsk', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}${get('month')}${get('day')}T${get('hour')}${get('minute')}${get('second')}`;
}

const uiBadge = document.getElementById('uiBadge');
if (заголовки.коллектив) {
    const troupeMatch = String(заголовки.коллектив).match(/^(.*?)\s*(«[^»]+»)\s*$/);
    const troupeHtml = troupeMatch
        ? `<span class="badge-troupe">${troupeMatch[1]}</span><span class="badge-troupe-name">${troupeMatch[2]}</span>`
        : `<span class="badge-troupe">${заголовки.коллектив}</span>`;
    uiBadge.innerHTML = troupeHtml
        + (заголовки.город ? `<span class="badge-city">${заголовки.город}</span>` : '');
} else {
    uiBadge.textContent = (заголовки.коллектив || заголовки.плашка || '') || '';
}
document.getElementById('uiTitle').textContent = заголовки.название;
const uiSubtitleEl = document.getElementById('uiSubtitle');
uiSubtitleEl.textContent = заголовки.описание;
if (заголовки.возраст) {
    uiSubtitleEl.insertAdjacentHTML("beforeend", ` <span class="badge-age">${заголовки.возраст}</span>`);
}
document.getElementById('uiScheduleHeading').textContent = заголовки.заголовок_расписания;

const footerOrg = document.getElementById('footerOrganizer');
if (footerOrg && организаторы.length > 0 && организаторы[0].имя) {
    footerOrg.textContent = организаторы[0].имя;
}
const footerPhones = document.getElementById('footerPhones');
организаторы.forEach((орг) => {
    if (!орг.телефон) return;
    const label = (организаторы.length > 1 && орг.имя ? орг.имя + ': ' : '') + орг.телефон;
    if (isMobile) {
        const a = document.createElement('a');
        a.className = 'footer-phone-interactive';
        a.href = 'tel:' + чистыйТелефон(орг.телефон);
        a.textContent = label;
        footerPhones.appendChild(a);
    } else {
        const span = document.createElement('span');
        span.className = 'footer-phone-interactive';
        span.textContent = label;
        span.addEventListener('click', () => {
            if (copyTextSafe(орг.телефон)) {
                span.textContent = 'Скопировано ✓';
                setTimeout(() => { span.textContent = label; }, 2000);
            }
        });
        footerPhones.appendChild(span);
    }
});

const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
const isSlowNet = Boolean(conn && (conn.saveData || ['slow-2g', '2g', '3g'].includes(conn.effectiveType)));
if (isSlowNet) document.body.classList.add('slow-net');

const scheduleList = document.getElementById('scheduleList');
const сейчасTs = Date.now();
let ближайшийНайден = false;

const списокПоказов = Array.isArray(конфиг.ПОКАЗЫ) ? конфиг.ПОКАЗЫ : [];
if (списокПоказов.length === 0) {
    scheduleList.innerHTML = '<div class="side-item is-past"><span>Расписание уточняется</span><div class="side-right"><strong>Следите за обновлениями</strong></div></div>';
} else {
списокПоказов.forEach((показ, idx) => {
    const датаПоказа = parseEventDate(показ.дата_iso);
    const прошёл = датаПоказа.getTime() < сейчасTs;
    const ближайший = !прошёл && !ближайшийНайден;
    if (ближайший) ближайшийНайден = true;

    const фотоНабор = прошёл ? getShowPhotos(показ, idx) : null;
    const естьФото = Boolean(фотоНабор && фотоНабор.files.length > 0);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'side-item'
        + (прошёл ? ' is-past' : '')
        + (ближайший ? ' is-nearest' : '')
        + (естьФото ? ' has-photos' : '');
    const hintHtml = естьФото
        ? `<span class="side-hint side-hint-photo">📷 Фото (${фотоНабор.files.length})</span>`
        : `<span class="side-hint">${ближайший ? 'Скоро →' : 'Адрес →'}</span>`;
    btn.innerHTML = `<span>${показ.дата_кратко}${прошёл ? ' • прошёл' : ''}</span><div class="side-right"><strong>${показ.место_кратко}</strong>${hintHtml}</div>`;
    btn.addEventListener('click', () => {
        if (естьФото) открытьГалерею(показ, idx);
        else открытьМодалку(показ, idx);
    });
    scheduleList.appendChild(btn);
    });
}

const modal = document.getElementById('bookingModal');
const rsvpGrid = document.querySelector('.rsvp-grid');
const callBookList = document.getElementById('callBookList');
const mapBookBtn = document.getElementById('mapBookBtn');
const icsBookBtn = document.getElementById('icsBookBtn');
const closeModalBtn = document.getElementById('closeModalBtn');
let текущийПоказ = null;
let текстОтметки = '';
let lastFocusedEl = null;
let savedScrollY = 0;

/* === BODY SCROLL LOCK === */
function lockBodyScroll() {
    if (document.body.classList.contains('modal-open')) return;
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    document.body.style.top = `-${savedScrollY}px`;
    document.body.classList.add('modal-open');
}

/* === BODY SCROLL UNLOCK === */
function unlockBodyScroll() {
    if (!document.body.classList.contains('modal-open')) return;
    document.body.classList.remove('modal-open');
    document.body.style.top = '';
    window.scrollTo(0, savedScrollY);
}

/* === OPEN MODAL === */
function открытьМодалку(показ, показIdx) {
    lastFocusedEl = document.activeElement;
    lockBodyScroll();
    текущийПоказ = показ;
    document.getElementById('modalPlaceText').textContent = показ.место_полно
        .replace(/Районный Дом культуры/g, 'Районный\u00A0Дом\u00A0культуры')
        .replace(/Дом культуры/g, 'Дом\u00A0культуры')
        .replace(/Моряковский Затон/g, 'Моряковский\u00A0Затон');
    document.getElementById('modalDateText').textContent = показ.дата_полно + ' • Вход свободный (0+)';
    document.getElementById('modalAddrText').textContent = 'Адрес: ' + показ.адрес;
    const показПрошёл = parseEventDate(показ.дата_iso).getTime() < Date.now();
    const rsvpLabelEl = document.querySelector('.rsvp-label');
    if (rsvpLabelEl) {
        rsvpLabelEl.textContent = показПрошёл ? 'Связаться с организаторами:' : 'Отметиться, что придёте:';
    }
    if (icsBookBtn) {
        icsBookBtn.hidden = показПрошёл;
    }
    const mapBtnEl = document.getElementById('mapBookBtn');
    if (mapBtnEl) {
        mapBtnEl.hidden = показПрошёл;
    }
    текстОтметки = показПрошёл
        ? `Здравствуйте! Пишу по поводу прошедшего спектакля ${заголовки.название} — ${показ.дата_полно} (${показ.место_полно}).`
        : `Здравствуйте! Планируем прийти на спектакль ${заголовки.название} — ${показ.дата_полно} (${показ.место_полно}).`;

    const oldOrgBlock = rsvpGrid.parentElement?.querySelector('.modal-organizers-box');
    if (oldOrgBlock) oldOrgBlock.remove();

    const orgBox = document.createElement('div');
    orgBox.className = 'modal-organizers-box';
    организаторы.forEach((орг) => {
        if (!орг.имя && !орг.телефон) return;
        const row = document.createElement('div');
        row.className = 'modal-organizer-row';

        if (орг.имя) {
            const nameEl = document.createElement('span');
            nameEl.className = 'modal-org-name';
            nameEl.textContent = орг.имя;
            row.appendChild(nameEl);
        }

        if (орг.телефон) {
            if (isMobile) {
                const telLink = document.createElement('a');
                telLink.className = 'modal-org-phone';
                telLink.href = 'tel:' + чистыйТелефон(орг.телефон);
                telLink.textContent = орг.телефон;
                row.appendChild(telLink);
            } else {
                const telSpan = document.createElement('span');
                telSpan.className = 'modal-org-phone';
                telSpan.textContent = орг.телефон;
                telSpan.addEventListener('click', () => {
                    if (copyTextSafe(орг.телефон)) {
                        telSpan.textContent = 'Скопировано ✓';
                        setTimeout(() => { telSpan.textContent = орг.телефон; }, 2000);
                        const toast = document.getElementById('rsvpToast');
                        if (toast) {
                            toast.textContent = `Номер ${орг.телефон} скопирован ✓`;
                            setTimeout(() => { toast.textContent = ''; }, 3200);
                        }
                    }
                });
                row.appendChild(telSpan);
            }
        }
        orgBox.appendChild(row);
    });
    if (orgBox.children.length > 0 && rsvpGrid.parentElement) {
        rsvpGrid.parentElement.insertBefore(orgBox, rsvpGrid);
    }

    rsvpGrid.innerHTML = '';
    const тгЛюди = организаторы.filter((о) => о.телеграм);
    тгЛюди.forEach((орг) => {
        const a = document.createElement('a');
        if (!isMobile) { a.target = '_blank'; a.rel = 'noopener'; }
        a.className = 'btn btn-rsvp';
        const u = new URL('https://t' + '.me');
        u.pathname = '/' + орг.телеграм.replace(/^@/, '');
        u.searchParams.set('text', текстОтметки);
        a.href = u.toString();
        a.textContent = тгЛюди.length > 1 && орг.имя ? `TG (${орг.имя})` : 'Telegram';
        rsvpGrid.appendChild(a);
    });

    const максЛюди = организаторы.filter((о) => о.макс);
    const списокМакс = максЛюди.length > 0 ? максЛюди : [{ макс: '' }];
    списокМакс.forEach((орг) => {
        const maxBtn = document.createElement('a');
        const rawMax = String(орг.макс || '').trim();
        if (rawMax.startsWith('http://') || rawMax.startsWith('https://')) {
            maxBtn.href = rawMax;
        } else {
            const uMax = new URL('https://max' + '.ru');
            if (rawMax) uMax.pathname = '/' + rawMax.replace(/^@/, '').replace(/^\//, '');
            maxBtn.href = uMax.toString();
        }
        if (!isMobile) { maxBtn.target = '_blank'; maxBtn.rel = 'noopener'; }
        maxBtn.className = 'btn btn-rsvp';
        maxBtn.textContent = максЛюди.length > 1 && орг.имя ? `MAX (${орг.имя})` : 'MAX';
        maxBtn.addEventListener('click', (e) => {
            const ok = copyTextSafe(текстОтметки);
            const origLabel = maxBtn.textContent;
            if (ok) {
                maxBtn.textContent = 'Скопировано! Вставьте в чат ✓';
                setTimeout(() => { maxBtn.textContent = origLabel; }, 4000);
            }
            const msg = ok
                ? 'Текст отметки скопирован! Просто нажмите «Вставить» (Ctrl+V) в чате MAX ✓'
                : 'Откройте чат MAX и напишите дату и место показа';
            const toast = document.getElementById('rsvpToast');
            if (toast) {
                toast.textContent = msg;
                setTimeout(() => { toast.textContent = ''; }, 6500);
            }
            if (!isMobile) {
                e.preventDefault();
                showMaxHelpModal(
                    'Текст отметки скопирован!',
                    'Мы уже скопировали сообщение с датой и местом показа. Нажмите «Открыть MAX» и вставьте его в чат (Ctrl+V).',
                    maxBtn.href
                );
                return;
            }
            if (isMobile) {
                e.preventDefault();
                const webTarget = maxBtn.href;
                const deepTarget = webTarget.replace(/^https?:\/\//, 'max://');
                let appOpened = false;
                const onHide = () => { if (document.hidden) appOpened = true; };
                document.addEventListener('visibilitychange', onHide, { once: true });
                window.location.href = deepTarget;
                setTimeout(() => {
                    document.removeEventListener('visibilitychange', onHide);
                    if (!appOpened && !document.hidden) {
                        window.location.href = webTarget;
                    }
                }, 1400);
            }
        });
        rsvpGrid.appendChild(maxBtn);
    });

    const первыйТел = организаторы.find((о) => о.телефон);
    if (первыйТел && isMobile) {
        const smsBtn = document.createElement('a');
        smsBtn.className = 'btn btn-rsvp';
        smsBtn.href = 'sms:' + чистыйТелефон(первыйТел.телефон) + '?body=' + encodeURIComponent(текстОтметки);
        smsBtn.textContent = '💬 СМС';
        rsvpGrid.appendChild(smsBtn);
    }

    const idx = typeof показIdx === 'number' ? показIdx : списокПоказов.indexOf(показ);
    const urlШеринга = buildShowShareUrl(показ, idx);
    const текстШеринга = buildShowShareText(показ);
    const полныйТекст = `${текстШеринга}\n\n${urlШеринга}`;

    const поделитьсяBtn = document.createElement('button');
    поделитьсяBtn.type = 'button';
    поделитьсяBtn.className = 'btn-ghost btn-full';
    поделитьсяBtn.textContent = '🔗 Поделиться этим показом';

    const modalSharePanel = document.createElement('div');
    modalSharePanel.className = 'modal-share-panel';
    modalSharePanel.hidden = true;

    if (!isMobile) {
        const tgShowUrl = new URL('https://t' + '.me');
        tgShowUrl.pathname = '/share/url';
        tgShowUrl.searchParams.set('url', urlШеринга);
        tgShowUrl.searchParams.set('text', текстШеринга);

        const vkShowUrl = new URL('https://vk' + '.com');
        vkShowUrl.pathname = '/share.php';
        vkShowUrl.searchParams.set('url', urlШеринга);
        vkShowUrl.searchParams.set('comment', текстШеринга);

        const tgIcon = document.getElementById('shareTgBtn')?.innerHTML || 'TG';
        const vkIcon = document.getElementById('shareVkBtn')?.innerHTML || 'VK';
        const maxIcon = document.getElementById('shareMaxBtn')?.innerHTML || 'MAX';
        const copyIcon = document.getElementById('shareCopyBtn')?.innerHTML || '📋';

        modalSharePanel.innerHTML = `
            <a href="${tgShowUrl.toString()}" target="_blank" rel="noopener" class="share-icon-btn" title="Отправить в Telegram" aria-label="Telegram">${tgIcon}</a>
            <a href="${vkShowUrl.toString()}" target="_blank" rel="noopener" class="share-icon-btn" title="Поделиться ВКонтакте" aria-label="ВКонтакте">${vkIcon}</a>
            <button type="button" class="share-icon-btn" data-action="max" title="Поделиться в MAX" aria-label="MAX">${maxIcon}</button>
            <button type="button" class="share-icon-btn" data-action="copy" title="Скопировать приглашение" aria-label="Скопировать">${copyIcon}</button>
        `;

        modalSharePanel.querySelector('[data-action="max"]')?.addEventListener('click', () => {
            copyTextSafe(полныйТекст);
            showMaxHelpModal(
                'Приглашение на показ скопировано!',
                'Текст приглашения и прямая ссылка на этот показ уже в буфере обмена. Откройте MAX, выберите нужный чат и нажмите Ctrl+V.',
                'https://web.max' + '.ru'
            );
        });

        modalSharePanel.querySelector('[data-action="copy"]')?.addEventListener('click', () => {
            const ok = copyTextSafe(полныйТекст);
            const toast = document.getElementById('rsvpToast');
            if (toast) {
                toast.textContent = ok
                    ? 'Приглашение на этот показ и ссылка скопированы ✓'
                    : 'Не удалось скопировать ссылку';
                setTimeout(() => { toast.textContent = ''; }, 3500);
            }
        });
    }

    поделитьсяBtn.addEventListener('click', async () => {
        if (isMobile && navigator.share) {
            try { await navigator.share({ text: полныйТекст }); return; } catch (err) {
                if (err && err.name === 'AbortError') return;
            }
        }
        if (!isMobile) {
            modalSharePanel.hidden = !modalSharePanel.hidden;
            return;
        }
        const ok = copyTextSafe(полныйТекст);
        const toast = document.getElementById('rsvpToast');
        if (toast) {
            toast.textContent = ok
                ? 'Приглашение на этот показ и ссылка скопированы ✓'
                : 'Не удалось скопировать ссылку';
            setTimeout(() => { toast.textContent = ''; }, 3500);
        }
    });

    callBookList.innerHTML = '';
    const телЛюди = isMobile ? организаторы.filter((о) => о.телефон) : [];
    телЛюди.forEach((орг) => {
        const a = document.createElement('a');
        a.className = 'btn-ghost btn-full';
        a.href = 'tel:' + чистыйТелефон(орг.телефон);
        a.textContent = телЛюди.length > 1 && орг.имя ? `📞 ${орг.имя}` : '📞 Позвонить организатору';
        callBookList.appendChild(a);
    });
    if (!isMobile) {
        const shareTitle = document.createElement('div');
        shareTitle.className = 'modal-share-title';
        shareTitle.textContent = 'Поделиться этим показом:';
        modalSharePanel.hidden = false;
        callBookList.append(shareTitle, modalSharePanel);
    } else {
        callBookList.appendChild(поделитьсяBtn);
    }

    const адресТекст = String(показ.адрес || '').trim();
    const адресНеУточнён = !адресТекст || /уточня/i.test(адресТекст);
    const mapHint = document.getElementById('mapHint');
    if (адресНеУточнён) {
        mapBookBtn.removeAttribute('href');
        mapBookBtn.classList.add('is-disabled');
        mapBookBtn.setAttribute('aria-disabled', 'true');
        if (mapHint) {
            mapHint.textContent = 'Кнопка станет активной после указания точного адреса';
            mapHint.hidden = показПрошёл;
        }
    } else {
        const yUrl = new URL('https://yandex' + '.ru');
        yUrl.pathname = '/maps/';
        yUrl.searchParams.set('text', адресТекст);
        mapBookBtn.href = yUrl.toString();
        mapBookBtn.classList.remove('is-disabled');
        mapBookBtn.removeAttribute('aria-disabled');
        if (mapHint) {
            mapHint.textContent = '';
            mapHint.hidden = true;
        }
    }
    const oldPhotoBtn = callBookList.parentElement?.querySelector('.modal-gallery-btn');
    if (oldPhotoBtn) oldPhotoBtn.remove();
    const modalPhotos = getShowPhotos(показ, idx);
    if (modalPhotos && modalPhotos.files.length > 0 && callBookList.parentElement) {
        const gBtn = document.createElement('button');
        gBtn.type = 'button';
        gBtn.className = 'btn btn-full modal-gallery-btn';
        gBtn.textContent = `📷 Смотреть фото (${modalPhotos.files.length})`;
        gBtn.addEventListener('click', () => { закрытьМодалку(); открытьГалерею(показ, idx); });
        callBookList.parentElement.insertBefore(gBtn, callBookList);
    }

    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'modalPlaceText');
    modal.scrollTop = 0;
    closeModalBtn.focus({ preventScroll: true });
}

/* === CLOSE MODAL === */
function закрытьМодалку() {
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    unlockBodyScroll();
    if (window.history && window.history.replaceState && window.location.search.includes('show=')) {
        const cleanUrl = window.location.pathname + window.location.hash;
        window.history.replaceState(null, '', cleanUrl);
    }
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') lastFocusedEl.focus();
}
closeModalBtn.addEventListener('click', закрытьМодалку);
modal.addEventListener('click', (e) => { if (e.target === modal) закрытьМодалку(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('active')) закрытьМодалку(); });
modal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !modal.classList.contains('active')) return;
    const focusables = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

icsBookBtn.addEventListener('click', () => {
    if (!текущийПоказ) return;
    const start = parseEventDate(текущийПоказ.дата_iso);
    const end = new Date(start.getTime() + длительностьПоказаМин * 60 * 1000);
    const startLocal = icsLocalFromDate(start);
    const endLocal = icsLocalFromDate(end);
    const ics = [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tropinka//Spectacle//RU',
        'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        'X-WR-TIMEZONE:Asia/Tomsk',
        'BEGIN:VTIMEZONE',
        'TZID:Asia/Tomsk',
        'BEGIN:STANDARD',
        'DTSTART:19700101T000000',
        'TZOFFSETFROM:+0700',
        'TZOFFSETTO:+0700',
        'TZNAME:Томск',
        'END:STANDARD',
        'END:VTIMEZONE',
        'BEGIN:VEVENT',
        'DTSTART;TZID=Asia/Tomsk:' + startLocal,
        'DTEND;TZID=Asia/Tomsk:' + endLocal,
        'SUMMARY:Спектакль ' + заголовки.название + ' (0+)',
        'LOCATION:' + (/уточня/i.test(String(текущийПоказ.адрес || '')) ? текущийПоказ.место_полно : текущийПоказ.адрес),
        'DESCRIPTION:Вход свободный! ' + (заголовки.коллектив || заголовки.плашка || ''),
        (mapBookBtn.href ? 'URL:' + mapBookBtn.href : ''),
        'END:VEVENT', 'END:VCALENDAR'
    ].filter(Boolean).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    link.download = 'spektakl.ics';
    link.click();
});

// Кнопки репоста
const ogUrlMeta = document.querySelector('meta[property="og:url"]');
const basePublicUrl = window.location.protocol.startsWith('http')
    ? window.location.href.split('?')[0]
    : (ogUrlMeta ? ogUrlMeta.content : window.location.href);
const publicUrl = basePublicUrl;

const shareText = заголовки.текст_приглашения || `Приглашаем на спектакль ${заголовки.название} (0+)! Вход свободный!`;
const shareTitle = 'Спектакль ' + заголовки.название + ' (0+)';

const sTg = new URL('https://t' + '.me');
sTg.pathname = '/share/url';
sTg.searchParams.set('url', publicUrl);
sTg.searchParams.set('text', shareText);

const sVk = new URL('https://vk' + '.com');
sVk.pathname = '/share.php';
sVk.searchParams.set('url', publicUrl);
sVk.searchParams.set('comment', shareText);

const shareTgBtn = document.getElementById('shareTgBtn');
const shareVkBtn = document.getElementById('shareVkBtn');
const nativeShareBtn = document.getElementById('nativeShareBtn');

if (shareTgBtn) shareTgBtn.href = sTg.toString();
if (shareVkBtn) shareVkBtn.href = sVk.toString();

const shareMaxBtn = document.getElementById('shareMaxBtn');
if (shareMaxBtn) {
    shareMaxBtn.href = 'https://web.max' + '.ru';
    shareMaxBtn.addEventListener('click', (e) => {
        e.preventDefault();
        copyTextSafe(shareText + '\n' + publicUrl);
        showMaxHelpModal(
            'Приглашение на афишу скопировано!',
            'Текст приглашения и ссылка уже в буфере обмена. Нажмите «Открыть MAX», выберите чат и вставьте сообщение (Ctrl+V).',
            'https://web.max' + '.ru'
        );
    });
}
if (isMobile && navigator.share && nativeShareBtn) {
    document.body.classList.add('has-native-share');
    nativeShareBtn.hidden = false;
    nativeShareBtn.addEventListener('click', async () => {
        try {
            await navigator.share({
                text: `${shareText}\n\n${publicUrl}`
            });
        } catch {}
    });
} else if (isMobile && shareTgBtn) {
    shareTgBtn.removeAttribute('target');
    shareTgBtn.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.href = 'tg://msg_url?url=' + encodeURIComponent(publicUrl) + '&text=' + encodeURIComponent(shareText);
    });
}

document.getElementById('shareCopyBtn').addEventListener('click', () => {
    const ok = copyTextSafe(shareText + '\n' + publicUrl);
    const toast = document.getElementById('shareToast');
    if (toast && ok) {
        toast.textContent = 'Приглашение и ссылка скопированы ✓';
        setTimeout(() => { toast.textContent = ''; }, 3000);
    }
});

// Золотая пыльца (непрерывная, 0.5x буфер + спрайт)
const canvas = document.getElementById('dustCanvas');
if (canvas && !isSlowNet) {
    const ctx = canvas.getContext('2d', { alpha: true });
    const particles = [];

    const sprite = document.createElement('canvas');
    sprite.width = 32;
    sprite.height = 32;
    const sCtx = sprite.getContext('2d');
    const grad = sCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255, 240, 200, 1)');
    grad.addColorStop(0.35, 'rgba(245, 193, 108, 0.7)');
    grad.addColorStop(1, 'rgba(245, 193, 108, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 32, 32);

    const resizeCanvas = () => {
        canvas.width = Math.max(320, Math.floor(window.innerWidth * 0.5));
        canvas.height = Math.max(240, Math.floor(window.innerHeight * 0.5));
    };
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    for (let i = 0; i < 28; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            size: Math.random() * 7 + 3,
            dx: (Math.random() - 0.5) * 0.25,
            dy: -Math.random() * 0.35 - 0.1,
            alpha: Math.random() * 0.65 + 0.25
        });
    }

    let dustRunning = false;
    let dustRaf = null;
    let lastFrameTime = 0;
    const frameInterval = 1000 / 30;

    function animateDust(now) {
        if (!dustRunning) return;
        dustRaf = requestAnimationFrame(animateDust);
        if (now - lastFrameTime < frameInterval) return;
        lastFrameTime = now;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const p of particles) {
            p.x += p.dx;
            p.y += p.dy;
            if (p.y < -12) p.y = canvas.height + 12;
            if (p.x < -12) p.x = canvas.width + 12;
            if (p.x > canvas.width + 12) p.x = -12;
            ctx.globalAlpha = p.alpha;
            ctx.drawImage(
                sprite,
                p.x - p.size * 0.5,
                p.y - p.size * 0.5,
                p.size,
                p.size
            );
        }
        ctx.globalAlpha = 1;
    }

    function startDust() {
        if (dustRunning || document.hidden) return;
        dustRunning = true;
        lastFrameTime = performance.now();
        dustRaf = requestAnimationFrame(animateDust);
    }

    function stopDust() {
        dustRunning = false;
        if (dustRaf) { cancelAnimationFrame(dustRaf); dustRaf = null; }
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopDust(); else startDust();
    });
    if (!document.hidden) startDust();
}

/* === PHOTO GALLERY LIGHTBOX === */
const lightbox = document.getElementById('photoLightbox');
const lightboxImg = document.getElementById('lightboxImg');
const lightboxTitle = document.getElementById('lightboxTitle');
const lightboxSub = document.getElementById('lightboxSub');
const lightboxCounter = document.getElementById('lightboxCounter');
const lightboxPrevBtn = document.getElementById('lightboxPrevBtn');
const lightboxNextBtn = document.getElementById('lightboxNextBtn');
const closeLightboxBtn = document.getElementById('closeLightboxBtn');
const lightboxContactBtn = document.getElementById('lightboxContactBtn');
const lightboxContactDrawer = document.getElementById('lightboxContactDrawer');
const lightboxShareBtn = document.getElementById('lightboxShareBtn');
const lightboxStage = document.getElementById('lightboxStage');
const lightboxCredit = document.getElementById('lightboxCredit');

let galleryState = { показ: null, показIdx: 0, slug: '', files: [], current: 0 };

function buildPhotoSrc(slug, fileName, compact) {
    const folder = compact ? 'sm' : 'lg';
    return `img/gallery/${encodeURIComponent(slug)}/${folder}/${encodeURIComponent(fileName)}`;
}

function renderGallerySlide() {
    if (!galleryState.files.length || !lightboxImg) return;
    const total = galleryState.files.length;
    const idx = ((galleryState.current % total) + total) % total;
    galleryState.current = idx;
    const fileName = galleryState.files[idx];
    const compact = shouldUseCompactPhotos();

    lightboxImg.classList.add('is-loading');
    lightboxImg.dataset.fallbackTried = '';
    lightboxImg.onerror = () => {
        if (!lightboxImg.dataset.fallbackTried) {
            lightboxImg.dataset.fallbackTried = '1';
            lightboxImg.src = buildPhotoSrc(galleryState.slug, fileName, !compact);
        } else {
            lightboxImg.classList.remove('is-loading');
        }
    };
    lightboxImg.onload = () => { lightboxImg.classList.remove('is-loading'); };
    lightboxImg.src = buildPhotoSrc(galleryState.slug, fileName, compact);
    lightboxImg.alt = `${galleryState.показ?.место_полно || 'Спектакль'} — фото ${idx + 1} из ${total}`;
    if (lightboxCounter) lightboxCounter.textContent = `${idx + 1} / ${total}`;
    if (lightboxCredit) { const cm = window.ФОТО_ЛИЦЕНЗИИ || {}; const ct = (cm[galleryState.slug] && cm[galleryState.slug][fileName]) || ''; lightboxCredit.textContent = ct; lightboxCredit.hidden = !ct; }

    const single = total <= 1;
    if (lightboxPrevBtn) lightboxPrevBtn.hidden = single;
    if (lightboxNextBtn) lightboxNextBtn.hidden = single;

    if (total > 1) {
        const nextFile = galleryState.files[(idx + 1) % total];
        const preload = new Image();
        preload.src = buildPhotoSrc(galleryState.slug, nextFile, compact);
    }
}

function открытьГалерею(показ, показIdx) {
    const idx = typeof показIdx === 'number' ? показIdx : списокПоказов.indexOf(показ);
    const data = getShowPhotos(показ, idx);
    if (!data || !data.files.length || !lightbox) {
        открытьМодалку(показ, idx);
        return;
    }
    lastFocusedEl = document.activeElement;
    lockBodyScroll();
    galleryState = { показ, показIdx: idx, slug: data.slug, files: data.files, current: 0 };
    if (lightboxTitle) lightboxTitle.textContent = показ.место_полно;
    if (lightboxSub) lightboxSub.textContent = `${показ.дата_полно} • Фотоотчёт`;
    if (lightboxContactDrawer) { lightboxContactDrawer.hidden = true; lightboxContactDrawer.innerHTML = ''; }
    renderGallerySlide();
    lightbox.classList.add('active');
    lightbox.setAttribute('aria-hidden', 'false');
    if (closeLightboxBtn) closeLightboxBtn.focus({ preventScroll: true });
}

function закрытьГалерею() {
    if (!lightbox || !lightbox.classList.contains('active')) return;
    lightbox.classList.remove('active');
    lightbox.setAttribute('aria-hidden', 'true');
    unlockBodyScroll();
    if (window.history && window.history.replaceState && window.location.search.includes('photos=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    }
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') lastFocusedEl.focus();
}

if (closeLightboxBtn) closeLightboxBtn.addEventListener('click', закрытьГалерею);
if (lightbox) lightbox.addEventListener('click', (e) => { if (e.target === lightbox) закрытьГалерею(); });
if (lightboxPrevBtn) lightboxPrevBtn.addEventListener('click', () => { galleryState.current -= 1; renderGallerySlide(); });
if (lightboxNextBtn) lightboxNextBtn.addEventListener('click', () => { galleryState.current += 1; renderGallerySlide(); });
function renderLightboxContacts() {
    if (!lightboxContactDrawer || !galleryState.показ) return;
    const орг = организаторы[0] || {};
    const msg = `Здравствуйте! Пишу по поводу прошедшего спектакля ${заголовки.название} — ${galleryState.показ.дата_полно} (${galleryState.показ.место_полно}).`;
    lightboxContactDrawer.innerHTML = '';

    if (орг.имя) {
        const nameEl = document.createElement('div');
        nameEl.className = 'lightbox-contact-meta';
        nameEl.textContent = орг.имя;
        lightboxContactDrawer.appendChild(nameEl);
    }
    if (орг.телефон) {
        const phoneBtn = document.createElement('button');
        phoneBtn.type = 'button';
        phoneBtn.className = 'lightbox-contact-phone';
        phoneBtn.title = 'Нажмите, чтобы скопировать номер';
        phoneBtn.textContent = орг.телефон;
        phoneBtn.addEventListener('click', () => {
            const ok = copyTextSafe(орг.телефон);
            if (ok) {
                phoneBtn.textContent = `${орг.телефон} ✓ скопировано`;
                setTimeout(() => { phoneBtn.textContent = орг.телефон; }, 2400);
            }
        });
        lightboxContactDrawer.appendChild(phoneBtn);
    }

    const links = document.createElement('div');
    links.className = 'lightbox-contact-links';
    const tgUser = String(орг.telegram || орг.тг || '').replace(/^@/, '').trim();
    const cleanPhone = орг.телефон ? чистыйТелефон(орг.телефон) : '';
    const tgHref = tgUser
        ? `https://t.me{encodeURIComponent(tgUser)}?text=${encodeURIComponent(msg)}`
        : (cleanPhone ? `https://t.me{cleanPhone.replace(/^\+/, '')}?text=${encodeURIComponent(msg)}` : '');
    if (tgHref) {
        const a = document.createElement('a');
        a.className = 'btn-sm';
        a.target = '_blank';
        a.rel = 'noopener';
        a.href = tgHref;
        a.textContent = 'Telegram';
        links.appendChild(a);
    }
    const aMax = document.createElement('a');
    aMax.className = 'btn-sm';
    aMax.href = 'https://max.ru';
    aMax.target = '_blank';
    aMax.rel = 'noopener';
    aMax.textContent = 'MAX';
    aMax.addEventListener('click', (e) => {
        e.preventDefault();
        copyTextSafe(msg);
        showMaxHelpModal('Текст обращения скопирован!', 'Сообщение уже в буфере обмена. Нажмите «Открыть MAX», выберите чат и вставьте текст (Ctrl+V).', 'https://max.ru');
    });
    links.appendChild(aMax);
    if (isMobile && cleanPhone) {
        const aTel = document.createElement('a');
        aTel.className = 'btn-sm';
        aTel.href = 'tel:' + cleanPhone;
        aTel.textContent = '📞 Позвонить';
        links.appendChild(aTel);
    }
    lightboxContactDrawer.appendChild(links);
}

if (lightboxContactBtn && lightboxContactDrawer) {
    lightboxContactBtn.addEventListener('click', () => {
        if (lightboxContactDrawer.hidden) {
            renderLightboxContacts();
            lightboxContactDrawer.hidden = false;
        } else {
            lightboxContactDrawer.hidden = true;
        }
    });
}
if (lightboxShareBtn) {
    lightboxShareBtn.addEventListener('click', async () => {
        if (!galleryState.показ) return;
        const url = `${getBasePublicUrl()}?photos=${encodeURIComponent(galleryState.slug)}`;
        const full = `Фотографии со спектакля ${заголовки.название} — ${galleryState.показ.место_полно} (${galleryState.показ.дата_полно})
${url}`;
        if (isMobile && navigator.share) {
            try { await navigator.share({ text: full }); return; } catch (err) { if (err && err.name === 'AbortError') return; }
        }
        const ok = copyTextSafe(full);
        const toast = document.getElementById('lightboxToast');
        if (toast) {
            toast.textContent = ok ? 'Ссылка на фотоотчёт скопирована ✓' : 'Не удалось скопировать ссылку';
            setTimeout(() => { toast.textContent = ''; }, 3200);
        }
    });
}

document.addEventListener('keydown', (e) => {
    if (!lightbox || !lightbox.classList.contains('active')) return;
    if (e.key === 'Escape') закрытьГалерею();
    else if (e.key === 'ArrowLeft') { galleryState.current -= 1; renderGallerySlide(); }
    else if (e.key === 'ArrowRight') { galleryState.current += 1; renderGallerySlide(); }
});

if (lightboxStage) {
    let sx = 0, sy = 0;
    lightboxStage.addEventListener('touchstart', (e) => {
        if (!e.touches || !e.touches.length) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    }, { passive: true });
    lightboxStage.addEventListener('touchend', (e) => {
        if (!e.changedTouches || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
            galleryState.current += dx < 0 ? 1 : -1;
            renderGallerySlide();
        }
    }, { passive: true });
}

(function autoOpenRequestedPhotos() {
    if (!списокПоказов.length) return;
    const req = new URLSearchParams(window.location.search).get('photos');
    if (!req) return;
    const targetIdx = списокПоказов.findIndex((p, i) => {
        const data = getShowPhotos(p, i);
        return getShowSlug(p, i) === req || (data && data.slug === req);
    });
    if (targetIdx !== -1) открытьГалерею(списокПоказов[targetIdx], targetIdx);
})();

/* === AUTO-OPEN BY ?show= PARAM === */
(function autoOpenRequestedShow() {
    if (!списокПоказов.length) return;
    const req = new URLSearchParams(window.location.search).get('show');
    if (!req) return;
    const targetIdx = списокПоказов.findIndex((p, i) => getShowSlug(p, i) === req);
    if (targetIdx !== -1) {
        открытьМодалку(списокПоказов[targetIdx], targetIdx);
    }
})();

// Поддержка #scroll=<px> для раскадровки экранов в site-preview
(function () {
  function applyHashScroll() {
    const m = location.hash.match(/scroll=(\d+)/);
    if (m) {
      window.scrollTo(0, parseInt(m[1], 10));
    }
  }
  window.addEventListener("load", applyHashScroll);
  window.addEventListener("hashchange", applyHashScroll);
  applyHashScroll();
})();

/* === CHRISTMAS MAGIC (RIPPLE + GARLAND) === */
(function initChristmasMagic() {
    const layer = document.getElementById('magicSceneLayer');
    if (!layer) return;
    const IMG_W = 2650, IMG_H = 1489;

    function getImgRect() {
        const bgEl = document.querySelector('.bear-bg') || layer;
        const rect = bgEl.getBoundingClientRect();
        const isWide = window.innerWidth >= 921;
        if (isWide) {
            // На широком экране .bear-bg имеет transform: scale(1.12), поэтому rect уже включает масштаб 1.12
            const cw = window.innerWidth;
            const ch = window.innerHeight;
            const sc = 1.12;
            const base = Math.max(cw / IMG_W, ch / IMG_H);
            const dw = IMG_W * base;
            const dh = IMG_H * base;
            const shiftX = (window.innerWidth >= 768 && window.innerWidth <= 1280 && window.innerWidth > window.innerHeight) ? -175 : 0;
            const ox = cw * 0.50 + ((cw - dw) * 0.50 - cw * 0.50) * sc + shiftX;
            const oy = ch * 0.15 + ((ch - dh) * 0.18 - ch * 0.15) * sc;
            return { x: ox, y: oy, w: dw * sc, h: dh * sc };
        }
        const cw = rect.width;
        const ch = rect.height;
        const posX = 0.58;
        const posY = window.innerWidth >= 621 ? 0.24 : 0.28;
        const base = Math.max(cw / IMG_W, ch / IMG_H);
        const dw = IMG_W * base;
        const dh = IMG_H * base;
        return {
            x: (cw - dw) * posX,
            y: (ch - dh) * posY,
            w: dw,
            h: dh
        };
    }

    function place(el, nx, ny, nw, nh, r) {
        el.style.left = `${r.x + nx * r.w}px`; el.style.top = `${r.y + ny * r.h}px`;
        el.style.width = `${nw * r.w}px`; el.style.height = `${nh * r.h}px`;
    }

    function sparks(cx, cy, count = 28, upOnly = false) {
        for (let i = 0; i < count; i++) {
            const s = document.createElement('span');
            s.className = 'magic-spark';
            const a = upOnly ? (-Math.PI / 2 + (Math.random() - 0.5) * 1.1) : (Math.random() * Math.PI * 2);
            const dist = upOnly ? (45 + Math.random() * 95) : (40 + Math.random() * 140);
            s.style.left = `${cx + (Math.random() - 0.5) * 24}px`;
            s.style.top = `${cy + (Math.random() - 0.5) * 20}px`;
            s.style.setProperty('--dx', `${Math.cos(a) * dist}px`);
            s.style.setProperty('--dy', `${Math.sin(a) * dist}px`);
            s.style.setProperty('--fly-dur', `${0.9 + Math.random() * 0.9}s`);
            layer.appendChild(s);
            setTimeout(() => s.remove(), 1900);
        }
    }

    const mirrorGlow = document.createElement('div'); mirrorGlow.className = 'magic-mirror-glow';
    mirrorGlow.innerHTML = '<div class="mirror-water-surface"></div><div class="mirror-water-sheen"></div>';
    const mirrorWaterEl = mirrorGlow.querySelector('.mirror-water-surface');
    const garlandLayer = document.createElement('div'); garlandLayer.className = 'magic-garland-layer';
    const coords = [
        [0.75, 0.325], [0.665, 0.325], [0.675, 0.51],
        [0.645, 0.375], [0.69, 0.645], [0.695, 0.705], [0.695, 0.52]
    ];
    const bulbEls = coords.map(([bx, by], i) => {
        const b = document.createElement('span'); b.className = 'garland-bulb';
        b.style.setProperty('--dur', `1.8s`);
        b.style.setProperty('--delay', `${(i * 0.30).toFixed(2)}s`);
        garlandLayer.appendChild(b);
        return { el: b, bx, by };
    });

    const spotMirror = document.createElement('div'); spotMirror.className = 'magic-hotspot'; spotMirror.title = 'Прикоснуться к волшебному зеркалу';
    const spotGarland = document.createElement('div'); spotGarland.className = 'magic-hotspot'; spotGarland.title = 'Зажечь рождественскую гирлянду';
    const mirrorPolyPts = [
        [0.4585,0.0017],[0.4531,0.0088],[0.4474,0.0148],[0.4422,0.0205],[0.4375,0.03],[0.4335,0.0367],[0.4275,0.0473],[0.421,0.0576],
        [0.4162,0.0678],[0.413,0.0813],[0.4083,0.095],[0.4049,0.1056],[0.4047,0.1165],[0.4015,0.1268],[0.4013,0.1455],[0.3997,0.1709],
        [0.3993,0.2211],[0.3941,0.6037],[0.3989,0.6022],[0.4025,0.6021],[0.4052,0.6021],[0.4084,0.6021],[0.4116,0.6034],[0.4147,0.604],
        [0.4182,0.6063],[0.4206,0.6081],[0.4234,0.6044],[0.4254,0.6017],[0.4279,0.5997],[0.4299,0.5982],[0.4324,0.5982],[0.4353,0.5984],
        [0.4384,0.6001],[0.4406,0.6019],[0.4431,0.6054],[0.4458,0.6087],[0.449,0.6137],[0.4513,0.6176],[0.4526,0.6226],[0.4536,0.6283],
        [0.4548,0.6335],[0.455,0.6399],[0.455,0.6462],[0.4543,0.6522],[0.4536,0.6584],[0.4539,0.6631],[0.455,0.6654],[0.4563,0.6687],
        [0.4563,0.6718],[0.4567,0.6747],[0.4573,0.678],[0.4583,0.6811],[0.4602,0.6819],[0.462,0.6848],[0.4623,0.6889],[0.4616,0.6928],
        [0.4617,0.6967],[0.4621,0.7002],[0.4621,0.704],[0.4623,0.7103],[0.4621,0.7167],[0.4621,0.7221],[0.4609,0.7274],[0.4588,0.7322],
        [0.4578,0.7386],[0.4555,0.7437],[0.453,0.7477],[0.4506,0.752],[0.4488,0.7567],[0.4513,0.7596],[0.4531,0.7648],[0.4536,0.7701],
        [0.4536,0.7742],[0.4563,0.7779],[0.4586,0.7806],[0.4599,0.7845],[0.46,0.7885],[0.46,0.7936],[0.462,0.7971],[0.4641,0.8012],
        [0.4636,0.8041],[0.4663,0.8054],[0.4678,0.8091],[0.4695,0.812],[0.468,0.815],[0.4695,0.8186],[0.4706,0.8237],[0.4729,0.8291],
        [0.4751,0.8357],[0.4762,0.8416],[0.4776,0.8491],[0.4798,0.8546],[0.4813,0.8577],[0.4819,0.8624],[0.4841,0.867],[0.4842,0.8709],
        [0.4847,0.8746],[0.4855,0.8794],[0.4871,0.8851],[0.4884,0.8903],[0.4886,0.8962],[0.4887,0.9014],[0.4895,0.9076],[0.4895,0.9148],
        [0.4893,0.9224],[0.4876,0.9288],[0.4851,0.9364],[0.6289,0.9368],[0.6294,0.8865],[0.6337,0.1148],[0.6337,0.0902],[0.6326,0.0781],
        [0.632,0.0688],[0.6306,0.0616],[0.63,0.0544],[0.629,0.0471],[0.6282,0.0414],[0.6264,0.035],[0.6244,0.0288],[0.6222,0.022],
        [0.6204,0.0162],[0.6177,0.0105],[0.6164,0.0068],[0.6146,0.002],[0.6134,0]
    ];
    const xs = mirrorPolyPts.map(p => p[0]), ys = mirrorPolyPts.map(p => p[1]);
    const mMinX = Math.min(...xs), mMinY = Math.min(...ys);
    const mW = Math.max(...xs) - mMinX, mH = Math.max(...ys) - mMinY;
    const mirrorClipPath = "polygon(" + mirrorPolyPts.map(([px, py]) =>
        `${(((px - mMinX) / mW) * 100).toFixed(2)}% ${(((py - mMinY) / mH) * 100).toFixed(2)}%`
    ).join(", ") + ")";
    mirrorGlow.style.clipPath = mirrorClipPath;
    spotMirror.style.clipPath = mirrorClipPath;

    layer.append(mirrorGlow, garlandLayer, spotMirror, spotGarland);

    let garlandOn = false;

    let mirrorMelodyIdx = 0;
    let rippleRaf = null;
    const turbEl = document.getElementById('mirrorTurb');
    const dispEl = document.getElementById('mirrorDisp');
    const mirrorMelodies = [
        [523.25, 659.25, 783.99, 1046.50, 987.77, 783.99],
        [659.25, 783.99, 987.77, 1174.66, 1046.50, 880.00],
        [783.99, 659.25, 880.00, 1046.50, 1318.51, 1046.50]
    ];

    function triggerWaterRipple(clientX, clientY) {
        mirrorGlow.classList.add('is-active');
        const mr = mirrorGlow.getBoundingClientRect();
        const lx = clientX - mr.left;
        const ly = clientY - mr.top;

        if (rippleRaf) cancelAnimationFrame(rippleRaf);
        const start = performance.now();
        const duration = 4200;
        function step(now) {
            const p = Math.min(1, (now - start) / duration);
            const ease = Math.pow(1 - p, 1.45);
            const waveOsc = Math.sin(p * Math.PI * 11) * 0.22 + 0.78;
            const scaleVal = (28 * ease * waveOsc).toFixed(2);
            const freqX = (0.011 + p * 0.014).toFixed(4);
            const freqY = (0.016 + p * 0.020).toFixed(4);
            if (dispEl) dispEl.setAttribute('scale', scaleVal);
            if (turbEl) turbEl.setAttribute('baseFrequency', `${freqX} ${freqY}`);
            if (p < 1) {
                rippleRaf = requestAnimationFrame(step);
            } else {
                if (dispEl) dispEl.setAttribute('scale', '0');
                mirrorGlow.classList.remove('is-active');
                rippleRaf = null;
            }
        }
        rippleRaf = requestAnimationFrame(step);
    }

    spotMirror.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerWaterRipple(e.clientX, e.clientY);
        sparks(e.clientX, e.clientY, 26, false);
        const notes = mirrorMelodies[mirrorMelodyIdx % mirrorMelodies.length];
        mirrorMelodyIdx += 1;
    });

    spotGarland.addEventListener('click', (e) => {
        e.stopPropagation();
        garlandOn = !garlandOn;
        garlandLayer.classList.toggle('is-active', garlandOn);
        if (garlandOn) {
            const r = spotGarland.getBoundingClientRect();
            sparks(r.left + r.width * 0.5, r.top + r.height * 0.5, 18, false);
        } else {
        }
    });
    function layout() {
        const r = getImgRect();
        // Зелёный контур: Зеркало
        place(spotMirror, mMinX, mMinY, mW, mH, r);
        place(mirrorGlow, mMinX, mMinY, mW, mH, r);
        if (mirrorWaterEl) {
            const ml = r.x + mMinX * r.w;
            const mt = r.y + mMinY * r.h;
            mirrorWaterEl.style.backgroundSize = `${r.w}px ${r.h}px`;
            mirrorWaterEl.style.backgroundPosition = `${r.x - ml}px ${r.y - mt}px`;
        }
        // Жёлтый контур: Гирлянда и свеча
        place(spotGarland, 0.675, 0.115, 0.130, 0.220, r);
        bulbEls.forEach(({ el, bx, by }) => {
            el.style.left = `${r.x + bx * r.w}px`; el.style.top = `${r.y + by * r.h}px`;
        });
    }

    window.addEventListener('resize', layout);
    layout();
})();

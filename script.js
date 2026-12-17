const конфиг = window.НАСТРОЙКИ_САЙТА;
const заголовки = конфиг.ЗАГОЛОВКИ;
const организаторы = конфиг.ОРГАНИЗАТОРЫ || [];
const чистыйТелефон = (тел) => '+' + String(тел).replace(/\D/g, '');

document.getElementById('uiBadge').textContent = заголовки.плашка;
document.getElementById('uiTitle').textContent = заголовки.название;
document.getElementById('uiSubtitle').textContent = заголовки.описание;
document.getElementById('uiScheduleHeading').textContent = заголовки.заголовок_расписания;

const footerPhones = document.getElementById('footerPhones');
организаторы.forEach((орг) => {
    if (!орг.телефон) return;
    const a = document.createElement('a');
    a.href = 'tel:' + чистыйТелефон(орг.телефон);
    a.textContent = (организаторы.length > 1 && орг.имя ? орг.имя + ': ' : '') + орг.телефон;
    footerPhones.appendChild(a);
});

const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
const isSlowNet = Boolean(conn && (conn.saveData || ['slow-2g', '2g', '3g'].includes(conn.effectiveType)));
if (isSlowNet) document.body.classList.add('slow-net');

const scheduleList = document.getElementById('scheduleList');
const сейчас = new Date();
let ближайшийНайден = false;

конфиг.ПОКАЗЫ.forEach((показ) => {
    const датаПоказа = new Date(показ.дата_iso);
    const прошёл = датаПоказа < сейчас;
    const ближайший = !прошёл && !ближайшийНайден;
    if (ближайший) ближайшийНайден = true;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'side-item' + (прошёл ? ' is-past' : '') + (ближайший ? ' is-nearest' : '');
    btn.innerHTML = `<span>${показ.дата_кратко}${прошёл ? ' • прошёл' : ''}</span><div class="side-right"><strong>${показ.место_кратко}</strong><span class="side-hint">${ближайший ? 'Скоро →' : 'Адрес →'}</span></div>`;
    btn.addEventListener('click', () => открытьМодалку(показ));
    scheduleList.appendChild(btn);
});

const modal = document.getElementById('bookingModal');
const rsvpGrid = document.querySelector('.rsvp-grid');
const callBookList = document.getElementById('callBookList');
const mapBookBtn = document.getElementById('mapBookBtn');
const icsBookBtn = document.getElementById('icsBookBtn');
const closeModalBtn = document.getElementById('closeModalBtn');
let текущийПоказ = null;
let текстОтметки = '';

function открытьМодалку(показ) {
    текущийПоказ = показ;
    document.getElementById('modalPlaceText').textContent = показ.место_полно;
    document.getElementById('modalDateText').textContent = показ.дата_полно + ' • Вход свободный (0+)';
    document.getElementById('modalAddrText').textContent = 'Адрес: ' + показ.адрес;
    текстОтметки = `Здравствуйте! Планируем прийти на спектакль ${заголовки.название} — ${показ.дата_полно} (${показ.место_полно}).`;

    rsvpGrid.innerHTML = '';
    const тгЛюди = организаторы.filter((о) => о.телеграм);
    тгЛюди.forEach((орг) => {
        const a = document.createElement('a');
        a.target = '_blank'; a.rel = 'noopener'; a.className = 'btn btn-rsvp';
        const u = new URL('https://t.me');
        u.pathname = '/' + орг.телеграм.replace(/^@/, '');
        u.searchParams.set('text', текстОтметки);
        a.href = u.toString();
        a.textContent = тгЛюди.length > 1 && орг.имя ? `TG (${орг.имя})` : 'Telegram';
        rsvpGrid.appendChild(a);
    });

    const maxBtn = document.createElement('a');
    maxBtn.href = 'https://max.ru'; maxBtn.target = '_blank'; maxBtn.rel = 'noopener'; maxBtn.className = 'btn btn-rsvp'; maxBtn.textContent = 'MAX';
    maxBtn.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(текстОтметки);
            const toast = document.getElementById('rsvpToast');
            if (toast) { toast.textContent = 'Текст отметки скопирован — вставьте в MAX ✓'; setTimeout(() => { toast.textContent = ''; }, 3500); }
        } catch {}
    });
    rsvpGrid.appendChild(maxBtn);

    const первыйТел = организаторы.find((о) => о.телефон);
    if (первыйТел) {
        const smsBtn = document.createElement('a');
        smsBtn.className = 'btn btn-rsvp';
        smsBtn.href = 'sms:' + чистыйТелефон(первыйТел.телефон) + '?body=' + encodeURIComponent(текстОтметки);
        smsBtn.textContent = '💬 СМС';
        rsvpGrid.appendChild(smsBtn);
    }

    callBookList.innerHTML = '';
    const телЛюди = организаторы.filter((о) => о.телефон);
    телЛюди.forEach((орг) => {
        const a = document.createElement('a');
        a.className = 'btn-ghost btn-full';
        a.href = 'tel:' + чистыйТелефон(орг.телефон);
        a.textContent = телЛюди.length > 1 && орг.имя ? `📞 ${орг.имя}` : '📞 Позвонить организатору';
        callBookList.appendChild(a);
    });

    const yUrl = new URL('https://yandex.ru'); yUrl.pathname = '/maps/'; yUrl.searchParams.set('text', показ.адрес);
    mapBookBtn.href = yUrl.toString();
    modal.classList.add('active'); modal.setAttribute('aria-hidden', 'false');
}

function закрытьМодалку() { modal.classList.remove('active'); modal.setAttribute('aria-hidden', 'true'); }
closeModalBtn.addEventListener('click', закрытьМодалку);
modal.addEventListener('click', (e) => { if (e.target === modal) закрытьМодалку(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('active')) закрытьМодалку(); });

icsBookBtn.addEventListener('click', () => {
    if (!текущийПоказ) return;
    const start = new Date(текущийПоказ.дата_iso);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tropinka//Spectacle//RU', 'BEGIN:VEVENT', 'DTSTART:' + fmt(start), 'DTEND:' + fmt(end), 'SUMMARY:Спектакль ' + заголовки.название + ' (0+)', 'LOCATION:' + текущийПоказ.адрес, 'DESCRIPTION:Вход свободный! ' + заголовки.плашка, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    link.download = 'spektakl.ics'; link.click();
});

const shareText = заголовки.текст_приглашения || `Приглашаем на спектакль ${заголовки.название} (0+)! Вход свободный!`;
const sTg = new URL('https://t.me'); sTg.pathname = '/share/url'; sTg.searchParams.set('url', window.location.href); sTg.searchParams.set('text', shareText);
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const shareTgBtn = document.getElementById('shareTgBtn');
if (isMobile && shareTgBtn) {
    shareTgBtn.removeAttribute('target');
    const tgAppUrl = new URL('tg://msg_url');
    tgAppUrl.searchParams.set('url', window.location.href);
    tgAppUrl.searchParams.set('text', shareText);
    shareTgBtn.href = tgAppUrl.toString();
} else if (shareTgBtn) {
    shareTgBtn.href = sTg.toString();
}
const sVk = new URL('https://vk.com'); sVk.pathname = '/share.php'; sVk.searchParams.set('url', window.location.href); sVk.searchParams.set('title', shareText);
document.getElementById('shareVkBtn').href = sVk.toString();
const sOk = new URL('https://ok.ru'); sOk.pathname = '/offer'; sOk.searchParams.set('url', window.location.href); sOk.searchParams.set('title', shareText);
document.getElementById('shareOkBtn').href = sOk.toString();

// На телефонах для ВК и ОК используем нативную шторку «Поделиться» (чтобы открывались установленные приложения без логина в браузере)
if (isMobile && navigator.share) {
    ['shareVkBtn', 'shareOkBtn'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.removeAttribute('target');
        el.addEventListener('click', async (e) => {
            e.preventDefault();
            try {
                await navigator.share({
                    title: заголовки.название,
                    text: shareText,
                    url: window.location.href
                });
            } catch {}
        });
    });
}

document.getElementById('shareCopyBtn').addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText(shareText + '\n' + window.location.href);
        const toast = document.getElementById('shareToast');
        toast.textContent = 'Ссылка скопирована — вставьте в MAX или чат ✓';
        setTimeout(() => { toast.textContent = ''; }, 3000);
    } catch {}
});

const canvas = document.getElementById('dustCanvas');
if (canvas && !isSlowNet) {
    const ctx = canvas.getContext('2d');
    let particles = [];
    const resizeCanvas = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    window.addEventListener('resize', resizeCanvas); resizeCanvas();
    for (let i = 0; i < 32; i++) particles.push({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: Math.random() * 2.2 + 0.8, dx: (Math.random() - 0.5) * 0.25, dy: -Math.random() * 0.35 - 0.1, alpha: Math.random() * 0.6 + 0.2 });
    (function animateDust() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const p of particles) {
            p.x += p.dx; p.y += p.dy;
            if (p.y < -10) p.y = canvas.height + 10;
            if (p.x < -10) p.x = canvas.width + 10;
            if (p.x > canvas.width + 10) p.x = -10;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 224, 163, ' + p.alpha + ')';
            ctx.shadowBlur = 8; ctx.shadowColor = '#f5c16c'; ctx.fill();
        }
        requestAnimationFrame(animateDust);
    })();
}

// Умный переход на мобильных (открывает приложение ТГ с фолбэком в браузер, убирает target=_blank на телефонах)
const isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
if (isMobileDevice) {
    ['shareTgBtn', 'shareVkBtn', 'shareOkBtn'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.removeAttribute('target');
    });
    const tgBtn = document.getElementById('shareTgBtn');
    if (tgBtn) {
        const webShareHref = tgBtn.href;
        const appUrl = new URL('tg://msg_url');
        appUrl.searchParams.set('url', window.location.href);
        appUrl.searchParams.set('text', shareText);
        tgBtn.href = appUrl.toString();
        tgBtn.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = appUrl.toString();
            setTimeout(() => {
                if (!document.hidden) window.location.href = webShareHref;
            }, 1200);
        });
    }
}

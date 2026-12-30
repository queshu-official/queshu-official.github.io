// QevCalEnums.cs と同じビット割り当て。表示用フラグは実際の開催日には影響しない。
const EVERY_DAY = 1, EVERY_WEEK = 2, HIDE_END = 4, UPCOMING_ONLY = 8;
const days = [...'日月火水木金土'];
const weeks = [...'一二三四五'];
const minutes = hhmm => Math.floor(hhmm / 100) * 60 + hhmm % 100;
const clock = hhmm => String(hhmm).padStart(4, '0').replace(/(..)$/, ':$1');
const hasBit = (mask, index) => Boolean(mask & (1 << index));

function frequency(event) {
    if (event.dateInMonth) {
        return event.dates.length ? '毎月' + event.dateInMonth + '日' : String(event.dateInMonth);
    }
    if (event.daily || !event.dayOfWeek) return '毎日';
    const prefix = !event.biweekly || event.flags & EVERY_WEEK ? '毎週'
        : weeks.filter((_, i) => hasBit(event.biweekly, i)).map(n => '第' + n).join(',');
    return prefix + days.filter((_, i) => hasBit(event.dayOfWeek, i)).join(',') + '曜日';
}

export function prepareEvent(raw) {
    const flags = Number(raw.specialFlag ?? raw.specialFlags ?? 0);
    const event = {
        ...raw, flags,
        dayOfWeek: Number(raw.dayOfWeek || 0),
        biweekly: Number(raw.biweekly || 0),
        dates: String(raw.dateInMonth ?? '').split(',').map(Number)
            .filter(n => Number.isInteger(n) && n >= 1 && n <= 31),
        start: minutes(raw.startTime),
        end: minutes(raw.endTime),
        search: [raw.eventName, raw.organizer].join(' ').toLowerCase()
    };
    event.daily = event.dayOfWeek === 127 || Boolean(flags & EVERY_DAY);
    event.frequency = frequency(event);
    event.time = clock(raw.startTime) + '〜' + (flags & HIDE_END ? '' : clock(raw.endTime));
    return event;
}

// JST にずらした Date は UTC 系の getter で統一して読む。
export function jstNow() {
    return new Date(Date.now() + 9 * 3600000);
}

function occurs(event, date) {
    const day = date.getUTCDate();
    if (event.dates.length) return event.dates.includes(day);
    return hasBit(event.dayOfWeek, date.getUTCDay()) &&
        (!event.biweekly || hasBit(event.biweekly, Math.floor((day - 1) / 7)));
}

function timeline(events, now) {
    const current = now.getUTCHours() * 60 + now.getUTCMinutes();
    const live = [], next = [], today = [], tomorrow = [];
    // 前日からの継続、今夜、翌日を同じ時間軸に置く。日付をまたいでも開始順を保つ。
    for (const offset of [-1, 0, 1]) {
        const date = new Date(now.getTime() + offset * 86400000);
        for (const event of events) {
            if (!occurs(event, date)) continue;
            const start = offset * 1440 + event.start;
            const end = offset * 1440 + event.end + (event.end < event.start ? 1440 : 0);
            if (current > end) continue;
            if (start <= current) live.push(event);
            else if (start - current <= 60) next.push(event);
            else if (offset === 0) today.push(event);
            else tomorrow.push(event);
        }
    }
    return [['ただいま開催中！', live], ['これから開催！', next],
        ['本日のイベント', today], ['明日のイベント', tomorrow]];
}

export function sections(events, view, now) {
    if (view === 'daily') return timeline(events, now);
    const regular = events.filter(e => !(e.flags & UPCOMING_ONLY));
    if (view === 'other') {
        return [
            ['毎日開催のイベント', regular.filter(e => e.daily)],
            ['その他のイベント', regular.filter(e => !e.daily && !e.dayOfWeek)]
        ];
    }
    return [['', regular.filter(e => !e.daily && hasBit(e.dayOfWeek, Number(view)))]];
}

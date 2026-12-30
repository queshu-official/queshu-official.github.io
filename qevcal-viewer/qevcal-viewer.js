import { jstNow, prepareEvent, sections } from './qevcal-schedule.js';

// JSON とはメジャーバージョンのみ照合する。
const VIEWER_MAJOR = 2;
const VIEWER_MINOR = 4;

const byId = id => document.getElementById(id);
const list = byId('events');
const search = byId('search');
const ios = byId('ios');
const views = document.querySelectorAll('nav button');
const platforms = [[1, 'Android'], [2, 'iOS'], [4, 'Windows']];
const methods = ['その他', 'Public', 'GroupPublic', 'Group+', 'GroupOnly',
    'Friend+', 'FriendOnly', 'Invite', 'グループ(種別未確認)', 'フレンド(種別未確認)'];
const loadedAt = jstNow();
let events = [];
let view = 'daily';

function element(tag, className, text = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
}

function badges(mask, labels = false) {
    const row = element('span', 'badges');
    for (const [bit, name] of platforms) {
        if (!(mask & bit)) continue;
        const badge = element('span', name, labels ? name : '');
        badge.title = name;
        if (!labels) {
            badge.setAttribute('role', 'img');
            badge.setAttribute('aria-label', name);
        }
        row.append(badge);
    }
    return row;
}

function eventButton(event) {
    const button = element('button', 'event');
    button.addEventListener('click', () => showDetail(event));
    button.setAttribute('aria-haspopup', 'dialog');
    button.append(element('strong', 'title', event.eventName),
        element('span', 'frequency', event.frequency),
        element('span', 'time', event.time), badges(event.platform),
        element('span', 'more', '〉詳細'));
    return button;
}

function showDetail(event) {
    byId('name').textContent = event.eventName;
    byId('schedule').textContent = event.frequency + '　' + event.time +
        (event.end < event.start && !event.time.endsWith('〜') ? '（翌日終了）' : '');
    byId('platforms').replaceChildren(badges(event.platform, true));
    byId('organizer').textContent = event.organizer || '記載なし';
    const method = Number(event.joinMethod);
    let notice = '';
    if ([2, 3, 4, 8].includes(method) && event.groupId) {
        notice = '下記リンクよりグループに参加して入場！';
    } else if ([5, 6, 9].includes(method)) {
        notice = '主催者にフレンドリクエストを送信して入場！';
    } else if (event.information || event.note) {
        notice = '詳細は下記備考欄を参照。';
    }
    byId('join').textContent = [methods[method] || 'その他', notice].filter(Boolean).join('\n');
    const group = byId('group');
    group.hidden = !event.groupId;
    group.href = 'https://vrchat.com/home/group/' + encodeURIComponent(event.groupId);
    for (const key of ['information', 'note']) {
        byId(key).parentElement.hidden = !event[key];
        byId(key).textContent = event[key] || '';
    }
    byId('detail').showModal();
    byId('detail').scrollTop = 0;
}

function render() {
    byId('today').textContent = loadedAt.toLocaleDateString('ja-JP', {
        timeZone: 'UTC', month: 'numeric', day: 'numeric', weekday: 'short'
    }) + ' JST';
    const query = search.value.toLowerCase().trim();
    const filtered = events.filter(e => (!ios.checked || (e.platform & 2)) && e.search.includes(query));
    const content = document.createDocumentFragment();
    for (const [title, items] of sections(filtered, view, loadedAt)) {
        if (!items.length) continue;
        if (title) content.append(element('h2', 'bar', title));
        for (const event of items) content.append(eventButton(event));
    }
    if (!content.childElementCount) content.append(element('p', 'empty', '該当するイベントはありません'));
    list.replaceChildren(content);
}

function changeFilter() {
    render();
    list.scrollTop = 0;
}

async function load() {
    const response = await fetch('../qevcal.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    const viewerVersion = `${VIEWER_MAJOR}.${VIEWER_MINOR}`;
    const jsonVersion = data.version == null ? '?' : `${data.version}.${data.minorVersion ?? 0}`;
    byId('update').textContent = `update at ${data.updateAt || '—'} version: webviewer${viewerVersion}/json${jsonVersion}`;

    if (data.version !== VIEWER_MAJOR) {
        document.querySelector('.tools').hidden = true;
        document.querySelector('nav').hidden = true;
        list.replaceChildren(byId('versionError').content.cloneNode(true));
        return;
    }

    events = data.events.map(prepareEvent);
    ios.parentElement.hidden = data.allowiosToggle === false;
    ios.checked = false;
    // Unity の装飾だけ取り除き、外部データはすべてテキストとして表示。
    byId('credit').textContent = (data.credit || '').replace(/<\/?(?:b|size(?:=\d+%)?)>/gi, '')
        .replace(/^・クレジット\s*/, '');
    byId('credit').parentElement.hidden = !data.credit;
    for (const button of views) {
        button.addEventListener('click', () => {
            view = button.dataset.view;
            for (const item of views) item.setAttribute('aria-pressed', item === button);
            changeFilter();
        });
    }
    search.addEventListener('input', changeFilter);
    ios.addEventListener('change', changeFilter);
    render();
}

byId('legend').append(badges(7, true));
byId('about').addEventListener('click', () => byId('help').showModal());
for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', e => {
        if (e.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (e.clientX < rect.left || e.clientX > rect.right ||
            e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
    });
}

load().catch(error => {
    console.error(error);
    list.textContent = 'データの読み込みに失敗しました。';
    const retry = element('button', 'link', '再読み込み');
    retry.onclick = () => location.reload();
    list.append(retry);
});

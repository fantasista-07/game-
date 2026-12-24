const prefix = 'wilds-high-rank:';
const checks = [...document.querySelectorAll('input[type="checkbox"][id]')];
const time = document.querySelector('#reminder-time');
const status = document.querySelector('#reminder-status');
const clear = document.querySelector('#clear-reminder');

function read(key) {
  try {
    return localStorage.getItem(prefix + key);
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(prefix + key, value);
    window._touchKey?.(prefix + key);
    window._syncChanged?.();
    return true;
  } catch {
    return false;
  }
}

function updateProgress() {
  const done = checks.filter(check => check.checked).length;
  document.querySelector('#count').textContent = `${done} / ${checks.length} 完了`;
  document.querySelector('#check-progress').value = done;
}

for (const check of checks) {
  check.checked = read(check.id) === '1';
  check.addEventListener('change', () => {
    save(check.id, check.checked ? '1' : '0');
    updateProgress();
  });
}
updateProgress();

function showStatus(message) {
  status.hidden = false;
  status.textContent = message;
}

function localDate(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('');
}

function validTime() {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time.value);
}

function checkReminder() {
  const reminder = read('reminder');
  if (!reminder || document.hidden) return;
  const now = new Date();
  const today = localDate(now);
  const currentTime = now.toTimeString().slice(0, 5);
  if (currentTime < reminder || read('last-reminder') === today) return;
  save('last-reminder', today);
  status.closest('details').open = true;
  showStatus('デイリーの確認時間です。ログインボーナスや配信バウンティをチェック。');
}

const savedTime = read('reminder');
if (savedTime) {
  time.value = savedTime;
  clear.hidden = false;
  showStatus(`毎日 ${savedTime} にページ内でお知らせします。`);
}

document.querySelector('#save-reminder').addEventListener('click', () => {
  if (!validTime()) return;
  if (!save('reminder', time.value)) {
    showStatus('このブラウザでは設定を保存できませんでした。');
    return;
  }
  clear.hidden = false;
  showStatus(`毎日 ${time.value} にページ内でお知らせします。`);
  checkReminder();
});

clear.addEventListener('click', () => {
  save('reminder', '');
  clear.hidden = true;
  showStatus('ページ内通知を解除しました。');
});

document.querySelector('#calendar').addEventListener('click', () => {
  if (!validTime()) return;
  const now = new Date();
  const first = new Date(now);
  const [hours, minutes] = time.value.split(':').map(Number);
  first.setHours(hours, minutes, 0, 0);
  if (first <= now) first.setDate(first.getDate() + 1);
  const start = localDate(first) + 'T' + time.value.replace(':', '') + '00';
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const url = new URL('.', window.location.href).href;
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wilds Checklist//Reminder//EN',
    'BEGIN:VEVENT', 'UID:' + now.getTime() + '@wilds-checklist',
    'DTSTAMP:' + stamp, 'DTSTART:' + start, 'DURATION:PT5M', 'RRULE:FREQ=DAILY',
    'SUMMARY:ワイルズのデイリーチェック', 'URL:' + url,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY',
    'DESCRIPTION:ワイルズのデイリー確認', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
  ];
  const file = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' });
  const download = document.createElement('a');
  download.href = URL.createObjectURL(file);
  download.download = 'wilds-daily-reminder.ics';
  download.click();
  setTimeout(() => URL.revokeObjectURL(download.href), 1000);
  showStatus('ファイルを開き、カレンダーに予定を追加してください。');
});

checkReminder();
setInterval(checkReminder, 30_000);
document.addEventListener('visibilitychange', checkReminder);

window._reloadChecklist = function() {
  for (const check of checks) {
    check.checked = read(check.id) === '1';
  }
  updateProgress();
};

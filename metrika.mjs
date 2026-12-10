const counterId = 115000859;
const metrikaEnabled = false;

if (metrikaEnabled) {
  if (typeof window.ym !== 'function') {
    window.ym = function (...command) {
      (window.ym.a ??= []).push(command);
    };
    window.ym.l = Date.now();
  }

  const tag = document.createElement('script');
  tag.async = true;
  tag.src = `https://mc.yandex.ru/metrika/tag.js?id=${counterId}`;
  document.head.append(tag);

  window.ym(counterId, 'init', {
    referrer: document.referrer,
    url: location.href,
    accurateTrackBounce: true,
    clickmap: false,
    trackLinks: false,
    webvisor: false,
  });

  document.addEventListener('click', reportTelegramClick);
  document.addEventListener('auxclick', (event) => {
    if (event.button === 1) reportTelegramClick(event);
  });
}

export function reportGoal(name, params) {
  if (metrikaEnabled) window.ym(counterId, 'reachGoal', name, params);
}

function reportTelegramClick(event) {
  const link = event.target.closest('a[data-metrika-telegram]');
  if (link) reportGoal('telegram_click', { placement: link.dataset.metrikaTelegram });
}


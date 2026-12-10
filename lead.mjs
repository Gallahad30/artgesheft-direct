const contactUrl = 'https://t.me/Guru_Avito';

export function composeLead({ stage, goal, business = '', site = '' }) {
  const lines = [
    'Никита, здравствуйте! Хочу записаться на бесплатную диагностику Яндекс Директа.',
    '',
    `Реклама: ${stage}`,
    `Задача: ${goal}`,
  ];
  if (business.trim()) lines.push(`Бизнес: ${business.trim()}`);
  if (site.trim()) lines.push(`Сайт: ${site.trim()}`);
  return lines.join('\n');
}

export function telegramDraft(message) {
  const link = new URL(contactUrl);
  // Telegram clients can preserve literal plus signs when decoding deep links.
  const query = new URLSearchParams({ text: message });
  link.search = query.toString().replace(/\+/g, '%20');
  return link;
}

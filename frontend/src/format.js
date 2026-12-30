const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

export function formatDuration(seconds) {
  const s = Math.round(seconds);
  const two = (n) => String(n).padStart(2, "0");
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor(s / 60) % 60;
  return hours ? `${hours}:${two(minutes)}:${two(s % 60)}` : `${minutes}:${two(s % 60)}`;
}

export function formatSize(bytes) {
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${number.format(mb / 1024)} ГБ` : `${number.format(mb)} МБ`;
}

export const formatPercent = (percent) => `${number.format(percent)} %`;

// Regras da página inicial: que refeições e que produtos mostrar.
const Home = (() => {
  // Hora a partir da qual a refeição de hoje deixa de contar como "próxima".
  const MEALS = { 'Pequeno-almoço': 11, 'Almoço': 15, 'Lanche': 19, 'Jantar': 23 };

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text);

  function daysUntil(text, now) {
    const [y, m, d] = text.split('-').map(Number);
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  }

  function nextMeals(meals, now, count = 3) {
    const today = iso(now);
    const end = (meal) => MEALS[meal.refeicao] ?? 24;
    return meals
      .filter((meal) => isDate(meal.data) && (meal.data > today || (meal.data === today && now.getHours() < end(meal))))
      .sort((a, b) => a.data.localeCompare(b.data) || end(a) - end(b))
      .slice(0, count);
  }

  function nextToExpire(items, now, count = 3) {
    return items
      .filter((item) => isDate(item.data) && (item.estado === '' || item.estado === undefined || item.estado === 'ativo'))
      .sort((a, b) => a.data.localeCompare(b.data))
      .slice(0, count);
  }

  function dayLabel(text, now) {
    const days = daysUntil(text, now);
    if (days === 0) return 'Hoje';
    if (days === 1) return 'Amanhã';
    const [y, m, d] = text.split('-').map(Number);
    const label = new Date(y, m - 1, d).toLocaleDateString('pt-PT', days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' });
    return label[0].toUpperCase() + label.slice(1).replace('-feira', '');
  }

  function expiryLabel(text, now) {
    const days = daysUntil(text, now);
    if (days < -1) return `Há ${-days} dias`;
    if (days === -1) return 'Ontem';
    if (days === 0) return 'Hoje';
    if (days === 1) return 'Amanhã';
    return `${days} dias`;
  }

  return { nextMeals, nextToExpire, dayLabel, expiryLabel, daysUntil, iso };
})();
if (typeof module !== 'undefined') module.exports = Home;

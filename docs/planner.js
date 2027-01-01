// Módulo Ementa semanal: uma semana de cada vez, com almoço e jantar ligados às receitas.
const Planner = (() => {
  const MEALS = { almoco: 'Almoço', jantar: 'Jantar' };
  let offset = 0; // semanas a partir da atual

  function addDays(date, days) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }
  /** Segunda-feira da semana de uma data. */
  function monday(date) {
    return addDays(date, -((date.getDay() + 6) % 7));
  }
  const format = (date, options) => date.toLocaleDateString('pt-PT', options);
  const capital = (text) => text[0].toUpperCase() + text.slice(1);
  const findMeal = (date, name) => Store.rows('Refeicoes').find((meal) => meal.data === date && meal.refeicao === name);

  function weekLabel(first) {
    if (offset === 0) return 'Esta semana';
    if (offset === 1) return 'Próxima semana';
    if (offset === -1) return 'Semana passada';
    const last = addDays(first, 6);
    return `${format(first, { day: 'numeric', month: 'short' })} a ${format(last, { day: 'numeric', month: 'short' })}`;
  }

  function slot(date, key, recipes) {
    const meal = findMeal(date, MEALS[key]);
    const edit = `#/casa/ementa/${date}/${key}`;
    if (!meal) return el('a', { class: 'slot free', href: edit }, el('span', {}, MEALS[key]), el('span', {}, 'Escolher'));
    const recipe = recipes.find((item) => item.id === meal.receita_id);
    const name = recipe?.nome || meal.texto || 'Sem descrição';
    return el('div', { class: 'slot' },
      el(recipe ? 'a' : 'div', { class: 'dish', ...(recipe ? { href: `#/casa/receitas/${encodeURIComponent(recipe.id)}` } : {}) },
        el('span', {}, MEALS[key]), el('strong', {}, name)),
      el('a', { class: 'change', href: edit, 'aria-label': `Alterar ${MEALS[key].toLowerCase()}: ${name}` }, 'Alterar'));
  }

  function weekView() {
    const first = addDays(monday(new Date()), offset * 7);
    const today = Home.iso(new Date());
    const recipes = Store.rows('Receitas');
    const go = (step) => () => { offset += step; render(); };
    return [header('Ementa semanal'),
      el('div', { class: 'week-bar' },
        el('button', { type: 'button', 'aria-label': 'Semana anterior', onclick: go(-1) }, '←'),
        el('strong', { 'aria-live': 'polite' }, weekLabel(first)),
        el('button', { type: 'button', 'aria-label': 'Semana seguinte', onclick: go(1) }, '→'),
        ...(offset ? [el('button', { type: 'button', class: 'plain', onclick: go(-offset) }, 'Voltar a hoje')] : [])),
      el('div', { class: 'week' }, ...Array.from({ length: 7 }, (_, index) => {
        const date = addDays(first, index);
        const key = Home.iso(date);
        return el('section', { class: `tile tone tone-day${key === today ? ' today' : ''}`, style: `--step:${Math.round(index * 100 / 6)}%` },
          el('h2', {}, `${capital(format(date, { weekday: 'long' }).replace('-feira', ''))} ${date.getDate()}`, ...(key === today ? [el('span', {}, 'Hoje')] : [])),
          // Nos dias que já passaram, mostra só o que foi planeado.
          ...Object.keys(MEALS).filter((meal) => key >= today || findMeal(key, MEALS[meal])).map((meal) => slot(key, meal, recipes)));
      }))];
  }

  function pickView(date, key) {
    const [y, m, d] = date.split('-').map(Number);
    const meal = findMeal(date, MEALS[key]);
    const recipes = Store.rows('Receitas').slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
    const results = el('div', { class: 'recipes' });
    const other = el('button', { type: 'submit', class: 'primary' });
    const search = el('input', { type: 'text', autocomplete: 'off', 'aria-label': 'Receita ou outra coisa', placeholder: 'Procurar receita, ou escrever "Restos"', oninput: update });

    function save(values) {
      // O id fixo evita duas refeições no mesmo sítio, mesmo que dois dispositivos a criem ao mesmo tempo.
      Store.save('Refeicoes', { id: meal?.id || `${date}-${key}`, data: date, refeicao: MEALS[key], apagado: '', ...values });
      location.replace('#/casa/ementa');
    }
    function update() {
      const text = search.value.trim();
      const found = recipes.filter((recipe) => Recipes.matches(recipe, text));
      other.hidden = !text;
      other.textContent = `Usar "${text}"`;
      results.replaceChildren(...found.map((recipe) => el('button', {
        type: 'button', class: `tile recipe ${Recipes.tone(recipe.categoria)}`, onclick: () => save({ receita_id: recipe.id, texto: recipe.nome }),
      }, el('strong', {}, recipe.nome), el('span', {}, recipe.categoria || 'Sem categoria'))));
    }
    update();
    return [header(`${MEALS[key]}, ${format(new Date(y, m - 1, d), { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', '')}`, '#/casa/ementa'),
      el('form', { class: 'tools', onsubmit: (event) => {
        event.preventDefault();
        if (search.value.trim()) save({ receita_id: '', texto: search.value.trim() });
      } }, search, other),
      ...(meal ? [el('button', { type: 'button', class: 'plain', onclick: () => {
        Store.save('Refeicoes', { id: meal.id, apagado: '1' });
        location.replace('#/casa/ementa');
      } }, `Retirar ${recipes.find((item) => item.id === meal.receita_id)?.nome || meal.texto || 'refeição'}`)] : []),
      results];
  }

  function route(date, key) {
    return /^\d{4}-\d{2}-\d{2}$/.test(date || '') && Object.hasOwn(MEALS, key || '') ? pickView(date, key) : weekView();
  }
  if (typeof window !== 'undefined') {
    // Ao chegar pela página inicial, mostra sempre a semana atual.
    window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/casa/')) offset = 0; });
  }
  return { route, monday };
})();
if (typeof module !== 'undefined') module.exports = Planner;

// Ecrãs e navegação.
const MODULES = [
  { id: 'receitas', name: 'Receitas', icon: 'M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 12h2M20 12h2M8 6.5V4M12 6.5V3M16 6.5V4' },
  { id: 'compras', name: 'Compras', icon: 'M2 3h3l3 12h10l3-9H6M7.5 19.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M15.5 19.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0' },
  { id: 'tarefas', name: 'Tarefas', icon: 'M4 6l2 2 3-4M4 16l2 2 3-4M13 6h8M13 16h8' },
  { id: 'ementa', name: 'Ementa semanal', icon: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 2v5M16 2v5' },
  { id: 'validades', name: 'Validades' }, // abre a partir do mosaico "Quase a expirar"
];
const ICONS = {
  pessoal: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21c0-5 4-7 8-7s8 2 8 7',
  definicoes: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  voltar: 'M15 5l-7 7 7 7',
};
const ERRORS = {
  offline: 'Não foi possível contactar a folha. Confirma a internet e o endereço.',
  passphrase: 'A palavra-passe não está certa.',
  not_configured: 'Falta definir a palavra-passe na folha: menu Casa > Definir palavra-passe.',
  server: 'A folha devolveu um erro. Confirma que usaste o menu Casa > Preparar folha.',
};

const view = document.getElementById('view');
const syncButton = el('button', { class: 'sync', type: 'button', 'aria-live': 'polite' });

/** Cria um elemento. O texto entra sempre como texto, nunca como HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function icon(path) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

/** Cabeçalho dos ecrãs interiores, com a seta para voltar ao início. */
function header(title, back = '#/', ...extra) {
  return el('header', { class: 'bar' },
    el('a', { class: 'icon', href: back, 'aria-label': back === '#/' ? 'Voltar ao início' : 'Voltar' }, icon(ICONS.voltar)),
    el('h1', {}, title), syncButton, ...extra);
}

// ---------- Ecrãs ----------

function mealLink(meal, now, recipes) {
  const recipe = recipes.find((item) => item.id === meal.receita_id);
  return el('a', { class: 'meal', href: recipe ? `#/casa/receitas/${encodeURIComponent(recipe.id)}` : '#/casa/ementa' },
    el('span', {}, `${Home.dayLabel(meal.data, now)}, ${meal.refeicao.toLowerCase()}`),
    el('strong', {}, recipe?.nome || meal.texto || 'Sem descrição'));
}

function homeView() {
  const now = new Date();
  const date = now.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', '');
  const [first, ...others] = Home.nextMeals(Store.rows('Refeicoes'), now)
    .map((meal) => mealLink(meal, now, Store.rows('Receitas')));
  const expiring = Home.nextToExpire(Store.rows('Validades'), now).map((item) => {
    const days = Home.daysUntil(item.data, now);
    return el('li', {}, el('strong', {}, item.produto || 'Sem nome'),
      el('span', { class: days < 0 && item.tipo !== 'preferencia' ? 'late' : days > 1 ? 'later' : '' }, Home.expiryLabel(item.data, now)));
  });
  const button = (id, name, path, href) => el('a', { class: `tile button tone ${id}`, href }, icon(path), el('span', {}, name));

  return [
    el('header', { class: 'bar' }, el('h1', {}, date[0].toUpperCase() + date.slice(1)), syncButton,
      el('a', { class: 'icon', href: '#/definicoes', 'aria-label': 'Definições' }, icon(ICONS.definicoes))),
    el('div', { class: 'mosaic' },
      el('section', { class: 'tile meals', 'aria-label': 'Próximas refeições' },
        ...(first
          ? [first, ...(others.length ? [el('div', { class: 'others' }, ...others)] : [])]
          : [el('a', { class: 'meal', href: '#/casa/ementa' }, el('span', {}, 'Próximas refeições'), el('strong', {}, 'Nada planeado'))])),
      el('a', { class: 'tile expiring tone', href: '#/casa/validades' }, el('h2', {}, 'Quase a expirar'),
        expiring.length ? el('ul', {}, ...expiring) : el('p', {}, 'Nada registado.')),
      ...MODULES.filter((item) => item.icon).map((item) => button(item.id, item.name, item.icon, `#/casa/${item.id}`)),
      button('pessoal', 'Pessoal', ICONS.pessoal, '#/pessoal')),
  ];
}

function placeholderView(title) {
  return [header(title), el('div', { class: 'page' }, el('p', {}, 'Este módulo ainda não está feito.'))];
}

function connectView() {
  const fromLink = new URLSearchParams(location.hash.split('?')[1]).get('folha') || Store.info().url;
  const url = el('input', { id: 'url', type: 'url', required: '', autocomplete: 'off', value: fromLink, placeholder: 'https://script.google.com/macros/s/.../exec' });
  const passphrase = el('input', { id: 'passphrase', type: 'password', required: '', autocomplete: 'current-password' });
  const message = el('p', { class: 'error', role: 'alert' });
  const submit = el('button', { class: 'primary', type: 'submit' }, 'Ligar');

  async function onsubmit(event) {
    event.preventDefault();
    const address = url.value.trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(address)) {
      message.textContent = 'O endereço deve começar por https://script.google.com/macros/s/ e terminar em /exec.';
      return;
    }
    submit.disabled = true;
    submit.textContent = 'A ligar...';
    message.textContent = '';
    const error = await Store.connect(address, passphrase.value.trim());
    if (error) {
      message.textContent = ERRORS[error] || ERRORS.server;
      submit.disabled = false;
      submit.textContent = 'Ligar';
    } else location.hash = '#/';
  }

  return [
    header('Ligar à folha'),
    el('form', { class: 'page', onsubmit },
      el('p', {}, 'Só é preciso fazer isto uma vez em cada dispositivo.'),
      el('label', { for: 'url' }, 'Endereço do script'), url,
      el('label', { for: 'passphrase' }, 'Palavra-passe'), passphrase,
      message, submit),
  ];
}

function themePicker() {
  return el('fieldset', { class: 'themes' }, el('legend', {}, 'Cores'),
    ...Theme.THEMES.map((theme) => {
      const input = el('input', { type: 'radio', name: 'theme', value: theme.id, onchange: () => Theme.choose(theme.id) });
      input.checked = theme.id === Theme.current();
      const sample = el('span', { class: 'sample', 'aria-hidden': 'true' }, ...theme.sample.map((color) => el('i', { style: `background:${color}` })));
      return el('label', {}, input, theme.name, sample);
    }));
}

function settingsView() {
  const info = Store.info();
  if (info.local) {
    return [header('Definições'), el('div', { class: 'page' }, themePicker(),
      el('h2', {}, 'Dados'),
      el('p', {}, 'Estão guardados só neste navegador. Para os ver no telemóvel e no PC, é preciso ligar a aplicação a uma folha de cálculo.'),
      el('a', { href: '#/ligar' }, 'Ligar a uma folha'))];
  }
  const leave = () => {
    location.hash = '#/';
    Store.disconnect();
  };
  const link = `${location.origin}${location.pathname}#/ligar?folha=${encodeURIComponent(info.url)}`;
  const confirmBox = el('div', { hidden: '' },
    el('p', { class: 'error' }, info.pending
      ? `Há ${info.pending} alterações por enviar que se perdem neste dispositivo.`
      : 'A folha não é alterada. Terás de voltar a escrever a palavra-passe.'),
    el('button', { type: 'button', class: 'primary', onclick: leave }, 'Confirmar'));
  return [header('Definições'), el('div', { class: 'page' }, themePicker(),
    el('h2', {}, 'Ligar outro dispositivo'),
    el('p', {}, 'Abre esta ligação no outro dispositivo. Não inclui a palavra-passe.'),
    el('input', { readonly: '', value: link, 'aria-label': 'Ligação', onfocus: (event) => event.target.select() }),
    el('h2', {}, 'Desligar este dispositivo'),
    el('button', { type: 'button', onclick: () => { confirmBox.hidden = false; } }, 'Desligar'),
    confirmBox)];
}

// ---------- Dados de exemplo ----------

function demoData() {
  const day = (offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return Home.iso(date);
  };
  return {
    Receitas: [{ id: 'r1', nome: 'Caldo Verde' }, { id: 'r2', nome: 'Bacalhau à Brás' }],
    Refeicoes: [
      { id: 'm1', data: day(1), refeicao: 'Almoço', receita_id: 'r1', texto: '' },
      { id: 'm2', data: day(1), refeicao: 'Jantar', receita_id: 'r2', texto: '' },
      { id: 'm3', data: day(2), refeicao: 'Almoço', receita_id: '', texto: 'Restos' },
      { id: 'm4', data: day(2), refeicao: 'Jantar', receita_id: '', texto: 'Jantar fora' },
    ],
    Validades: [
      { id: 'v1', produto: 'Queijo', data: day(0), estado: 'ativo' },
      { id: 'v2', produto: 'Iogurtes', data: day(2), estado: 'ativo' },
      { id: 'v3', produto: 'Natas', data: day(-1), estado: 'ativo' },
      { id: 'v4', produto: 'Fiambre', data: day(5), estado: 'ativo' },
    ],
  };
}

// ---------- Navegação ----------

function route() {
  const [section = '', module, id, action] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  if (section === 'ligar') return connectView();
  if (section === 'definicoes') return settingsView();
  if (section === 'pessoal') return placeholderView('Pessoal');
  if (section === 'casa') {
    const found = MODULES.find((item) => item.id === module);
    if (!found) return homeView();
    return {
      receitas: () => Recipes.route(id, action),
      ementa: () => Planner.route(id, action),
      compras: Lists.shoppingView,
      tarefas: Lists.tasksView,
      validades: Lists.expiryView,
    }[found.id]();
  }
  return homeView();
}

function render() {
  view.replaceChildren(...route());
}

/** Atualiza o ecrã quando os dados mudam, sem apagar o que se está a escrever num formulário. */
function refresh() {
  const isForm = /^#\/(ligar|definicoes|casa\/receitas\/(nova|[^/]+\/(editar|compras)))/.test(location.hash);
  const isEditing = view.querySelector('[data-editing]')
    || [...view.querySelectorAll('input:not([type="checkbox"], [type="radio"]), textarea')].some((input) => input.value !== input.defaultValue);
  if (isForm || isEditing) return;
  const focus = view.contains(document.activeElement) && document.activeElement.dataset.focus;
  render();
  if (focus) view.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

function renderSync() {
  const info = Store.info();
  syncButton.hidden = info.local;
  const waiting = info.pending ? ` (${info.pending} por enviar)` : '';
  if (info.status === 'syncing') syncButton.textContent = 'A sincronizar...';
  else if (info.status === 'offline') syncButton.textContent = `Sem ligação${waiting}`;
  else if (info.status !== 'idle') syncButton.textContent = `Erro na folha${waiting}`;
  else syncButton.textContent = info.lastSync ? 'Sincronizado' : 'Sincronizar';
  syncButton.title = ERRORS[info.status] || 'Sincronizar agora';
}

window.addEventListener('hashchange', () => {
  render();
  view.focus();
  window.scrollTo(0, 0);
});
Store.onChange(() => {
  renderSync();
  refresh();
});
syncButton.addEventListener('click', () => {
  if (Store.info().status === 'passphrase') location.hash = '#/ligar';
  else Store.sync();
});
window.addEventListener('online', () => Store.sync());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    refresh();
    Store.sync();
  }
});

Store.seed(demoData());
if (window.CASA_RECEITAS) Store.importRecipes(window.CASA_RECEITAS); // só existe na versão local
render();
renderSync();
Store.sync();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');

// Módulos Compras, Tarefas e Validades. Partilham a mesma lista: acrescentar, marcar, editar, apagar e anular.
const Lists = (() => {
  let editing = null; // id da linha aberta para edição
  let notice = null; // aviso no topo, com a opção de anular

  const today = () => new Date();
  const fullDate = (text) => {
    const [y, m, d] = text.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const inDays = (days) => {
    const date = today();
    date.setDate(date.getDate() + days);
    return Home.iso(date);
  };
  const plain = (text) => String(text || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

  // ---------- Compras: quantidades ----------

  const amountText = (q, u) => `${Recipes.formatAmount(q, u)}${u ? ` ${Recipes.unitFor(u, q)}` : ''}`;

  /** "2 kg de arroz" passa a { nome: 'arroz', quantidade: '2 kg' }. */
  function readItem(text) {
    const { q, u, n } = Recipes.parseLine(text);
    const isName = q === null || Number.isNaN(q) || (!u && !/^[\d½¼¾⅓⅔.,/]+\s/.test(text.trim())); // "7up" é um nome
    return isName ? { nome: text.trim(), quantidade: '' } : { nome: n, quantidade: amountText(q, u) };
  }

  /** Soma quantidades na mesma unidade; se não der, junta-as com "+". */
  function addAmounts(first, second) {
    if (!first || !second) return first || second;
    const [a, b] = [first, second].map((text) => Recipes.parseLine(`${text} x`));
    if (a.q && b.q && a.n === 'x' && b.n === 'x' && a.u === b.u) return amountText(a.q + b.q, a.u);
    return `${first} + ${second}`;
  }

  /** Acrescenta à lista. Se o produto já lá estiver por comprar, junta a quantidade. */
  function addToShopping({ nome, quantidade }) {
    const existing = Store.rows('Compras').find((item) => item.feito !== '1' && plain(item.nome) === plain(nome));
    if (existing) Store.save('Compras', { id: existing.id, quantidade: addAmounts(existing.quantidade, quantidade) });
    else Store.save('Compras', { nome, quantidade, categoria: '', feito: '' });
  }

  // ---------- Peças comuns ----------

  function say(route, text, ...actions) {
    notice = { route, text, actions };
  }
  function dismiss() {
    notice = null;
    refresh();
  }
  function noticeBox() {
    if (!notice || notice.route !== location.hash) return [];
    return [el('div', { class: 'notice', role: 'status' }, el('p', {}, notice.text),
      ...notice.actions.map(([name, run]) => el('button', { type: 'button', onclick: () => { run(); dismiss(); } }, name)),
      el('button', { type: 'button', class: 'small', 'aria-label': 'Fechar aviso', onclick: dismiss }, '×'))];
  }

  /** Guarda a alteração e deixa anulá-la. */
  function change(module, row, values, text, ...actions) {
    const before = { ...row, apagado: '' };
    editing = null;
    say(module.route, text, ['Anular', () => Store.save(module.tab, before)], ...actions);
    Store.save(module.tab, { id: row.id, ...values });
  }

  function control(field, value, prefix) {
    const id = `${prefix}-${field.name}`;
    const props = { id, name: field.name, autocomplete: 'off', ...(field.placeholder ? { placeholder: field.placeholder } : {}) };
    let input;
    if (field.options) {
      input = el('select', props, ...field.options.map(([key, name]) => el('option', { value: key, ...(key === value ? { selected: '' } : {}) }, name)));
    } else {
      input = el('input', { ...props, type: field.type || 'text', value: value || '', ...(prefix === 'add' ? { 'data-focus': id } : {}) });
    }
    return el('div', { class: `field ${field.name}` }, el('label', { for: id }, field.label), input);
  }

  function readForm(form, fields, message) {
    const values = {};
    for (const field of fields) {
      const input = form.elements[field.name];
      values[field.name] = input.value.trim();
      if ((field.required && !values[field.name]) || input.validity.badInput) {
        message.textContent = field.required;
        input.focus();
        return null;
      }
    }
    return values;
  }

  /** Botões que preenchem a data com um clique. */
  function dateShortcuts(form, field) {
    return el('div', { class: 'shortcuts', role: 'group', 'aria-label': 'Datas rápidas' },
      ...[...(field === 'prazo' ? [['1 dia', 1]] : []), ['3 dias', 3], ['1 semana', 7], ['2 semanas', 14]].map(([name, days]) => el('button', {
        type: 'button', onclick: () => { form().elements[field].value = inDays(days); },
      }, name)));
  }

  function addForm(module) {
    const fields = module.fields.filter((field) => !field.onlyEdit);
    const message = el('p', { class: 'error', role: 'alert' });
    const form = el('form', { class: `add ${module.tab.toLowerCase()}`, novalidate: '', onsubmit: (event) => {
      event.preventDefault();
      const values = readForm(form, fields, message);
      if (!values) return;
      form.reset();
      notice = null;
      form.elements[fields[0].name].focus();
      module.add(values);
    } }, ...fields.map((field) => control(field, field.initial, 'add')),
    el('button', { type: 'submit', class: 'primary' }, 'Acrescentar'), ...(module.shortcuts ? [module.shortcuts(() => form)] : []), message);
    return form;
  }

  function editForm(module, row) {
    const message = el('p', { class: 'error', role: 'alert' });
    const close = () => { editing = null; render(); };
    const form = el('form', { class: 'tile edit', novalidate: '', onsubmit: (event) => {
      event.preventDefault();
      const values = readForm(form, module.fields, message);
      if (!values) return;
      editing = null;
      Store.save(module.tab, { id: row.id, ...values });
      render();
    } }, ...module.fields.map((field) => control(field, row[field.name], 'edit')), message,
    el('div', { class: 'actions' },
      el('button', { type: 'submit', class: 'primary' }, 'Guardar'),
      el('button', { type: 'button', onclick: close }, 'Cancelar'),
      el('button', { type: 'button', class: 'plain', onclick: () => {
        change(module, row, { apagado: '1' }, `${row[module.fields[0].name]}: apagado.`);
        render();
      } }, 'Apagar')));
    return el('li', { 'data-editing': '' }, form);
  }

  function editButton(row, name) {
    return el('button', { type: 'button', class: 'name', 'data-focus': `edit-${row.id}`, 'aria-label': `Editar ${name}`, onclick: () => {
      editing = row.id;
      render();
      view.querySelector('[data-editing] input')?.focus();
    } });
  }

  function checkRow(module, row, name, detail, badge) {
    const done = row.feito === '1';
    const box = el('input', { type: 'checkbox', 'data-focus': `check-${row.id}`, 'aria-label': name, onchange: () => Store.save(module.tab, { id: row.id, feito: done ? '' : '1' }) });
    box.checked = done;
    const text = editButton(row, name);
    text.append(el('strong', {}, name), ...(detail ? [el('span', {}, detail)] : []));
    return el('li', { class: `tile item${done ? ' done' : ''}` }, el('label', { class: 'check' }, box), text, ...(badge ? [badge] : []));
  }

  function page(module, groups, extra = []) {
    const rows = (items) => el('ul', { class: 'items' }, ...items.map((row) => (row.id === editing ? editForm(module, row) : module.row(row))));
    return [header(module.title), el('div', { class: `list-page ${module.tone}` }, addForm(module), ...noticeBox(),
      ...groups.flatMap(({ title, items, empty, action }) => {
        if (!items.length) return empty ? [el('p', { class: 'note' }, empty)] : [];
        return [...(title ? [el('div', { class: 'group' }, el('h2', {}, title), ...(action ? [action] : []))] : []), rows(items)];
      }), ...extra)];
  }

  const byDone = (rows) => [rows.filter((row) => row.feito !== '1'), rows.filter((row) => row.feito === '1')];

  /** Apaga todas as linhas marcadas e deixa anular. */
  function clearDone(module, rows, text) {
    return el('button', { type: 'button', onclick: () => {
      const before = rows.map((row) => ({ ...row, apagado: '' }));
      say(module.route, text, ['Anular', () => before.forEach((row) => Store.save(module.tab, row))]);
      before.forEach((row) => Store.save(module.tab, { id: row.id, apagado: '1' }));
    } }, 'Limpar');
  }

  // ---------- Compras ----------

  const shopping = {
    tab: 'Compras', title: 'Compras', route: '#/casa/compras', tone: 'compras',
    fields: [
      { name: 'nome', label: 'Produto', placeholder: 'Leite, ou 2 kg de arroz', required: 'Escreve o que falta comprar.' },
      { name: 'quantidade', label: 'Quantidade', onlyEdit: true },
    ],
    add: ({ nome }) => addToShopping(readItem(nome)),
    row: (row) => checkRow(shopping, row, row.nome, row.quantidade),
  };
  function shoppingView() {
    const [open, done] = byDone(Store.rows('Compras'));
    return page(shopping, [
      { items: open, empty: done.length ? 'Está tudo no carrinho.' : 'A lista está vazia.' },
      { title: 'No carrinho', items: done, action: clearDone(shopping, done, 'Limpei os produtos comprados.') },
    ]);
  }

  /** Escolher que ingredientes de uma receita vão para a lista. */
  function ingredientsView(recipe, ingredients, factor, people) {
    const back = `#/casa/receitas/${encodeURIComponent(recipe.id)}`;
    const submit = el('button', { type: 'submit', class: 'primary' });
    const boxes = ingredients.map((item) => {
      // "Sal a gosto" e outros sem quantidade costumam já existir em casa.
      const box = el('input', { type: 'checkbox', onchange: count });
      box.checked = Boolean(item.q);
      return box;
    });
    function count() {
      const number = boxes.filter((box) => box.checked).length;
      submit.disabled = !number;
      submit.textContent = number === 1 ? 'Juntar 1 ingrediente' : `Juntar ${number} ingredientes`;
    }
    count();
    const quantity = (item) => (item.q ? `${Recipes.formatAmount(item.q, item.u, factor)}${item.u ? ` ${Recipes.unitFor(item.u, item.q * factor)}` : ''}` : '');
    return [header('Juntar às compras', back),
      el('form', { class: 'page', onsubmit: (event) => {
        event.preventDefault();
        const chosen = ingredients.filter((_, index) => boxes[index].checked);
        chosen.forEach((item) => addToShopping({ nome: item.n, quantidade: quantity(item) }));
        say(shopping.route, `Juntei ${chosen.length === 1 ? '1 ingrediente' : `${chosen.length} ingredientes`} de ${recipe.nome}.`);
        location.replace(shopping.route);
      } },
      el('p', {}, `${recipe.nome}, para ${people}. Tira o que já tens em casa.`),
      el('ul', { class: 'items' }, ...ingredients.map((item, index) => el('li', {}, el('label', { class: 'tile item pick' },
        el('span', { class: 'check' }, boxes[index]), el('span', { class: 'name' }, el('strong', {}, item.n), ...(item.q ? [el('span', {}, quantity(item))] : [])))))),
      submit)];
  }

  // ---------- Tarefas ----------

  const tasks = {
    tab: 'Tarefas', title: 'Tarefas', route: '#/casa/tarefas', tone: 'tarefas',
    fields: [
      { name: 'titulo', label: 'Tarefa', placeholder: 'Arranjar a torneira', required: 'Escreve o que há para fazer.' },
      { name: 'prazo', label: 'Prazo (opcional)', type: 'date' },
      { name: 'notas', label: 'Notas', onlyEdit: true },
    ],
    shortcuts: (form) => dateShortcuts(form, 'prazo'),
    add: (values) => Store.save('Tarefas', { ...values, notas: '', feito: '' }),
    row: (row) => {
      const days = row.prazo && row.feito !== '1' ? Home.daysUntil(row.prazo, today()) : null;
      return checkRow(tasks, row, row.titulo, row.notas,
        days === null ? null : el('span', { class: days < 0 ? 'late' : 'badge' }, Home.expiryLabel(row.prazo, today())));
    },
  };
  function tasksView() {
    const [open, done] = byDone(Store.rows('Tarefas'));
    // Com prazo primeiro, do mais urgente para o menos urgente.
    open.sort((a, b) => (a.prazo || '9999').localeCompare(b.prazo || '9999'));
    return page(tasks, [
      { items: open, empty: 'Não há nada por fazer.' },
      { title: 'Feitas', items: done, action: clearDone(tasks, done, 'Limpei as tarefas feitas.') },
    ]);
  }

  // ---------- Validades ----------

  const expiry = {
    tab: 'Validades', title: 'Validades', route: '#/casa/validades', tone: 'expiring-page',
    fields: [
      { name: 'produto', label: 'Produto', placeholder: 'Queijo fresco', required: 'Escreve o nome do produto.' },
      { name: 'data', label: 'Data', type: 'date', required: 'Escolhe a data.' },
      { name: 'tipo', label: 'Tipo', options: [['', 'Consumir até'], ['preferencia', 'De preferência antes de']] },
    ],
    shortcuts: (form) => dateShortcuts(form, 'data'),
    add: (values) => Store.save('Validades', { ...values, estado: 'ativo' }),
    row: (row) => {
      const late = Home.daysUntil(row.data, today()) < 0 && row.tipo !== 'preferencia';
      const text = editButton(row, row.produto);
      text.append(el('strong', {}, row.produto), el('span', {}, `${row.tipo === 'preferencia' ? 'De preferência antes de' : 'Consumir até'} ${fullDate(row.data)}`));
      const finish = (estado, message) => () => change(expiry, row, { estado }, message,
        ['Pôr nas compras', () => addToShopping({ nome: row.produto, quantidade: '' })]);
      return el('li', { class: 'tile item product' }, text, el('span', { class: late ? 'late' : 'badge' }, Home.expiryLabel(row.data, today())),
        el('div', { class: 'finish' },
          el('button', { type: 'button', onclick: finish('usado', `${row.produto}: usado.`) }, 'Usado'),
          el('button', { type: 'button', onclick: finish('fora', `${row.produto}: deitado fora.`) }, 'Deitado fora')));
    },
  };
  function expiryView() {
    return page(expiry, [{ items: Home.nextToExpire(Store.rows('Validades'), today(), Infinity), empty: 'Não há produtos registados.' }]);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', () => {
      editing = null;
      if (notice?.route !== location.hash) notice = null;
    });
  }
  return { shoppingView, tasksView, expiryView, ingredientsView, readItem, addAmounts };
})();
if (typeof module !== 'undefined') module.exports = Lists;

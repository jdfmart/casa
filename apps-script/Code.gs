/**
 * Casa: liga a aplicação à folha de cálculo.
 * A anotação seguinte limita o script a esta folha; não acede a outros ficheiros.
 * @OnlyCurrentDoc
 */

const TABS = {
  Receitas: ['id', 'nome', 'categoria', 'porcoes', 'tempo_min', 'ingredientes', 'passos', 'notas', 'atualizado', 'apagado'],
  Refeicoes: ['id', 'data', 'refeicao', 'receita_id', 'texto', 'atualizado', 'apagado'],
  Compras: ['id', 'nome', 'quantidade', 'categoria', 'feito', 'atualizado', 'apagado'],
  Tarefas: ['id', 'titulo', 'notas', 'prazo', 'feito', 'atualizado', 'apagado'],
  Validades: ['id', 'produto', 'data', 'tipo', 'estado', 'atualizado', 'apagado'],
};
const MIN_PASSPHRASE = 12;

// ---------- Menu na folha ----------

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Casa')
    .addItem('1. Preparar folha', 'prepararFolha')
    .addItem('2. Definir palavra-passe', 'definirPalavraPasse')
    .addToUi();
}

/** Cria os separadores em falta. Não apaga nem altera os que já existem. */
function prepararFolha() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (name) {
    if (book.getSheetByName(name)) return;
    const sheet = book.insertSheet(name);
    // Texto simples em tudo, para o Sheets não converter datas nem quantidades.
    sheet.getRange(1, 1, sheet.getMaxRows(), TABS[name].length).setNumberFormat('@');
    sheet.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  });
  book.toast('Folha preparada.');
}

function definirPalavraPasse() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('Palavra-passe da aplicação', 'Pelo menos ' + MIN_PASSPHRASE + ' caracteres:', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const value = answer.getResponseText().trim();
  if (value.length < MIN_PASSPHRASE) {
    ui.alert('Demasiado curta. Nada foi alterado.');
    return;
  }
  PropertiesService.getScriptProperties().setProperty('PASSPHRASE', value);
  ui.alert('Palavra-passe guardada.');
}

// ---------- Pedidos da aplicação ----------

function doGet() {
  return json_({ ok: true, app: 'casa' });
}

/** Recebe {passphrase, changes: [{tab, row}]}, guarda as alterações e devolve todos os dados. */
function doPost(e) {
  try {
    const request = JSON.parse(e.postData.contents);
    const expected = PropertiesService.getScriptProperties().getProperty('PASSPHRASE');
    if (!expected) return json_({ ok: false, error: 'not_configured' });
    if (request.passphrase !== expected) {
      Utilities.sleep(1000); // trava tentativas repetidas
      return json_({ ok: false, error: 'passphrase' });
    }
    const changes = request.changes || [];
    changes.forEach(checkChange_);

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      changes.forEach(function (change) { upsert_(change.tab, change.row); });
      const data = {};
      Object.keys(TABS).forEach(function (name) { data[name] = readTab_(name); });
      SpreadsheetApp.flush();
      return json_({ ok: true, data: data });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server', detail: String(err.message || err) });
  }
}

// ---------- Leitura e escrita ----------

function checkChange_(change) {
  if (!Object.prototype.hasOwnProperty.call(TABS, change.tab)) throw new Error('Separador desconhecido: ' + change.tab);
  if (!change.row || typeof change.row.id !== 'string' || !change.row.id) throw new Error('Linha sem id');
}

function sheet_(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error('Falta o separador ' + name + '. Usa o menu Casa > Preparar folha.');
  return sheet;
}

/** Atualiza a linha com o mesmo id, ou acrescenta uma nova. Campos não enviados ficam como estavam. */
function upsert_(name, row) {
  const sheet = sheet_(name);
  const columns = TABS[name];
  const values = sheet.getDataRange().getValues();
  let index = -1;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === row.id) { index = i; break; }
  }
  const current = index === -1 ? [] : values[index];
  const next = columns.map(function (column, c) {
    if (column === 'atualizado') return new Date().toISOString();
    const has = Object.prototype.hasOwnProperty.call(row, column);
    return safe_(has ? row[column] : toText_(current[c]));
  });
  const target = index === -1 ? values.length + 1 : index + 1;
  if (target > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 100);
  sheet.getRange(target, 1, 1, columns.length).setNumberFormat('@').setValues([next]);
}

function readTab_(name) {
  const sheet = sheet_(name);
  const columns = TABS[name];
  const values = sheet.getDataRange().getValues();
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const cells = columns.map(function (_, c) { return toText_(values[i][c]); });
    if (cells.every(function (cell) { return cell === ''; })) continue;
    if (!cells[0]) { // linha escrita à mão na folha
      cells[0] = Utilities.getUuid();
      sheet.getRange(i + 1, 1).setValue(cells[0]);
    }
    const row = {};
    columns.forEach(function (column, c) { row[column] = cells[c]; });
    if (row.apagado !== '1') rows.push(row);
  }
  return rows;
}

function toText_(value) {
  if (value === undefined || value === null) return '';
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return Utilities.formatDate(value, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  }
  return String(value);
}

/** O apóstrofo impede que um texto começado por "=" seja executado como fórmula. */
function safe_(value) {
  const text = value === undefined || value === null ? '' : String(value);
  return /^[=+'-]/.test(text) ? "'" + text : text;
}

function json_(object) {
  return ContentService.createTextOutput(JSON.stringify(object)).setMimeType(ContentService.MimeType.JSON);
}

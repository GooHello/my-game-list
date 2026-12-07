const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const xlsx = require('xlsx');
const { generateId, parseBool, parseNullableString, coverNameFor, validateGame } = require('./lib/utils');

const dataDir = path.join(__dirname, '../data');
const gamesPath = path.join(dataDir, 'games.json');
const coversDir = path.join(__dirname, '../public/covers');
const editable = ['title', 'appId', 'idSource', 'playtime', 'showPlaytime', 'playStatus', 'tags', 'isAnchor', 'orderWeight', 'reviewFile', 'pros', 'cons', 'remark'];
const args = process.argv.slice(2);
const fields = (args.find(a => a.startsWith('--fields=')) || '').slice(9).split(',').filter(Boolean);
const targetIds = args.filter(a => a.startsWith('--id=')).map(a => a.slice(5));

function readField(key, value) {
  if (key === 'appId' || key === 'idSource') return parseNullableString(value);
  if (key === 'tags') return String(value).split(/[,，]/).map(t => t.trim()).filter(Boolean);
  if (key === 'isAnchor' || key === 'showPlaytime') {
    if (!/^(true|false|0|1)$/i.test(String(value))) throw Error('无效的布尔值 ' + value);
    return /^(1|true)$/i.test(String(value));
  }
  if (key === 'orderWeight') return Number(value);
  return String(value).trim();
}

function importGames() {
  if (args.some(a => a !== '--apply' && !a.startsWith('--fields=') && !a.startsWith('--id=')) ||
      fields.some(f => !editable.includes(f)) || Boolean(fields.length) !== Boolean(targetIds.length)) {
    throw Error('覆盖已有数据需同时指定 --id=游戏ID 和 --fields=字段名。可选字段：' + editable.join(', '));
  }
  if (fields.includes('appId') !== fields.includes('idSource')) throw Error('编号和来源需要一起选择：appId,idSource');
  const original = fs.readFileSync(gamesPath, 'utf8');
  const games = JSON.parse(original);
  const byId = new Map(games.filter(Boolean).map(g => [g.id, g]));
  const byTitle = new Map(games.filter(Boolean).map(g => [generateId(g.title), g]));
  const workbook = xlsx.readFile(path.join(dataDir, 'Standard_Game_List.xlsx'));
  const rows = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
  const seen = new Set();
  let adds = 0;
  let updates = 0;
  let differences = 0;
  for (const row of rows) {
    if (!row.title || !parseBool(row.isShow, true) || row.title === '游戏名称(必填)') continue;
    const title = String(row.title).trim();
    const key = generateId(title);
    const existing = byId.get(String(row.id || key)) || byTitle.get(key);
    const id = existing?.id || key;
    if (seen.has(id)) throw Error('表内重复条目：' + title);
    seen.add(id);
    let game = existing;
    if (!game) {
      const cover = [coverNameFor(id), id + '.jpg'].find(f => fs.existsSync(path.join(coversDir, f)));
      const appId = parseNullableString(row.appId);
      game = { id, title, appId, idSource: appId ? (row.idSource || (/^(999\d{5}|900\d{6})$/.test(appId) ? 'heybox' : 'steam')) : null,
        cover: cover ? '/covers/' + cover : '', playtime: '', showPlaytime: false, playStatus: 'cleared',
        tags: [], isAnchor: false, orderWeight: 0, reviewFile: null, pros: null, cons: null, remark: null };
      games.push(game);
      adds++;
      console.log('新增', title);
    }
    let changed = false;
    for (const field of editable) {
      if (existing && field === 'title' && !row.id) continue;
      if (existing && field === 'appId' && fields.includes('appId') && targetIds.includes(id) && !row.idSource) throw Error('更新编号前请在表格补全 idSource');
      if (row[field] === undefined || row[field] === null || row[field] === '') continue;
      const next = readField(field, row[field]);
      if (JSON.stringify(next) === JSON.stringify(game[field])) continue;
      if (existing) {
        differences++;
        const selected = targetIds.includes(id) && fields.includes(field);
        console.log(selected ? '将更新' : '保留现有值', id, field, JSON.stringify(game[field]), '→ 表格', JSON.stringify(next));
        if (!selected) continue;
      }
      game[field] = next;
      changed = true;
    }
    if (existing && changed) updates++;
    const check = validateGame(game);
    if (!check.valid) throw Error(title + '：' + check.errors.join('、'));
  }
  if (targetIds.some(id => !seen.has(id) || !byId.has(id))) throw Error('指定的游戏必须在库和本次表格中同时存在');
  console.log('新增', adds, '更新', updates, '表外保留', [...byId.keys()].filter(id => !seen.has(id)).length, '现有字段差异', differences);
  if (!args.includes('--apply')) return console.log('仅预览。确认后使用相同参数并加 --apply 写入。');
  if (!adds && !updates) return console.log('没有改动。');
  const token = randomUUID();
  const backupDir = path.join(dataDir, 'backup');
  const tmp = gamesPath + '.' + token + '.tmp';
  fs.mkdirSync(backupDir, { recursive: true });
  try {
    fs.writeFileSync(tmp, JSON.stringify(games, null, 2));
    if (fs.readFileSync(gamesPath, 'utf8') !== original) throw Error('游戏库已变更，请重新预览');
    const backup = path.join(backupDir, 'games_import_' + Date.now() + '_' + token + '.json');
    fs.writeFileSync(backup, original, { flag: 'wx' });
    fs.renameSync(tmp, gamesPath);
    console.log('导入完成。恢复文件：', backup);
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}

try { importGames(); } catch (error) { console.error(error.message); process.exitCode = 1; }

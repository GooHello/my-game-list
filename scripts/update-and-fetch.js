// 只补全工作表和缺失封面；游戏库的写入统一通过 import-excel 预览并应用。
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const xlsx = require('xlsx');
const { generateId, parseBool, coverNameFor } = require('./lib/utils');
const { fetchMobileCover, saveArtwork, selectMatch, HEYBOX_ID_PATTERN } = require('./lib/mobile-fetcher');
const pinned = require('../data/cover-sources.json');

async function main() {
  const root = path.join(__dirname, '..');
  const dir = path.join(root, 'public/covers');
  const bookPath = path.join(root, 'data/Standard_Game_List.xlsx');
  const book = xlsx.readFile(bookPath);
  const sheet = book.Sheets[book.SheetNames[0]];
  const matrix = xlsx.utils.sheet_to_json(sheet, { header: 1, blankrows: true });
  const headings = matrix[0];
  const records = JSON.parse(fs.readFileSync(path.join(root, 'data/games.json'), 'utf8')).filter(Boolean);
  const byTitle = new Map(records.flatMap(g => [[g.id, g], [generateId(g.title), g]]));
  const rows = xlsx.utils.sheet_to_json(sheet);
  let changed = false;
  function setCell(row, key, value) {
    let col = headings.indexOf(key);
    if (col < 0) {
      col = headings.push(key) - 1;
      xlsx.utils.sheet_add_aoa(sheet, [[key]], { origin: { r: 0, c: col } });
    }
    xlsx.utils.sheet_add_aoa(sheet, [[value]], { origin: { r: row.__rowNum__, c: col } });
    changed = true;
  }
  for (const row of rows) {
    if (!row.title || row.title === '游戏名称(必填)' || !parseBool(row.isShow, true)) continue;
    const id = generateId(row.title);
    const existing = byTitle.get(String(row.id || id)) || byTitle.get(id);
    const appId = String(row.appId || '');
    const game = existing || { title: String(row.title), id, appId, tags: String(row.tags || '').split(/[,，]/).map(t => t.trim()),
      idSource: row.idSource || (appId ? (HEYBOX_ID_PATTERN.test(appId) ? 'heybox' : 'steam') : null) };
    const target = path.join(dir, coverNameFor(game.id));
    const hasCover = (existing?.cover && fs.existsSync(path.join(root, 'public', existing.cover))) || fs.existsSync(target);
    try {
      if (!existing && !game.appId && !game.tags.includes('Mobile')) {
        const { data } = await axios.get('https://store.steampowered.com/api/storesearch/', {
          params: { term: game.title, l: 'schinese', cc: 'cn' }, timeout: 9000,
        });
        const hit = selectMatch(game, (data.items || []).map(x => ({ id: x.id, name: x.name, image: x.tiny_image })), false);
        if (hit) {
          game.appId = String(hit.id);
          game.idSource = 'steam';
          setCell(row, 'appId', game.appId);
          setCell(row, 'idSource', 'steam');
        }
      }
      if (game.appId && game.idSource === 'steam') {
        if (!hasCover && !pinned[game.id]?.image) {
          await saveArtwork('https://cdn.akamai.steamstatic.com/steam/apps/' + game.appId + '/library_600x900.jpg', game.id, dir);
        } else if (!hasCover) await fetchMobileCover(game, dir);
        if (!row.tags) {
          const { data } = await axios.get('https://store.steampowered.com/api/appdetails', { params: { appids: game.appId, l: 'schinese' }, timeout: 9000 });
          const genres = data[game.appId]?.data?.genres || [];
          if (genres.length) setCell(row, 'tags', genres.map(x => x.description).join(', '));
        }
      } else if (!hasCover) {
        const hit = await fetchMobileCover(game, dir);
        if (!hit) console.log('待核实封面', game.title);
      }
    } catch (e) { console.warn('未获取', game.title, e.message); }
  }
  if (changed) {
    const tmp = bookPath + '.tmp.xlsx';
    xlsx.writeFile(book, tmp);
    fs.renameSync(tmp, bookPath);
  }
  console.log('补全完成。运行 npm run import-excel 预览入库差异。');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

// 修复旧迁移错误标记为 Steam 的小黑盒 ID。预览为默认行为。
const fs = require('fs');
const path = require('path');
const { HEYBOX_ID_PATTERN } = require('./lib/mobile-fetcher');
const catalog = path.join(__dirname, '../data/games.json');
const original = fs.readFileSync(catalog, 'utf8');
const games = JSON.parse(original);
let count = 0;
for (const game of games.filter(Boolean)) {
  if (game.idSource === 'steam' && HEYBOX_ID_PATTERN.test(game.appId)) {
    console.log(game.title, game.appId, 'steam → heybox');
    game.idSource = 'heybox';
    count++;
  }
}
if (count && process.argv.includes('--apply')) {
  const backup = path.join(__dirname, '../data/backup', 'games_source_' + Date.now() + '.json');
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.writeFileSync(backup, original, { flag: 'wx' });
  fs.writeFileSync(catalog, JSON.stringify(games, null, 2));
}
console.log('待修正', count, '条。使用 --apply 写入。');

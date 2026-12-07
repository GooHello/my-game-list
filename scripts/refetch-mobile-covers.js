const fs = require('fs');
const path = require('path');
const { fetchMobileCover } = require('./lib/mobile-fetcher');

const root = path.join(__dirname, '..');
const catalog = path.join(root, 'data/games.json');
async function main() {
  const targets = JSON.parse(fs.readFileSync(catalog, 'utf8')).filter(g => g && g.idSource !== 'steam');
  for (const game of targets) {
    const hit = await fetchMobileCover(game, path.join(root, 'public/covers'), console.log);
    if (!hit) { console.log('保留原图', game.title); continue; }
    const games = JSON.parse(fs.readFileSync(catalog, 'utf8'));
    const current = games.find(g => g?.id === game.id);
    if (current && current.cover !== hit.coverPath) {
      current.cover = hit.coverPath;
      fs.writeFileSync(catalog, JSON.stringify(games, null, 2));
    }
    console.log('更新原图及缩略图', game.title, hit.source);
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

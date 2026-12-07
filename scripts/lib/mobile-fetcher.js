const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const axios = require('axios');
const sharp = require('sharp');
const { coverNameFor } = require('./utils');
const knownSources = require('../../data/cover-sources.json');

const HEYBOX_ID_PATTERN = /^(999\d{5}|900\d{6})$/;
const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const client = axios.create({ timeout: 9000, maxContentLength: 12 * 1024 * 1024, headers: { 'User-Agent': 'Mozilla/5.0' } });

function selectMatch(game, candidates, requireId) {
  const names = new Set([game.title, ...(knownSources[game.id]?.aliases || [])].map(normalize).filter(Boolean));
  const matches = candidates.filter(c => c.image && names.has(normalize(c.name)) &&
    (!requireId || String(c.id) === String(game.appId)));
  return matches.length === 1 ? matches[0] : null;
}

async function heybox(game) {
  if (game.idSource !== 'heybox' || !game.appId) return null;
  const { data } = await client.get('https://api.xiaoheihe.cn/game/search/', { params: { q: game.title, os_type: 'web' } });
  const hits = (data.result?.games || []).map(x => ({ id: x.steam_appid, name: x.name, image: x.image }));
  return selectMatch(game, hits, true);
}

async function appStore(game) {
  if (!game.tags?.includes('Mobile')) return null;
  const { data } = await client.get('https://itunes.apple.com/search', {
    params: { term: game.title, country: 'cn', entity: 'software', limit: 12 },
  });
  const hits = (data.results || []).filter(x => x.primaryGenreId === 6014).map(x => ({
    id: x.trackId, name: x.trackName, image: x.artworkUrl512, page: x.trackViewUrl,
  }));
  return selectMatch(game, hits, false);
}

async function saveArtwork(imageUrl, gameId, coversDir) {
  if (new URL(imageUrl).protocol !== 'https:') throw Error('封面需要 HTTPS');
  const { data } = await client.get(imageUrl, { responseType: 'arraybuffer' });
  const img = sharp(Buffer.from(data), { limitInputPixels: 32000000 }).rotate();
  const meta = await img.metadata();
  if (!['jpg','jpeg','png','webp','avif'].includes(meta.format) || meta.width < 125 || meta.height < 60) throw Error('图片尺寸或格式不适合封面');
  const file = coverNameFor(gameId);
  const full = path.join(coversDir, file);
  const thumb = path.join(coversDir, 'thumbs', file);
  const token = '.' + randomUUID() + '.tmp';
  fs.mkdirSync(path.dirname(thumb), { recursive: true });
  try {
    const original = await img.resize({ width: 640, height: 900, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#202938' }).jpeg({ quality: 86 }).toBuffer();
    await fs.promises.writeFile(full + token, original);
    await sharp(original).resize({ width: 300, withoutEnlargement: true }).jpeg({ quality: 75 }).toFile(thumb + token);
    fs.renameSync(full + token, full);
    fs.renameSync(thumb + token, thumb);
  } finally {
    for (const temp of [full + token, thumb + token]) if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
  return '/covers/' + file;
}

async function fetchMobileCover(game, coversDir, log = () => {}) {
  const verified = knownSources[game.id];
  const sources = verified?.image && normalize(verified.title) === normalize(game.title)
    ? [['已核实图源', async () => verified]]
    : [['小黑盒', heybox], ['App Store', appStore]];
  for (const [source, find] of sources) {
    try {
      const hit = await find(game);
      if (hit) return { coverPath: await saveArtwork(hit.image, game.id, coversDir), source };
    } catch (error) { log(source + '：' + error.message); }
  }
  return null;
}

module.exports = { selectMatch, fetchMobileCover, saveArtwork, HEYBOX_ID_PATTERN };

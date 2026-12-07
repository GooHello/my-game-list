const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');
const { generateId } = require('./lib/utils');

const RAW_EXCEL_PATH = process.argv[2] || 'D:/My Game List.xlsx';
const STANDARD_EXCEL_PATH = path.join(__dirname, '../data/Standard_Game_List.xlsx');
const JSON_PATH = path.join(__dirname, '../data/games.json');

async function main() {
  console.log('🚀 开始读取原始 Excel 文件...');
  
  if (!fs.existsSync(RAW_EXCEL_PATH)) {
    console.error(`❌ 找不到原始 Excel 文件: ${RAW_EXCEL_PATH}`);
    return;
  }

  const workbook = xlsx.readFile(RAW_EXCEL_PATH);
  const gameTitles = new Set();
  
  const filterKeywords = [
    '多人在线', '射击游戏', '移动端', 'Android', 'PC端', '主机端', 'iOS',
    'FPS', 'TPS', 'RPG', 'ACT', '撤离射击', '第三人称', '英雄射击', '单机', '网游',
    '游戏名称', 'title', 'Name', '分类', '平台'
  ];

  // 遍历所有 Sheet
  for (const sheetName of workbook.SheetNames) {
    console.log(`📄 正在解析 Sheet: ${sheetName}`);
    const worksheet = workbook.Sheets[sheetName];
    // 恢复为按二维数组读取，以适配脑图结构
    const rawData = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
    
    for (let i = 0; i < rawData.length; i++) {
      const row = rawData[i];
      if (!row) continue;
      
      for (let j = 0; j < row.length; j++) {
        const cellValue = row[j];
        if (cellValue && typeof cellValue === 'string') {
          const title = cellValue.trim();
          
          if (title.length > 1 && isNaN(title)) {
            let isCategory = false;
            for (const kw of filterKeywords) {
              if (title.includes(kw) && title.length < 15) {
                isCategory = true;
                break;
              }
            }
            
            if (!isCategory) {
              gameTitles.add(title);
            }
          }
        }
      }
    }
  }

  const current = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8')).filter(Boolean);
  const byId = new Map(current.flatMap(g => [[g.id, g], [generateId(g.title), g]]));
  const standardGames = Array.from(gameTitles, title => {
    const saved = byId.get(generateId(title));
    return saved ? { ...saved, isShow: true, tags: saved.tags.join(', ') } :
      { title, isShow: true, playStatus: 'cleared', tags: '', isAnchor: false, orderWeight: 0 };
  });
  const newWorkbook = xlsx.utils.book_new();
  
  // 准备写入 Excel 的数据，包含表头和备注
  const headers = ['title', 'isShow', 'appId', 'playtime', 'showPlaytime', 'playStatus', 'tags', 'isAnchor', 'orderWeight', 'reviewFile', 'pros', 'cons', 'remark', 'id', 'idSource'];
  const comments = ['游戏名称(必填)', '是否显示(TRUE/FALSE)', 'Steam AppID(选填)', '游玩时长', '显示时长(TRUE/FALSE)', '游玩状态(cleared/completed/playing/on-hold/dropped)', '标签(逗号分隔)', '参与研发(TRUE/FALSE)', '排序权重(数字)', '拆解文档(如 sekiro.md)', '优点评价', '缺点评价', '个人备注(不展示)', '已有游戏稳定 ID', '编号来源'];
  
  const excelData = [
    headers,
    comments,
    ...standardGames.map(g => [
      g.title, g.isShow, g.appId, g.playtime, g.showPlaytime, g.playStatus,
      g.tags, g.isAnchor, g.orderWeight, g.reviewFile, g.pros, g.cons, g.remark, g.id, g.idSource
    ])
  ];

  const newWorksheet = xlsx.utils.aoa_to_sheet(excelData);
  
  newWorksheet['!cols'] = [
    { wch: 30 }, { wch: 10 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 },
    { wch: 40 }, { wch: 10 }, { wch: 12 }, { wch: 20 }, { wch: 50 }, { wch: 50 }, { wch: 30 }
  ];

  xlsx.utils.book_append_sheet(newWorkbook, newWorksheet, 'GameList');
  xlsx.writeFile(newWorkbook, STANDARD_EXCEL_PATH);
  console.log(`✅ 标准配表已生成: ${STANDARD_EXCEL_PATH}`);

  console.log('如需补全封面和标签，运行 npm run update-and-fetch；通过 npm run import-excel 预览入库。');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });

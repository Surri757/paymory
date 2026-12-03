// 最坏数据 fixture：由 tools/break-ui.cjs 注进 data.js 的 __PAYMORY_FIXTURE_ANCHOR__。
// 这段代码运行在 PM.store 的 IIFE 内、return 之前，能直接原地修改 archives / memories / months / byId。
// 只改数据，不改组件。所有值都来自真实用户可能产生的样子，不用随机字符串。
(() => {
  const scenario = window.__BREAK_SCENARIO__ || 'worst';
  const img = 'img/wangcai.jpg';
  const addArchive = (id, name, kind, days, total, count, extra) => {
    const a = Object.assign({
      id, name, kind, since: at(days, 12, 0), total, count, img, tape: '#EFA9B4',
      first: '第一次留下记录', verb: '陪着你的日子',
      quote: '日子一天一天过，<br>记忆一条一条留。', menu: [], marks: [],
    }, extra || {});
    archives.push(a);
    byId[id] = a;
    return a;
  };
  const addMem = (archive, what, amount, daysAgo, note, extra) => {
    const m = mem(archive, what, amount, at(daysAgo, 12, 0), note, extra);
    memories.push(m);
    return m;
  };

  if (scenario === 'empty') {
    archives.length = 0;
    memories.length = 0;
  } else if (scenario === 'one') {
    archives.splice(1);
    memories.splice(1);
    const a = archives[0];
    a.count = 1; a.total = 0; a.since = at(0, 10, 0); a.marks = [1];
    a.quote = '第一条记忆，<br>从今天开始。';
    const m = memories[0];
    m.amount = 0; m.when = at(0, 14, 20); m.nth = 1;
  } else if (scenario === 'huge') {
    archives.length = 0;
    memories.length = 0;
    for (let i = 0; i < 24; i++) {
      const a = addArchive('bulk' + i, i % 3 === 0 ? '第 ' + (i + 1) + ' 个长期陪伴的档案' : '档案 ' + (i + 1), i % 2 ? '物品' : '地点', 30 + i * 20, 1000 + i * 137, 10, { img: i % 4 === 0 ? 'img/does-not-exist.jpg' : img });
      months[a.id] = Array.from({ length: 12 }, (_, m) => (m + i) % 5 === 0 ? 100 + i : 0);
    }
    for (let i = 0; i < 240; i++) {
      addMem('bulk' + (i % 24), i % 5 === 0 ? '一次没有花钱但很想记住的陪伴' : '第 ' + (i + 1) + ' 条生活记录', i % 7 === 0 ? 0 : 10 + i, Math.floor(i / 20), '同一页有很多条时的真实样子。', { kind: i % 3 === 0 ? 'polaroid' : 'receipt', nth: 10 - (i % 10), photo: i % 3 === 0 ? img : undefined });
    }
  } else {
    // 名字、类型、金额、数量、照片、批注同时取真实边界
    archives[0].name = '楼下那家开到凌晨两点的兰州拉面总店';
    archives[0].kind = '食堂 · 夜宵 · 一人食';
    archives[0].total = 1234567; archives[0].count = 1; archives[0].since = at(1, 12, 0);
    archives[0].quote = '一万两千多元和无数个深夜，<br>都留在这家小店里。';
    archives[0].menu = [['不要香菜，多放牛肉，面要硬一点', 1]];
    archives[1].name = 'Starbucks Reserve® 烘焙工坊 & <b>手冲</b>';
    archives[1].img = 'img/does-not-exist.jpg';
    archives[1].total = 99999; archives[1].count = 1;
    archives[2].name = '🐱 旺财';
    archives[2].kind = '宠物 · 猫 · 领养';
    archives[3].name = 'A';
    archives[3].count = 0; archives[3].total = 0; archives[3].since = at(0, 9, 0);
    archives[4].name = 'مرحبا بالعالم';
    archives[5].name = '一个很长的英文档案名称 with-a-very-long-unbreakable-domain.example.com';
    addArchive('nomonths', '没有月份汇总的新档案', '事件', 3, 888, 2, { img: 'img/does-not-exist.jpg' });

    addMem('wangcai', 'https://example.com/a-very-long-unbreakable-url-with-a-lot-of-characters-1234567890', 128000, 0, '这是一条很长的生活批注，用来检查便签会不会把金额和日期挤出屏幕，或者把下一张便签盖住。真实用户可能会粘贴链接、写很长的一句话，或者只是今天真的有很多话想说。', { kind: 'polaroid', photo: 'img/does-not-exist.jpg', nth: 1 });
    addMem('laowang', 'Supercalifragilisticexpialidocious', 0, 0, '', { kind: 'receipt' });
    addMem('music', '今天没有花钱，但想记住这一刻', 0, 0, 'مرحبا بالعالم', { kind: 'line' });
    addMem('ta', '一份没有照片的记忆', 9999999, 1, '金额很大、照片缺失、名字很长，同时出现。', { kind: 'receipt', nth: 1 });
    for (let i = 0; i < 20; i++) {
      addMem('milk', '今天第 ' + (i + 1) + ' 杯奶茶', i % 4 === 0 ? 0 : 16, 0, i % 2 ? '同一张便签里有很多条时的样子。' : '', { kind: 'receipt', nth: 96 + i });
    }
  }

  window.__fixture = { scenario, archives: archives.length, memories: memories.length };
})();

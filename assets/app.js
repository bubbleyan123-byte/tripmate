/**
 * TripMate · 假数据原型（阶段 A）
 * 解析靠关键词匹配 + 规则库生成清单，不调用任何模型。
 * 对应说明书 §7.3 规则库、§7.4 AI 接入分期、§9 文案与状态
 */
(function () {
  'use strict';

  var RULES = window.TM_RULES;
  var STORE_KEY = 'tripmate.trips.v1';

  var CITIES = ['南京', '北京', '上海', '杭州', '广州', '深圳', '成都', '西安', '重庆', '武汉',
    '青岛', '厦门', '三亚', '长沙', '苏州', '天津', '大连', '昆明', '丽江', '哈尔滨',
    '郑州', '合肥', '福州', '南昌', '济南', '太原', '兰州', '贵阳', '南宁', '桂林',
    '海口', '张家界', '黄山', '泰山', '香山', '华山'];

  var SCENE_WORDS = [
    ['grad', ['毕业旅行', '毕业游', '毕业旅游']],
    ['exam', ['复试', '面试', '考试', '笔试', '考研', '考公', '招聘', '宣讲']],
    ['concert', ['演唱会', '音乐节', 'livehouse', '球赛', '比赛', '话剧']],
    ['beach', ['海边', '海岛', '沙滩', '潜水', '冲浪', '看海']],
    ['hike', ['爬山', '登山', '徒步', '露营', '越野', '穿越', '爬']],
    ['home', ['回家', '返乡', '探亲', '过年', '回老家']]
  ];

  var CN_NUM = { '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };

  // 常见条目的推荐理由；匹配不到就按时间点给一句
  var REASONS = {
    '身份证': '进站、住宿都要核验，过期就麻烦',
    '学生证': '景区学生票要查，能省一半',
    '现金': '山里和小店常常只收现金',
    '宿舍钥匙': '回来晚了进不了门',
    '充电宝': '导航拍照都吃电，路上没处充',
    '手机充电器': '酒店不保证有备用充电头',
    '数据线': '线坏了比没电更麻烦',
    '拖鞋': '酒店拖鞋太薄，洗澡不方便',
    '洗漱包': '民宿和青旅多半不提供牙具',
    '防晒霜': '海边紫外线强，晒伤影响后面行程',
    '晕车药': '要提前吃，上车再吃就晚了',
    '折叠伞': '天气说变就变，临时买很贵',
    '保暖内搭': '早晚温差大，山里更明显',
    '泳衣': '到了再买既贵又不一定合身',
    '相机': '手机拍不出你想要的质感',
    '电脑': '作业和资料还得改，别中断',
    '换洗衣物': '按天数带，少一件就得手洗',
    '内衣袜子': '按天数带，潮湿天更难干'
  };

  var STAGE_REASON = {
    d7: '提前一周办，出问题还有补救时间',
    d3: '提前三天处理，不挤在最后一晚',
    d1: '前一天备好，第二天不慌',
    day: '装包时最后确认一次',
    ontrip: '路上和当地会用到',
    back: '返程要带走，别落下'
  };

  function reasonFor(item) {
    if (item.reason) return item.reason;
    var key = titleKey(item.title);
    var keys = Object.keys(REASONS);
    for (var i = 0; i < keys.length; i++) {
      if (key.indexOf(keys[i]) > -1) return REASONS[keys[i]];
    }
    return STAGE_REASON[item.stage] || '';
  }

  // 个性化需求的分组快捷选项，选中后会拼进 note 参与关键词匹配
  var CHIP_GROUPS = {
    'chips-goal': ['拍照打卡', '吃当地美食', '看展逛馆', '见朋友', '面试实习', '纯放空'],
    'chips-pref': ['轻装上阵', '想省钱', '怕晒', '怕冷', '容易晕车', '少走路'],
    'chips-need': ['带电脑', '带相机', '有处方药', '生理期', '戴隐形眼镜']
  };

  var ui = {
    trip: null,
    draft: null,
    showDone: false,
    fillKey: null,
    editing: null,
    editingItem: null,
    aiTripId: null,
    aiBusy: false,
    aiScroll: false,
    aiStatus: '',
    chat: []
  };

  var IMP_LABEL = { must: '必需', rec: '推荐', opt: '按需' };
  var PAGES = {
    home: '出行概览',
    trips: '我的行程',
    trip: '智能准备清单',
    ai: 'AI 行程助手',
    input: '新建行程',
    confirm: '确认行程'
  };

  // 旧数据只有 must / maybe，统一成三档
  function impOf(item) {
    if (item.imp === 'must' || item.imp === 'rec' || item.imp === 'opt') return item.imp;
    return 'rec';
  }

  // 统一 AI 服务：请求只带 JSON 头，密钥由服务端统一配置
  function aiHeaders() {
    return { 'Content-Type': 'application/json' };
  }

  // ---------- 工具 ----------
  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function num(s) {
    if (!s) return null;
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    var n = CN_NUM[s];
    return n == null ? null : n;
  }

  function addDays(d, n) {
    var x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    return x;
  }

  function ymd(d) {
    if (!d) return '';
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return m + '月' + day + '日';
  }

  function daysUntil(d) {
    if (!d) return null;
    var a = new Date();
    a.setHours(0, 0, 0, 0);
    var b = new Date(d.getTime());
    b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 86400000);
  }

  // ---------- 解析 ----------
  function parseDate(text) {
    var now = new Date();
    now.setHours(0, 0, 0, 0);

    if (/大后天/.test(text)) return addDays(now, 3);
    if (/后天/.test(text)) return addDays(now, 2);
    if (/明天|明日/.test(text)) return addDays(now, 1);
    if (/今天|今日/.test(text)) return now;

    var w = text.match(/周([一二三四五六日天])/);
    if (w) {
      var map = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 0, '天': 0 };
      var target = map[w[1]];
      var diff = (target - now.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      return addDays(now, diff);
    }

    var md = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/);
    if (md) {
      var d = new Date(now.getFullYear(), parseInt(md[1], 10) - 1, parseInt(md[2], 10));
      if (d < now) d = new Date(now.getFullYear() + 1, parseInt(md[1], 10) - 1, parseInt(md[2], 10));
      return d;
    }
    return null;
  }

  function parseDest(text) {
    for (var i = 0; i < CITIES.length; i++) {
      if (text.indexOf(CITIES[i]) > -1) return CITIES[i];
    }
    var m = text.match(/去([\u4e00-\u9fa5]{2,4})/);
    if (m) {
      var bad = ['学校', '机场', '车站', '火车站', '玩', '爬山', '那边', '外地', '哪里'];
      if (bad.indexOf(m[1]) === -1 && m[1].length <= 4) return m[1];
    }
    return null;
  }

  function parseScene(text) {
    for (var i = 0; i < SCENE_WORDS.length; i++) {
      var words = SCENE_WORDS[i][1];
      for (var j = 0; j < words.length; j++) {
        if (text.indexOf(words[j]) > -1) return SCENE_WORDS[i][0];
      }
    }
    if (/回(家|老家)/.test(text)) return 'home';
    return 'weekend';
  }

  function matchScene(text) {
    if (!text) return null;
    var keys = Object.keys(RULES.scenes);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] === 'custom') continue;
      if (text.indexOf(RULES.scenes[keys[i]].name) > -1) return keys[i];
    }
    for (var j = 0; j < SCENE_WORDS.length; j++) {
      var words = SCENE_WORDS[j][1];
      for (var w = 0; w < words.length; w++) {
        if (text.indexOf(words[w]) > -1) return SCENE_WORDS[j][0];
      }
    }
    return null;
  }

  function parse(text) {
    var trip = {
      raw: text,
      dest: parseDest(text),
      depart: parseDate(text),
      days: null,
      nights: null,
      transport: [],
      people: 1,
      sceneKey: parseScene(text)
    };

    var n = text.match(/([\d一二三四五六七八九十两]+)\s*晚/);
    if (n) trip.nights = num(n[1]);

    var d = text.match(/([\d一二三四五六七八九十两]+)\s*天/);
    if (d) trip.days = num(d[1]);

    if (/当天(来回|往返)|一日游/.test(text)) { trip.days = 1; trip.nights = 0; }
    if (trip.days && !trip.nights) trip.nights = Math.max(0, trip.days - 1);
    if (trip.nights && !trip.days) trip.days = trip.nights + 1;

    if (/飞机|机票|航班/.test(text)) trip.transport.push('飞机');
    if (/高铁|动车/.test(text)) trip.transport.push('高铁');
    if (/火车|卧铺/.test(text)) trip.transport.push('火车');
    if (/自驾/.test(text)) trip.transport.push('自驾');
    if (/地铁|公交|大巴/.test(text)) trip.transport.push('公共交通');

    var g = text.match(/([\d一二三四五六七八九十两]+)\s*个?\s*(同学|朋友|室友)/);
    if (g) trip.people = (num(g[1]) || 1) + 1;
    else if (/和(同学|朋友|室友|闺蜜|男朋友|女朋友)/.test(text)) trip.people = 2;

    return trip;
  }

  // ---------- 生成清单 ----------
  function titleKey(t) {
    return t.replace(/[（(].*?[)）]/g, '').replace(/[\s，,、。]/g, '');
  }

  function liveItems(trip) {
    return trip.items.filter(function (i) { return !i.deleted; });
  }

  function deletedItems(trip) {
    return trip.items.filter(function (i) { return i.deleted; });
  }

  // 进度只算「必需」，推荐 / 按需不计入分母
  function progressOf(trip) {
    var live = liveItems(trip);
    var must = live.filter(function (i) { return impOf(i) === 'must'; });
    var done = must.filter(function (i) { return i.done; }).length;
    return {
      done: done,
      total: must.length,
      pct: must.length ? Math.round((done / must.length) * 100) : 0
    };
  }

  function countImp(trip, imp, onlyLeft) {
    return liveItems(trip).filter(function (i) {
      return impOf(i) === imp && (!onlyLeft || !i.done);
    }).length;
  }

  function buildItems(trip) {
    var pool = [];
    RULES.base.forEach(function (i) { pool.push(i); });
    RULES.scenes[trip.sceneKey].items.forEach(function (i) { pool.push(i); });
    RULES.conditions.forEach(function (c) {
      if (c.test(trip)) c.items.forEach(function (i) { pool.push(i); });
    });

    // 备注与自定义场景一起参与关键词匹配
    var note = (trip.note || '') + ' ' + (trip.sceneName || '');
    if (note) {
      RULES.keywords.forEach(function (k) {
        for (var w = 0; w < k.words.length; w++) {
          if (note.indexOf(k.words[w]) > -1) {
            k.items.forEach(function (i) { pool.push(i); });
            break;
          }
        }
      });
    }

    // 去重：标题去掉括号与标点后比较，避免"充电宝"出现两条
    var seen = {};
    var uniq = [];
    pool.forEach(function (i) {
      var k = titleKey(i.title);
      if (seen[k]) return;
      seen[k] = true;
      uniq.push(i);
    });

    var must = uniq.filter(function (i) { return i.imp === 'must'; });
    var maybe = uniq.filter(function (i) { return i.imp === 'maybe'; });
    var max = RULES.scenes[trip.sceneKey].range[1];
    var room = Math.max(0, max - must.length);

    // 必带全留，看情况填到区间上限即停，不凑数
    return must.concat(maybe.slice(0, room)).map(function (i, idx) {
      var imp = i.imp === 'must' ? 'must' : 'rec';
      return {
        id: 'i' + idx,
        cat: i.cat,
        title: i.title,
        stage: i.stage,
        imp: imp,
        baseImp: imp,
        done: false,
        source: 'rule'
      };
    });
  }

  // ---------- 存储 ----------
  function load() {
    var trips = [];
    try {
      var raw = localStorage.getItem(STORE_KEY);
      trips = raw ? JSON.parse(raw) : [];
    } catch (e) { trips = []; }
    if (!Array.isArray(trips)) trips = [];

    // 兼容阶段一的数据：maybe → rec，缺字段补齐
    trips.forEach(function (t) {
      if (!Array.isArray(t.items)) t.items = [];
      t.items.forEach(function (i) {
        i.imp = impOf(i);
        if (!i.baseImp) i.baseImp = i.imp;
      });
    });
    return trips;
  }

  function save(trips) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(trips)); } catch (e) {}
  }

  function upsert(trip) {
    var trips = load();
    var idx = -1;
    for (var i = 0; i < trips.length; i++) if (trips[i].id === trip.id) idx = i;
    if (idx > -1) trips[idx] = trip; else trips.unshift(trip);
    save(trips);
  }

  // ---------- 视图 ----------
  function show(name) {
    ['home', 'trips', 'trip', 'ai', 'input', 'confirm'].forEach(function (v) {
      var node = $('view-' + v);
      if (node) node.classList.toggle('is-active', v === name);
    });
    setNav(name);
    if (name === 'home') renderHome();
    window.scrollTo(0, 0);
  }

  // 侧栏 / 底部导航高亮
  function setNav(name) {
    var key = (name === 'input' || name === 'confirm') ? 'new' : name;
    Array.prototype.forEach.call(document.querySelectorAll('.nav-item, .tab'), function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-page') === key);
    });
    var title = $('topbar-title');
    if (title) title.textContent = PAGES[name] || 'TripMate';
  }

  function navTo(page) {
    if (page === 'new') { openNew(); return; }
    if (page === 'input') { openNew(); return; }
    if (page === 'trip') {
      if (ui.trip) {
        ui.showDone = false;
        renderTrip();
        show('trip');
        return;
      }
      var active = load().filter(function (t) { return t.status !== 'archived'; });
      if (active.length) { openTrip(active[0]); return; }
      renderTrips();
      show('trips');
      toast('还没有行程，先建一个');
      return;
    }
    if (page === 'trips') { renderTrips(); show('trips'); return; }
    if (page === 'ai') { renderAi(); show('ai'); return; }
    show(page);
  }

  function openTrip(trip) {
    ui.trip = trip;
    ui.showDone = false;
    ui.editingItem = null;
    renderTrip();
    show('trip');
  }

  function openNew() {
    finishEditing();
    var form = $('plan-form');
    form.reset();
    $('f-days').value = 3;
    $('f-people').value = 1;
    $('f-lodging').value = 'hotel';
    $('f-lodging-note').value = '';
    syncLodgingNote(false);
    $('f-dest').value = '';
    $('f-date').value = '';
    $('f-scene').value = '';
    $('f-note').value = '';
    Object.keys(CHIP_GROUPS).forEach(function (id) {
      Array.prototype.forEach.call($(id).querySelectorAll('.sample'), function (b) {
        b.classList.remove('on');
      });
    });
    setChips('f-transport', []);
    setChips('f-weather', []);
    ui.draft = null;
    closeFill();
    show('input');
    $('f-dest').focus();
  }

  function renderForm() {
    var tags = $('f-scene-tags');
    tags.innerHTML = '';
    Object.keys(RULES.scenes).forEach(function (k) {
      if (k === 'custom') return;
      var name = RULES.scenes[k].name;
      var b = el('button', 'sample', name);
      b.type = 'button';
      b.addEventListener('click', function () {
        $('f-scene').value = name;
        $('f-scene').focus();
      });
      tags.appendChild(b);
    });

    Object.keys(CHIP_GROUPS).forEach(function (id) {
      var box = $(id);
      box.innerHTML = '';
      CHIP_GROUPS[id].forEach(function (label) {
        var c = el('button', 'sample', label);
        c.type = 'button';
        c.addEventListener('click', function () {
          c.classList.toggle('on');
        });
        box.appendChild(c);
      });
    });

    var catSel = $('f-new-cat');
    catSel.innerHTML = '';
    RULES.categories.forEach(function (c) {
      var o = el('option', null, c);
      o.value = c;
      catSel.appendChild(o);
    });
    catSel.value = '行程事务';

    var box = $('f-transport');
    box.innerHTML = '';
    ['飞机', '高铁', '火车', '自驾'].forEach(function (v) {
      var b = el('button', 'sample', v);
      b.type = 'button';
      b.addEventListener('click', function () { b.classList.toggle('on'); });
      box.appendChild(b);
    });

    var wx = $('f-weather');
    wx.innerHTML = '';
    ['晴', '雨', '高温', '低温'].forEach(function (v) {
      var b = el('button', 'sample', v);
      b.type = 'button';
      b.addEventListener('click', function () { b.classList.toggle('on'); });
      wx.appendChild(b);
    });
  }

  function onSubmit(e) {
    e.preventDefault();
    var dest = $('f-dest').value.trim();
    if (!dest) { $('f-dest').focus(); return; }

    var dateVal = $('f-date').value;
    var days = parseInt($('f-days').value, 10) || 1;
    var peopleRaw = parseInt($('f-people').value, 10);
    var people = isNaN(peopleRaw) ? 1 : Math.max(0, Math.min(20, peopleRaw));
    var transport = [];
    Array.prototype.forEach.call($('f-transport').querySelectorAll('.sample.on'), function (b) {
      transport.push(b.textContent);
    });

    var weather = [];
    Array.prototype.forEach.call($('f-weather').querySelectorAll('.sample.on'), function (b) {
      weather.push(b.textContent);
    });

    var lodging = $('f-lodging').value;
    var lodgingNote = $('f-lodging-note').value.trim();
    if (lodging === 'custom' && !lodgingNote) {
      $('f-lodging-note').focus();
      return;
    }

    var sceneText = $('f-scene').value.trim();
    var matched = matchScene(sceneText);
    var sceneKey = matched || (sceneText ? 'custom' : 'weekend');

    var chips = selectedChips();
    var free = $('f-note').value.trim();
    var note = chips.concat(free ? [free] : []).join(' ');

    var draft = {
      raw: dest,
      dest: dest,
      depart: dateVal ? new Date(dateVal + 'T00:00:00') : null,
      days: days,
      nights: lodging === 'none' ? 0 : Math.max(0, days - 1),
      transport: transport,
      people: people,
      sceneKey: sceneKey,
      sceneName: sceneKey === 'custom' ? sceneText : '',
      lodging: lodging,
      lodgingNote: lodging === 'custom' ? lodgingNote : '',
      weather: weather,
      note: note
    };

    if (ui.editing) updateTrip(ui.editing, draft);
    else createTrip(draft);
  }

  function onParse() {
    var text = $('raw').value.trim();
    if (!text) return;
    closeFill();
    ui.draft = parse(text);
    renderConfirm();
    show('confirm');
  }

  function renderConfirm() {
    var t = ui.draft;
    var box = $('confirm-chips');
    box.innerHTML = '';

    var fields = [
      { key: 'dest', label: t.dest },
      { key: 'date', label: t.depart ? ymd(t.depart) : '出发日期' },
      { key: 'days', label: t.days ? t.days + ' 天' + (t.nights ? ' ' + t.nights + ' 晚' : '') : '天数' },
      { key: 'transport', label: (t.transport || []).join(' / ') },
      { key: 'people', label: (t.people == null ? 1 : t.people) + ' 人' },
      { key: 'scene', label: RULES.scenes[t.sceneKey].name }
    ];

    fields.forEach(function (f) {
      var uncertain = (f.key === 'dest' && !t.dest) ||
        (f.key === 'date' && !t.depart) ||
        (f.key === 'days' && !t.days) ||
        (f.key === 'transport' && !(t.transport || []).length);
      var label = f.label;
      if (f.key === 'dest' && !t.dest) label = '目的地';
      if (f.key === 'days' && !t.days) label = '天数';
      if (f.key === 'transport' && !(t.transport || []).length) label = '交通方式';
      if (f.key === 'date' && !t.depart) label = '出发日期';

      var c = el('button', 'chip' + (uncertain ? ' uncertain' : ''), label);
      c.type = 'button';
      if (!uncertain) {
        var x = el('span', 'x', '×');
        c.appendChild(x);
        c.addEventListener('click', function () { dropField(f.key); });
      } else {
        c.addEventListener('click', function () { openFill(f.key); });
      }
      box.appendChild(c);
    });
  }

  function dropField(key) {
    var t = ui.draft;
    if (key === 'dest') t.dest = null;
    if (key === 'date') t.depart = null;
    if (key === 'days') { t.days = null; t.nights = null; }
    if (key === 'transport') t.transport = [];
    if (key === 'people') t.people = 1;
    if (key === 'scene') t.sceneKey = 'weekend';
    renderConfirm();
  }

  // ---------- 行内补填 ----------
  var FIELD_LABEL = { dest: '目的地', date: '出发日期', days: '天数', transport: '交通方式' };

  function openFill(key) {
    ui.fillKey = key;
    var input = $('fill-input');
    var opts = $('fill-options');
    opts.innerHTML = '';
    $('fill-title').textContent = '补上' + FIELD_LABEL[key];
    $('fill-err').textContent = '';
    input.value = '';
    input.hidden = false;

    if (key === 'dest') {
      input.type = 'text';
      input.placeholder = '例：南京';
    } else if (key === 'date') {
      input.type = 'text';
      input.placeholder = '明天 / 下周三 / 12月20日';
    } else if (key === 'days') {
      input.type = 'number';
      input.min = '1';
      input.placeholder = '去几天，例：3';
    } else if (key === 'transport') {
      input.hidden = true;
      ['飞机', '高铁', '火车', '自驾'].forEach(function (v) {
        var b = el('button', 'sample', v);
        b.type = 'button';
        b.addEventListener('click', function () {
          ui.draft.transport = [v];
          closeFill();
          renderConfirm();
        });
        opts.appendChild(b);
      });
    }

    $('fill-panel').hidden = false;
    if (!input.hidden) {
      setTimeout(function () { input.focus(); }, 40);
    }
    if ($('fill-panel').scrollIntoView) {
      $('fill-panel').scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function closeFill() {
    ui.fillKey = null;
    $('fill-panel').hidden = true;
    $('fill-options').innerHTML = '';
    $('fill-err').textContent = '';
  }

  function applyFill() {
    var key = ui.fillKey;
    if (!key) { closeFill(); return; }
    var v = $('fill-input').value.trim();
    var t = ui.draft;
    var err = $('fill-err');

    if (!v) { err.textContent = '还没填内容'; return; }

    if (key === 'dest') {
      t.dest = v;
    } else if (key === 'date') {
      var d = parseDate(v);
      if (!d) { err.textContent = '没听懂这个日期，试试「明天」「下周三」「12月20日」'; return; }
      t.depart = d;
    } else if (key === 'days') {
      var n = num(v) || parseInt(v, 10);
      if (!n || n < 1 || n > 60) { err.textContent = '填个 1–60 之间的天数'; return; }
      t.days = n;
      t.nights = Math.max(0, n - 1);
    }

    closeFill();
    renderConfirm();
  }

  function mergeItems(fresh, existing) {
    if (!existing) return fresh;
    var oldByKey = {};
    existing.items.forEach(function (i) { oldByKey[titleKey(i.title)] = i; });
    var used = {};

    fresh.forEach(function (i) {
      var k = titleKey(i.title);
      var old = oldByKey[k];
      if (!old) return;
      used[k] = true;
      i.done = !!old.done;
      if (old.deleted) i.deleted = true;
      // 用户手动调过档位的，改行程后保持
      i.imp = impOf(old);
      if (old.baseImp) i.baseImp = old.baseImp;
      if (old.reason) i.reason = old.reason;
    });

    // AI 补的和用户自己加的条目，规则里没有也保留
    existing.items.forEach(function (i) {
      var k = titleKey(i.title);
      if (used[k]) return;
      if (i.source === 'ai' || i.source === 'user') {
        fresh.push(i);
        used[k] = true;
      }
    });

    return fresh;
  }

  function makeTrip(t, existing) {
    return {
      id: existing ? existing.id : 't' + Date.now().toString(36),
      raw: t.raw || '',
      dest: t.dest,
      departISO: t.depart ? t.depart.toISOString() : null,
      days: t.days,
      nights: t.nights,
      transport: t.transport || [],
      people: t.people,
      sceneKey: t.sceneKey,
      sceneName: t.sceneName || '',
      lodging: t.lodging || 'hotel',
      lodgingNote: t.lodgingNote || '',
      weather: t.weather || [],
      note: t.note || '',
      createdAt: existing ? existing.createdAt : Date.now(),
      status: 'active',
      finishShown: existing ? existing.finishShown : false,
      skipMaybe: false,
      items: mergeItems(buildItems(t), existing)
    };
  }

  function finishEditing() {
    ui.editing = null;
    $('btn-submit').textContent = '生成清单';
    if ($('form-title')) $('form-title').textContent = '新建行程';
    if ($('form-sub')) $('form-sub').textContent = '填得越具体，清单越准。带 * 的必填。';
  }

  function createTrip(t) {
    var trip = makeTrip(t, null);
    upsert(trip);
    ui.trip = trip;
    ui.showDone = false;
    finishEditing();
    renderTrip();
    show('trip');
    tryAi(trip, 'fill');
  }

  function updateTrip(existing, t) {
    var trip = makeTrip(t, existing);
    upsert(trip);
    ui.trip = trip;
    ui.showDone = false;
    finishEditing();
    renderTrip();
    show('trip');
    tryAi(trip, 'update');
  }

  function syncLodgingNote(focus) {
    var input = $('f-lodging-note');
    if (!input) return;
    var custom = $('f-lodging').value === 'custom';
    input.hidden = !custom;
    if (custom && focus) input.focus();
  }

  function openEdit() {
    var trip = ui.trip;
    $('f-dest').value = trip.dest || '';
    $('f-date').value = trip.departISO ? trip.departISO.slice(0, 10) : '';
    $('f-days').value = trip.days || 1;
    $('f-people').value = trip.people == null ? 1 : trip.people;
    $('f-scene').value = sceneLabel(trip);
    $('f-lodging').value = trip.lodging || 'hotel';
    $('f-lodging-note').value = trip.lodgingNote || '';
    syncLodgingNote(false);
    $('f-note').value = applyChips(trip.note);
    setChips('f-transport', trip.transport || []);
    setChips('f-weather', trip.weather || []);

    ui.editing = trip;
    ui.editingItem = null;
    $('btn-submit').textContent = '保存修改';
    if ($('form-title')) $('form-title').textContent = '编辑行程';
    if ($('form-sub')) $('form-sub').textContent = '只改需要变的部分，已勾选的进度会保留。';
    show('input');
    if ($('topbar-title')) $('topbar-title').textContent = '编辑行程';
  }

  function setChips(id, values) {
    Array.prototype.forEach.call($(id).querySelectorAll('.sample'), function (b) {
      b.classList.toggle('on', values.indexOf(b.textContent) > -1);
    });
  }

  function selectedChips() {
    var out = [];
    Object.keys(CHIP_GROUPS).forEach(function (id) {
      Array.prototype.forEach.call($(id).querySelectorAll('.sample.on'), function (b) {
        out.push(b.textContent);
      });
    });
    return out;
  }

  // 回填时把已选项从自由文本里剥出来，避免重复
  function applyChips(note) {
    var text = note || '';
    Object.keys(CHIP_GROUPS).forEach(function (id) {
      Array.prototype.forEach.call($(id).querySelectorAll('.sample'), function (b) {
        var label = b.textContent;
        if (text.indexOf(label) > -1) {
          b.classList.add('on');
          text = text.replace(label, '');
        } else {
          b.classList.remove('on');
        }
      });
    });
    return text.replace(/\s+/g, ' ').trim();
  }

  function onBuild() {
    createTrip(ui.draft);
  }

  // ---------- AI 接入 ----------
  function tripPayload(trip) {
    return {
      trip: {
        dest: trip.dest,
        days: trip.days,
        nights: trip.nights,
        transport: trip.transport,
        people: trip.people,
        scene: sceneLabel(trip),
        lodging: trip.lodging,
        lodgingNote: trip.lodgingNote || '',
        weather: trip.weather,
        note: trip.note
      },
      existing: liveItems(trip).map(function (i) { return i.title; })
    };
  }

  function readAiJson(r) {
    return r.json().catch(function () { return {}; }).then(function (data) {
      if (r.ok) return data;
      var err = new Error('ai_failed');
      if (data.error === 'ai_unavailable' || data.error === 'ai_disabled') err.code = 'ai_unavailable';
      else if (data.error === 'timeout') err.code = 'timeout';
      else if (r.status === 402) err.code = 'no_balance';
      else if (r.status === 429) err.code = 'busy';
      else err.code = 'fail';
      throw err;
    });
  }

  function aiFail(e) {
    if (e && e.code === 'ai_unavailable') toast('AI 服务暂不可用，先用基础清单');
    else if (e && e.code === 'timeout') toast('AI 响应超时，稍后再试');
    else if (e && e.code === 'no_balance') toast('AI 服务额度不足，先用基础清单');
    else if (e && e.code === 'busy') toast('AI 正在处理其他请求，稍后再试');
    else toast('AI 没连上，先用基础清单');
  }

  function tryAi(trip, mode) {
    if (!$('f-ai').checked) return;
    toast('AI 正在看一眼你的行程…', 1600);

    var body = tripPayload(trip);
    body.mode = mode;

    fetch('/api/generate', {
      method: 'POST',
      headers: aiHeaders(),
      body: JSON.stringify(body)
    }).then(readAiJson).then(function (data) {
      var added = mergeAi(trip, data.items || []);
      if (!added.length) {
        toast('AI 没发现要补的，清单就这些');
        return;
      }
      upsert(trip);
      if (ui.trip && ui.trip.id === trip.id) renderTrip();
      var names = added.slice(0, 3).join('、');
      toast('AI 补了 ' + added.length + ' 条：' + names + (added.length > 3 ? ' 等' : ''), 3800);
    }).catch(aiFail);
  }

  function mergeAi(trip, items) {
    var have = {};
    trip.items.forEach(function (i) { have[titleKey(i.title)] = true; });

    var added = [];
    items.forEach(function (it) {
      if (!it || !it.title) return;
      // 清单总量封顶，防止多次改行程后无限膨胀
      if (trip.items.length >= 36) return;
      var k = titleKey(it.title);
      if (have[k]) return;
      have[k] = true;
      trip.items.push({
        id: 'a' + added.length + Date.now().toString(36),
        cat: RULES.categories.indexOf(it.cat) > -1 ? it.cat : '行程事务',
        title: String(it.title).slice(0, 40),
        stage: RULES.stages[it.stage] ? it.stage : 'd1',
        imp: it.imp === 'must' ? 'must' : 'rec',
        baseImp: it.imp === 'must' ? 'must' : 'rec',
        reason: it.reason || '',
        done: false,
        source: 'ai'
      });
      added.push(it.title);
    });
    return added;
  }

  var toastTimer = null;
  function toast(msg, ms) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 2400);
  }

  function tripDate(trip) {
    return trip.departISO ? new Date(trip.departISO) : null;
  }

  function metaText(trip) {
    var parts = [];
    var d = tripDate(trip);
    var left = daysUntil(d);

    if (d) {
      parts.push((d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日出发');
    }

    if (left != null) {
      if (left === 0) parts.push('今天出发');
      else if (left > 0) parts.push('还有 ' + left + ' 天');
      else parts.push('已出发');
    } else {
      parts.push('日期待确认');
    }
    if (trip.days) parts.push(trip.days + ' 天');
    if (trip.people != null && trip.people !== 1) parts.push(trip.people + ' 人');
    return parts.join(' · ');
  }

  function displayDest(trip) {
    if (trip.dest) return trip.dest;
    return trip.sceneKey === 'home' ? '回家' : '这次出行';
  }

  function sceneLabel(trip) {
    if (trip.sceneKey === 'custom' && trip.sceneName) return trip.sceneName;
    return RULES.scenes[trip.sceneKey].name;
  }

  function updateProgress() {
    var trip = ui.trip;
    var p = progressOf(trip);
    $('prog-num').textContent = p.done + '/' + p.total;
    $('prog-fill').style.width = p.pct + '%';

    var rec = countImp(trip, 'rec');
    var opt = countImp(trip, 'opt');
    var recLeft = countImp(trip, 'rec', true);
    var parts = [];
    if (recLeft) parts.push('还有 ' + recLeft + ' 项推荐没勾');
    else if (rec) parts.push('推荐项都勾完了');
    if (opt) parts.push('按需 ' + opt + ' 项');
    if (!p.total) parts.push('还没有必需项');
    parts.push('只有必需项计入进度');
    $('prog-sub').textContent = parts.join(' · ');
  }

  function checkFinish() {
    var trip = ui.trip;
    var must = liveItems(trip).filter(function (i) { return impOf(i) === 'must'; });
    var allDone = must.length > 0 && must.every(function (i) { return i.done; });
    if (!allDone || trip.finishShown) return;

    // 必带划完但还有推荐没处理时，不宣布可以出发
    var recLeft = countImp(trip, 'rec', true);
    if (recLeft > 0 && !trip.skipMaybe) return;

    trip.finishShown = true;
    upsert(trip);
    showFinish();
  }

  function renderHintBar(mustAllDone, recLeft) {
    var bar = $('hint-bar');
    if (!mustAllDone || recLeft <= 0 || ui.trip.skipMaybe || ui.trip.finishShown) {
      bar.hidden = true;
      return;
    }

    bar.innerHTML = '';
    bar.appendChild(el('div', 'hint-text',
      '必需项都勾完了，但还有 ' + recLeft + ' 项「推荐」。里面可能也有这次必须带的。'));

    var actions = el('div', 'hint-actions');

    var all = el('button', 'hint-btn', '推荐项都转为必需');
    all.type = 'button';
    all.addEventListener('click', function () {
      liveItems(ui.trip).forEach(function (i) {
        if (impOf(i) === 'rec') i.imp = 'must';
      });
      upsert(ui.trip);
      renderTrip();
    });

    var go = el('button', 'hint-btn ghost', '就这样出发');
    go.type = 'button';
    go.addEventListener('click', function () {
      ui.trip.skipMaybe = true;
      upsert(ui.trip);
      renderTrip();
      checkFinish();
    });

    actions.appendChild(all);
    actions.appendChild(go);
    bar.appendChild(actions);
    bar.hidden = false;
  }

  function renderTrip() {
    var trip = ui.trip;
    $('trip-title').textContent = displayDest(trip) + ' · ' + sceneLabel(trip);
    $('trip-meta').textContent = metaText(trip);

    updateProgress();

    var noteEl = $('trip-note');
    if (trip.note) {
      noteEl.textContent = trip.note;
      noteEl.hidden = false;
    } else {
      noteEl.hidden = true;
    }

    var mustAll = liveItems(trip).filter(function (i) { return impOf(i) === 'must'; });
    var doneAll = mustAll.filter(function (i) { return i.done; }).length;
    var recLeft = countImp(trip, 'rec', true);
    renderHintBar(mustAll.length > 0 && doneAll === mustAll.length, recLeft);

    var groups = $('groups');
    groups.innerHTML = '';
    var doneTotal = 0;

    RULES.categories.forEach(function (cat) {
      var all = liveItems(trip).filter(function (i) { return i.cat === cat; });
      if (!all.length) return;

      var doneInCat = all.filter(function (i) { return i.done; });
      doneTotal += doneInCat.length;

      var visible = all.filter(function (i) { return ui.showDone ? true : !i.done; });
      if (!visible.length) return;

      var title = el('div', 'group-title');
      title.textContent = cat + (doneInCat.length ? ' · ' + doneInCat.length + '/' + all.length : '');
      groups.appendChild(title);

      var list = el('div', 'list');
      visible.forEach(function (item) {
        list.appendChild(renderItem(item));
      });
      groups.appendChild(list);
    });

    if (doneTotal > 0) {
      var fold = el('button', 'fold');
      fold.type = 'button';
      fold.textContent = ui.showDone ? '收起已完成的 ' + doneTotal + ' 项' : '已收起 ' + doneTotal + ' 项已完成';
      fold.addEventListener('click', function () {
        ui.showDone = !ui.showDone;
        renderTrip();
      });
      groups.appendChild(fold);
    }

    var gone = deletedItems(trip).length;
    if (gone > 0) {
      var undo = el('button', 'fold', '已删除 ' + gone + ' 项 · 点此恢复');
      undo.type = 'button';
      undo.addEventListener('click', restoreDeleted);
      groups.appendChild(undo);
    }
  }

  function renderItem(item) {
    if (ui.editingItem === item.id) return renderEditRow(item);

    var imp = impOf(item);
    var row = el('div', 'item' + (item.done ? ' done' : ''));
    row.setAttribute('role', 'checkbox');
    row.setAttribute('aria-checked', item.done ? 'true' : 'false');
    row.tabIndex = 0;

    row.appendChild(el('span', 'box', '✓'));

    var body = el('div', 'item-body');
    body.appendChild(el('div', 'item-title', item.title));

    var meta = el('div', 'meta');
    meta.appendChild(el('span', 'stage', RULES.stages[item.stage] || ''));
    if (item.source === 'ai') meta.appendChild(el('span', 'ai-tag', 'AI'));
    meta.appendChild(tagButton(IMP_LABEL[imp], imp, function () { cycleImp(item); }));
    body.appendChild(meta);

    var reason = reasonFor(item);
    if (reason) body.appendChild(el('div', 'reason', reason));

    row.appendChild(body);

    var tools = el('div', 'item-tools');

    var edit = el('button', 'icon-btn', '编辑');
    edit.type = 'button';
    edit.title = '编辑这条：改名称或类别';
    edit.addEventListener('click', function (e) {
      e.stopPropagation();
      ui.editingItem = item.id;
      renderTrip();
    });

    var del = el('button', 'icon-btn danger', '删除');
    del.type = 'button';
    del.title = '删除这条，可在页面底部恢复';
    del.addEventListener('click', function (e) {
      e.stopPropagation();
      removeItem(item);
    });

    tools.appendChild(edit);
    tools.appendChild(del);
    row.appendChild(tools);

    row.addEventListener('click', function () { toggleItem(item, row); });
    row.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleItem(item, row);
      }
    });
    return row;
  }

  // 行内编辑：改名称与类别
  function renderEditRow(item) {
    var wrap = el('div', 'item-edit');

    var input = el('input', 'input');
    input.type = 'text';
    input.value = item.title;
    input.maxLength = 40;
    input.setAttribute('aria-label', '物品名称');
    input.placeholder = '物品名称';

    var sel = el('select', 'input');
    sel.setAttribute('aria-label', '物品类别');
    RULES.categories.forEach(function (c) {
      var o = el('option', null, c);
      o.value = c;
      sel.appendChild(o);
    });
    sel.value = item.cat;

    var acts = el('div', 'item-edit-actions');
    var cancel = el('button', 'btn btn-soft', '取消');
    cancel.type = 'button';
    var save = el('button', 'btn btn-primary', '保存');
    save.type = 'button';
    acts.appendChild(cancel);
    acts.appendChild(save);

    function commit() {
      var title = input.value.trim();
      if (!title) { input.focus(); return; }
      var k = titleKey(title);
      var dup = liveItems(ui.trip).some(function (i) {
        return i.id !== item.id && titleKey(i.title) === k;
      });
      if (dup) { toast('清单里已经有这一条了'); return; }

      item.title = title.slice(0, 40);
      item.cat = sel.value;
      ui.editingItem = null;
      upsert(ui.trip);
      renderTrip();
      toast('已更新这条');
    }

    function abort() {
      ui.editingItem = null;
      renderTrip();
    }

    save.addEventListener('click', commit);
    cancel.addEventListener('click', abort);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commit(); }
      if (e.key === 'Escape') { e.preventDefault(); abort(); }
    });

    wrap.appendChild(input);
    wrap.appendChild(sel);
    wrap.appendChild(acts);

    setTimeout(function () { input.focus(); input.select(); }, 30);
    return wrap;
  }

  function addItem() {
    var input = $('f-new-item');
    var title = input.value.trim();
    if (!title) {
      input.focus();
      return;
    }

    var trip = ui.trip;
    var k = titleKey(title);
    var dupItem = null;
    trip.items.forEach(function (i) { if (titleKey(i.title) === k) dupItem = i; });

    if (dupItem && dupItem.deleted) {
      dupItem.deleted = false;
      upsert(trip);
      input.value = '';
      renderTrip();
      toast('已恢复「' + dupItem.title + '」');
      return;
    }
    if (dupItem) {
      toast('这条已经在清单里了');
      input.select();
      return;
    }

    trip.items.push({
      id: 'u' + Date.now().toString(36),
      cat: $('f-new-cat').value || '行程事务',
      title: title.slice(0, 40),
      stage: 'd1',
      imp: 'must',
      baseImp: 'must',
      done: false,
      source: 'user'
    });
    upsert(trip);
    input.value = '';
    renderTrip();
    toast('已加入清单');
  }

  function removeItem(item) {
    var trip = ui.trip;
    item.deleted = true;
    upsert(trip);
    renderTrip();
    toast('已删除「' + item.title + '」，可点底部恢复');
  }

  function restoreDeleted() {
    var trip = ui.trip;
    deletedItems(trip).forEach(function (i) { i.deleted = false; });
    upsert(trip);
    renderTrip();
    toast('已恢复');
  }

  function tagButton(label, imp, handler) {
    var b = el('button', 'tag-btn t-' + imp, label);
    b.type = 'button';
    b.title = '当前「' + IMP_LABEL[imp] + '」，点一下切换：必需 → 推荐 → 按需';
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      handler();
    });
    return b;
  }

  // 必需 → 推荐 → 按需 → 必需
  function cycleImp(item) {
    var cur = impOf(item);
    var next = cur === 'must' ? 'rec' : cur === 'rec' ? 'opt' : 'must';
    item.imp = next;
    item.baseImp = next;
    upsert(ui.trip);
    renderTrip();
    toast(next === 'must'
      ? '已标为「必需」，计入进度'
      : '已标为「' + IMP_LABEL[next] + '」，不计入进度');
    if (next === 'must') checkFinish();
  }

  function toggleItem(item, row) {
    item.done = !item.done;
    upsert(ui.trip);
    updateProgress();

    if (item.done) {
      // 先让用户看见划掉，停 0.9 秒再收起来
      if (row) {
        row.classList.add('done');
        row.setAttribute('aria-checked', 'true');
      }
      setTimeout(function () {
        if (row) row.classList.add('leaving');
      }, 600);
      setTimeout(function () {
        renderTrip();
        checkFinish();
      }, 900);
    } else {
      renderTrip();
    }
  }

  function showFinish() {
    var trip = ui.trip;
    var left = daysUntil(tripDate(trip));
    var sub = '清单备好了，路上小心';
    if (left != null && left > 0) sub = '还有 ' + left + ' 天，路上小心';
    else if (left === 0) sub = '今天出发，路上小心';
    $('finish-sub').textContent = sub;
    $('finish').hidden = false;
  }

  function hideFinish() {
    $('finish').hidden = true;
  }

  // ---------- 首页 / 行程列表 ----------
  function upcoming(trips) {
    return trips.slice().sort(function (a, b) {
      var da = a.departISO ? new Date(a.departISO).getTime() : Infinity;
      var db = b.departISO ? new Date(b.departISO).getTime() : Infinity;
      if (da !== db) return da - db;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function statCard(label, value, unit, foot) {
    var box = el('div', 'stat');
    box.appendChild(el('div', 'stat-label', label));
    var v = el('div', 'stat-value', String(value));
    if (unit) v.appendChild(el('small', null, unit));
    box.appendChild(v);
    box.appendChild(el('div', 'stat-foot', foot));
    return box;
  }

  function emptyBox(title, sub, btnText) {
    var box = el('div', 'empty');
    box.appendChild(el('div', 'empty-title', title));
    box.appendChild(el('div', 'empty-sub', sub));
    if (btnText) {
      var b = el('button', 'btn btn-primary btn-sm', btnText);
      b.type = 'button';
      b.addEventListener('click', openNew);
      box.appendChild(b);
    }
    return box;
  }

  function renderHome() {
    var trips = load().filter(function (t) { return t.status !== 'archived'; });
    var hour = new Date().getHours();
    var greet = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
    $('home-greet').textContent = greet + ' · ' + ymd(new Date());
    $('home-sub').textContent = trips.length
      ? '你有 ' + trips.length + ' 个进行中的行程，先看看还差什么。'
      : '先告诉我这次去哪儿，剩下的清单交给我。';

    var totalMust = 0;
    var doneMust = 0;
    trips.forEach(function (t) {
      var p = progressOf(t);
      totalMust += p.total;
      doneMust += p.done;
    });
    var pct = totalMust ? Math.round((doneMust / totalMust) * 100) : 0;

    var stats = $('home-stats');
    stats.innerHTML = '';
    stats.appendChild(statCard('进行中行程', trips.length, '个', '随时可查看和修改'));
    stats.appendChild(statCard('待完成必需项', totalMust - doneMust, '项', '所有行程合计'));
    stats.appendChild(statCard('整体准备度', pct, '%', totalMust ? doneMust + ' / ' + totalMust + ' 项已完成' : '还没有清单'));

    var sorted = upcoming(trips);

    var recent = $('home-trips');
    recent.innerHTML = '';
    recent.className = sorted.length ? ('card-grid' + (sorted.length === 1 ? ' single' : '')) : '';
    if (!sorted.length) {
      recent.appendChild(emptyBox('还没有行程', '创建第一个行程，30 秒拿到一份清单', '创建新行程'));
    } else {
      sorted.slice(0, 2).forEach(function (t) {
        recent.appendChild(renderCard(t, false, true));
      });
    }

    var prog = $('home-progress');
    prog.innerHTML = '';
    if (!sorted.length) {
      prog.appendChild(el('p', 'prog-sub', '创建行程后，这里会显示每个行程的准备进度。'));
    } else {
      sorted.slice(0, 4).forEach(function (t) {
        var p = progressOf(t);
        var row = el('div', 'prog-row');
        var head = el('div', 'prog-row-head');
        head.appendChild(el('span', 'prog-row-name', displayDest(t) + ' · ' + sceneLabel(t)));
        head.appendChild(el('span', 'prog-row-num', p.done + ' / ' + p.total + ' · ' + p.pct + '%'));
        row.appendChild(head);
        var bar = el('div', 'bar');
        var fill = el('div', 'bar-fill');
        fill.style.width = p.pct + '%';
        bar.appendChild(fill);
        row.appendChild(bar);
        prog.appendChild(row);
      });
    }

    var todoBox = $('home-todos');
    todoBox.innerHTML = '';
    var todos = [];
    sorted.forEach(function (t) {
      liveItems(t).forEach(function (i) {
        if (impOf(i) === 'must' && !i.done) todos.push({ trip: t, item: i });
      });
    });

    if (!todos.length) {
      todoBox.appendChild(el('p', 'prog-sub',
        trips.length ? '必需项都勾完了，可以出发了。' : '还没有待办，先建一个行程。'));
    } else {
      var list = el('div', 'todo-list');
      todos.slice(0, 6).forEach(function (x) {
        var b = el('button', 'todo');
        b.type = 'button';
        b.appendChild(el('span', 'todo-dot'));
        var main = el('div', 'todo-main');
        main.appendChild(el('div', 'todo-title', x.item.title));
        main.appendChild(el('div', 'todo-trip',
          displayDest(x.trip) + ' · ' + (RULES.stages[x.item.stage] || '')));
        b.appendChild(main);
        b.appendChild(el('span', 'todo-go', '去清单 →'));
        b.addEventListener('click', function () { openTrip(x.trip); });
        list.appendChild(b);
      });
      todoBox.appendChild(list);
    }
  }

  function renderTrips() {
    var trips = load();
    var box = $('trip-cards');
    box.innerHTML = '';

    var active = trips.filter(function (t) { return t.status !== 'archived'; });
    var archived = trips.filter(function (t) { return t.status === 'archived'; });

    if ($('trips-sub')) {
      $('trips-sub').textContent = trips.length
        ? '共 ' + trips.length + ' 个行程 · 清单与进度自动保存在本机'
        : '还没有行程，先创建一个';
    }

    if (!trips.length) {
      box.appendChild(emptyBox('还没有行程', '填一次信息，就有一份按天排好的清单', '创建新行程'));
      return;
    }

    var grid = el('div', 'card-grid' + (active.length === 1 ? ' single' : ''));
    active.forEach(function (t) { grid.appendChild(renderCard(t, false, false)); });
    box.appendChild(grid);

    if (archived.length) {
      var head = el('button', 'archive-head');
      head.type = 'button';
      head.textContent = '已归档 · ' + archived.length + ' 个（点开查看）';
      box.appendChild(head);

      var wrap = el('div', 'card-grid');
      wrap.style.display = 'none';
      archived.forEach(function (t) { wrap.appendChild(renderCard(t, true, false)); });
      head.addEventListener('click', function () {
        var open = wrap.style.display !== 'none';
        wrap.style.display = open ? 'none' : 'grid';
      });
      box.appendChild(wrap);
    }
  }

  function renderCard(trip, archived, compact) {
    var p = progressOf(trip);
    var card = el('article', 'trip-card' + (archived ? ' archived' : ''));

    var top = el('div', 'trip-card-top');
    var main = el('div', 'trip-card-main');
    main.appendChild(el('div', 'trip-card-title', displayDest(trip) + ' · ' + sceneLabel(trip)));
    main.appendChild(el('div', 'trip-card-meta', metaText(trip)));
    top.appendChild(main);
    if (trip.days) top.appendChild(el('span', 'trip-card-sub', trip.days + ' 天'));
    card.appendChild(top);

    var foot = el('div', 'trip-card-foot');
    var prog = el('div', 'trip-card-prog');
    var lab = el('div', 'trip-card-prog-label');
    lab.appendChild(el('span', null, '必需 ' + p.done + ' / ' + p.total));
    lab.appendChild(el('span', null, p.pct + '%'));
    prog.appendChild(lab);
    var bar = el('div', 'bar');
    var fill = el('div', 'bar-fill');
    fill.style.width = p.pct + '%';
    bar.appendChild(fill);
    prog.appendChild(bar);
    foot.appendChild(prog);

    if (!compact && !archived) {
      var acts = el('div', 'trip-card-actions');

      var view = el('button', 'mini-btn', '查看');
      view.type = 'button';
      view.title = '打开这个行程的清单';
      view.addEventListener('click', function (e) {
        e.stopPropagation();
        openTrip(trip);
      });

      var edit = el('button', 'mini-btn', '编辑');
      edit.type = 'button';
      edit.title = '修改目的地、日期、天数等信息';
      edit.addEventListener('click', function (e) {
        e.stopPropagation();
        ui.trip = trip;
        openEdit();
      });

      var del = el('button', 'mini-btn danger', '删除');
      del.type = 'button';
      del.title = '永久删除这个行程';
      del.addEventListener('click', function (e) {
        e.stopPropagation();
        deleteTrip(trip);
      });

      acts.appendChild(view);
      acts.appendChild(edit);
      acts.appendChild(del);
      foot.appendChild(acts);
    }

    card.appendChild(foot);

    card.addEventListener('click', function () {
      if (archived) {
        askConfirm('恢复这个行程？', '恢复后会回到「我的行程」，清单和进度保持原样。', '恢复', false, function () {
          trip.status = 'active';
          upsert(trip);
          renderTrips();
          toast('已恢复该行程');
        });
        return;
      }
      openTrip(trip);
    });

    return card;
  }

  function deleteTrip(trip) {
    var name = displayDest(trip) + ' · ' + sceneLabel(trip);
    askConfirm('删除这个行程？', '「' + name + '」的清单和进度会一起删除，无法恢复。', '删除', true, function () {
      var trips = load().filter(function (t) { return t.id !== trip.id; });
      save(trips);
      if (ui.trip && ui.trip.id === trip.id) ui.trip = null;
      if (ui.aiTripId === trip.id) ui.aiTripId = null;
      renderTrips();
      toast('已删除「' + name + '」');
    });
  }

  // ---------- 导出 ----------
  function exportText() {
    var trip = ui.trip;
    var lines = [];
    lines.push(displayDest(trip) + ' · ' + sceneLabel(trip) + '（' + metaText(trip) + '）');
    lines.push('');
    RULES.categories.forEach(function (cat) {
      var list = liveItems(trip).filter(function (i) { return i.cat === cat; });
      if (!list.length) return;
      lines.push('【' + cat + '】');
      list.forEach(function (i) {
        var imp = impOf(i);
        lines.push((i.done ? '[x] ' : '[ ] ') + i.title + '  ' + (RULES.stages[i.stage] || '') +
          (imp === 'must' ? '' : '（' + IMP_LABEL[imp] + '）'));
      });
      lines.push('');
    });
    var text = lines.join('\n');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        flash($('btn-export'), '已复制');
      }, function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); flash($('btn-export'), '已复制'); } catch (e) {}
    document.body.removeChild(ta);
  }

  function flash(btn, text) {
    var old = btn.textContent;
    btn.textContent = text;
    setTimeout(function () { btn.textContent = old; }, 1400);
  }

  // ---------- AI 行程助手 ----------
  var AI_QUICKS = [
    '这次改成 4 天，清单也一起调一下',
    '加两件下雨天要带的东西',
    '我是去复试，补充面试相关的准备',
    '多了一个同行的人，有什么要额外带的'
  ];

  function findTrip(id) {
    var trips = load();
    for (var i = 0; i < trips.length; i++) {
      if (trips[i].id === id) return trips[i];
    }
    return null;
  }

  function renderAi() {
    var trips = load().filter(function (t) { return t.status !== 'archived'; });
    var sel = $('ai-trip');
    sel.innerHTML = '';

    if (!trips.length) {
      var none = el('option', null, '还没有行程');
      none.value = '';
      sel.appendChild(none);
      sel.disabled = true;
      ui.aiTripId = null;
    } else {
      sel.disabled = false;
      trips.forEach(function (t) {
        var o = el('option', null, displayDest(t) + ' · ' + sceneLabel(t) + '（' + (t.days || 1) + ' 天）');
        o.value = t.id;
        sel.appendChild(o);
      });

      var keep = null;
      if (ui.aiTripId && trips.some(function (t) { return t.id === ui.aiTripId; })) keep = ui.aiTripId;
      else if (ui.trip && trips.some(function (t) { return t.id === ui.trip.id; })) keep = ui.trip.id;
      else keep = trips[0].id;

      ui.aiTripId = keep;
      sel.value = keep;
    }

    renderAiContext();
    refreshAiStatus();
    renderAiQuicks();
    renderAiLog();
    $('ai-send').disabled = ui.aiBusy || !trips.length;
  }

  function renderAiStatus(state) {
    var box = $('ai-status');
    if (!box) return;
    var title = $('ai-status-title');
    var desc = $('ai-status-desc');
    if (state === 'ready') {
      box.className = 'ai-status is-ready';
      title.textContent = '统一 AI 服务已就绪';
      desc.textContent = '由 TripMate 提供，直接发送即可';
    } else {
      box.className = 'ai-status is-off';
      title.textContent = 'AI 服务暂不可用';
      desc.textContent = '基础清单生成不受影响';
    }
  }

  function refreshAiStatus() {
    if (ui.aiStatus) renderAiStatus(ui.aiStatus);
    fetch('/api/health', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { ui.aiStatus = d && d.ai ? 'ready' : 'off'; })
      .catch(function () { ui.aiStatus = 'off'; })
      .then(function () { renderAiStatus(ui.aiStatus); });
  }

  function renderAiContext() {
    var box = $('ai-context-meta');
    var t = ui.aiTripId ? findTrip(ui.aiTripId) : null;
    if (!t) {
      box.textContent = '先创建一个行程，再来这里改';
      return;
    }
    var p = progressOf(t);
    box.textContent = '必需 ' + p.done + '/' + p.total +
      ' · 推荐 ' + countImp(t, 'rec') +
      ' · 按需 ' + countImp(t, 'opt');
  }

  function renderAiQuicks() {
    var box = $('ai-quick');
    box.innerHTML = '';
    AI_QUICKS.forEach(function (text) {
      var b = el('button', 'sample', text);
      b.type = 'button';
      b.addEventListener('click', function () {
        $('ai-input').value = text;
        $('ai-input').focus();
      });
      box.appendChild(b);
    });
  }

  function aiCard(text) {
    var msg = el('div', 'msg msg-ai');
    msg.appendChild(el('div', 'avatar', 'AI'));
    var card = el('div', 'msg-card');
    if (text) card.appendChild(el('div', 'msg-text', text));
    msg.appendChild(card);
    return msg;
  }

  function aiResult(m) {
    var msg = el('div', 'msg msg-ai');
    msg.appendChild(el('div', 'avatar', 'AI'));
    var card = el('div', 'msg-card');

    var t = findTrip(m.tripId);
    var name = t ? displayDest(t) + ' · ' + sceneLabel(t) : '该行程';

    card.appendChild(el('div', 'msg-text',
      m.applied ? '已应用到「' + name + '」，清单和进度都更新了。' : '针对「' + name + '」，我准备这样调整：'));

    if (m.days) {
      var d = el('div', 'msg-days');
      d.textContent = '天数 ' + (t && t.days ? t.days : '当前') + ' 天 → ' + m.days + ' 天';
      card.appendChild(d);
    }

    if (m.items && m.items.length) {
      var list = el('div', 'msg-list');
      m.items.forEach(function (it) {
        var row = el('div', 'msg-item');
        row.appendChild(el('span', 'dot'));
        var text = el('div', null, it.title);
        text.appendChild(el('small', null,
          (it.cat || '行程事务') + ' · ' + (it.imp === 'must' ? '必需' : '推荐')));
        if (it.reason) text.appendChild(el('div', 'reason', it.reason));
        row.appendChild(text);
        list.appendChild(row);
      });
      card.appendChild(list);
    } else if (!m.days) {
      card.appendChild(el('div', 'msg-sub', '这次没有需要新增的条目，可以换个说法再试。'));
    }

    if (!m.applied) {
      var hasChange = !!m.days || (m.items && m.items.length > 0);
      var acts = el('div', 'msg-actions');

      var apply = el('button', 'btn btn-primary', hasChange ? '应用变更' : '知道了');
      apply.type = 'button';
      apply.addEventListener('click', function () {
        if (hasChange) applyAi(m);
        else {
          ui.chat = ui.chat.filter(function (x) { return x !== m; });
          renderAiLog();
        }
      });

      var skip = el('button', 'btn btn-soft', '忽略');
      skip.type = 'button';
      skip.addEventListener('click', function () {
        ui.chat = ui.chat.filter(function (x) { return x !== m; });
        renderAiLog();
      });

      acts.appendChild(apply);
      if (hasChange) acts.appendChild(skip);
      card.appendChild(acts);
    }

    msg.appendChild(card);
    return msg;
  }

  function renderAiLog() {
    var box = $('ai-log');
    box.innerHTML = '';

    if (!ui.chat.length) {
      box.appendChild(aiCard('告诉我怎么改，比如「改成 4 天」「加两件雨天要带的东西」。我会先列出变更，你确认后再写入清单。'));
      return;
    }

    ui.chat.forEach(function (m) {
      if (m.role === 'user') {
        var u = el('div', 'msg msg-user');
        u.appendChild(el('div', 'msg-bubble', m.text));
        box.appendChild(u);
        return;
      }
      if (m.role === 'loading') {
        var wait = aiCard();
        var dots = el('div', 'typing');
        dots.appendChild(el('i'));
        dots.appendChild(el('i'));
        dots.appendChild(el('i'));
        wait.querySelector('.msg-card').appendChild(dots);
        box.appendChild(wait);
        return;
      }
      if (m.role === 'error') {
        var err = aiCard();
        err.querySelector('.msg-card').appendChild(el('div', 'msg-error', m.text));
        box.appendChild(err);
        return;
      }
      box.appendChild(aiResult(m));
    });

    var last = box.lastElementChild;
    if (ui.aiScroll && last && last.scrollIntoView) {
      ui.aiScroll = false;
      last.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function aiErrText(e) {
    var code = e && e.code;
    if (code === 'ai_unavailable') return 'AI 服务暂不可用，基础清单仍可正常使用。';
    if (code === 'timeout') return 'AI 响应超时，稍后再试；基础清单仍可使用。';
    if (code === 'no_balance') return 'AI 服务额度不足，基础清单仍可正常使用。';
    if (code === 'busy') return 'AI 正在处理其他请求，等几秒再发一次。';
    if (code === 'fail') return 'AI 这次没返回有效结果，换个说法再试。';
    return '连不上 AI 服务，稍后再试；基础清单仍可使用。';
  }

  function aiSend() {
    if (ui.aiBusy) return;

    var input = $('ai-input');
    var text = input.value.trim();
    if (!text) { input.focus(); return; }

    var trip = ui.aiTripId ? findTrip(ui.aiTripId) : null;
    if (!trip) { toast('先建一个行程，再来改'); return; }

    ui.chat.push({ role: 'user', text: text });
    input.value = '';
    ui.chat.push({ role: 'loading' });
    ui.aiBusy = true;
    ui.aiScroll = true;
    renderAiLog();
    $('ai-send').disabled = true;

    var body = tripPayload(trip);
    body.mode = 'instruct';
    body.instruction = text;

    function dropLoading() {
      ui.chat = ui.chat.filter(function (m) { return m.role !== 'loading'; });
    }

    fetch('/api/generate', {
      method: 'POST',
      headers: aiHeaders(),
      body: JSON.stringify(body)
    }).then(readAiJson).then(function (data) {
      dropLoading();
      ui.chat.push({
        role: 'ai',
        tripId: trip.id,
        days: data.days || null,
        items: data.items || [],
        applied: false
      });
    }).catch(function (e) {
      dropLoading();
      ui.chat.push({ role: 'error', text: aiErrText(e) });
    }).then(function () {
      ui.aiBusy = false;
      renderAi();
      $('ai-send').disabled = false;
    });
  }

  function applyAi(m) {
    var trips = load();
    var trip = null;
    for (var i = 0; i < trips.length; i++) {
      if (trips[i].id === m.tripId) trip = trips[i];
    }
    if (!trip) { toast('这个行程已经不在了'); return; }

    var changed = [];

    if (m.days && m.days !== trip.days) {
      trip.days = m.days;
      trip.nights = trip.lodging === 'none' ? 0 : Math.max(0, m.days - 1);
      changed.push('天数改为 ' + m.days + ' 天');
    }

    var added = mergeAi(trip, m.items || []);
    if (added.length) changed.push('新增 ' + added.length + ' 条');

    upsert(trip);

    if (ui.trip && ui.trip.id === trip.id) {
      ui.trip = trip;
      renderTrip();
    }

    m.applied = true;
    renderAi();
    toast(changed.length ? '已应用：' + changed.join('，') : '没有可应用的变更');
  }

  // ---------- 确认弹窗 ----------
  var modalCb = null;

  function askConfirm(title, text, okText, danger, cb) {
    $('modal-title').textContent = title;
    $('modal-text').textContent = text;
    var ok = $('modal-ok');
    ok.textContent = okText || '确定';
    ok.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');
    modalCb = cb;
    $('modal').hidden = false;
  }

  function closeModal(ok) {
    $('modal').hidden = true;
    var cb = modalCb;
    modalCb = null;
    if (ok && cb) cb();
  }

  // ---------- 事件绑定 ----------
  function bind() {
    var raw = $('raw');
    raw.addEventListener('input', function () {
      $('btn-parse').disabled = !raw.value.trim();
    });

    $('btn-parse').addEventListener('click', onParse);
    $('btn-build').addEventListener('click', onBuild);

    $('plan-form').addEventListener('submit', onSubmit);
    $('f-lodging').addEventListener('change', function () { syncLodgingNote(true); });
    $('toggle-nl').addEventListener('click', function () {
      var wrap = $('nl-wrap');
      wrap.hidden = !wrap.hidden;
      if (!wrap.hidden) $('raw').focus();
    });

    $('fill-ok').addEventListener('click', applyFill);
    $('fill-cancel').addEventListener('click', closeFill);
    $('fill-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); applyFill(); }
    });

    // 侧栏 / 底部导航 / 页内入口统一走 data-page
    Array.prototype.forEach.call(document.querySelectorAll('[data-page]'), function (b) {
      b.addEventListener('click', function () {
        navTo(b.getAttribute('data-page'));
      });
    });

    $('back-input').addEventListener('click', function () { show('input'); });
    $('back-trip').addEventListener('click', function () { renderTrips(); show('trips'); });

    $('btn-edit').addEventListener('click', openEdit);

    $('btn-add-item').addEventListener('click', addItem);
    $('f-new-item').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        addItem();
      }
    });

    $('btn-export').addEventListener('click', exportText);

    $('btn-archive').addEventListener('click', function () {
      askConfirm('移到归档？', '归档后还能从「我的行程」底部找回，清单和进度不会丢。', '移到归档', false, function () {
        ui.trip.status = 'archived';
        upsert(ui.trip);
        ui.trip = null;
        renderTrips();
        show('trips');
        toast('已移到归档');
      });
    });

    // AI 助手
    $('ai-trip').addEventListener('change', function () {
      ui.aiTripId = $('ai-trip').value;
      renderAiContext();
    });

    $('ai-send').addEventListener('click', aiSend);
    $('ai-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        aiSend();
      }
    });

    $('finish').addEventListener('click', hideFinish);

    $('modal-cancel').addEventListener('click', function () { closeModal(false); });
    $('modal-ok').addEventListener('click', function () { closeModal(true); });
    $('modal').addEventListener('click', function (e) {
      if (e.target === $('modal')) closeModal(false);
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('modal').hidden) { closeModal(false); return; }
        hideFinish();
      }
    });
  }

  // ---------- 启动 ----------
  renderForm();
  bind();

  var bootTrips = load().filter(function (t) { return t.status !== 'archived'; });
  if (bootTrips.length) ui.trip = bootTrips[0];

  renderHome();
  setNav('home');
})();

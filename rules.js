/**
 * TripMate 清单规则库
 * 结构：基础组 + 七类场景增补组 + 条件触发规则
 * 字段：cat 类别 / title 条目 / stage 时点 / imp 重要度（must 必带，maybe 看情况）
 * 对应说明书 §7.3
 */
window.TM_RULES = {
  // 类别顺序固定，清单按这个顺序分组，5 类必须都非空
  categories: ['证件与钱', '电子设备', '衣物鞋帽', '洗护与药品', '行程事务'],

  stages: {
    d7: '提前 7 天',
    d3: '提前 3 天',
    d1: '前一天',
    day: '出发当天',
    ontrip: '途中',
    back: '返程'
  },

  // 7.3.1 通用基础组：所有行程恒定命中（16 项）
  base: [
    { cat: '证件与钱', title: '身份证（确认没过期）', stage: 'd1', imp: 'must' },
    { cat: '证件与钱', title: '学生证（优惠票要核验）', stage: 'd1', imp: 'must' },
    { cat: '证件与钱', title: '现金 50–100 元', stage: 'd1', imp: 'must' },
    { cat: '证件与钱', title: '宿舍钥匙', stage: 'day', imp: 'must' },
    { cat: '证件与钱', title: '银行卡 / 校园卡', stage: 'd1', imp: 'maybe' },
    { cat: '电子设备', title: '手机充电器', stage: 'd1', imp: 'must' },
    { cat: '电子设备', title: '充电宝（充满电）', stage: 'd1', imp: 'must' },
    { cat: '电子设备', title: '数据线', stage: 'd1', imp: 'maybe' },
    { cat: '电子设备', title: '耳机', stage: 'd1', imp: 'maybe' },
    { cat: '衣物鞋帽', title: '内衣袜子（按天数带）', stage: 'd1', imp: 'must' },
    { cat: '洗护与药品', title: '纸巾 / 湿巾', stage: 'd1', imp: 'must' },
    { cat: '洗护与药品', title: '常用药（感冒、肠胃）', stage: 'd1', imp: 'maybe' },
    { cat: '行程事务', title: '查目的地天气', stage: 'd3', imp: 'must' },
    { cat: '行程事务', title: '确认车次 / 航班时间', stage: 'd1', imp: 'must' },
    { cat: '行程事务', title: '请假 / 向辅导员报备', stage: 'd3', imp: 'maybe' },
    { cat: '行程事务', title: '告知室友行程与返程时间', stage: 'day', imp: 'must' }
  ],

  // 7.3.2 七类场景增补组，range 为目标条目数区间（见 §7.3.4）
  scenes: {
    home: {
      name: '返乡',
      range: [18, 22],
      items: [
        { cat: '证件与钱', title: '学生票优惠区间确认（超出要补票）', stage: 'd3', imp: 'must' },
        { cat: '行程事务', title: '返程车票已买', stage: 'd7', imp: 'must' },
        { cat: '证件与钱', title: '家门钥匙', stage: 'day', imp: 'must' },
        { cat: '行程事务', title: '给家里带的东西', stage: 'd1', imp: 'must' },
        { cat: '衣物鞋帽', title: '带回去洗的衣服袋', stage: 'back', imp: 'maybe' },
        { cat: '电子设备', title: '充电线（家里可能没有）', stage: 'd1', imp: 'maybe' },
        { cat: '证件与钱', title: '备用现金（路上买票）', stage: 'd1', imp: 'maybe' },
        { cat: '行程事务', title: '要在家看的书 / 作业', stage: 'd1', imp: 'maybe' }
      ]
    },
    weekend: {
      name: '周边短途游',
      range: [22, 28],
      items: [
        { cat: '衣物鞋帽', title: '换洗衣物（按天数）', stage: 'd1', imp: 'must' },
        { cat: '洗护与药品', title: '洗漱包（牙刷、洗面奶）', stage: 'd1', imp: 'must' },
        { cat: '衣物鞋帽', title: '拖鞋', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '酒店 / 民宿预订确认单', stage: 'd3', imp: 'must' },
        { cat: '行程事务', title: '门票 / 景区预约', stage: 'd3', imp: 'must' },
        { cat: '衣物鞋帽', title: '折叠伞', stage: 'd1', imp: 'maybe' },
        { cat: '洗护与药品', title: '晕车药 / 创可贴', stage: 'd1', imp: 'maybe' },
        { cat: '行程事务', title: '零食与水', stage: 'day', imp: 'maybe' },
        { cat: '电子设备', title: '多带一根数据线', stage: 'd1', imp: 'maybe' }
      ]
    },
    exam: {
      name: '考试面试',
      range: [22, 26],
      items: [
        { cat: '证件与钱', title: '准考证', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '简历 × 3 份', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '成绩单 / 证书复印件', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '黑色签字笔 × 2', stage: 'd1', imp: 'must' },
        { cat: '衣物鞋帽', title: '正装 / 干净衬衫', stage: 'd1', imp: 'must' },
        { cat: '衣物鞋帽', title: '皮鞋', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '考场 / 公司路线（提前踩点）', stage: 'd1', imp: 'must' },
        { cat: '洗护与药品', title: '备用眼镜 / 隐形眼镜', stage: 'd1', imp: 'maybe' },
        { cat: '行程事务', title: '打印店位置（材料补打）', stage: 'd1', imp: 'maybe' }
      ]
    },
    hike: {
      name: '爬山户外',
      range: [20, 26],
      items: [
        { cat: '衣物鞋帽', title: '登山鞋', stage: 'd1', imp: 'must' },
        { cat: '衣物鞋帽', title: '冲锋衣 / 速干衣', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '水 1.5L', stage: 'day', imp: 'must' },
        { cat: '行程事务', title: '能量棒 / 干粮', stage: 'd1', imp: 'must' },
        { cat: '洗护与药品', title: '创可贴 / 云南白药', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '查日出日落与天气', stage: 'd3', imp: 'must' },
        { cat: '衣物鞋帽', title: '护膝', stage: 'd1', imp: 'maybe' },
        { cat: '洗护与药品', title: '驱蚊液', stage: 'd1', imp: 'maybe' },
        { cat: '电子设备', title: '头灯 / 手电', stage: 'd1', imp: 'maybe' }
      ]
    },
    beach: {
      name: '海边玩水',
      range: [22, 28],
      items: [
        { cat: '衣物鞋帽', title: '泳衣 / 泳镜', stage: 'd1', imp: 'must' },
        { cat: '洗护与药品', title: '防晒霜 SPF50', stage: 'd1', imp: 'must' },
        { cat: '衣物鞋帽', title: '拖鞋', stage: 'd1', imp: 'must' },
        { cat: '洗护与药品', title: '速干毛巾', stage: 'd1', imp: 'must' },
        { cat: '电子设备', title: '手机防水袋', stage: 'd1', imp: 'must' },
        { cat: '衣物鞋帽', title: '多一套换洗内衣', stage: 'd1', imp: 'must' },
        { cat: '洗护与药品', title: '晒后修复', stage: 'd1', imp: 'maybe' },
        { cat: '行程事务', title: '查潮汐与紫外线', stage: 'd3', imp: 'maybe' },
        { cat: '行程事务', title: '沙滩垫', stage: 'd1', imp: 'maybe' }
      ]
    },
    concert: {
      name: '演唱会赛事',
      range: [18, 22],
      items: [
        { cat: '证件与钱', title: '门票（截图 + 离线保存）', stage: 'd1', imp: 'must' },
        { cat: '证件与钱', title: '身份证（实名核验）', stage: 'd1', imp: 'must' },
        { cat: '电子设备', title: '充电宝（大容量，提前充满）', stage: 'd1', imp: 'must' },
        { cat: '衣物鞋帽', title: '舒适的鞋（要站很久）', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '返程交通（散场打车难，提前定）', stage: 'd3', imp: 'must' },
        { cat: '行程事务', title: '应援物 / 荧光棒（含电池）', stage: 'd1', imp: 'maybe' },
        { cat: '洗护与药品', title: '耳塞', stage: 'd1', imp: 'maybe' },
        { cat: '洗护与药品', title: '润喉糖', stage: 'd1', imp: 'maybe' }
      ]
    },
    grad: {
      name: '毕业旅行',
      range: [26, 32],
      items: [
        { cat: '衣物鞋帽', title: '大容量行李箱 + 行李锁', stage: 'd3', imp: 'must' },
        { cat: '行程事务', title: '各段住宿确认单', stage: 'd3', imp: 'must' },
        { cat: '行程事务', title: '离线行程表截图', stage: 'd1', imp: 'must' },
        { cat: '洗护与药品', title: '常用药加量', stage: 'd1', imp: 'must' },
        { cat: '电子设备', title: '充电宝容量确认（≤100Wh）', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '预算与记账方式', stage: 'd3', imp: 'must' },
        { cat: '洗护与药品', title: '洗衣液分装 / 晾衣绳', stage: 'd1', imp: 'maybe' },
        { cat: '证件与钱', title: '证件复印件备用', stage: 'd1', imp: 'maybe' },
        { cat: '证件与钱', title: '多人 AA 收款码', stage: 'd1', imp: 'maybe' }
      ]
    },
    custom: {
      name: '自定义场景',
      range: [20, 26],
      items: []
    }
  },

  // 7.3.3 条件触发规则：与场景正交，命中即追加
  conditions: [
    {
      id: 'plane',
      test: function (t) { return (t.transport || []).indexOf('飞机') > -1; },
      items: [
        { cat: '电子设备', title: '充电宝随身，不可托运', stage: 'day', imp: 'must' },
        { cat: '洗护与药品', title: '液体单瓶 ≤ 100ml', stage: 'd1', imp: 'must' },
        { cat: '行程事务', title: '起飞前 2 小时到机场', stage: 'd1', imp: 'must' }
      ]
    },
    {
      id: 'train',
      test: function (t) { return (t.transport || []).indexOf('高铁') > -1 || (t.transport || []).indexOf('火车') > -1; },
      items: [
        { cat: '证件与钱', title: '学生票需核验学生证', stage: 'd1', imp: 'must' }
      ]
    },
    {
      id: 'overnight',
      test: function (t) { return (t.nights || 0) >= 1; },
      items: [
        { cat: '衣物鞋帽', title: '睡衣', stage: 'd1', imp: 'must' }
      ]
    },
    {
      id: 'company',
      test: function (t) { return (t.people || 1) >= 2; },
      items: [
        { cat: '行程事务', title: '现金 / 记账方式（AA）', stage: 'd1', imp: 'maybe' }
      ]
    },
    {
      id: 'rain',
      test: function (t) { return (t.weather || []).indexOf('雨') > -1; },
      items: [
        { cat: '衣物鞋帽', title: '折叠伞', stage: 'd1', imp: 'must' }
      ]
    },
    {
      id: 'hot',
      test: function (t) { return (t.weather || []).indexOf('高温') > -1; },
      items: [
        { cat: '洗护与药品', title: '防晒霜', stage: 'd1', imp: 'must' }
      ]
    },
    {
      id: 'cold',
      test: function (t) { return (t.weather || []).indexOf('低温') > -1; },
      items: [
        { cat: '衣物鞋帽', title: '保暖内搭 / 手套', stage: 'd1', imp: 'must' }
      ]
    },
    {
      id: 'hotel',
      test: function (t) { return t.lodging === 'hotel'; },
      items: [
        { cat: '洗护与药品', title: '洗漱包（牙刷、洗面奶）', stage: 'd1', imp: 'must' },
        { cat: '衣物鞋帽', title: '拖鞋', stage: 'd1', imp: 'must' }
      ]
    },
    {
      id: 'guest',
      test: function (t) { return t.lodging === 'guest'; },
      items: [
        { cat: '行程事务', title: '给亲友带的东西', stage: 'd1', imp: 'must' }
      ]
    }
  ],

  // 备注关键词规则：用户自由写的备注里命中关键词，就补上对应条目
  keywords: [
    { words: ['相机', '拍照', '摄影'], items: [
      { cat: '电子设备', title: '相机 + 存储卡 + 备用电池', stage: 'd1', imp: 'must' }
    ]},
    { words: ['电脑', '笔记本', '作业', '论文', '网课'], items: [
      { cat: '电子设备', title: '电脑 + 充电器', stage: 'd1', imp: 'must' }
    ]},
    { words: ['晕车', '晕船', '晕机'], items: [
      { cat: '洗护与药品', title: '晕车药', stage: 'd1', imp: 'must' }
    ]},
    { words: ['药', '过敏', '胃'], items: [
      { cat: '洗护与药品', title: '常用药（按需）', stage: 'd1', imp: 'must' }
    ]},
    { words: ['化妆', '护肤'], items: [
      { cat: '洗护与药品', title: '化妆包 / 护肤品', stage: 'd1', imp: 'maybe' }
    ]},
    { words: ['眼镜', '隐形'], items: [
      { cat: '洗护与药品', title: '备用眼镜 / 护理液', stage: 'd1', imp: 'must' }
    ]},
    { words: ['游泳', '下水', '浮潜'], items: [
      { cat: '衣物鞋帽', title: '泳衣 / 泳镜', stage: 'd1', imp: 'must' }
    ]},
    { words: ['证件照', '材料', '文件', '证明'], items: [
      { cat: '行程事务', title: '材料文件袋', stage: 'd1', imp: 'must' }
    ]},
    { words: ['礼物', '伴手礼', '带东西'], items: [
      { cat: '行程事务', title: '礼物 / 伴手礼', stage: 'd1', imp: 'must' }
    ]},
    { words: ['报到', '入职', '实习'], items: [
      { cat: '行程事务', title: '报到 / 入职材料', stage: 'd1', imp: 'must' }
    ]},
    { words: ['宠物', '猫', '狗'], items: [
      { cat: '行程事务', title: '宠物用品与寄养安排', stage: 'd3', imp: 'must' }
    ]}
  ]
};

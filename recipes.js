// 1～9 级通用写实工作台配方（按最新楼层 VehicleLevel 依次解锁）
export const WORKBENCH_LEVELS = [
  {
    level: 1,
    title: '简易手作台',
    items: [
      { name: '简易修补包', recipe: [{ name: '木材', qty: 2, unit: '个' }, { name: '纤维', qty: 2, unit: '个' }] },
      { name: '简易滤水布', recipe: [{ name: '布料', qty: 2, unit: '个' }, { name: '木炭', qty: 1, unit: '个' }] },
      { name: '粗糙撬棍/石斧', recipe: [{ name: '木材', qty: 2, unit: '个' }, { name: '废金属', qty: 2, unit: '个' }] },
      { name: '简易火把', recipe: [{ name: '木材', qty: 2, unit: '个' }, { name: '布料', qty: 1, unit: '个' }] },
      { name: '便携储物袋', recipe: [{ name: '布料', qty: 3, unit: '个' }, { name: '绳索', qty: 1, unit: '根' }] },
      { name: '简易止血绷带', recipe: [{ name: '布料', qty: 2, unit: '个' }] },
      { name: '长杆打捞钩', recipe: [{ name: '木材', qty: 2, unit: '个' }, { name: '绳索', qty: 2, unit: '根' }, { name: '废金属', qty: 1, unit: '个' }] }
    ]
  },
  {
    level: 2,
    title: '基础木工台',
    items: [
      { name: '木质储物箱', recipe: [{ name: '木材', qty: 6, unit: '个' }, { name: '废金属', qty: 2, unit: '个' }] },
      { name: '简易雨水收集器', recipe: [{ name: '塑料', qty: 4, unit: '个' }, { name: '木材', qty: 3, unit: '个' }, { name: '绳索', qty: 1, unit: '根' }] },
      { name: '便携炊具炉灶', recipe: [{ name: '废金属', qty: 4, unit: '个' }, { name: '石块', qty: 3, unit: '个' }] },
      { name: '加固木盾', recipe: [{ name: '木材', qty: 5, unit: '个' }, { name: '废金属', qty: 3, unit: '个' }, { name: '绳索', qty: 1, unit: '根' }] },
      { name: '简易长矛', recipe: [{ name: '木材', qty: 3, unit: '个' }, { name: '废金属', qty: 2, unit: '个' }, { name: '绳索', qty: 2, unit: '根' }] },
      { name: '防风油灯', recipe: [{ name: '玻璃', qty: 2, unit: '个' }, { name: '废金属', qty: 2, unit: '个' }, { name: '布料', qty: 1, unit: '个' }] },
      { name: '防潮睡袋', recipe: [{ name: '布料', qty: 5, unit: '个' }, { name: '纤维', qty: 4, unit: '个' }] }
    ]
  },
  {
    level: 3,
    title: '铁艺工具台',
    items: [
      { name: '金属修补套件', recipe: [{ name: '金属板', qty: 3, unit: '个' }, { name: '废金属', qty: 5, unit: '个' }] },
      { name: '简易净水壶', recipe: [{ name: '玻璃', qty: 2, unit: '个' }, { name: '塑料', qty: 2, unit: '个' }, { name: '木炭', qty: 3, unit: '个' }] },
      { name: '铁质多功能工兵铲', recipe: [{ name: '金属板', qty: 3, unit: '个' }, { name: '木材', qty: 2, unit: '个' }] },
      { name: '简易金属护甲', recipe: [{ name: '金属板', qty: 4, unit: '个' }, { name: '布料', qty: 4, unit: '个' }, { name: '绳索', qty: 2, unit: '根' }] },
      { name: '通用捕获网', recipe: [{ name: '绳索', qty: 5, unit: '根' }, { name: '废金属', qty: 3, unit: '个' }] },
      { name: '基础消毒药水', recipe: [{ name: '干净水', qty: 1, unit: '瓶' }, { name: '草药', qty: 3, unit: '份' }, { name: '玻璃', qty: 1, unit: '个' }] },
      { name: '简易熔炼炉', recipe: [{ name: '石块', qty: 8, unit: '个' }, { name: '金属板', qty: 4, unit: '个' }, { name: '废金属', qty: 4, unit: '个' }] }
    ]
  },
  {
    level: 4,
    title: '机械组装台',
    items: [
      { name: '机械维修工具箱', recipe: [{ name: '金属板', qty: 4, unit: '个' }, { name: '机械零件', qty: 4, unit: '个' }, { name: '废金属', qty: 4, unit: '个' }] },
      { name: '手摇/小型风力发电机', recipe: [{ name: '机械零件', qty: 4, unit: '个' }, { name: '铜线', qty: 4, unit: '根' }, { name: '金属板', qty: 3, unit: '个' }] },
      { name: '简易蒸馏净水器', recipe: [{ name: '金属板', qty: 4, unit: '个' }, { name: '玻璃', qty: 3, unit: '个' }, { name: '橡胶', qty: 3, unit: '个' }] },
      { name: '复合短弓/简易弩', recipe: [{ name: '木材', qty: 5, unit: '个' }, { name: '机械零件', qty: 3, unit: '个' }, { name: '绳索', qty: 3, unit: '根' }] },
      { name: '通用箭矢（×10）', recipe: [{ name: '木材', qty: 3, unit: '个' }, { name: '废金属', qty: 3, unit: '个' }, { name: '纤维', qty: 2, unit: '个' }] },
      { name: '载具铁皮装甲', recipe: [{ name: '金属板', qty: 8, unit: '个' }, { name: '机械零件', qty: 3, unit: '个' }, { name: '废金属', qty: 6, unit: '个' }] },
      { name: '简易种植箱', recipe: [{ name: '木材', qty: 6, unit: '个' }, { name: '塑料', qty: 4, unit: '个' }, { name: '干净水', qty: 2, unit: '瓶' }] }
    ]
  },
  {
    level: 5,
    title: '电气工作台',
    items: [
      { name: '基础蓄电池组', recipe: [{ name: '金属板', qty: 4, unit: '个' }, { name: '塑料', qty: 6, unit: '个' }, { name: '铜线', qty: 6, unit: '根' }, { name: '电子元件', qty: 3, unit: '个' }] },
      { name: '便携太阳能充电板', recipe: [{ name: '玻璃', qty: 6, unit: '个' }, { name: '电子元件', qty: 4, unit: '个' }, { name: '金属板', qty: 4, unit: '个' }, { name: '铜线', qty: 4, unit: '根' }] },
      { name: 'LED强光探照灯', recipe: [{ name: '玻璃', qty: 3, unit: '个' }, { name: '电子元件', qty: 3, unit: '个' }, { name: '铜线', qty: 4, unit: '根' }, { name: '塑料', qty: 3, unit: '个' }] },
      { name: '迷你保鲜冷藏箱', recipe: [{ name: '金属板', qty: 6, unit: '个' }, { name: '保温材料', qty: 5, unit: '个' }, { name: '电子元件', qty: 4, unit: '个' }, { name: '橡胶', qty: 3, unit: '个' }] },
      { name: '温控风扇/暖风机', recipe: [{ name: '金属板', qty: 4, unit: '个' }, { name: '机械零件', qty: 4, unit: '个' }, { name: '电子元件', qty: 3, unit: '个' }, { name: '铜线', qty: 4, unit: '根' }] },
      { name: '周边警报触发器', recipe: [{ name: '电子元件', qty: 3, unit: '个' }, { name: '铜线', qty: 5, unit: '根' }, { name: '机械零件', qty: 2, unit: '个' }, { name: '塑料', qty: 3, unit: '个' }] },
      { name: '强化急救医疗箱', recipe: [{ name: '塑料', qty: 4, unit: '个' }, { name: '布料', qty: 6, unit: '个' }, { name: '草药', qty: 6, unit: '份' }, { name: '消毒酒精', qty: 2, unit: '瓶' }] }
    ]
  },
  {
    level: 6,
    title: '精密制造台',
    items: [
      { name: '电动循环净水机', recipe: [{ name: '强化合金', qty: 4, unit: '个' }, { name: '精密零件', qty: 4, unit: '个' }, { name: '净水滤芯', qty: 3, unit: '个' }, { name: '橡胶', qty: 4, unit: '个' }] },
      { name: '合金破甲战刀/战斧', recipe: [{ name: '强化合金', qty: 6, unit: '个' }, { name: '精密零件', qty: 3, unit: '个' }, { name: '皮革', qty: 3, unit: '张' }, { name: '金属板', qty: 4, unit: '个' }] },
      { name: '短波应急电台/收音机', recipe: [{ name: '电子元件', qty: 6, unit: '个' }, { name: '精密零件', qty: 4, unit: '个' }, { name: '铜线', qty: 6, unit: '根' }, { name: '塑料', qty: 5, unit: '个' }] },
      { name: '载具扩容储物舱', recipe: [{ name: '强化合金', qty: 8, unit: '个' }, { name: '金属板', qty: 10, unit: '个' }, { name: '机械零件', qty: 6, unit: '个' }, { name: '橡胶', qty: 4, unit: '个' }] },
      { name: '电动多功能烹饪台', recipe: [{ name: '强化合金', qty: 4, unit: '个' }, { name: '电子元件', qty: 5, unit: '个' }, { name: '玻璃', qty: 4, unit: '个' }, { name: '铜线', qty: 5, unit: '根' }] },
      { name: '工业密封修补胶组', recipe: [{ name: '橡胶', qty: 8, unit: '个' }, { name: '塑料', qty: 6, unit: '个' }, { name: '保温材料', qty: 4, unit: '个' }, { name: '化学溶剂', qty: 3, unit: '瓶' }] },
      { name: '过滤式防毒面罩', recipe: [{ name: '橡胶', qty: 5, unit: '个' }, { name: '净水滤芯', qty: 3, unit: '个' }, { name: '玻璃', qty: 2, unit: '个' }, { name: '防割纤维', qty: 3, unit: '个' }] }
    ]
  },
  {
    level: 7,
    title: '重工改装台',
    items: [
      { name: '载具复合合金装甲', recipe: [{ name: '强化合金', qty: 12, unit: '个' }, { name: '金属板', qty: 15, unit: '个' }, { name: '保温材料', qty: 8, unit: '个' }, { name: '精密零件', qty: 6, unit: '个' }, { name: '橡胶', qty: 6, unit: '个' }] },
      { name: '自动水培种植架', recipe: [{ name: '强化合金', qty: 6, unit: '个' }, { name: '玻璃', qty: 8, unit: '个' }, { name: '电子元件', qty: 6, unit: '个' }, { name: '净水滤芯', qty: 3, unit: '个' }, { name: '塑料', qty: 10, unit: '个' }] },
      { name: '便携环境气象探测仪', recipe: [{ name: '高密电路板', qty: 2, unit: '个' }, { name: '光学镜片', qty: 3, unit: '个' }, { name: '电子元件', qty: 6, unit: '个' }, { name: '精密零件', qty: 4, unit: '个' }, { name: '储能电芯', qty: 2, unit: '个' }] },
      { name: '重型复合弩/气动发射器', recipe: [{ name: '强化合金', qty: 8, unit: '个' }, { name: '精密零件', qty: 8, unit: '个' }, { name: '橡胶', qty: 6, unit: '个' }, { name: '液压组件', qty: 2, unit: '个' }] },
      { name: '全气候恒温空调', recipe: [{ name: '强化合金', qty: 6, unit: '个' }, { name: '精密零件', qty: 6, unit: '个' }, { name: '高密电路板', qty: 2, unit: '个' }, { name: '保温材料', qty: 8, unit: '个' }, { name: '铜线', qty: 8, unit: '根' }] },
      { name: '大容量工业冷库', recipe: [{ name: '强化合金', qty: 10, unit: '个' }, { name: '保温材料', qty: 12, unit: '个' }, { name: '高密电路板', qty: 2, unit: '个' }, { name: '橡胶', qty: 8, unit: '个' }, { name: '铜线', qty: 8, unit: '根' }] },
      { name: '战术防刺防弹背心', recipe: [{ name: '防割纤维', qty: 8, unit: '个' }, { name: '强化合金', qty: 6, unit: '个' }, { name: '皮革', qty: 6, unit: '张' }, { name: '布料', qty: 8, unit: '个' }] }
    ]
  },
  {
    level: 8,
    title: '战备工程台',
    items: [
      { name: '重型工业储能电池柜', recipe: [{ name: '储能电芯', qty: 6, unit: '个' }, { name: '高密电路板', qty: 4, unit: '个' }, { name: '强化合金', qty: 10, unit: '个' }, { name: '铜线', qty: 12, unit: '根' }, { name: '保温材料', qty: 6, unit: '个' }] },
      { name: '自动化警戒发射器', recipe: [{ name: '特种合金', qty: 8, unit: '个' }, { name: '精密零件', qty: 10, unit: '个' }, { name: '高密电路板', qty: 4, unit: '个' }, { name: '工业传感器', qty: 3, unit: '个' }, { name: '伺服电机', qty: 2, unit: '个' }] },
      { name: '全封闭防化防寒服', recipe: [{ name: '防割纤维', qty: 10, unit: '个' }, { name: '橡胶', qty: 10, unit: '个' }, { name: '保温材料', qty: 10, unit: '个' }, { name: '净水滤芯', qty: 4, unit: '个' }, { name: '玻璃', qty: 3, unit: '个' }] },
      { name: '战地外伤应急套件', recipe: [{ name: '特效止血剂', qty: 3, unit: '支' }, { name: '抗生素', qty: 3, unit: '盒' }, { name: '消毒酒精', qty: 5, unit: '瓶' }, { name: '布料', qty: 10, unit: '个' }, { name: '精密零件', qty: 2, unit: '个' }] },
      { name: '液压重型抢修工作臂', recipe: [{ name: '特种合金', qty: 10, unit: '个' }, { name: '液压组件', qty: 6, unit: '个' }, { name: '伺服电机', qty: 4, unit: '个' }, { name: '精密零件', qty: 8, unit: '个' }, { name: '金属板', qty: 12, unit: '个' }] },
      { name: '军规夜视/热成像仪', recipe: [{ name: '光学镜片', qty: 5, unit: '个' }, { name: '工业传感器', qty: 3, unit: '个' }, { name: '高密电路板', qty: 3, unit: '个' }, { name: '电子元件', qty: 8, unit: '个' }, { name: '特种合金', qty: 3, unit: '个' }] },
      { name: '高效节能动力调校套件', recipe: [{ name: '特种合金', qty: 8, unit: '个' }, { name: '精密零件', qty: 10, unit: '个' }, { name: '高密电路板', qty: 3, unit: '个' }, { name: '液压组件', qty: 4, unit: '个' }, { name: '铜线', qty: 10, unit: '根' }] }
    ]
  },
  {
    level: 9,
    title: '终极生存工坊',
    items: [
      { name: '多能源混合微电网中枢', recipe: [{ name: '储能电芯', qty: 12, unit: '个' }, { name: '高密电路板', qty: 8, unit: '个' }, { name: '铜线', qty: 20, unit: '根' }, { name: '特种合金', qty: 12, unit: '个' }, { name: '玻璃', qty: 12, unit: '个' }, { name: '工业传感器', qty: 4, unit: '个' }] },
      { name: '空气制水与净水循环站', recipe: [{ name: '特种合金', qty: 12, unit: '个' }, { name: '净水滤芯', qty: 10, unit: '个' }, { name: '高效换热管', qty: 6, unit: '根' }, { name: '高密电路板', qty: 5, unit: '个' }, { name: '精密零件', qty: 10, unit: '个' }, { name: '橡胶', qty: 10, unit: '个' }] },
      { name: '全密封正压防灾舱模块', recipe: [{ name: '特种合金', qty: 16, unit: '个' }, { name: '防弹陶瓷', qty: 8, unit: '块' }, { name: '保温材料', qty: 15, unit: '个' }, { name: '橡胶', qty: 12, unit: '个' }, { name: '净水滤芯', qty: 6, unit: '个' }, { name: '液压组件', qty: 4, unit: '个' }] },
      { name: '便携战地手术与监护台', recipe: [{ name: '高密电路板', qty: 6, unit: '个' }, { name: '特种合金', qty: 10, unit: '个' }, { name: '工业传感器', qty: 4, unit: '个' }, { name: '玻璃', qty: 6, unit: '个' }, { name: '特效止血剂', qty: 6, unit: '支' }, { name: '抗生素', qty: 6, unit: '盒' }] },
      { name: '全向防卫与气象预警雷达', recipe: [{ name: '工业传感器', qty: 8, unit: '个' }, { name: '高密电路板', qty: 8, unit: '个' }, { name: '光学镜片', qty: 6, unit: '个' }, { name: '特种合金', qty: 12, unit: '个' }, { name: '伺服电机', qty: 4, unit: '个' }, { name: '铜线', qty: 15, unit: '根' }] },
      { name: '全封闭生态微气候温室', recipe: [{ name: '特种合金', qty: 10, unit: '个' }, { name: '玻璃', qty: 16, unit: '个' }, { name: '高效换热管', qty: 6, unit: '根' }, { name: '高密电路板', qty: 5, unit: '个' }, { name: '净水滤芯', qty: 6, unit: '个' }, { name: '储能电芯', qty: 4, unit: '个' }] }
    ]
  }
];

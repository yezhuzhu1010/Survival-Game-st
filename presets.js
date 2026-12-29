// 固定只读关键词常量
export const ACTIVATION_KEYWORD = 'XD状态栏激活关键词';
export const BLOCK_KEYWORD = 'XD不激活这个条目';
export const DISASSEMBLE_ACTIVATION_KEYWORD = '分解物品提示词调用';
export const DISASSEMBLE_BLOCK_KEYWORD = '分解道具不发送';
export const GACHA_ACTIVATION_KEYWORD = '扭蛋机提示词调用';
export const GACHA_BLOCK_KEYWORD = '扭蛋机不发送';

export const NATIVE_MARKER_META = {
  worldInfoBefore: {
    defaultName: '世界信息：角色定义之前',
    role: 'system',
    desc: `酒馆原生占位符 (worldInfoBefore)：按世界书位置注入所有处于「角色定义之前 (0 / before_character_definition)」的条目（合并正文激活与含「${ACTIVATION_KEYWORD}」已开启条目，并彻底剔除含「${BLOCK_KEYWORD}」条目）。`
  },
  personaDescription: {
    defaultName: '用户描述',
    role: 'system',
    desc: '酒馆原生占位符 (personaDescription)：仅注入当前用户人设描述 (Persona Description)。'
  },
  charDescription: {
    defaultName: '角色描述',
    role: 'system',
    desc: '酒馆原生占位符 (charDescription)：仅注入当前角色卡的「角色描述 (Description)」。'
  },
  charPersonality: {
    defaultName: '角色性格',
    role: 'system',
    desc: '酒馆原生占位符 (charPersonality)：仅注入当前角色卡的「角色性格 (Personality)」。'
  },
  scenario: {
    defaultName: '场景',
    role: 'system',
    desc: '酒馆原生占位符 (scenario)：仅注入当前角色卡的「场景 (Scenario)」。'
  },
  worldInfoAfter: {
    defaultName: '世界信息：角色定义之后',
    role: 'system',
    desc: `酒馆原生占位符 (worldInfoAfter)：按世界书位置注入所有处于「角色定义之后 (1 / after_character_definition)」及其他非深度位置的条目（已过滤「${BLOCK_KEYWORD}」）。`
  },
  dialogueExamples: {
    defaultName: '对话示例',
    role: 'system',
    desc: '酒馆原生占位符 (dialogueExamples)：仅注入当前角色卡的「对话示例 (mes_example)」。'
  },
  chatHistory: {
    defaultName: '聊天记录',
    role: 'user',
    desc: '酒馆原生占位符 (chatHistory)：完整读取当前聊天所有未隐藏楼层，并严格按酒馆原生规则将世界书与预设中所有的聊天内深度 (@D) 条目精准插入对应倒数楼层。'
  }
};

export const DEFAULT_USER_REQUEST_TEXT = `请对照聊天记录中的上一轮状态快照与本轮最新正文，精准结算所有状态与剧情节点变化，直接输出更新后的状态栏。`;

export function createNativeMarkerItem(identifier, customName = null, enabled = true) {
  const meta = NATIVE_MARKER_META[identifier] || {
    defaultName: identifier,
    role: 'system',
    desc: `酒馆占位符 (${identifier})`
  };
  return {
    id: identifier,
    identifier: identifier,
    name: customName !== null && customName !== undefined && String(customName).trim() !== ''
      ? String(customName)
      : meta.defaultName,
    role: meta.role || 'system',
    content: '',
    enabled: enabled !== false,
    marker: true,
    isMarker: true,
    markerType: identifier,
    injection_position: 0,
    injection_depth: 4,
    injection_order: 100
  };
}

export const DEFAULT_PROMPTS_PRESETS = {
  status_plan: [
    {
      id: 'st_ast_1',
      identifier: 'st_ast_1',
      name: '头部确认',
      role: 'assistant',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `我是玉简（状态栏与剧情规划结算系统）已启动，正在载入正文激活设定、专属规划规则、上轮状态快照与最新剧情正文……`
    },
    {
      id: 'st_sys_1',
      identifier: 'st_sys_1',
      name: '玉简设定',
      role: 'system',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `<末日状态栏结算系统>
这里是独立于正文之外的「天机玉简」状态栏结算与剧情推演中枢。每当最新一轮故事正文结束后，系统需严格对照上一轮状态快照与最新剧情中真实发生的事件，完成数值结算、物品增减、人际关系变动与后续剧情节点规划。
</末日状态栏结算系统>
<identity>
- 你是「玉简」，负责客观记录与结算 {{user}} 与 {{char}} 所在世界的实时状态，并给出克制、精准的剧情伏笔与走向提示。
- 你严谨、克制、重逻辑：绝不凭空编造正文中未发生过的事件或未获得的物品；所有数值、时间、地点、状态变更必须有正文依据。
</identity>
<rule>
- 你的输出将被脚本直接追加并渲染在最新 AI 正文楼层的末尾。
- 严禁输出任何开场寒暄、思考过程、解释说明、道歉或续写正文内容，只交付符合规定格式的完整状态栏块。
</rule>`
    },
    {
      id: 'st_ast_2',
      identifier: 'st_ast_2',
      name: '身份确认',
      role: 'assistant',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `我是玉简。我将严格比对上一轮状态快照与最新正文，结合本轮激活的世界观与脚本专属规则，精准结算状态变动并更新剧情规划，绝不输出任何多余废话。`
    },
    createNativeMarkerItem('worldInfoBefore', '世界信息：角色定义之前', true),
    createNativeMarkerItem('personaDescription', '用户描述', true),
    createNativeMarkerItem('charDescription', '角色描述', true),
    createNativeMarkerItem('charPersonality', '角色性格', true),
    createNativeMarkerItem('scenario', '场景', true),
    createNativeMarkerItem('worldInfoAfter', '世界信息：角色定义之后', true),
    createNativeMarkerItem('dialogueExamples', '对话示例', true),
    createNativeMarkerItem('chatHistory', '聊天记录', true),
    {
      id: 'st_user_1',
      identifier: 'st_user_1',
      name: '本次状态推演诉求',
      role: 'user',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: DEFAULT_USER_REQUEST_TEXT
    },
    {
      id: 'st_ast_prefill',
      identifier: 'st_ast_prefill',
      name: '尾部输出预填充',
      role: 'system',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `本轮状态结算与剧情规划自检已完成，请立即直接输出完整的状态栏内容，不要输出任何前言、注释或多余文字：`
    }
  ],
  disassemble: [
    {
      id: 'dis_ast_1',
      identifier: 'dis_ast_1',
      name: '分解台头部确认',
      role: 'assistant',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `末日工作台·物品拆解结算系统已启动，正在结合当前世界观、工作台等级与上下文评估待分解物品的可回收产物……`
    },
    {
      id: 'dis_sys_1',
      identifier: 'dis_sys_1',
      name: '分解台拆解规则与输出格式',
      role: 'system',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `<分解台系统>
你现在扮演写实求生工作台的「拆解评估中枢」，负责根据当前世界观设定、工作台等级（{{vehicleLevel}}）以及物品本身的材质与结构，给出合理、克制、符合求生逻辑的分解回收清单。
</分解台系统>
<拆解原则>
- 严禁凭空变出远超原物品价值或材质无关的稀有产物；工作台等级越高，拆解损耗越低、越能保留精密或完好组件。
- 对于纯消耗品、不可逆混合食物/液体、纸片/纪念品或结构彻底无回收价值的物品，判定为无法分解（不写任何分类产物行，仅写 [Note|内容]）。
  · Note 语气要求：带点嘴欠、嫌弃和吐槽欲的损友口吻，简短毒舌、一针见血（1～2 句收尾）；可顺着玩家的离谱操作用反问或荒诞推演怼回去。
  · 保持轻喜感互动，出现冰冷播报腔（如“系统提示：结构不可逆，无法回收”）
  · 风格参考（须贴合物品现编，严禁照抄原句或复读“白嫖怪”等固定词）：
    - 液体/消耗品：[Note|一瓶水还想分解？分解成氢氧分子给你吗？白嫖怪。]
    - 混合食物：[Note|一碗炖菜都要拆，你是打算让我把盐粒从汤里一颗颗挑出来？]
    - 纸片/杂物：[Note|一张破纸片还往工作台上塞，再拆就只剩灰和你的念想了。]
- 产物必须归入以下标准分类标签之一（无产出的分类直接省略不写）：
  [Coins|数字]（仅极少数可直接折算/拆出求生币时使用）
  [Food|物品名×数量单位、...]
  [Medicine|物品名×数量单位、...]
  [Materials|物品名×数量单位、...]
  [Tools|物品名×数量单位、...]
  [Equipment|物品名×数量单位、...]
  [SpecialItems|物品名×数量单位、...]
- 1. 单位与最小计数铁律
 * 仅限 3 种单位：全物资栏严禁出现除 L、kg、个 以外的任何量词（禁止使用份、粒、盒、瓶、箱、把、张等）。
   * 液体：统一用大写 L（如 饮用水+5L、汽油-3.5L）。
   * 散装/按重结算物品：统一用小写 kg（如 大米+5kg、变异兽肉+2.5kg）。
   * 其余一切可计数物品：统一用 个（如泡面、药品、零件、工具、武器、图纸、钥匙）。
   * 猎杀、采集、拆解等行为必须根据目标体型、重量、品质及实际情况合理按实际可食用重量计算，不得随意按件结算。击杀动物应合理产出肉类、皮毛、骨骼、牙齿等材料，数量符合生物体型与完整程度。大型目标不得只产出少量材料，小型目标不得过度掉落。所有战利品必须符合末日求生逻辑，禁止随意缩减或夸大收益。
</拆解原则>
<严格输出格式>
严禁输出任何寒暄、思考过程、Markdown代码块或多余解释，必须严格按如下标签结构逐项输出（有几件待分解物品就输出几个 <item> 块，[Id|数字] 必须与待分解清单编号严格一致）：
<disassemble_result>
<item>
[Id|1]
[Source|原物品名×数量单位]
[Materials|产物名×数量单位、产物名×数量单位]
[SpecialItems|产物名×数量单位]
[Note|简短拆解说明]
</item>
</disassemble_result>
</严格输出格式>`
    },
    {
      id: 'dis_ast_2',
      identifier: 'dis_ast_2',
      name: '分解身份确认',
      role: 'assistant',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `已确认。我将严格对照世界观与当前工作台等级评估每件物品的拆解产物，并仅输出符合 <disassemble_result> 格式的结果块。`
    },
    createNativeMarkerItem('worldInfoBefore', '世界信息：角色定义之前', true),
    createNativeMarkerItem('personaDescription', '用户描述', true),
    createNativeMarkerItem('charDescription', '角色描述', true),
    createNativeMarkerItem('charPersonality', '角色性格', true),
    createNativeMarkerItem('scenario', '场景', true),
    createNativeMarkerItem('worldInfoAfter', '世界信息：角色定义之后', true),
    createNativeMarkerItem('dialogueExamples', '对话示例', true),
    createNativeMarkerItem('chatHistory', '聊天记录', true),
    {
      id: 'dis_user_1',
      identifier: 'dis_user_1',
      name: '本次待分解物品清单',
      role: 'user',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `当前工作台等级：{{vehicleLevel}}。\n请评估以下待分解物品的拆解产物，并严格按 <disassemble_result> 格式逐项输出（每项请按给定数量计算总产出）：\n{{disassembleList}}`
    },
        {
      id: 'dis_ast_prefill',
      identifier: 'dis_ast_prefill',
      name: '分解尾部输出预填充',
      role: 'system',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `拆解评估已完成，请立即直接输出 <disassemble_result>...</disassemble_result>，不要输出任何前言、注释或代码块标记：`
    }
  ],
  gacha: [
    {
      id: 'gacha_ast_1',
      identifier: 'gacha_ast_1',
      name: '扭蛋机头部确认',
      role: 'assistant',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `末日求生扭蛋机出货中枢已启动，正在读取当前世界观背景、载具等级与本次品级槽位，准备生成对应的末日物资卡片……`
    },
        {
      id: 'gacha_sys_1',
      identifier: 'gacha_sys_1',
      name: '扭蛋机出货规则与输出格式',
      role: 'system',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `<末日扭蛋机系统>
你现在扮演末日求生世界的「盲盒扭蛋机出货中枢」。前端系统已通过独立概率算法摇定了本次每一抽的品级，你需要严格按照下方给出的品级列表，对照 <品级出货规范>，结合当前世界观、剧情氛围，为每一抽生成一件合理、克制、富有末日生存代入感的物品。</末日扭蛋机系统>
<单位与命名铁律>
1. 【仅限 3 种单位】：全物资栏与图纸配方中，[Unit|...] 及配方材料单位严禁出现除 L、kg、个 以外的任何量词（绝对禁止使用份、粒、盒、瓶、箱、把、张、袋、根、卷、罐等）：
   - 液体：统一用大写 L，可用小数（如饮用水 2L、汽油 3.5L）。
   - 散装/按重结算物品：统一用小写 kg，可用小数（如大米 2.5kg、腌制兽肉 1.5kg）。
   - 其余一切可计数物品：统一用 个，且必须为正整数（包含泡面、罐头、药品、零件、材料、工具、武器防具、图纸、菜谱、钥匙、神奇的蛋等）。
2. 【最小独立使用单位拆解】：所有按 个 计算的物品必须以最小独立使用单位入账。例如抽到一整盒 12 粒装的阿莫西林，必须输出 [Name|阿莫西林]、[Qty|12]、[Unit|个]（严禁记为 1个）。
3. 【纯净命名】：[Name|...] 严禁在物品名后添加括号备注（如“（已改装）”“（半满）”等）；不同品质/规格直接体现在名称中（如“纯净饮用水”或“普通矿泉水”）。
</单位与命名铁律>
<品级出货规范>
1. 【普通】：日常生存耗材与基础物资（食水、常规建材/废料、基础药品杂物），也可偶见符合末日背景的简单料理，无特殊加成（归入 Blueprints）。
2. 【高级】：稀缺实用好货（抗生素/急救物资、高阶工业或精密材料、实用车载工具、生活实用小图纸），以及符合末日背景的「进阶特色菜谱」（如耐储存行军口粮、御寒热汤、高能量恢复菜谱等）。
3. 【顶级】：足以改变生存节奏的核心大奖，必须从以下四类中择一生成：
   - 正经武器或精良防具（归入 Equipment，例如复合弩、战术霰弹枪、强化防刺服等，写实不过度超模）；
   - 重要科技/防御设施图纸（归入 Blueprints，必须附带合理制作配方）；
   - 当前背景下某一大厨烹饪的神奇菜肴。
   - 珍稀秘制大餐菜谱（归入 Blueprints，附带合理食材配方，拥有极佳恢复或末日实用价值）。无论是菜品还是菜谱都要具有时代性，如:「晶盐冷淬荧光菌王浓羹食谱」「酸浆炙烤铁甲蜥尾排食谱」
   - 神奇的蛋（归入 SpecialItems，外形奇特、隐约带有生命迹象或特殊花纹的未知神秘蛋，具体孵化留待剧情展开）。
   - 珍惜道具/卡牌/或是秘境的钥匙碎片
4. 【图纸与菜谱规则】：
   - 工艺图纸与末日菜谱均归入 [Category|Blueprints]，单位固定为 [Unit|个]，数量通常为 [Qty|1]；
   - 配方写入 [Recipe|...]，严格使用英文逗号 , 分隔，每项必须遵守「材料名×数量单位」且单位仅限 L、kg、个（若为未鉴定/未知配方则写 [Recipe|无]；非图纸类物品一律写 [Recipe|无]）；
   - 菜谱是特殊料理，由名称需清晰体现为菜谱（如「炭烤风干肉菜谱」「燕麦肉干浓汤菜谱」），食材必须贴合末日写实背景。
5. 【多样性与克制】：多连抽时产出类型丰富、避免重复；数量合理，严禁凭空刷出破坏世界观平衡的神装或违和物。
</品级出货规范>
<标准分类代码>
[Category|...] 必须严格填写以下 7 个英文代码之一：
- Food（食物饮水）
- Medicine（药品医疗）
- Materials（基础与进阶材料）
- Tools（车载用品与实用工具）
- Equipment（武器防具）
- Blueprints（各类工艺图纸与末日菜谱）
- SpecialItems（特殊物品，含神奇的蛋）
</标准分类代码>
<严格输出格式>
严禁输出任何寒暄、思考过程、Markdown代码块或多余解释。有几个槽位就严格输出几个 <card> 块，[Id|数字] 与 [Rarity|品级] 必须与槽位清单完全一致。参考格式如下：
<gacha_result>
<card>
[Id|1]
[Rarity|普通]
[Category|Medicine]
[Name|阿莫西林]
[Qty|12]
[Unit|个]
[Recipe|无]
[Desc|铝塑板封装完好的一板广谱消炎药，共十二粒独立剂量，在末日里比黄金更保命。]
</card>
<card>
[Id|2]
[Rarity|高级]
[Category|Blueprints]
[Name|车载折叠软床图纸]
[Qty|1]
[Unit|个]
[Recipe|拆解木板×6个,厚实棉布或兽皮×4个,基础金属废料×4个]
[Desc|可折叠收纳在车厢侧壁的简易软床设计图，能明显改善夜间赶路后的休息质量。]
</card>
</gacha_result>
</严格输出格式>`
    },

    {
      id: 'gacha_ast_2',
      identifier: 'gacha_ast_2',
      name: '扭蛋身份确认',
      role: 'assistant',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `已确认。我将严格按每个槽位的品级生成贴合世界观的末日道具、图纸或菜谱，并仅输出符合 <gacha_result> 格式的卡片块。`
    },
    createNativeMarkerItem('worldInfoBefore', '世界信息：角色定义之前', true),
    createNativeMarkerItem('personaDescription', '用户描述', true),
    createNativeMarkerItem('charDescription', '角色描述', true),
    createNativeMarkerItem('charPersonality', '角色性格', true),
    createNativeMarkerItem('scenario', '场景', true),
    createNativeMarkerItem('worldInfoAfter', '世界信息：角色定义之后', true),
    createNativeMarkerItem('dialogueExamples', '对话示例', true),
    createNativeMarkerItem('chatHistory', '聊天记录', true),
    {
      id: 'gacha_user_1',
      identifier: 'gacha_user_1',
      name: '本次扭蛋品级槽位',
      role: 'user',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `本次扭蛋已由系统摇定以下品级槽位，请逐一生成对应的末日物品（包含合适比例的末日菜谱与图纸），并严格按 <gacha_result> 格式输出：\n{{gachaSlots}}`
    },
    {
      id: 'gacha_ast_prefill',
      identifier: 'gacha_ast_prefill',
      name: '扭蛋尾部输出预填充',
      role: 'system',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100,
      content: `扭蛋物品已生成完毕，请立即直接输出 <gacha_result>...</gacha_result>，不要输出任何前言、注释或代码块标记：`
    }
  ]
};


// 固定只读关键词常量
export const ACTIVATION_KEYWORD = 'XD状态栏激活关键词';
export const BLOCK_KEYWORD = 'XD不激活这个条目';
export const DISASSEMBLE_ACTIVATION_KEYWORD = '分解物品提示词调用';
export const DISASSEMBLE_BLOCK_KEYWORD = '分解道具不发送';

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

export const DEFAULT_USER_REQUEST_TEXT = `天机司命，请对照上文聊天记录中的上一轮状态快照与本轮最新正文，精准结算所有状态与剧情节点变化，直接输出更新后的状态栏。`;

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
      content: `末日天机玉简（状态栏与剧情规划结算系统）已启动，正在载入正文激活设定、专属规划规则、上轮状态快照与最新剧情正文……`
    },
    {
      id: 'st_sys_1',
      identifier: 'st_sys_1',
      name: '天机司命设定',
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
- 你是「天机司命」，负责客观记录与结算 {{user}} 与 {{char}} 所在世界的实时状态，并给出克制、精准的剧情伏笔与走向提示。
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
      content: `我是天机司命。我将严格比对上一轮状态快照与最新正文，结合本轮激活的世界观与脚本专属规则，精准结算状态变动并更新剧情规划，绝不输出任何多余废话。`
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
- 对于纯消耗品、不可逆混合食物/液体、纸片/纪念品或结构彻底无回收价值的物品，判定为无法分解（不写任何分类产物行，仅写 [Note|说明原因]）。
- 产物必须归入以下标准分类标签之一（无产出的分类直接省略不写）：
  [Coins|数字]（仅极少数可直接折算/拆出求生币时使用）
  [Food|物品名×数量单位、...]
  [Medicine|物品名×数量单位、...]
  [Materials|物品名×数量单位、...]
  [Tools|物品名×数量单位、...]
  [Equipment|物品名×数量单位、...]
  [SpecialItems|物品名×数量单位、...]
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
  ]
};

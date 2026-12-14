import type { ContextKey } from './protocol'
import type { Locale } from './i18n'

export const categoryNames: Record<Locale, Record<ContextKey, string>> = {
  en: {
    checkpoint: 'Checkpoint', systemMessage: 'System messages',
    system: 'Base instructions', developer: 'Developer', project: 'Project rules', skills: 'Skills',
    environment: 'Environment', user: 'User', assistant: 'Assistant', arguments: 'Tool inputs', results: 'Tool results',
    definitions: 'Tool definitions', images: 'Images', reasoning: 'Reasoning', summary: 'Summary', other: 'Unclassified'
  },
  'zh-CN': {
    checkpoint: '检查点', systemMessage: '系统消息',
    system: '基础指令', developer: '开发者指令', project: '工程规则', skills: '技能说明',
    environment: '环境与权限', user: '用户消息', assistant: '助手回复', arguments: '工具参数', results: '工具结果',
    definitions: '工具定义', images: '图片', reasoning: '推理', summary: '压缩摘要', other: '未分类'
  },
  'zh-TW': {
    checkpoint: '檢查點', systemMessage: '系統訊息',
    system: '基礎指令', developer: '開發者指令', project: '專案規則', skills: '技能說明',
    environment: '環境與權限', user: '使用者訊息', assistant: '助理回覆', arguments: '工具參數', results: '工具結果',
    definitions: '工具定義', images: '圖片', reasoning: '推理', summary: '壓縮摘要', other: '未分類'
  }
}

export const analysisCopy = {
  en: {
    estimate: 'Estimated categories · reported total', scaled: 'Estimates scaled to the reported total',
    tools: 'Tool usage', calls: 'Calls', tool: 'Tool', other: 'Other tools',
    scope: 'Retained inputs and results, including images. Counts reflect retained calls.',
    history: 'Compactions', before: 'Before', after: 'After', time: 'Time',
    boundary: 'Last reported tokens before each compaction and first report afterwards.'
  },
  'zh-CN': {
    estimate: '分类为估算值 · 总量取自用量报告', scaled: '分类估算已按上报总量等比缩放',
    tools: '工具占用排行', calls: '调用次数', tool: '工具', other: '其他工具',
    scope: '按保留的调用统计，估算量包含参数、结果和图片。',
    history: '上下文压缩', before: '压缩前', after: '压缩后', time: '时间',
    boundary: '取压缩前最后一次与压缩后首次上报的 token 数。'
  },
  'zh-TW': {
    estimate: '分類為估算值 · 總量取自用量報告', scaled: '分類估算已按回報總量等比縮放',
    tools: '工具占用排行', calls: '呼叫次數', tool: '工具', other: '其他工具',
    scope: '依保留的呼叫統計，估算量包含參數、結果和圖片。',
    history: '上下文壓縮', before: '壓縮前', after: '壓縮後', time: '時間',
    boundary: '取壓縮前最後一次與壓縮後首次回報的 token 數。'
  }
}

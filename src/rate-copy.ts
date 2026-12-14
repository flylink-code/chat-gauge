import type { Locale } from './i18n'
export const agyCopy = {
  en: {
    calls: 'Model calls', model: 'Last model', streaming: 'Model streaming time only', args: 'Args ≈ tok',
    ranking: 'Tool calls', scope: 'Sorted by calls since the latest checkpoint or session start. Estimates cover arguments only.',
    estimate: 'Estimated from logged steps since the latest checkpoint or session start',
    scaled: 'Step estimates scaled to the context total',
    unavailable: 'Context estimates need a complete log matching this turn’s final model call.'
  },
  'zh-CN': {
    calls: '模型调用次数', model: '末次调用模型', streaming: '仅计模型流式输出时间', args: '参数 ≈ tok',
    ranking: '工具调用排行', scope: '按最近检查点或会话开始以来的调用次数排序，估算量仅含工具参数。',
    estimate: '按最近检查点或会话开始以来的日志估算', scaled: '日志分类估算已按上下文总量等比缩放',
    unavailable: '分类估算需要与本轮末次模型调用匹配的完整日志。'
  },
  'zh-TW': {
    calls: '模型呼叫次數', model: '末次呼叫模型', streaming: '僅計模型串流輸出時間', args: '參數 ≈ tok',
    ranking: '工具呼叫排行', scope: '依最近檢查點或對話開始以來的呼叫次數排序，估算量僅含工具參數。',
    estimate: '依最近檢查點或對話開始以來的紀錄估算', scaled: '分類估算已按上下文總量等比縮放',
    unavailable: '分類估算需要與本輪末次模型呼叫相符的完整紀錄。'
  }
}
export const codexCopy = {
  en: {
    first: 'First token latency', effort: 'Reasoning effort', responses: 'Model responses',
    turn: 'Last turn', thread: 'Thread', cached: 'Cached input', fresh: 'Uncached input', reasoning: 'Reasoning output', total: 'Total'
  },
  'zh-CN': {
    first: '首 token 延迟', effort: '推理强度', responses: '模型响应次数',
    turn: '最近一轮', thread: '会话累计', cached: '缓存读取', fresh: '非缓存输入', reasoning: '推理输出', total: '总用量'
  },
  'zh-TW': {
    first: '首 token 延遲', effort: '推理強度', responses: '模型回應次數',
    turn: '最近一輪', thread: '對話累計', cached: '快取讀取', fresh: '非快取輸入', reasoning: '推理輸出', total: '總用量'
  }
}

export const rateCopy: Record<Locale, {message: string; turn: string; elapsed: string; finished: string; decode: string; decodeNote: string; firstToken: string}> = {
  en: { message: 'Last completed message · wall-clock average', turn: 'Last completed turn · includes tool time', elapsed: 'Turn duration', finished: 'Completed',
    decode: 'Decode speed', decodeNote: 'Model streaming only · excludes first-token wait and tools · {n} calls', firstToken: 'First token (median)' },
  'zh-CN': { message: '最近一条完成消息 · 按消息耗时平均', turn: '最近一个完成轮次 · 含工具耗时', elapsed: '整轮耗时', finished: '完成于',
    decode: '解码速度', decodeNote: '仅模型流式输出 · 不含首 token 等待与工具 · {n} 次调用', firstToken: '首 token 延迟（中位数）' },
  'zh-TW': { message: '最近一則完成訊息 · 按訊息耗時平均', turn: '最近一個完成輪次 · 含工具耗時', elapsed: '整輪耗時', finished: '完成於',
    decode: '解碼速度', decodeNote: '僅模型串流輸出 · 不含首 token 等待與工具 · {n} 次呼叫', firstToken: '首 token 延遲（中位數）' }
}

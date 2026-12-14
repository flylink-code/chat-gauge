import type { Locale } from './i18n'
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

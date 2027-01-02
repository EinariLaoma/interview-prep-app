import bank from '../data/questions.json' with { type: 'json' }

export const banks = bank as unknown as Record<string, [string, string, string][]>
const shuffle = <T,>(a: T[]) => a.map(v => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map(x => x[1])
/** 不依赖 AI 的出题：开场 + 方向专业题 + 按岗位技能追问 + 符合资历的题 + 反问。年限没填时按招聘类型猜。 */
export function pickQuestions(family: string, kind: string, tags: string[], years = -1) {
  const item = ([q, topic, tip]: [string, string, string]) => ({ q, topic, tip, answer: '', feedback: '' }), common = banks['通用'], campus = /校招|实习/.test(kind) && !kind.includes('社招')
  const mine = years >= 8 ? [...shuffle(banks['带人']).slice(0, 2), ...shuffle(banks['资深']).slice(0, 1)] : years >= 5 ? [...shuffle(banks['资深']).slice(0, 2), ...shuffle([...banks['带人'], ...banks['跳槽']]).slice(0, 1)] : years >= 1 ? [...shuffle(banks['跳槽']).slice(0, 2), ...shuffle(common.slice(1, -1)).slice(0, 1)] : campus || years === 0 ? shuffle(banks['校招']).slice(0, 2) : shuffle(common.slice(1, -1)).slice(0, 2)
  return [common[0], ...shuffle(banks[family] ?? []).slice(0, 3), ...tags.slice(0, 2).map(t => ['岗位要求里写了“' + t + '”。讲一次你用它解决实际问题的经历。', '技能', '先说当时的问题，再说你具体怎么用、怎么判断有效。没用过就说最接近的经验和你打算怎么补。'] as [string, string, string]),
    ...mine, common.at(-1)!].map(item)
}

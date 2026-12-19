// 早操模块关键逻辑单测（PRD 8.9 S1 / E2）
// ------------------------------------------------------------
// 为什么测这两个函数：
//   1. progressText —— 分母算错会让「5/5」永远到不了，或把节假日算成漏填；
//   2. tally       —— 合并成一个 24 之后，管理员无法判断是哪个班没交。
// 两者都是纯函数，从源码抽取求值，测的是真实实现。
// 运行：node tests/morning.test.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const util = fs.readFileSync(path.join(dir, '..', 'src', 'lib', 'util.js'), 'utf8')

// util.js 是 IIFE，内部函数通过 window.U 暴露。这里只抽需要的两个函数体，
// 并补上它们依赖的 weekdayCN。
function pick(name, src) {
  const m = src.match(new RegExp('function ' + name + '\\([\\s\\S]*?\\n  \\}'))
  if (!m) throw new Error('找不到函数实现：' + name)
  return m[0]
}

const weekdayCN = (s) => {
  const p = String(s).slice(0, 10).split('-').map(Number)
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]))
  return '周' + ['日', '一', '二', '三', '四', '五', '六'][d.getUTCDay()]
}

const factory = new Function('weekdayCN',
  pick('progressText', util) + '\n' + pick('tally', util) + '\nreturn { progressText, tally }')
const { progressText, tally } = factory(weekdayCN)

let pass = 0
let fail = 0
// 统一用序列化比较：progressText 返回字符串，tally 返回对象，
// 用 === 比对象永远是 false，会把正确实现误报成失败。
function t(name, actual, expect) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expect)
  if (a === e) { pass++; return }
  fail++
  console.error(`  ❌ ${name}\n     期望: ${e}\n     实际: ${a}`)
}

// ---- progressText ----
t('无 stat 不显示', progressText(null), '')
t('本周无任务（0/0）不显示', progressText({ due_days: 0, done_days: 0, missing: [] }), '')
t('全部完成',
  progressText({ due_days: 4, done_days: 4, missing: [] }),
  '本周已填 4/4 天，全部完成')
t('漏一天（PRD 8.9.3 场景）',
  progressText({ due_days: 2, done_days: 1, missing: ['2026-11-03'] }),
  '本周已填 1/2 天，周二未填')
t('漏两天',
  progressText({ due_days: 4, done_days: 2, missing: ['2026-11-05', '2026-11-06'] }),
  '本周已填 2/4 天，周四、周五未填')
t('漏了但没给日期时兜底',
  progressText({ due_days: 3, done_days: 1, missing: [] }),
  '本周已填 1/3 天，还有 2 天未填')
t('全部未填',
  progressText({ due_days: 1, done_days: 0, missing: ['2026-11-02'] }),
  '本周已填 0/1 天，周一未填')

// ---- tally ----
const rows = [
  { kind: 'checker_team', record: { expected: 24 } },
  { kind: 'class', record: { expected: 30 } },
  { kind: 'class', record: null },
  { kind: 'class', record: null },
]
const r1 = tally(rows)
t('检查组单独统计', r1.team, { done: 1, total: 1 })
t('班级单独统计', r1.cls, { done: 1, total: 3 })
t('空数组', tally([]), { cls: { done: 0, total: 0 }, team: { done: 0, total: 0 } })
t('null 安全', tally(null), { cls: { done: 0, total: 0 }, team: { done: 0, total: 0 } })

// 关键回归：两者绝不能合并成一个数字
const merged = r1.cls.done + r1.team.done
const total = r1.cls.total + r1.team.total
t('合并不等于分开（防止退回 24 合一）', merged + '/' + total, '2/4')

console.log(fail === 0
  ? `通过 ${pass}，失败 0\n✅ 早操进度与统计口径全部正确`
  : `通过 ${pass}，失败 ${fail}\n❌ 早操模块逻辑有误`)

process.exit(fail === 0 ? 0 : 1)

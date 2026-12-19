// 周次换算单测
// 用法: node tests/week.test.mjs
//
// 只测纯函数（weekNo / weekdayNo / weekStartOf / mondayOf），
// 不依赖浏览器环境，用 vm 加载真实的 src/lib/util.js 而不是复制一份算法。

import fs from 'node:fs'
import vm from 'node:vm'

// util.js 是挂在 window 上的 IIFE，这里造一个最小的 window 让它跑起来
const ctx = {
  window: {},
  console,
  Date,
  Math,
  String,
  Number,
  Array,
  Object,
  JSON,
  parseInt,
  parseFloat,
  isNaN,
}
ctx.globalThis = ctx
vm.createContext(ctx)
vm.runInContext(fs.readFileSync('src/lib/util.js', 'utf8'), ctx)

const U = ctx.window.U
if (!U) {
  console.error('❌ 没能从 util.js 里取到 window.U')
  process.exit(1)
}

const START = '2026-09-07' // 学期第一周周一（app_config.term_start_date）
let pass = 0
let fail = 0

function check(label, actual, expected) {
  const ok = String(actual) === String(expected)
  if (ok) {
    pass++
  } else {
    fail++
    console.log(`❌ ${label}: 期望 ${expected}，实际 ${actual}`)
  }
}

// ---- 周次 ----
check('开学第一天是第 1 周', U.weekNo(START, '2026-09-07'), 1)
check('开学第一周周日仍是第 1 周', U.weekNo(START, '2026-09-13'), 1)
check('第二天进入第 2 周', U.weekNo(START, '2026-09-14'), 2)
check('台账第八周周一', U.weekNo(START, '2026-10-26'), 8)
check('台账第八周周五', U.weekNo(START, '2026-10-30'), 8)
check('今天（11-06）是第 9 周', U.weekNo(START, '2026-11-06'), 9)
check('开学前一天是第 0 周', U.weekNo(START, '2026-09-06'), 0)
check('开学前两天是第 0 周', U.weekNo(START, '2026-09-05'), 0)

// ---- 星期 ----
check('2026-09-07 是周一', U.weekdayNo('2026-09-07'), 1)
check('2026-11-06 是周五', U.weekdayNo('2026-11-06'), 5)
check('2026-11-08 是周日', U.weekdayNo('2026-11-08'), 7)

// ---- 周一 / 周起点 ----
check('2026-11-06 的周一', U.mondayOf('2026-11-06'), '2026-11-02')
check('周日归到本周一', U.mondayOf('2026-11-08'), '2026-11-02')
check('周一是自己', U.mondayOf('2026-11-02'), '2026-11-02')

// ---- 周次 ↔ 周一 互为逆运算 ----
check('第 1 周的周一', U.weekStartOf(START, 1), '2026-09-07')
check('第 8 周的周一', U.weekStartOf(START, 8), '2026-10-26')
check('第 9 周的周一', U.weekStartOf(START, 9), '2026-11-02')

// 往返一致性：对第 1~20 周，周一算出的周次应回到原值
let roundTripFail = 0
for (let w = 1; w <= 20; w++) {
  const mon = U.weekStartOf(START, w)
  if (U.weekNo(START, mon) !== w) {
    roundTripFail++
    console.log(`❌ 第 ${w} 周往返不一致：周一=${mon}，算回=${U.weekNo(START, mon)}`)
  }
}
if (roundTripFail === 0) pass++
else fail += roundTripFail

// 一年内每一天：算出的周次对应的周一，不能晚于该日期
let dailyFail = 0
const d = new Date(Date.UTC(2026, 8, 7))
for (let i = 0; i < 300; i++) {
  const ds = d.toISOString().slice(0, 10)
  const w = U.weekNo(START, ds)
  const mon = U.weekStartOf(START, w)
  if (mon > ds) {
    dailyFail++
    if (dailyFail <= 3) console.log(`❌ ${ds} 第 ${w} 周的周一 ${mon} 晚于该日`)
  }
  d.setUTCDate(d.getUTCDate() + 1)
}
if (dailyFail === 0) pass++
else fail += dailyFail

console.log(`\n通过 ${pass}，失败 ${fail}`)
if (fail > 0) process.exit(1)
console.log('✅ 周次换算全部正确')

// 学委自习安排页的纯函数单测（PRD 8.13）
// 覆盖：节次预设、标签降级（单节 / 跨组合）、最近组合统计与排序、空历史兜底。
// 运行：node tests/leader-plan.test.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(dir, '..', 'src', 'lib', 'util.js'), 'utf8')

function pick(name) {
  const m = src.match(new RegExp('function ' + name + '\\([\\s\\S]*?\\n  \\}'))
  if (!m) throw new Error('找不到函数：' + name)
  return m[0]
}
const consts = src.match(/const PERIOD_PRESETS = \[[\s\S]*?\]\n/)
if (!consts) throw new Error('找不到 PERIOD_PRESETS')

const factory = new Function(consts[0] + pick('periodPresets') + pick('periodLabel') +
  pick('isPreset') + pick('recentCombos') +
  '\nreturn { periodPresets, periodLabel, isPreset, recentCombos }')
const { periodPresets, periodLabel, isPreset, recentCombos } = factory()

let pass = 0
let fail = 0
function t(name, actual, expect) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expect)
  if (a === e) { pass++; return }
  fail++
  console.error(`  ❌ ${name}\n     期望: ${e}\n     实际: ${a}`)
}

// ---- 节次预设 ----
const ps = periodPresets()
t('预设 6 组', ps.length, 6)
t('第一组', { s: ps[0].start, e: ps[0].end }, { s: 1, e: 2 })
t('最后一组', { s: ps[5].start, e: ps[5].end }, { s: 11, e: 12 })
t('标签格式', ps[0].label, '1–2 节')
t('全部为两节连排', ps.every((x) => x.end - x.start === 1), true)

// ---- isPreset ----
t('1-2 是预设', isPreset(1, 2), true)
t('11-12 是预设', isPreset(11, 12), true)
t('1-3 不是预设（跨组合）', isPreset(1, 3), false)
t('5-5 不是预设（单节）', isPreset(5, 5), false)
t('字符串数字也能识别', isPreset('3', '4'), true)

// ---- periodLabel 降级 ----
t('标准组合', periodLabel(1, 2), '1–2 节')
t('单节显示第 N 节', periodLabel(5, 5), '第 5 节')
t('单节（end 缺省）', periodLabel(7), '第 7 节')
t('跨组合原样显示', periodLabel(1, 3), '1–3 节')
t('空值返回空', periodLabel(null, null), '')

// ---- recentCombos ----
const empty = recentCombos([], 3)
t('无历史给 3 个默认', empty.length, 3)
t('默认首组是周一1-2', { w: empty[0].weekday, s: empty[0].start, e: empty[0].end }, { w: 1, s: 1, e: 2 })

const lastWeek = [
  { weekday: 1, period_start: 1, period_end: 2 },
  { weekday: 1, period_start: 1, period_end: 2 },   // 同组合出现 2 次
  { weekday: 3, period_start: 5, period_end: 6 },
  { weekday: 5, period_start: 1, period_end: 2 },
  { weekday: 6, period_start: 9, period_end: 10 },
]
const recent = recentCombos(lastWeek, 3)
t('按频次取前 3', recent.length, 3)
t('最高频排第一', { w: recent[0].weekday, s: recent[0].start, n: recent[0].n }, { w: 1, s: 1, n: 2 })
t('其余按周几升序', recent.slice(1).map((x) => x.weekday), [3, 5])
t('limit 生效', recentCombos(lastWeek, 2).length, 2)
t('去重后数量正确', recentCombos(lastWeek, 99).length, 4)

// 频次相同 → 按周几、再按起始节排序
const tie = recentCombos([
  { weekday: 5, period_start: 3, period_end: 4 },
  { weekday: 2, period_start: 7, period_end: 8 },
  { weekday: 2, period_start: 1, period_end: 2 },
], 3)
t('同频按周几→起始节', tie.map((x) => [x.weekday, x.start]), [[2, 1], [2, 7], [5, 3]])

// ---- PRD 8.17：应到人数与全字段硬校验（纯函数） ----
const expConsts = (src.match(/const EXP_MIN = \d+/) || [''])[0] + '\n' +
                  (src.match(/const EXP_MAX = \d+/) || [''])[0]
const vf = new Function(expConsts + '\n' + pick('isValidExpected') + pick('planRowMissing') +
  '\nreturn { isValidExpected, planRowMissing }')
const { isValidExpected, planRowMissing } = vf()

t('应到 42 合法', isValidExpected(42), true)
t('应到 "42"（输入框字符串）合法', isValidExpected('42'), true)
t('应到 1 合法', isValidExpected(1), true)
t('应到 50 合法', isValidExpected(50), true)
t('应到 0 不合法', isValidExpected(0), false)
t('应到 51 不合法', isValidExpected(51), false)
t('应到 小数不合法', isValidExpected(3.5), false)
t('应到 空不合法', isValidExpected(''), false)
t('应到 null 不合法', isValidExpected(null), false)
t('应到 非数字不合法', isValidExpected('abc'), false)

const fullRow = { weekday: 1, period_start: 1, period_end: 2, room: '2108', expected_count: 42 }
t('完整条目无缺项', planRowMissing(fullRow), [])
t('空对象缺四项且顺序固定', planRowMissing({}), ['周几', '节次', '教室', '应到人数'])
t('缺应到只报一项', planRowMissing(Object.assign({}, fullRow, { expected_count: '' })), ['应到人数'])
t('教室全是空格视为缺', planRowMissing(Object.assign({}, fullRow, { room: '   ' })), ['教室'])
t('应到超范围视为缺', planRowMissing(Object.assign({}, fullRow, { expected_count: 51 })), ['应到人数'])

// ---- PRD 8.17：视图结构（入口 + 三步向导） ----
const view = fs.readFileSync(path.join(dir, '..', 'src', 'views', 'study.js'), 'utf8')
const ok = (name, cond) => t(name, !!cond, true)
ok('不再有快速添加胶囊（quickAdds）', !/quickAdds/.test(view))
ok('不再有 addFrom 一键落条目', !/addFrom/.test(view))
ok('入口有「开始填写」', /@click="start">开始填写/.test(view))
ok('存在三步阶段（entry/week/enter/confirm/done）',
  ['entry', 'week', 'enter', 'confirm', 'done'].every((s) => view.indexOf("stage === '" + s + "'") >= 0))
ok('单条校验走 U.planRowMissing', /U\.planRowMissing\(/.test(view))
ok('提交前全量校验走 U.planRowsIncomplete', /U\.planRowsIncomplete\(/.test(view))
ok('保存按钮受 rowReady 控制', /:disabled="!rowReady"/.test(view))
ok('提交按钮受 busy / incomplete / duplicates 控制', /:disabled="busy \|\| incomplete \|\| duplicates\.length"/.test(view))
ok('应到人数为必填输入', /id="exp"|draft\.expected_count/.test(view))
ok('提交载荷带 expected_count', /expected_count:\s*Number\(x\.expected_count\)/.test(view))
ok('可切周（chooseWeek + weekOptions）', /chooseWeek\(/.test(view) && /weekOptions\(\)/.test(view))

console.log(fail === 0
  ? `通过 ${pass}，失败 0\n✅ 节次预设与最近组合逻辑正确`
  : `通过 ${pass}，失败 ${fail}\n❌ 学委页逻辑有误`)

process.exit(fail === 0 ? 0 : 1)

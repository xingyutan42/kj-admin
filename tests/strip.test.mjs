// 日期条与周标签单测（PRD 8.11 S2 / S4）
// 日期条是管理员跨日回看的唯一入口，边界算错会让管理员点到不存在的日期，
// 或在学期开始前看到一片空网格却不知道为什么。从源码抽函数求值，测真实实现。
// 运行：node tests/strip.test.mjs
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

// 依赖注入：这些是 dayStrip 用到的工具函数
const helpers = `
  const TZ='Asia/Shanghai'
  const WD=['日','一','二','三','四','五','六']
  function today(){ return '2026-11-07' }
  function parse(s){ const p=String(s).slice(0,10).split('-').map(Number); return new Date(Date.UTC(p[0],p[1]-1,p[2])) }
  function iso(d){ return d.toISOString().slice(0,10) }
  function addDays(s,n){ const d=parse(s); d.setUTCDate(d.getUTCDate()+n); return iso(d) }
  function diffDays(a,b){ return Math.round((parse(b)-parse(a))/86400000) }
  function weekdayCN(s){ return '周' + WD[parse(s).getUTCDay()] }
  function mondayOf(s){ const d=parse(s); const off=(d.getUTCDay()+6)%7; d.setUTCDate(d.getUTCDate()-off); return iso(d) }
  function weekNo(startMonday, date){ return Math.floor(diffDays(startMonday, date)/7)+1 }
`
const factory = new Function(helpers + pick('dayStrip') + pick('weekLabel') +
  '\nreturn { dayStrip, weekLabel }')
const { dayStrip, weekLabel } = factory()

let pass = 0
let fail = 0
function t(name, actual, expect) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expect)
  if (a === e) { pass++; return }
  fail++
  console.error(`  ❌ ${name}\n     期望: ${e}\n     实际: ${a}`)
}
function ok(name, cond) {
  if (cond) { pass++; return }
  fail++
  console.error(`  ❌ ${name}`)
}

// ---- dayStrip ----
const TERM = '2026-09-07'
const s = dayStrip('2026-11-07', TERM)

ok('返回 7 天', s.length === 7)
t('第一天 = 选中日 -3', s[0].date, '2026-11-04')
t('最后一天 = 选中日 +3', s[6].date, '2026-11-10')
ok('选中日在正中', s[3].date === '2026-11-07' && s[3].selected === true)
ok('今天被标记', s[3].isToday === true)
ok('其他天不是今天', !s[0].isToday && !s[6].isToday)
t('星期显示为单字', s[3].weekday, '六')
t('月日格式', s[3].md, '11/07')
t('日号', s[3].day, 7)
ok('学期内均可选', s.every((x) => x.disabled === false))

// 跨月：以 11-02 为中心 → 10-30 起到 11-05
const cross = dayStrip('2026-11-02', TERM)
t('跨月首日', cross[0].md, '10/30')
t('跨月末日', cross[6].date, '2026-11-05')

// 学期开始边界：以 9-07 为中心 → 9-04 起，前三天应禁用
const edge = dayStrip(TERM, TERM)
ok('学期前 3 天禁用', edge[0].disabled && edge[1].disabled && edge[2].disabled)
ok('学期首日可选', edge[3].disabled === false && edge[3].date === TERM)

// 无学期起始日时不禁用任何天
const noTerm = dayStrip('2026-11-07', null)
ok('无学期日时不禁用', noTerm.every((x) => x.disabled === false))

// ---- weekLabel ----
t('第 1 周', weekLabel(TERM, '2026-09-07'), '第 1 周')
t('第 10 周', weekLabel(TERM, '2026-11-09'), '第 10 周')
t('学期前返回空', weekLabel(TERM, '2026-08-31'), '')
t('缺参数返回空', weekLabel('', '2026-11-09'), '')

console.log(fail === 0
  ? `通过 ${pass}，失败 0\n✅ 日期条与周标签边界正确`
  : `通过 ${pass}，失败 ${fail}\n❌ 日期逻辑有误`)

process.exit(fail === 0 ? 0 : 1)

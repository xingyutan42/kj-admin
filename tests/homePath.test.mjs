// 角色落点单测：Store.homePath(role)
// ------------------------------------------------------------
// 为什么单独测：登录 / 认领 / 改密三处都靠它决定跳哪个首页。
// 一旦退回成 `isAdmin ? '/admin' : '/'`，成员会被送到旧的「自习」空壳页，
// 而页面本身不会报错 —— 这类回归只有断言能抓住。
//
// 做法：从 src/store.js 抽出 homePath 源码，注入可控的 store 对象求值，
// 保证测的是真实实现，不是复述一份逻辑。
// 运行：node tests/homePath.test.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(dir, '..', 'src', 'store.js'), 'utf8')

const m = src.match(/function homePath\(role\) \{[\s\S]*?\n  \}/)
if (!m) {
  console.error('❌ 在 src/store.js 中找不到 homePath 定义 —— 函数可能被删除或改名')
  process.exit(1)
}

// 用 Function 构造，store 作为参数注入；函数体内只读 store.role
const make = new Function('store', m[0] + '\nreturn homePath')

let pass = 0
let fail = 0

function t(name, actual, expect) {
  if (actual === expect) {
    pass++
    return
  }
  fail++
  console.error(`  ❌ ${name}：期望 ${expect}，实际 ${actual}`)
}

// 显式传参
const h = make({ role: '' })
t('admin → /admin', h('admin'), '/admin')
t('leader → /plan', h('leader'), '/plan')
t('member → /pool', h('member'), '/pool')
t('未知角色 → /login', h('ghost'), '/login')
t('空值 → /login', h(''), '/login')
t('undefined → /login', h(undefined), '/login')

// 不传参时回落到 store.role
t('回落 admin', make({ role: 'admin' })(), '/admin')
t('回落 leader', make({ role: 'leader' })(), '/plan')
t('回落 member', make({ role: 'member' })(), '/pool')

// 显式参数优先于 store.role（代登录后立即跳转的场景依赖这一点）
t('参数优先于 store.role', make({ role: 'admin' })('member'), '/pool')

console.log(fail === 0
  ? `通过 ${pass}，失败 0\n✅ 角色落点全部正确`
  : `通过 ${pass}，失败 ${fail}\n❌ 角色落点有误`)

process.exit(fail === 0 ? 0 : 1)

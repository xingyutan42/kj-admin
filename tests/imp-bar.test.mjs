// 代登录横幅的占位断言（PRD 8.12）
// ------------------------------------------------------------
// 这里锁的是一个很隐蔽的 bug：横幅是 fixed 36px，顶栏是 sticky。
// 如果只写 .topbar 的 top 偏移，首屏时 sticky 会被推下 36px 而文档流不让位，
// 顶栏就压住页面第一块内容（学委页的身份条被吃掉一半）。
// 两个 calc 必须完全一致——改一个忘另一个，遮挡会以另一种形式回来。
// 运行：node tests/imp-bar.test.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const css = fs.readFileSync(path.join(dir, '..', 'app.css'), 'utf8')

let pass = 0
let fail = 0
function ok(name, cond) {
  if (cond) { pass++; return }
  fail++
  console.error(`  ❌ ${name}`)
}

// 取 calc(...) 内部内容
function calcOf(re) {
  const m = css.match(re)
  if (!m) return null
  const inner = m[1]
  return inner.replace(/\s+/g, ' ').trim()
}

const bodyPad = calcOf(/body\.imp-on\s*\{\s*padding-top:\s*calc\(([^)]*\)?[^}]*?)\)\s*;/)
const topOff = calcOf(/body\.imp-on\s+\.topbar\s*\{\s*top:\s*calc\(([^)]*\)?[^}]*?)\)\s*;/)

ok('存在 body.imp-on 的 padding-top', !!bodyPad)
ok('存在 body.imp-on .topbar 的 top', !!topOff)

if (bodyPad && topOff) {
  ok('两处偏移量一致（36px + env(safe-area-inset-top)）', bodyPad === topOff)
  ok('偏移量包含 36px', /36px/.test(bodyPad))
  ok('偏移量计入安全区', /safe-area-inset-top/.test(bodyPad))
}

// 横幅本身高度必须是 36px，否则上面两处的 36 也需要同步改
const barHeight = css.match(/\.imp-bar\s*\{[^}]*height:\s*(\d+)px/)
ok('横幅高度为 36px', !!barHeight && barHeight[1] === '36')

// 横幅必须盖住顶栏（z-index 更高），否则会出现叠序错乱
const barZ = css.match(/\.imp-bar\s*\{[^}]*z-index:\s*(\d+)/)
const topZ = css.match(/\.topbar\s*\{[^}]*z-index:\s*(\d+)/)
ok('横幅层级高于顶栏', !!barZ && !!topZ && Number(barZ[1]) > Number(topZ[1]))

console.log(fail === 0
  ? `通过 ${pass}，失败 0\n✅ 代登录横幅的占位与层级正确`
  : `通过 ${pass}，失败 ${fail}\n❌ 代登录横幅占位有误`)

process.exit(fail === 0 ? 0 : 1)

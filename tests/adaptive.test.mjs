// 方案 A 渐进增强的结构断言（PRD 8.10）
// ------------------------------------------------------------
// 为什么测 CSS：这五条规则是「一次写对、永久受益」的设备适配，
// 被后人误删一行不会报错，只会在真机上悄悄退化。用静态断言锁住结构。
// 运行：node tests/adaptive.test.mjs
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
function has(name, re) { ok(name, re.test(css)) }

// ---- 1. 令牌齐全（浅色基准） ----
for (const v of ['--bg', '--card', '--ink', '--pri', '--radius', '--shadow',
                 '--topbar-bg', '--tabbar-bg', '--hover-soft']) {
  has(`浅色令牌 ${v}`, new RegExp(':root\\s*\\{[\\s\\S]*?' + v.replace(/-/g, '\\-') + ':'))
}

// ---- 2. 深色覆盖存在，且覆盖了三个关键表面色 ----
const darkIdx = css.indexOf('@media (prefers-color-scheme: dark)')
ok('存在深色媒体查询', darkIdx > 0)
const rootIdx = css.indexOf(':root')
ok('深色块在 :root 之后（否则会被浅色覆盖）', darkIdx > rootIdx)
const darkBlock = css.slice(darkIdx, css.indexOf('}', darkIdx) + 400)
for (const v of ['--bg', '--card', '--ink', '--topbar-bg', '--tabbar-bg']) {
  ok(`深色覆盖 ${v}`, darkBlock.includes(v + ':'))
}

// ---- 3. 安全区 ----
ok('.shell 底部接入 env(safe-area-inset-bottom)',
   /\.shell\s*\{[^}]*calc\(96px \+ env\(safe-area-inset-bottom\)\)/.test(css))

// ---- 4. dvh 兜底顺序：100vh 必须在 100dvh 之前 ----
const appRule = css.match(/#app\s*\{[^}]*\}/)
ok('#app 规则存在', !!appRule)
if (appRule) {
  const body = appRule[0]
  const vh = body.indexOf('100vh')
  const dvh = body.indexOf('100dvh')
  ok('#app 同时含 100vh 与 100dvh', vh >= 0 && dvh >= 0)
  ok('100vh 在 100dvh 之前（旧浏览器兜底）', vh >= 0 && dvh > vh)
}

// ---- 5. 焦点可见 ----
ok('存在 :focus-visible 规则', /:focus-visible/.test(css))
ok('焦点轮廓使用主色变量', /:focus-visible[\s\S]{0,120}outline: 2px solid var\(--pri\)/.test(css))

// ---- 6. 高频表面已全部走变量（不允许回退成硬编码） ----
ok('topbar 使用 --topbar-bg', /\.topbar\s*\{[^}]*var\(--topbar-bg\)/.test(css))
ok('tabbar 使用 --tabbar-bg', /\.tabbar\s*\{[^}]*var\(--tabbar-bg\)/.test(css))
ok('不再存在 background: #fff（全量替换完成）', !/background: *#fff\s*;/.test(css))
ok('不再存在硬编码 #fafbfd', !/#fafbfd/.test(css))

// ---- 7. 视图层内联样式也不允许回退 ----
const viewsDir = path.join(dir, '..', 'src')
const offenders = []
for (const f of fs.readdirSync(path.join(viewsDir, 'views'))) {
  const t = fs.readFileSync(path.join(viewsDir, 'views', f), 'utf8')
  if (/style="[^"]*#(fafbfd|f7f8fb|f0f2f6|fff3f3|fff7f7|f3fbf6)/.test(t)) offenders.push(f)
  if (/background:\s*#fff\s*[";]/.test(t)) offenders.push(f)
}
ok('视图内联样式无硬编码浅色底（ offenders: ' + offenders.join(',') + ' )', offenders.length === 0)

console.log(fail === 0
  ? `通过 ${pass}，失败 0\n✅ 方案 A 的五项规则全部就位`
  : `通过 ${pass}，失败 ${fail}\n❌ 设备适配结构有缺失`)

process.exit(fail === 0 ? 0 : 1)

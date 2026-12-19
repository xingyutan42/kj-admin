// 宽屏适配结构断言（PRD 8.14）
// ------------------------------------------------------------
// 宽屏与窄屏共用同一套 DOM，差异只在媒体查询里。这些规则被误删不会报错，
// 只会在电脑上"底栏变全宽、提交条又浮起来"，肉眼一时看不出来，所以用断言锁住。
// 运行：node tests/wide.test.mjs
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

// 取最后一个 @media (min-width: 720px) 的完整块（按大括号配对）
function lastBlock(src, header) {
  let idx = -1
  let from = 0
  for (;;) {
    const i = src.indexOf(header, from)
    if (i < 0) break
    idx = i
    from = i + 1
  }
  if (idx < 0) return ''
  const open = src.indexOf('{', idx)
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) return src.slice(open + 1, i)
    }
  }
  return ''
}

const wide = lastBlock(css, '@media (min-width: 720px)')
ok('存在宽屏媒体查询块', wide.length > 0)

// W1/W4 底部留白归位
ok('.shell 宽屏底部留白 96px', /\.shell\s*\{[^}]*padding-bottom:\s*96px/.test(wide))
ok('.shell.has-dock 宽屏留白归位', /\.shell\.has-dock\s*\{[^}]*padding-bottom:\s*96px/.test(wide))
ok('.shell-wide 宽屏留白归位', /\.shell-wide\s*\{[^}]*padding-bottom:\s*96px/.test(wide))

// W3 吸底条回流
ok('.dock 宽屏改 static', /\.dock\s*\{[^}]*position:\s*static/.test(wide))
ok('.dock 宽屏去掉阴影', /\.dock\s*\{[^}]*box-shadow:\s*none/.test(wide))
ok('.dock 宽屏取消内层限宽', /\.dock\s*>\s*\*\s*\{[^}]*max-width:\s*none/.test(wide))
ok('.actionbar 宽屏改 static', /\.actionbar\s*\{[^}]*position:\s*static/.test(wide))
ok('.actionbar.inner 宽屏取消限宽', /\.actionbar\s+\.inner\s*\{[^}]*max-width:\s*none/.test(wide))

// W2 底栏收窄居中
ok('.tabbar 宽屏居中（translateX）', /\.tabbar\s*\{[^}]*translateX\(-50%\)/.test(wide))
ok('.tabbar 宽屏限宽 600', /\.tabbar\s*\{[^}]*max-width:\s*600px/.test(wide))
ok('.tabbar 宽屏上圆角', /\.tabbar\s*\{[^}]*border-radius:\s*12px 12px 0 0/.test(wide))

// 明确不做的三件事（防止有人后来加回来）
ok('宽屏未使用 zoom 放大', !/zoom\s*:/.test(css))
ok('宽屏块内未改 font-size', !/font-size/.test(wide))
ok('主容器宽度未被放大（shell 仍 620）', /\.shell\s*\{[^}]*max-width:\s*620px/.test(css))

// W5 形态：两端都用卡片（PRD 8.14.6 修订）
ok('表格默认隐藏', /\.adm-wide-only\s*\{\s*display:\s*none/.test(css))
ok('卡片默认显示', /\.adm-narrow-only\s*\{\s*display:\s*block/.test(css))
ok('宽屏不再反转成表格（电脑同步手机）', !/\.adm-wide-only\s*\{\s*display:\s*block/.test(css))
ok('宽屏也不再隐藏卡片', !/\.adm-narrow-only\s*\{\s*display:\s*none/.test(css))

console.log(fail === 0
  ? `通过 ${pass}，失败 0\n✅ 宽屏适配规则符合 PRD 8.14`
  : `通过 ${pass}，失败 ${fail}\n❌ 宽屏规则有缺失`)

process.exit(fail === 0 ? 0 : 1)

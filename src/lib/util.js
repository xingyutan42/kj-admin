// 通用工具：日期 / 周次 / 节次 / 提示
(function () {
  const TZ = 'Asia/Shanghai'
  const WD = ['日', '一', '二', '三', '四', '五', '六']
  const PERIODS = [
    [1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12],
  ]

  function today() {
    // 统一按 Asia/Shanghai 取本地日期，避免晚上被算成前一天
    return new Date().toLocaleDateString('sv-SE', { timeZone: TZ })
  }

  function parse(s) {
    const p = String(s).slice(0, 10).split('-').map(Number)
    return new Date(Date.UTC(p[0], p[1] - 1, p[2]))
  }

  function iso(d) {
    return d.toISOString().slice(0, 10)
  }

  function addDays(s, n) {
    const d = parse(s)
    d.setUTCDate(d.getUTCDate() + n)
    return iso(d)
  }

  function diffDays(a, b) {
    return Math.round((parse(b) - parse(a)) / 86400000)
  }

  function weekdayCN(s) {
    return '周' + WD[parse(s).getUTCDay()]
  }

  function isWeekend(s) {
    const d = parse(s).getUTCDay()
    return d === 0 || d === 6
  }

  function mondayOf(s) {
    const d = parse(s)
    const off = (d.getUTCDay() + 6) % 7
    d.setUTCDate(d.getUTCDate() - off)
    return iso(d)
  }

  function weekNo(startMonday, date) {
    return Math.floor(diffDays(startMonday, date) / 7) + 1
  }

  function weekStartOf(startMonday, no) {
    return addDays(startMonday, (no - 1) * 7)
  }

  // 日期 → 星期几（1=周一 … 7=周日），与 check_records.weekday 的取值范围一致
  function weekdayNo(s) {
    const d = parse(s)
    return ((d.getUTCDay() + 6) % 7) + 1
  }

  function md(s) {
    return s ? s.slice(5, 10).replace('-', '/') : ''
  }

  function periodText(f, t) {
    if (!f) return '—'
    return f === t ? `第${f}节` : `第${f}-${t}节`
  }

  // 预计到岗：p1 第一节课前，p2 第二节课前
  function arriveText(v) {
    if (v === 'p1') return '第一节课前'
    if (v === 'p2') return '第二节课前'
    return ''
  }

  function rate(actual, expected) {
    if (!expected) return ''
    return ((actual / expected) * 100).toFixed(1) + '%'
  }

  function pctNum(actual, expected) {
    if (!expected) return null
    return Math.round((actual / expected) * 1000) / 10
  }

  function tagsText(tags) {
    return Array.isArray(tags) ? tags.join('、') : ''
  }

  function shortTime(ts) {
    if (!ts) return ''
    const d = new Date(ts)
    const s = d.toLocaleString('zh-CN', { timeZone: TZ, hour12: false })
    return s.replace(/\/20(\d\d)\//, '/$1/')
  }

  function dayTime(ts) {
    if (!ts) return ''
    const d = new Date(ts).toLocaleString('sv-SE', { timeZone: TZ })
    return d.slice(5, 16)
  }

  // 轻提示
  let toastTimer = null
  function toast(msg, type) {
    let el = document.getElementById('toast')
    if (!el) {
      el = document.createElement('div')
      el.id = 'toast'
      document.body.appendChild(el)
    }
    el.className = 'toast show' + (type ? ' ' + type : '')
    el.textContent = msg
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { el.className = 'toast' }, 2400)
  }

  // 三角色中文名：admin / leader（学委）/ member
  function roleText(role) {
    if (role === 'admin') return '管理员'
    if (role === 'leader') return '学委'
    if (role === 'member') return '成员'
    return ''
  }

  // 本周填报进度文案。stat 来自 morning_day.week_stat（服务端只给 member）。
  // 分母是「本周内、已过去、且当天有任务」的天数，所以 Monday 显示 1/1 而不是 1/7。
  function progressText(stat) {
    if (!stat) return ''
    const due = Number(stat.due_days) || 0
    const done = Number(stat.done_days) || 0
    if (due <= 0) return ''            // 本周还没有该填的天，不显示，避免 0/0
    if (done >= due) return '本周已填 ' + done + '/' + due + ' 天，全部完成'
    const miss = (stat.missing || []).map(function (d) { return weekdayCN(d) }).join('、')
    return '本周已填 ' + done + '/' + due + ' 天，' + (miss ? miss + '未填' : '还有 ' + (due - done) + ' 天未填')
  }

  // 看板统计拆分：班级与「检查组」语义不同，不能合并成一个 24。
  function tally(rows) {
    const out = { cls: { done: 0, total: 0 }, team: { done: 0, total: 0 } }
    ;(rows || []).forEach(function (r) {
      const k = r.kind === 'checker_team' ? 'team' : 'cls'
      out[k].total++
      if (r.record) out[k].done++
    })
    return out
  }

  // 日期条窗口（PRD 8.11 S2）：以选中日为中心取 7 天。
  // 学期开始前的日期禁用——那段没有数据，点进去只会看到空网格。
  function dayStrip(selected, termStart) {
    const size = 7
    const half = Math.floor(size / 2)
    const start = addDays(selected, -half)
    const out = []
    for (let i = 0; i < size; i++) {
      const d = addDays(start, i)
      out.push({
        date: d,
        day: Number(d.slice(8, 10)),
        md: d.slice(5, 10).replace('-', '/'),
        weekday: weekdayCN(d).slice(1),
        isToday: d === today(),
        selected: d === selected,
        disabled: termStart ? diffDays(termStart, d) < 0 : false,
      })
    }
    return out
  }

  // 周标签：学期未开始时返回空（避免出现「第 -1 周」）
  function weekLabel(termStart, weekStart) {
    if (!termStart || !weekStart) return ''
    const no = weekNo(termStart, weekStart)
    return no >= 1 ? '第 ' + no + ' 周' : ''
  }

  // 自习节次预设（PRD 8.13）：只用两节连排，把「起始节 + 结束节」两个下拉合成一次点击。
  // 不在预设里的历史值（单节、跨组合）仍按原值展示，但不允许再新建同类。
  const PERIOD_PRESETS = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12]]

  function periodPresets() {
    return PERIOD_PRESETS.map(function (p) {
      return { start: p[0], end: p[1], label: p[0] + '–' + p[1] + ' 节' }
    })
  }

  function periodLabel(ps, pe) {
    if (!ps) return ''
    const s = Number(ps)
    const e = Number(pe || ps)
    if (s === e) return '第 ' + s + ' 节'
    return s + '–' + e + ' 节'
  }

  function isPreset(ps, pe) {
    const s = Number(ps)
    const e = Number(pe)
    return PERIOD_PRESETS.some(function (p) { return p[0] === s && p[1] === e })
  }

  // 快速添加胶囊：取上周安排里出现过的组合，按频次降序；无历史时给三个默认组合。
  function recentCombos(items, limit) {
    const n = limit || 3
    const map = {}
    ;(items || []).forEach(function (it) {
      const s = Number(it.period_start)
      const e = Number(it.period_end)
      const k = it.weekday + ':' + s + '-' + e
      if (!map[k]) map[k] = { weekday: Number(it.weekday), start: s, end: e, n: 0 }
      map[k].n++
    })
    const arr = Object.keys(map).map(function (k) { return map[k] })
    arr.sort(function (a, b) {
      return b.n - a.n || a.weekday - b.weekday || a.start - b.start
    })
    const out = arr.slice(0, n)
    if (out.length) return out
    return [
      { weekday: 1, start: 1, end: 2, n: 0 },
      { weekday: 3, start: 5, end: 6, n: 0 },
      { weekday: 5, start: 1, end: 2, n: 0 },
    ]
  }

  // ---- 应到人数与条目完整性（PRD 8.17） ----
  // 范围取 1–50：一个班的自习应到人数不会超过 50，超出基本是误输入。
  const EXP_MIN = 1
  const EXP_MAX = 50

  function isValidExpected(v) {
    const s = String(v === null || v === undefined ? '' : v).trim()
    if (!/^\d+$/.test(s)) return false
    const n = Number(s)
    return n >= EXP_MIN && n <= EXP_MAX
  }

  // 单条完整性：返回缺失项。顺序固定（周几 → 节次 → 教室 → 应到），
  // 供「不能保存 / 不能提交」的硬校验直接拼提示文案。
  function planRowMissing(row) {
    const r = row || {}
    const out = []
    if (!Number(r.weekday)) out.push('周几')
    if (!Number(r.period_start)) out.push('节次')
    if (!String(r.room === null || r.room === undefined ? '' : r.room).trim()) out.push('教室')
    if (!isValidExpected(r.expected_count)) out.push('应到人数')
    return out
  }

  function planRowsIncomplete(rows) {
    const arr = rows || []
    if (!arr.length) return true
    return arr.some(function (r) { return planRowMissing(r).length > 0 })
  }

  function errText(e) {    if (!e) return '操作失败，请重试'
    const code = e.code || e.kind
    const msg = String(e.message || e.error_description || '')
    if (/permission denied/i.test(msg)) return '没有权限执行此操作'
    if (/row-level security|violates row-level/i.test(msg)) return '这条数据不属于你，或已被锁定'
    if (/登录已失效/.test(msg)) return '登录已失效，请重新登录'
    if (/JWT|access token|refresh token|Bearer|unauthori[sz]ed|not signed in/i.test(msg)) return '登录已失效，请重新登录'
    if (/Could not find the function/i.test(msg)) return '接口暂时不可用，请刷新页面后重试'
    if (code === '23505') return '这条记录已经存在了'
    if (code === '23514') return '数据不符合要求，请检查填写内容'
    if (code === '42501') return '没有权限执行此操作'
    if (code === 'P0001') return e.message || '操作失败'
    if (code === 'network') return '网络不稳定，请稍后重试'
    if (code === 'unauthenticated' || code === 'invalid_grant') return '登录已失效，请重新登录'
    return msg || '操作失败，请重试'
  }

  window.U = {
    TZ, PERIODS, TODAYS: WD,
    today, parse, iso, addDays, diffDays, weekdayCN, isWeekend,
    mondayOf, weekNo, weekStartOf, weekdayNo, md, periodText, arriveText, rate, pctNum,
    tagsText, shortTime, dayTime, toast, errText, roleText, progressText, tally,
    dayStrip, weekLabel, periodPresets, periodLabel, isPreset, recentCombos,
    EXP_MIN, EXP_MAX, isValidExpected, planRowMissing, planRowsIncomplete,
  }
})()

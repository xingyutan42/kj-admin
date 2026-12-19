// Excel 导出：对齐《第N周自习情况》样式
// 标题横幅 + 8 列（管理班级|自习|应到|实到|请假|迟到|旷到|检察员），按班级分组、A 列纵向合并
(function () {
  let loading = null

  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX)
    if (loading) return loading
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'vendor/xlsx.full.min.js'
      s.onload = () => resolve(window.XLSX)
      s.onerror = () => reject(new Error('表格组件加载失败，请检查网络后重试'))
      document.head.appendChild(s)
    })
    return loading
  }

  const WD = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
  const HEAD = ['管理班级', '自习', '应到人数', '实到人数', '请假', '迟到', '旷到', '检察员']

  // 自习列：周一第7-8节2108
  function sessionText(r) {
    const time = `周${WD[r.weekday] ? WD[r.weekday].slice(1) : ''}第${r.period_from}-${r.period_to}节`
    return time + (r.room || '')
  }

  // 名单列：有人写名单，没人写 0
  function nameList(s) {
    const t = String(s || '').trim()
    return t === '' ? '0' : t
  }

  // 今天属于第几周。用于「调用方没指定周次」时兜底。
  // 原来的兜底是 Math.max(所有记录的 week_no) —— 只要有一个人把周次填成 10，
  // 导出的整张表标题就变成「第 10 周」，而且不会有任何报错。
  function currentWeekNo() {
    const s = ((window.Store && window.Store.store.settings) || {}).term_start_date
    if (!s) return 1
    const d = new Date()
    const p = (n) => (n < 10 ? '0' + n : '' + n)
    const today = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
    return Math.max(1, window.U.weekNo(s, today))
  }

  async function exportWorkbook(data, weekNo) {
    const XLSX = await loadXLSX()
    const all = (data.records || []).slice()
    const week = Number(weekNo) || currentWeekNo()
    const recs = all.filter((r) => Number(r.week_no) === Number(week))

    // 分组：管理班级（优先 category）→ 组内按时段先后
    recs.sort((a, b) => {
      const ka = a.category || a.course_name || ''
      const kb = b.category || b.course_name || ''
      if (ka !== kb) return ka < kb ? -1 : 1
      return (a.weekday - b.weekday) || (a.period_from - b.period_from)
    })

    const aoa = [[`计算机学院第${week}周自习情况`, '', '', '', '', '', '', ''], HEAD]
    recs.forEach((r) => {
      aoa.push([
        r.category || r.course_name || '', sessionText(r),
        Number(r.expected_count) || 0, Number(r.actual_count) || 0,
        nameList(r.leave_detail), nameList(r.late_detail), nameList(r.absent_detail),
        (r.owner_name || '').trim() || '无',
      ])
    })

    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!merges'] = [XLSX.utils.decode_range('A1:H1')]

    // A 列按班级分组合并
    let i = 2
    while (i < aoa.length) {
      let j = i
      while (j + 1 < aoa.length && aoa[j + 1][0] === aoa[i][0]) j++
      if (j > i) ws['!merges'].push(XLSX.utils.decode_range('A' + (i + 1) + ':A' + (j + 1)))
      i = j + 1
    }

    // 列宽等宽（约 95px）、行高 24px
    ws['!cols'] = HEAD.map(() => ({ wpx: 95 }))
    ws['!rows'] = aoa.map(() => ({ hpx: 24 }))

    const wb = XLSX.utils.book_new()
    const sheetName = ('第' + week + '周自习情况').slice(0, 31)
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
    XLSX.writeFile(wb, `计算机学院第${week}周自习情况.xlsx`)
  }

  // ----------------------------------------------------------
  // 早操 / 早自习周报（版式对齐 PRD 4.1.5）
  //   第 1 行：日期，每天占 5 列横向合并；只出现该周实际有安排的天
  //   第 2 行：应到 / 实到 / 请假 / 迟到 / 旷到
  //   第 3 行起：早检员 + 23 个班（服务端已按 sort_no 排好）
  //   「没填」与「0」严格区分：未提交留空白，提交了但没人写 0
  // ----------------------------------------------------------
  async function exportMorning(data) {
    const XLSX = await loadXLSX()
    const days = (data && data.days) || []
    const rows = (data && data.rows) || []
    const week = (data && data.week_no) || ''
    const n = days.length
    const width = 1 + n * 5

    const title = new Array(width).fill('')
    const head = ['班级']
    days.forEach((d) => {
      head.push('应到人数', '实到人数', '请假', '迟到', '旷到')
    })

    const aoa = [title, head]
    rows.forEach((r) => {
      const line = [r.class_name]
      for (let i = 0; i < n; i++) {
        const c = (r.cells || [])[i]
        if (!c) {
          // 该班这天没交：5 格全空，不加任何字样
          line.push('', '', '', '', '')
        } else {
          line.push(
            Number(c.expected) || 0,
            Number(c.actual) || 0,
            nameList((c.leave || []).join(' ')),
            nameList((c.late || []).join(' ')),
            nameList((c.absent || []).join(' '))
          )
        }
      }
      aoa.push(line)
    })

    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!merges'] = []
    // 日期行：每天占 5 列合并
    days.forEach((d, i) => {
      const start = 1 + i * 5
      const end = start + 4
      ws[XLSX.utils.encode_cell({ r: 0, c: start })] = { t: 's', v: d.label || d.date }
      if (end > start) {
        ws['!merges'].push({
          s: { r: 0, c: start }, e: { r: 0, c: end },
        })
      }
    })
    ws[XLSX.utils.encode_cell({ r: 0, c: 0 })] = { t: 's', v: '' }

    ws['!cols'] = new Array(width).fill({ wpx: 95 })
    ws['!rows'] = aoa.map(() => ({ hpx: 24 }))

    const wb = XLSX.utils.book_new()
    const sheetName = ('第' + week + '周早操自习').slice(0, 31)
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
    XLSX.writeFile(wb, `计算机学院第${week}周早操_自习.xlsx`)
  }

  // ----------------------------------------------------------
  // 自习结果：学委安排 + 抢到的查课员 + 未提交班级清单
  // ----------------------------------------------------------
  async function exportStudy(data) {
    const XLSX = await loadXLSX()
    const rows = (data && data.rows) || []
    const week = (data && data.week_no) || ''
    const unsub = (data && data.unsubmitted) || []

    const aoa = [
      [`计算机学院第${week}周自习安排`, '', '', '', '', ''],
      ['管理班级', '自习时间', '教室', '应到', '查课员', '状态'],
    ]
    rows.forEach((r) => {
      const t = '周' + (WD[r.weekday] || '').slice(1) +
        (r.period_start === r.period_end
          ? `第${r.period_start}节`
          : `第${r.period_start}-${r.period_end}节`)
      aoa.push([
        r.class_name, t, r.room || '',
        r.expected_count === null || r.expected_count === undefined ? '' : r.expected_count,
        (r.picked_by || '').trim() || '未抢',
        r.picked_by ? '已认领' : '待认领',
      ])
    })
    aoa.push(['', '', '', '', '', ''])
    aoa.push([`未提交安排的班级（${unsub.length}）`, unsub.join('、'), '', '', '', ''])

    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!merges'] = [XLSX.utils.decode_range('A1:F1')]
    ws['!cols'] = [{ wpx: 140 }, { wpx: 160 }, { wpx: 110 }, { wpx: 60 }, { wpx: 110 }, { wpx: 90 }]
    ws['!rows'] = aoa.map(() => ({ hpx: 24 }))

    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, ('第' + week + '周自习安排').slice(0, 31))
    XLSX.writeFile(wb, `计算机学院第${week}周自习安排.xlsx`)
  }

  window.ExcelExport = { exportWorkbook, exportMorning, exportStudy }
})()

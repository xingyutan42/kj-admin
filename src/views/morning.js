// 早操 / 早自习 —— 管理端页面
// ------------------------------------------------------------
// 目前只有「任务设置」。成员端页面后续加到本文件（MorningToday）。
// 2026-11-08 成员端优化：自动带出上次应到、上次名单复用、人名快捷 chips、
// 未填日期直达、未填天数同步到全局（底部 tab 红点）。
window.Views = window.Views || {}

window.Views.MorningSetup = {
  template: `
  <div class="shell" style="max-width:640px">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="back">‹</button></div>
      <h1>任务设置</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <div class="row between">
        <div>
          <div class="strong">{{ weekNo ? '第 ' + weekNo + ' 周' : '未设置学期起始日' }}</div>
          <div class="tiny muted">{{ rangeText }}</div>
        </div>
        <div class="row" style="gap:6px">
          <button class="btn btn-sm btn-ghost" @click="shift(-1)">‹ 上周</button>
          <button class="btn btn-sm btn-ghost" @click="shift(1)">下周 ›</button>
        </div>
      </div>
    </div>

    <div class="card mt12">
      <div class="tiny muted">整周批量设置</div>
      <div class="row mt8" style="gap:6px">
        <button class="btn btn-sm btn-ghost" @click="setAll('exercise')">全部早操</button>
        <button class="btn btn-sm btn-ghost" @click="setAll('study')">全部自习</button>
        <button class="btn btn-sm btn-ghost" @click="setAll('none')">全部无任务</button>
      </div>

      <div v-for="(d, i) in days" :key="d.date" class="row between mt12">
        <div style="width:64px;flex:none">
          <div class="strong" style="font-size:13.5px">{{ wdName(d.weekday) }}</div>
          <div class="tiny muted">{{ md(d.date) }}</div>
        </div>
        <div class="seg" style="flex:1;margin-bottom:0">
          <button v-for="o in opts" :key="o.v"
                  :class="d.kind === o.v ? 'on' : ''"
                  @click="pick(i, o.v)">{{ o.t }}</button>
        </div>
      </div>

      <div class="tiny muted mt12">{{ statText }}</div>
      <div class="formerr" v-if="err">{{ err }}</div>
      <div class="st ok" v-if="msg" style="margin-top:10px">{{ msg }}</div>

      <button class="btn btn-block mt12" :disabled="busy || !isAdmin" @click="save">
        {{ busy ? '保存中…' : '保存这一周' }}
      </button>
      <div class="tiny muted mt8" v-if="!isAdmin">只有管理员可以修改任务设置</div>
    </div>
  </div>`,

  data() {
    return {
      weekStart: '',
      weekNo: null,
      days: [],
      busy: false,
      err: '',
      msg: '',
      opts: [
        { v: 'exercise', t: '早操' },
        { v: 'study', t: '自习' },
        { v: 'none', t: '无任务' },
      ],
      weekdays: ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'],
    }
  },
  computed: {
    isAdmin() { return !!Store.store.isAdmin },
    rangeText() {
      if (!this.days.length) return ''
      return this.days[0].date + ' ~ ' + this.days[6].date
    },
    statText() {
      const unset = this.days.filter((d) => !d.kind || d.kind === 'unset').length
      if (unset > 0) return '还有 ' + unset + ' 天未设置'
      const ex = this.days.filter((d) => d.kind === 'exercise').length
      const st = this.days.filter((d) => d.kind === 'study').length
      const no = this.days.filter((d) => d.kind === 'none').length
      return '已设置 7 天：早操 ' + ex + ' · 自习 ' + st + ' · 无任务 ' + no
    },
  },
  mounted() {
    // 默认打开本周
    const start = (Store.store.settings || {}).term_start_date
    const today = U.today()
    let mon = U.mondayOf(today)
    if (start && U.weekNo(start, today) < 1) mon = start
    this.weekStart = mon
    this.load()
  },
  methods: {
    wdName(n) { return this.weekdays[n] || '' },
    md(s) { return U.md(s) },
    back() { Store.nav('/admin') },
    shift(n) {
      this.weekStart = U.weekStartOf(this.weekStart, 1) // 先归到该周周一
      this.weekStart = (function (d, days) {
        const t = new Date(d + 'T00:00:00Z')
        t.setUTCDate(t.getUTCDate() + days)
        return t.toISOString().slice(0, 10)
      })(this.weekStart, n * 7)
      this.load()
    },
    pick(i, v) {
      this.days[i].kind = v
      this.msg = ''
    },
    setAll(v) {
      this.days.forEach((d) => { d.kind = v })
      this.msg = ''
    },
    async load() {
      this.err = ''
      this.msg = ''
      try {
        const d = await API.admin.dayplanWeek(this.weekStart)
        this.weekNo = d.week_no
        this.days = (d.days || []).map((x) => ({
          date: x.date, weekday: x.weekday, kind: x.kind || 'unset',
        }))
      } catch (e) {
        this.err = U.errText(e)
      }
    },
    async save() {
      this.err = ''
      this.msg = ''
      const unset = this.days.filter((d) => !d.kind || d.kind === 'unset')
      if (unset.length) {
        this.err = '还有 ' + unset.length + ' 天未选择，请先设置完整'
        return
      }
      this.busy = true
      try {
        const payload = this.days.map((d) => ({ date: d.date, kind: d.kind }))
        const r = await API.admin.dayplanSave(this.weekStart, payload)
        this.msg = '已保存 ' + (r.saved || 7) + ' 天'
        await this.load()
        this.msg = '已保存 ' + (r.saved || 7) + ' 天'
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
  },
}

// ------------------------------------------------------------
// 成员端：今天的早操 / 早自习
// ------------------------------------------------------------
window.Views.MorningToday = {
  template: `
  <div class="shell" style="max-width:640px">
    <div class="topbar">
      <div class="side"></div>
      <h1>早操检查</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <div class="row between">
        <div>
          <div class="strong">{{ dateText }}</div>
          <div class="tiny muted" v-if="weekNo">第 {{ weekNo }} 周</div>
        </div>
        <div class="row" style="gap:6px">
          <button class="btn btn-sm btn-ghost" @click="shift(-1)">‹ 前一天</button>
          <button class="btn btn-sm btn-ghost" @click="shift(1)" v-if="!isToday">后一天 ›</button>
        </div>
      </div>
      <div class="tiny mt8" v-if="weekText" :class="weekDone ? 'muted' : 'danger'">{{ weekText }}</div>
      <div class="row wrap mt8" v-if="missingDates.length" style="gap:6px">
        <span class="tiny muted">未填：</span>
        <button v-for="d in missingDates" :key="d" class="btn btn-sm btn-ghost"
                @click="goDate(d)">{{ md(d) }}</button>
      </div>
    </div>

    <div class="card mt12" v-if="loading">
      <div class="tiny muted">加载中…</div>
    </div>

    <div class="card mt12" v-else-if="kind === 'none'">
      <div class="notice">这天没有安排早操或早自习，不用填。</div>
    </div>

    <div class="card mt12" v-else-if="!cls">
      <div class="notice">你不是这个班的检查员，这天没有需要你填的记录。</div>
    </div>

    <div v-else>
      <div class="card mt12">
        <div class="row between">
          <div>
            <div class="strong">{{ cls.name }}</div>
            <div class="tiny muted">检查员 {{ me.name }}</div>
          </div>
          <div style="text-align:right">
            <div class="chip" :class="rec ? 'on' : ''">{{ rec ? '已提交' : '未提交' }}</div>
            <div class="tiny muted mt4" v-if="rec">修改机会 {{ rec.revise_left }}/{{ rec.revise_total }}</div>
          </div>
        </div>

        <div class="row mt12" style="gap:8px">
          <div class="field" style="flex:1">
            <label class="label">应到人数</label>
            <input class="input" type="number" inputmode="numeric" min="0" v-model.number="f.expected">
          </div>
          <div class="field" style="flex:1">
            <label class="label">实到人数</label>
            <input class="input" type="number" inputmode="numeric" min="0" v-model.number="f.actual">
          </div>
        </div>

        <div class="tiny mt8" :style="gapWarn ? 'color:#d92d20' : ''">{{ gapText }}</div>
        <div class="tiny muted mt8" v-if="prefilled && !rec">
          已自动带入上次应到 {{ f.expected }} 人；实到请按今天实际情况填写。
        </div>

        <div class="card mt12" v-if="ref" style="background:var(--hover-soft);box-shadow:none;border:1px solid var(--line)">
          <div class="row between">
            <div class="tiny muted">
              上次 · {{ md(ref.date) }} · {{ ref.kind === 'study' ? '早自习' : '早操' }}
            </div>
            <button class="btn btn-sm btn-ghost" @click="showRef = !showRef">
              {{ showRef ? '收起' : '展开' }}
            </button>
          </div>
          <div v-if="showRef" class="mt8">
            <div class="row between tiny">
              <span>应到 <b>{{ ref.expected }}</b></span>
              <span>实到 <b>{{ ref.actual }}</b></span>
              <span>缺 <b>{{ (ref.expected || 0) - (ref.actual || 0) }}</b></span>
            </div>
            <div class="tiny muted mt8" v-if="(ref.leave || []).length">请假：{{ (ref.leave || []).join(' ') }}</div>
            <div class="tiny muted mt8" v-if="(ref.absent || []).length">旷到：{{ (ref.absent || []).join(' ') }}</div>
            <div class="tiny muted mt8" v-if="(ref.late || []).length">迟到：{{ (ref.late || []).join(' ') }}</div>
          </div>
          <button class="btn btn-sm mt8" style="width:100%" @click="useRef">
            沿用上次的应到 {{ ref.expected }} 人
          </button>
          <button class="btn btn-sm mt8" style="width:100%" v-if="lastNameTotal > 0" @click="useLastNames">
            沿用上次名单（请假 {{ (ref.leave || []).length }} · 迟到 {{ (ref.late || []).length }} · 旷到 {{ (ref.absent || []).length }}）
          </button>
          <div class="tiny muted mt8">
            只带「应到」和名单；实到是那天缺勤的结果，照抄会把错误延续下去。
          </div>
        </div>

        <div class="row between mt16">
          <div class="strong" style="font-size:14px">今天的异常</div>
          <button class="btn btn-sm btn-ghost" @click="showAbn = !showAbn">
            {{ showAbn ? '收起' : '展开填写' }}
          </button>
        </div>
        <div v-if="showAbn" class="mt8">
          <div class="field">
            <label class="label">请假（人名，空格分隔）</label>
            <input class="input" v-model="f.leave" placeholder="如 张三">
            <div class="chips mt8" v-if="chipsFor('leave').length">
              <button v-for="n in chipsFor('leave')" :key="n" class="namechip" @click="addName('leave', n)">+ {{ n }}</button>
            </div>
          </div>
          <div class="field">
            <label class="label">迟到</label>
            <input class="input" v-model="f.late" placeholder="没有可留空">
            <div class="chips mt8" v-if="chipsFor('late').length">
              <button v-for="n in chipsFor('late')" :key="n" class="namechip" @click="addName('late', n)">+ {{ n }}</button>
            </div>
          </div>
          <div class="field">
            <label class="label">旷到</label>
            <input class="input" v-model="f.absent" placeholder="如 李四 王五">
            <div class="chips mt8" v-if="chipsFor('absent').length">
              <button v-for="n in chipsFor('absent')" :key="n" class="namechip" @click="addName('absent', n)">+ {{ n }}</button>
            </div>
          </div>
        </div>

        <div class="formerr" v-if="err">{{ err }}</div>
        <div class="st ok" v-if="msg" style="margin-top:10px">{{ msg }}</div>

        <button class="btn btn-primary btn-block btn-lg mt12"
                :disabled="busy || !!(rec && rec.revise_left === 0)" @click="submit">
          {{ busy ? '提交中…' : (rec ? '保存修改' : '提交') }}
        </button>
        <div class="tiny muted mt8" v-if="rec && rec.revise_left === 0">
          修改机会已用完（共 {{ rec.revise_total }} 次）。请联系管理员在「按日审阅」中恢复后再改。
        </div>
        <div class="tiny muted mt8" v-else-if="rec">每次保存修改会用掉 1 次机会，请确认无误再提交。</div>
        <div class="tiny muted mt8" v-if="!editable">已超过 48 小时填报窗口，修改请联系管理员。</div>
      </div>
    </div>
  </div>`,

  data() {
    return {
      date: U.today(),
      kind: '',
      weekNo: null,
      weekStat: null,
      cls: null,
      rec: null,
      ref: null,
      editable: true,
      loading: true,
      busy: false,
      err: '',
      msg: '',
      showRef: false,
      showAbn: false,
      prefilled: false,
      lastNames: { leave: [], late: [], absent: [] },
      nameHistory: [],
      f: { expected: null, actual: null, leave: '', late: '', absent: '' },
    }
  },
  computed: {
    me() { return Store.store.me || {} },
    isToday() { return this.date === U.today() },
    // 本周填报进度（PRD 8.9 E2）：分母只算已过去且有任务的天
    weekText() { return U.progressText(this.weekStat) },
    weekDone() {
      return !!this.weekStat && this.weekStat.done_days >= this.weekStat.due_days
    },
    missingDates() {
      return (this.weekStat && this.weekStat.missing) || []
    },
    lastNameTotal() {
      return this.lastNames.leave.length + this.lastNames.late.length + this.lastNames.absent.length
    },
    dateText() {
      const wd = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
      return this.date.slice(5).replace('-', '月') + '日 ' + (wd[U.weekdayNo(this.date)] || '')
    },
    gapWarn() {
      const e = Number(this.f.expected) || 0
      const a = Number(this.f.actual) || 0
      if (!e) return false
      const lv = this.splitNames(this.f.leave).length
      const ab = this.splitNames(this.f.absent).length
      return a + lv + ab !== e
    },
    gapText() {
      const e = Number(this.f.expected) || 0
      if (!e) return '应到还没填'
      const a = Number(this.f.actual) || 0
      const lv = this.splitNames(this.f.leave).length
      const ab = this.splitNames(this.f.absent).length
      const diff = e - a - lv - ab
      if (diff === 0) return '应到 = 实到 + 请假 + 旷到，对得上'
      return '还差 ' + diff + ' 人没说去向（' + a + ' 实到 + ' + lv + ' 请假 + ' + ab + ' 旷到，共 ' + e + ' 人）'
    },
  },
  mounted() { this.load() },
  methods: {
    md(s) { return U.md(s) },
    splitNames(s) {
      return String(s || '').split(/[\s,，、]+/).map((x) => x.trim()).filter(Boolean)
    },
    nameKey() {
      return 'qk_names_' + (this.cls && this.cls.class_id ? this.cls.class_id : 'me')
    },
    readNames() {
      try {
        const raw = localStorage.getItem(this.nameKey())
        const arr = raw ? JSON.parse(raw) : []
        return Array.isArray(arr) ? arr.slice(0, 60) : []
      } catch (e) { return [] }
    },
    rememberNames() {
      const all = []
      const push = (list) => list.forEach((n) => { if (n && all.indexOf(n) < 0) all.push(n) })
      push(this.splitNames(this.f.leave))
      push(this.splitNames(this.f.late))
      push(this.splitNames(this.f.absent))
      if (!all.length) return
      const merged = all.concat(this.nameHistory.filter((n) => all.indexOf(n) < 0)).slice(0, 60)
      this.nameHistory = merged
      try { localStorage.setItem(this.nameKey(), JSON.stringify(merged)) } catch (e) { /* 隐私模式忽略 */ }
    },
    shift(n) {
      const d = new Date(this.date + 'T00:00:00Z')
      d.setUTCDate(d.getUTCDate() + n)
      const t = d.toISOString().slice(0, 10)
      if (t > U.today()) return
      this.date = t
      this.load()
    },
    goDate(d) {
      if (!d || d === this.date) return
      this.date = d
      this.load()
      window.scrollTo(0, 0)
    },
    async load() {
      this.loading = true
      this.err = ''
      this.msg = ''
      this.prefilled = false
      try {
        const d = await API.morning.day(this.date)
        this.kind = d.kind || 'none'
        this.weekNo = d.week_no
        this.weekStat = d.week_stat || null
        this.editable = !!d.editable
        this.ref = d.reference || null
        this.lastNames = {
          leave: (this.ref && this.ref.leave) || [],
          late: (this.ref && this.ref.late) || [],
          absent: (this.ref && this.ref.absent) || [],
        }
        this.nameHistory = this.readNames()
        // 未填天数同步到全局，底部「早操」tab 用它显示红点
        Store.store.missingDays = this.missingDates.length
        const list = d.classes || []
        this.cls = list[0] || null
        this.rec = this.cls && this.cls.record ? this.cls.record : null
        if (this.rec) {
          this.f = {
            expected: this.rec.expected,
            actual: this.rec.actual,
            leave: (this.rec.leave || []).join(' '),
            late: (this.rec.late || []).join(' '),
            absent: (this.rec.absent || []).join(' '),
          }
          this.showAbn = (this.rec.leave || []).length + (this.rec.late || []).length + (this.rec.absent || []).length > 0
        } else {
          this.f = { expected: null, actual: null, leave: '', late: '', absent: '' }
          // 自动带出上次应到；实到留空，避免把上次缺勤结果照抄下去
          if (this.ref && this.ref.expected != null) {
            this.f.expected = this.ref.expected
            this.prefilled = true
          }
        }
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.loading = false
      }
    },
    useRef() {
      if (!this.ref) return
      this.f.expected = this.ref.expected
      this.msg = '已沿用上次的应到 ' + this.ref.expected + ' 人'
    },
    useLastNames() {
      if (!this.ref) return
      const hasCur = this.splitNames(this.f.leave).length +
        this.splitNames(this.f.late).length +
        this.splitNames(this.f.absent).length > 0
      if (hasCur && !confirm('会覆盖你已填的异常名单，继续？')) return
      this.f.leave = (this.ref.leave || []).join(' ')
      this.f.late = (this.ref.late || []).join(' ')
      this.f.absent = (this.ref.absent || []).join(' ')
      if (this.lastNameTotal > 0) this.showAbn = true
      this.msg = '已带入上次的请假 / 迟到 / 旷到名单，请核对后提交'
    },
    chipsFor(field) {
      const cur = this.splitNames(this.f[field])
      const pool = []
      const add = (list) => (list || []).forEach((n) => {
        if (n && pool.indexOf(n) < 0) pool.push(n)
      })
      add(this.lastNames[field])
      add(this.nameHistory)
      return pool.filter((n) => cur.indexOf(n) < 0).slice(0, 6)
    },
    addName(field, name) {
      const cur = String(this.f[field] || '').trim()
      if (this.splitNames(cur).indexOf(name) >= 0) return
      this.f[field] = cur ? cur + ' ' + name : name
    },
    async submit() {
      this.err = ''
      this.msg = ''
      if (!this.cls) return
      if (this.f.expected === null || this.f.expected === '') { this.err = '请填应到人数'; return }
      if (this.f.actual === null || this.f.actual === '') { this.err = '请填实到人数'; return }
      if (!this.editable && this.rec) { this.err = '已超过 48 小时，不能修改'; return }

      // 软校验：还差人没说去向，让人再确认一次，不阻断
      const e = Number(this.f.expected) || 0
      const a = Number(this.f.actual) || 0
      const lv = this.splitNames(this.f.leave)
      const ab = this.splitNames(this.f.absent)
      const diff = e - a - lv.length - ab.length
      if (diff > 0 && lv.length + ab.length === 0) {
        if (!confirm('还差 ' + diff + ' 人没说去向（应到 ' + e + '，实到 ' + a + '），确认提交？')) return
      }

      this.busy = true
      try {
        const r = await API.morning.save({
          class_id: this.cls.class_id,
          check_date: this.date,
          expected: e,
          actual: a,
          leave: lv,
          late: this.splitNames(this.f.late),
          absent: ab,
        })
        this.rememberNames()
        this.msg = '已提交' + (r.warning ? '（' + r.warning + '）' : '')
        await this.load()
        if (r.warning) this.msg = '已提交，但请注意：' + r.warning
      } catch (e2) {
        this.err = U.errText(e2)
      } finally {
        this.busy = false
      }
    },
  },
}

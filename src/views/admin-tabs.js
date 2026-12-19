// 管理员三 Tab（PRD 8.11 融合 2）
// ------------------------------------------------------------
// 早操：日期条 → 汇总卡 → 24 格网格 → 点格子弹底部审阅面板（代填/留痕/恢复次数/代登录）
// 自习：周条 → 完成度与抢课窗口双卡 → 未交班级 → 场次认领表
// 网格复用 grid24，面板复用 mask+sheet，统计复用 U.tally——三者都是已有资产。
window.Views = window.Views || {}

window.Views.AdminMorning = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"></div>
      <h1>早操</h1>
      <div class="side right"><a class="iconbtn" href="#/admin/export" title="导出">⤓</a></div>
    </div>

    <!-- 日期条 -->
    <div class="card mt12" style="padding:10px 12px">
      <div class="row" style="gap:6px;align-items:stretch">
        <button class="btn btn-sm btn-ghost" style="padding:0 8px" @click="shift(-7)">‹</button>
        <div class="strip">
          <button v-for="d in strip" :key="d.date" class="sday"
                  :class="{ sel: d.selected, today: d.isToday, dis: d.disabled }"
                  :disabled="d.disabled" @click="pick(d)">
            <span class="sd-w">{{ d.weekday }}</span>
            <span class="sd-d">{{ d.day }}</span>
          </button>
        </div>
        <button class="btn btn-sm btn-ghost" style="padding:0 8px" @click="shift(7)">›</button>
      </div>
    </div>

    <!-- 汇总 -->
    <div class="card mt8">
      <div class="row between">
        <div>
          <div class="tiny muted">{{ dateText }}<span v-if="weekNo"> · 第 {{ weekNo }} 周</span></div>
          <div class="strong mt4" style="font-size:17px">{{ kindText }}</div>
        </div>
        <div style="text-align:right">
          <div class="tiny muted">提交进度</div>
          <div class="strong">{{ tally.cls.done }} / {{ tally.cls.total }}</div>
          <div class="tiny muted mt4">检查组 {{ tally.team.done }}/{{ tally.team.total }}</div>
        </div>
      </div>
      <div class="progress mt8" v-if="kind !== 'none'"><i :style="{ width: pct + '%' }"></i></div>
      <div class="tiny muted mt8" v-if="kind !== 'none'">
        未交 {{ tally.cls.total - tally.cls.done }} 个班 · 点格子可直接代填或查看留痕
      </div>
      <div class="tiny muted mt8" v-else>这天没有安排任务，无需填报。要设置任务请到「我的 → 任务设置」。</div>
      <div class="tiny muted mt8" v-if="deadline">填报窗口截止 {{ dayTime(deadline) }}</div>
    </div>

    <!-- 网格 -->
    <div v-if="loading" class="card mt12"><div class="tiny muted">加载中…</div></div>
    <template v-else-if="kind !== 'none'">
      <div class="grid24 mt12">
        <button v-for="c in rows" :key="c.class_id" class="cell24"
                :class="c.record ? (c.kind === 'checker_team' ? 'team' : 'ok') : 'miss'"
                @click="open(c)">
          <div class="c24-name">
            {{ c.name }}
            <span v-if="c.kind === 'checker_team'" class="c24-tag">检查组</span>
          </div>
          <div class="c24-val">{{ c.record ? c.record.actual + '/' + c.record.expected : '未交' }}</div>
        </button>
      </div>
      <div class="tiny muted mt12">绿色=已交，红色=未交，蓝色=检查组。点任意格子打开审阅面板。</div>
    </template>

    <!-- 底部滑出审阅面板 -->
    <div class="mask mask-center" v-if="sel" @click.self="close">
      <div class="sheet sheet-center sheet-tall">
        <div class="row between">
          <h3 style="margin:0">{{ sel.name }}
            <span v-if="sel.kind === 'checker_team'" class="c24-tag">检查组</span>
          </h3>
          <button class="iconbtn" @click="close">✕</button>
        </div>
        <div class="tiny muted mt4">{{ sel.checker_name || (sel.kind === 'checker_team' ? '管理员填报' : '未指定检查员') }}</div>

        <div class="formerr mt8" v-if="err">{{ err }}</div>

        <div class="sheet-scroll">
          <!-- 代填表单 -->
          <div class="row mt12" style="gap:8px">
            <div class="field" style="flex:1;margin-bottom:0">
              <label class="label">应到</label>
              <input class="input" type="number" min="0" v-model.number="form.expected">
            </div>
            <div class="field" style="flex:1;margin-bottom:0">
              <label class="label">实到</label>
              <input class="input" type="number" min="0" v-model.number="form.actual">
            </div>
          </div>
          <div class="field mt8">
            <label class="label">请假（空格分隔）</label>
            <input class="input" v-model="form.leave">
          </div>
          <div class="row" style="gap:8px">
            <div class="field" style="flex:1">
              <label class="label">迟到</label>
              <input class="input" v-model="form.late">
            </div>
            <div class="field" style="flex:1">
              <label class="label">旷到</label>
              <input class="input" v-model="form.absent">
            </div>
          </div>
          <button class="btn btn-primary btn-block" :disabled="busy" @click="save">
            {{ busy ? '保存中…' : (sel.record ? '保存修改（不消耗成员次数）' : '代填保存') }}
          </button>

          <div class="row mt12" style="gap:8px;flex-wrap:wrap" v-if="sel.record">
            <button class="btn btn-sm" @click="toggleHist">
              {{ openedHist ? '收起留痕' : '留痕（改动历史）' }}
            </button>
            <button v-if="sel.record.revise_left === 0" class="btn btn-sm btn-ghost" @click="resetRevise">恢复修改次数</button>
            <span class="tiny muted" style="align-self:center">
              修改余 {{ sel.record.revise_left }}/{{ sel.record.revise_total }}
            </span>
          </div>

          <div class="mt8" v-if="openedHist">
            <div v-if="histLoading" class="tiny muted">加载中…</div>
            <div v-else-if="!hist.length" class="tiny muted">没有改动记录</div>
            <div v-else class="hist-box">
              <div v-for="(h, i) in hist" :key="i" class="tiny" style="padding:3px 0">
                <span class="muted">{{ dayTime(h.at) }}</span> · {{ h.actor }}（{{ roleText(h.role) }}）· {{ h.summary }}
              </div>
            </div>
          </div>

          <button v-if="sel.checker_id && sel.kind === 'class'" class="btn btn-block mt12 btn-ghost" @click="asUser">
            以 {{ sel.checker_name || '该检查员' }} 的身份登录
          </button>
        </div>
      </div>
    </div>
  </div>`,

  data() {
    return {
      date: U.today(), kind: 'none', weekNo: null, deadline: null,
      rows: [], loading: true, busy: false, err: '', teamExpected: 0,
      sel: null, form: { expected: null, actual: null, leave: '', late: '', absent: '' },
      hist: [], histLoading: false, openedHist: false,
    }
  },
  computed: {
    termStart() { return Store.store.settings.term_start_date || '' },
    strip() { return U.dayStrip(this.date, this.termStart) },
    tally() { return U.tally(this.rows) },
    dateText() { return this.date + ' ' + U.weekdayCN(this.date) },
    kindText() {
      if (this.kind === 'exercise') return '早操'
      if (this.kind === 'study') return '早自习'
      return '无任务'
    },
    pct() {
      const t = this.tally.cls.total
      return t ? Math.round((this.tally.cls.done / t) * 100) : 0
    },
  },
  mounted() { this.load() },
  methods: {
    dayTime(ts) { return ts ? U.dayTime(ts) : '' },
    roleText(r) { return U.roleText(r) },
    names(a) { return Array.isArray(a) ? a : [] },
    split(s) {
      return String(s || '').split(/[\s,，、]+/).map((x) => x.trim()).filter(Boolean)
    },
    pick(d) {
      if (d.disabled || d.date === this.date) return
      this.date = d.date
      this.load()
    },
    shift(n) {
      this.date = U.addDays(this.date, n)
      this.load()
    },
    async load() {
      this.loading = true
      this.close()
      try {
        const d = await API.morning.day(this.date)
        this.kind = d.kind || 'none'
        this.weekNo = d.week_no
        this.deadline = d.deadline || null
        this.teamExpected = d.checker_team_expected || 0
        this.rows = d.classes || []
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
    },
    open(c) {
      this.err = ''
      this.openedHist = false
      this.hist = []
      const r = c.record
      this.sel = c
      this.form = {
        expected: r ? r.expected : (c.kind === 'checker_team' ? this.teamExpected : null),
        actual: r ? r.actual : null,
        leave: r ? this.names(r.leave).join(' ') : '',
        late: r ? this.names(r.late).join(' ') : '',
        absent: r ? this.names(r.absent).join(' ') : '',
      }
    },
    close() { this.sel = null },
    async save() {
      this.err = ''
      const f = this.form
      if (f.expected === null || f.expected === '') { this.err = '请填应到人数'; return }
      if (f.actual === null || f.actual === '') { this.err = '请填实到人数'; return }
      this.busy = true
      try {
        await API.morning.save({
          class_id: this.sel.class_id, check_date: this.date,
          expected: Number(f.expected), actual: Number(f.actual),
          leave: this.split(f.leave), late: this.split(f.late), absent: this.split(f.absent),
        })
        this.close()
        U.toast('已保存')
        await this.load()
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
    async toggleHist() {
      if (this.openedHist) { this.openedHist = false; return }
      this.openedHist = true
      if (this.hist.length) return
      this.histLoading = true
      try {
        const d = await API.ops.history(this.sel.class_id, this.date)
        this.hist = d.items || []
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.histLoading = false
      }
    },
    async resetRevise() {
      if (!window.confirm('把「' + this.sel.name + '」这条记录的修改次数恢复为满额？')) return
      try {
        await API.ops.reviseReset(this.sel.class_id, this.date)
        U.toast('已恢复')
        this.close()
        await this.load()
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
    async asUser() {
      if (!window.confirm('以「' + (this.sel.checker_name || '该检查员') + '」的身份登录？\n\n有效期 4 小时，顶部会出现橙色横幅，点「退出」即可回到自己的账号。')) return
      try {
        const d = await Store.impersonate(this.sel.checker_id)
        U.toast('已切换为 ' + d.name)
        Store.nav('/morning')
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
  },
}

// ------------------------------------------------------------
// 自习 Tab：周条 + 完成度/抢课窗口双卡 + 未交班级 + 场次认领表
// ------------------------------------------------------------
window.Views.AdminStudy = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"></div>
      <h1>自习</h1>
      <div class="side right"><a class="iconbtn" href="#/admin/classes" title="班级绑定">⚙</a></div>
    </div>

    <div class="card mt12" style="padding:10px 12px">
      <div class="row between">
        <button class="btn btn-sm btn-ghost" @click="shift(-1)">‹ 上一周</button>
        <div class="strong">{{ weekText }}</div>
        <button class="btn btn-sm btn-ghost" @click="shift(1)">下一周 ›</button>
      </div>
      <div class="tiny muted center mt4">{{ range }}</div>
    </div>

    <div class="stat-grid mt12">
      <div class="stat" :class="unsub.length ? 'warn' : 'ok'">
        <div class="n">{{ submitted }}/{{ totalClasses }}</div>
        <div class="t">已交安排</div>
      </div>
      <div class="stat" :class="win.open ? 'ok' : 'warn'">
        <div class="n">{{ winText }}</div>
        <div class="t">抢课窗口</div>
      </div>
      <div class="stat">
        <div class="n">{{ taken }}/{{ slots }}</div>
        <div class="t">已认领场次</div>
      </div>
    </div>

    <div class="card mt12" v-if="unsub.length">
      <div class="hd"><h2>未交安排</h2><span class="tiny muted">{{ unsub.length }} 个班</span></div>
      <div class="row wrap" style="gap:6px">
        <span v-for="n in unsub" :key="n" class="badge badge-warn">{{ n }}</span>
      </div>
      <div class="tiny muted mt8">学委需各自提交；点右上角齿轮可调整班级绑定。</div>
    </div>

    <div class="card mt12" v-if="loading"><div class="tiny muted">加载中…</div></div>
    <div class="card mt12" v-else-if="!items.length">
      <div class="notice">这一周还没有任何自习安排。学委尚未提交，或该周没有自习。</div>
    </div>

    <template v-else>
      <div class="tablewrap mt12 adm-wide-only">
        <table class="tb">
          <thead><tr><th>班级</th><th>时间</th><th>教室</th><th>查课人</th><th>状态</th></tr></thead>
          <tbody>
            <tr v-for="(it, i) in items" :key="i">
              <td class="strong">{{ it.class_name }}</td>
              <td class="tiny">{{ wd(it.weekday) }} {{ period(it) }}</td>
              <td class="tiny">{{ it.room }}</td>
              <td class="tiny">{{ it.taken_by || '—' }}</td>
              <td><span class="badge" :class="it.taken ? 'badge-ok' : 'badge-warn'">{{ it.taken ? '已认领' : '待抢' }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="adm-narrow-only mt12">
        <div class="card mt8" v-for="(it, i) in items" :key="i">
          <div class="row between">
            <div class="strong">{{ it.class_name }}</div>
            <span class="badge" :class="it.taken ? 'badge-ok' : 'badge-warn'">{{ it.taken ? '已认领' : '待抢' }}</span>
          </div>
          <div class="tiny muted mt4">{{ wd(it.weekday) }} {{ period(it) }} · {{ it.room }}</div>
          <div class="tiny muted mt4" v-if="it.taken_by">查课人 {{ it.taken_by }}</div>
        </div>
      </div>
    </template>
  </div>`,

  data() {
    return {
      weekStart: U.addDays(U.mondayOf(U.today()), 7), loading: true,
      items: [], taken: 0, slots: 0, unsub: [], submitted: 0, totalClasses: 23,
      win: { open: false, state: 'closed', start_at: null, end_at: null },
    }
  },
  computed: {
    termStart() { return Store.store.settings.term_start_date || '' },
    weekText() { return U.weekLabel(this.termStart, this.weekStart) || '本周' },
    range() { return this.weekStart + ' ~ ' + U.addDays(this.weekStart, 6) },
    winText() {
      if (this.win.open) return '开放中'
      if (this.win.state === 'before') return '未开始'
      if (this.win.state === 'ended') return '已结束'
      return '未开启'
    },
  },
  mounted() { this.load() },
  methods: {
    wd(n) { return ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'][n] || '' },
    period(it) {
      return it.period_start === it.period_end
        ? '第' + it.period_start + '节'
        : '第' + it.period_start + '-' + it.period_end + '节'
    },
    shift(n) {
      this.weekStart = U.addDays(this.weekStart, n * 7)
      this.load()
    },
    async load() {
      this.loading = true
      try {
        const [p, s] = await Promise.all([
          API.pool.get(this.weekStart),
          API.ops.studyExport(this.weekStart),
        ])
        this.items = (p && p.items) || []
        this.win = (p && p.window) || this.win
        this.taken = (p && p.taken_slots) || 0
        this.slots = (p && p.total_slots) || 0
        this.unsub = (s && s.unsubmitted) || []
        this.submitted = (s && s.submitted_classes) || 0
        this.totalClasses = (s && s.classes_total) || 23
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
    },
  },
}

// 管理端：总览看板 + 按日全班审阅
// ------------------------------------------------------------
// 总览 = 今天该做什么（有红字就说明有漏项）
// 按日看板 = 逐班审阅 + 修改别班记录 + 重置修改次数 + 代登录
window.Views = window.Views || {}

// ------------------------------------------------------------
// 按日审阅：逐班状态 + 修改别班记录 + 重置修改次数 + 代登录
// ------------------------------------------------------------
window.Views.AdminMorningBoard = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="go('/admin')">‹</button></div>
      <h1>按日审阅</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <div class="row between">
        <div>
          <div class="strong">{{ dateText }}</div>
          <div class="tiny muted mt4">{{ kindText }}<span v-if="weekNo"> · 第 {{ weekNo }} 周</span></div>
        </div>
        <div class="row" style="gap:6px">
          <button class="btn btn-sm btn-ghost" @click="shift(-1)">‹ 前一天</button>
          <button class="btn btn-sm btn-ghost" @click="shift(1)" v-if="date !== today">后一天 ›</button>
        </div>
      </div>
      <div class="row between mt12 tiny muted">
        <span>班级 {{ tally.cls.done }}/{{ tally.cls.total }} · 检查组 {{ tally.team.done }}/{{ tally.team.total }}</span>
        <span v-if="deadline">填报窗口截止 {{ deadlineText }}</span>
      </div>
    </div>

    <div class="card mt12" v-if="loading"><div class="tiny muted">加载中…</div></div>
    <div class="card mt12" v-else-if="kind === 'none'">
      <div class="notice">这天没有安排任务。先到「任务设置」里设好，成员端才会出现填报入口。</div>
    </div>

    <template v-else>
      <div class="tablewrap mt12 adm-wide-only">
        <table class="tb">
          <thead>
            <tr><th>班级</th><th>检查员</th><th class="num">应到</th><th class="num">实到</th><th>异常</th><th class="num">修改次数</th><th>操作</th></tr>
          </thead>
          <tbody>
            <template v-for="c in rows" :key="c.class_id">
              <tr :class="c.kind === 'checker_team' ? 'row-team' : ''">
                <td class="strong">
                  {{ c.name }}
                  <span v-if="c.kind === 'checker_team'" class="badge badge-pri" style="margin-left:6px">检查组</span>
                </td>
                <td class="tiny muted">{{ c.checker_name || (c.kind === 'checker_team' ? '管理员' : '—') }}</td>
                <td class="num">{{ c.record ? c.record.expected : '—' }}</td>
                <td class="num">{{ c.record ? c.record.actual : '—' }}</td>
                <td class="tiny">
                  <span v-if="!c.record" class="muted">未提交</span>
                  <span v-else>
                    <span v-if="names(c.record.leave).length" class="danger">请假 {{ names(c.record.leave).length }}</span>
                    <span v-if="names(c.record.late).length" class="danger"> · 迟到 {{ names(c.record.late).length }}</span>
                    <span v-if="names(c.record.absent).length" class="danger"> · 旷到 {{ names(c.record.absent).length }}</span>
                    <span v-if="!names(c.record.leave).length && !names(c.record.late).length && !names(c.record.absent).length" class="muted">无</span>
                  </span>
                </td>
                <td class="num">
                  <span v-if="c.record">{{ c.record.revise_left }} / {{ c.record.revise_total }}</span>
                  <span v-else class="muted">—</span>
                </td>
                <td>
                  <div class="row" style="gap:6px;flex-wrap:wrap">
                    <button class="btn btn-sm" @click="edit(c)">{{ c.record ? '改' : '代填' }}</button>
                    <button v-if="c.record" class="btn btn-sm btn-ghost" @click="toggleHistory(c)">
                      {{ opened[c.class_id] ? '收起' : '历史' }}
                    </button>
                    <button v-if="c.record && c.record.revise_left === 0" class="btn btn-sm btn-ghost" @click="resetRevise(c)">恢复次数</button>
                    <button v-if="c.checker_id && c.kind === 'class'" class="btn btn-sm btn-ghost" @click="asUser(c)">登录他</button>
                  </div>
                </td>
              </tr>
              <tr v-if="opened[c.class_id]">
                <td colspan="7" style="background:var(--hover-soft)">
                  <div v-if="histLoading[c.class_id]" class="tiny muted">加载中…</div>
                  <div v-else-if="!(hist[c.class_id] || []).length" class="tiny muted">没有改动记录</div>
                  <div v-else>
                    <div v-for="(h, i) in hist[c.class_id]" :key="i" class="tiny" style="padding:3px 0">
                      <span class="muted">{{ dayTime(h.at) }}</span>
                      <span> · {{ h.actor }}（{{ roleText(h.role) }}）</span>
                      <span> · {{ h.summary }}</span>
                    </div>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="adm-narrow-only mt12">
        <div class="card mt8" v-for="c in rows" :key="c.class_id">
          <div class="row between">
            <div class="strong">{{ c.name }}</div>
            <span class="badge" :class="c.record ? 'badge-ok' : 'badge-bad'">{{ c.record ? '已提交' : '未提交' }}</span>
          </div>
          <div class="tiny muted mt4" v-if="c.record">
            应到 {{ c.record.expected }} · 实到 {{ c.record.actual }} · 修改余 {{ c.record.revise_left }}/{{ c.record.revise_total }}
          </div>
          <div class="row mt8" style="gap:8px">
            <button class="btn btn-sm" @click="edit(c)">{{ c.record ? '修改' : '代填' }}</button>
            <button v-if="c.record && c.record.revise_left === 0" class="btn btn-sm btn-ghost" @click="resetRevise(c)">恢复次数</button>
          </div>
        </div>
      </div>
    </template>

    <!-- 编辑面板 -->
    <div class="mask mask-center" v-if="form">
      <div class="sheet sheet-center">
        <h3>{{ form.class_name }} · {{ dateText }}</h3>
        <div class="sub">管理员代填或修改不消耗成员的修改次数，但会写入留痕。</div>
        <div class="row" style="gap:8px">
          <div class="field" style="flex:1">
            <label class="label">应到</label>
            <input class="input" type="number" min="0" v-model.number="form.expected">
          </div>
          <div class="field" style="flex:1">
            <label class="label">实到</label>
            <input class="input" type="number" min="0" v-model.number="form.actual">
          </div>
        </div>
        <div class="field">
          <label class="label">请假（姓名，空格分隔）</label>
          <input class="input" v-model="form.leave">
        </div>
        <div class="field">
          <label class="label">迟到</label>
          <input class="input" v-model="form.late">
        </div>
        <div class="field">
          <label class="label">旷到</label>
          <input class="input" v-model="form.absent">
        </div>
        <div class="formerr" v-if="err">{{ err }}</div>
        <button class="btn btn-primary btn-block" :disabled="busy" @click="save">{{ busy ? '保存中…' : '保存' }}</button>
        <button class="btn btn-block mt8" @click="form = null">取消</button>
      </div>
    </div>
  </div>`,

  data() {
    return {
      date: U.today(), today: U.today(), kind: 'none', weekNo: null,
      deadline: null, loading: true, rows: [], busy: false, err: '', form: null,
      teamExpected: 0, opened: {}, hist: {}, histLoading: {},
    }
  },
  computed: {
    dateText() {
      return this.date.slice(5).replace('-', '月') + '日 ' + U.weekdayCN(this.date)
    },
    kindText() {
      if (this.kind === 'exercise') return '早操'
      if (this.kind === 'study') return '早自习'
      return '无任务'
    },
    deadlineText() { return this.deadline ? U.dayTime(this.deadline) : '' },
    // 班级与检查组语义不同，分开统计（PRD 8.9 S1）
    tally() { return U.tally(this.rows) },
  },
  mounted() { this.load() },
  methods: {
    go(p) { Store.nav(p) },
    names(a) { return Array.isArray(a) ? a : [] },
    split(s) {
      return String(s || '').split(/[\s,，、]+/).map((x) => x.trim()).filter(Boolean)
    },
    shift(n) {
      const t = U.addDays(this.date, n)
      if (t > this.today) return
      this.date = t
      this.load()
    },
    async load() {
      this.loading = true
      this.opened = {}
      this.hist = {}
      this.histLoading = {}
      try {
        const d = await API.morning.day(this.date)
        this.kind = d.kind || 'none'
        this.weekNo = d.week_no
        this.deadline = d.deadline || null
        this.teamExpected = d.checker_team_expected || 0
        // 不再过滤 kind：检查组那一行也要留在同一屏（PRD 8.9 S1）
        this.rows = d.classes || []
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
    },
    edit(c) {
      this.err = ''
      const r = c.record
      this.form = {
        class_id: c.class_id, class_name: c.name,
        // 检查组那行预填「启用 member 数 + 1」，仍可手改（PRD 8.9 S2）
        expected: r ? r.expected : (c.kind === 'checker_team' ? this.teamExpected : null),
        actual: r ? r.actual : null,
        leave: r ? this.names(r.leave).join(' ') : '',
        late: r ? this.names(r.late).join(' ') : '',
        absent: r ? this.names(r.absent).join(' ') : '',
      }
    },
    async save() {
      this.err = ''
      const f = this.form
      if (f.expected === null || f.expected === '') { this.err = '请填应到人数'; return }
      if (f.actual === null || f.actual === '') { this.err = '请填实到人数'; return }
      this.busy = true
      try {
        await API.morning.save({
          class_id: f.class_id, check_date: this.date,
          expected: Number(f.expected), actual: Number(f.actual),
          leave: this.split(f.leave), late: this.split(f.late), absent: this.split(f.absent),
        })
        this.form = null
        U.toast('已保存')
        await this.load()
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
    async resetRevise(c) {
      if (!window.confirm('把「' + c.name + '」这条记录的修改次数恢复为满额？')) return
      try {
        await API.ops.reviseReset(c.class_id, this.date)
        U.toast('已恢复修改次数')
        this.hist[c.class_id] = null   // 留痕会多一条，下次展开重新拉
        await this.load()
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
    dayTime(ts) { return ts ? U.dayTime(ts) : '' },
    roleText(r) { return U.roleText(r) },
    // 留痕按需拉取：默认收起，不展开就不发请求（PRD 8.9 E1）
    async toggleHistory(c) {
      const id = c.class_id
      if (this.opened[id]) { this.opened[id] = false; return }
      this.opened[id] = true
      if (this.hist[id]) return
      this.histLoading[id] = true
      try {
        const d = await API.ops.history(id, this.date)
        this.hist[id] = d.items || []
      } catch (e) {
        U.toast(U.errText(e), 'bad')
        this.hist[id] = []
      } finally {
        this.histLoading[id] = false
      }
    },
    async asUser(c) {
      if (!window.confirm('以「' + (c.checker_name || '该检查员') + '」的身份登录？\n\n有效期 4 小时，顶部会出现橙色横幅，点「退出」即可回到自己的账号。')) return
      try {
        const d = await Store.impersonate(c.checker_id)
        U.toast('已切换为 ' + d.name)
        Store.nav('/morning')
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
  },
}

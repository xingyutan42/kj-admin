// 学委端：提交自习安排（PRD 8.13 / 8.15 / 8.16 / 8.17）
// ------------------------------------------------------------
// 8.17 起改为「聚合入口 + 三步向导」：
//   入口只看状态（哪一周 / 交没交 / 多少条）→ 选周 → 逐条填写 → 确认提交
// 硬校验：周几 / 节次 / 教室 / 应到人数 任一为空都不能保存；提交前再全量校验一遍。
// 校验口径集中在 U.planRowMissing()，组件只负责展示，避免两处规则漂移。
//
// 业务约束仍全部在数据库函数里：只能改本班、不能改过去周次、已有抢占时拒绝整周覆盖。
window.Views = window.Views || {}

window.Views.LeaderPlan = {
  template: `
  <div class="shell leader-page" :class="{ 'has-dock': docked }" style="max-width:640px">

    <div class="card mt12" v-if="loading"><div class="tiny muted">加载中…</div></div>

    <div class="card mt12" v-else-if="!clsId && role === 'leader'">
      <div class="notice warn">你的账号还没有绑定班级，请联系管理员在「班级绑定」里分配后再提交。</div>
    </div>

    <template v-else>

      <!-- ==================== 入口 ==================== -->
      <template v-if="stage === 'entry'">
        <div class="wiz-h">自习安排</div>
        <div class="tiny muted">{{ clsName || '全部班级' }} · 学委</div>

        <div class="card mt12">
          <div class="row between">
            <div>
              <div class="pb-w">{{ weekNo ? '第 ' + weekNo + ' 周' : '未设置学期' }}</div>
              <div class="tiny mt4">{{ rangeText }}<span v-if="weekTag"> · {{ weekTag }}</span></div>
            </div>
            <span class="pillx" :class="items.length ? 'ok' : 'warn'">{{ items.length ? '已提交' : '未提交' }}</span>
          </div>
          <div class="tiny mt8">当前 {{ items.length }} 条 · 应到合计 {{ sumExpected }} 人</div>
          <div class="tiny mt4" v-if="updatedAt">最后更新 {{ updatedText }}</div>
          <div class="tiny danger mt8" v-if="!canEdit">这一周已过期，只能查看，不能修改。</div>
        </div>

        <button class="btn btn-primary btn-lg btn-block mt12" v-if="canEdit" @click="start">开始填写</button>
        <button class="btn btn-lg btn-block mt8" v-if="canEdit && prevItems.length" @click="carryLast">
          带入上周的 {{ prevItems.length }} 条
        </button>
        <button class="btn btn-lg btn-block mt8" v-if="!canEdit && items.length" @click="showLast = true">
          查看这一周的 {{ items.length }} 条
        </button>

        <div class="center mt12">
          <a class="link tiny" @click="weekSheet = true">切换周次</a>
        </div>

        <div class="card mt12" v-if="items.length && showLast">
          <div class="crow" v-for="(it, i) in items" :key="i">
            <span class="wk">{{ wdName(it.weekday) }}</span>
            <span class="pr">{{ periodText(it) }}</span>
            <span class="rm">{{ it.room || '未填教室' }}</span>
            <span class="ex">应到 {{ it.expected_count || '—' }}</span>
          </div>
        </div>

        <div class="formerr mt12" v-if="err">{{ err }}</div>
        <div class="st ok mt8" v-if="msg">{{ msg }}</div>

        <div class="tiny muted center mt16">提交后成员才可开始抢查课名额</div>
      </template>

      <!-- ==================== 第 1 步：选周 ==================== -->
      <template v-else-if="stage === 'week'">
        <div class="steps"><i class="on"></i><i></i><i></i></div>
        <div class="wiz-h mt12">先选是哪一周</div>
        <div class="tiny muted">第 1 步 / 共 3 步</div>

        <button v-for="w in weekOptions" :key="w.start" class="wk-opt mt8"
                :class="{ on: w.start === weekStart }" @click="chooseWeek(w.start)">
          <span>
            <span class="wo-l">{{ w.name }}</span>
            <span class="wo-r">{{ w.range }}</span>
          </span>
          <span class="tiny muted">{{ w.hint }}</span>
        </button>

        <div class="dock">
          <button class="btn btn-primary btn-lg btn-block" @click="goEnter">下一步：填写条目</button>
        </div>
        <div class="center mt12"><a class="link tiny" @click="stage = 'entry'">返回入口</a></div>
      </template>

      <!-- ==================== 第 2 步：填条目 ==================== -->
      <template v-else-if="stage === 'enter'">
        <div class="steps"><i class="on"></i><i class="on"></i><i></i></div>
        <div class="row between mt12">
          <div>
            <div class="wiz-h" style="margin:0">第 2 步 · 填条目</div>
            <div class="tiny muted">第 {{ cursorNo }} 条 · 四个字段都要填</div>
          </div>
          <span class="pillx gray">已填 {{ items.length }} 条</span>
        </div>

        <div class="card mt12">
          <div class="label">周几<span class="req">*</span></div>
          <div class="pills">
            <button v-for="n in 7" :key="n" class="pbtn" :class="{ act: draft.weekday === n }"
                    @click="draft.weekday = n">{{ wdName(n) }}</button>
          </div>

          <div class="label mt12">节次<span class="req">*</span></div>
          <div class="pills">
            <button v-for="p in presets" :key="p.start" class="pbtn"
                    :class="{ act: draft.period_start === p.start && draft.period_end === p.end }"
                    @click="setPeriod(p)">{{ p.start }}–{{ p.end }}</button>
          </div>

          <div class="label mt12">教室<span class="req">*</span></div>
          <div class="row" style="gap:6px">
            <input class="input" v-model="draft.room" placeholder="如 2108" style="flex:1" list="roomHistoryList">
            <datalist id="roomHistoryList">
              <option v-for="r in roomHistory" :key="r" :value="r"></option>
            </datalist>
            <button v-if="roomHint" class="btn btn-sm" @click="draft.room = roomHint">沿用 {{ roomHint }}</button>
          </div>

          <div class="label mt12">应到人数<span class="req">*</span></div>
          <input class="input" type="number" inputmode="numeric" min="1" max="50"
                 v-model="draft.expected_count" :placeholder="expPlaceholder">

          <div class="hint bad" v-if="missingText">{{ missingText }}</div>
          <div class="hint" v-else>✓ 这一条已完整，可以保存</div>
        </div>

        <div class="dock">
          <button class="btn btn-primary btn-lg btn-block" :disabled="!rowReady" @click="saveRow">
            {{ editIndex >= 0 ? '保存修改' : '保存，继续填下一条' }}
          </button>
          <button class="btn btn-lg btn-block mt8" v-if="items.length && editIndex < 0" @click="stage = 'confirm'">
            填完了，去确认（{{ items.length }} 条）
          </button>
        </div>
        <div class="center mt12"><a class="link tiny" @click="stage = 'entry'">先回入口</a></div>
      </template>

      <!-- ==================== 第 3 步：确认 ==================== -->
      <template v-else-if="stage === 'confirm'">
        <div class="steps"><i class="on"></i><i class="on"></i><i class="on"></i></div>
        <div class="wiz-h mt12">第 3 步 · 确认</div>
        <div class="tiny muted">第 {{ weekNo }} 周 · {{ items.length }} 条 · 提交后整周覆盖</div>

        <div class="card mt12" v-if="items.length">
          <div class="crow" v-for="(it, i) in items" :key="i" @click="editRow(i)">
            <span class="wk">{{ wdName(it.weekday) }}</span>
            <span class="pr">{{ periodText(it) }}</span>
            <span class="rm">{{ it.room || '未填教室' }}</span>
            <span class="ex">应到 {{ it.expected_count || '—' }}</span>
          </div>
          <div class="row between mt8 tiny">
            <span>应到合计</span><span class="strong ink2">{{ sumExpected }} 人</span>
          </div>
        </div>

        <div class="notice mt12" v-if="!items.length">还没有条目，退回上一步填一条。</div>
        <div class="formerr mt12" v-if="incompleteText">{{ incompleteText }}</div>
        <div class="formerr mt12" v-if="duplicateText">{{ duplicateText }}</div>
        <div class="formerr mt12" v-if="err">{{ err }}</div>
        <div class="st ok mt8" v-if="msg">{{ msg }}</div>

        <div class="dock">
          <button class="btn btn-primary btn-lg btn-block" :disabled="busy || incomplete || duplicates.length" @click="submit">
            {{ busy ? '提交中…' : '确认提交（' + items.length + ' 条）' }}
          </button>
        </div>
        <div class="center mt12"><a class="link tiny" @click="stage = 'enter'">返回修改</a></div>
      </template>

      <!-- ==================== 完成 ==================== -->
      <template v-else-if="stage === 'done'">
        <div class="card mt12 center" style="padding:34px 16px">
          <div class="done-ic">✓</div>
          <div class="wiz-h">已提交 {{ items.length }} 条</div>
          <div class="tiny muted mt4">
            第 {{ weekNo }} 周 · 应到合计 {{ sumExpected }} 人<br>成员现在可以开始抢查课名额
          </div>
        </div>
        <button class="btn btn-primary btn-lg btn-block mt12" @click="backHome">回到入口</button>
      </template>

    </template>

    <!-- 周选择 -->
    <div class="mask mask-center" v-if="weekSheet" @click.self="weekSheet = false">
      <div class="sheet sheet-center">
        <h3>选择周次</h3>
        <button v-for="w in weekOptions" :key="'s' + w.start" class="wk-opt"
                :class="{ on: w.start === weekStart }" @click="chooseWeek(w.start)">
          <span>
            <span class="wo-l">{{ w.name }}</span>
            <span class="wo-r">{{ w.range }}</span>
          </span>
          <span class="tiny muted">{{ w.hint }}</span>
        </button>
        <button class="btn btn-block mt12" @click="weekSheet = false">关闭</button>
      </div>
    </div>
  </div>`,

  data() {
    return {
      weekStart: U.addDays(U.mondayOf(U.today()), 7),
      weekNo: null, clsId: null, clsName: '', role: '',
      items: [], prevItems: [], updatedAt: null, baseExpected: null, roomHistory: [],
      stage: 'entry', editIndex: -1,
      draft: { weekday: 0, period_start: null, period_end: null, room: '', expected_count: '' },
      loading: true, busy: false, err: '', msg: '', canEdit: false,
      weekSheet: false, showLast: false,
    }
  },
  computed: {
    termStart() { return Store.store.settings.term_start_date || '' },
    docked() { return this.stage === 'week' || this.stage === 'enter' || this.stage === 'confirm' },
    rangeText() { return this.weekStart ? this.weekStart + ' ~ ' + U.addDays(this.weekStart, 6) : '' },
    weekTag() {
      const mon = U.mondayOf(U.today())
      if (this.weekStart === mon) return '本周'
      if (this.weekStart === U.addDays(mon, 7)) return '下周'
      if (this.weekStart === U.addDays(mon, -7)) return '上周'
      return ''
    },
    updatedText() { return this.updatedAt ? U.dayTime(this.updatedAt) : '尚未提交' },
    presets() { return U.periodPresets() },
    roomHint() {
      return this.roomHistory[0] || ''
    },
    // 同一天同一节次出现两条即为重复（同一班级不可能同时上两个自习）
    duplicates() {
      const seen = {}
      const out = []
      this.items.forEach((it, i) => {
        const k = it.weekday + ':' + it.period_start + '-' + it.period_end
        if (seen[k] !== undefined) out.push({ i, first: seen[k] })
        else seen[k] = i
      })
      return out
    },
    duplicateText() {
      if (!this.duplicates.length) return ''
      return this.duplicates.map((d) =>
        '第 ' + (d.i + 1) + ' 条与第 ' + (d.first + 1) + ' 条重复（' +
        this.wdName(this.items[d.i].weekday) + ' ' + this.periodText(this.items[d.i]) + '）'
      ).join('；')
    },
    sumExpected() {
      return (this.items || []).reduce((s, x) => s + (Number(x.expected_count) || 0), 0)
    },
    expPlaceholder() {
      return this.baseExpected ? '1–50，本班 ' + this.baseExpected + ' 人' : '1–50'
    },
    missing() { return U.planRowMissing(this.draft) },
    missingText() { return this.missing.length ? '还缺：' + this.missing.join('、') : '' },
    rowReady() { return this.missing.length === 0 },
    cursorNo() { return this.editIndex >= 0 ? this.editIndex + 1 : this.items.length + 1 },
    incomplete() { return U.planRowsIncomplete(this.items) },
    incompleteText() {
      if (!this.items.length) return ''
      for (let i = 0; i < this.items.length; i++) {
        const m = U.planRowMissing(this.items[i])
        if (m.length) return '第 ' + (i + 1) + ' 条还缺：' + m.join('、')
      }
      return ''
    },
    weekOptions() {
      const mon = U.mondayOf(U.today())
      const mk = (offset, name) => {
        const s = U.addDays(mon, offset)
        const wl = U.weekLabel(this.termStart, s)
        return {
          name: name + (wl ? ' · ' + wl : ''),
          start: s,
          range: s.slice(5, 10).replace('-', '/') + '–' + U.addDays(s, 6).slice(5, 10).replace('-', '/'),
          hint: s === this.weekStart ? '当前' : '',
        }
      }
      return [mk(-7, '上周'), mk(0, '本周'), mk(7, '下周')]
    },
  },
  mounted() { this.load() },
  methods: {
    wdName(n) { return ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'][n] || '' },
    periodText(it) { return U.periodLabel(it.period_start, it.period_end) },
    emptyDraft() {
      return { weekday: 0, period_start: null, period_end: null, room: '', expected_count: '' }
    },
    norm(x) {
      return {
        weekday: Number(x.weekday) || 0,
        period_start: Number(x.period_start) || null,
        period_end: Number(x.period_end) || null,
        room: x.room || '',
        note: x.note || '',
        picked_by: x.picked_by || '',
        expected_count: x.expected_count === null || x.expected_count === undefined ? '' : x.expected_count,
      }
    },
    start() {
      this.err = ''
      this.msg = ''
      this.stage = 'week'
      window.scrollTo(0, 0)
    },
    goEnter() {
      this.editIndex = -1
      this.draft = this.emptyDraft()
      this.stage = 'enter'
      window.scrollTo(0, 0)
    },
    setPeriod(p) {
      this.draft.period_start = p.start
      this.draft.period_end = p.end
    },
    roomKey() {
      return 'qk_rooms_' + (this.clsId || 'me')
    },
    readRooms() {
      try {
        const raw = localStorage.getItem(this.roomKey())
        const arr = raw ? JSON.parse(raw) : []
        return Array.isArray(arr) ? arr.slice(0, 5) : []
      } catch (e) { return [] }
    },
    rememberRoom(room) {
      const r = String(room || '').trim()
      if (!r) return
      const list = [r].concat(this.roomHistory.filter((x) => x !== r)).slice(0, 5)
      this.roomHistory = list
      try { localStorage.setItem(this.roomKey(), JSON.stringify(list)) } catch (e) { /* 隐私模式忽略 */ }
    },
    // 保存一条：四个字段齐备才允许，不提供半截草稿
    saveRow() {
      if (!this.rowReady) return
      const row = {
        weekday: Number(this.draft.weekday),
        period_start: Number(this.draft.period_start),
        period_end: Number(this.draft.period_end),
        room: String(this.draft.room || '').trim(),
        note: '',
        picked_by: '',
        expected_count: Number(this.draft.expected_count),
      }
      // 同一时段只允许一条；编辑自身时排除自己
      const dupAt = this.items.findIndex((it, i) =>
        i !== this.editIndex &&
        Number(it.weekday) === row.weekday &&
        Number(it.period_start) === row.period_start &&
        Number(it.period_end) === row.period_end)
      if (dupAt >= 0) {
        this.err = '这个时段已经有一条了（第 ' + (dupAt + 1) + ' 条），请先改掉或删掉那一条'
        return
      }
      if (this.editIndex >= 0) {
        const old = this.items[this.editIndex]
        this.items.splice(this.editIndex, 1, Object.assign({}, old, row, { picked_by: old.picked_by || '' }))
      } else {
        this.items.push(row)
      }
      this.rememberRoom(row.room)
      this.editIndex = -1
      this.draft = this.emptyDraft()
      this.err = ''
      this.msg = ''
      window.scrollTo(0, 0)
    },
    editRow(i) {
      if (!this.canEdit) { this.err = '这一周已过期，只能查看'; return }
      const it = this.items[i]
      this.err = ''
      this.editIndex = i
      this.draft = {
        weekday: it.weekday,
        period_start: it.period_start,
        period_end: it.period_end,
        room: it.room,
        expected_count: it.expected_count,
      }
      this.stage = 'enter'
      window.scrollTo(0, 0)
    },
    chooseWeek(s) {
      this.weekSheet = false
      if (s === this.weekStart) return
      this.weekStart = s
      this.stage = 'entry'
      this.editIndex = -1
      this.showLast = false
      this.load()
    },
    async load() {
      this.loading = true
      this.err = ''
      this.msg = ''
      try {
        const prev = U.addDays(this.weekStart, -7)
        const d = await API.study.week(this.weekStart)
        this.weekNo = d.week_no
        this.role = d.role || ''
        this.clsId = d.my_class_id
        this.clsName = d.my_class_name
        this.canEdit = !!d.can_edit
        this.baseExpected = d.my_class_base_expected || null
        this.updatedAt = d.updated_at || null
        this.items = (d.items || []).map(this.norm)
        // 教室历史：本机记录 + 当前周已有教室，去重后取前 5 个
        const seen = []
        const addRoom = (r) => {
          const v = String(r || '').trim()
          if (v && seen.indexOf(v) < 0) seen.push(v)
        }
        this.readRooms().forEach(addRoom)
        this.items.forEach((it) => addRoom(it.room))
        this.roomHistory = seen.slice(0, 5)
        if (!this.canEdit) this.showLast = true
        API.study.week(prev).then((p) => {
          this.prevItems = (p.items || []).map(this.norm)
        }).catch(() => { this.prevItems = [] })
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.loading = false
      }
    },
    // 带入上周：直接进确认页，缺字段的条目会在那里被拦下
    carryLast() {
      if (!this.prevItems.length) { this.err = '上一周没有安排可以带入'; return }
      this.items = this.prevItems.map((x) => ({
        weekday: x.weekday,
        period_start: x.period_start,
        period_end: x.period_end,
        room: x.room,
        note: '',
        picked_by: '',
        expected_count: x.expected_count,
      }))
      this.editIndex = -1
      this.err = ''
      this.msg = '已带入上周的 ' + this.items.length + ' 条，检查后再提交'
      this.stage = 'confirm'
      window.scrollTo(0, 0)
    },
    async submit() {
      this.err = ''
      this.msg = ''
      // 提交前二次全量校验：防止通过「返回修改」绕过单条校验
      if (U.planRowsIncomplete(this.items)) {
        this.err = this.incompleteText || '还有条目没填完整，不能提交'
        return
      }
      this.busy = true
      try {
        const payload = this.items.map((x) => ({
          weekday: x.weekday,
          period_start: x.period_start,
          period_end: x.period_end,
          room: x.room,
          note: x.note || '',
          expected_count: Number(x.expected_count),
        }))
        const r = await API.study.save(this.weekStart, this.clsId, payload)
        this.msg = '已提交 ' + (r.saved || 0) + ' 条'
        await this.load()
        this.stage = 'done'
        await Store.refresh().catch(() => {})
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
    backHome() {
      this.stage = 'entry'
      this.showLast = true
      this.msg = ''
      this.err = ''
      window.scrollTo(0, 0)
    },
  },
}

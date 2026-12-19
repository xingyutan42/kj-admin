// 成员端：抢课池（抢下周的查课名额）
// ------------------------------------------------------------
// 语义：学委周末提交下周自习安排 → 管理员设开放窗口 → 成员在窗口内抢「下周」场次，
//       一场次一人，周一自动切换为下一轮。窗口未开 / 已结束 / 非下周，服务端都会拒绝。
// 2026-11-08 优化：我抢到/可抢优先排序、抢失败定位高亮、请求中全局禁用、
//                  后台标签页暂停轮询、过期响应丢弃。
window.Views = window.Views || {}

window.Views.GrabPool = {
  template: `
  <div class="shell">
    <div class="topbar">
      <div class="side"></div>
      <h1>抢课</h1>
      <div class="side right"><a class="link tiny" @click="goMe">我的</a></div>
    </div>

    <!-- 窗口状态 -->
    <div class="card mt12">
      <div class="row between">
        <div>
          <div class="strong">{{ headText }}</div>
          <div class="tiny muted mt4">{{ rangeText }}</div>
        </div>
        <div class="chip" :class="open ? 'on' : ''">{{ open ? '进行中' : stateText }}</div>
      </div>

      <div class="notice mt8" v-if="state === 'before'">
        距开放还有 <strong style="font-variant-numeric:tabular-nums">{{ countdown }}</strong>
        <div class="tiny muted mt4">{{ win.startText }} 开放<span v-if="win.endText"> · {{ win.endText }} 结束</span></div>
      </div>
      <div class="notice mt8" v-else-if="state === 'ended'">
        本轮已于 {{ win.endText }} 结束。已抢到的名额仍然有效。
      </div>
      <div class="notice mt8" v-else-if="state === 'closed'">
        抢课尚未开放，请等待管理员设置开放时间。
      </div>
      <div class="notice mt8" v-else>
        窗口开放中<span v-if="win.endText">，{{ win.endText }} 结束</span>。抢到后可在结束前取消。
      </div>

      <div class="row between mt12 tiny muted">
        <span>共 {{ total }} 个场次 · 已抢 {{ taken }}</span>
        <span>我已抢 <b style="color:#3056d3">{{ myPicks }}</b> 个</span>
      </div>
    </div>

    <div class="card mt12" v-if="loading"><div class="tiny muted">加载中…</div></div>

    <div class="card mt12" v-else-if="!items.length">
      <div class="notice">下周（{{ weekStart }} 起）还没有可抢场次。学委尚未提交安排，或本周没有自习。</div>
    </div>

    <template v-else>
      <div class="tiny muted mt16">下周场次 · 我抢到的与可抢的排在前面</div>
      <div v-for="it in sortedItems" :key="it.plan_id"
           :id="'slot-' + it.plan_id"
           class="card mt8"
           :class="{ 'slot-flash': flashId === it.plan_id }">
        <div class="row between">
          <div>
            <div class="sm strong">{{ it.class_name }}</div>
            <div class="tiny muted mt4">{{ wd(it.weekday) }} {{ period(it) }} · {{ it.room }}</div>
          </div>
          <div style="text-align:right">
            <div v-if="it.taken_by_me" class="tag ok">我抢到了</div>
            <div v-else-if="it.taken" class="tag bad">已被抢</div>
            <div v-else-if="it.pickable" class="tag free">可抢</div>
            <div v-else class="tag">未开放</div>
            <div class="tiny muted mt4" v-if="it.taken && !it.taken_by_me">{{ it.taken_by }}</div>
          </div>
        </div>
        <div class="row mt8" style="gap:8px">
          <button v-if="it.pickable" class="btn btn-primary btn-sm"
                  :disabled="anyBusy" @click="take(it)">
            {{ busyId === it.plan_id ? '抢课中…' : '抢这个名额' }}
          </button>
          <button v-if="it.taken_by_me && canCancel" class="btn btn-sm btn-ghost"
                  :disabled="anyBusy" @click="release(it)">取消</button>
          <span class="tiny muted" v-if="it.taken_by_me && !canCancel">本轮已结束，不能取消</span>
        </div>
      </div>
    </template>

    <div class="formerr mt12" v-if="err">{{ err }}</div>

    <div class="card mt16">
      <div class="hd"><h2>规则</h2></div>
      <div class="tiny muted">
        1. 只在开放窗口内可抢，抢的是<strong>下周</strong>的名额，周一切换下一轮。<br>
        2. 每个场次 1 人，先到先得；两个班共用教室时各自独立。<br>
        3. 抢到后需按场次去查课并登记；窗口结束前可取消。
      </div>
    </div>
  </div>`,

  data() {
    return {
      loading: true, err: '', busyId: null,
      weekStart: '', weekNo: null, state: 'closed', open: false,
      win: { start_at: null, end_at: null, startText: '', endText: '' },
      items: [], total: 0, taken: 0, myPicks: 0,
      nowTs: Date.now(), timer: null, tick: null,
      loadSeq: 0, visHandler: null, flashId: null, flashTimer: null,
    }
  },
  computed: {
    headText() {
      return this.weekNo ? ('下周 · 第 ' + this.weekNo + ' 周') : '下周场次'
    },
    rangeText() {
      if (!this.weekStart) return ''
      return this.weekStart + ' ~ ' + U.addDays(this.weekStart, 6)
    },
    stateText() {
      if (this.state === 'before') return '未开始'
      if (this.state === 'ended') return '已结束'
      return '未开放'
    },
    canCancel() {
      return this.state === 'open' || this.state === 'before'
    },
    anyBusy() {
      return !!this.busyId
    },
    // 我抢到的 → 可抢 → 已被抢 → 未开放；同组内保持服务端顺序
    sortedItems() {
      const rank = (it) => {
        if (it.taken_by_me) return 0
        if (it.pickable) return 1
        if (it.taken) return 2
        return 3
      }
      return (this.items || []).slice().sort((a, b) => rank(a) - rank(b))
    },
    countdown() {
      const t = this.win.start_at ? Date.parse(this.win.start_at) : 0
      if (!t) return ''
      const left = Math.max(0, t - this.nowTs)
      const s = Math.ceil(left / 1000)
      const h = Math.floor(s / 3600)
      const m = Math.floor((s % 3600) / 60)
      const p = (n) => String(n).padStart(2, '0')
      return (h > 0 ? h + ':' + p(m) : p(m)) + ':' + p(s % 60)
    },
  },
  mounted() {
    this.load()
    // 后台标签页不轮询；回到前台立即补一次，避免错过开抢时间
    this.timer = setInterval(() => { if (!document.hidden) this.load(true) }, 15000)
    this.tick = setInterval(() => {
      if (document.hidden) return
      this.nowTs = Date.now()
      // 到点自动刷新，不必手动下拉
      if (this.state === 'before' && this.win.start_at && this.nowTs >= Date.parse(this.win.start_at)) {
        this.load(true)
      }
    }, 1000)
    this.visHandler = () => { if (!document.hidden) this.load(true) }
    document.addEventListener('visibilitychange', this.visHandler)
  },
  unmounted() {
    clearInterval(this.timer)
    clearInterval(this.tick)
    if (this.flashTimer) clearTimeout(this.flashTimer)
    if (this.visHandler) document.removeEventListener('visibilitychange', this.visHandler)
  },
  methods: {
    goMe() { Store.nav('/me') },
    wd(n) { return ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'][n] || '' },
    period(it) {
      return it.period_start === it.period_end
        ? '第' + it.period_start + '节'
        : '第' + it.period_start + '-' + it.period_end + '节'
    },
    async load(silent) {
      // 请求序号：轮询与用户操作并发时，过期响应不得覆盖新状态
      const seq = ++this.loadSeq
      if (!silent) this.loading = true
      try {
        const d = await API.pool.get()
        if (seq !== this.loadSeq) return
        this.weekStart = d.week_start
        this.weekNo = d.week_no
        this.state = (d.window && d.window.state) || 'closed'
        this.open = !!(d.window && d.window.open)
        const w = d.window || {}
        this.win = {
          start_at: w.start_at, end_at: w.end_at,
          startText: w.start_at ? U.dayTime(w.start_at) : '',
          endText: w.end_at ? U.dayTime(w.end_at) : '',
        }
        this.items = d.items || []
        this.total = d.total_slots || 0
        this.taken = d.taken_slots || 0
        this.myPicks = d.my_picks || 0
        this.err = ''
      } catch (e) {
        if (seq !== this.loadSeq) return
        this.err = U.errText(e)
      } finally {
        if (seq === this.loadSeq) this.loading = false
      }
    },
    // 抢失败后把视图滚到那一行并高亮 2.5 秒，避免"报错了但找不到是哪条"
    locate(planId) {
      if (!planId) return
      this.flashId = planId
      if (this.flashTimer) clearTimeout(this.flashTimer)
      this.$nextTick(() => {
        const el = document.getElementById('slot-' + planId)
        if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      })
      this.flashTimer = setTimeout(() => { this.flashId = null }, 2500)
    },
    async take(it) {
      if (this.anyBusy) return
      this.busyId = it.plan_id
      this.err = ''
      try {
        await API.pool.take(it.plan_id)
        U.toast('抢到了：' + it.class_name + ' · ' + this.wd(it.weekday))
        await this.load(true)
        await Store.refresh().catch(() => {})
      } catch (e) {
        this.err = U.errText(e)
        const pid = it.plan_id
        await this.load(true)
        this.locate(pid)
      } finally {
        this.busyId = null
      }
    },
    async release(it) {
      if (this.anyBusy) return
      if (!window.confirm('确定取消「' + it.class_name + ' ' + this.wd(it.weekday) + '」的名额？取消后可能被别人抢走。')) return
      this.busyId = it.plan_id
      this.err = ''
      try {
        await API.pool.release(it.plan_id)
        U.toast('已取消')
        await this.load(true)
        await Store.refresh().catch(() => {})
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busyId = null
      }
    },
  },
}

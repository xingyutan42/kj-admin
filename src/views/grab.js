// 选课首页 / 我的课程 / 个人中心
window.Views = window.Views || {}

window.Views.HomeView = {
  template: `
  <div class="shell">
    <div class="topbar">
      <div class="side"></div>
      <h1>在线选课</h1>
      <div class="side right"><a class="link tiny" @click="goMe">{{ me.name }}</a></div>
    </div>

    <div class="card mt12" v-if="isAdmin">
      <div class="notice">管理员不参与选课，本页仅查看课程占用情况；如名下有历史选课，请点「退课」释放，或到「管理 · 课程」调整名额。</div>
    </div>

    <div class="card mt12" v-if="!isAdmin && startLeft > 0 && settings.grab_open">
      <div class="notice">
        <div class="row between">
          <span>距离开抢还有</span>
          <strong style="font-variant-numeric:tabular-nums">{{ countdownText }}</strong>
        </div>
        <div class="tiny mt4">开抢时间 {{ startText }}；已被选走的课程可以先排队候补。</div>
      </div>
    </div>

    <div class="card mt12" v-if="!settings.grab_open">
      <div class="notice">选课尚未开始或已结束，请等待管理员开启。</div>
    </div>

    <div class="card mt12" v-if="openNow && !isAdmin && myCount < settings.min_courses">
      <div class="notice">请至少选 <strong>{{ settings.min_courses }}</strong> 门课（你已选 {{ myCount }} 门）</div>
    </div>

    <div class="card mt12" v-if="!isAdmin && myCount >= settings.warn_courses">
      <div class="notice warn">你已经选了 <strong>{{ myCount }}</strong> 门课，已达到 {{ settings.warn_courses }} 门提醒线，请确认是否继续。</div>
    </div>

    <div class="row mt12" style="gap:8px;flex-wrap:wrap">
      <span class="tiny muted">大一课程 · 共 {{ list.length }} 门<span v-if="!isAdmin"> · 你已选 {{ myCount }} 门</span></span>
    </div>

    <div class="mt12">
      <div v-if="loading" class="empty">加载中…</div>
      <div v-else-if="!filtered.length" class="empty">没有符合条件的课程</div>

      <div v-for="c in filtered" :key="c.id" class="card mt8">
        <div class="row between">
          <div>
            <div class="sm strong">{{ c.name }}</div>
            <div class="tiny muted mt4">{{ c.grade }}<span v-if="c.category"> · {{ c.category }}</span>
              <span v-if="c.note"> · {{ c.note }}</span></div>
          </div>
          <div style="text-align:right">
            <div v-if="c.mine" class="tag ok">我选到了</div>
            <div v-else-if="c.taken_by" class="tag bad">已被选走</div>
            <div v-else-if="openNow && !isAdmin" class="tag free">可选</div>
            <div v-else-if="openNow" class="tag">未选</div>
            <div v-else class="tag">未开放</div>
            <div class="tiny muted mt4" v-if="c.taken_name && !c.mine">{{ c.taken_name }}</div>
            <div class="badge badge-warn mt4" v-if="c.mine && c.source === 'waitlist'">候补补位</div>
          </div>
        </div>
        <div class="row mt8 wrap" style="gap:8px">
          <button v-if="!c.taken_by && openNow && !isAdmin" class="btn btn-primary btn-sm" :disabled="busyId === c.id" @click="grab(c)">
            {{ busyId === c.id ? '选课中…' : '选这门课' }}
          </button>
          <button v-if="c.taken_by && !c.mine && !isAdmin && !c.i_wait" class="btn btn-sm" :disabled="waitBusy === c.id" @click="joinWait(c)">
            {{ waitBusy === c.id ? '排队中…' : '排队候补' }}
          </button>
          <button v-if="c.i_wait" class="btn btn-sm btn-ghost" :disabled="waitBusy === c.id" @click="leaveWait(c)">
            取消候补（第 {{ c.my_wait_pos }} 位）
          </button>
          <button v-if="c.mine" class="btn btn-sm" @click="goRecord(c)">登记查课</button>
          <button v-if="c.mine" class="btn btn-sm btn-ghost" :disabled="busyId === c.id" @click="release(c)">退课</button>
          <span class="tiny muted" v-if="c.record_count > 0">已登记 {{ c.record_count }} 次查课</span>
          <span class="badge badge-warn" v-if="c.taken_by && c.wait_count && !c.mine">{{ c.wait_count }} 人候补</span>
        </div>
      </div>
    </div>

    <!-- 超量红字确认 -->
    <div class="mask mask-center" v-if="confirmCourse">
      <div class="sheet sheet-center">
        <h3 class="danger">注意：超过 {{ settings.warn_courses }} 门提醒</h3>
        <div class="sub">
          你已经选了 <strong class="danger">{{ myCount }}</strong> 门课，再选这门将达到
          <strong class="danger">{{ myCount + 1 }}</strong> 门，已超过建议的 {{ settings.warn_courses }} 门。<br>
          确定还要继续选《{{ confirmCourse.name }}》吗？
        </div>
        <button class="btn btn-primary btn-block" :disabled="busyId" @click="doGrab">确定继续选</button>
        <button class="btn btn-block mt8" @click="confirmCourse = null">取消</button>
      </div>
    </div>
  </div>`,

  data() {
    return {
      list: [], loading: true, busyId: null, waitBusy: null, confirmCourse: null, timer: null,
      tick: null, nowTs: Date.now(), opened: false,
    }
  },
  computed: {
    me() { return Store.store.me || {} },
    isAdmin() { return !!Store.store.isAdmin },
    settings() { return Store.store.settings },
    filtered() { return this.list },
    myCount() { return this.list.filter((c) => c.mine).length },
    startAt() {
      const v = this.settings.grab_start_at
      if (!v) return 0
      const t = Date.parse(v)
      return isNaN(t) ? 0 : t
    },
    startLeft() {
      return this.startAt ? Math.max(0, this.startAt - this.nowTs) : 0
    },
    openNow() {
      if (!this.settings.grab_open) return false
      return !this.startAt || this.nowTs >= this.startAt
    },
    countdownText() {
      const total = Math.ceil(this.startLeft / 1000)
      const h = Math.floor(total / 3600)
      const m = Math.floor((total % 3600) / 60)
      const s = total % 60
      const p = (n) => String(n).padStart(2, '0')
      return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`
    },
    startText() {
      return this.startAt ? U.dayTime(new Date(this.startAt)) : ''
    },
  },
  mounted() {
    this.load()
    this.timer = setInterval(() => this.load(true), 10000)
    this.tick = setInterval(() => {
      this.nowTs = Date.now()
      if (this.startAt && this.nowTs >= this.startAt && !this.opened) {
        this.opened = true
        this.load(true)
        Store.refresh().catch(() => {})
      }
    }, 1000)
  },
  unmounted() {
    clearInterval(this.timer)
    clearInterval(this.tick)
  },
  methods: {
    goMe() { Store.nav('/me') },
    goRecord(c) { Store.nav('/record/new/' + c.id) },
    async load(silent) {
      if (!silent) this.loading = true
      try {
        const d = await Store.rpc('courses_all')
        this.list = (d && d.courses) || []
      } catch (e) {
        if (!silent) U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
    },
    grab(c) {
      if (this.isAdmin) { U.toast('管理员不参与选课', 'bad'); return }
      if (!this.openNow) { U.toast('选课还没开始', 'bad'); return }
      if (this.myCount >= this.settings.warn_courses) {
        this.confirmCourse = c
        return
      }
      this.doGrabWith(c)
    },
    doGrab() {
      const c = this.confirmCourse
      this.confirmCourse = null
      if (c) this.doGrabWith(c)
    },
    async doGrabWith(c) {
      this.busyId = c.id
      try {
        await Store.rpc('grab_course', { p_course_id: c.id })
        U.toast('选课成功！')
        await this.load(true)
        await Store.refresh()
      } catch (e) {
        const msg = U.errText(e)
        U.toast(msg, 'bad')
        Store.rpc('op_log_client', { p_action: 'grab', p_target: c.name, p_detail: msg }).catch(() => {})
        await this.load(true)
      } finally {
        this.busyId = null
      }
    },
    async joinWait(c) {
      this.waitBusy = c.id
      try {
        const d = await Store.rpc('waitlist_join', { p_course_id: c.id })
        U.toast('已加入候补，第 ' + ((d && d.pos) || 1) + ' 位')
        await this.load(true)
      } catch (e) {
        const msg = U.errText(e)
        U.toast(msg, 'bad')
        await this.load(true)
      } finally {
        this.waitBusy = null
      }
    },
    async leaveWait(c) {
      this.waitBusy = c.id
      try {
        await Store.rpc('waitlist_leave', { p_course_id: c.id })
        U.toast('已取消候补')
        await this.load(true)
      } catch (e) {
        U.toast(U.errText(e), 'bad')
        await this.load(true)
      } finally {
        this.waitBusy = null
      }
    },
    async release(c) {
      if (!window.confirm('确定退掉《' + c.name + '》吗？退课后名额将释放给候补同学。')) return
      this.busyId = c.id
      try {
        const d = await Store.rpc('release_course', { p_course_id: c.id })
        U.toast(d && d.assigned ? '已退课，名额已自动补给 ' + d.assigned.user_name : '已退课')
        await this.load(true)
        await Store.refresh()
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.busyId = null
      }
    },
  },
}

window.Views.MyView = {
  template: `
  <div class="shell">
    <div class="topbar">
      <div class="side"></div>
      <h1>我的</h1>
      <div class="side right"><a class="link tiny" @click="goMe">设置</a></div>
    </div>

    <div class="card mt12">
      <div class="row between">
        <div class="strong">{{ me.name }}</div>
        <div class="tiny muted">{{ me.student_no }} · {{ me.role === 'admin' ? '管理员' : '成员' }}</div>
      </div>
      <div class="tiny muted mt8" v-if="!isAdmin">已选 {{ courses.length }} 门课 · 已登记 {{ records.length }} 次查课</div>
      <div class="tiny muted mt8" v-else>管理员不参与选课 · 已登记 {{ records.length }} 次查课</div>
    </div>

    <div class="mt16 sm strong">我选的课（{{ courses.length }}）</div>
    <div v-if="!courses.length" class="empty">{{ isAdmin ? '管理员不参与选课' : '还没有选课，去「选课」页看看吧' }}</div>
    <div v-for="c in courses" :key="c.id" class="card mt8">
      <div class="row between">
        <div>
          <div class="sm strong">{{ c.course_name }}</div>
          <div class="tiny muted mt4">{{ c.grade }} · 选于 {{ short(c.grabbed_at) }}</div>
        </div>
        <div style="text-align:right">
          <span class="badge badge-warn" v-if="c.source === 'waitlist'">候补补位</span>
          <div class="tiny muted mt4" v-if="c.record_count">查课 {{ c.record_count }} 次</div>
        </div>
      </div>
      <div class="row mt8" style="gap:8px">
        <button class="btn btn-primary btn-sm" @click="goNew(c)">登记查课</button>
        <button class="btn btn-sm btn-ghost" @click="release(c)">退课</button>
      </div>
    </div>

    <div class="mt16 sm strong">我排队的课（{{ waitlist.length }}）</div>
    <div v-if="!waitlist.length" class="empty">没有正在候补的课程</div>
    <div v-for="w in waitlist" :key="w.id" class="card mt8">
      <div class="row between">
        <div>
          <div class="sm strong">{{ w.course_name }}</div>
          <div class="tiny muted mt4">第 {{ w.pos }} 位 · 排队于 {{ short(w.created_at) }}
            <span v-if="w.taken_name"> · 当前由 {{ w.taken_name }} 选到</span></div>
        </div>
        <button class="btn btn-sm btn-ghost" @click="cancelWait(w)">取消</button>
      </div>
    </div>

    <div class="mt16 sm strong">我的查课记录（{{ records.length }}）</div>
    <div v-if="!records.length" class="empty">还没有查课记录</div>
    <div v-for="r in records" :key="r.id" class="card mt8">
      <div class="row between">
        <div>
          <div class="sm strong">{{ r.course_name }}</div>
          <div class="tiny muted mt4">第{{ r.week_no }}周 · 实到 {{ r.actual_count }}/{{ r.expected_count }}
            <span v-if="r.absent_count" class="danger"> · 旷到 {{ r.absent_count }}</span></div>
          <div class="tiny mt4 disc-line">
            <span class="muted">课堂纪律：</span>
            <span :class="phoneTotal(r) ? 'danger' : 'muted'">玩手机 {{ phoneTotal(r) }}</span>
            <span class="muted"> · </span>
            <span :class="sleepTotal(r) ? 'danger' : 'muted'">睡觉 {{ sleepTotal(r) }}</span>
          </div>
        </div>
        <button class="btn btn-sm" @click="goEdit(r)">查看/修改</button>
      </div>
    </div>
  </div>`,

  data() {
    return { courses: [], records: [], waitlist: [], loading: true }
  },
  computed: {
    me() { return Store.store.me || {} },
    isAdmin() { return !!Store.store.isAdmin },
  },
  mounted() { this.load() },
  methods: {
    goMe() { Store.nav('/me') },
    goNew(c) { Store.nav('/record/new/' + c.course_id) },
    goEdit(r) { Store.nav('/record/edit/' + r.id) },
    short(ts) { return ts ? U.dayTime(ts) : '' },
    phoneTotal(r) { return (Number(r.phone_count) || 0) + (Number(r.phone_30) || 0) },
    sleepTotal(r) { return (Number(r.sleep_count) || 0) + (Number(r.sleep_30) || 0) },
    async load() {
      try {
        const [c, r] = await Promise.all([
          Store.rpc('my_courses'), Store.rpc('my_records'),
        ])
        this.courses = (c && c.courses) || []
        this.records = (r && r.records) || []
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
      // 候补接口可能还没迁移，失败时不影响主列表
      try {
        const w = await Store.rpc('waitlist_my')
        this.waitlist = (w && w.waitlist) || []
      } catch (e) {
        this.waitlist = []
      }
    },
    async release(c) {
      if (!window.confirm('确定退掉《' + c.course_name + '》吗？退课后名额将释放给候补同学。')) return
      try {
        const d = await Store.rpc('release_course', { p_course_id: c.course_id })
        U.toast(d && d.assigned ? '已退课，名额已自动补给 ' + d.assigned.user_name : '已退课')
        this.load()
        Store.refresh()
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
    async cancelWait(w) {
      try {
        await Store.rpc('waitlist_leave', { p_course_id: w.course_id })
        U.toast('已取消候补')
        this.load()
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
  },
}

window.Views.MeView = {
  template: `
  <div class="shell">
    <div class="topbar">
      <div class="side"></div>
      <h1>我的</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <div class="row between">
        <div>
          <div style="font-size:19px;font-weight:700">{{ me.name }}</div>
          <div class="tiny muted mt8">学号 {{ me.student_no }}<span v-if="me.title"> · {{ me.title }}</span></div>
        </div>
        <span class="badge" :class="isAdmin ? 'badge-pri' : (isLeader ? 'badge-warn' : '')">{{ roleName }}</span>
      </div>
      <div class="divider"></div>
      <div class="tiny muted" v-if="isAdmin">管理员不参与早操检查与抢课</div>
      <div class="tiny muted" v-else-if="isLeader">{{ clsName || '未绑定班级' }} · 负责提交本班自习安排</div>
      <div class="tiny muted" v-else>负责 {{ clsName || '本班' }} 的早操检查 · 下周已抢 {{ picksNext }} 个查课名额</div>
    </div>

    <div class="card" v-if="isLeader">
      <div class="hd"><h2>学委工作</h2></div>
      <div class="list">
        <div class="litem" @click="go('/plan')">
          <div class="row between">
            <div class="t1">提交下周自习安排</div>
            <span class="badge" :class="planSubmitted ? 'badge-ok' : 'badge-bad'">{{ planSubmitted ? '已提交' : '未提交' }}</span>
          </div>
          <div class="t2">{{ clsName || '未绑定班级' }} · 周末提交，提交后成员才能抢</div>
        </div>
      </div>
    </div>

    <div class="card" v-if="isAdmin">
      <div class="hd"><h2>管理</h2></div>
      <div class="list">
        <div class="litem" @click="go('/admin/morning')">
          <div class="t1">逐班列表</div>
          <div class="t2">按日逐班查看（网格之外的备用视图）</div>
        </div>
        <div class="litem" @click="go('/admin/plan')">
          <div class="t1">任务设置</div>
          <div class="t2">按周设置早操 / 早自习 / 无任务</div>
        </div>
        <div class="litem" @click="go('/admin/classes')">
          <div class="t1">班级绑定</div>
          <div class="t2">给每个班指定检查员与学委</div>
        </div>
        <div class="litem" @click="go('/admin/courses')">
          <div class="t1">课程管理</div>
          <div class="t2">新增、编辑、释放名额</div>
        </div>
        <div class="litem" @click="go('/admin/members')">
          <div class="t1">成员管理</div>
          <div class="t2">新增、停用、重置密码</div>
        </div>
        <div class="litem" @click="go('/admin/resets')">
          <div class="row between">
            <div class="t1">忘记密码审核</div>
            <span class="badge badge-bad" v-if="pendingResets">{{ pendingResets }} 条待处理</span>
          </div>
          <div class="t2">通过后密码重置为学号</div>
        </div>
        <div class="litem" @click="go('/admin/waitlist')">
          <div class="row between">
            <div class="t1">候补队列</div>
            <span class="badge badge-warn" v-if="waitlistCount">{{ waitlistCount }} 人排队</span>
          </div>
          <div class="t2">释放名额时按顺序自动补位</div>
        </div>
        <div class="litem" @click="go('/admin/logs')">
          <div class="t1">操作日志</div>
          <div class="t2">选课 / 退课 / 释放 / 候补记录</div>
        </div>
        <div class="litem" @click="go('/admin/export')">
          <div class="t1">导出 Excel</div>
          <div class="t2">第N周自习情况</div>
        </div>
        <div class="litem" @click="go('/admin/settings')">
          <div class="t1">抢课窗口与规则</div>
          <div class="t2">开放时段、修改机会次数</div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="hd"><h2>账号</h2></div>
      <div class="list">
        <div class="litem" @click="go('/change')"><div class="t1">修改密码</div><div class="t2">修改后下次用新密码登录</div></div>
      </div>
    </div>

    <button class="btn btn-danger btn-block" @click="logout">退出登录</button>
    <div class="center tiny muted mt16">在线选课 · 内部使用</div>
  </div>`,

  computed: {
    me() { return Store.store.me || {} },
    stats() { return Store.store.stats },
    isAdmin() { return !!Store.store.isAdmin },
    isLeader() { return !!Store.store.isLeader },
    roleName() { return U.roleText(Store.store.role) },
    rs() { return Store.store.roleStats || {} },
    clsName() { return this.rs.class_name || '' },
    planSubmitted() { return !!this.rs.plan_submitted },
    picksNext() { return Number(this.rs.picks_next) || 0 },
    pendingResets() { return Store.store.pendingResets },
    waitlistCount() { return Store.store.waitlistCount },
  },
  mounted() { Store.refresh().catch(() => {}) },
  methods: {
    go(p) { Store.nav(p) },
    logout() { Store.logout() },
  },
}

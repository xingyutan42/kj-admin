// 管理端：总览 / 查课记录 / 课程管理 / 成员管理 / 密码审核 / 导出 / 设置
window.Views = window.Views || {}

window.Views.AdminHome = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"></div>
      <h1>管理 · 总览</h1>
      <div class="side right"><button class="iconbtn" @click="go('/admin/export')" title="导出">⤓</button></div>
    </div>

    <div class="card mt12">
      <div class="row between">
        <div>
          <div class="tiny muted">成员完成度</div>
          <div class="big" style="font-size:28px;font-weight:750;letter-spacing:-.8px">{{ donePct }}%</div>
        </div>
        <div style="text-align:right">
          <div class="tiny muted">已完成</div>
          <div class="strong">{{ completedCount }} / {{ memberCount }} 人</div>
        </div>
      </div>
      <div class="progress mt8"><i :style="{ width: donePct + '%' }"></i></div>
      <div class="row between tiny muted mt8">
        <span>已选 {{ memberEnrolled }} / {{ totalCourses }} 门</span>
        <span>剩余 {{ freeCourses }} 门</span>
      </div>
    </div>

    <div class="stat-grid mt12">
      <div class="stat">
        <div class="n">{{ memberCount }}</div>
        <div class="t">成员</div>
      </div>
      <div class="stat">
        <div class="n">{{ memberEnrolled }}</div>
        <div class="t">已选课次</div>
      </div>
      <div class="stat" :class="pendingMembers ? 'warn' : 'ok'">
        <div class="n">{{ pendingMembers }}</div>
        <div class="t">未完成成员</div>
      </div>
    </div>

    <div class="card mt12" v-if="pendingResets > 0">
      <div class="notice warn">有 <strong>{{ pendingResets }}</strong> 条忘记密码申请待处理
        <a class="link" href="#/admin/resets">去处理 →</a>
      </div>
    </div>

    <div class="card mt12">
      <div class="hd"><h2>管理功能</h2><span class="tiny muted">查课 {{ totalRecords }} 条 · 已查 {{ checkedCourses }} 门</span></div>
      <div class="row wrap" style="gap:8px">
        <a class="btn btn-sm" href="#/admin/records">查课记录</a>
        <a class="btn btn-sm" href="#/admin/courses">课程管理</a>
        <a class="btn btn-sm" href="#/admin/members">成员管理</a>
        <a class="btn btn-sm" href="#/admin/waitlist">候补队列<span v-if="waitlistCount">（{{ waitlistCount }}）</span></a>
        <a class="btn btn-sm" href="#/admin/logs">操作日志</a>
        <a class="btn btn-sm" href="#/admin/export">导出 Excel</a>
        <a class="btn btn-sm" href="#/admin/settings">选课设置</a>
        <a class="btn btn-sm" href="#/admin/morning">早操任务设置</a>
        <a class="btn btn-sm" href="#/admin/resets">密码审核<span v-if="pendingResets">（{{ pendingResets }}）</span></a>
      </div>
    </div>

    <div class="row between mt16">
      <h2 style="font-size:15px;margin:0">成员选课情况</h2>
      <div class="seg" style="margin-bottom:0">
        <span class="seg-i" :class="{ on: filter === 'all' }" @click="filter = 'all'">全部 {{ members.length }}</span>
        <span class="seg-i" :class="{ on: filter === 'pending' }" @click="filter = 'pending'">未完成 {{ pendingMembers }}</span>
      </div>
    </div>

    <div v-if="loading" class="empty mt16">加载中…</div>
    <template v-else>
      <div class="tablewrap mt8 adm-wide-only">
        <table class="tb">
          <thead>
            <tr><th>成员</th><th class="num">已选</th><th class="num">未选</th><th>状态</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="m in filteredMembers" :key="m.id" class="clickable" @click="toggle(m.id)">
              <td><div class="strong">{{ m.name }}</div><div class="tiny muted">{{ m.student_no }}</div></td>
              <td class="num">{{ m.course_count }}</td>
              <td class="num" :class="missing(m) ? 'danger' : 'muted'">{{ missing(m) }}</td>
              <td><span class="badge" :class="memberBadge(m)">{{ memberStatus(m) }}</span></td>
              <td class="tiny muted">{{ isOpen(m) ? '收起' : '展开' }}</td>
            </tr>
            <tr v-if="!filteredMembers.length">
              <td colspan="5" class="center muted" style="padding:24px">{{ filter === 'pending' ? '所有成员都已完成' : '还没有成员' }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="adm-narrow-only mt8">
        <div class="mrow" v-for="m in filteredMembers" :key="m.id" @click="toggle(m.id)">
          <div class="mrow-top">
            <div><span class="mrow-name">{{ m.name }}</span><span class="mrow-no">{{ m.student_no }}</span></div>
            <span class="badge" :class="memberBadge(m)">{{ memberStatus(m) }}</span>
          </div>
          <div class="mrow-nums">
            <span>已选<b>{{ m.course_count }}</b></span>
            <span>未选<b :class="{ bad: missing(m) }">{{ missing(m) }}</b></span>
          </div>
        </div>
        <div class="empty" v-if="!filteredMembers.length">{{ filter === 'pending' ? '所有成员都已完成' : '还没有成员' }}</div>
      </div>

      <div class="card mt12" v-if="openMember">
        <div class="hd">
          <h2>{{ openMember.name }} · 已选课程</h2>
          <span class="tiny muted">{{ openMember.course_count }} 门</span>
        </div>
        <div class="list" v-if="(openMember.courses || []).length">
          <div class="litem" v-for="c in openMember.courses" :key="c.course_id" style="cursor:default">
            <div class="row between">
              <div class="t1">{{ c.course_name }}</div>
              <span class="badge badge-ok">已选</span>
            </div>
            <div class="t2">选课时间 {{ dayTime(c.grabbed_at) }}</div>
          </div>
        </div>
        <div class="muted sm" v-else>还没有选课</div>
      </div>
    </template>
  </div>`,

  data() {
    return { s: {}, users: [], loading: true, filter: 'all', openId: '' }
  },
  computed: {
    pendingResets() { return Store.store.pendingResets },
    waitlistCount() { return Store.store.waitlistCount },
    minCourses() {
      const n = Number(Store.store.settings.min_courses)
      return Number.isFinite(n) ? n : 1
    },
    members() { return (this.users || []).filter((u) => u.role !== 'admin' && u.status === 'active') },
    memberCount() { return this.members.length },
    memberEnrolled() { return this.members.reduce((n, m) => n + (Number(m.course_count) || 0), 0) },
    totalCourses() { return Number(this.s.total_courses) || 0 },
    freeCourses() { return Number(this.s.free_courses) || 0 },
    totalRecords() { return Number(this.s.total_records) || 0 },
    checkedCourses() { return Number(this.s.checked_courses) || 0 },
    completedCount() {
      return this.members.filter((m) => (Number(m.course_count) || 0) >= this.minCourses).length
    },
    pendingMembers() {
      return this.members.filter((m) => (Number(m.course_count) || 0) < this.minCourses).length
    },
    donePct() {
      return this.memberCount ? Math.round((this.completedCount / this.memberCount) * 100) : 0
    },
    filteredMembers() {
      if (this.filter === 'pending') {
        return this.members.filter((m) => (Number(m.course_count) || 0) < this.minCourses)
      }
      return this.members
    },
    openMember() {
      return this.members.find((m) => String(m.id) === String(this.openId)) || null
    },
  },
  mounted() { this.load() },
  methods: {
    go(p) { Store.nav(p) },
    dayTime(ts) { return ts ? U.dayTime(ts) : '' },
    missing(m) { return Math.max(0, this.minCourses - (Number(m.course_count) || 0)) },
    memberStatus(m) {
      const n = Number(m.course_count) || 0
      if (this.minCourses <= 0) return '已完成'
      if (n <= 0) return '尚未选课'
      if (n < this.minCourses) return '还差 ' + (this.minCourses - n) + ' 门'
      return '已完成'
    },
    memberBadge(m) {
      const n = Number(m.course_count) || 0
      if (this.minCourses <= 0) return 'badge-ok'
      if (n <= 0) return 'badge-bad'
      if (n < this.minCourses) return 'badge-warn'
      return 'badge-ok'
    },
    isOpen(m) { return String(this.openId) === String(m.id) },
    toggle(id) { this.openId = String(this.openId) === String(id) ? '' : id },
    async load() {
      this.loading = true
      try {
        const d = await Store.rpc('admin_overview')
        this.s = (d && d.stats) || {}
        this.users = (d && d.users) || []
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
    },
  },
}

window.Views.AdminRecords = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"></div>
      <h1>查课记录</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <div class="hd"><h2>筛选</h2><span class="tiny muted">共 {{ filtered.length }} 条</span></div>
      <div class="row wrap" style="gap:8px">
        <input class="input" style="flex:1;min-width:200px;max-width:320px" v-model="kw" placeholder="搜索课程 / 课检员">
        <select class="select" style="width:130px" v-model.number="weekFilter">
          <option :value="0">全部周次</option>
          <option v-for="w in weekOptions" :key="w" :value="w">第 {{ w }} 周</option>
        </select>
        <div class="seg" style="margin-bottom:0">
          <span class="seg-i" :class="{ on: !issueOnly }" @click="issueOnly = false">全部</span>
          <span class="seg-i" :class="{ on: issueOnly }" @click="issueOnly = true">有旷到</span>
        </div>
      </div>
    </div>

    <div class="row between mt12">
      <span class="tiny muted">共 {{ filtered.length }} 条{{ filtered.length ? '，点击查看详情' : '' }}</span>
      <span class="tiny muted" v-if="loading">加载中…</span>
    </div>

    <div class="tablewrap mt8 adm-wide-only">
      <table class="tb">
        <thead><tr><th>周</th><th>时间</th><th>课程</th><th>课检员</th><th class="num">实到</th><th class="num">旷到</th><th class="num">纪律</th><th>评分</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in filtered" :key="r.id" class="clickable" @click="edit(r)">
            <td class="num">{{ r.week_no }}</td>
            <td>{{ weekday(r.weekday) }} 第{{ r.period_from }}-{{ r.period_to }}节</td>
            <td>{{ r.course_name }}</td>
            <td>{{ r.owner_name }}</td>
            <td class="num">{{ r.actual_count }}/{{ r.expected_count }}</td>
            <td class="num" :class="r.absent_count ? 'danger' : 'muted'">{{ r.absent_count || 0 }}</td>
            <td class="num" :class="(phoneTotal(r) || sleepTotal(r)) ? 'danger' : 'muted'">{{ discText(r) }}</td>
            <td>{{ scoreText(r) }}</td>
            <td><button class="btn btn-sm" @click.stop="edit(r)">修改</button></td>
          </tr>
          <tr v-if="!filtered.length"><td colspan="9" class="center muted" style="padding:24px">没有符合条件的记录</td></tr>
        </tbody>
      </table>
    </div>

    <div class="adm-narrow-only mt8">
      <div class="rcard" v-for="r in filtered" :key="r.id" @click="edit(r)">
        <div class="rcard-top">
          <span class="rcard-course">{{ r.course_name }}</span>
          <span class="badge" :class="r.absent_count ? 'badge-bad' : 'badge-ok'">{{ r.absent_count ? '旷到 ' + r.absent_count : '正常' }}</span>
        </div>
        <div class="rcard-sub">第{{ r.week_no }}周 {{ weekday(r.weekday) }} 第{{ r.period_from }}-{{ r.period_to }}节 · {{ r.owner_name }}</div>
        <div class="rcard-meta">
          <span>实到 {{ r.actual_count }}/{{ r.expected_count }}</span>
          <span v-if="r.leave_count">请假 {{ r.leave_count }}</span>
          <span :class="(phoneTotal(r) || sleepTotal(r)) ? 'danger' : ''">课堂纪律：玩手机 {{ phoneTotal(r) }} · 睡觉 {{ sleepTotal(r) }}</span>
          <span v-if="hasScore(r)">评分 {{ scoreText(r) }}</span>
        </div>
      </div>
      <div class="empty" v-if="!filtered.length">没有符合条件的记录</div>
    </div>
  </div>`,

  data() { return { records: [], loading: true, kw: '', weekFilter: 0, issueOnly: false } },
  computed: {
    weekOptions() {
      const arr = []
      this.records.forEach((r) => {
        const w = Number(r.week_no)
        if (w && arr.indexOf(w) < 0) arr.push(w)
      })
      return arr.sort((a, b) => a - b)
    },
    filtered() {
      const k = (this.kw || '').trim().toLowerCase()
      return this.records.filter((r) => {
        if (this.weekFilter && Number(r.week_no) !== Number(this.weekFilter)) return false
        if (this.issueOnly && !Number(r.absent_count)) return false
        if (!k) return true
        return ((r.course_name || '').toLowerCase().includes(k)) ||
          ((r.owner_name || '').toLowerCase().includes(k)) ||
          ((r.grade || '').toLowerCase().includes(k))
      })
    },
  },
  mounted() { this.load() },
  methods: {
    weekday(n) { return ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'][n] || '' },
    phoneTotal(r) { return (Number(r.phone_count) || 0) + (Number(r.phone_30) || 0) },
    sleepTotal(r) { return (Number(r.sleep_count) || 0) + (Number(r.sleep_30) || 0) },
    discText(r) {
      const p = this.phoneTotal(r)
      const s = this.sleepTotal(r)
      if (!p && !s) return '无'
      return '手机 ' + p + ' · 睡觉 ' + s
    },
    hasScore(r) { return r.teacher_score != null || r.student_score != null },
    scoreText(r) {
      if (!this.hasScore(r)) return '—'
      return (r.teacher_score == null ? '—' : r.teacher_score) + ' / ' + (r.student_score == null ? '—' : r.student_score)
    },
    edit(r) { Store.nav('/record/edit/' + r.id) },
    async load() {
      this.loading = true
      try {
        const d = await Store.rpc('admin_records')
        this.records = (d && d.records) || []
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
    },
  },
}

window.Views.AdminCourses = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="go('/admin')">‹</button></div>
      <h1>课程管理</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <div class="hd"><h2>{{ form.id ? '编辑课程' : '新增课程' }}</h2><span class="tiny muted" v-if="form.id">正在编辑</span></div>
      <div class="row wrap" style="gap:10px">
        <div class="field" style="flex:2;min-width:220px;margin-bottom:0">
          <label class="label">课程名称</label>
          <input class="input" v-model="form.name" placeholder="如 计科1班 周一自习">
        </div>
        <div class="field" style="width:110px;margin-bottom:0">
          <label class="label">年级</label>
          <select class="select" v-model="form.grade">
            <option>大一</option><option>大二</option><option>大三</option><option>大四</option>
          </select>
        </div>
        <div class="field" style="flex:1;min-width:160px;margin-bottom:0">
          <label class="label">管理班级</label>
          <input class="input" v-model="form.category" placeholder="如 计科1班">
        </div>
        <div class="field" style="flex:1;min-width:160px;margin-bottom:0">
          <label class="label">备注</label>
          <input class="input" v-model="form.note" placeholder="可选">
        </div>
      </div>
      <div class="row mt12">
        <button class="btn btn-sm btn-primary" :disabled="busy" @click="save">{{ form.id ? '保存' : '添加' }}</button>
        <button class="btn btn-sm btn-ghost" v-if="form.id" @click="reset">取消</button>
      </div>
      <div class="hint">导出 Excel 时按「管理班级」分组合并；课程名建议写成「计科1班 周一自习」。</div>
    </div>

    <div class="card mt12">
      <div class="hd"><h2>课程列表</h2><span class="tiny muted">{{ filtered.length }} / {{ courses.length }} 门</span></div>
      <div class="mem-search">
        <input class="input" v-model="kw" placeholder="搜索课程名或管理班级">
        <button class="mem-search-x" v-if="kw" @click="kw = ''" title="清空">✕</button>
      </div>
      <div class="seg" style="margin-bottom:0">
        <span class="seg-i" :class="{ on: filter === 'all' }" @click="filter = 'all'">全部 {{ courses.length }}</span>
        <span class="seg-i" :class="{ on: filter === 'free' }" @click="filter = 'free'">可选 {{ freeCount }}</span>
        <span class="seg-i" :class="{ on: filter === 'taken' }" @click="filter = 'taken'">已被选 {{ takenCount }}</span>
      </div>

      <div class="tablewrap mt12 adm-wide-only">
        <table class="tb">
          <thead><tr><th>课程</th><th>管理班级</th><th>年级</th><th>状态</th><th>选课人</th><th></th></tr></thead>
          <tbody>
            <tr v-for="c in filtered" :key="c.id">
              <td><div class="strong">{{ c.name }}</div><div class="tiny muted" v-if="c.record_count">已登记 {{ c.record_count }} 次查课</div></td>
              <td>{{ c.category || '—' }}</td>
              <td>{{ c.grade }}</td>
              <td><span class="badge" :class="c.taken_by ? 'badge-warn' : 'badge-ok'">{{ c.taken_by ? '已被选' : '可选' }}</span></td>
              <td>{{ c.taken_name || '—' }}</td>
              <td>
                <div class="row" style="gap:6px;flex-wrap:wrap">
                  <button class="btn btn-sm" @click="edit(c)">编辑</button>
                  <button class="btn btn-sm btn-ghost" v-if="!c.taken_by" @click="del(c)">删除</button>
                  <button class="btn btn-sm btn-ghost" v-else @click="release(c)">释放名额</button>
                </div>
              </td>
            </tr>
            <tr v-if="!filtered.length"><td colspan="6" class="center muted" style="padding:24px">没有符合条件的课程</td></tr>
          </tbody>
        </table>
      </div>

      <div class="adm-narrow-only mt12">
        <div class="mem-card" v-for="c in filtered" :key="c.id">
          <div class="mem-top">
            <div class="mem-name">{{ c.name }}</div>
            <span class="badge" :class="c.taken_by ? 'badge-warn' : 'badge-ok'">{{ c.taken_by ? '已被选' : '可选' }}</span>
          </div>
          <div class="mem-meta">
            <span>{{ c.grade }}</span>
            <span v-if="c.category">{{ c.category }}</span>
            <span v-if="c.note">{{ c.note }}</span>
            <span v-if="c.taken_name">选课人：{{ c.taken_name }}</span>
            <span v-if="c.record_count">已登记 {{ c.record_count }} 次查课</span>
          </div>
          <div class="mem-acts">
            <button class="btn btn-sm" @click="edit(c)">编辑</button>
            <button class="btn btn-sm btn-ghost" v-if="!c.taken_by" @click="del(c)">删除</button>
            <button class="btn btn-sm btn-ghost" v-else @click="release(c)">释放名额</button>
          </div>
        </div>
        <div class="empty" v-if="!filtered.length">没有符合条件的课程</div>
      </div>
    </div>
  </div>`,

  data() {
    return {
      courses: [], busy: false, kw: '', filter: 'all',
      form: { id: '', name: '', grade: '大一', category: '', note: '' },
    }
  },
  computed: {
    freeCount() { return this.courses.filter((c) => !c.taken_by).length },
    takenCount() { return this.courses.filter((c) => c.taken_by).length },
    filtered() {
      const k = (this.kw || '').trim().toLowerCase()
      return this.courses.filter((c) => {
        if (this.filter === 'free' && c.taken_by) return false
        if (this.filter === 'taken' && !c.taken_by) return false
        if (!k) return true
        return ((c.name || '').toLowerCase().includes(k)) ||
          ((c.category || '').toLowerCase().includes(k))
      })
    },
  },
  mounted() { this.load() },
  methods: {
    go(p) { Store.nav(p) },
    reset() { this.form = { id: '', name: '', grade: '大一', category: '', note: '' } },
    edit(c) {
      this.form = { id: c.id, name: c.name, grade: c.grade, category: c.category || '', note: c.note || '' }
    },
    async load() {
      try {
        const d = await Store.rpc('courses_all')
        this.courses = (d && d.courses) || []
      } catch (e) { U.toast(U.errText(e), 'bad') }
    },
    async save() {
      if (!this.form.name.trim()) { U.toast('请填写课程名称', 'bad'); return }
      this.busy = true
      try {
        await Store.rpc('admin_course_save', this.form)
        U.toast('已保存')
        this.reset()
        this.load()
      } catch (e) { U.toast(U.errText(e), 'bad') } finally { this.busy = false }
    },
    async del(c) {
      if (!window.confirm('确定删除《' + c.name + '》吗？')) return
      try {
        await Store.rpc('admin_course_delete', { p_id: c.id })
        U.toast('已删除')
        this.load()
      } catch (e) { U.toast(U.errText(e), 'bad') }
    },
    async release(c) {
      if (!window.confirm('强制释放《' + c.name + '》的名额？' + (c.taken_name ? '当前由 ' + c.taken_name + ' 选到。' : ''))) return
      try {
        const d = await Store.rpc('release_course', { p_course_id: c.id })
        U.toast(d && d.assigned ? '已释放，名额自动补给 ' + d.assigned.user_name : '已释放')
        this.load()
        Store.refresh()
      } catch (e) { U.toast(U.errText(e), 'bad') }
    },
  },
}

window.Views.AdminMembers = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="go('/admin')">‹</button></div>
      <h1>成员管理</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <div class="hd"><h2>{{ form.id ? '编辑成员' : '新增成员' }}</h2></div>
      <div class="row wrap" style="gap:10px">
        <div class="field" style="flex:1;min-width:140px;margin-bottom:0">
          <label class="label">姓名</label>
          <input class="input" v-model="form.name" placeholder="姓名">
        </div>
        <div class="field" style="flex:1;min-width:160px;margin-bottom:0">
          <label class="label">学号</label>
          <input class="input" v-model="form.student_no" placeholder="学号">
        </div>
        <div class="field" style="flex:1;min-width:140px;margin-bottom:0">
          <label class="label">职务</label>
          <input class="input" v-model="form.title" placeholder="可选">
        </div>
        <div class="field" style="width:120px;margin-bottom:0">
          <label class="label">身份</label>
          <select class="select" v-model="form.role">
            <option value="member">成员</option>
            <option value="leader">学委</option>
            <option value="admin">管理员</option>
          </select>
        </div>
      </div>
      <div class="row mt12">
        <button class="btn btn-sm btn-primary" :disabled="busy" @click="save">{{ form.id ? '保存' : '添加' }}</button>
        <button class="btn btn-sm btn-ghost" v-if="form.id" @click="reset">取消</button>
      </div>
      <div class="hint">新增成员初始密码为学号；「重置密码」会重置为学号并要求改密。</div>
    </div>

    <div class="card mt12">
      <div class="hd"><h2>全部成员</h2><span class="tiny muted">{{ kw ? filtered.length + ' / ' : '' }}{{ users.length }} 人</span></div>
      <div class="mem-search">
        <input class="input" v-model="kw" placeholder="搜索姓名或学号">
        <button class="mem-search-x" v-if="kw" @click="kw = ''" title="清空">✕</button>
      </div>

      <div class="tablewrap adm-wide-only">
        <table class="tb">
          <thead><tr><th>姓名</th><th>学号</th><th>职务</th><th>身份</th><th>状态</th><th>最近登录</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="u in filtered" :key="u.id">
              <td class="strong">{{ u.name }}<span class="badge badge-warn" v-if="u.must_change" style="margin-left:6px">未改密</span></td>
              <td class="num">{{ u.student_no }}</td>
              <td>{{ u.title || '—' }}</td>
              <td><span class="badge" :class="u.role === 'admin' ? 'badge-pri' : (u.role === 'leader' ? 'badge-warn' : '')">{{ roleText(u.role) }}</span></td>
              <td><span class="badge" :class="u.status === 'active' ? 'badge-ok' : 'badge-bad'">{{ u.status === 'active' ? '在用' : '已停用' }}</span></td>
              <td class="tiny muted">{{ lastLogin(u) }}</td>
              <td>
                <div class="row" style="gap:6px;flex-wrap:wrap">
                  <button class="btn btn-sm" @click="edit(u)">编辑</button>
                  <button class="btn btn-sm" @click="act(u, 'reset_password')">重置密码</button>
                  <button class="btn btn-sm" :class="u.status === 'active' ? 'btn-danger' : ''" @click="act(u, u.status === 'active' ? 'disable' : 'enable')">{{ u.status === 'active' ? '停用' : '恢复' }}</button>
                  <button class="btn btn-sm" @click="act(u, u.role === 'admin' ? 'make_member' : 'make_admin')">{{ u.role === 'admin' ? '降为成员' : '设为管理员' }}</button>
                  <button v-if="u.role !== 'admin'" class="btn btn-sm" @click="act(u, u.role === 'leader' ? 'make_member' : 'make_leader')">{{ u.role === 'leader' ? '取消学委' : '设为学委' }}</button>
                  <button v-if="u.role !== 'admin' && u.status === 'active'" class="btn btn-sm btn-ghost" @click="asUser(u)">登录他</button>
                </div>
              </td>
            </tr>
            <tr v-if="!filtered.length"><td colspan="7" class="center muted" style="padding:24px">{{ kw ? '没有匹配的成员' : '还没有成员' }}</td></tr>
          </tbody>
        </table>
      </div>

      <div class="adm-narrow-only mt12">
        <div class="mem-card" v-for="u in filtered" :key="u.id">
          <div class="mem-top">
            <div class="mem-name">{{ u.name }}<span class="badge badge-warn" v-if="u.must_change">未改密</span></div>
            <span class="mem-no">{{ u.student_no }}</span>
          </div>
          <div class="mem-meta">
            <span>{{ u.title || '—' }}</span>
            <span class="badge" :class="u.role === 'admin' ? 'badge-pri' : (u.role === 'leader' ? 'badge-warn' : '')">{{ roleText(u.role) }}</span>
            <span class="badge" :class="u.status === 'active' ? 'badge-ok' : 'badge-bad'">{{ u.status === 'active' ? '在用' : '已停用' }}</span>
            <span>{{ lastLogin(u) }}</span>
          </div>
          <div class="mem-acts">
            <button class="btn btn-sm" @click="edit(u)">编辑</button>
            <button class="btn btn-sm" @click="act(u, 'reset_password')">重置密码</button>
          </div>
          <div class="mem-acts">
            <button class="btn btn-sm" :class="u.status === 'active' ? 'btn-danger' : ''" @click="act(u, u.status === 'active' ? 'disable' : 'enable')">{{ u.status === 'active' ? '停用' : '恢复' }}</button>
            <button class="btn btn-sm" @click="act(u, u.role === 'admin' ? 'make_member' : 'make_admin')">{{ u.role === 'admin' ? '降为成员' : '设为管理员' }}</button>
            <button v-if="u.role !== 'admin' && u.status === 'active'" class="btn btn-sm btn-ghost" @click="asUser(u)">登录他</button>
          </div>
        </div>
        <div class="empty" v-if="!filtered.length">{{ kw ? '没有匹配的成员' : '还没有成员' }}</div>
      </div>
    </div>
  </div>`,

  data() {
    return {
      users: [], busy: false, kw: '',
      form: { id: '', name: '', student_no: '', title: '', role: 'member' },
    }
  },
  computed: {
    filtered() {
      const k = (this.kw || '').trim().toLowerCase()
      if (!k) return this.users
      return this.users.filter((u) =>
        (u.name || '').toLowerCase().includes(k) || (u.student_no || '').toLowerCase().includes(k)
      )
    },
  },
  mounted() { this.load() },
  methods: {
    go(p) { Store.nav(p) },
    roleText(r) {
      if (r === 'admin') return '管理员'
      if (r === 'leader') return '学委'
      return '成员'
    },
    lastLogin(u) { return u.last_login_at ? U.dayTime(u.last_login_at) : '从未' },
    reset() { this.form = { id: '', name: '', student_no: '', title: '', role: 'member' } },
    edit(u) {
      this.form = { id: u.id, name: u.name, student_no: u.student_no, title: u.title || '', role: u.role }
    },
    async load() {
      try {
        const d = await Store.rpc('admin_users')
        this.users = (d && d.users) || []
      } catch (e) { U.toast(U.errText(e), 'bad') }
    },
    async save() {
      if (!this.form.name.trim() || !this.form.student_no.trim()) {
        U.toast('请填写姓名和学号', 'bad'); return
      }
      this.busy = true
      try {
        await Store.rpc('admin_user_save', this.form)
        U.toast('已保存')
        this.reset()
        this.load()
      } catch (e) { U.toast(U.errText(e), 'bad') } finally { this.busy = false }
    },
    // 代登录（PRD 8.12 S2）：成员与学委都可切换，管理员账号不显示入口
    async asUser(u) {
      if (!window.confirm('以「' + u.name + '」（' + this.roleText(u.role) + '）的身份登录？\n\n有效期 4 小时，顶部会出现橙色横幅，点「退出」即可回到自己的账号。')) return
      try {
        const d = await Store.impersonate(u.id)
        U.toast('已切换为 ' + d.name)
        Store.nav(d.role === 'leader' ? '/plan' : '/morning')
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
    async act(u, action) {
      const labels = {
        reset_password: '把「' + u.name + '」的密码重置为学号并要求改密？',
        disable: '停用「' + u.name + '」的账号？',
        enable: '启用「' + u.name + '」的账号？',
        make_admin: '把「' + u.name + '」设为管理员？（如已选课，请先释放其名额）',
        make_member: '把「' + u.name + '」改为普通成员？原有的班级绑定会被清除',
        make_leader: '把「' + u.name + '」设为学委？之后需到「班级绑定」里分配到具体班级',
      }
      if (!window.confirm(labels[action] || '确认操作？')) return
      try {
        await Store.rpc('admin_user_action', { p_id: u.id, p_action: action })
        U.toast('已完成')
        this.load()
      } catch (e) { U.toast(U.errText(e), 'bad') }
    },
  },
}

window.Views.AdminResets = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="go('/admin')">‹</button></div>
      <h1>忘记密码审核</h1>
      <div class="side right"></div>
    </div>

    <div v-if="!requests.length" class="empty mt16">暂无申请</div>
    <template v-else>
      <div class="card mt12">
        <div class="hd">
          <h2>待处理</h2>
          <span class="badge badge-warn" v-if="pending.length">{{ pending.length }}</span>
        </div>
        <div class="list" v-if="pending.length">
          <div class="litem" v-for="r in pending" :key="r.id" style="cursor:default">
            <div class="row between">
              <div>
                <div class="t1">{{ r.name }} <span class="muted sm">{{ r.student_no }}</span></div>
                <div class="t2">申请于 {{ short(r.created_at) }}</div>
              </div>
              <div class="row" style="gap:8px">
                <button class="btn btn-sm" @click="handle(r, false)">拒绝</button>
                <button class="btn btn-sm btn-primary" @click="handle(r, true)">通过</button>
              </div>
            </div>
          </div>
        </div>
        <div class="muted sm" v-else>没有待处理的申请</div>
      </div>

      <div class="card" v-if="done.length">
        <div class="hd"><h2>最近处理</h2><span class="tiny muted">{{ done.length }} 条</span></div>
        <div class="list">
          <div class="litem" v-for="r in done" :key="r.id" style="cursor:default">
            <div class="row between">
              <div>
                <div class="t1">{{ r.name }} <span class="muted sm">{{ r.student_no }}</span></div>
                <div class="t2">处理于 {{ short(r.handled_at) }}</div>
              </div>
              <span class="badge" :class="r.status === 'approved' ? 'badge-ok' : 'badge-bad'">{{ statusText(r.status) }}</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>`,

  data() { return { requests: [] } },
  computed: {
    pending() { return this.requests.filter((r) => r.status === 'pending') },
    done() { return this.requests.filter((r) => r.status !== 'pending') },
  },
  mounted() { this.load() },
  methods: {
    go(p) { Store.nav(p) },
    short(ts) { return ts ? U.dayTime(ts) : '' },
    statusText(s) { return { pending: '待处理', approved: '已通过', rejected: '已拒绝' }[s] || s },
    async load() {
      try {
        const d = await Store.rpc('resets_list')
        this.requests = (d && d.requests) || []
      } catch (e) { U.toast(U.errText(e), 'bad') }
    },
    async handle(r, approve) {
      if (!window.confirm((approve ? '通过' : '拒绝') + '「' + r.name + '」的重置申请？')) return
      try {
        await Store.rpc('resets_handle', { p_id: r.id, p_approve: approve })
        U.toast('已处理')
        this.load()
        Store.refresh()
      } catch (e) { U.toast(U.errText(e), 'bad') }
    },
  },
}

window.Views.AdminExport = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="go('/admin')">‹</button></div>
      <h1>导出 Excel</h1>
      <div class="side right"></div>
    </div>

    <!-- 三角色周报：早操 / 自习 -->
    <div class="card mt12">
      <div class="row between">
        <div class="tiny muted">周起点（周一）</div>
        <div class="row" style="gap:6px">
          <button class="btn btn-sm btn-ghost" @click="setWeek(0)">本周</button>
          <button class="btn btn-sm btn-ghost" @click="setWeek(1)">下周</button>
        </div>
      </div>
      <input class="input mt8" type="date" v-model="weekStart" @change="loadNew">
      <div class="tiny muted mt8">{{ weekStart }} ~ {{ weekEnd }}</div>
    </div>

    <div class="card mt12">
      <div class="row between">
        <div>
          <div class="strong">早操 / 早自习周报</div>
          <div class="tiny muted mt4">{{ morningSummary }}</div>
        </div>
        <button class="btn btn-sm btn-primary" :disabled="busyM" @click="doMorning">{{ busyM ? '生成中…' : '导出' }}</button>
      </div>
      <div class="tiny muted mt8">版式：日期按天横向合并 5 列，未提交留空白而非 0。</div>
    </div>

    <div class="card mt12">
      <div class="row between">
        <div>
          <div class="strong">自习安排与查课认领</div>
          <div class="tiny muted mt4">{{ studySummary }}</div>
        </div>
        <button class="btn btn-sm btn-primary" :disabled="busyS" @click="doStudy">{{ busyS ? '生成中…' : '导出' }}</button>
      </div>
    </div>

    <div class="card mt12">
      <div class="hd"><h2>导出范围</h2><span class="tiny muted">{{ weekText }}</span></div>
      <div class="field">
        <label class="label">周次</label>
        <select class="select" style="max-width:220px" v-model.number="weekNo">
          <option :value="0">最新一周</option>
          <option v-for="w in weeks" :key="w" :value="w">第 {{ w }} 周</option>
        </select>
      </div>
      <div class="hint">按《第N周自习情况》样式：标题横幅 + 管理班级 / 自习 / 应到 / 实到 / 请假 / 迟到 / 旷到 / 检察员，按班级合并 A 列。</div>
    </div>

    <div class="card">
      <div class="row between">
        <div>
          <div class="strong">{{ loading ? '正在统计…' : summary }}</div>
          <div class="tiny muted mt8">文件：计算机学院第{{ exportWeek }}周自习情况.xlsx</div>
        </div>
        <button class="btn btn-sm" :disabled="loading" @click="load">{{ loading ? '统计中' : '刷新统计' }}</button>
      </div>
    </div>

    <button class="btn btn-primary btn-block btn-lg" :disabled="busy || !filteredRecords.length" @click="doExport">
      {{ busy ? '正在生成…' : '生成并下载 Excel' }}
    </button>
    <div class="formerr mt8" v-if="err">{{ err }}</div>
  </div>`,

  data() {
    return {
      allRecords: [], weeks: [], weekNo: 0, loading: true, busy: false, err: '',
      weekStart: U.mondayOf(U.today()),
      morningData: null, studyData: null, busyM: false, busyS: false,
    }
  },
  computed: {
    weekEnd() { return U.addDays(this.weekStart, 6) },
    morningSummary() {
      const d = this.morningData
      if (!d) return '未读取'
      const filled = (d.rows || []).reduce(
        (n, r) => n + (r.cells || []).filter(Boolean).length, 0)
      return '有安排 ' + (d.day_count || 0) + ' 天 · 已提交 ' + filled + ' 格'
    },
    studySummary() {
      const s = this.studyData
      if (!s) return '未读取'
      const rows = s.rows || []
      const picked = rows.filter((r) => r.picked_by).length
      return '场次 ' + rows.length + ' · 已认领 ' + picked +
        ' · 未交安排 ' + ((s.unsubmitted || []).length) + ' 班'
    },
    latestWeek() {
      if (!this.allRecords.length) return 0
      return Math.max.apply(null, this.allRecords.map((r) => Number(r.week_no) || 1))
    },
    exportWeek() { return Number(this.weekNo) || this.latestWeek || 1 },
    weekText() {
      if (!this.allRecords.length) return '暂无记录'
      if (this.weekNo) return '第' + this.weekNo + '周'
      return '最新一周（第' + this.latestWeek + '周）'
    },
    filteredRecords() {
      const w = this.exportWeek
      return this.allRecords.filter((r) => Number(r.week_no) === w)
    },
    summary() {
      const recs = this.filteredRecords
      if (!recs.length) return '该周次暂无查课记录'
      const expected = recs.reduce((n, r) => n + (Number(r.expected_count) || 0), 0)
      const actual = recs.reduce((n, r) => n + (Number(r.actual_count) || 0), 0)
      const absent = recs.reduce((n, r) => n + (Number(r.absent_count) || 0), 0)
      return '共 ' + recs.length + ' 条 · 应到 ' + expected + ' 人次 · 实到 ' + actual + ' 人次 · 旷到 ' + absent + ' 人次'
    },
  },
  mounted() { this.load(); this.loadNew() },
  methods: {
    go(p) { Store.nav(p) },
    setWeek(n) {
      this.weekStart = U.addDays(U.mondayOf(U.today()), n * 7)
      this.loadNew()
    },
    async loadNew() {
      const ws = U.mondayOf(this.weekStart)
      try {
        const [m, s] = await Promise.all([
          API.ops.morningExport(ws), API.ops.studyExport(ws),
        ])
        this.morningData = m
        this.studyData = s
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
    async doMorning() {
      this.busyM = true
      try {
        const d = await API.ops.morningExport(U.mondayOf(this.weekStart))
        if (!d.day_count) { U.toast('该周没有任何任务安排，导不出表', 'bad'); return }
        await ExcelExport.exportMorning(d)
        U.toast('导出成功')
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.busyM = false
      }
    },
    async doStudy() {
      this.busyS = true
      try {
        const d = await API.ops.studyExport(U.mondayOf(this.weekStart))
        await ExcelExport.exportStudy(d)
        U.toast('导出成功')
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.busyS = false
      }
    },
    async load() {
      this.loading = true
      this.err = ''
      try {
        const d = await Store.rpc('export_data')
        this.allRecords = (d && d.records) || []
        const ws = []
        this.allRecords.forEach((r) => {
          const w = Number(r.week_no)
          if (w && ws.indexOf(w) < 0) ws.push(w)
        })
        this.weeks = ws.sort((a, b) => a - b)
        if (this.weekNo && this.weeks.indexOf(Number(this.weekNo)) < 0) this.weekNo = 0
      } catch (e) {
        this.err = U.errText(e)
        U.toast(this.err, 'bad')
      } finally {
        this.loading = false
      }
    },
    async doExport() {
      this.err = ''
      this.busy = true
      try {
        const d = await Store.rpc('export_data')
        await ExcelExport.exportWorkbook(d, this.weekNo || null)
        U.toast('导出成功')
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
  },
}

function toLocalInput(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

window.Views.AdminSettings = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="go('/admin')">‹</button></div>
      <h1>选课设置</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12" style="max-width:560px">
      <div class="hd"><h2>选课规则</h2></div>
      <div class="formerr" v-if="err">{{ err }}</div>
      <div class="field">
        <label class="label">选课开关</label>
        <select class="select" v-model="form.grab_open">
          <option :value="true">开启</option>
          <option :value="false">关闭</option>
        </select>
      </div>
      <div class="field">
        <label class="label">开抢时间（倒计时）</label>
        <div class="row" style="gap:8px">
          <input class="input" type="datetime-local" v-model="startLocal">
          <button v-if="startLocal" class="btn btn-sm" @click="startLocal = ''">清除</button>
        </div>
        <div class="hint">留空 = 不显示倒计时；填未来时间则到点后才能选课，成员端会显示倒计时。</div>
        <div class="hint bad" v-if="startPast">这个时间已经过了，成员端不会显示倒计时。</div>
      </div>
      <div class="field">
        <label class="label">结束时间（窗口关闭）</label>
        <div class="row" style="gap:8px">
          <input class="input" type="datetime-local" v-model="endLocal">
          <button v-if="endLocal" class="btn btn-sm" @click="endLocal = ''">清除</button>
        </div>
        <div class="hint">留空 = 不自动关闭。到期后成员不能抢也不能取消，管理员不受限。</div>
      </div>
      <div class="field">
        <label class="label">每条检查记录的修改机会（次）</label>
        <input class="input" type="number" min="0" max="5" v-model.number="form.revise_quota">
        <div class="hint">成员提交后可自行修改的次数。用完后需管理员在「按日审阅」里恢复。</div>
      </div>
      <div class="field">
        <label class="label">最低要求选课数（提醒）</label>
        <input class="input" type="number" min="0" max="10" v-model.number="form.min_courses">
      </div>
      <div class="field">
        <label class="label">超过多少门时红字提醒确认</label>
        <input class="input" type="number" min="1" max="20" v-model.number="form.warn_courses">
      </div>
      <div class="field">
        <label class="label">学期起始日（第一周周一）</label>
        <input class="input" type="date" v-model="termStart">
        <div class="hint">所有周次按它换算，必须是周一。留空表示未设置，周次会显示为空。</div>
      </div>
      <button class="btn btn-primary btn-block btn-lg" :disabled="busy" @click="save">
        {{ busy ? '保存中…' : '保存设置' }}
      </button>
      <div class="hint">关闭后成员不能选课，已选课程不受影响；管理员不参与选课。</div>
    </div>
  </div>`,

  data() {
    return {
      busy: false, err: '', form: Object.assign({}, Store.store.settings),
      startLocal: toLocalInput(Store.store.settings.grab_start_at),
      endLocal: toLocalInput(Store.store.settings.grab_end_at),
      termStart: Store.store.settings.term_start_date || '',
    }
  },
  computed: {
    startPast() {
      if (!this.startLocal) return false
      const t = new Date(this.startLocal).getTime()
      return !isNaN(t) && t < Date.now()
    },
  },
  methods: {
    go(p) { Store.nav(p) },
    async save() {
      this.err = ''
      this.busy = true
      try {
        const payload = Object.assign({}, this.form)
        payload.grab_start_at = this.startLocal ? new Date(this.startLocal).toISOString() : ''
        payload.grab_end_at = this.endLocal ? new Date(this.endLocal).toISOString() : ''
        await Store.rpc('admin_config_save', payload)
        // 学期起始日走独立函数（现有 admin_config_save 不处理该字段）
        const curTerm = Store.store.settings.term_start_date || ''
        if (this.termStart !== curTerm) {
          if (!this.termStart) { this.err = '学期起始日不能留空'; return }
          try {
            await Store.rpc('admin_set_term_start', { p_date: this.termStart })
          } catch (e) {
            this.err = U.errText(e) + '（学期起始日未保存：需部署方先执行 db/20261108_term_start.sql）'
            return
          }
        }
        await Store.refresh()
        this.form = Object.assign({}, Store.store.settings)
        this.startLocal = toLocalInput(Store.store.settings.grab_start_at)
        this.endLocal = toLocalInput(Store.store.settings.grab_end_at)
        this.termStart = Store.store.settings.term_start_date || ''
        U.toast('设置已保存')
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
  },
}

window.Views.AdminWaitlist = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="go('/admin')">‹</button></div>
      <h1>候补队列</h1>
      <div class="side right"></div>
    </div>

    <div class="stat-grid mt12">
      <div class="stat"><div class="n">{{ rows.length }}</div><div class="t">排队人次</div></div>
      <div class="stat"><div class="n">{{ courseCount }}</div><div class="t">有候补的课程</div></div>
      <div class="stat"><div class="n">{{ courseTotal }}</div><div class="t">课程总数</div></div>
    </div>

    <div class="card mt12">
      <div class="notice">退课或管理员释放名额时，系统会把名额自动补给该课队首，不需要手动确认。</div>
    </div>

    <div class="mem-search mt12">
      <input class="input" v-model="q" placeholder="搜索课程或候补人">
      <button v-if="q" class="mem-search-x" @click="q = ''">×</button>
    </div>

    <div v-if="loading" class="empty">加载中…</div>
    <template v-else>
      <div class="tablewrap adm-wide-only">
        <table class="tb">
          <thead>
            <tr><th>课程</th><th>名次</th><th>候补人</th><th>学号</th><th>当前选到</th><th>排队时间</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="r in filtered" :key="r.id">
              <td class="strong">{{ r.course_name }}</td>
              <td>第 {{ r.pos }} 位</td>
              <td>{{ r.user_name }}</td>
              <td class="tiny muted">{{ r.student_no }}</td>
              <td class="tiny muted">{{ r.taken_name || '—' }}</td>
              <td class="tiny muted">{{ dayTime(r.created_at) }}</td>
              <td><button class="btn btn-sm btn-danger" @click="remove(r)">移除</button></td>
            </tr>
            <tr v-if="!filtered.length">
              <td colspan="7" class="center muted" style="padding:24px">{{ rows.length ? '没有匹配的记录' : '暂时没有候补' }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="adm-narrow-only">
        <div class="mem-card" v-for="r in filtered" :key="r.id">
          <div class="mem-top">
            <div>
              <div class="mem-name">{{ r.course_name }}</div>
              <div class="mem-meta">第 {{ r.pos }} 位 · {{ r.user_name }} {{ r.student_no }}</div>
              <div class="mem-meta">当前选到 {{ r.taken_name || '—' }} · {{ dayTime(r.created_at) }}</div>
            </div>
            <button class="btn btn-sm btn-danger" @click="remove(r)">移除</button>
          </div>
        </div>
        <div class="empty" v-if="!filtered.length">{{ rows.length ? '没有匹配的记录' : '暂时没有候补' }}</div>
      </div>
    </template>
  </div>`,

  data() {
    return { rows: [], courseTotal: 0, loading: true, q: '' }
  },
  computed: {
    courseCount() {
      const s = {}
      this.rows.forEach((r) => { s[r.course_id] = 1 })
      return Object.keys(s).length
    },
    filtered() {
      const q = this.q.trim().toLowerCase()
      if (!q) return this.rows
      return this.rows.filter((r) =>
        String(r.course_name || '').toLowerCase().indexOf(q) >= 0 ||
        String(r.user_name || '').toLowerCase().indexOf(q) >= 0 ||
        String(r.student_no || '').toLowerCase().indexOf(q) >= 0)
    },
  },
  mounted() { this.load() },
  methods: {
    go(p) { Store.nav(p) },
    dayTime(ts) { return ts ? U.dayTime(ts) : '' },
    async load() {
      this.loading = true
      try {
        const [d, c] = await Promise.all([Store.rpc('admin_waitlist'), Store.rpc('courses_all')])
        this.rows = (d && d.waitlist) || []
        this.courseTotal = ((c && c.courses) || []).length
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
    },
    async remove(r) {
      if (!window.confirm('把 ' + r.user_name + ' 从《' + r.course_name + '》的候补队列里移除？')) return
      try {
        await Store.rpc('admin_waitlist_remove', { p_id: r.id })
        U.toast('已移除')
        this.load()
        Store.refresh()
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
  },
}

window.Views.AdminLogs = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="go('/admin')">‹</button></div>
      <h1>操作日志</h1>
      <div class="side right"><button class="iconbtn" @click="load" title="刷新">⟳</button></div>
    </div>

    <div class="row between mt16">
      <span class="tiny muted">最近 {{ logs.length }} 条</span>
      <div class="seg" style="margin-bottom:0">
        <span class="seg-i" :class="{ on: filter === 'all' }" @click="filter = 'all'">全部</span>
        <span class="seg-i" :class="{ on: filter === 'grab' }" @click="filter = 'grab'">选课</span>
        <span class="seg-i" :class="{ on: filter === 'release' }" @click="filter = 'release'">退课</span>
        <span class="seg-i" :class="{ on: filter === 'waitlist' }" @click="filter = 'waitlist'">候补</span>
        <span class="seg-i" :class="{ on: filter === 'config' }" @click="filter = 'config'">设置</span>
      </div>
    </div>

    <div v-if="loading" class="empty">加载中…</div>
    <template v-else>
      <div class="tablewrap mt8 adm-wide-only">
        <table class="tb">
          <thead>
            <tr><th>时间</th><th>操作</th><th>对象</th><th>人</th><th>结果</th><th>说明</th></tr>
          </thead>
          <tbody>
            <tr v-for="l in filtered" :key="l.id">
              <td class="tiny muted">{{ dayTime(l.created_at) }}</td>
              <td class="strong">{{ actionText(l.action) }}</td>
              <td>{{ l.target || '—' }}</td>
              <td>{{ l.actor_name || '系统' }}</td>
              <td><span class="badge" :class="l.result === 'ok' ? 'badge-ok' : 'badge-bad'">{{ l.result === 'ok' ? '成功' : '失败' }}</span></td>
              <td class="tiny muted">{{ l.detail || '' }}</td>
            </tr>
            <tr v-if="!filtered.length">
              <td colspan="6" class="center muted" style="padding:24px">没有记录</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="adm-narrow-only">
        <div class="rcard" v-for="l in filtered" :key="l.id">
          <div class="rcard-top">
            <div class="rcard-course">{{ actionText(l.action) }} · {{ l.target || '—' }}</div>
            <span class="badge" :class="l.result === 'ok' ? 'badge-ok' : 'badge-bad'">{{ l.result === 'ok' ? '成功' : '失败' }}</span>
          </div>
          <div class="rcard-sub">{{ l.actor_name || '系统' }} · {{ dayTime(l.created_at) }}</div>
          <div class="rcard-sub" v-if="l.detail">{{ l.detail }}</div>
        </div>
        <div class="empty" v-if="!filtered.length">没有记录</div>
      </div>
    </template>
  </div>`,

  data() {
    return { logs: [], loading: true, filter: 'all' }
  },
  computed: {
    filtered() {
      const f = this.filter
      if (f === 'all') return this.logs
      if (f === 'release') return this.logs.filter((l) => l.action === 'release' || l.action === 'admin_release')
      if (f === 'waitlist') return this.logs.filter((l) => String(l.action).indexOf('waitlist') === 0)
      return this.logs.filter((l) => l.action === f)
    },
  },
  mounted() { this.load() },
  methods: {
    go(p) { Store.nav(p) },
    dayTime(ts) { return ts ? U.dayTime(ts) : '' },
    actionText(a) {
      return {
        grab: '选课', release: '退课', admin_release: '管理员释放',
        waitlist_join: '加入候补', waitlist_leave: '取消候补',
        waitlist_assign: '候补补位', waitlist_remove: '移除候补', config: '选课设置',
      }[a] || a
    },
    async load() {
      this.loading = true
      try {
        const d = await Store.rpc('admin_logs', { p_limit: 200 })
        this.logs = (d && d.logs) || []
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
    },
  },
}

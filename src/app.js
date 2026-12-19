// 应用外壳：三角色路由守卫、底部导航
// ------------------------------------------------------------
// 角色与入口（2026-11-07 定稿）
//   成员 member ：[ 抢课 ] [ 早操 ] [ 我的 ]      每日检查 + 周末抢下周名额
//   学委 leader ：[ 自习安排 ] [ 我的 ]          周末提交下周安排，不承担检查
//   管理员 admin：[ 总览 ] [ 计划 ] [ 我的 ]      看板 / 任务设置 / 导出 / 代登录
// 守卫只认 Store.store.role；前端隐藏不是安全边界，真正的判定在数据库函数里。
(function () {
  const store = Store.store

  // 路由 → 允许的角色。未列出的按「已登录即可」处理。
  const ROLE_RULES = {
    adminHome: ['admin'],
    adminRecords: ['admin'],
    adminCourses: ['admin'],
    adminMembers: ['admin'],
    adminResets: ['admin'],
    adminExport: ['admin'],
    adminSettings: ['admin'],
    adminMorningBoard: ['admin'],
    adminPlan: ['admin'],
    adminClasses: ['admin'],
    adminStudy: ['admin'],
    adminWaitlist: ['admin'],
    adminLogs: ['admin'],
    leaderPlan: ['leader', 'admin'],
    pool: ['member', 'admin'],
    morning: ['member'],
    record: ['member', 'admin'],
    home: ['member', 'admin'],
    my: ['member', 'admin'],
  }

  function allowed(name) {
    const roles = ROLE_RULES[name]
    if (!roles) return true
    return roles.indexOf(store.role) >= 0
  }

  // 角色被拒时该回哪一页（唯一真相在 Store.homePath）
  function homeFor(role) {
    return Store.homePath(role)
  }

  const Root = {
    data() { return { store } },
    computed: {
      viewKey() {
        const r = store.route
        return [r.name, r.params.courseId || '', r.params.id || ''].join('|')
      },
      view() {
        if (store.initError) return ''
        if (!store.booted) return ''
        const r = store.route.name
        // 未登录时只放行登录、忘记密码、绑定邮箱三个页面
        if (!store.me) {
          if (r === 'forgot') return 'forgot-view'
          if (r === 'claim') return 'claim-view'
          return 'login-view'
        }
        // 代登录时不拦截：被代登录者的 must_change 是「本人首登引导」，
        // 管理员代登录是为了操作/验证，不该被送去绑定邮箱（PRD 8.12 边界）
        if (store.me.must_change && r !== 'change' && !this.impActive) return 'change-password-view'
        if (!allowed(r)) return ''   // afterRoute 会立刻纠正地址

        const map = {
          home: 'home-view', my: 'my-view', record: 'record-view', me: 'me-view',
          morning: 'morning-today',
          change: 'change-password-view',
          claim: 'claim-view',
          pool: 'grab-pool',
          leaderPlan: 'leader-plan',
          adminHome: 'admin-morning',
          adminStudy: 'admin-study',
          adminMorningBoard: 'admin-morning-board',
          adminPlan: 'morning-setup',
          adminClasses: 'admin-classes',
          adminRecords: 'admin-records', adminCourses: 'admin-courses',
          adminMembers: 'admin-members', adminResets: 'admin-resets',
          adminExport: 'admin-export', adminSettings: 'admin-settings',
          adminWaitlist: 'admin-waitlist', adminLogs: 'admin-logs',
        }
        return map[r] || 'me-view'
      },
      tabs() {
        if (store.isAdmin) {
          return [
            { href: '#/admin', icon: 'clock', t: '早操', match: ['adminHome'] },
            { href: '#/admin/study', icon: 'list', t: '自习', match: ['adminStudy'] },
            { href: '#/me', icon: 'me', t: '我的', match: ['me'] },
          ]
        }
        if (store.isLeader) {
          return [
            { href: '#/plan', icon: 'list', t: '自习安排', match: ['leaderPlan'] },
            { href: '#/me', icon: 'me', t: '我的', match: ['me'] },
          ]
        }
        return [
          { href: '#/pool', icon: 'sun', t: '抢课', match: ['pool'] },
          { href: '#/morning', icon: 'list', t: '早操', match: ['morning'], dot: store.missingDays },
          { href: '#/me', icon: 'me', t: '我的', match: ['my', 'me', 'record', 'home'] },
        ]
      },
      showTabs() {
        if (!this.view) return false
        if (!store.me || store.me.must_change) return false
        return this.tabs.some((t) => t.match.indexOf(store.route.name) >= 0)
      },
      impActive() { return !!(store.impersonation && store.impersonation.active) },
      impName() { return (store.me && store.me.name) || '' },
      impRole() { return U.roleText(store.role) || '成员' },
    },
    watch: {
      // 代登录时给 body 挂 class，让吸顶栏下移，避免被横幅遮挡
      'store.impersonation': {
        immediate: true,
        handler(v) { document.body.classList.toggle('imp-on', !!(v && v.active)) },
      },
    },
    mounted() {
      window.addEventListener('hashchange', () => {
        Store.syncRoute()
        this.afterRoute()
      })
      Store.syncRoute()
      Store.boot().then(() => {
        if (!location.hash) location.hash = '#' + homeFor(store.role)
        Store.syncRoute()
        this.afterRoute()
      })
    },
    methods: {
      reload() { location.reload() },
      async stopImp() {
        let ok = false
        try { ok = await Store.stopImpersonation() } catch (e) { ok = false }
        if (!ok) {
          U.toast('找不到管理员身份，请退出后重新登录', 'bad')
          return
        }
        U.toast('已返回管理员账号')
        Store.nav('/admin')
      },
      afterRoute() {
        const r = store.route.name
        if (!store.me) return
        if (store.me.must_change && r !== 'change' && !(store.impersonation && store.impersonation.active)) { Store.nav('/change'); return }
        if (!allowed(r)) {
          // 管理员误入成员填报页：直接送到按日审阅，而不是总览。
          // 该页对管理员只剩「早检员行」一处可填，容易误以为那是全部班级。
          if (r === 'morning' && store.role === 'admin') { Store.nav('/admin/morning'); return }
          Store.nav(homeFor(store.role))
        }
      },
    },
    template: `
    <div>
      <!-- 代登录常驻横幅（PRD 8.12 S1）：让人随时知道自己正以谁的身份操作 -->
      <div class="imp-bar" v-if="impActive">
        <span>代登录中 · 以 <b>{{ impName }}</b>（{{ impRole }}）身份操作</span>
        <button @click="stopImp">退出</button>
      </div>

      <div v-if="store.initError" class="shell">
        <div class="empty" style="padding-top:100px">
          <div class="big">⚠</div>
          {{ store.initError }}
          <div class="mt12"><button class="btn" @click="reload">刷新页面</button></div>
        </div>
      </div>

      <div v-else-if="!store.booted" class="shell">
        <div class="empty" style="padding-top:120px">正在加载…</div>
      </div>

      <component v-else :is="view" :key="viewKey"></component>

      <nav class="tabbar" v-if="showTabs">
        <a v-for="t in tabs" :key="t.href" :href="t.href"
           :class="{on: t.match.indexOf(store.route.name) >= 0}">
          <i class="tabdot" v-if="t.dot"></i>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
               stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <template v-if="t.icon === 'home'">
              <path d="M3 10.6 12 3.4l9 7.2"/><path d="M5.6 9.6V20.6h12.8V9.6"/>
            </template>
            <template v-else-if="t.icon === 'list'">
              <path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12"/>
              <circle cx="3.8" cy="6.5" r="1.2" fill="currentColor" stroke="none"/>
              <circle cx="3.8" cy="12" r="1.2" fill="currentColor" stroke="none"/>
              <circle cx="3.8" cy="17.5" r="1.2" fill="currentColor" stroke="none"/>
            </template>
            <template v-else-if="t.icon === 'me'">
              <circle cx="12" cy="8.2" r="3.6"/>
              <path d="M4.6 20.4c0-3.9 3.3-6.1 7.4-6.1s7.4 2.2 7.4 6.1"/>
            </template>
            <template v-else-if="t.icon === 'sun'">
              <circle cx="12" cy="12" r="3.9"/>
              <path d="M12 2.6v2.1M12 19.3v2.1M2.6 12h2.1M19.3 12h2.1M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M18.7 5.3l-1.5 1.5M6.8 17.2l-1.5 1.5"/>
            </template>
            <template v-else-if="t.icon === 'clock'">
              <circle cx="12" cy="12" r="8.6"/>
              <path d="M12 7.4v5.1l3.3 2"/>
            </template>
            <template v-else>
              <path d="M3.5 20.5h17"/><path d="M6.5 20.5v-6.2"/><path d="M12 20.5V4.5"/><path d="M17.5 20.5v-9.4"/>
            </template>
          </svg>
          <span>{{ t.t }}</span>
        </a>
      </nav>
    </div>`,
  }

  const app = Vue.createApp(Root)

  Object.keys(window.Views).forEach((name) => {
    const kebab = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
    app.component(kebab, window.Views[name])
  })

  app.config.errorHandler = function (err) {
    console.error('[app]', err)
    U.toast((err && err.message) || '页面出错，请刷新重试', 'bad')
  }

  app.mount('#app')
})()

// 全局状态 + 路由 + 数据访问（自建账号体系：本地 token + 服务端校验）
(function () {
  const cfg = window.APP_CONFIG
  let cloud = null
  let initError = ''

  try {
    cloud = window.WorkBuddyCloud.createWorkBuddyCloud({
      endpoint: cfg.endpoint,
      oauthRelayBaseUrl: cfg.oauthRelayBaseUrl,
      publishableKey: cfg.publishableKey,
    })
  } catch (e) {
    initError = '云端服务初始化失败，请刷新页面重试'
    console.error('[cloud] init failed', e && e.message)
  }
  window.cloud = cloud

  const TOKEN_KEY = 'qk_token'
  // 代登录期间保存管理员自己的 token，返回时用它恢复（PRD 8.12）
  const ADMIN_TOKEN_KEY = 'qk_admin_token'

  const store = Vue.reactive({
    booted: false,
    token: '',
    me: null,
    settings: { min_courses: 1, warn_courses: 3, grab_open: true },
    stats: { my_courses: 0, total_enrolled: 0, total_courses: 0 },
    role: '',
    caps: [],
    roleStats: {},
    isAdmin: false,
    isLeader: false,
    isMember: false,
    impersonation: null,
    pendingResets: 0,
    waitlistCount: 0,
    // 本周未填天数：成员端 load 时写入，底部「早操」tab 用它显示红点
    missingDays: 0,
    route: { name: 'login', params: {}, query: {} },
    initError,
  })

  function setToken(t) {
    store.token = t || ''
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t)
      else localStorage.removeItem(TOKEN_KEY)
    } catch (e) { /* 隐私模式忽略 */ }
  }

  function applyBoot(d) {
    if (!d) return
    store.me = d.me || null
    store.settings = d.settings || store.settings
    store.stats = d.stats || store.stats
    // 三角色：admin / leader（学委）/ member。权限判断只认 role，不认页面。
    store.role = (d.me && d.me.role) || ''
    store.isAdmin = store.role === 'admin'
    store.isLeader = store.role === 'leader'
    store.isMember = store.role === 'member'
    store.caps = d.caps || []
    store.roleStats = d.role_stats || {}
    store.pendingResets = d.pending_resets || 0
    store.waitlistCount = d.waitlist_count || 0
    // 代登录状态由服务端判定（app_sessions.impersonated_by），刷新后依然成立
    store.impersonation = d.impersonation || null
  }

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || '' } catch (e) { return '' }
  }

  // 以他人身份登录：先把管理员自己的 token 存进独立 key，再切换
  async function impersonate(userId) {
    const d = await rpc('admin_impersonate', { p_user_id: userId })
    if (!d || !d.token) throw new Error('切换失败，请重试')
    const cur = getToken()
    if (cur) { try { localStorage.setItem(ADMIN_TOKEN_KEY, cur) } catch (e) { /* 隐私模式 */ } }
    setToken(d.token)
    await refresh()
    return d
  }

  // 返回自己的账号：恢复保存的管理员 token
  async function stopImpersonation() {
    let t = ''
    try { t = localStorage.getItem(ADMIN_TOKEN_KEY) || '' } catch (e) { /* 忽略 */ }
    if (!t) return false
    setToken(t)
    try { localStorage.removeItem(ADMIN_TOKEN_KEY) } catch (e) { /* 忽略 */ }
    await refresh()
    return true
  }

  async function rpc(name, params, skipToken) {
    if (!cloud) throw new Error('云端服务未就绪，请刷新页面')
    const body = Object.assign({}, params || {})
    if (!skipToken) body.p_token = store.token
    const res = await cloud.database.rpc(name, body)
    if (res.error) {
      const msg = String(res.error.message || '')
      if (/登录已失效/.test(msg)) {
        setToken('')
        store.me = null
        if (store.route.name !== 'login') nav('/login')
      }
      throw res.error
    }
    return res.data
  }

  // ---------- 路由 ----------
  function parseHash() {
    const raw = location.hash.replace(/^#/, '') || '/'
    const qIndex = raw.indexOf('?')
    const path = qIndex >= 0 ? raw.slice(0, qIndex) : raw
    const qs = qIndex >= 0 ? raw.slice(qIndex + 1) : ''
    const seg = path.split('/').filter(Boolean)
    const query = {}
    if (qs) new URLSearchParams(qs).forEach((v, k) => { query[k] = v })

    let name = 'home'
    const params = {}
    if (seg.length === 0) name = 'home'
    else if (seg[0] === 'login') name = 'login'
    else if (seg[0] === 'forgot') name = 'forgot'
    else if (seg[0] === 'change') name = 'change'
    else if (seg[0] === 'claim') name = 'claim'
    else if (seg[0] === 'me') name = 'me'
    else if (seg[0] === 'my') name = 'my'
    else if (seg[0] === 'morning') name = 'morning'
    else if (seg[0] === 'pool') name = 'pool'          // 成员：抢下周查课名额
    else if (seg[0] === 'plan') name = 'leaderPlan'    // 学委：提交下周自习安排
    else if (seg[0] === 'record') {
      if (seg[1] === 'new') { name = 'record'; params.courseId = seg[2] || '' }
      else if (seg[1] === 'edit') { name = 'record'; params.id = seg[2] || '' }
    } else if (seg[0] === 'admin') {
      if (seg.length === 1) name = 'adminHome'
      else if (seg[1] === 'records') name = 'adminRecords'
      else if (seg[1] === 'courses') name = 'adminCourses'
      else if (seg[1] === 'members') name = 'adminMembers'
      else if (seg[1] === 'resets') name = 'adminResets'
      else if (seg[1] === 'export') name = 'adminExport'
      else if (seg[1] === 'settings') name = 'adminSettings'
      else if (seg[1] === 'morning') name = 'adminMorningBoard'
      else if (seg[1] === 'plan') name = 'adminPlan'
      else if (seg[1] === 'classes') name = 'adminClasses'
      else if (seg[1] === 'study') name = 'adminStudy'
      else if (seg[1] === 'board') name = 'adminHome'
      else if (seg[1] === 'waitlist') name = 'adminWaitlist'
      else if (seg[1] === 'logs') name = 'adminLogs'
    }
    return { name, params, query }
  }

  // 角色首页。登录 / 认领 / 改密完成后统一用它跳转，
  // 不写三元表达式，避免再出现「非管理员一律回 '/'」。
  function homePath(role) {
    const r = role || store.role
    if (r === 'admin') return '/admin'
    if (r === 'leader') return '/plan'
    if (r === 'member') return '/pool'
    return '/login'
  }

  function nav(path) {
    const target = path.startsWith('#') ? path : '#' + (path.startsWith('/') ? path : '/' + path)
    if (location.hash === target) store.route = parseHash()
    else location.hash = target
    window.scrollTo(0, 0)
  }

  function syncRoute() {
    store.route = parseHash()
    window.scrollTo(0, 0)
  }

  // ---------- 会话 ----------
  async function refresh() {
    applyBoot(await rpc('app_boot'))
  }

  async function boot() {
    const saved = (function () { try { return localStorage.getItem(TOKEN_KEY) || '' } catch (e) { return '' } })()
    if (saved) {
      store.token = saved
      try { await refresh() } catch (e) { setToken('') }
    }
    store.booted = true
  }

  async function login(name, pwd) {
    const d = await rpc('app_login', { p_name: name, p_password: pwd }, true)
    // app_login 用「返回 {ok:false}」代替抛异常 —— 否则失败计数会被事务回滚掉，
    // 导致连续错密码永远不会被锁定（2026-11-06 修复的既有 bug）
    if (!d || d.ok === false) {
      const err = new Error((d && d.error) || '登录失败，请重试')
      err.code = 'P0001'
      throw err
    }
    setToken(d.token)
    await refresh()
    return d
  }

  async function logout() {
    try { await rpc('app_logout') } catch (e) { /* ignore */ }
    // 必须同时清 SDK session：否则下一个用这台设备的人会继承上一个身份（PRD 缺口 4）
    try { if (window.API && API.auth) await API.auth.signOut() } catch (e) { /* ignore */ }
    setToken('')
    store.me = null
    store.isAdmin = false
    nav('/login')
  }

  window.Store = {
    store, rpc, boot, refresh, login, logout, nav, syncRoute, setToken, homePath,
    impersonate, stopImpersonation,
  }
})()

// 首次使用：绑定邮箱（三步，同一页面内切换）
// ------------------------------------------------------------
// ① 姓名 + 学号 → 服务端校验这个人存在且还没绑定
// ② 邮箱 → 发验证码（已注册的发「重置码」，没注册的发「注册码」，前端不用管区别）
// ③ 验证码 + 两次新密码 → 绑定完成，一气呵成
//
// ③ 不要求输入原密码（2026-11-07 用户要求）：已注册的邮箱走重置密码链路，
//    凭邮箱收到的验证码就能设新密码；新邮箱走注册链路。两条路界面一致。
//
// 每一步都能重来：中途关掉页面不会有半成品状态，重新走一遍即可。
window.Views = window.Views || {}

// 「重置码」的一次性句柄（内含 updateUser 函数）。
// 刻意放在模块作用域、不放进 data：Vue 的 reactive 会给对象套一层 Proxy，
// 函数经 Proxy 调用时 this 会变成 Proxy，SDK 内部靠 this 调自己的方法，套一层没必要冒这个险。
let resetHandle = null

window.Views.ClaimView = {
  template: `
  <div class="shell" style="max-width:460px">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="back">‹</button></div>
      <h1>绑定邮箱</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <div class="row" style="gap:6px">
        <div class="tiny" :class="step >= 1 ? 'strong' : 'muted'">① 验证身份</div>
        <div class="tiny muted">›</div>
        <div class="tiny" :class="step >= 2 ? 'strong' : 'muted'">② 验证邮箱</div>
        <div class="tiny muted">›</div>
        <div class="tiny" :class="step >= 3 ? 'strong' : 'muted'">③ 设置密码</div>
      </div>
      <div class="progress mt8"><i :style="{ width: (step / 3 * 100) + '%' }"></i></div>
    </div>

    <div class="card mt12">
      <div class="formerr" v-if="err">{{ err }}</div>

      <!-- 第 1 步 -->
      <div v-if="step === 1">
        <div class="field">
          <label class="label">姓名 / 班级名</label>
          <input class="input" v-model="name" placeholder="成员填姓名；学委填班级名（如 计科1班）" autocomplete="off">
        </div>
        <div class="field">
          <label class="label">学号</label>
          <input class="input" v-model="no" placeholder="成员填学号；学委填 L01 这类编号" autocomplete="off">
        </div>
        <button class="btn btn-primary btn-block btn-lg" :disabled="busy" @click="step1">
          {{ busy ? '校验中…' : '下一步' }}
        </button>
        <div class="tiny muted mt8">
          信息要与你班里的记录一致。<strong>学委账号的「姓名」就是班级名</strong>，
          学号形如 <code>L01</code>（含字母，不是纯数字）。
        </div>
      </div>

      <!-- 第 2 步 -->
      <div v-if="step === 2">
        <div class="field">
          <label class="label">邮箱</label>
          <input class="input" v-model="email" type="email" placeholder="name@example.com"
                 inputmode="email" autocomplete="email">
        </div>
        <button class="btn btn-primary btn-block btn-lg" :disabled="busy" @click="sendCode">
          {{ busy ? '发送中…' : '发送验证码' }}
        </button>
        <div class="tiny muted mt8">验证码会发到这个邮箱，用来证明邮箱是你的</div>
      </div>

      <!-- 第 3 步 -->
      <div v-if="step === 3">
        <div class="tips" v-if="mode === 'reset'">
          这个邮箱之前注册过，验证后会把密码直接改成你现在设的新密码。
        </div>

        <div class="tiny muted mb8" v-if="sentAt">
          验证码已发到 {{ sentTo }}（{{ sentAt }}），请用这一封里的码
        </div>

        <div class="field">
          <label class="label">验证码</label>
          <input class="input" v-model="code" inputmode="numeric" placeholder="6 位数字"
                 maxlength="6" autocomplete="one-time-code"
                 @input="code = String(code).replace(/\D/g, '').slice(0, 6)">
        </div>

        <div class="field">
          <label class="label">设置新密码</label>
          <input class="input" v-model="password" type="password"
                 placeholder="至少 6 位" autocomplete="new-password">
        </div>

        <div class="field">
          <label class="label">确认新密码</label>
          <input class="input" v-model="password2" type="password" placeholder="再输一次"
                 autocomplete="new-password" @keyup.enter="finish">
        </div>

        <button class="btn btn-primary btn-block btn-lg" :disabled="busy" @click="finish">
          {{ busy ? '绑定中…' : '完成绑定' }}
        </button>

        <div class="row between mt8">
          <a class="link tiny" @click="sendCode" v-if="countdown <= 0">重新发送</a>
          <span class="tiny muted" v-else>{{ countdown }} 秒后可重发</span>
          <a class="link tiny" @click="changeEmail">换个邮箱</a>
        </div>
      </div>
    </div>

    <div class="center tiny muted mt16">绑定后才能登录系统</div>
  </div>`,

  data() {
    return {
      step: 1,
      name: '', no: '', email: '', code: '',
      password: '', password2: '',
      mode: '',              // 'reset' 已注册（改密登录） / 'signup' 新邮箱（注册）
      verificationId: '',    // signup 模式用
      sentTo: '',            // 本次验证码发到哪个邮箱
      sentAt: '',            // 本次验证码发送时间（用来区分收件箱里的旧邮件）
      countdown: 0,
      busy: false,
      err: '',
      timer: null,
    }
  },
  unmounted() {
    if (this.timer) clearInterval(this.timer)
  },
  methods: {
    back() { Store.nav('/login') },
    changeEmail() {
      resetHandle = null
      this.mode = ''
      this.verificationId = ''
      this.code = ''
      this.password = ''
      this.password2 = ''
      this.err = ''
      this.step = 2
    },
    startCountdown() {
      this.countdown = 60
      if (this.timer) clearInterval(this.timer)
      this.timer = setInterval(() => {
        if (--this.countdown <= 0) {
          clearInterval(this.timer)
          this.timer = null
        }
      }, 1000)
    },

    // ① 姓名 + 学号
    async step1() {
      this.err = ''
      if (!this.name.trim()) { this.err = '请输入姓名'; return }
      if (!this.no.trim()) { this.err = '请输入学号'; return }
      this.busy = true
      try {
        const d = await Store.rpc('app_claim_check', {
          p_name: this.name.trim(),
          p_student_no: this.no.trim(),
        })
        if (!d || !d.ok) { this.err = (d && d.error) || '校验失败'; return }
        this.step = 2
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },

    // ② 发验证码（已注册的发重置码、没注册的发注册码，由 API 层分流）
    async sendCode() {
      this.err = ''
      const v = this.email.trim()
      if (!v) { this.err = '请输入邮箱'; return }
      if (v.indexOf('@') < 0) { this.err = '邮箱格式不对'; return }
      this.busy = true
      try {
        resetHandle = null   // 每次发码都当新一次，避免用到上一轮的句柄
        const r = await API.auth.sendClaimCode(v)
        if (!r.ok) { this.err = r.message; return }
        this.mode = r.mode
        resetHandle = r.handle || null
        this.verificationId = r.verificationId || ''
        this.sentTo = v
        this.sentAt = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        this.code = ''
        this.step = 3
        this.startCountdown()
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },

    // ③ 验码 + 设新密码 + 绑定（两条路都不需要原密码）
    async finish() {
      this.err = ''
      const code = String(this.code).replace(/\D/g, '')
      if (!code) { this.err = '请输入验证码'; return }
      if (code.length !== 6) { this.err = `验证码是 6 位数字，你填了 ${code.length} 位`; return }
      if (!this.password) { this.err = '请输入密码'; return }
      if (this.password.length < 6) { this.err = '密码至少 6 位'; return }
      if (this.password !== this.password2) { this.err = '两次输入的密码不一致'; return }
      this.busy = true
      try {
        if (this.mode === 'reset') {
          // 已注册：验码 → 重置成新密码 → 自动登录
          const r = await API.auth.resetWithCode(resetHandle, code, this.password)
          if (!r.ok) { this.err = r.message; return }
        } else {
          // 新邮箱：验码 → 注册并设密码 → 自动登录
          const r = await API.auth.verifyAndEnter({
            email: this.email.trim(),
            code: code,
            verificationId: this.verificationId,
            password: this.password,
            isExistingUser: false,
          })
          if (!r.ok) { this.err = r.message; return }
        }

        // 此时 rpc 已自动带 Bearer，直接绑定
        const b = await Store.rpc('app_claim_bind', {
          p_name: this.name.trim(),
          p_student_no: this.no.trim(),
          p_email: this.email.trim(),
        })
        if (b && b.token) Store.setToken(b.token) // 过渡期存一份自建 token，方便回退
        await Store.refresh()
        U.toast('绑定成功')
        Store.nav(Store.homePath())
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
  },
}

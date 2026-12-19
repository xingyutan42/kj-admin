// 登录 / 忘记密码 / 修改密码
window.Views = window.Views || {}

window.Views.LoginView = {
  template: `
  <div class="shell" style="max-width:460px">
    <div class="auth-hero">
      <h1>学风早操检查</h1>
      <p>课检组 · 早操与自习检查</p>
    </div>

    <div class="auth-card">
      <div class="formerr" v-if="err">{{ err }}</div>

      <div class="field">
        <label class="label">邮箱</label>
        <input ref="emailInput" class="input" v-model="email" type="email"
               placeholder="name@example.com" inputmode="email"
               autocomplete="username" @keyup.enter="focusPwd">
      </div>
      <div class="field">
        <label class="label">密码</label>
        <input ref="pwdInput" class="input" v-model="pwd" type="password"
               placeholder="请输入密码" autocomplete="current-password" @keyup.enter="doLogin">
      </div>

      <button class="btn btn-primary btn-block btn-lg" :disabled="busy" @click="doLogin">
        {{ busy ? '登录中…' : '登录' }}
      </button>

      <div class="row between mt12">
        <a class="link tiny" @click="goClaim">首次使用？绑定邮箱 →</a>
        <a class="link tiny" @click="goForgot">忘记密码？</a>
      </div>
    </div>

    <div class="center tiny muted mt16">只支持邮箱登录 · 未绑定的账号请先绑定</div>
  </div>`,

  data() { return { email: '', pwd: '', busy: false, err: '' } },
  methods: {
    goForgot() { Store.nav('/forgot') },
    goClaim() { Store.nav('/claim') },
    // 邮箱框回车先跳到密码框，不要直接提交（密码还空着，提交只会报错）
    focusPwd() {
      this.err = ''
      if (!this.email.trim()) { this.err = '请输入邮箱'; return }
      const el = this.$refs.pwdInput
      if (el && el.focus) el.focus()
    },
    async doLogin() {
      this.err = ''
      const v = this.email.trim()
      if (!v) { this.err = '请输入邮箱'; return }
      if (v.indexOf('@') < 0) { this.err = '请输入邮箱（不接收账号或姓名）'; return }
      if (!this.pwd) { this.err = '请输入密码'; return }

      this.busy = true
      try {
        const r = await API.auth.signIn(v, this.pwd)
        if (!r.ok) {
          // 没绑定过的邮箱，SDK 不认识 —— 给一条能走的路，别只报错
          const msg = String(r.message || '')
          if (/not found|no such|invalid_grant|用户不存在/i.test(msg)) {
            this.err = '这个邮箱还没绑定账号，请点下方「首次使用？绑定邮箱」'
          } else {
            this.err = msg
          }
          return
        }
        // SDK session 已建立，后续 rpc 自动带 Bearer
        await Store.refresh()
        Store.nav(Store.homePath())
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
  },
}

window.Views.ForgotView = {
  template: `
  <div class="shell" style="max-width:460px">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="back">‹</button></div>
      <h1>忘记密码</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <p class="sm ink2" style="margin-top:0">提交后由管理员审核，通过后密码会重置为你的学号，登录后可再修改。</p>

      <div class="formerr" v-if="err">{{ err }}</div>
      <div class="okbox" v-if="ok">{{ ok }}</div>

      <div class="field">
        <label class="label">姓名</label>
        <input class="input" v-model="name" placeholder="你的姓名">
      </div>
      <div class="field">
        <label class="label">学号</label>
        <input class="input" v-model="no" inputmode="numeric" placeholder="用于核对身份">
      </div>

      <button class="btn btn-primary btn-block btn-lg" :disabled="busy" @click="submit">
        {{ busy ? '提交中…' : '提交重置申请' }}
      </button>
    </div>
  </div>`,

  data() { return { name: '', no: '', busy: false, err: '', ok: '' } },
  methods: {
    back() { Store.nav('/login') },
    async submit() {
      this.err = ''
      this.ok = ''
      if (!this.name.trim()) { this.err = '请输入姓名'; return }
      if (!this.no.trim()) { this.err = '请输入学号'; return }
      this.busy = true
      try {
        const d = await Store.rpc('app_forgot_password', { p_name: this.name.trim(), p_student_no: this.no.trim() }, true)
        this.ok = d && d.already ? '你已经提交过申请，请耐心等待管理员审核。' : '申请已提交，请等待管理员审核。'
        this.name = ''
        this.no = ''
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
  },
}

window.Views.ChangePasswordView = {
  template: `
  <div class="shell" style="max-width:460px">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" v-if="!forced" @click="back">‹</button></div>
      <h1>{{ forced ? '先绑定登录邮箱' : '修改密码' }}</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12" v-if="forced">
      <div class="notice warn">
        <strong>你的账号还没有绑定登录邮箱</strong>
        <div class="tiny mt8">现在密码由邮箱验证码管理，请先完成绑定，再回来设置密码。</div>
        <button class="btn btn-primary btn-block mt12" @click="goClaim">去绑定邮箱</button>
      </div>
    </div>

    <template v-else>
      <div class="card mt12">
        <div class="formerr" v-if="err">{{ err }}</div>
        <div class="st ok" v-if="msg" style="margin-bottom:10px">{{ msg }}</div>

        <div v-if="step === 1">
          <div class="field">
            <label class="label">登录邮箱</label>
            <input class="input" v-model="email" type="email" inputmode="email"
                   placeholder="绑定时用的邮箱" autocomplete="email">
          </div>
          <button class="btn btn-primary btn-block btn-lg" :disabled="busy" @click="send">
            {{ busy ? '发送中…' : '发送验证码' }}
          </button>
          <div class="tiny muted mt8">
            验证码会发到这个邮箱。收不到时先看垃圾邮件；连续发不出去说明邮件通道异常，请联系管理员。
          </div>
        </div>

        <div v-else>
          <div class="tiny muted mb8">验证码已发到 {{ sentTo }}（{{ sentAt }}），请用这一封里的码</div>
          <div class="field">
            <label class="label">验证码</label>
            <input class="input" v-model="code" inputmode="numeric" maxlength="6"
                   placeholder="6 位数字" autocomplete="one-time-code"
                   @input="code = String(code).replace(/\D/g, '').slice(0, 6)">
          </div>
          <div class="field">
            <label class="label">新密码</label>
            <input class="input" v-model="pwd" type="password"
                   placeholder="至少 8 位，需包含字母" autocomplete="new-password">
          </div>
          <div class="field">
            <label class="label">确认新密码</label>
            <input class="input" v-model="pwd2" type="password" placeholder="再输一次"
                   autocomplete="new-password" @keyup.enter="finish">
          </div>
          <button class="btn btn-primary btn-block btn-lg" :disabled="busy" @click="finish">
            {{ busy ? '提交中…' : '设置新密码' }}
          </button>
          <div class="row between mt8">
            <a class="link tiny" @click="send" v-if="countdown <= 0">重新发送</a>
            <span class="tiny muted" v-else>{{ countdown }} 秒后可重发</span>
            <a class="link tiny" @click="changeEmail">换个邮箱</a>
          </div>
        </div>
      </div>
    </template>

    <div class="center tiny muted mt12">
      <a class="link" @click="logout">退出登录</a>
    </div>
  </div>`,

  data() {
    return {
      email: '', code: '', pwd: '', pwd2: '',
      step: 1, handle: null, sentTo: '', sentAt: '',
      countdown: 0, busy: false, err: '', msg: '', timer: null,
    }
  },
  computed: {
    forced() { return !!(Store.store.me && Store.store.me.must_change) },
  },
  unmounted() {
    if (this.timer) clearInterval(this.timer)
  },
  methods: {
    back() { Store.nav('/me') },
    goClaim() { Store.nav('/claim') },
    logout() { Store.logout() },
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
    changeEmail() {
      this.step = 1
      this.handle = null
      this.code = ''
      this.pwd = ''
      this.pwd2 = ''
      this.err = ''
      this.msg = ''
    },
    async send() {
      this.err = ''
      this.msg = ''
      const v = this.email.trim()
      if (!v) { this.err = '请输入登录邮箱'; return }
      if (v.indexOf('@') < 0) { this.err = '邮箱格式不对'; return }
      this.busy = true
      try {
        const r = await API.auth.sendClaimCode(v)
        if (!r.ok) { this.err = r.message; return }
        if (r.mode === 'signup') {
          this.err = '这个邮箱还没有注册登录账号，请确认是不是绑定时用的那个邮箱'
          return
        }
        this.handle = r.handle
        this.sentTo = v
        this.sentAt = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        this.code = ''
        this.step = 2
        this.startCountdown()
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
    async finish() {
      this.err = ''
      this.msg = ''
      const code = String(this.code).replace(/\D/g, '')
      if (code.length !== 6) { this.err = '验证码是 6 位数字，你填了 ' + code.length + ' 位'; return }
      if (this.pwd.length < 8) { this.err = '新密码至少 8 位'; return }
      if (!/[A-Za-z]/.test(this.pwd)) { this.err = '新密码需要包含字母，不能是纯数字'; return }
      if (this.pwd !== this.pwd2) { this.err = '两次输入不一致'; return }
      this.busy = true
      try {
        const r = await API.auth.resetWithCode(this.handle, code, this.pwd)
        if (!r.ok) { this.err = r.message; return }
        await Store.refresh().catch(() => {})
        U.toast('密码已更新')
        Store.nav(Store.homePath())
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
  },
}

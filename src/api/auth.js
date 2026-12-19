// SDK 认证封装
// ------------------------------------------------------------
// 为什么还要包一层：页面代码不直接碰 cloud.auth（约定见 PRD 1.8），
// 且要把 SDK 的 { data, error } 统一成和 Store.rpc 一致的 { ok, ... } 风格。
//
// 参数名必须用驼峰（verificationId / token / verificationToken），
// 传成下划线会在本地校验就失败，请求根本发不出去。
(function () {
  function errText(e) {
    if (!e) return '请求失败'
    return clean(e.message || e.error_description || e.error || '请求失败')
  }

  // 平台偶尔漏出 Go 风格的拼接残留：'无效的验证码%!(EXTRA string=rpc error: ...)'
  // 直接把噪音撕掉，只留人话
  function clean(s) {
    const t = String(s || '')
    const cut = t.indexOf('%!(EXTRA')
    return (cut >= 0 ? t.slice(0, cut) : t).trim() || '请求失败'
  }

  function wrap(r) {
    if (r && r.error) return { ok: false, error: r.error, message: errText(r.error) }
    return { ok: true, data: (r && r.data) || r || {} }
  }

  function client() {
    if (!window.cloud || !window.cloud.auth) throw new Error('云端服务未就绪，请刷新页面')
    return window.cloud.auth
  }

  window.API.auth = {
    /**
     * 发验证码
     * @param {string} email
     * @returns {{ok:boolean, data?:{verificationId:string, isExistingUser:boolean}, message?:string}}
     */
    async sendCode(email) {
      return wrap(await client().sendOtp({ email }))
    },

    /**
     * 验码 +（按需）注册或登录，一次完成。成功后 SDK session 已建立，
     * 后续 cloud.database.rpc 会自动带 Authorization: Bearer
     * @param {{email, code, verificationId, password, isExistingUser}} p
     */
    async verifyAndEnter(p) {
      return wrap(await client().verifyOtp({
        email: p.email,
        verificationId: p.verificationId, // 驼峰！不是 verification_id
        token: p.code,                    // 驼峰！不是 verification_code
        password: p.password,
        isExistingUser: !!p.isExistingUser,
      }))
    },

    /**
     * 日常登录（邮箱 + 密码）
     */
    async signIn(email, password) {
      return wrap(await client().signInWithPassword({ email, password }))
    },

    /**
     * 认领专用发码：一次调用决定后面怎么「设密码」。
     *
     * 为什么不直接用 sendOtp：
     * sendOtp 发的是「登录码」，验完只能登进去，改密码还得提供原密码或多要一个 sudo。
     * resetPasswordForEmail 发的是「重置码」，验完可以直接设新密码 —— 这才是认领要的。
     *
     * 邮箱没注册过时平台会返回 FAILED_PRECONDITION「账号不存在」，这不是错误，
     * 正是「这是新同学」的信号，转去走注册码。
     *
     * @returns {{ok:boolean, mode?:'reset'|'signup', handle?:object, verificationId?:string, message?:string}}
     */
    async sendClaimCode(email) {
      const auth = client()
      const r = await auth.resetPasswordForEmail(email)
      if (!r.error) return { ok: true, mode: 'reset', handle: r.data }

      const e = r.error || {}
      const msg = errText(e)
      const flag = String(e.code || e.kind || '')
      // 实测平台返回：{kind:'invalid-request', code:'failed_precondition', message:'账号不存在'}
      const isNewUser = /不存在|not.?found/i.test(msg) || /failed[-_]precondition/i.test(flag)

      if (!isNewUser) return { ok: false, message: msg }

      const s = await auth.sendOtp({ email })
      if (s.error) return { ok: false, message: errText(s.error) }
      const d = (s && s.data) || {}
      if (d.isExistingUser) {
        // 两个接口口径不一致：重置说没有、注册说有。不猜，交给管理员
        return { ok: false, message: '这个邮箱已注册但取不到账号，请联系管理员重置密码' }
      }
      return { ok: true, mode: 'signup', verificationId: d.verificationId }
    },

    /**
     * 已注册邮箱：验证码 + 新密码，一步完成「验码 → 重置密码 → 登录」。
     * 不需要原密码（这正是用户要的），凭的是邮箱收到的验证码。
     */
    async resetWithCode(handle, code, password) {
      if (!handle || typeof handle.updateUser !== 'function') {
        return { ok: false, message: '验证已过期，请重新发送验证码' }
      }
      const r = wrap(await handle.updateUser({ nonce: code, password }))
      if (!r.ok) {
        const m = String(r.message || '')
        // 每种情况都给一句能照着做的话，别甩英文原文
        if (/does not match the id|verification code does not match|无效的验证码/i.test(m)) {
          r.message = '验证码不对：请注意是 6 位数字（多输/少输一位都会这样报），也可能是用了上一封邮件的旧码'
        } else if (/expired|已过期/i.test(m)) {
          r.message = '验证码已过期，请点「重新发送」'
        } else if (/password|密码/i.test(m)) {
          r.message = '密码不符合要求：' + m
        }
      }
      return r
    },

    /**
     * 退出 SDK session。
     * 必须调 —— 否则下一个用这台设备的人会继承上一个身份（PRD 缺口 4 的串号问题）。
     */
    async signOut() {
      try {
        await client().signOut()
      } catch (e) {
        /* 没有 session 时也会报错，忽略 */
      }
    },
  }
})()

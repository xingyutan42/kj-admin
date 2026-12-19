// 管理端：班级与账号的绑定
// ------------------------------------------------------------
// 一个班两个位置：检查员（成员，负责每日填报）、学委（负责周末交安排）。
// 职责分离后这是两条独立的绑定线，不能互相顶替。
window.Views = window.Views || {}

window.Views.AdminClasses = {
  template: `
  <div class="shell shell-wide">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="go('/admin')">‹</button></div>
      <h1>班级绑定</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12">
      <div class="notice">
        检查员负责每日早操 / 早自习填报；学委负责周末提交下周自习安排。
        <strong>两者是不同角色，不能共用账号。</strong>
        选定后立即生效，同一账号只能绑一个班。
      </div>
      <div class="row between mt8 tiny muted">
        <span>已绑检查员 {{ boundCheckers }} / {{ classList.length }}</span>
        <span>已绑学委 {{ boundLeaders }} / {{ classList.length }}</span>
      </div>
    </div>

    <div class="card mt12" v-if="loading"><div class="tiny muted">加载中…</div></div>

    <template v-else>
      <div class="tablewrap mt12 adm-wide-only">
        <table class="tb">
          <thead><tr><th>班级</th><th>检查员（成员）</th><th>学委</th></tr></thead>
          <tbody>
            <tr v-for="c in classList" :key="c.id">
              <td class="strong">{{ c.name }}</td>
              <td>
                <select class="select" :value="c.checker_id || ''" :disabled="busyId === c.id"
                        @change="bind(c, 'checker', $event.target.value)">
                  <option value="">未绑定</option>
                  <option v-for="u in members" :key="u.id" :value="u.id">{{ u.name }}（{{ u.student_no }}）</option>
                </select>
              </td>
              <td>
                <select class="select" :value="c.leader_id || ''" :disabled="busyId === c.id"
                        @change="bind(c, 'leader', $event.target.value)">
                  <option value="">未绑定</option>
                  <option v-for="u in leaders" :key="u.id" :value="u.id">{{ u.name }}（{{ u.student_no }}）</option>
                </select>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="adm-narrow-only mt12">
        <div class="card mt8" v-for="c in classList" :key="c.id">
          <div class="strong">{{ c.name }}</div>
          <div class="field mt8">
            <label class="label">检查员（成员）</label>
            <select class="select" :value="c.checker_id || ''" :disabled="busyId === c.id"
                    @change="bind(c, 'checker', $event.target.value)">
              <option value="">未绑定</option>
              <option v-for="u in members" :key="u.id" :value="u.id">{{ u.name }}（{{ u.student_no }}）</option>
            </select>
          </div>
          <div class="field" style="margin-bottom:0">
            <label class="label">学委</label>
            <select class="select" :value="c.leader_id || ''" :disabled="busyId === c.id"
                    @change="bind(c, 'leader', $event.target.value)">
              <option value="">未绑定</option>
              <option v-for="u in leaders" :key="u.id" :value="u.id">{{ u.name }}（{{ u.student_no }}）</option>
            </select>
          </div>
        </div>
      </div>
    </template>
  </div>`,

  data() {
    return { classList: [], users: [], loading: true, busyId: null }
  },
  computed: {
    members() { return this.users.filter((u) => u.role === 'member' && u.status === 'active') },
    leaders() { return this.users.filter((u) => u.role === 'leader' && u.status === 'active') },
    boundCheckers() { return this.classList.filter((c) => c.checker_id).length },
    boundLeaders() { return this.classList.filter((c) => c.leader_id).length },
  },
  mounted() { this.load() },
  methods: {
    go(p) { Store.nav(p) },
    async load() {
      this.loading = true
      try {
        const [c, u] = await Promise.all([API.ops.classes(), Store.rpc('admin_users')])
        this.classList = (c && c.classes) || []
        this.users = (u && u.users) || []
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      } finally {
        this.loading = false
      }
    },
    async bind(c, which, value) {
      const id = value ? Number(value) : null
      this.busyId = c.id
      try {
        if (which === 'checker') {
          if (!id) { U.toast('暂不支持解绑，请改绑到其他账号', 'bad'); return }
          await API.ops.bindClass(c.id, id, null)
          c.checker_id = id
        } else {
          if (!id) { U.toast('暂不支持解绑，请改绑到其他账号', 'bad'); return }
          await API.ops.bindClass(c.id, null, id)
          c.leader_id = id
        }
        U.toast('已绑定')
        await this.load()
      } catch (e) {
        U.toast(U.errText(e), 'bad')
        await this.load()
      } finally {
        this.busyId = null
      }
    },
  },
}

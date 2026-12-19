// 查课考勤登记（对齐《课检台账》栏目）
window.Views = window.Views || {}

function todayStr() {
  const d = new Date()
  const p = (n) => (n < 10 ? '0' + n : '' + n)
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

// 老记录只存了 week_no + weekday，没有日期，编辑时按周次反推出那天
function dateFromWeek(termStart, weekNo, weekday) {
  const monday = U.weekStartOf(termStart, Number(weekNo) || 1)
  const d = new Date(monday + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + (Number(weekday) || 1) - 1)
  const p = (n) => (n < 10 ? '0' + n : '' + n)
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate())
}

function blankForm() {
  return {
    // 日期是唯一需要手选的；week_no / weekday 提交前由它算出，不让人手填
    check_date: todayStr(), week_no: 1, weekday: 1, period_from: 1, period_to: 2,
    content_title: '', teacher: '', room: '',
    classes: [{ name: '', actual: 0, expected: 0 }],
    other_actual: 0, other_expected: 0,
    expected_count: 0, actual_count: 0,
    absent_count: 0, absent_detail: '', late_detail: '', leave_count: 0, leave_detail: '',
    phone_count: 0, phone_30: 0, sleep_count: 0, sleep_30: 0,
    teacher_comment: '', student_comment: '', counselor: '',
    committee_duty: '是', teacher_score: null, student_score: null, remark: '',
  }
}

window.Views.RecordView = {
  template: `
  <div class="shell" style="max-width:640px">
    <div class="topbar">
      <div class="side"><button class="iconbtn back" @click="back">‹</button></div>
      <h1>{{ isEdit ? '修改查课记录' : '登记查课' }}</h1>
      <div class="side right"></div>
    </div>

    <div class="card mt12" v-if="course">
      <div class="row between">
        <div class="strong">{{ course.name }}</div>
        <div class="tiny muted">{{ course.grade }} · 课检员：{{ me.name }}</div>
      </div>
    </div>

    <div class="card mt12" v-if="isEdit">
      <div class="row between">
        <div class="sm strong">课堂纪律</div>
        <div class="tiny muted">{{ me.role === 'admin' ? '管理员视图' : '' }}</div>
      </div>
      <div class="row mt8" style="gap:8px;flex-wrap:wrap">
        <span class="chip" :class="phoneTotal ? 'chip-warn' : ''">玩手机 {{ phoneTotal }} 人</span>
        <span class="chip" :class="sleepTotal ? 'chip-warn' : ''">睡觉 {{ sleepTotal }} 人</span>
      </div>
      <div class="tiny muted mt8">10 分钟：玩手机 {{ f.phone_count || 0 }} · 睡觉 {{ f.sleep_count || 0 }}；
        30 分钟：玩手机 {{ f.phone_30 || 0 }} · 睡觉 {{ f.sleep_30 || 0 }}</div>
    </div>

    <div class="card mt12">
      <div class="formerr" v-if="err">{{ err }}</div>

      <div class="sm strong">课检时间</div>
      <div class="row mt8" style="gap:8px">
        <div class="field" style="flex:1.4">
          <label class="label">日期</label>
          <input class="input" type="date" v-model="f.check_date">
        </div>
        <div class="field" style="flex:1">
          <label class="label">开始节</label>
          <input class="input" type="number" min="1" max="12" v-model.number="f.period_from">
        </div>
        <div class="field" style="flex:1">
          <label class="label">结束节</label>
          <input class="input" type="number" min="1" max="12" v-model.number="f.period_to">
        </div>
      </div>
      <div class="tiny mt8" :style="dateWarn ? 'color:var(--bad,#d92d20)' : ''">{{ dateHint }}</div>

      <div class="sm strong mt16">课程信息</div>
      <div class="field mt8">
        <label class="label">课程主要内容及标题</label>
        <input class="input" v-model="f.content_title" placeholder="本节课主题">
      </div>
      <div class="row" style="gap:8px">
        <div class="field" style="flex:1">
          <label class="label">任课老师</label>
          <input class="input" v-model="f.teacher">
        </div>
        <div class="field" style="flex:1">
          <label class="label">教室</label>
          <input class="input" v-model="f.room" placeholder="如 4411 或 C203/C204">
        </div>
      </div>

      <div class="sm strong mt16">班级出勤 <span class="tiny muted">（分子=实到，分母=应到）</span></div>
      <div v-for="(c, i) in f.classes" :key="i" class="row mt8" style="gap:8px">
        <input class="input" style="flex:2" v-model="c.name" placeholder="班级号">
        <input class="input" style="flex:1" type="number" min="0" v-model.number="c.actual" placeholder="实到">
        <input class="input" style="flex:1" type="number" min="0" v-model.number="c.expected" placeholder="应到">
        <button class="btn btn-sm btn-ghost" @click="f.classes.splice(i, 1)">✕</button>
      </div>
      <button class="btn btn-sm mt8" @click="f.classes.push({name:'', actual:0, expected:0})">+ 添加班级</button>
      <div class="row mt8" style="gap:8px">
        <div class="field" style="flex:1">
          <label class="label">其他实到</label>
          <input class="input" type="number" min="0" v-model.number="f.other_actual">
        </div>
        <div class="field" style="flex:1">
          <label class="label">其他应到</label>
          <input class="input" type="number" min="0" v-model.number="f.other_expected">
        </div>
      </div>

      <div class="row mt8" style="gap:8px">
        <div class="field" style="flex:1">
          <label class="label">应到人数（合计）</label>
          <input class="input" type="number" min="0" v-model.number="f.expected_count">
        </div>
        <div class="field" style="flex:1">
          <label class="label">实到人数（合计）</label>
          <input class="input" type="number" min="0" v-model.number="f.actual_count">
        </div>
      </div>
      <button class="btn btn-sm" @click="sumCounts">按班级自动求和</button>

      <div class="sm strong mt16">旷到 / 请假</div>
      <div class="row mt8" style="gap:8px">
        <div class="field" style="flex:1">
          <label class="label">旷到人数</label>
          <input class="input" type="number" min="0" v-model.number="f.absent_count">
        </div>
        <div class="field" style="flex:1">
          <label class="label">旷到率</label>
          <input class="input" :value="absentRate" disabled>
        </div>
        <div class="field" style="flex:1">
          <label class="label">请假人数</label>
          <input class="input" type="number" min="0" v-model.number="f.leave_count">
        </div>
      </div>
      <div class="field">
        <label class="label">旷到名单（多人用、分隔，没有留空）</label>
        <textarea class="input" rows="2" v-model="f.absent_detail" placeholder="张三，李四，王五"></textarea>
      </div>
      <div class="field">
        <label class="label">迟到名单（多人用、分隔，没有留空）</label>
        <textarea class="input" rows="2" v-model="f.late_detail" placeholder="没有可留空"></textarea>
      </div>
      <div class="field">
        <label class="label">请假名单（多人用、分隔，没有留空）</label>
        <textarea class="input" rows="2" v-model="f.leave_detail" placeholder="赵六，孙七，周八"></textarea>
      </div>

      <div class="sm strong mt16">课堂纪律</div>
      <div class="row mt8" style="gap:8px">
        <div class="field" style="flex:1">
          <label class="label">玩手机（10分钟）</label>
          <input class="input" type="number" min="0" v-model.number="f.phone_count">
        </div>
        <div class="field" style="flex:1">
          <label class="label">玩手机（30分钟）</label>
          <input class="input" type="number" min="0" v-model.number="f.phone_30">
        </div>
        <div class="field" style="flex:1">
          <label class="label">睡觉（10分钟）</label>
          <input class="input" type="number" min="0" v-model.number="f.sleep_count">
        </div>
        <div class="field" style="flex:1">
          <label class="label">睡觉（30分钟）</label>
          <input class="input" type="number" min="0" v-model.number="f.sleep_30">
        </div>
      </div>

      <div class="sm strong mt16">情况评价</div>
      <div class="field mt8">
        <label class="label">教师上课情况
          <a class="link tiny" @click="pickTeacherTpl">选模板句</a>
        </label>
        <textarea class="input" rows="2" v-model="f.teacher_comment" placeholder="老师备课充分，授课条理清楚，学生积极互动。"></textarea>
      </div>
      <div class="field">
        <label class="label">学生上课情况
          <a class="link tiny" @click="genStudent">按纪律数据生成</a>
        </label>
        <textarea class="input" rows="3" v-model="f.student_comment"></textarea>
      </div>

      <div class="row mt8" style="gap:8px">
        <div class="field" style="flex:1">
          <label class="label">辅导员</label>
          <input class="input" v-model="f.counselor" placeholder="多人用 / 分隔">
        </div>
        <div class="field" style="flex:1">
          <label class="label">学委是否履职</label>
          <select class="input" v-model="f.committee_duty">
            <option value="">—</option>
            <option value="是">是</option>
            <option value="否">否</option>
          </select>
        </div>
      </div>
      <div class="row" style="gap:8px">
        <div class="field" style="flex:1">
          <label class="label">老师评分（0-10）</label>
          <input class="input" type="number" step="0.1" min="0" max="10" v-model.number="f.teacher_score">
        </div>
        <div class="field" style="flex:1">
          <label class="label">学生评分（0-10）</label>
          <input class="input" type="number" step="0.1" min="0" max="10" v-model.number="f.student_score">
        </div>
      </div>
      <div class="field">
        <label class="label">备注</label>
        <input class="input" v-model="f.remark">
      </div>

      <button class="btn btn-primary btn-block btn-lg mt16" :disabled="busy" @click="save">
        {{ busy ? '保存中…' : (isEdit ? '保存修改' : '提交查课记录') }}
      </button>
    </div>

    <div class="card mt12" v-if="showTpl">
      <div class="sm strong">选择教师评价模板</div>
      <div v-for="(t, i) in teacherTpls" :key="i" class="card mt8" style="cursor:pointer" @click="useTpl(t)">
        <div class="tiny">{{ t }}</div>
      </div>
      <button class="btn btn-block mt8" @click="showTpl = false">关闭</button>
    </div>
  </div>`,

  data() {
    return {
      course: null, record: null, busy: false, err: '', showTpl: false,
      weekdays: ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'],
      teacherTpls: [
        '老师备课充分，授课条理清楚，学生积极互动。',
        '老师讲课认真，时常关注学生听课状态，课堂氛围良好。',
        '老师讲解细致，节奏适中，学生听课认真。',
        '老师授课思路清晰，重点突出，学生参与度较高。',
      ],
      f: blankForm(),
    }
  },
  computed: {
    me() { return Store.store.me || {} },
    isEdit() { return !!this.editId() },
    // 学期第一周的周一，由 app_boot 的 settings 返回
    termStart() { return (Store.store.settings || {}).term_start_date || '' },
    dateWarn() {
      if (!this.f.check_date || !this.termStart) return true
      return U.weekNo(this.termStart, this.f.check_date) < 1
    },
    // 选中日期后实时告诉用户这是第几周星期几，替代原来两个手填框
    dateHint() {
      if (!this.f.check_date) return '请选择课检日期'
      if (!this.termStart) return '学期起始日未设置，请联系管理员'
      const w = U.weekNo(this.termStart, this.f.check_date)
      if (w < 1) return '该日期不在本学期范围内（起始 ' + this.termStart + '）'
      return '第 ' + w + ' 周 · ' + this.weekdays[U.weekdayNo(this.f.check_date)]
    },
    phoneTotal() { return (Number(this.f.phone_count) || 0) + (Number(this.f.phone_30) || 0) },
    sleepTotal() { return (Number(this.f.sleep_count) || 0) + (Number(this.f.sleep_30) || 0) },
    absentRate() {
      const exp = Number(this.f.expected_count) || 0
      if (!exp) return '—'
      return ((Number(this.f.absent_count) || 0) / exp * 100).toFixed(1) + '%'
    },
  },
  mounted() {
    const p = Store.store.route.params
    this.load(p)
  },
  methods: {
    editId() { return Store.store.route.params.id || '' },
    blank() { return blankForm() },
    back() { this.backTo() },
    backTo() { Store.nav(Store.store.isAdmin ? '/admin/records' : '/my') },
    sumCounts() {
      let exp = Number(this.f.other_expected) || 0
      let act = Number(this.f.other_actual) || 0
      ;(this.f.classes || []).forEach((c) => {
        exp += Number(c.expected) || 0
        act += Number(c.actual) || 0
      })
      this.f.expected_count = exp
      this.f.actual_count = act
    },
    genStudent() {
      this.f.student_comment =
        '1、开课10分钟' + (this.f.phone_count || 0) + '人玩手机，上课30分钟' + (this.f.phone_30 || 0) + '人玩手机；\n' +
        '2、开课10分钟' + (this.f.sleep_count || 0) + '人睡觉，上课30分钟' + (this.f.sleep_30 || 0) + '人睡觉；\n' +
        '3、无其他情况发生。'
    },
    pickTeacherTpl() { this.showTpl = true },
    useTpl(t) {
      this.f.teacher_comment = t
      this.showTpl = false
    },
    async load(p) {
      try {
        if (p.id) {
          const d = await Store.rpc(Store.store.isAdmin ? 'admin_records' : 'my_records')
          const recs = (d && d.records) || []
          this.record = recs.find((r) => String(r.id) === String(p.id))
          if (!this.record) { U.toast('记录不存在', 'bad'); this.backTo(); return }
          const c = await Store.rpc('courses_all')
          this.course = ((c && c.courses) || []).find((x) => x.id === this.record.course_id) || { name: this.record.course_name, grade: this.record.grade }
          const f = this.blank()
          Object.keys(f).forEach((k) => {
            if (this.record[k] !== undefined && this.record[k] !== null) f[k] = this.record[k]
          })
          // 老记录没有 check_date，从周次+星期反推，否则会显示成今天
          if (!this.record.check_date && this.record.week_no && this.termStart) {
            f.check_date = dateFromWeek(this.termStart, this.record.week_no, this.record.weekday)
          }
          if (!Array.isArray(f.classes) || !f.classes.length) f.classes = [{ name: '', actual: 0, expected: 0 }]
          this.f = f
        } else if (p.courseId) {
          const c = await Store.rpc('courses_all')
          this.course = ((c && c.courses) || []).find((x) => String(x.id) === String(p.courseId))
          if (!this.course) { U.toast('课程不存在', 'bad'); Store.nav('/'); return }
          this.f = this.blank()
        } else {
          this.backTo()
        }
      } catch (e) {
        U.toast(U.errText(e), 'bad')
      }
    },
    async save() {
      this.err = ''
      if (!this.f.course_id_placeholder && !this.course) { this.err = '缺少课程'; return }
      if (this.f.period_to < this.f.period_from) { this.err = '结束节不能小于开始节'; return }
      // 周次与星期一律从日期推出，不接受手填 ——
      // 原来手填一个 10，导出的整张表标题就会变成第 10 周
      if (!this.f.check_date) { this.err = '请选择课检日期'; return }
      if (!this.termStart) { this.err = '学期起始日未设置，请联系管理员'; return }
      const wk = U.weekNo(this.termStart, this.f.check_date)
      if (wk < 1) { this.err = '该日期不在本学期范围内（起始 ' + this.termStart + '）'; return }

      this.busy = true
      try {
        const payload = Object.assign({}, this.f)
        payload.week_no = wk
        payload.weekday = U.weekdayNo(this.f.check_date)
        payload.course_id = this.record ? this.record.course_id : this.course.id
        if (this.record) payload.id = this.record.id
        payload.classes = (this.f.classes || []).filter((c) => c.name)
        await Store.rpc('record_save', payload)
        U.toast(this.record ? '已保存修改' : '查课记录已提交')
        this.backTo()
      } catch (e) {
        this.err = U.errText(e)
      } finally {
        this.busy = false
      }
    },
  },
}

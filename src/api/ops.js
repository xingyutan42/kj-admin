// 管理员运维接口：周状态 / 重置修改次数 / 代登录 / 班级绑定 / 三类导出
(function () {
  const call = window.API._call

  window.API.ops = {
    /** 首页一屏状态：本周与下周任务、未提交安排班级、未绑学委、抢课窗口 */
    weekStatus: function () {
      return call('admin_week_status')
    },

    /** 全部班级与当前绑定（检查员 / 学委） */
    classes: function () {
      return call('admin_classes')
    },

    /** 某条检查记录的改动历史（按需请求，默认收起时不调用） */
    history: function (classId, checkDate) {
      return call('morning_history', { p_class_id: classId, p_date: checkDate })
    },

    /** 恢复某条检查记录的修改次数 */
    reviseReset: function (classId, checkDate) {
      return call('admin_revise_reset', { p_class_id: classId, p_check_date: checkDate })
    },

    /** 以成员/学委身份登录，返回 4 小时有效的 token */
    impersonate: function (userId) {
      return call('admin_impersonate', { p_user_id: userId })
    },

    /** 把账号绑定到班级的检查员 / 学委位置（传 null 表示保持原值） */
    bindClass: function (classId, checkerId, leaderId) {
      return call('admin_bind_class', {
        p_class_id: classId, p_checker_id: checkerId, p_leader_id: leaderId,
      })
    },

    /** 抢课窗口与修改次数等全局配置 */
    config: function (payload) {
      return call('admin_config_save', payload)
    },

    /** 早操 / 早自习周报数据（前端排版） */
    morningExport: function (weekStart) {
      return call('morning_export', { p_week_start: weekStart })
    },

    /** 自习结果数据（学委安排 + 抢课人 + 未提交班级） */
    studyExport: function (weekStart) {
      return call('study_export', { p_week_start: weekStart })
    },
  }
})()

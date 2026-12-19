// 早操 / 早自习模块 API
// ------------------------------------------------------------
// 所有方法返回 Promise。失败时由 Store.rpc 抛出 Error（保留 code）。
(function () {
  const call = window.API._call

  window.API.morning = {
    /**
     * 某天的任务 + 班级记录
     * @param {string} date  YYYY-MM-DD
     * @returns {{
     *   date, week_no, kind, start_time, deadline, editable, is_admin,
     *   classes: Array<{class_id, name, kind, sort_no, leader_name, record}>,
     *   reference: null | {date, kind, expected, actual, leave, late, absent}
     * }}
     * 成员只返回自己负责的 1 个班；管理员返回全部 24 条。
     */
    day: function (date) {
      return call('morning_day', { p_date: date })
    },

    /**
     * 保存一条检查记录
     * @param {{
     *   class_id: number, check_date: string,
     *   expected: number, actual: number,
     *   leave?: string[], late?: string[], absent?: string[],
     *   remark?: string
     * }} payload
     * 48 小时校验、权限判断、应到不能为空等规则都在服务端。
     */
    save: function (payload) {
      return call('morning_save', payload)
    },

    /**
     * 一周概览（周视图用）
     * @param {number} weekNo
     * @returns {Array<{date, kind, start_time, editable, record}>}
     */
    week: function (weekNo) {
      return call('morning_week', { p_week_no: weekNo })
    },
  }
})()

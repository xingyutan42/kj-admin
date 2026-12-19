// 成员：抢下周的查课名额
// ------------------------------------------------------------
// 窗口开放、只能抢下周、一人一场次都由数据库函数判定；
// 并发超卖由 slot_picks 的部分唯一索引兜底。
(function () {
  const call = window.API._call

  window.API.pool = {
    /**
     * 抢课池
     * @param {string} [weekStart] 不传则取「下周一」
     * @returns {{week_start, week_no, role, is_target_week,
     *   window: {state, open, start_at, end_at}, items: Array, total_slots, taken_slots, my_picks}}
     */
    get: function (weekStart) {
      return call('grab_pool', { p_week_start: weekStart || null })
    },

    take: function (planId) {
      return call('grab_take', { p_plan_id: planId })
    },

    release: function (planId) {
      return call('grab_release', { p_plan_id: planId })
    },
  }
})()

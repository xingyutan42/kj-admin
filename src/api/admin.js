// 管理端 API
// ------------------------------------------------------------
// 与 morning.js 一样，只做「参数整理 + 调用」，业务判断在数据库函数里。
(function () {
  const call = window.API._call

  window.API.admin = {
    /**
     * 保存一周的任务设置（整周覆盖，upsert）
     * @param {string} weekStart 该周周一 YYYY-MM-DD
     * @param {Array<{date:string, kind:'exercise'|'study'|'none'}>} days
     * @returns {{ok:boolean, saved:number, week_start:string}}
     */
    dayplanSave: function (weekStart, days) {
      return call('admin_dayplan_save', { p_week_start: weekStart, p_days: days })
    },

    /**
     * 读一周的任务设置
     * @param {string} weekStart 该周周一 YYYY-MM-DD
     * @returns {{ok, week_start, week_no, days:[{date, weekday, kind, start_time, note}]}}
     *   kind 为 'unset' 表示那天还没设置过
     */
    dayplanWeek: function (weekStart) {
      return call('admin_dayplan_week', { p_week_start: weekStart })
    },
  }
})()

// 学委：按周提交自习安排
// ------------------------------------------------------------
// 业务判断（只能改本班、不能改过去周次、已有抢占时拒绝整周覆盖）全在数据库函数里。
(function () {
  const call = window.API._call

  window.API.study = {
    /**
     * 读某周安排
     * @param {string} weekStart 该周周一 YYYY-MM-DD
     * @returns {{week_start, week_no, role, my_class_id, my_class_name, can_edit, items: Array}}
     */
    week: function (weekStart) {
      return call('study_plan_week', { p_week_start: weekStart })
    },

    /**
     * 整周覆盖保存
     * @param {string} weekStart
     * @param {number|null} classId 学委可传 null（服务端强制本班）
     * @param {Array<{weekday:number, period_start:number, period_end:number,
     *   room:string, note?:string, expected_count:number}>} items
     *   expected_count 应到人数（1–50），服务端同样强制校验，前端禁用只是体验层
     */
    save: function (weekStart, classId, items) {
      return call('study_plan_save', {
        p_week_start: weekStart, p_class_id: classId, p_items: items,
      })
    },
  }
})()

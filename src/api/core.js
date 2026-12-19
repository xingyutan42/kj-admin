// API 统一入口
// ------------------------------------------------------------
// 约定（见 TODO 1.8）：页面代码不直接调 cloud.database.rpc，
// 一律走 window.API.<模块>.<方法>。
//
// 这一层只做三件事：
//   1. 注入 token        —— 已由 Store.rpc 完成
//   2. 处理「登录已失效」 —— 已由 Store.rpc 完成
//   3. 归一化错误        —— Store.rpc 抛出的 Error 直接上抛，页面 catch 后走 U.errText
//
// 业务判断（权限、48 小时窗口、软校验）一律在数据库函数里，前端不做。
(function () {
  async function call(name, params) {
    // Store.rpc 内部已处理 token 注入与登录失效跳转
    return Store.rpc(name, params)
  }

  window.API = {
    _call: call,
  }
})()

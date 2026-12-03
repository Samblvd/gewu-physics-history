<!-- RDFZ lesson integration -->
# 实际接入方式

保留 shared 模式，使用现有 Vite 多入口前端和 Node 模型服务。根目录三个 HTML 引用 JSX，src 内 HTML 是页面片段，没有可免构建发布的完整成品。

package.json 的 build 执行 Vite 构建和 scripts/package.mjs。前端产物位于 dist/public；服务入口为 dist/server/index.mjs，脚本将官方 rdfz-runtime/server.cjs 复制为入口同目录的 runtime.cjs。发布后服务入口导入 ./runtime.cjs，不依赖源码树或外部运行依赖。SDK 原件由平台提供，不在候选中重写。

健康检查 /api/health 在登录与业务处理前返回就绪响应，不访问业务目录或获取数据锁。Vite 使用 NEXT_PUBLIC_BASE_PATH 配置编译资源基址。

# 导航与请求路径

src/index.jsx 在挂载前把两个开放关卡卡片转成真实链接并移除原 onclick。普通首页无尾斜杠时按课件目录解析，index.html 首页按文件所在目录解析。两个关卡返回同目录的 index.html。教师入口中的 _teacher 及其作用域前缀保持不变。

src/mount.jsx 从实际文档地址推导课件目录，供 api/session 和 api/feedback 使用；不使用 Vite 的公共资源基址定位业务 API。因此教师入口不会因会话请求退回普通入口。公共脚本与样式仍由 Vite 基址加载。

src/game-coulomb.jsx 保留现有页面脚本挂载逻辑，将时代页面插入到 pgTor 的实际父节点，兼容 React 容器。

# 身份与本机记录

三个入口均导入 src/mount.jsx。页面直接读取自己的 api/session，以服务端当前请求的 context.student 确认身份。匿名时展开板块、实验、翻页与导航不等待身份加载。

window.GEWUIdentity.requestLogin() 在当前 frameElement 派发 rdfz:lesson-identity，只供用户主动操作调用。示例：button.addEventListener('click', () => window.GEWUIdentity.requestLogin())。不新增登录按钮，启动、刷新、本机记录和身份通知均不触发登录。

window.GEWUIdentity.getStudent() 返回最近服务端确认身份的副本；await window.GEWUIdentity.confirmIdentity() 可重新确认身份，匿名或失败返回 null。

message 监听在初次会话请求之前安装，同时检查父窗口来源和同源 origin。首次身份快照重新确认会话；相同字段值的重复快照不重置页面。切换学生、班级、分组或退出时清空内存身份、取消旧会话及模型请求，并丢弃旧代次的响应。不刷新 iframe，消息本身不作为业务授权。

已有模型操作通过统一请求拦截器检查身份。匿名主动操作只打开一次宿主登录并停止本次模型请求，保留原离线反馈；确认后由用户再次操作。关闭登录框、身份通知和服务端拒绝响应不再次弹窗。

gewu-progress 继续作为浏览器本机进度，不宣称已按学生隔离或同步到班级。实验报告仍在浏览器生成下载。当前没有服务端学生文件、附件或进度存储，也没有教师界面，不新增这些功能。

未来新增身份业务时，服务端必须逐请求校验 context.student、context.teacher 和所有者权限；身份确认后使用 context.dataScope.dataRoot 隔离存储、附件和缓存，不能信任前端用户 ID 或缓存请求身份。

# 模型调用

src/game-coulomb.js 的解释与检验操作共用 AI.ask，通过 api/feedback 调用 server/index.mjs。服务端要求当前请求具有 context.student 和 dataScope，使用 runtimeServices.chatCompletion，保留原提示词、非流式展示、错误处理和离线反馈。摩擦关继续使用规则反馈。没有供应商直连、模型 Key 表单或供应商回退。

当前请求内的调用示例：const result = await runtimeServices.chatCompletion({ messages: [{ role: 'user', content: '问题' }], maxTokens: 1200, timeoutMs: 15000, signal: request.signal }); 文本读取 result.content。图像消息内容使用 {type:'image',image:{data,mimeType}}。不缓存 runtimeServices，不借用已结束请求执行后台模型任务。

README 中原独立启动及供应商配置描述不代表本次平台接入；本配方依赖官方 SDK 的宿主环境。

# 检查边界

已只读追踪三个前端入口、页面片段、构建脚本、服务导入布局、健康检查、身份监听、模型调用、本机存储和开放关卡往返导航。普通入口及教师入口的导航和 API 路径结论来自源码推演。未执行仓库脚本、安装依赖、构建、启动或浏览器测试。

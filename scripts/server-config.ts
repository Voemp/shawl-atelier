// 两种打包方式共用启动参数说明、默认端口和实例探测协议。
export const APP_NAME = '披肩铺'
export const HOSTNAME = '127.0.0.1'
export const DEFAULT_PORT = 38173
export const PING_PATH = '/__shawl_atelier__/ping'
export const PING_TOKEN = 'shawl-atelier'

export function serverHelp(version: string, withBun: boolean): string {
  return `${APP_NAME} v${version}

用法：
  shawl-atelier [选项]

选项：
  -p, --port <端口>   指定本地服务端口（默认 ${DEFAULT_PORT}；被占用时自动改用空闲端口，0 表示随机端口）
      --no-open       启动后不自动打开浏览器
  -v, --version       显示版本号
  -h, --help          显示本帮助

程序自带${withBun ? ' Bun 运行时与' : ''}全部前端资源，不需要安装 Node.js、Bun 或任何 npm 包。`
}

import { render } from '@solidjs/web'
import '@fontsource-variable/noto-sans-sc/index.css'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import '@fontsource/zcool-xiaowei/400.css'

import './styles.css'
import App from './App'

const root = document.getElementById('root')
if (!root) throw new Error('找不到 #root 挂载节点')

render(() => <App />, root)

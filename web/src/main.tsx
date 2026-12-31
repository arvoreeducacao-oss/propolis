import { createRoot } from 'react-dom/client'
import { App } from './app.js'
import { feelTouches } from './phone/touch.js'
import '@fontsource-variable/figtree'
import '@fontsource-variable/jetbrains-mono'
import './cera/cores.css'
import './cera/tema.css'
import './styles.css'
import './phone.css'
import './phone/glass-bar.css'

feelTouches()

const root = document.getElementById('root')
if (root) createRoot(root).render(<App />)

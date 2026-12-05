// Windows only: loads the Win32 functions through koffi, reads the foreground window and lists windows.
import { foreground, win32Error, windowList } from '../src/win32'

const sample = foreground()
const err = win32Error()
const wins = err ? [] : windowList()
console.log('foreground:', JSON.stringify(sample), 'error:', err)
console.log('windows:', wins.length, 'visible:', JSON.stringify(wins.filter((w) => w.visible).map((w) => `${w.app} "${w.title}"`).slice(0, 15)))
if (err) process.exit(1)

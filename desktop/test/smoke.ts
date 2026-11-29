// Windows only: loads the Win32 functions through koffi and reads the foreground window once.
import { foreground, win32Error } from '../src/win32'

const sample = foreground()
const err = win32Error()
console.log('foreground:', JSON.stringify(sample), 'error:', err)
if (err) process.exit(1)

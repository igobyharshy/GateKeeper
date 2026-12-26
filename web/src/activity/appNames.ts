// App names seen this session (from tracked time and the app lists), by app id in lower case, so a
// rule that holds only an id (com.reddit.frontpage, code.exe) can show the app's name.
export const seenNames = new Map<string, string>()

export function rememberName(app: string | null | undefined, name: string | null | undefined) {
  if (app && name && name !== app) seenNames.set(app.toLowerCase(), name)
}

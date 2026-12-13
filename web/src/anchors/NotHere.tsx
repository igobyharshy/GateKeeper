// Outside the Android app (a browser, the Windows app, an older Android app) there is no plan or
// journal to show: they live on the phone. The page says so instead of showing controls that save nowhere.
import { TopBar } from '../ui/kit'

export function NotHere({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <>
      <TopBar title={title} back={onBack} />
      <div className="set-page an-page">
        <p className="an-intro">Set this up in the Gatekeeper app on your Android phone. It stays on that phone.</p>
      </div>
    </>
  )
}

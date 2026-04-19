import { useAppStore } from '@/stores/appStore'
import { SplashScreen } from '@/components/pages/SplashScreen'
import { SetupPage } from '@/components/pages/SetupPage'
import { ChatPage } from '@/components/pages/ChatPage'

function App() {
  const screen = useAppStore((s) => s.screen)

  switch (screen) {
    case 'splash':
      return <SplashScreen />
    case 'setup':
      return <SetupPage />
    case 'chat':
      return <ChatPage />
    default:
      return <SplashScreen />
  }
}

export default App

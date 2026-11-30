import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { BrandLogo } from './components/Logo'
import { Toast } from './components/Toast'
import { useApp } from './lib/store'
import { Auth } from './pages/Auth'
import { CreatePlan } from './pages/CreatePlan'
import { Crewder } from './pages/Crewder'
import { Discover } from './pages/Discover'
import { MyPlans } from './pages/MyPlans'
import { Messages } from './pages/Messages'
import { PlanDetail } from './pages/PlanDetail'
import { Profile } from './pages/Profile'
import { Rankings } from './pages/Rankings'
import { UserProfile } from './pages/UserProfile'

function Splash() {
  return (
    <div className="app-bg grid min-h-dvh place-items-center">
      <div className="flex flex-col items-center gap-4">
        <BrandLogo className="h-12 w-12 animate-breathe" />
        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-muted">
          Friender
        </p>
      </div>
    </div>
  )
}

function AuthScreen() {
  return (
    <>
      <Auth />
      <Toast />
    </>
  )
}

export default function App() {
  const { status } = useApp()

  if (status === 'loading') return <Splash />
  if (status === 'guest') return <AuthScreen />

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Discover />} />
        <Route path="plans" element={<MyPlans />} />
        <Route path="messages" element={<Messages />} />
        <Route path="messages/:conversationId" element={<Messages />} />
        <Route path="crewder" element={<Crewder />} />
        <Route path="crewder/:crewderId" element={<Crewder />} />
        <Route path="rankings" element={<Rankings />} />
        <Route path="profile" element={<Profile />} />
        <Route path="create" element={<CreatePlan />} />
        <Route path="plan/:id" element={<PlanDetail />} />
        <Route path="user/:id" element={<UserProfile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

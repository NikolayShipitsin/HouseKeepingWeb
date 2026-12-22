import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router'
import type { Role } from './api/types.ts'
import { ChecklistScreen, FinishScreen, UnitScreen } from './maid/TaskScreens.tsx'
import { TaskList } from './maid/TaskList.tsx'
import { Places } from './places/Places.tsx'
import { Login } from './session/Login.tsx'
import { Register } from './session/Register.tsx'
import { useSession } from './session/session.ts'
import { Loading } from './ui/ui.tsx'

const AdminArea = lazy(() => import('./admin/AdminArea.tsx'))

const Guests = () => (useSession() ? <Navigate to="/" replace /> : <Outlet />)
const SignedIn = () => (useSession() ? <Outlet /> : <Navigate to="/login" replace />)

/** Экраны роли открываются только после выбора места работы */
function Workplace({ role }: { role: Role }) {
  const session = useSession()
  if (!session?.chosen || !session.companyId) return <Navigate to="/places" replace />
  if (session.role !== role) return <Navigate to={session.role === 'ADMIN' ? '/admin' : '/'} replace />
  return <Outlet />
}

export function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Guests />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
        <Route element={<SignedIn />}>
          <Route path="/places" element={<Places />} />
          <Route element={<Workplace role="MAID" />}>
            <Route path="/" element={<TaskList />} />
            <Route path="/tasks/:taskId" element={<UnitScreen />} />
            <Route path="/tasks/:taskId/checklist" element={<ChecklistScreen />} />
            <Route path="/tasks/:taskId/finish" element={<FinishScreen />} />
          </Route>
          <Route element={<Workplace role="ADMIN" />}>
            <Route path="/admin/*" element={<AdminArea />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

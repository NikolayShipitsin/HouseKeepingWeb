import { Link, Navigate, NavLink, Outlet, Route, Routes } from 'react-router'
import { PlaceMenu } from '../places/PlaceMenu.tsx'
import { logout, useActiveSession, useMe } from '../session/account.ts'
import { Icon, initials, LanguageSwitch } from '../ui/ui.tsx'
import './admin.css'
import { Checklists } from './Checklists.tsx'
import { Hotels } from './Hotels.tsx'
import { fullName } from './parts.tsx'
import { Staff } from './Staff.tsx'
import { TaskScreen } from './TaskScreen.tsx'
import { useText } from './text/text.ts'
import { Today } from './Today.tsx'
import { NewUnit, UnitScreen } from './UnitScreen.tsx'
import { Units } from './Units.tsx'

/** Админка отеля. Загружается отдельно, чтобы горничная не скачивала лишнее */
export default function AdminArea() {
  const { companyId } = useActiveSession()
  return (
    <Routes>
      {/* При смене отеля экраны открываются заново: черновики прежнего отеля не должны сохраниться в новый */}
      <Route element={<Layout key={companyId} />}>
        <Route index element={<Today />} />
        <Route path="tasks/:taskId" element={<TaskScreen />} />
        <Route path="units" element={<Units />} />
        <Route path="units/new" element={<NewUnit />} />
        <Route path="units/:unitId" element={<UnitScreen />} />
        <Route path="checklists/:checklistId?" element={<Checklists />} />
        <Route path="staff" element={<Staff />} />
        <Route path="hotels" element={<Hotels />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  )
}

function Layout() {
  const { a, t } = useText()
  const { data: me } = useMe()
  const name = me ? fullName(me) : ''
  return (
    <div className="desk">
      <aside className="sidebar">
        <PlaceMenu footer={(close) => <Link to="/admin/hotels" className="text-button" onClick={close}>{a.allHotels}</Link>} />
        <nav aria-label={a.sections}>
          <NavLink to="/admin" end><Icon name="today" />{a.today}</NavLink>
          <NavLink to="/admin/units"><Icon name="units" />{a.units}</NavLink>
          <NavLink to="/admin/checklists"><Icon name="checklists" />{a.checklists}</NavLink>
          <NavLink to="/admin/staff"><Icon name="staff" />{a.staff}</NavLink>
        </nav>
        <div className="sidebar-foot">
          <div className="row">
            <span className="avatar" aria-hidden="true">{initials(name)}</span>
            <span className="grow">{name}</span>
          </div>
          <div className="row between">
            <LanguageSwitch />
            <button type="button" className="text-button" onClick={() => void logout()}>{t.logout}</button>
          </div>
        </div>
      </aside>
      <main><Outlet /></main>
    </div>
  )
}

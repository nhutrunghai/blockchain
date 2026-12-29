import { Activity, Boxes, ClipboardList, LogIn, LogOut, Menu, ScanLine, X } from 'lucide-react';
import { Link, NavLink, Outlet, useMatch } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../auth';
const logoImage = '/trace-assets/logo.webp';

const linkClass = ({ isActive }: { isActive: boolean }) => `nav-link ${isActive ? 'nav-link-active' : ''}`;

export default function Layout() {
  const { user, logout } = useAuth();
  const trace = useMatch('/trace/*');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMobileMenu = () => setMobileMenuOpen(false);

  return <div className={`min-h-screen bg-[#f8fafc] text-[#172033] ${trace ? 'public-trace' : ''}`}>
    <header className="trace-site-header border-b border-slate-200 bg-white">
      <div className="trace-site-header-inner mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 lg:px-6">
        <Link to="/trace" className="trace-brand flex shrink-0 items-center gap-2.5 text-[#167743]"><img src={logoImage} alt="AgriTrace" /><span>AgriTrace<small>HỆ THỐNG TRUY XUẤT NGUỒN GỐC NÔNG SẢN BLOCKCHAIN</small></span></Link>
        <nav aria-label="Điều hướng chính" className="trace-site-nav trace-desktop-nav min-w-0 items-center">
          <NavLink className={linkClass} to="/trace"><ScanLine size={14} aria-hidden="true" /> Truy xuất</NavLink>
          <NavLink className={linkClass} to="/dashboard"><Activity size={14} aria-hidden="true" /> Dashboard</NavLink>
          {user?.role === 'ADMIN' && <>
            <NavLink className={linkClass} to="/explorer"><Boxes size={14} aria-hidden="true" /> Blockchain Explorer</NavLink>
            <NavLink className={linkClass} to="/audit-logs"><ClipboardList size={14} aria-hidden="true" /> Audit Log</NavLink>
          </>}
        </nav>
        <div className="trace-user-area flex shrink-0 items-center gap-2">
          {user ? <>
            <span className="avatar">{user.username.slice(0, 1).toUpperCase()}</span>
            <span className="hidden max-w-28 truncate text-xs font-semibold sm:inline">{user.username}</span>
            <span className="hidden rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800 sm:inline">{user.role === 'ADMIN' ? 'Admin' : user.role}</span>
            {user.walletAddress && <span title={user.walletAddress} className="hidden max-w-36 truncate rounded-full bg-blue-50 px-2 py-1 font-mono text-[10px] text-blue-800 lg:inline">{user.walletAddress.slice(0, 8)}...{user.walletAddress.slice(-6)}</span>}
            <button onClick={logout} className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold hover:bg-slate-50"><LogOut size={14} /> Đăng xuất</button>
          </> : <Link to="/login" className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold hover:border-emerald-700"><LogIn size={14} /> Đăng nhập</Link>}
        </div>
        <button
          type="button"
          className="trace-mobile-menu-button h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((open) => !open)}
        >
          {mobileMenuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
      </div>
      {mobileMenuOpen && <nav aria-label="Điều hướng di động" className="trace-mobile-nav border-t border-slate-100 bg-white px-4 py-2">
        <NavLink onClick={closeMobileMenu} className={linkClass} to="/trace"><ScanLine size={16} aria-hidden="true" /> Truy xuất</NavLink>
        <NavLink onClick={closeMobileMenu} className={linkClass} to="/dashboard"><Activity size={16} aria-hidden="true" /> Dashboard</NavLink>
        {user?.role === 'ADMIN' && <>
          <NavLink onClick={closeMobileMenu} className={linkClass} to="/explorer"><Boxes size={16} aria-hidden="true" /> Blockchain Explorer</NavLink>
          <NavLink onClick={closeMobileMenu} className={linkClass} to="/audit-logs"><ClipboardList size={16} aria-hidden="true" /> Audit Log</NavLink>
        </>}
      </nav>}
      <div className="trace-status-bar border-t border-slate-100 bg-slate-50">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-4 py-2 text-xs text-slate-600 lg:px-7">
          <span>Blockchain · Hardhat Local</span>
        </div>
      </div>
    </header>
    <main className={trace ? undefined : 'mx-auto max-w-[1440px] px-4 py-5 lg:px-7'}><Outlet /></main>
    <footer className="mx-auto max-w-[1440px] border-t border-slate-200 py-4 text-center text-[11px] text-slate-500">AgriTrace · Hệ thống truy xuất nguồn gốc nông sản Blockchain · React/Vite · Node.js · Solidity Hardhat · © 2026</footer>
  </div>;
}

function LeafMark() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 20V10m0 0c0-4 3-7 8-7 0 5-3 8-8 8m0-1C8 6 5 4 1 5c1 5 4 7 8 7" /><path d="M6 20h12" /></svg>;
}

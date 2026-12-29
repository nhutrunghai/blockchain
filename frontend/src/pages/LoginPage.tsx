import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';

const demoAccounts = [
  { username: 'admin', password: 'Admin@123', role: 'Quản trị viên' },
  { username: 'farmer', password: 'Farmer@123', role: 'Nông dân' },
  { username: 'packager', password: 'Packager@123', role: 'Đóng gói' },
  { username: 'logistics', password: 'Logistics@123', role: 'Phân phối' },
];

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const selectDemoAccount = (account: (typeof demoAccounts)[number]) => {
    setUsername(account.username);
    setPassword(account.password);
    setError('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      const result = await api.login(username, password);
      login(result.token, result.user);
      navigate('/dashboard');
    } catch (reason) {
      setError((reason as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border bg-white p-8 shadow-sm">
      <h1 className="text-2xl font-bold text-navy">Đăng nhập hệ thống</h1>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        Đăng nhập để quản lý lô hàng và xác thực dữ liệu Blockchain.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium text-slate-700">
          Tên đăng nhập
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Nhập tên đăng nhập"
            autoComplete="username"
            className="field mt-1"
            required
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Mật khẩu
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Nhập mật khẩu"
            autoComplete="current-password"
            className="field mt-1"
            required
          />
        </label>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <button type="submit" className="w-full rounded-lg bg-navy px-4 py-3 font-semibold text-white">
          Đăng nhập
        </button>
      </form>

      <section className="mt-6 border-t border-slate-200 pt-5" aria-labelledby="demo-account-title">
        <div className="mb-3">
          <h2 id="demo-account-title" className="text-sm font-bold text-slate-900">Tài khoản demo</h2>
          <p className="mt-1 text-xs text-slate-500">Bấm vào tài khoản để điền tự động tên đăng nhập và mật khẩu.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {demoAccounts.map((account) => (
            <button
              key={account.username}
              type="button"
              onClick={() => selectDemoAccount(account)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-left transition hover:border-emerald-500 hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              <span className="block text-sm font-semibold text-slate-900">{account.role}</span>
              <span className="mt-1 block font-mono text-xs text-slate-500">{account.username}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

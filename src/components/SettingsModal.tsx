import { useEffect, useRef, useState } from 'react';
import { X, Download, Upload, FileSpreadsheet, Sun, Moon, Monitor, LogIn, LogOut, UserPlus } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import type { WbsData } from '../types/wbs';
import { downloadCsv, downloadJson, readJson } from '../utils/jsonIo';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseClient';

type Props = { data: WbsData; onClose: () => void; onImport: (d: WbsData) => void; onMerge: (d: WbsData) => void; onProject: (p: Partial<WbsData['project']>) => void };

function withTimeout<T>(request: Promise<T>, milliseconds: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), milliseconds);
    request.then(value => { window.clearTimeout(timer); resolve(value); }, error => { window.clearTimeout(timer); reject(error); });
  });
}

export function SettingsModal({ data, onClose, onImport, onMerge, onProject }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('wbs-theme') ?? 'system'; } catch { return 'system'; } });
  const file = useRef<HTMLInputElement>(null);
  const [holiday, setHoliday] = useState('');
  const [error, setError] = useState('');
  const configured = isSupabaseConfigured();
  const client = getSupabaseClient();

  useEffect(() => {
    if (!client) return;
    void client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, [client]);

  const authenticate = async () => {
    if (!client) return;
    setError(''); setAuthMessage('');
    if (!email.trim() || !password) { setError('メールアドレスとパスワードを入力してください。'); return; }
    setAuthBusy(true);
    try {
      const authRequest = authMode === 'login'
        ? client.auth.signInWithPassword({ email: email.trim(), password })
        : client.auth.signUp({ email: email.trim(), password });
      const result = await withTimeout(authRequest, 15000, '認証サーバーから15秒以内に応答がありません。通信状態とSupabase URLを確認してください。');
      if (result.error) throw result.error;
      if (authMode === 'login') setAuthMessage('ログインしました。データ同期を開始します。');
      else if ('session' in result.data && result.data.session) setAuthMessage('アカウントを作成し、ログインしました。データ同期を開始します。');
      else setAuthMessage('確認メールを送信しました。メール内のリンクで認証してからログインしてください。');
      setPassword('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '認証に失敗しました。');
    } finally { setAuthBusy(false); }
  };

  const signOut = async () => {
    if (!client) return;
    setAuthBusy(true); setError('');
    try {
      const result = await withTimeout(client.auth.signOut({ scope: 'local' }), 15000, 'ログアウト処理が15秒以内に完了しませんでした。ページを再読み込みしてください。');
      if (result.error) throw result.error;
      setAuthMessage('ログアウトしました。データはこの端末に残っています。');
    }
    catch (e) { setError(e instanceof Error ? e.message : 'ログアウトに失敗しました。'); }
    finally { setAuthBusy(false); }
  };

  const setThemeMode = (value: string) => {
    setTheme(value);
    try { localStorage.setItem('wbs-theme', value); } catch { setError('テーマ設定を保存できませんでした。'); }
    document.documentElement.classList.toggle('dark', value === 'dark' || (value === 'system' && matchMedia('(prefers-color-scheme: dark)').matches));
  };

  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <header><h2 id="settings-title">設定・入出力</h2><button className="icon-btn" onClick={onClose} aria-label="閉じる"><X /></button></header>

      <h3>Supabaseアカウント</h3>
      {!configured ? <div className="hint">Supabase接続情報がビルド環境に設定されていません。管理者が .env.local または GitHub Secrets に VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY を設定して再ビルドしてください。</div> : session ? <div className="auth-panel">
        <p>ログイン中：<strong>{session.user.email}</strong></p>
        <p className="hint">このアカウントのプロジェクトを、ログインした端末間で同期します。</p>
        <button className="secondary full" onClick={() => void signOut()} disabled={authBusy}><LogOut size={16} /> ログアウト</button>
      </div> : <div className="auth-panel">
        <div className="theme-row">
          <button className={authMode === 'login' ? 'selected' : ''} onClick={() => { setAuthMode('login'); setError(''); setAuthMessage(''); }}><LogIn size={16} /> ログイン</button>
          <button className={authMode === 'signup' ? 'selected' : ''} onClick={() => { setAuthMode('signup'); setError(''); setAuthMessage(''); }}><UserPlus size={16} /> 新規登録</button>
        </div>
        <label>メールアドレス<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="email" /></label>
        <label>パスワード<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="パスワード" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} /></label>
        <button className="primary full" onClick={() => void authenticate()} disabled={authBusy}>{authBusy ? '処理中…' : authMode === 'login' ? 'ログインして同期' : 'アカウントを作成'}</button>
        <p className="hint">新規登録時にメール確認が有効な場合は、届いた確認メールのリンクを開いてください。</p>
      </div>}
      {authMessage && <p className="success-text" role="status">{authMessage}</p>}
      {error && <p className="error-text" role="alert">{error}</p>}

      <h3>表示テーマ</h3>
      <div className="theme-row">{[['light', 'ライト', Sun], ['dark', 'ダーク', Moon], ['system', 'システム', Monitor]].map(([value, label, Icon]) => { const I = Icon as typeof Sun; return <button key={String(value)} className={theme === value ? 'selected' : ''} onClick={() => setThemeMode(String(value))}><I size={16} />{String(label)}</button>; })}</div>

      <h3>休日設定</h3>
      <div className="holiday-row"><input type="date" value={holiday} onChange={e => setHoliday(e.target.value)} /><button className="secondary" onClick={() => { if (holiday && !data.project.holidays.includes(holiday)) { onProject({ holidays: [...data.project.holidays, holiday].sort() }); setHoliday(''); } }}>休日を追加</button></div>
      <div className="holiday-list">{data.project.holidays.map(h => <button key={h} onClick={() => onProject({ holidays: data.project.holidays.filter(x => x !== h) })}>{h} ×</button>)}</div>

      <h3>データ入出力</h3>
      <div className="io-grid">
        <button className="secondary" onClick={() => downloadJson(data)}><Download /> JSONバックアップ</button>
        <button className="secondary" onClick={() => file.current?.click()}><Upload /> JSONインポート</button>
        <button className="secondary" onClick={() => downloadCsv(data.tasks)}><FileSpreadsheet /> CSVエクスポート</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={async e => { const selected = e.target.files?.[0]; if (!selected) return; try { const imported = await readJson(selected); if (confirm('現在のデータを全置換しますか？\nキャンセルを選ぶとID照合マージを実行します。')) onImport(imported); else onMerge(imported); } catch (e) { alert(e instanceof Error ? e.message : 'JSONを読み込めません'); } e.target.value = ''; }} />
      </div>
      <p className="hint">JSONインポート時は、OKで全置換、キャンセルでID照合マージします。</p>
      <p className="hint">共有コード：<strong>{data.project.shareCode}</strong></p>
    </section>
  </div>;
}

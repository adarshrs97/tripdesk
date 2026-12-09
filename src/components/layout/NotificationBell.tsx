import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, RefreshCw, X } from 'lucide-react';
import { ViewId } from '../../types';
import { AppNotification, NotificationService } from '../../services/notificationService';
import { useAuth } from '../../context/AuthContext';

interface Props {
  onNavigate: (view: ViewId) => void;
}

const TONE: Record<AppNotification['tone'], string> = {
  red: 'bg-red-100 text-red-800 border-red-300',
  amber: 'bg-amber-100 text-amber-900 border-amber-300',
  blue: 'bg-blue-100 text-blue-900 border-blue-300',
  green: 'bg-emerald-100 text-emerald-900 border-emerald-300',
};

const REFRESH_MS = 5 * 60 * 1000;

export const NotificationBell: React.FC<Props> = ({ onNavigate }) => {
  const { currentUser } = useAuth();
  const userKey = currentUser?.id || 'anon';
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [read, setRead] = useState<Set<string>>(() => NotificationService.readIds(userKey));
  const [loading, setLoading] = useState(false);
  const [showRead, setShowRead] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await NotificationService.getNotifications());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setRead(NotificationService.readIds(userKey));
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [userKey, load]);

  // Close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!panelRef.current?.contains(e.target as Node) && !buttonRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const markRead = (ids: string[]) => {
    const next = new Set(read);
    ids.forEach((id) => next.add(id));
    setRead(next);
    NotificationService.saveReadIds(userKey, next);
  };

  const unread = items.filter((i) => !read.has(i.id));
  const visible = showRead ? items : unread;
  const hasUrgent = unread.some((i) => i.tone === 'red');

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={() => {
          setOpen(!open);
          if (!open) load();
        }}
        className="p-2 text-ink-soft hover:text-ink hover:bg-paper rounded-lg transition-colors relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
        aria-label={unread.length ? `Notifications, ${unread.length} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unread.length > 0 && (
          <span
            className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold leading-[18px] text-white text-center ring-2 ring-white ${
              hasUrgent ? 'bg-red-700' : 'bg-amber-700'
            }`}
          >
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-[min(92vw,400px)] bg-white border border-gray-300 rounded-xl shadow-2xl z-50 text-xs"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
            <div>
              <div className="font-bold text-sm text-gray-900">Notifications</div>
              <div className="text-gray-700">{unread.length} unread · {items.length} active</div>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={load} className="p-1.5 rounded hover:bg-gray-100 text-gray-700" aria-label="Refresh notifications" title="Refresh">
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                onClick={() => markRead(items.map((i) => i.id))}
                disabled={unread.length === 0}
                className="p-1.5 rounded hover:bg-gray-100 text-gray-700 disabled:opacity-40"
                aria-label="Mark all as read"
                title="Mark all as read"
              >
                <CheckCheck className="w-4 h-4" />
              </button>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded hover:bg-gray-100 text-gray-700" aria-label="Close notifications">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <ul className="max-h-[60vh] overflow-y-auto divide-y divide-gray-200">
            {loading && items.length === 0 && <li className="px-4 py-6 text-center text-gray-700">Checking…</li>}
            {!loading && visible.length === 0 && (
              <li className="px-4 py-6 text-center text-gray-700">{items.length === 0 ? 'Nothing needs attention.' : "You're all caught up."}</li>
            )}
            {visible.map((n) => (
              <li key={n.id} className={`px-4 py-3 ${read.has(n.id) ? 'bg-gray-50' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-gray-900 flex items-center gap-1.5">
                    {!read.has(n.id) && <span className="w-2 h-2 rounded-full bg-brand shrink-0" aria-hidden="true" />}
                    {n.title}
                  </div>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border whitespace-nowrap ${TONE[n.tone]}`}>{n.tag}</span>
                </div>
                <p className="text-gray-800 mt-1">{n.text}</p>
                <div className="flex items-center gap-3 mt-2">
                  <button
                    onClick={() => {
                      markRead([n.id]);
                      setOpen(false);
                      onNavigate(n.view);
                    }}
                    className="font-semibold text-brand hover:underline"
                  >
                    {n.action} &rarr;
                  </button>
                  {!read.has(n.id) && (
                    <button onClick={() => markRead([n.id])} className="text-gray-700 hover:underline">
                      Mark read
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {items.length > unread.length && (
            <div className="px-4 py-2 border-t border-gray-200 text-right">
              <button onClick={() => setShowRead(!showRead)} className="text-gray-800 font-semibold hover:underline">
                {showRead ? 'Hide read' : `Show read (${items.length - unread.length})`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

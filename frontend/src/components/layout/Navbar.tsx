import { useState } from 'react';
import {
  Bell,
  ChevronDown,
  Menu,
  Search,
  X,
} from 'lucide-react';
import type { NotificationItem } from '../../types/cricket';

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onSelectNotification: (notification: NotificationItem) => void;
  followedCount: number;
  onToggleMobileMenu: () => void;
  onGoHome: () => void;
}

export function Navbar({
  searchQuery,
  onSearchChange,
  notifications,
  onMarkAllRead,
  onSelectNotification,
  followedCount,
  onToggleMobileMenu,
  onGoHome,
}: NavbarProps) {
  const [openPanel, setOpenPanel] = useState<'notifications' | 'profile' | null>(null);

  const unreadCount = notifications.filter((item) => item.unread).length;

  const togglePanel = (panel: 'notifications' | 'profile') => {
    setOpenPanel((current) => (current === panel ? null : panel));
  };

  return (
    <header className="navbar">
      <div className="navbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onToggleMobileMenu}
          aria-label="Toggle navigation menu"
        >
          <Menu size={19} />
        </button>

        <button
          type="button"
          className="brand-button"
          onClick={() => {
            setOpenPanel(null);
            onGoHome();
          }}
        >
          <span className="brand-mark" aria-hidden="true">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
              <path
                d="M7 5V19M12 4V19M17 5V19M6 5H18"
                stroke="#04101A"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <circle cx="18.5" cy="17.5" r="2.6" fill="#04101A" />
            </svg>
          </span>
          <span className="brand-text">
            <span className="brand-name">MATCHMATE</span>
            <span className="brand-sub">Cricket Intelligence</span>
          </span>
        </button>
      </div>

      <div className="navbar-search-wrap">
        <Search size={16} className="navbar-search-icon" aria-hidden="true" />
        <input
          type="search"
          className="navbar-search-input"
          placeholder="Search teams, series, venues, or formats..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label="Search matches and teams"
        />
        {searchQuery && (
          <button
            type="button"
            className="navbar-search-clear"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div className="navbar-actions">
        <button
          type="button"
          className={`nav-icon-btn ${openPanel === 'notifications' ? 'active' : ''}`}
          onClick={() => togglePanel('notifications')}
          aria-label="Notifications"
          aria-expanded={openPanel === 'notifications'}
        >
          <Bell size={18} />
          {unreadCount > 0 && <span className="notif-badge" aria-hidden="true" />}
        </button>

        <button
          type="button"
          className={`profile-btn ${openPanel === 'profile' ? 'active' : ''}`}
          onClick={() => togglePanel('profile')}
          aria-label="User profile"
          aria-expanded={openPanel === 'profile'}
        >
          <span className="profile-avatar">AR</span>
          <span className="profile-meta">
            <span className="profile-name">Aarav Rao</span>
            <span className="profile-tier">Companion Pro</span>
          </span>
          <ChevronDown size={14} color="#94a3b8" />
        </button>

        {openPanel === 'notifications' && (
          <div className="nav-popover" role="dialog" aria-label="Match notifications">
            <div className="popover-header">
              <span className="popover-title">Match Alerts ({unreadCount} new)</span>
              <button
                type="button"
                className="popover-action"
                onClick={onMarkAllRead}
              >
                Mark all read
              </button>
            </div>
            <div className="notif-list">
              {notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`notif-item ${item.unread ? 'unread' : ''}`}
                  onClick={() => {
                    onSelectNotification(item);
                    setOpenPanel(null);
                  }}
                >
                  <div className="notif-item-top">
                    <span className="notif-item-title">{item.title}</span>
                    <span className="notif-item-time">{item.timestamp}</span>
                  </div>
                  <p className="notif-item-detail">{item.detail}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {openPanel === 'profile' && (
          <div
            className="nav-popover profile-popover"
            role="dialog"
            aria-label="Profile overview"
          >
            <div className="profile-summary">
              <span className="popover-title">Aarav Rao</span>
              <span className="profile-summary-sub">Phase 1 · Local Workspace</span>
            </div>
            <div className="profile-stat-row">
              <span>Followed teams</span>
              <span className="profile-stat-val tabular-nums">{followedCount}</span>
            </div>
            <div className="profile-stat-row">
              <span>Preferred formats</span>
              <span className="profile-stat-val">Test · T20I · ODI</span>
            </div>
            <div className="profile-stat-row">
              <span>Data feed</span>
              <span className="profile-stat-val">Mock Analytics</span>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

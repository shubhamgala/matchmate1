import {
  Heart,
  Home,
  Radar,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { NavSectionId } from '../../types/cricket';

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  liveCount: number;
  followedCount: number;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

interface NavItemConfig {
  id: NavSectionId;
  label: string;
  icon: typeof Home;
  badgeType?: 'live' | 'count' | 'preview';
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'live', label: 'Live Matches', icon: Radio, badgeType: 'live' },
  { id: 'following', label: 'Following', icon: Heart, badgeType: 'count' },
  { id: 'worth-it', label: 'Worth-It Radar', icon: Radar },
  { id: 'rewind', label: 'Match Rewind', icon: RotateCcw },
  { id: 'assistant', label: 'AI Assistant', icon: Sparkles, badgeType: 'preview' },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  liveCount,
  followedCount,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (id: NavSectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  return (
    <>
      <div
        className={`sidebar-overlay ${isOpenMobile ? 'open' : ''}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside className={`sidebar ${isOpenMobile ? 'open' : ''}`} aria-label="Primary navigation">
        <div>
          <div className="sidebar-group-label">Navigation</div>
          <nav className="sidebar-nav">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-link ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <span className="sidebar-link-main">
                    <Icon size={17} className="sidebar-link-icon" />
                    <span>{item.label}</span>
                  </span>

                  {item.badgeType === 'live' && (
                    <span className="sidebar-pill live tabular-nums">{liveCount}</span>
                  )}
                  {item.badgeType === 'count' && (
                    <span className="sidebar-pill tabular-nums">{followedCount}</span>
                  )}
                  {item.badgeType === 'preview' && (
                    <span className="sidebar-pill preview">Beta</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-footer-card">
          <div className="sidebar-footer-title">
            <ShieldCheck size={15} color="#10b981" />
            <span>Phase 1 · Dashboard</span>
          </div>
          <p className="sidebar-footer-desc">
            Powered by curated cricket fixtures. Live telemetry, 3D pitch rewind, and AI chat arrive in upcoming phases.
          </p>
        </div>
      </aside>
    </>
  );
}

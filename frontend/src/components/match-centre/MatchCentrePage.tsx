import { useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  Compass,
  LayoutDashboard,
  MessageSquareText,
  PlayCircle,
  Radio,
  Swords,
  Users,
} from 'lucide-react';
import type {
  Match,
  MatchCentreData,
  MatchCentreTabId,
  Team,
} from '../../types/cricket';
import { CommentaryTab } from './CommentaryTab';
import { HeadToHeadTab } from './HeadToHeadTab';
import { MatchCentreHeader } from './MatchCentreHeader';
import { OverviewTab } from './OverviewTab';
import { PlayingXiTab } from './PlayingXiTab';
import { ScorecardTab } from './ScorecardTab';
import { ShotMapTab } from './ShotMapTab';
import { StatisticsTab } from './StatisticsTab';
import { CricketPlaybackTheatre } from '../playback/CricketPlaybackTheatre';
import { Live3DMatchViewContent } from '../playback/Live3DMatchView';
import { useLiveDeliveryPlayback } from '../../hooks/useLiveDeliveryPlayback';

interface MatchCentrePageProps {
  match: Match;
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
  followedTeamIds: string[];
  onToggleFollow: (teamId: string) => void;
  onBack: () => void;
}

const MATCH_TABS: {
  id: MatchCentreTabId;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { id: 'commentary', label: 'Commentary', icon: MessageSquareText },
  { id: 'shot-map', label: 'Shot Map', icon: Compass },
  { id: 'live-3d', label: 'Live 3D', icon: Radio },
  { id: 'replay-3d', label: '3D Replay', icon: PlayCircle },
  { id: 'statistics', label: 'Statistics', icon: BarChart3 },
  { id: 'head-to-head', label: 'Head to Head', icon: Swords },
  { id: 'playing-xi', label: 'Playing XI', icon: Users },
];

export function MatchCentrePage({
  match,
  centreData,
  teamsById,
  followedTeamIds,
  onToggleFollow,
  onBack,
}: MatchCentrePageProps) {
  const [activeTab, setActiveTab] = useState<MatchCentreTabId>('overview');
  const livePlaybackState = useLiveDeliveryPlayback({
    match,
    centreData,
    teamsById,
    isActiveTab: activeTab === 'live-3d',
  });

  return (
    <div className="mc-page">
      <MatchCentreHeader
        match={match}
        centreData={centreData}
        teamsById={teamsById}
        followedTeamIds={followedTeamIds}
        onToggleFollow={onToggleFollow}
        onBack={onBack}
      />

      <nav className="mc-tabs-bar" aria-label="Match Centre sections">
        {MATCH_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`mc-tab-btn ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {activeTab === 'overview' && (
        <OverviewTab
          match={match}
          centreData={centreData}
          teamsById={teamsById}
          onSelectTab={setActiveTab}
        />
      )}

      {activeTab === 'scorecard' && (
        <ScorecardTab centreData={centreData} teamsById={teamsById} />
      )}

      {activeTab === 'commentary' && (
        <CommentaryTab centreData={centreData} teamsById={teamsById} />
      )}

      {activeTab === 'shot-map' && (
        <ShotMapTab centreData={centreData} teamsById={teamsById} />
      )}

      {activeTab === 'live-3d' && (
        <Live3DMatchViewContent
          match={match}
          teamsById={teamsById}
          liveState={livePlaybackState}
          isActiveTab={activeTab === 'live-3d'}
          onOpenReplay={() => setActiveTab('replay-3d')}
        />
      )}

      {activeTab === 'replay-3d' && (
        <CricketPlaybackTheatre
          match={match}
          centreData={centreData}
          teamsById={teamsById}
          isActiveTab={activeTab === 'replay-3d'}
        />
      )}

      {activeTab === 'statistics' && (
        <StatisticsTab
          centreData={centreData}
          teamsById={teamsById}
          onSelectTab={setActiveTab}
        />
      )}

      {activeTab === 'head-to-head' && (
        <HeadToHeadTab
          match={match}
          centreData={centreData}
          teamsById={teamsById}
        />
      )}

      {activeTab === 'playing-xi' && (
        <PlayingXiTab
          match={match}
          centreData={centreData}
          teamsById={teamsById}
        />
      )}
    </div>
  );
}

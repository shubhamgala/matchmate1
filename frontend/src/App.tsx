import { useMemo, useRef, useState } from 'react';
import { ArrowRight, CalendarClock, CheckCircle2, Radio } from 'lucide-react';
import './App.css';
import { FavouriteTeamsSection } from './components/dashboard/FavouriteTeamsSection';
import { FeatureSpotlightStrip } from './components/dashboard/FeatureSpotlightStrip';
import { WelcomeBanner } from './components/dashboard/WelcomeBanner';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { MatchCentrePage } from './components/match-centre/MatchCentrePage';
import { MatchSection } from './components/matches/MatchSection';
import {
  AiAssistantView,
  FollowingView,
  LiveMatchesView,
  MatchRewindView,
  WorthItRadarView,
} from './components/views/SectionPages';
import {
  INITIAL_FOLLOWED_TEAM_IDS,
  INITIAL_NOTIFICATIONS,
  MATCHES,
  TEAMS,
} from './data/mockCricketData';
import { MATCH_CENTRE_DATA } from './data/mockMatchCentreData';
import {
  analyzeWorthItMatch,
  rankMatchesForRadar,
  type WorthItMatchAnalysis,
} from './services/worthItRadar';
import { useDashboardScrollSystem } from './hooks/useRadarScrollSystem';
import type {
  Match,
  NavSectionId,
  NotificationItem,
  Team,
} from './types/cricket';

const DEFAULT_ASSISTANT_MATCH_ID =
  MATCHES.find((m) => m.status === 'live')?.id ?? MATCHES[0]?.id ?? '';

export function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [followedTeamIds, setFollowedTeamIds] = useState<string[]>(
    INITIAL_FOLLOWED_TEAM_IDS,
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    INITIAL_NOTIFICATIONS,
  );
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [assistantMatchId, setAssistantMatchId] = useState<string>(
    DEFAULT_ASSISTANT_MATCH_ID,
  );
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleOpenMatchCentre = (match: Match) => {
    setSelectedMatch(match);
    setAssistantMatchId(match.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const teamsById = useMemo<Record<string, Team>>(() => {
    return Object.fromEntries(TEAMS.map((team) => [team.id, team]));
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTeams = useMemo(() => {
    if (!normalizedQuery) return TEAMS;
    return TEAMS.filter(
      (team) =>
        team.name.toLowerCase().includes(normalizedQuery) ||
        team.shortName.toLowerCase().includes(normalizedQuery) ||
        team.region.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const filteredMatches = useMemo(() => {
    if (!normalizedQuery) return MATCHES;
    return MATCHES.filter((match) => {
      const home = teamsById[match.homeTeamId];
      const away = teamsById[match.awayTeamId];
      const searchable = [
        match.series,
        match.format,
        match.venue,
        match.city,
        match.statusText,
        home?.name ?? '',
        home?.shortName ?? '',
        away?.name ?? '',
        away?.shortName ?? '',
      ]
        .join(' ')
        .toLowerCase();

      return searchable.includes(normalizedQuery);
    });
  }, [normalizedQuery, teamsById]);

  const liveMatches = useMemo(
    () => filteredMatches.filter((m) => m.status === 'live'),
    [filteredMatches],
  );
  const upcomingMatches = useMemo(
    () => filteredMatches.filter((m) => m.status === 'upcoming'),
    [filteredMatches],
  );
  const completedMatches = useMemo(
    () => filteredMatches.filter((m) => m.status === 'completed'),
    [filteredMatches],
  );

  const totalLiveCount = useMemo(
    () => MATCHES.filter((m) => m.status === 'live').length,
    [],
  );
  const totalUpcomingCount = useMemo(
    () => MATCHES.filter((m) => m.status === 'upcoming').length,
    [],
  );

  const followedTeams = useMemo(
    () => TEAMS.filter((team) => followedTeamIds.includes(team.id)),
    [followedTeamIds],
  );

  const radarAnalyses = useMemo<WorthItMatchAnalysis[]>(() => {
    return MATCHES.map((match) =>
      analyzeWorthItMatch(match, MATCH_CENTRE_DATA[match.id], teamsById),
    );
  }, [teamsById]);

  const rankedRadarAnalyses = useMemo<WorthItMatchAnalysis[]>(
    () => rankMatchesForRadar(radarAnalyses),
    [radarAnalyses],
  );

  const radarAnalysesById = useMemo<Record<string, WorthItMatchAnalysis>>(
    () => Object.fromEntries(radarAnalyses.map((analysis) => [analysis.matchId, analysis])),
    [radarAnalyses],
  );

  const topRadarAnalysis = useMemo<WorthItMatchAnalysis | undefined>(() => {
    return (
      rankedRadarAnalyses.find((a) => a.indexKind === 'live-excitement') ??
      rankedRadarAnalyses.find((a) => a.indexKind === 'pre-match-anticipation')
    );
  }, [rankedRadarAnalyses]);

  const topRadarMatch = useMemo(() => {
    if (!topRadarAnalysis) return undefined;
    return MATCHES.find((m) => m.id === topRadarAnalysis.matchId);
  }, [topRadarAnalysis]);

  const latestCompletedMatch = useMemo(
    () => MATCHES.find((m) => m.status === 'completed'),
    [],
  );

  const homeDashboardRef = useRef<HTMLDivElement | null>(null);
  const homeStructureKey = useMemo(() => {
    if (activeSection !== 'home' || selectedMatch) return 'inactive';
    const liveIds = liveMatches.map((m) => m.id).join(',');
    const upcomingIds = upcomingMatches.map((m) => m.id).join(',');
    const completedIds = completedMatches.map((m) => m.id).join(',');
    const teamIds = filteredTeams.map((t) => t.id).join(',');
    return `home:${Boolean(normalizedQuery)}:${liveIds}|${upcomingIds}|${completedIds}|${teamIds}`;
  }, [
    activeSection,
    selectedMatch,
    normalizedQuery,
    liveMatches,
    upcomingMatches,
    completedMatches,
    filteredTeams,
  ]);

  useDashboardScrollSystem({
    rootRef: homeDashboardRef,
    structureKey: homeStructureKey,
  });

  const handleToggleFollow = (teamId: string) => {
    setFollowedTeamIds((prev) =>
      prev.includes(teamId)
        ? prev.filter((id) => id !== teamId)
        : [...prev, teamId],
    );
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, unread: false })));
  };

  const handleSelectNotification = (notification: NotificationItem) => {
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notification.id ? { ...item, unread: false } : item,
      ),
    );
    if (notification.matchId) {
      const targetMatch = MATCHES.find((m) => m.id === notification.matchId);
      if (targetMatch) {
        handleOpenMatchCentre(targetMatch);
      }
    }
  };

  return (
    <div className="app-shell">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={(value) => {
          setSearchQuery(value);
          if (value.trim()) {
            setSelectedMatch(null);
            if (activeSection !== 'home') {
              setActiveSection('home');
            }
          }
        }}
        notifications={notifications}
        onMarkAllRead={handleMarkAllRead}
        onSelectNotification={handleSelectNotification}
        followedCount={followedTeamIds.length}
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
        onGoHome={() => {
          setSelectedMatch(null);
          setActiveSection('home');
        }}
      />

      <div className="workspace-body">
        <Sidebar
          activeSection={activeSection}
          onSelectSection={(section) => {
            setSelectedMatch(null);
            setActiveSection(section);
          }}
          liveCount={totalLiveCount}
          followedCount={followedTeamIds.length}
          isOpenMobile={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <main className="main-content">
          <div className="content-container">
            {selectedMatch ? (
              <MatchCentrePage
                key={selectedMatch.id}
                match={selectedMatch}
                centreData={MATCH_CENTRE_DATA[selectedMatch.id]}
                teamsById={teamsById}
                followedTeamIds={followedTeamIds}
                onToggleFollow={handleToggleFollow}
                onBack={() => setSelectedMatch(null)}
              />
            ) : (
              <>
                {activeSection === 'home' && (
              <div ref={homeDashboardRef} className="dash-page">
                {!normalizedQuery && (
                  <WelcomeBanner
                    featuredMatch={topRadarMatch}
                    featuredAnalysis={topRadarAnalysis}
                    teamsById={teamsById}
                    liveCount={totalLiveCount}
                    upcomingCount={totalUpcomingCount}
                    followedCount={followedTeamIds.length}
                    onSelectMatch={handleOpenMatchCentre}
                    onNavigate={setActiveSection}
                  />
                )}

                {normalizedQuery && (
                  <div className="view-hero-card">
                    <div>
                      <h1 className="view-hero-title">
                        Search results for &ldquo;{searchQuery.trim()}&rdquo;
                      </h1>
                      <p className="view-hero-desc">
                        Found {filteredTeams.length} team(s) and{' '}
                        {filteredMatches.length} match(es) across your cricket slate.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setSearchQuery('')}
                    >
                      Clear search
                    </button>
                  </div>
                )}

                <div className="dash-live-spotlight">
                  <MatchSection
                    id="live-matches-heading"
                    title="Live Matches"
                    subtitle="Featured in-progress sample scorecards — click any match for full breakdown"
                    variant="live"
                    icon={<Radio size={16} />}
                    matches={liveMatches}
                    teamsById={teamsById}
                    followedTeamIds={followedTeamIds}
                    radarAnalysesById={radarAnalysesById}
                    onSelectMatch={handleOpenMatchCentre}
                    gridClassName="live-grid"
                    emptyMessage="No live matches match your search."
                    headerAction={
                      <button
                        type="button"
                        className="section-action-link"
                        onClick={() => setActiveSection('live')}
                      >
                        <span>Filter by format</span>
                        <ArrowRight size={13} />
                      </button>
                    }
                  />
                </div>

                {!normalizedQuery && (
                  <FeatureSpotlightStrip
                    topRadarMatch={topRadarMatch}
                    topRadarAnalysis={topRadarAnalysis}
                    latestCompletedMatch={latestCompletedMatch}
                    teamsById={teamsById}
                    followedTeams={followedTeams}
                    onNavigate={setActiveSection}
                  />
                )}

                {(!normalizedQuery || filteredTeams.length > 0) && (
                  <FavouriteTeamsSection
                    teams={filteredTeams}
                    matches={MATCHES}
                    teamsById={teamsById}
                    followedTeamIds={followedTeamIds}
                    onToggleFollow={handleToggleFollow}
                  />
                )}

                <MatchSection
                  id="upcoming-matches-heading"
                  title="Upcoming Matches"
                  subtitle="Scheduled international and T20 fixtures"
                  variant="upcoming"
                  icon={<CalendarClock size={16} />}
                  matches={upcomingMatches}
                  teamsById={teamsById}
                  followedTeamIds={followedTeamIds}
                  radarAnalysesById={radarAnalysesById}
                  onSelectMatch={handleOpenMatchCentre}
                  emptyMessage="No upcoming matches match your search."
                />

                <MatchSection
                  id="completed-matches-heading"
                  title="Completed Matches"
                  subtitle="Recent results and standout performers"
                  variant="completed"
                  icon={<CheckCircle2 size={16} />}
                  matches={completedMatches}
                  teamsById={teamsById}
                  followedTeamIds={followedTeamIds}
                  radarAnalysesById={radarAnalysesById}
                  onSelectMatch={handleOpenMatchCentre}
                  emptyMessage="No completed matches match your search."
                />
              </div>
            )}

            {activeSection === 'live' && (
              <LiveMatchesView
                liveMatches={MATCHES.filter((m) => m.status === 'live')}
                teamsById={teamsById}
                followedTeamIds={followedTeamIds}
                radarAnalysesById={radarAnalysesById}
                onSelectMatch={handleOpenMatchCentre}
              />
            )}

            {activeSection === 'following' && (
              <FollowingView
                teams={TEAMS}
                matches={MATCHES}
                teamsById={teamsById}
                followedTeamIds={followedTeamIds}
                radarAnalysesById={radarAnalysesById}
                onToggleFollow={handleToggleFollow}
                onSelectMatch={handleOpenMatchCentre}
              />
            )}

            {activeSection === 'worth-it' && (
              <WorthItRadarView
                matches={MATCHES}
                centreDataById={MATCH_CENTRE_DATA}
                teamsById={teamsById}
                analysesById={radarAnalysesById}
                onSelectMatch={handleOpenMatchCentre}
              />
            )}

            {activeSection === 'rewind' && (
              <MatchRewindView
                matches={MATCHES}
                centreDataById={MATCH_CENTRE_DATA}
                teamsById={teamsById}
                onSelectMatch={handleOpenMatchCentre}
              />
            )}

            {activeSection === 'assistant' && (
              <AiAssistantView
                matches={MATCHES}
                centreDataById={MATCH_CENTRE_DATA}
                teamsById={teamsById}
                selectedMatchId={assistantMatchId}
                onSelectMatchId={setAssistantMatchId}
              />
            )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;

import PageHeader from '../components/PageHeader';
import PlayerHomeProfile from '../components/PlayerHomeProfile';
import PlayerWinsTracker from '../components/PlayerWinsTracker';
import classes from './PoolHomePage.module.css';
import MobileNavMenu from '../components/MobileNavMenu';
import useTheme from '../context/useTheme';
import classNames from 'classnames';
import DesktopNavHeader from '../components/DesktopNavHeader';
import useIsDesktop from '../utils/useIsDesktop';
import LoadingOverlay from '../components/LoadingOverlay';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useUser } from '@clerk/clerk-react';
import { selectSortedPlayersByWins } from '../state/poolSlice';
import { Typography, Button, Box } from '@mui/material';
import PlayerInviteStatus from '../components/PlayerInviteStatus';

const getStandingSuffix = (standing) => {
  const standingDigits = [...standing.toString()].map(Number);
  const lastDigitInStanding = standingDigits[standingDigits.length - 1];

  if (standing === 11 || standing === 12 || standing === 13) {
    return 'th';
  }

  switch (lastDigitInStanding) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
};

const getPlayerStandings = (sortedPlayers) => {
  if (!sortedPlayers) return [];

  const playerStandings = {};
  let currentStanding = 1;
  let currentIndex = 0;

  const assignStanding = (player, standing, isTied = false) => {
    const suffix = getStandingSuffix(standing);
    playerStandings[player.name] = `${isTied ? 'T-' : ''}${standing}${suffix}`;
  };

  while (currentIndex < sortedPlayers.length) {
    let playerA = sortedPlayers[currentIndex];
    let playerAWins = playerA.totalWins;
    const nextIndex = currentIndex + 1;

    if (nextIndex < sortedPlayers.length) {
      const playerB = sortedPlayers[nextIndex];
      const playerBWins = playerB.totalWins;

      // Compare players a and b
      // Check if playeA and playerB have the same number of wins
      if (playerAWins === playerBWins) {
        // If yes, check if playerA already has a standing
        if (playerStandings[playerA.name]) {
          // If yes, check if playerA's standing has a tied suffix
          if (!playerStandings[playerA.name].startsWith('T-')) {
            // If no, add T- to playerA's standing
            playerStandings[playerB.name] =
              `T-${playerStandings[playerA.name]}`;
          }
          // Add playerA's standing to playerB
          playerStandings[playerB.name] = `${playerStandings[playerA.name]}`;
        } else {
          // If playerA doesn't have a standing assign current standing to both players
          assignStanding(playerA, currentStanding, true);
          assignStanding(playerB, currentStanding, true);
        }
        // Move to the next player, but keep the current standing
        currentIndex++;
        continue;
      } else {
        // If not tied, check if playerA already has a standing
        if (!playerStandings[playerA.name]) {
          // If no, assign current standing to playerA
          assignStanding(playerA, currentStanding);
        }
      }
    } else {
      // Last player in the list, assign standing if not already assigned
      if (!playerStandings[playerA.name]) {
        assignStanding(playerA, currentStanding);
      }
    }
    currentIndex++;
    currentStanding++;
  }
  return playerStandings;
};

export default function PoolHomePage() {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { isLoaded: isUserLoaded } = useUser();
  const pool = useSelector((state) => state.pool);
  const isLoading = useSelector((state) => state.pool.loading);
  const sortedPlayers = useSelector(selectSortedPlayersByWins);
  const poolClasses = classNames(classes['pool-home'], classes[theme]);
  const isDesktop = useIsDesktop();
  const playerStandings = getPlayerStandings(sortedPlayers);
  // If everyone has 0 wins, the season hasn't started; suppress standings
  const everyoneZeroWins =
    Array.isArray(sortedPlayers) &&
    sortedPlayers.length > 0 &&
    sortedPlayers.every((p) => (p?.totalWins ?? 0) === 0);
  const getDisplayStanding = (playerName) =>
    everyoneZeroWins ? '' : playerStandings[playerName];
  const hasLiveDraft = ['pre_draft', 'drafting'].includes(
    pool.draftSession?.status,
  );
  const isAdmin = pool.userRole === 'admin';

  const bannerClass = classNames(
    classes['draft-banner'],
    pool.draftSession?.status === 'drafting'
      ? classes['draft-banner-drafting']
      : classes['draft-banner-ready'],
  );

  const dotClass = classNames(
    classes['status-dot'],
    pool.draftSession?.status === 'drafting'
      ? classes['status-dot-drafting']
      : classes['status-dot-ready'],
  );

  const labelClass = classNames(
    classes['status-label'],
    pool.draftSession?.status === 'drafting'
      ? classes['status-label-drafting']
      : classes['status-label-ready'],
  );

  if (isLoading || !isUserLoaded) {
    return <LoadingOverlay />;
  }

  return (
    <div className={classes['page-container']}>
      {isDesktop && <DesktopNavHeader />}
      <div className={poolClasses}>
        <PageHeader headerText={pool.name} poolName={pool.name} />
        {hasLiveDraft && (
          <Box className={bannerClass}>
            <Box className={classes['status-indicator-container']}>
              <Box className={classes['status-label-container']}>
                <Box className={dotClass} />
                <Typography className={labelClass}>
                  {pool.draftSession.status === 'drafting' ? 'Live' : 'Ready'}
                </Typography>
              </Box>
              <Typography className={classes['banner-message']}>
                {pool.draftSession.status === 'pre_draft'
                  ? isAdmin
                    ? 'Start draft when ready'
                    : 'Waiting for admin to start the draft'
                  : 'Draft is in progress'}
              </Typography>
            </Box>

            {hasLiveDraft && (
              <Button
                variant="outlined"
                onClick={() => navigate(`/lobby/${pool.id}`)}
                className={classes['draft-action-button']}
              >
                {pool.draftSession?.status === 'drafting'
                  ? 'Join Draft'
                  : isAdmin
                    ? 'Enter Lobby'
                    : 'Enter Lobby'}
              </Button>
            )}
          </Box>
        )}
        <div className={classes['pool-players']}>
          <h3>Overall Standings</h3>
          {everyoneZeroWins && !hasLiveDraft && (
            <p className={classes['preseason-note']}>
              Awaiting season start — standings will appear once games begin.
            </p>
          )}
          {sortedPlayers.map((player, playerIndex) => {
            const playerStanding = getDisplayStanding(player.name);
            return (
              <div key={playerIndex} className={classes['player-container']}>
                <PlayerHomeProfile
                  key={playerIndex}
                  player={player}
                  playerIndex={playerIndex}
                  playerStanding={playerStanding}
                />
                {pool.draftSession?.status === 'pre_draft' ? (
                  <PlayerInviteStatus
                    status={
                      player.inviteStatus === 'accepted'
                        ? 'accepted'
                        : 'pending'
                    }
                  />
                ) : (
                  <PlayerWinsTracker
                    player={player}
                    standing={playerStanding}
                  />
                )}
              </div>
            );
          })}
        </div>
        {!isDesktop && <MobileNavMenu className={classes['bottom-menu']} />}
      </div>
    </div>
  );
}

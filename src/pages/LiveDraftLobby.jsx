import React, {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
} from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import { useUser, useAuth } from '@clerk/clerk-react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import classNames from 'classnames';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import { supabase } from '../config/supabaseClient';
import { fetchPoolByIdAsync } from '../state/poolSlice';
import { setSessionId, setPickOrder } from '../state/draftSlice';
import {
  getDraftByPool,
  initDraft,
  updateDraftSettings,
  startDraft,
} from '../services/draftService';
import ConfirmDialog from '../components/ConfirmDialog';
import classes from './LiveDraftLobby.module.css';

export default function LiveDraftLobby() {
  const { poolId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { getToken } = useAuth();
  const { user, isLoaded } = useUser();
  const pool = useSelector((state) => state.pool);

  const [onlineUsers, setOnlineUsers] = useState({});
  const [draftSession, setDraftSession] = useState(null);
  const [timePerPick, setTimePerPick] = useState(60);
  const [pickSequence, setPickSequence] = useState('snake');
  const [teamsPerPlayer, setTeamsPerPlayer] = useState(3);
  const [orderedPlayerIds, setOrderedPlayerIds] = useState([]);
  const [copied, setCopied] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  const debounceTimerRef = useRef(null);
  const channelRef = useRef(null);
  const latestSettingsRef = useRef({
    timePerPick: 60,
    pickSequence: 'snake',
    teamsPerPlayer: 3,
    orderedPlayerIds: [],
  });

  // Keep latestSettingsRef synchronized on every render
  useEffect(() => {
    latestSettingsRef.current = {
      timePerPick,
      pickSequence,
      teamsPerPlayer,
      orderedPlayerIds,
    };
  }, [timePerPick, pickSequence, teamsPerPlayer, orderedPlayerIds]);

  const rawPlayers = useMemo(() => pool.players || [], [pool.players]);
  const isAdmin = pool.userRole === 'admin';
  const canUseWeighted = rawPlayers.length === 10 && teamsPerPlayer === 3;

  // Available options
  const timeOptions = [15, 30, 60, 90, 120, 300];

  const maxTeamsOptions = useMemo(() => {
    const numPlayers = rawPlayers.length || 1;
    const totalTeams = pool.league === 'nfl' ? 32 : 30;
    const max = Math.floor(totalTeams / numPlayers);
    const options = [];
    for (let i = max; i >= 1; i--) {
      options.push(i);
    }
    return options.length > 0 ? options : [1, 2, 3];
  }, [pool.league, rawPlayers.length]);

  // Load fresh pool on mount
  useEffect(() => {
    if (!poolId || !isLoaded || !user) return;

    const loadPoolData = async () => {
      try {
        const token = await getToken();
        await dispatch(fetchPoolByIdAsync({ poolId, token })).unwrap();
      } catch (err) {
        console.error('Lobby: Failed to load pool:', err);
      }
    };

    loadPoolData();
  }, [poolId, isLoaded, user?.id, dispatch, getToken]);

  // Load or initialize draft session
  useEffect(() => {
    if (!poolId || !isLoaded || !user) return;

    const loadDraftSession = async () => {
      try {
        const token = await getToken();
        let session = await getDraftByPool(poolId, token);

        // If no session exists and user is admin, initialize one
        if (!session && isAdmin) {
          session = await initDraft(
            poolId,
            {
              timePerPick: 60,
              teamsPerPlayer: 3,
              pickSequence: 'snake',
            },
            token,
          );
        }

        if (session) {
          setDraftSession(session);
          dispatch(setSessionId(session.id));

          if (session.settings?.timePerPick) {
            setTimePerPick(session.settings.timePerPick);
          }
          if (session.settings?.teamsPerPlayer) {
            setTeamsPerPlayer(session.settings.teamsPerPlayer);
          }
          if (session.settings?.pickSequence) {
            setPickSequence(session.settings.pickSequence);
          } else if (session.pick_sequence) {
            setPickSequence(session.pick_sequence);
          }
          if (
            session.settings?.playerOrder &&
            Array.isArray(session.settings.playerOrder) &&
            session.settings.playerOrder.length > 0
          ) {
            setOrderedPlayerIds(session.settings.playerOrder);
          }

          if (session.status === 'drafting') {
            navigate(`/live-draft/${poolId}`);
          }
        }
      } catch (err) {
        console.error('Lobby: Failed to fetch/init draft session:', err);
      }
    };

    loadDraftSession();
  }, [poolId, isLoaded, user?.id, isAdmin, getToken, dispatch, navigate]);

  // Synchronize player order when players load
  useEffect(() => {
    if (rawPlayers.length > 0 && orderedPlayerIds.length === 0) {
      setOrderedPlayerIds(rawPlayers.map((p) => p.id || p.player_id));
    } else if (rawPlayers.length > 0 && orderedPlayerIds.length > 0) {
      // Ensure all current pool players exist in orderedPlayerIds
      const currentPlayerIds = new Set(
        rawPlayers.map((p) => p.id || p.player_id),
      );
      const existingFiltered = orderedPlayerIds.filter((id) =>
        currentPlayerIds.has(id),
      );
      const missing = rawPlayers
        .filter((p) => !orderedPlayerIds.includes(p.id || p.player_id))
        .map((p) => p.id || p.player_id);
      if (
        existingFiltered.length + missing.length !== orderedPlayerIds.length ||
        missing.length > 0
      ) {
        setOrderedPlayerIds([...existingFiltered, ...missing]);
      }
    }
  }, [rawPlayers, orderedPlayerIds]);

  // Realtime Presence & Broadcast Channel
  useEffect(() => {
    if (!poolId || !isLoaded || !user) return;

    const channel = supabase.channel(`lobby-${poolId}`, {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    channelRef.current = channel;

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        setOnlineUsers(state);
      })
      .on('broadcast', { event: 'settings_update' }, ({ payload }) => {
        if (!payload) return;
        if (payload.timePerPick !== undefined) {
          setTimePerPick(payload.timePerPick);
        }
        if (payload.teamsPerPlayer !== undefined) {
          setTeamsPerPlayer(payload.teamsPerPlayer);
        }
        if (payload.pickSequence !== undefined) {
          setPickSequence(payload.pickSequence);
        }
        if (
          payload.playerOrder !== undefined &&
          Array.isArray(payload.playerOrder)
        ) {
          setOrderedPlayerIds(payload.playerOrder);
        }
      })
      .on('broadcast', { event: 'draft_started' }, ({ payload }) => {
        if (payload?.sessionId) {
          dispatch(setSessionId(payload.sessionId));
        }
        if (payload?.pickOrder) {
          dispatch(setPickOrder(payload.pickOrder));
        }
        navigate(`/live-draft/${poolId}`);
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'draft_sessions',
          filter: `pool_id=eq.${poolId}`,
        },
        (payload) => {
          const updated = payload.new;
          if (!updated) return;

          setDraftSession(updated);

          if (updated.status === 'drafting') {
            dispatch(setSessionId(updated.id));
            if (updated.pick_order) {
              dispatch(setPickOrder(updated.pick_order));
            }
            navigate(`/live-draft/${poolId}`);
          } else {
            if (updated.settings?.timePerPick) {
              setTimePerPick(updated.settings.timePerPick);
            }
            if (updated.settings?.teamsPerPlayer) {
              setTeamsPerPlayer(updated.settings.teamsPerPlayer);
            }
            if (updated.settings?.pickSequence) {
              setPickSequence(updated.settings.pickSequence);
            } else if (updated.pick_sequence) {
              setPickSequence(updated.pick_sequence);
            }
            if (
              updated.settings?.playerOrder &&
              Array.isArray(updated.settings.playerOrder) &&
              updated.settings.playerOrder.length > 0
            ) {
              setOrderedPlayerIds(updated.settings.playerOrder);
            }
          }
        },
      )
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            userName: user.fullName || user.firstName || 'Anonymous',
            userId: user.id,
            onlineAt: new Date().toISOString(),
          });
        }
      });

    return () => {
      channel.unsubscribe();
      channelRef.current = null;
    };
  }, [
    poolId,
    isLoaded,
    user?.id,
    user?.fullName,
    user?.firstName,
    dispatch,
    navigate,
  ]);

  // Map ordered IDs to full player objects
  const orderedPlayers = useMemo(() => {
    const playerMap = new Map();
    rawPlayers.forEach((p) => {
      playerMap.set(p.id || p.player_id, p);
    });

    const result = [];
    orderedPlayerIds.forEach((id) => {
      if (playerMap.has(id)) {
        result.push(playerMap.get(id));
      }
    });

    // Append any unmapped players
    rawPlayers.forEach((p) => {
      const pid = p.id || p.player_id;
      if (!orderedPlayerIds.includes(pid)) {
        result.push(p);
      }
    });

    return result;
  }, [rawPlayers, orderedPlayerIds]);

  // Realtime Broadcast & Debounced Settings Persistence to Backend
  const syncSettingsToBackend = useCallback(
    (newSettings) => {
      if (!isAdmin || !draftSession?.id) return;

      const current = latestSettingsRef.current;
      const merged = {
        timePerPick: newSettings.timePerPick ?? current.timePerPick,
        teamsPerPlayer: newSettings.teamsPerPlayer ?? current.teamsPerPlayer,
        pickSequence: newSettings.pickSequence ?? current.pickSequence,
        playerOrder: newSettings.playerOrder ?? current.orderedPlayerIds,
      };

      // 1. Immediately broadcast over WebSocket for 0ms lag
      if (channelRef.current) {
        channelRef.current.send({
          type: 'broadcast',
          event: 'settings_update',
          payload: merged,
        });
      }

      // 2. Debounce database persistence
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(async () => {
        try {
          const token = await getToken();
          await updateDraftSettings(
            draftSession.id,
            {
              settings: {
                timePerPick: merged.timePerPick,
                teamsPerPlayer: merged.teamsPerPlayer,
                playerOrder: merged.playerOrder,
              },
              pickSequence: merged.pickSequence,
            },
            token,
          );
        } catch (err) {
          console.error('Lobby: Failed to sync settings:', err);
        }
      }, 300);
    },
    [isAdmin, draftSession?.id, getToken],
  );

  // Change pickSequence from weighted if number of players = 10 or teams = 3 changes
  useEffect(() => {
    if (pickSequence === 'weighted' && !canUseWeighted) {
      setPickSequence('snake');
      if (isAdmin) {
        syncSettingsToBackend({ pickSequence: 'snake' });
      }
    }
  }, [pickSequence, canUseWeighted, isAdmin, syncSettingsToBackend]);

  // Drag and Drop Handler
  const handleDragEnd = (result) => {
    if (!result.destination || !isAdmin) return;

    const items = Array.from(orderedPlayerIds);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    setOrderedPlayerIds(items);
    syncSettingsToBackend({ playerOrder: items });
  };

  // Shuffle Player Order
  const handleShuffle = () => {
    if (!isAdmin || orderedPlayerIds.length <= 1) return;

    const shuffled = [...orderedPlayerIds];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    setOrderedPlayerIds(shuffled);
    syncSettingsToBackend({ playerOrder: shuffled });
  };

  // Setting Changes
  const handleTimeChange = (e) => {
    const val = Number(e.target.value);
    setTimePerPick(val);
    syncSettingsToBackend({ timePerPick: val });
  };

  const handleSequenceChange = (seq) => {
    setPickSequence(seq);
    syncSettingsToBackend({ pickSequence: seq });
  };

  const handleTeamsChange = (e) => {
    const val = Number(e.target.value);
    setTeamsPerPlayer(val);
    syncSettingsToBackend({ teamsPerPlayer: val });
  };

  // Copy Invite Link
  const handleCopyLink = async () => {
    try {
      const url = `${window.location.origin}/lobby/${poolId}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  // Online count calculations
  const onlineCount = useMemo(() => {
    return rawPlayers.filter((p) => {
      const pUserId = p.userId || p.user_id || p.clerkId;
      return !!(pUserId && onlineUsers[pUserId]);
    }).length;
  }, [rawPlayers, onlineUsers]);

  const offlinePlayersCount = rawPlayers.length - onlineCount;

  // Launch Draft Handler
  const executeStartDraft = async () => {
    if (!isAdmin || !draftSession?.id) return;

    try {
      setIsStarting(true);
      const token = await getToken();
      const updated = await startDraft(
        draftSession.id,
        token,
        latestSettingsRef.current.orderedPlayerIds,
      );

      // Broadcast start event to all connected lobby members
      if (channelRef.current) {
        channelRef.current.send({
          type: 'broadcast',
          event: 'draft_started',
          payload: {
            sessionId: draftSession.id,
            pickOrder: updated?.pick_order,
          },
        });
      }

      if (updated?.id) {
        dispatch(setSessionId(updated.id));
      }
      if (updated?.pick_order) {
        dispatch(setPickOrder(updated.pick_order));
      }

      navigate(`/live-draft/${poolId}`);
    } catch (err) {
      console.error('Lobby: Failed to start draft:', err);
      setIsStarting(false);
    }
  };

  const handleStartDraftClick = () => {
    if (offlinePlayersCount > 0) {
      setConfirmModalOpen(true);
    } else {
      executeStartDraft();
    }
  };

  // Calculations for summary & flow
  const totalPicks = (rawPlayers.length || 0) * (teamsPerPlayer || 3);
  const estimatedMins = Math.round((totalPicks * (timePerPick || 60)) / 60);

  // Calculate round previews based on sequence
  const previewRounds = useMemo(() => {
    if (orderedPlayers.length === 0) return [];

    const numPlayers = orderedPlayers.length;
    const rounds = [];

    // Round 1
    const r1 = orderedPlayers.map((player, idx) => ({
      player,
      pickNum: idx + 1,
    }));
    rounds.push({ label: 'R1', picks: r1 });

    if (pickSequence === 'weighted') {
      if (numPlayers === 10) {
        // Weighted 10-player matrix Round 2 (picks 11 to 20):
        const r2Picks = [
          { pickNum: 11, player: orderedPlayers[6] }, // pos 7
          { pickNum: 12, player: orderedPlayers[9] }, // pos 10
          { pickNum: 13, player: orderedPlayers[2] }, // pos 3
          { pickNum: 14, player: orderedPlayers[8] }, // pos 9
          { pickNum: 15, player: orderedPlayers[4] }, // pos 5
          { pickNum: 16, player: orderedPlayers[1] }, // pos 2
          { pickNum: 17, player: orderedPlayers[7] }, // pos 8
          { pickNum: 18, player: orderedPlayers[3] }, // pos 4
          { pickNum: 19, player: orderedPlayers[5] }, // pos 6
          { pickNum: 20, player: orderedPlayers[0] }, // pos 1
        ];
        rounds.push({ label: 'R2', picks: r2Picks });
      } else {
        const r2Picks = [...orderedPlayers].reverse().map((player, idx) => ({
          player,
          pickNum: numPlayers + idx + 1,
        }));
        rounds.push({ label: 'R2', picks: r2Picks });
      }
    } else if (pickSequence === 'linear') {
      const r2Picks = orderedPlayers.map((player, idx) => ({
        player,
        pickNum: numPlayers + idx + 1,
      }));
      rounds.push({ label: 'R2', picks: r2Picks });
    } else {
      // Snake
      const r2Picks = [...orderedPlayers].reverse().map((player, idx) => ({
        player,
        pickNum: numPlayers + idx + 1,
      }));
      rounds.push({ label: 'R2', picks: r2Picks });
    }

    return rounds;
  }, [orderedPlayers, pickSequence]);

  return (
    <div className={classes.lobbyContainer}>
      {/* Top Navigation */}
      <div className={classes.topNav}>
        <button
          className={classes.backBtn}
          onClick={() => navigate('/pool-home')}
        >
          <ArrowBackIcon fontSize="small" />
          <span>Pool Home</span>
        </button>
      </div>

      {/* Header Section */}
      <div className={classes.headerSection}>
        <div className={classes.headerTitles}>
          <div className={classes.titleRow}>
            <h1 className={classes.poolTitle}>
              {pool.name || 'Live Draft Lobby'}
            </h1>
            {pool.league && (
              <span className={classes.leagueBadge}>{pool.league}</span>
            )}
            {isAdmin && <span className={classes.adminChip}>Commissioner</span>}
          </div>
          <p className={classes.subtitle}>
            Pre-draft lobby. Settings and player order will lock upon launch.
          </p>
        </div>

        <div className={classes.headerActions}>
          <div className={classes.presenceCounter}>
            <span className={classes.onlinePulse} />
            <span>
              {onlineCount} of {rawPlayers.length} joined
            </span>
          </div>

          <button
            className={classNames(classes.copyLinkBtn, {
              [classes.copied]: copied,
            })}
            onClick={handleCopyLink}
          >
            {copied ? (
              <CheckIcon fontSize="small" />
            ) : (
              <ContentCopyIcon fontSize="small" />
            )}
            <span>{copied ? 'Copied' : 'Copy invite link'}</span>
          </button>
        </div>
      </div>

      {/* 2-Column Main Content Area */}
      <div className={classes.mainGrid}>
        {/* Left Column: Player Order List */}
        <div className={classes.leftColumn}>
          <div className={classes.columnHeader}>
            <div>
              <span className={classes.columnTitle}>Draft Order</span>
              <span className={classes.playerCount}>
                ({rawPlayers.length} players)
              </span>
            </div>

            {isAdmin && (
              <button className={classes.randomizeBtn} onClick={handleShuffle}>
                <ShuffleIcon fontSize="small" />
                <span>Randomize order</span>
              </button>
            )}
          </div>

          <div className={classes.playerListCard}>
            {isAdmin ? (
              <DragDropContext onDragEnd={handleDragEnd}>
                <Droppable droppableId="players-droppable">
                  {(provided) => (
                    <div ref={provided.innerRef} {...provided.droppableProps}>
                      {orderedPlayers.map((player, index) => {
                        const pUserId =
                          player.userId || player.user_id || player.clerkId;
                        const isOnline = !!(pUserId && onlineUsers[pUserId]);
                        const isCurrent = pUserId === user?.id;
                        const isPlayerAdmin =
                          player.role === 'admin' ||
                          player.userRole === 'admin';
                        const playerId = player.id || player.player_id;

                        return (
                          <Draggable
                            key={playerId}
                            draggableId={String(playerId)}
                            index={index}
                          >
                            {(draggableProvided, snapshot) => (
                              <div
                                ref={draggableProvided.innerRef}
                                {...draggableProvided.draggableProps}
                                className={classNames(classes.playerRow, {
                                  [classes.isDragging]: snapshot.isDragging,
                                  [classes.offline]: !isOnline,
                                })}
                              >
                                <div className={classes.playerRowLeft}>
                                  <div
                                    {...draggableProvided.dragHandleProps}
                                    className={classes.dragHandle}
                                  >
                                    <DragIndicatorIcon fontSize="small" />
                                  </div>
                                  <span className={classes.orderNum}>
                                    {index + 1}
                                  </span>
                                  <div className={classes.playerMeta}>
                                    <span className={classes.playerName}>
                                      {player.name}
                                    </span>
                                    {isCurrent && (
                                      <span className={classes.youTag}>
                                        You
                                      </span>
                                    )}
                                    {isPlayerAdmin && (
                                      <span className={classes.adminTag}>
                                        Admin
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div
                                  className={classNames(
                                    classes.statusIndicator,
                                    {
                                      [classes.offline]: !isOnline,
                                    },
                                  )}
                                >
                                  <span
                                    className={classNames(classes.statusDot, {
                                      [classes.offline]: !isOnline,
                                    })}
                                  />
                                  <span>{isOnline ? 'Online' : 'Offline'}</span>
                                </div>
                              </div>
                            )}
                          </Draggable>
                        );
                      })}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </DragDropContext>
            ) : (
              <div>
                {orderedPlayers.map((player, index) => {
                  const pUserId =
                    player.userId || player.user_id || player.clerkId;
                  const isOnline = !!(pUserId && onlineUsers[pUserId]);
                  const isCurrent = pUserId === user?.id;
                  const isPlayerAdmin =
                    player.role === 'admin' || player.userRole === 'admin';
                  const playerId = player.id || player.player_id;

                  return (
                    <div
                      key={playerId}
                      className={classNames(classes.playerRow, {
                        [classes.offline]: !isOnline,
                      })}
                    >
                      <div className={classes.playerRowLeft}>
                        <span className={classes.orderNum}>{index + 1}</span>
                        <div className={classes.playerMeta}>
                          <span className={classes.playerName}>
                            {player.name}
                          </span>
                          {isCurrent && (
                            <span className={classes.youTag}>You</span>
                          )}
                          {isPlayerAdmin && (
                            <span className={classes.adminTag}>Admin</span>
                          )}
                        </div>
                      </div>

                      <div
                        className={classNames(classes.statusIndicator, {
                          [classes.offline]: !isOnline,
                        })}
                      >
                        <span
                          className={classNames(classes.statusDot, {
                            [classes.offline]: !isOnline,
                          })}
                        />
                        <span>{isOnline ? 'Online' : 'Offline'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Settings, Preview, Launch */}
        <div className={classes.rightColumn}>
          <div className={classes.cardsRow}>
            {/* Draft Settings Section */}
            <div className={classes.sectionGroup}>
              <div className={classes.columnHeader}>
                <h2 className={classes.columnTitle}>Draft Configuration</h2>
                <span className={classes.cardSubtext}>
                  {isAdmin ? 'Admin editable' : 'Set by commissioner'}
                </span>
              </div>

              <div className={classes.cardContainer}>
                <div className={classes.settingsGrid}>
                  {/* Timer Setting */}
                  <div className={classes.settingItem}>
                    <span className={classes.settingLabel}>Timer per pick</span>
                    {isAdmin ? (
                      <select
                        className={classes.selectInput}
                        value={timePerPick}
                        onChange={handleTimeChange}
                      >
                        {timeOptions.map((sec) => (
                          <option key={sec} value={sec}>
                            {sec} seconds
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className={classes.readOnlyValue}>
                        {timePerPick} seconds
                      </div>
                    )}
                  </div>

                  {/* Pick Sequence */}
                  <div className={classes.settingItem}>
                    <span className={classes.settingLabel}>Pick sequence</span>
                    {isAdmin ? (
                      <div className={classes.segmentedControl}>
                        <button
                          type="button"
                          className={classNames(classes.segmentBtn, {
                            [classes.active]: pickSequence === 'snake',
                          })}
                          onClick={() => handleSequenceChange('snake')}
                        >
                          Snake
                        </button>
                        <button
                          type="button"
                          className={classNames(classes.segmentBtn, {
                            [classes.active]: pickSequence === 'linear',
                          })}
                          onClick={() => handleSequenceChange('linear')}
                        >
                          Linear
                        </button>
                        <button
                          type="button"
                          className={classNames(classes.segmentBtn, {
                            [classes.active]: pickSequence === 'weighted',
                          })}
                          onClick={() => handleSequenceChange('weighted')}
                          disabled={!canUseWeighted}
                          title={
                            !canUseWeighted
                              ? 'Weighted order requires exactly 10 players and 3 teams per player'
                              : undefined
                          }
                        >
                          Weighted
                        </button>
                      </div>
                    ) : (
                      <div className={classes.readOnlyValue}>
                        {pickSequence === 'snake'
                          ? 'Snake'
                          : pickSequence === 'weighted'
                            ? 'Weighted'
                            : 'Linear'}
                      </div>
                    )}
                  </div>

                  {/* Teams Per Player */}
                  <div className={classes.settingItem}>
                    <span className={classes.settingLabel}>Teams / player</span>
                    {isAdmin ? (
                      <select
                        className={classes.selectInput}
                        value={teamsPerPlayer}
                        onChange={handleTeamsChange}
                      >
                        {maxTeamsOptions.map((t) => (
                          <option key={t} value={t}>
                            {t} teams
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className={classes.readOnlyValue}>
                        {teamsPerPlayer} teams
                      </div>
                    )}
                  </div>
                </div>

                <div className={classes.summaryFooter}>
                  <span>
                    Total picks:{' '}
                    <strong className={classes.summaryHighlight}>
                      {totalPicks} picks across {teamsPerPlayer} rounds
                    </strong>
                  </span>
                  <span>Estimated time: ~{estimatedMins} mins</span>
                </div>
              </div>
            </div>

            {/* Draft Flow Preview Section */}
            <div className={classes.sectionGroup}>
              <div className={classes.columnHeader}>
                <h2 className={classes.columnTitle}>Order Flow Preview</h2>
                <span className={classes.cardSubtext}>
                  {pickSequence === 'snake'
                    ? 'Snake reverses each round'
                    : pickSequence === 'weighted'
                      ? 'Weighted sequence by position'
                      : 'Standard order each round'}
                </span>
              </div>

              <div className={classes.cardContainer}>
                <div className={classes.flowContainer}>
                  {previewRounds.map((round) => (
                    <div key={round.label} className={classes.flowRow}>
                      <span className={classes.roundLabel}>{round.label}:</span>
                      {round.picks.slice(0, 6).map((item, idx) => {
                        const p = item.player;
                        const pUserId = p?.userId || p?.user_id || p?.clerkId;
                        const isOnline = !!(pUserId && onlineUsers[pUserId]);
                        const isCurrent = pUserId === user?.id;

                        return (
                          <div
                            key={item.pickNum}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                            }}
                          >
                            <div
                              className={classNames(classes.flowNode, {
                                [classes.isYou]: isCurrent,
                                [classes.isOffline]: !isOnline,
                              })}
                            >
                              {item.pickNum}:{' '}
                              {p?.name?.split(' ')[0] || `P${item.pickNum}`}
                            </div>
                            {idx < Math.min(round.picks.length, 6) - 1 && (
                              <span className={classes.flowArrow}>→</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Launch / Waiting Section */}
          {isAdmin ? (
            <div className={classes.actionSection}>
              <div className={classes.actionMeta}>
                <span className={classes.actionTitle}>Launch Live Draft</span>
                <span className={classes.actionSubtext}>
                  {offlinePlayersCount > 0
                    ? `${offlinePlayersCount} player(s) offline (will auto-pick if absent)`
                    : 'All players are online and ready.'}
                </span>
              </div>

              <button
                className={classes.startBtn}
                onClick={handleStartDraftClick}
                disabled={isStarting || rawPlayers.length === 0}
              >
                {isStarting ? 'Starting...' : 'Start Draft'}
              </button>
            </div>
          ) : (
            <div className={classes.waitingCard}>
              <div className={classes.waitingSpinner} />
              <span>Waiting for commissioner to start the draft...</span>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Dialog for Offline Players */}
      <ConfirmDialog
        open={confirmModalOpen}
        dialogTitle="Start Draft with Offline Players?"
        message={`${offlinePlayersCount} player(s) in this pool are currently offline. If you start now, the pick timer will run for them and trigger auto-picks if they don't take their turn in time. Are you sure you want to start?`}
        confirmText="Yes, Start Draft"
        cancelText="Wait for Players"
        confirmColor="primary"
        onConfirm={() => {
          setConfirmModalOpen(false);
          executeStartDraft();
        }}
        onClose={() => setConfirmModalOpen(false)}
      />
    </div>
  );
}

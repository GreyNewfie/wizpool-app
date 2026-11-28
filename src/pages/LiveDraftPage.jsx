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
import classNames from 'classnames';
import { supabase } from '../config/supabaseClient';
import { fetchPoolByIdAsync } from '../state/poolSlice';
import {
  setSessionId,
  setPickOrder,
  setCurrentPickIndex,
} from '../state/draftSlice';
import {
  getDraft,
  getDraftByPool,
  getDraftPicks,
  makePick,
  pauseDraft,
  resumeDraft,
} from '../services/draftService';
import useApiData from '../utils/useApiData';
import LoadingOverlay from '../components/LoadingOverlay';
import classes from './LiveDraftPage.module.css';

export default function LiveDraftPage() {
  const { poolId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();
  const pool = useSelector((state) => state.pool);
  const draft = useSelector((state) => state.draft);
  const { getAllTeams } = useApiData();

  // Session & picks state
  const [draftSession, setDraftSession] = useState(null);
  const [picks, setPicks] = useState([]);
  const [allTeams, setAllTeams] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState({});
  const [loading, setLoading] = useState(true);

  // Timer state
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [pauseTimeRemaining, setPauseTimeRemaining] = useState(0);
  const [countdownTick, setCountdownTick] = useState(0);
  const timerIntervalRef = useRef(null);
  const autoPickLockRef = useRef({
    expiresAt: null,
    inFlight: false,
    retryAfter: 0,
  });
  const resumeLockRef = useRef({
    expiresAt: null,
    inFlight: false,
    retryAfter: 0,
  })

  // Pick submission state
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPauseSubmitting, setIsPauseSubmitting] = useState(false);

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [conferenceFilter, setConferenceFilter] = useState('all');

  // Mobile tab state
  const [mobileTab, setMobileTab] = useState('teams');

  // Channel ref for cleanup
  const channelRef = useRef(null);
  const fetchedLeagueRef = useRef(null);

  const rawPlayers = useMemo(() => pool.players || [], [pool.players]);
  const isAdmin = pool.userRole === 'admin';

  // --- DATA LOADING ---

  // Load pool data on mount
  useEffect(() => {
    if (!poolId || !isLoaded || !user) return;

    const loadPool = async () => {
      try {
        const token = await getToken();
        await dispatch(fetchPoolByIdAsync({ poolId, token })).unwrap();
      } catch (err) {
        console.error('LiveDraftPage: Failed to load pool:', err);
      }
    };

    loadPool();
  }, [poolId, isLoaded, user?.id, dispatch, getToken]);

  // Load draft session and picks on mount
  useEffect(() => {
    if (!poolId || !isLoaded || !user) return;

    const loadDraftData = async () => {
      try {
        const token = await getToken();
        const session = await getDraftByPool(poolId, token);

        if (!session) {
          navigate(`/lobby/${poolId}`);
          return;
        }

        if (session.status === 'pre_draft') {
          navigate(`/lobby/${poolId}`);
          return;
        }

        if (session.status === 'completed') {
          navigate('/pool-home');
          return;
        }

        setDraftSession(session);
        dispatch(setSessionId(session.id));

        if (session.pick_order) {
          dispatch(setPickOrder(session.pick_order));
        }

        dispatch(setCurrentPickIndex(session.current_pick_index || 0));

        // Load existing picks
        const existingPicks = await getDraftPicks(session.id, token);
        setPicks(existingPicks || []);

        setLoading(false);
      } catch (err) {
        console.error('LiveDraftPage: Failed to load draft session:', err);
        setLoading(false);
      }
    };

    loadDraftData();
  }, [poolId, isLoaded, user?.id, getToken, dispatch, navigate]);

  // Load all teams for the pool's league
  useEffect(() => {
    if (!pool.league) return;
    if (fetchedLeagueRef.current === pool.league && allTeams.length > 0) return;

    const loadTeams = async () => {
      try {
        const teams = await getAllTeams(pool.league);
        if (teams) setAllTeams(teams);
      } catch (err) {
        console.error('LiveDraftPage: Failed to load teams:', err);
      }
    };

    loadTeams();
  }, [pool.league, allTeams.length, getAllTeams]);

  // --- REAL-TIME SUBSCRIPTIONS ---

  useEffect(() => {
    if (!poolId || !isLoaded || !user || !draftSession?.id) return;

    const channel = supabase.channel(`draft-${poolId}`, {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    channelRef.current = channel;

    channel
      // Presence sync
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        setOnlineUsers(state);
      })
      // Broadcast: pause or resume
      .on('broadcast', { event: 'draft_session_updated' }, ({ payload }) => {
        if (!payload?.session) return;

        setDraftSession(payload.session);
        dispatch(
          setCurrentPickIndex(payload.session.current_pick_index || 0),
        );

        if (payload.session.status === 'completed') {
          navigate('/pool-home');
        }
      })
      // Broadcast: pick made
      .on('broadcast', { event: 'pick_made' }, ({ payload }) => {
        if (payload?.pick) {
          setPicks((prev) => {
            if (prev.some((p) => p.pick_number === payload.pick.pick_number)) {
              return prev;
            }
            return [...prev, payload.pick].sort(
              (a, b) => a.pick_number - b.pick_number,
            );
          });
        }
        if (payload?.session) {
          setDraftSession(payload.session);
          dispatch(
            setCurrentPickIndex(payload.session.current_pick_index || 0),
          );
          if (payload.session.status === 'completed') {
            navigate('/pool-home');
          }
        }
      })
      // Postgres changes: draft_sessions updates
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'draft_sessions',
          filter: `id=eq.${draftSession.id}`,
        },
        (payload) => {
          const updated = payload.new;
          if (!updated) return;

          setDraftSession(updated);
          dispatch(setCurrentPickIndex(updated.current_pick_index || 0));

          if (updated.status === 'completed') {
            navigate('/pool-home');
          }
        },
      )
      // Postgres changes: draft_picks inserts
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'draft_picks',
          filter: `session_id=eq.${draftSession.id}`,
        },
        (payload) => {
          const newPick = payload.new;
          if (!newPick) return;

          setPicks((prev) => {
            if (prev.some((p) => p.pick_number === newPick.pick_number)) {
              return prev;
            }
            return [...prev, newPick].sort(
              (a, b) => a.pick_number - b.pick_number,
            );
          });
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
    draftSession?.id,
    dispatch,
    navigate,
  ]);

  // --- TIMER LOGIC ---

  const expiresAtTimestamp =
    draftSession?.expires_at || draftSession?.settings?.expires_at;

  const isPaused = draftSession?.status === "paused";
  const pauseExpiresAt = draftSession?.pause_expires_at ?? null;
  const startsAt = draftSession?.settings?.startsAt ?? null;
  const startCountdown = (() => {
    void countdownTick;
    if (!startsAt || draftSession?.status !== 'drafting') return 0;
    const remainingMs = new Date(startsAt).getTime() - Date.now();
    if (Number.isNaN(remainingMs)) return 0;
    return Math.max(0, Math.ceil(remainingMs / 1000));
  })();
  const isStartCountdown = startCountdown > 0;

  const triggerAutoPick = useCallback(async () => {
    if (!draftSession?.id || !expiresAtTimestamp) return;

    const lock = autoPickLockRef.current;
    if (lock.inFlight) return;
    if (lock.expiresAt === expiresAtTimestamp) return;
    if (Date.now() < lock.retryAfter) return;

    lock.inFlight = true;
    lock.expiresAt = expiresAtTimestamp;

    const deadlineMoved = (session) => {
      if (!session) return false;
      const nextDeadline = session.expires_at
        ? new Date(session.expires_at).getTime()
        : null;
      const previousDeadline = new Date(expiresAtTimestamp).getTime();
      if (Number.isNaN(nextDeadline) || Number.isNaN(previousDeadline)) {
        return false;
      }
      return nextDeadline !== previousDeadline;
    };

    const applyDraftUpdate = (session, pick) => {
      if (session) {
        setDraftSession(session);
        dispatch(setCurrentPickIndex(session.current_pick_index || 0));
        if (session.status === 'completed') {
          navigate('/pool-home');
        }
      }
      if (pick) {
        setPicks((prev) => {
          if (prev.some((p) => p.pick_number === pick.pick_number)) {
            return prev;
          }
          return [...prev, pick].sort((a, b) => a.pick_number - b.pick_number);
        });
      }
    };

    const broadcastPick = (session, pick) => {
      if (!session || !channelRef.current) return;
      channelRef.current.send({
        type: 'broadcast',
        event: 'pick_made',
        payload: { pick, session },
      });
    };

    try {
      const token = await getToken();
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/draft/auto-pick`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId: draftSession.id }),
        },
      );

      const data = await response.json().catch(() => null);
      const session = data?.updatedDraft;
      const turnAdvanced = deadlineMoved(session);

      if (
        response.ok &&
        data?.message === 'Auto-pick executed successfully' &&
        session
      ) {
        applyDraftUpdate(session, data?.pick);
        broadcastPick(session, data?.pick);
        return;
      }

      if (turnAdvanced) {
        applyDraftUpdate(session, data?.pick);
        broadcastPick(session, data?.pick);
        return;
      }

      const latest = await getDraft(draftSession.id, token).catch(() => null);
      if (latest && deadlineMoved(latest)) {
        const latestPicks = await getDraftPicks(draftSession.id, token).catch(
          () => null,
        );
        const newestPick = latestPicks?.[latestPicks.length - 1] ?? null;
        applyDraftUpdate(latest, null);
        if (latestPicks) setPicks(latestPicks);
        broadcastPick(latest, newestPick);
        return;
      }

      lock.expiresAt = null;
      lock.retryAfter = Date.now() + 5000;
    } catch (err) {
      console.error('Auto-pick failed:', err);
      lock.expiresAt = null;
      lock.retryAfter = Date.now() + 5000;
    } finally {
      lock.inFlight = false;
    }
  }, [draftSession?.id, expiresAtTimestamp, getToken, dispatch, navigate]);

  const triggerAutoResume = useCallback(async () => {
    if (!draftSession?.id || !pauseExpiresAt) return;

    const lock = resumeLockRef.current;
    if (lock.inFlight) return;
    if (lock.expiresAt === pauseExpiresAt) return;
    if (Date.now() < lock.retryAfter) return;

    lock.inFlight = true;
    lock.expiresAt = pauseExpiresAt;

    try {
      const token = await getToken();
      const updated = await resumeDraft(draftSession.id, token);
      if (updated) {
        setDraftSession(updated);
        if (channelRef.current) {
          channelRef.current.send({
            type: 'broadcast',
            event: 'draft_session_updated',
            payload: { session: updated },
          });
        }
      }
    } catch (err) {
      console.error('Auto-resume failed:', err)
      lock.expiresAt = null;
      lock.retryAfter = Date.now() + 5000;
    } finally {
      lock.inFlight = false;
    }
  }, [draftSession?.id, pauseExpiresAt])

  useEffect(() => {
    if (isPaused) {
      setTimeRemaining(draftSession?.paused_remaining_seconds ?? 0);

      if (!pauseExpiresAt) return;

      const updatePauseTimer = () => {
        const expiresAt = new Date(pauseExpiresAt).getTime();
        const now = Date.now();
        setPauseTimeRemaining(Math.max(0, Math.ceil((expiresAt - now) / 1000)));

        const resumeDelay = isAdmin ? 0 : 3000;
        if (now >= expiresAt + resumeDelay) triggerAutoResume(); 
      };

      updatePauseTimer();
      timerIntervalRef.current = setInterval(updatePauseTimer, 1000);

      return () => {
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
      };
    }

    setPauseTimeRemaining(0);

    if (!expiresAtTimestamp || draftSession?.status !== 'drafting') {
      setTimeRemaining(0);
      return;
    }

    const updateTimer = () => {
      const now = Date.now();
      if (startsAt) {
        const startsAtMs = new Date(startsAt).getTime();
        if (!Number.isNaN(startsAtMs) && now < startsAtMs) {
          setTimeRemaining(draftSession?.settings?.timePerPick || 60);
          return;
        }
      }

      const expiresAt = new Date(expiresAtTimestamp).getTime();
      const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
      setTimeRemaining(remaining);
      const autoPickDelay = isAdmin ? 0 : 3000;
      if (now >= expiresAt + autoPickDelay && draftSession?.id) {
        triggerAutoPick();
      }
    };

    updateTimer();
    timerIntervalRef.current = setInterval(updateTimer, 1000);

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };    
}, [
  isPaused,
  pauseExpiresAt,
  draftSession?.paused_remaining_seconds,
  draftSession?.status,
  draftSession?.id,
  expiresAtTimestamp,
  startsAt,
  draftSession?.settings?.timePerPick,
  isAdmin,
  triggerAutoPick,
  triggerAutoResume,
])

  useEffect(() => {
    if (!startsAt || draftSession?.status !== 'drafting') return;

    const startsAtMs = new Date(startsAt).getTime();
    if (Number.isNaN(startsAtMs) || Date.now() >= startsAtMs) return;

    const intervalId = setInterval(() => {
      setCountdownTick((tick) => tick + 1);
      if (Date.now() >= startsAtMs) clearInterval(intervalId);
    }, 250);

    return () => clearInterval(intervalId);
  }, [startsAt, draftSession?.status]);

  // --- DERIVED DATA ---

  const pickOrder = draftSession?.pick_order || draft.pickOrder || [];
  const currentPickIndex =
    draftSession?.current_pick_index ?? draft.currentPickIndex ?? 0;
  const totalPicks = pickOrder.length;
  const totalRounds = draftSession?.settings?.teamsPerPlayer || 3;
  const numPlayers = rawPlayers.length || 1;

  const currentPlayerId = pickOrder[currentPickIndex];
  const currentRound = Math.floor(currentPickIndex / numPlayers) + 1;
  const currentPickNum = currentPickIndex + 1;

  // Map player IDs to player objects
  const playerMap = useMemo(() => {
    const map = new Map();
    rawPlayers.forEach((p) => {
      const pid = p.id || p.player_id;
      if (pid) map.set(pid, p);
    });
    return map;
  }, [rawPlayers]);

  // Find current player object
  const currentPlayer = currentPlayerId ? playerMap.get(currentPlayerId) : null;

  // Is it the current user's turn?
  const isMyTurn = useMemo(() => {
    if (!currentPlayerId || !user) return false;
    const currentPlayerObj = playerMap.get(currentPlayerId);
    if (!currentPlayerObj) return false;
    const pUserId =
      currentPlayerObj.userId ||
      currentPlayerObj.user_id ||
      currentPlayerObj.clerkId;
    return pUserId === user.id;
  }, [currentPlayerId, playerMap, user]);

  // Set of picked team keys
  const pickedTeamKeys = useMemo(() => {
    return new Set(picks.map((p) => p.team_key));
  }, [picks]);

  // Available teams (not yet picked)
  const availableTeams = useMemo(() => {
    return allTeams.filter((t) => !pickedTeamKeys.has(t.key));
  }, [allTeams, pickedTeamKeys]);

  // Filtered teams based on search and conference filter
  const filteredTeams = useMemo(() => {
    let result = availableTeams;

    if (conferenceFilter !== 'all') {
      result = result.filter((t) => {
        const conf =
          t?.conference || t?.conf || t?.conferenceName || t?.conference_name;
        return conf === conferenceFilter;
      });
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter((t) => {
        const fullName = `${t.city} ${t.name}`.toLowerCase();
        const div = (t?.division || t?.div || '').toLowerCase();
        return fullName.includes(query) || div.includes(query);
      });
    }

    return result;
  }, [availableTeams, conferenceFilter, searchQuery]);

  // Group filtered teams by conference/division
  const groupedTeams = useMemo(() => {
    const conferenceMap = new Map();

    for (const t of filteredTeams) {
      const conf =
        t?.conference ||
        t?.conf ||
        t?.conferenceName ||
        t?.conference_name ||
        'Other';

      if (!conferenceMap.has(conf)) {
        conferenceMap.set(conf, new Map());
      }

      const div =
        t?.division || t?.div || t?.divisionName || t?.division_name || 'Other';

      const divisionMap = conferenceMap.get(conf);
      if (!divisionMap.has(div)) {
        divisionMap.set(div, []);
      }
      divisionMap.get(div).push(t);
    }

    // Sort teams within each division
    conferenceMap.forEach((divisionMap) => {
      divisionMap.forEach((teams) => {
        teams.sort((a, b) =>
          `${a.city} ${a.name}`.localeCompare(`${b.city} ${b.name}`),
        );
      });
    });

    const preferredOrder = ['AFC', 'NFC'];
    const divisionOrder = ['East', 'North', 'South', 'West'];

    const conferences = Array.from(conferenceMap.entries()).map(
      ([name, divisionMap]) => {
        const divisions = Array.from(divisionMap.entries()).map(
          ([divName, teams]) => ({
            name: divName,
            teams,
          }),
        );

        divisions.sort((a, b) => {
          const ia = divisionOrder.indexOf(a.name);
          const ib = divisionOrder.indexOf(b.name);
          const ra = ia === -1 ? 999 : ia;
          const rb = ib === -1 ? 999 : ib;
          if (ra !== rb) return ra - rb;
          return a.name.localeCompare(b.name);
        });

        return { name, divisions };
      },
    );

    conferences.sort((a, b) => {
      const ia = preferredOrder.indexOf(a.name);
      const ib = preferredOrder.indexOf(b.name);
      const ra = ia === -1 ? 999 : ia;
      const rb = ib === -1 ? 999 : ib;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });

    return conferences;
  }, [filteredTeams]);

  // My picks (picks made by the current user)
  const myPicks = useMemo(() => {
    if (!user) return [];
    return picks.filter((pick) => {
      const player = playerMap.get(pick.player_id);
      if (!player) return false;
      const pUserId = player.userId || player.user_id || player.clerkId;
      return pUserId === user.id;
    });
  }, [picks, playerMap, user]);

  // Online count
  const onlineCount = useMemo(() => {
    return rawPlayers.filter((p) => {
      const pUserId = p.userId || p.user_id || p.clerkId;
      return !!(pUserId && onlineUsers[pUserId]);
    }).length;
  }, [rawPlayers, onlineUsers]);

  // Draft progress
  const progressPercent =
    totalPicks > 0 ? Math.round((picks.length / totalPicks) * 100) : 0;

  // Draft order queue (previous, current, upcoming)
  const draftOrderQueue = useMemo(() => {
    const queue = [];
    const windowSize = 5;
    const startIndex = Math.max(0, currentPickIndex - 2);

    for (
      let i = startIndex;
      i < Math.min(totalPicks, currentPickIndex + windowSize);
      i++
    ) {
      const pid = pickOrder[i];
      const player = pid ? playerMap.get(pid) : null;
      const pick = picks.find((p) => p.pick_number === i + 1);

      queue.push({
        pickIndex: i,
        pickNumber: i + 1,
        player,
        pick,
        isCurrent: i === currentPickIndex,
        isPast: i < currentPickIndex,
        isUpNext: i === currentPickIndex + 1,
        round: Math.floor(i / numPlayers) + 1,
      });
    }
    return queue;
  }, [pickOrder, playerMap, picks, currentPickIndex, totalPicks, numPlayers]);

  // My next pick info
  const myNextPick = useMemo(() => {
    if (!user) return null;
    for (let i = currentPickIndex; i < totalPicks; i++) {
      const pid = pickOrder[i];
      const player = pid ? playerMap.get(pid) : null;
      if (!player) continue;
      const pUserId = player.userId || player.user_id || player.clerkId;
      if (pUserId === user.id) {
        return {
          pickIndex: i,
          pickNumber: i + 1,
          round: Math.floor(i / numPlayers) + 1,
          picksAway: i - currentPickIndex,
        };
      }
    }
    return null;
  }, [pickOrder, playerMap, user, currentPickIndex, totalPicks, numPlayers]);

  // Draft board data: for each player, their picks by round
  const draftBoardData = useMemo(() => {
    return rawPlayers.map((player) => {
      const pid = player.id || player.player_id;
      const playerPicks = picks.filter((p) => p.player_id === pid);
      const rounds = [];
      for (let r = 0; r < totalRounds; r++) {
        const roundPick = playerPicks.find((pick) => {
          const pickRound = Math.floor((pick.pick_number - 1) / numPlayers);
          return pickRound === r;
        });
        rounds.push(roundPick || null);
      }
      const pUserId = player.userId || player.user_id || player.clerkId;
      return {
        player,
        rounds,
        isCurrentUser: pUserId === user?.id,
        isCurrentPicker: pid === currentPlayerId,
      };
    });
  }, [rawPlayers, picks, totalRounds, numPlayers, user, currentPlayerId]);

  // --- ACTIONS ---

  const handleSelectTeam = (team) => {
    if (!isMyTurn || isSubmitting || isPaused || isStartCountdown) return;
    setSelectedTeam(team);
  };

  const handleLockInPick = async () => {
    if (
      !selectedTeam ||
      !isMyTurn ||
      !draftSession?.id ||
      isSubmitting ||
      isPaused ||
      isStartCountdown
    )
      return;

    setIsSubmitting(true);
    try {
      const token = await getToken();
      const result = await makePick(draftSession.id, selectedTeam.key, token);

      // Optimistically update local state
      if (result?.pick) {
        setPicks((prev) => {
          if (prev.some((p) => p.pick_number === result.pick.pick_number)) {
            return prev;
          }
          return [...prev, result.pick].sort(
            (a, b) => a.pick_number - b.pick_number,
          );
        });
      }

      if (result?.updatedDraft) {
        setDraftSession(result.updatedDraft);
        dispatch(
          setCurrentPickIndex(result.updatedDraft.current_pick_index || 0),
        );
      }

      // Broadcast pick to other clients
      if (channelRef.current) {
        channelRef.current.send({
          type: 'broadcast',
          event: 'pick_made',
          payload: {
            pick: result?.pick,
            session: result?.updatedDraft,
          },
        });
      }

      setSelectedTeam(null);
    } catch (err) {
      console.error('Failed to make pick:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePause = async () => {
    if (!draftSession?.id || isPauseSubmitting || isStartCountdown) return;
    setIsPauseSubmitting(true);
    try {
      const token = await getToken();
      const updated = isPaused
        ? await resumeDraft(draftSession.id, token)
        : await pauseDraft(draftSession.id, token);
      setDraftSession(updated);

      if (updated && channelRef.current) {
        channelRef.current.send({
          type: 'broadcast',
          event: 'draft_session_updated',
          payload: { session: updated },
        });
      }
    } catch (err) {
      console.error('Failed to update pause state:', err);
    } finally {
      setIsPauseSubmitting(false);
    }
  };

  // Format timer as M:SS
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const isTimerUrgent = !isPaused && timeRemaining <= 10 && timeRemaining > 0;

  // Team logo URL helper
  const baseUrl = import.meta.env.VITE_BASE_PATH || '/wizpool-app/';
  const getTeamLogo = (teamKey) => {
    if (!teamKey) return null;
    return `${baseUrl}${pool.league}-logos/${teamKey.toLowerCase()}-logo.png`;
  };

  // Team badge background color (subtle tint based on team key hash)
  const getTeamBgColor = useCallback((teamKey) => {
    if (!teamKey) return 'rgba(255,255,255,0.05)';
    return 'rgba(255,255,255,0.06)';
  }, []);

  // Team badge text color
  const getTeamTextColor = useCallback((teamKey) => {
    if (!teamKey) return '#6B7280';
    return '#D1D5DB';
  }, []);

  // Find team object by key
  const getTeamByKey = useCallback(
    (key) => allTeams.find((t) => t.key === key),
    [allTeams],
  );

  // Conference counts for filter buttons
  const conferenceCounts = useMemo(() => {
    const counts = { all: availableTeams.length };
    availableTeams.forEach((t) => {
      const conf =
        t?.conference ||
        t?.conf ||
        t?.conferenceName ||
        t?.conference_name ||
        'Other';
      counts[conf] = (counts[conf] || 0) + 1;
    });
    return counts;
  }, [availableTeams]);

  if (loading || !isLoaded) {
    return <LoadingOverlay />;
  }

  return (
    <div className={classes.draftContainer}>
      {/* Top Navigation & Progress Header */}
      <div className={classes.topHeader}>
        <div className={classes.headerLeft}>
          <button
            className={classes.lobbyBtn}
            onClick={() => navigate(`/lobby/${poolId}`)}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            <span>Lobby</span>
          </button>
          <div className={classes.headerDivider} />
          <div className={classes.poolInfo}>
            <span className={classes.poolName}>{pool.name}</span>
            {pool.league && (
              <span className={classes.leagueBadge}>{pool.league}</span>
            )}
            {isAdmin && (
              <span className={classes.commissionerChip}>Commissioner</span>
            )}
          </div>
        </div>

        <div className={classes.headerCenter}>
          <div className={classes.roundInfo}>
            <span className={classes.roundDot} />
            <span className={classes.roundText}>
              Round {currentRound} of {totalRounds}
            </span>
            <span className={classes.bullet}>•</span>
            <span className={classes.pickText}>
              Pick {currentPickNum} of {totalPicks}
            </span>
          </div>
          <div className={classes.progressBar}>
            <div
              className={classes.progressBarFill}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className={classes.progressText}>
            {progressPercent}% Complete
          </span>
        </div>

        <div className={classes.headerRight}>
          <div className={classes.connectionInfo}>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#10B981"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a5 5 0 0 1 0 7.75" />
            </svg>
            <span className={classes.connectedCount}>
              {onlineCount}/{rawPlayers.length}
            </span>
            <span className={classes.connectedLabel}>Connected</span>
          </div>
        </div>
      </div>

      {/* Horizontal Draft Order Queue */}
      <div className={classes.orderQueue}>
        <div className={classes.orderQueueLabel}>
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#6768A9"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          <span className={classes.orderQueueText}>Draft Order</span>
        </div>
        <div className={classes.orderQueueScroll}>
          {draftOrderQueue.map((item) => {
            const pUserId =
              item.player?.userId ||
              item.player?.user_id ||
              item.player?.clerkId;
            const isMe = pUserId === user?.id;
            const teamObj = item.pick ? getTeamByKey(item.pick.team_key) : null;

            return (
              <div
                key={item.pickIndex}
                className={classNames(classes.queueItem, {
                  [classes.queueItemCurrent]: item.isCurrent,
                  [classes.queueItemPast]: item.isPast,
                  [classes.queueItemUpNext]: item.isUpNext,
                })}
              >
                <span className={classes.queuePickNum}>#{item.pickNumber}</span>
                <span
                  className={classNames(classes.queuePlayerName, {
                    [classes.queuePlayerNameCurrent]: item.isCurrent,
                  })}
                >
                  {item.player?.name || 'Unknown'}
                  {isMe && ' (You)'}
                </span>
                {item.pick && (
                  <span className={classes.queuePickBadge}>
                    {item.pick.team_key} ✓
                  </span>
                )}
                {item.isCurrent && (
                  <span className={classes.onClockBadge}>
                    {isPaused
                      ? 'PAUSED'
                      : `ON CLOCK (${formatTime(timeRemaining)})`}
                  </span>
                )}
                {item.isUpNext && (
                  <span className={classes.upNextBadge}>UP NEXT</span>
                )}
              </div>
            );
          })}
        </div>
        {myNextPick && (
          <div className={classes.myNextPickInfo}>
            <span className={classes.myNextPickLabel}>Your Next Pick:</span>
            <span className={classes.myNextPickDetail}>
              Rd {myNextPick.round} • Pick #{myNextPick.pickNumber}
            </span>
            <span className={classes.myNextPickAway}>
              (in {myNextPick.picksAway} picks)
            </span>
          </div>
        )}
      </div>

      {/* Desktop 3-Column Layout */}
      <div className={classes.mainGrid}>
        {/* Left Column: Active Picker & My Roster */}
        <div
          className={classes.leftColumn}
          data-tab="roster"
          data-active={mobileTab === 'roster'}
        >
          {/* Active Picker Card */}
          <div className={classes.activePickerCard}>
            <div className={classes.activePickerHeader}>
              <div className={classes.activePickerInfo}>
                <span className={classes.activePickerLabel}>
                  {isPaused
                    ? 'Draft Paused'
                    : isMyTurn
                      ? "You're On The Clock"
                      : 'On The Clock'}
                </span>
                <span className={classes.activePickerName}>
                  {currentPlayer?.name || 'Unknown'}
                </span>
              </div>
              <span className={classes.activePickNumber}>
                Pick #{currentPickNum}
              </span>
            </div>

            <div className={classes.timerSection}>
              <span className={classes.timerLabel}>
                {isPaused ? 'Paused' : 'Time Remaining'}
              </span>
              <span
                className={classNames(classes.timerDisplay, {
                  [classes.timerUrgent]: isTimerUrgent,
                  [classes.timerExpired]: !isPaused && timeRemaining === 0,
                })}
              >
                {formatTime(timeRemaining)}
              </span>
              {isPaused && (
                <span className={classes.pauseResumeLabel}>
                  Resumes in {formatTime(pauseTimeRemaining)}
                </span>
              )}
            </div>

            {isAdmin && (draftSession?.status === 'drafting' || isPaused) && (
              <button
                className={classes.pauseBtn}
                onClick={handleTogglePause}
                disabled={isPauseSubmitting || isStartCountdown}
              >
                {isPauseSubmitting
                  ? isPaused
                    ? 'Resuming...'
                    : 'Pausing...'
                  : isPaused
                    ? 'Resume draft'
                    : 'Pause draft'}
              </button>
            )}

            {isMyTurn && selectedTeam ? (
              <div className={classes.selectedTeamPreview}>
                <span className={classes.selectedTeamLabel}>
                  Ready to Lock In:
                </span>
                <div className={classes.selectedTeamInfo}>
                  <div className={classes.selectedTeamLogo}>
                    {selectedTeam.key}
                  </div>
                  <span className={classes.selectedTeamName}>
                    {selectedTeam.city} {selectedTeam.name}
                  </span>
                </div>
              </div>
            ) : null}

            {isPaused ? (
              <div className={classes.waitingBtn}>Draft paused</div>
            ) : isMyTurn ? (
              <button
                className={classNames(classes.lockInBtn, {
                  [classes.lockInBtnDisabled]: !selectedTeam || isSubmitting,
                })}
                onClick={handleLockInPick}
                disabled={!selectedTeam || isSubmitting || isStartCountdown}
              >
                {isSubmitting
                  ? 'Locking in...'
                  : selectedTeam
                    ? `Lock In ${selectedTeam.city} ${selectedTeam.name}`
                    : 'Select a team below'}
              </button>
            ) : (
              <div className={classes.waitingBtn}>
                Waiting for {currentPlayer?.name || 'picker'}...
              </div>
            )}
          </div>

          {/* My Roster Card */}
          <div className={classes.myRosterCard}>
            <div className={classes.myRosterHeader}>
              <span className={classes.myRosterTitle}>
                My Roster{user?.firstName ? ` (${user.firstName})` : ''}
              </span>
              <span className={classes.myRosterCount}>
                {myPicks.length} of {totalRounds} Teams
              </span>
            </div>
            <div className={classes.myRosterList}>
              {Array.from({ length: totalRounds }).map((_, roundIdx) => {
                const pick = myPicks[roundIdx];
                const team = pick ? getTeamByKey(pick.team_key) : null;
                const logoSrc = team ? getTeamLogo(team.key) : null;

                return (
                  <div key={roundIdx} className={classes.myRosterItem}>
                    <div className={classes.myRosterTeamInfo}>
                      <div className={classes.myRosterTeamLogo}>
                        {team ? (
                          <img
                            src={logoSrc}
                            alt={`${team.city} ${team.name}`}
                            className={classes.teamLogoImg}
                            loading="lazy"
                          />
                        ) : (
                          <span className={classes.emptySlotNum}>
                            #{roundIdx + 1}
                          </span>
                        )}
                      </div>
                      <div className={classes.myRosterTeamMeta}>
                        <span className={classes.myRosterTeamName}>
                          {team ? `${team.city} ${team.name}` : 'Empty Slot'}
                        </span>
                        <span className={classes.myRosterPickInfo}>
                          Round {roundIdx + 1}
                          {pick && ` • Pick #${pick.pick_number}`}
                        </span>
                      </div>
                    </div>
                    <span className={classes.myRosterRoundLabel}>
                      Round {roundIdx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Middle Column: Available Teams */}
        <div
          className={classes.middleColumn}
          data-tab="teams"
          data-active={mobileTab === 'teams'}
        >
          <div className={classes.teamsHeader}>
            <input
              type="text"
              className={classes.searchInput}
              placeholder="Search available teams, divisions, records..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div className={classes.filterPills}>
              <button
                className={classNames(classes.filterPill, {
                  [classes.filterPillActive]: conferenceFilter === 'all',
                })}
                onClick={() => setConferenceFilter('all')}
              >
                All Teams ({conferenceCounts.all || 0} Left)
              </button>
              {conferenceCounts.AFC !== undefined && (
                <button
                  className={classNames(classes.filterPill, {
                    [classes.filterPillActive]: conferenceFilter === 'AFC',
                  })}
                  onClick={() => setConferenceFilter('AFC')}
                >
                  AFC ({conferenceCounts.AFC})
                </button>
              )}
              {conferenceCounts.NFC !== undefined && (
                <button
                  className={classNames(classes.filterPill, {
                    [classes.filterPillActive]: conferenceFilter === 'NFC',
                  })}
                  onClick={() => setConferenceFilter('NFC')}
                >
                  NFC ({conferenceCounts.NFC})
                </button>
              )}
            </div>
          </div>

          <div className={classes.teamsList}>
            {filteredTeams.length === 0 ? (
              <div className={classes.teamsEmpty}>
                No teams match your search.
              </div>
            ) : (
              groupedTeams.map((conference) => (
                <div key={conference.name} className={classes.conferenceGroup}>
                  {conference.divisions.map((division) => (
                    <div
                      key={`${conference.name}-${division.name}`}
                      className={classes.divisionGroup}
                    >
                      <h4 className={classes.divisionTitle}>
                        {conference.name} {division.name}
                      </h4>
                      <div className={classes.divisionTeams}>
                        {division.teams.map((team) => {
                          const logoSrc = getTeamLogo(team.key);
                          const isSelected = selectedTeam?.key === team.key;

                          return (
                            <button
                              key={team.key}
                              type="button"
                              className={classNames(classes.teamCard, {
                                [classes.teamCardSelected]: isSelected,
                                [classes.teamCardDisabled]: !isMyTurn || isStartCountdown,
                              })}
                              onClick={() => handleSelectTeam(team)}
                              disabled={!isMyTurn || isSubmitting || isStartCountdown}
                            >
                              <div className={classes.teamCardLogo}>
                                <img
                                  src={logoSrc}
                                  alt={`${team.city} ${team.name}`}
                                  className={classes.teamLogoImg}
                                  loading="lazy"
                                />
                              </div>
                              <div className={classes.teamCardInfo}>
                                <span className={classes.teamCardName}>
                                  {team.city} {team.name}
                                </span>
                                <span className={classes.teamCardMeta}>
                                  {conference.name} {division.name}
                                </span>
                              </div>
                              {isSelected && (
                                <span className={classes.teamCardCheck}>✓</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Live Draft Board */}
        <div
          className={classes.rightColumn}
          data-tab="board"
          data-active={mobileTab === 'board'}
        >
          <div className={classes.boardHeader}>
            <span className={classes.boardTitle}>Live Draft Board</span>
            <span className={classes.boardSubtitle}>
              {rawPlayers.length} Managers • {totalRounds} Rounds
            </span>
          </div>

          <div className={classes.boardTable}>
            <div className={classes.boardTableHeader}>
              <span className={classes.boardColManager}>Manager</span>
              {Array.from({ length: totalRounds }).map((_, idx) => (
                <span key={idx} className={classes.boardColRound}>
                  Rd {idx + 1}
                </span>
              ))}
            </div>
            <div className={classes.boardTableBody}>
              {draftBoardData.map((row) => {
                const pUserId =
                  row.player.userId || row.player.user_id || row.player.clerkId;
                const isOnline = !!(pUserId && onlineUsers[pUserId]);

                return (
                  <div
                    key={row.player.id || row.player.player_id}
                    className={classNames(classes.boardRow, {
                      [classes.boardRowCurrent]: row.isCurrentPicker,
                      [classes.boardRowMe]: row.isCurrentUser,
                    })}
                  >
                    <div className={classes.boardCellManager}>
                      <span className={classes.boardManagerName}>
                        {row.player.name}
                      </span>
                      {row.isCurrentUser && (
                        <span className={classes.boardYouTag}>YOU</span>
                      )}
                      {row.isCurrentPicker && (
                        <span className={classes.boardNowTag}>NOW</span>
                      )}
                    </div>
                    {row.rounds.map((roundPick, roundIdx) => {
                      const team = roundPick
                        ? getTeamByKey(roundPick.team_key)
                        : null;

                      return (
                        <div
                          key={roundIdx}
                          className={classNames(classes.boardCellRound, {
                            [classes.boardCellPicking]:
                              row.isCurrentPicker &&
                              roundIdx ===
                                Math.floor(currentPickIndex / numPlayers),
                          })}
                        >
                          {team ? (
                            <span
                              className={classes.boardTeamBadge}
                              style={{
                                backgroundColor: getTeamBgColor(team.key),
                                color: getTeamTextColor(team.key),
                              }}
                            >
                              {team.key}
                            </span>
                          ) : row.isCurrentPicker &&
                            roundIdx ===
                              Math.floor(currentPickIndex / numPlayers) ? (
                            <span className={classes.boardPickingText}>
                              PICKING
                            </span>
                          ) : (
                            <span className={classes.boardEmptySlot}>—</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Tab Bar */}
      <div className={classes.mobileTabBar}>
        <button
          className={classNames(classes.mobileTab, {
            [classes.mobileTabActive]: mobileTab === 'teams',
          })}
          onClick={() => setMobileTab('teams')}
        >
          Teams Left ({availableTeams.length})
        </button>
        <button
          className={classNames(classes.mobileTab, {
            [classes.mobileTabActive]: mobileTab === 'roster',
          })}
          onClick={() => setMobileTab('roster')}
        >
          My Roster ({myPicks.length}/{totalRounds})
        </button>
        <button
          className={classNames(classes.mobileTab, {
            [classes.mobileTabActive]: mobileTab === 'board',
          })}
          onClick={() => setMobileTab('board')}
        >
          Board ({rawPlayers.length})
        </button>
      </div>

      {isStartCountdown && (
        <div
          className={classes.startCountdownOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="draft-start-countdown-title"
        >
          <div className={classes.startCountdownCard}>
            <span className={classes.startCountdownLabel}>Live draft</span>
            <h2
              id="draft-start-countdown-title"
              className={classes.startCountdownTitle}
            >
              Draft starting
            </h2>
            <span className={classes.startCountdownTime}>
              {formatTime(startCountdown)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

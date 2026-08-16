import { useEffect, useState } from 'react';
import classes from './LiveDraftLobby.module.css';
import classNames from 'classnames';
import { useSelector, useDispatch } from 'react-redux';
import { useParams } from 'react-router-dom';
import { supabase } from '../config/supabaseClient';
import { useUser, useAuth } from '@clerk/clerk-react';
import { fetchPoolByIdAsync } from '../state/poolSlice';

export default function LiveDraftLobby() {
  const { poolId } = useParams();
  const dispatch = useDispatch();
  const { getToken } = useAuth();
  const pool = useSelector((state) => state.pool);
  const { user, isLoaded } = useUser();
  const [onlineUsers, setOnlineUsers] = useState({});
  const { players = [] } = pool;

  // Always fetch fresh complete pool data for this poolId on mount
  useEffect(() => {
    if (!poolId || !isLoaded || !user) return;

    const loadPool = async () => {
      try {
        const token = await getToken();
        await dispatch(fetchPoolByIdAsync({ poolId, token })).unwrap();
      } catch (error) {
        console.error('Lobby: Failed to fetch fresh pool data:', error);
      }
    };

    loadPool();
  }, [poolId, isLoaded, user?.id, dispatch, getToken]);

  /*
    ToD
    Player List: Need to fetch and display all players in the pool, mapping them against the onlineUsers state to show who is currently in the lobby.
    Draft Settings: Need to display the draft configuration. This should be read-only for regular players and editable for the admin.
    Start Button: An admin-only "Start Draft" button needs to be added to transition the pool from pre_draft to drafting.
    UI Styling: The component currently only renders a single <h1> and lacks a layout.
   */

  useEffect(() => {
    if (!poolId || !isLoaded || !user) return;

    console.log(`Lobby: Subscribing to lobby-${poolId} as ${user.fullName}`);

    const channel = supabase.channel(`lobby-${poolId}`, {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const newState = channel.presenceState();
        console.log('Lobby: Presence Sync', newState);
        setOnlineUsers(newState);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          console.log('Lobby: Subscribed successfully, tracking...');
          await channel.track({
            userName: user.fullName || 'Anonymous',
            onlineAt: new Date().toISOString(),
          });
        } else {
          console.log('Lobby: Subscription status:', status);
        }
      });

    return () => {
      console.log('Lobby: Unsubscribing');
      channel.unsubscribe();
    };
  }, [poolId, isLoaded, user?.id, user?.fullName]);

  console.log('Lobby Debug:', {
    onlineUsersKeys: Object.keys(onlineUsers),
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      userId: p.userId,
      user_id: p.user_id,
      clerkId: p.clerkId,
    })),
    fullOnlineData: onlineUsers,
  });

  return (
    <div className={classes['lobby-container']}>
      <h1>Draft Lobby: {pool.name}</h1>

      <div className={classes['players-section']}>
        <h2>Players</h2>
        <ul className={classes['players-list']}>
          {players.map((player) => {
            // Check online status directly via Clerk User ID
            const pUserId = player.userId || player.user_id || player.clerkId;
            const isOnline = !!(pUserId && onlineUsers[pUserId]);

            return (
              <li key={player.id} className={classes['player-item']}>
                <div className={classes['player-info']}>
                  <span
                    className={classNames(classes['status-indicator'], {
                      [classes['online']]: isOnline,
                      [classes['offline']]: !isOnline,
                    })}
                  />
                  <span className={classes['player-name']}>{player.name}</span>
                </div>
                <span
                  className={classNames(classes['status-text'], {
                    [classes['online']]: isOnline,
                    [classes['offline']]: !isOnline,
                  })}
                >
                  {isOnline ? 'Online' : 'Offline'}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LiveDraftLobby from '../src/pages/LiveDraftLobby';
import poolReducer from '../src/state/poolSlice';
import draftReducer from '../src/state/draftSlice';

// Mock Clerk hooks
vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({
    user: { id: 'user-1', fullName: 'Danny Simms', firstName: 'Danny' },
    isLoaded: true,
  }),
  useAuth: () => ({
    getToken: vi.fn().mockResolvedValue('test-token'),
  }),
}));

// Mock Supabase
vi.mock('../src/config/supabaseClient', () => {
  const mockChannel = {
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn().mockImplementation((cb) => {
      if (typeof cb === 'function') cb('SUBSCRIBED');
      return mockChannel;
    }),
    unsubscribe: vi.fn(),
    presenceState: vi.fn().mockReturnValue({
      'user-1': [{ userName: 'Danny Simms', userId: 'user-1' }],
      'user-2': [{ userName: 'Sarah Connor', userId: 'user-2' }],
    }),
    track: vi.fn().mockResolvedValue({}),
    send: vi.fn().mockResolvedValue({}),
  };

  return {
    supabase: {
      channel: vi.fn().mockReturnValue(mockChannel),
    },
  };
});

// Mock Draft Service
vi.mock('../src/services/draftService', () => ({
  getDraftByPool: vi.fn().mockResolvedValue({
    id: 'session-123',
    pool_id: 'pool-1',
    status: 'pre_draft',
    pick_sequence: 'snake',
    settings: {
      timePerPick: 60,
      teamsPerPlayer: 3,
      playerOrder: ['p-1', 'p-2', 'p-3'],
    },
  }),
  initDraft: vi.fn().mockResolvedValue({
    id: 'session-123',
    status: 'pre_draft',
    pick_sequence: 'snake',
    settings: { timePerPick: 60, teamsPerPlayer: 3 },
  }),
  updateDraftSettings: vi.fn().mockResolvedValue({
    id: 'session-123',
    status: 'pre_draft',
  }),
  startDraft: vi.fn().mockResolvedValue({
    id: 'session-123',
    status: 'drafting',
  }),
}));

describe('LiveDraftLobby Component', () => {
  let store;

  const mockPoolData = {
    id: 'pool-1',
    name: 'Champions League 2026',
    league: 'epl',
    userRole: 'admin',
    players: [
      { id: 'p-1', name: 'Danny Simms', userId: 'user-1', role: 'admin' },
      { id: 'p-2', name: 'Sarah Connor', userId: 'user-2', role: 'member' },
      { id: 'p-3', name: 'Alex Murphy', userId: 'user-3', role: 'member' },
    ],
  };

  beforeEach(() => {
    store = configureStore({
      reducer: {
        pool: poolReducer,
        draft: draftReducer,
      },
      preloadedState: {
        pool: mockPoolData,
        draft: {
          sessionId: 'session-123',
          settings: { timePerPick: 60, teamsPerPlayer: 3 },
        },
      },
    });

    // Mock clipboard
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(),
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders lobby header, pool title, and league badge', async () => {
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/lobby/pool-1']}>
          <Routes>
            <Route path="/lobby/:poolId" element={<LiveDraftLobby />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(
      screen.getByRole('heading', { name: /Champions League 2026/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('epl')).toBeInTheDocument();
    expect(screen.getByText('Commissioner')).toBeInTheDocument();
  });

  it('renders the player roster list and draft order', async () => {
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/lobby/pool-1']}>
          <Routes>
            <Route path="/lobby/:poolId" element={<LiveDraftLobby />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getAllByText('Danny Simms').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sarah Connor').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Alex Murphy').length).toBeGreaterThan(0);
    expect(screen.getByText('You')).toBeInTheDocument();
  });

  it('renders draft configuration and formula summary', async () => {
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/lobby/pool-1']}>
          <Routes>
            <Route path="/lobby/:poolId" element={<LiveDraftLobby />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(
      screen.getByRole('heading', { name: /Draft Configuration/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Timer per pick')).toBeInTheDocument();
    expect(screen.getByText('Pick sequence')).toBeInTheDocument();
    expect(screen.getByText('Teams / player')).toBeInTheDocument();
    expect(screen.getByText(/9 picks across 3 rounds/i)).toBeInTheDocument();
  });

  it('handles copy invite link button click', async () => {
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/lobby/pool-1']}>
          <Routes>
            <Route path="/lobby/:poolId" element={<LiveDraftLobby />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    const copyBtn = screen.getByRole('button', { name: /Copy invite link/i });
    fireEvent.click(copyBtn);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining('/lobby/pool-1'),
    );

    await waitFor(() => {
      expect(screen.getByText('Copied')).toBeInTheDocument();
    });
  });

  it('renders admin Start Draft button when user is admin', async () => {
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/lobby/pool-1']}>
          <Routes>
            <Route path="/lobby/:poolId" element={<LiveDraftLobby />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(
      screen.getByRole('button', { name: /Start Draft/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Launch Live Draft')).toBeInTheDocument();
  });

  it('renders waiting state card for non-admin member', async () => {
    const memberStore = configureStore({
      reducer: {
        pool: poolReducer,
        draft: draftReducer,
      },
      preloadedState: {
        pool: {
          ...mockPoolData,
          userRole: 'member',
        },
        draft: {
          sessionId: 'session-123',
          settings: { timePerPick: 60, teamsPerPlayer: 3 },
        },
      },
    });

    render(
      <Provider store={memberStore}>
        <MemoryRouter initialEntries={['/lobby/pool-1']}>
          <Routes>
            <Route path="/lobby/:poolId" element={<LiveDraftLobby />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(
      screen.getByText(/Waiting for commissioner to start the draft.../i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Start Draft/i }),
    ).not.toBeInTheDocument();
  });

  it('broadcasts settings update when commissioner changes draft sequence to linear or weighted', async () => {
    const { supabase } = await import('../src/config/supabaseClient');
    const mockChannel = supabase.channel('lobby-pool-1');

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/lobby/pool-1']}>
          <Routes>
            <Route path="/lobby/:poolId" element={<LiveDraftLobby />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    const linearBtn = screen.getByRole('button', { name: /Linear/i });
    const weightedBtn = screen.getByRole('button', { name: /Weighted/i });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Draft Configuration/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(linearBtn);

    await waitFor(() => {
      expect(mockChannel.send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'broadcast',
          event: 'settings_update',
          payload: expect.objectContaining({
            pickSequence: 'linear',
          }),
        }),
      );
    });

    fireEvent.click(weightedBtn);

    await waitFor(() => {
      expect(mockChannel.send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'broadcast',
          event: 'settings_update',
          payload: expect.objectContaining({
            pickSequence: 'weighted',
          }),
        }),
      );
    });
  });

  it('renders the weighted pick preview for a 10-player draft', async () => {
    const { getDraftByPool } = await import('../src/services/draftService');
    const players = Array.from({ length: 10 }, (_, index) => ({
      id: `p-${index + 1}`,
      name: `Seat${index + 1}`,
      userId: `user-${index + 1}`,
    }));

    getDraftByPool.mockResolvedValue({
      id: 'session-123',
      pool_id: 'pool-1',
      status: 'pre_draft',
      settings: {
        timePerPick: 60,
        teamsPerPlayer: 3,
        pickSequence: 'weighted',
        playerOrder: players.map((player) => player.id),
      },
    });

    const weightedStore = configureStore({
      reducer: {
        pool: poolReducer,
        draft: draftReducer,
      },
      preloadedState: {
        pool: {
          ...mockPoolData,
          players,
        },
        draft: {
          sessionId: 'session-123',
          settings: { timePerPick: 60, teamsPerPlayer: 3 },
        },
      },
    });

    try {
      render(
        <Provider store={weightedStore}>
          <MemoryRouter initialEntries={['/lobby/pool-1']}>
            <Routes>
              <Route path="/lobby/:poolId" element={<LiveDraftLobby />} />
            </Routes>
          </MemoryRouter>
        </Provider>,
      );

      await waitFor(() => {
        expect(screen.getByText('1: Seat1')).toBeInTheDocument();
      });
      expect(screen.getByText('2: Seat2')).toBeInTheDocument();
      expect(screen.getByText('10: Seat10')).toBeInTheDocument();
      expect(screen.getByText('12: Seat10')).toBeInTheDocument();
      expect(screen.getByText('20: Seat1')).toBeInTheDocument();
      expect(screen.getByText('26: Seat1')).toBeInTheDocument();
    } finally {
      getDraftByPool.mockResolvedValue({
        id: 'session-123',
        pool_id: 'pool-1',
        status: 'pre_draft',
        pick_sequence: 'snake',
        settings: {
          timePerPick: 60,
          teamsPerPlayer: 3,
          playerOrder: ['p-1', 'p-2', 'p-3'],
        },
      });
    }
  });
});

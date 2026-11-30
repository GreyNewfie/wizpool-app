import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LiveDraftPage from '../src/pages/LiveDraftPage';
import poolReducer from '../src/state/poolSlice';
import draftReducer from '../src/state/draftSlice';

const draftMocks = vi.hoisted(() => ({
  getDraftByPool: vi.fn(),
  getDraftPicks: vi.fn(),
  getToken: vi.fn().mockResolvedValue('test-token'),
  getAllTeams: vi.fn().mockResolvedValue([
    {
      key: 'CIN',
      city: 'Cincinnati',
      name: 'Bengals',
      conference: 'AFC',
      division: 'North',
    },
  ]),
}));

vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({
    user: { id: 'user-1', fullName: 'Danny Simms', firstName: 'Danny' },
    isLoaded: true,
  }),
  useAuth: () => ({
    getToken: draftMocks.getToken,
  }),
}));

vi.mock('../src/config/supabaseClient', () => {
  const mockChannel = {
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn().mockImplementation((cb) => {
      if (typeof cb === 'function') cb('SUBSCRIBED');
      return mockChannel;
    }),
    unsubscribe: vi.fn(),
    presenceState: vi.fn().mockReturnValue({}),
    track: vi.fn().mockResolvedValue({}),
    send: vi.fn().mockResolvedValue({}),
  };

  return {
    supabase: {
      channel: vi.fn().mockReturnValue(mockChannel),
    },
  };
});

vi.mock('../src/services/poolService', () => ({
  fetchCompletePool: vi.fn(async () => ({
    id: 'pool-1',
    name: 'Test Pool',
    league: 'nfl',
    userId: 'user-1',
    userRole: 'member',
    players: Array.from({ length: 10 }, (_, index) => ({
      id: `p-${index + 1}`,
      name: `Player ${index + 1}`,
      userId: `user-${index + 1}`,
      teamName: '',
      teams: [],
    })),
  })),
  createPool: vi.fn(),
  updatePool: vi.fn(),
  deletePool: vi.fn(),
  fetchUserPools: vi.fn(),
}));

vi.mock('../src/services/draftService', () => ({
  getDraftByPool: draftMocks.getDraftByPool,
  getDraftPicks: draftMocks.getDraftPicks,
  getDraft: vi.fn(),
  makePick: vi.fn(),
  pauseDraft: vi.fn(),
  resumeDraft: vi.fn(),
}));

vi.mock('../src/utils/useApiData', () => ({
  default: () => ({
    getAllTeams: draftMocks.getAllTeams,
  }),
}));

const WEIGHTED_PICKS_BY_POSITION = {
  1: [1, 20, 26],
  2: [2, 16, 29],
  3: [3, 13, 30],
  4: [4, 18, 25],
  5: [5, 15, 27],
  6: [6, 19, 22],
  7: [7, 11, 28],
  8: [8, 17, 21],
  9: [9, 14, 23],
  10: [10, 12, 24],
};

function playerIds() {
  return Array.from({ length: 10 }, (_, index) => `p-${index + 1}`);
}

function buildPickOrder(sequence) {
  const ids = playerIds();
  if (sequence === 'weighted') {
    const slots = new Array(30);
    ids.forEach((id, index) => {
      WEIGHTED_PICKS_BY_POSITION[index + 1].forEach((pickNum) => {
        slots[pickNum - 1] = id;
      });
    });
    return slots;
  }

  const order = [];
  for (let round = 0; round < 3; round += 1) {
    order.push(...(round % 2 === 0 ? ids : [...ids].reverse()));
  }
  return order;
}

function renderDraft(sequence) {
  draftMocks.getDraftByPool.mockResolvedValue({
    id: 'session-1',
    pool_id: 'pool-1',
    status: 'drafting',
    current_pick_index: 1,
    pick_order: buildPickOrder(sequence),
    settings: { timePerPick: 60, teamsPerPlayer: 3 },
  });
  draftMocks.getDraftPicks.mockResolvedValue([
    { player_id: 'p-1', team_key: 'CIN', pick_number: 0 },
  ]);

  const store = configureStore({
    reducer: { pool: poolReducer, draft: draftReducer },
    preloadedState: {
      pool: {
        id: 'pool-1',
        name: 'Test Pool',
        league: 'nfl',
        userId: 'user-1',
        userRole: 'member',
        players: Array.from({ length: 10 }, (_, index) => ({
          id: `p-${index + 1}`,
          name: `Player ${index + 1}`,
          userId: `user-${index + 1}`,
          teamName: '',
          teams: [],
        })),
      },
      draft: {
        sessionId: null,
        status: 'drafting',
        settings: { timePerPick: 60, teamsPerPlayer: 3 },
        pickOrder: [],
        currentPickIndex: 0,
        draftComplete: false,
        draftOrder: 'random',
      },
    },
  });

  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/live-draft/pool-1']}>
        <Routes>
          <Route path="/live-draft/:poolId" element={<LiveDraftPage />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
}

describe('LiveDraftPage roster pick numbers', () => {
  beforeEach(() => {
    draftMocks.getDraftByPool.mockReset();
    draftMocks.getDraftPicks.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows snake picks 1, 20, and 21 for the first manager', async () => {
    renderDraft('snake');

    expect(await screen.findByText('Pick #1')).toBeInTheDocument();
    expect(screen.getByText('Pick #20')).toBeInTheDocument();
    expect(screen.getByText('Pick #21')).toBeInTheDocument();
    expect(screen.getByText('#20')).toBeInTheDocument();
    expect(screen.getByText('#21')).toBeInTheDocument();
    expect(screen.getByText('Cincinnati Bengals')).toBeInTheDocument();
    expect(screen.getAllByText('Empty Slot')).toHaveLength(2);
    expect(screen.getByText('Round 1')).toBeInTheDocument();
    expect(screen.getByText('Round 2')).toBeInTheDocument();
    expect(screen.getByText('Round 3')).toBeInTheDocument();

    const roster = screen.getByText('My Roster (Danny)').parentElement
      .parentElement;
    expect(roster.textContent).toMatch(/Pick #1(?!\d)/);
    expect(roster.textContent).toMatch(/Pick #20(?!\d)/);
    expect(roster.textContent).toMatch(/Pick #21(?!\d)/);
    expect(roster.textContent).not.toMatch(/Pick #2(?!\d)/);
    expect(roster.textContent).not.toMatch(/Pick #3(?!\d)/);
  });

  it('shows weighted picks 1, 20, and 26 for the first manager', async () => {
    renderDraft('weighted');

    await waitFor(() => {
      expect(screen.getByText('Pick #26')).toBeInTheDocument();
    });
    expect(screen.getByText('Pick #1')).toBeInTheDocument();
    expect(screen.getByText('Pick #20')).toBeInTheDocument();
    expect(screen.getByText('#20')).toBeInTheDocument();
    expect(screen.getByText('#26')).toBeInTheDocument();
    expect(screen.queryByText('Pick #21')).not.toBeInTheDocument();
  });
});

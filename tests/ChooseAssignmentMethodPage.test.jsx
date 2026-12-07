import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ChooseAssignmentMethodPage from '../src/pages/ChooseAssignmentMethodPage';
import poolReducer from '../src/state/poolSlice';
import draftReducer from '../src/state/draftSlice';

function renderPage(playerCount = 3) {
  const store = configureStore({
    reducer: {
      pool: poolReducer,
      draft: draftReducer,
    },
    preloadedState: {
      pool: {
        id: 'pool-1',
        name: 'Test Pool',
        league: 'nfl',
        players: Array.from({ length: playerCount }, (_, index) => ({
          id: `p-${index}`,
          name: `Player ${index + 1}`,
          teamName: '',
          teams: [],
        })),
      },
      draft: {
        draftOrder: 'random',
        settings: { timePerPick: 60, teamsPerPlayer: 3 },
        pickOrder: [],
        currentPickIndex: 0,
        draftComplete: false,
      },
    },
  });

  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/choose-assignment-method']}>
        <Routes>
          <Route
            path="/choose-assignment-method"
            element={<ChooseAssignmentMethodPage />}
          />
          <Route path="/choose-player" element={<div>Choose player page</div>} />
          <Route
            path="/live-draft-settings"
            element={<div>Live settings page</div>}
          />
          <Route path="/draft" element={<div>Draft page</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
}

describe('ChooseAssignmentMethodPage info', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows a description when an info icon is hovered and does not select the method', async () => {
    renderPage();

    const liveInfo = screen.getByRole('button', { name: 'About Live Draft' });
    fireEvent.mouseEnter(liveInfo);

    expect(
      screen.getByRole('dialog', { name: 'Live Draft' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/draft together in real time/i),
    ).toBeInTheDocument();
    expect(screen.queryByText('Live settings page')).not.toBeInTheDocument();

    fireEvent.click(liveInfo);
    expect(screen.queryByText('Live settings page')).not.toBeInTheDocument();

    fireEvent.mouseLeave(liveInfo);
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Live Draft' }),
      ).not.toBeInTheDocument();
    });
  });

  it('hides local draft unless the pool has exactly 10 players', () => {
    renderPage(3);

    expect(
      screen.queryByRole('button', { name: 'Local Draft' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Manually Assign' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Live Draft' }),
    ).toBeInTheDocument();

    cleanup();
    renderPage(11);

    expect(
      screen.queryByRole('button', { name: 'Local Draft' }),
    ).not.toBeInTheDocument();
  });

  it('opens the draft order dialog and starts the local draft for 10 players', () => {
    renderPage(10);

    fireEvent.click(screen.getByRole('button', { name: 'Local Draft' }));

    expect(
      screen.getByRole('dialog', { name: 'Choose Draft Order' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start Draft' }));

    expect(screen.getByText('Draft page')).toBeInTheDocument();
  });
});

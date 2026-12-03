import { getApiBaseUrl } from '../config/config';

const BASE_URL = getApiBaseUrl();

export async function initDraft(poolId, settings, token) {
  const payload = {
    poolId,
    settings,
  };

  try {
    console.log('Initializing draft. Pool ID:', poolId);

    const response = await fetch(`${BASE_URL}/draft/init`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Server error details:', errorData);
      throw new Error(errorData.error || 'Failed to initialize draft');
    }

    const { draftSession } = await response.json();

    console.log('Draft initialized:', draftSession);
    return draftSession;
  } catch (error) {
    console.error('Error initializing draft:', error);
    throw error;
  }
}

export async function startDraft(sessionId, token, playerOrder) {
  const payload = { sessionId, ...(playerOrder ? { playerOrder } : {}) };

  try {
    const response = await fetch(`${BASE_URL}/draft/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Server error details:', errorData);
      throw new Error(errorData.error || 'Failed to start draft');
    }

    const { draftSession: updatedDraftSession } = await response.json();

    console.log('Draft started:', updatedDraftSession);
    return updatedDraftSession;
  } catch (error) {
    console.error('Error starting draft:', error);
    throw error;
  }
}

export async function pauseDraft(sessionId, token) {
  const payload = { sessionId };

  try {
    const response = await fetch(`${BASE_URL}/draft/pause`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Server error details:', errorData);
      throw new Error(errorData.error || 'Failed to pause draft');
    }

    const { draftSession: updatedDraftSession } = await response.json();

    console.log('Draft paused:', updatedDraftSession);
    return updatedDraftSession;
  } catch (error) {
    console.error('Error pausing draft:', error);
    throw error;
  }
}

export async function resumeDraft(sessionId, token) {
  const payload = { sessionId };

  try {
    const response = await fetch(`${BASE_URL}/draft/resume`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Server error details:', errorData);
      throw new Error(errorData.error || 'Failed to resume draft');
    }

    const { draftSession: updatedDraftSession } = await response.json();

    console.log('Draft resumed:', updatedDraftSession);
    return updatedDraftSession;
  } catch (error) {
    console.error('Error resuming draft:', error);
    throw error;
  }
}

export async function getDraftByPool(poolId, token) {
  try {
    const response = await fetch(`${BASE_URL}/draft/pool/${poolId}/session`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Server error details:', errorData);
      throw new Error(errorData.error || 'Failed to get draft by pool');
    }

    const { draftSession } = await response.json();
    return draftSession;
  } catch (error) {
    console.error('Error getting draft session by pool:', error);
    throw error;
  }
}

export async function updateDraftSettings(sessionId, updateData, token) {
  try {
    const response = await fetch(`${BASE_URL}/draft/session/${sessionId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updateData),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Server error details:', errorData);
      throw new Error(errorData.error || 'Failed to update draft settings');
    }

    const { draftSession } = await response.json();
    return draftSession;
  } catch (error) {
    console.error('Error updating draft settings:', error);
    throw error;
  }
}

export async function makePick(sessionId, teamKey, token) {
  const payload = { session_id: sessionId, team_key: teamKey };

  try {
    const response = await fetch(`${BASE_URL}/draft/pick`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Server error details:', errorData);
      throw new Error(errorData.error || 'Failed to store draft pick');
    }

    const pickData = await response.json();

    console.log('Pick updated:', pickData);
    return pickData;
  } catch (error) {
    console.error('Error processing pick:', error);
    throw error;
  }
}

export async function getDraftPicks(sessionId, token) {
  try {
    const response = await fetch(
      `${BASE_URL}/draft/session/${sessionId}/picks`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Server error details:', errorData);
      throw new Error(errorData.error || 'Failed to fetch draft picks');
    }

    const { picks } = await response.json();
    return picks;
  } catch (error) {
    console.error('Error getting draft picks:', error);
    throw error;
  }
}

export async function getDraft(sessionId, token) {
  try {
    const response = await fetch(`${BASE_URL}/draft/session/${sessionId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Server error details:', errorData);
      throw new Error(errorData.error || 'Failed to get draft');
    }

    const { data } = await response.json();

    console.log('Retrieved draft:', data);
    return data;
  } catch (error) {
    console.error('Error getting draft:', error);
    throw error;
  }
}

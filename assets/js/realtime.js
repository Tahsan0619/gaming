/**
 * Realtime Module — live updates for public-facing pages
 * Loaded after supabase-client.js on public pages
 */

document.addEventListener('DOMContentLoaded', () => {
  initRealtimeFeatures();
});

async function initRealtimeFeatures() {
  // Live match indicator
  const liveMatchBadge = document.getElementById('live-match-badge');
  if (liveMatchBadge) {
    await checkLiveMatches(liveMatchBadge);
    subscribeToMatches(() => checkLiveMatches(liveMatchBadge));
  }

  // Live score updates on match detail pages
  const liveScoreContainer = document.querySelector('[data-live-scores]');
  if (liveScoreContainer) {
    subscribeToMatches((payload) => {
      if (payload.new && payload.new.status === 'live') {
        updateLiveScoreUI(payload.new);
      }
    });
  }

  // Auto-refresh team data
  const teamDataContainer = document.querySelector('[data-team-id]');
  if (teamDataContainer) {
    const teamId = teamDataContainer.getAttribute('data-team-id');
    subscribeToTeams((payload) => {
      if (payload.new?.id === teamId || payload.old?.id === teamId) {
        showToast('Team data updated!', 'info');
        if (typeof loadTeamData === 'function') loadTeamData(teamId);
      }
    });
    subscribeToPlayers((payload) => {
      if (payload.new?.team_id === teamId || payload.old?.team_id === teamId) {
        showToast('Player data updated!', 'info');
        if (typeof loadTeamData === 'function') loadTeamData(teamId);
      }
    });
  }

  // Live match ticker on homepage
  const matchTicker = document.getElementById('match-ticker');
  if (matchTicker) {
    await loadMatchTicker(matchTicker);
    subscribeToMatches(() => loadMatchTicker(matchTicker));
  }

  // Registration status check
  subscribeToSettings((payload) => {
    if (payload.new?.key === 'registration_status') {
      const regBtn = document.querySelector('[data-registration-btn]');
      if (regBtn) {
        const isOpen = payload.new.value === 'open';
        regBtn.textContent = isOpen ? 'Register Now' : 'Registration Closed';
        regBtn.href = isOpen ? 'Login.html' : '#';
        regBtn.classList.toggle('btn-disabled', !isOpen);
      }
    }
    if (payload.new?.key === 'announcement_banner') {
      loadAnnouncementBar();
    }
  });
}

async function checkLiveMatches(badge) {
  try {
    const { data } = await supabase
      .from('matches')
      .select('id, team1:teams!matches_team1_id_fkey(name), team2:teams!matches_team2_id_fkey(name), team1_score, team2_score')
      .eq('status', 'live');
    if (data && data.length > 0) {
      const m = data[0];
      badge.innerHTML = `<span class="live-pulse"></span> LIVE: ${m.team1?.name || 'TBD'} ${m.team1_score} - ${m.team2_score} ${m.team2?.name || 'TBD'}`;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none';
    }
  } catch (e) { /* silent */ }
}

function updateLiveScoreUI(match) {
  const scoreEls = document.querySelectorAll(`[data-match-id="${match.id}"]`);
  scoreEls.forEach(el => {
    const s1 = el.querySelector('.score-team1');
    const s2 = el.querySelector('.score-team2');
    const status = el.querySelector('.match-status-badge');
    if (s1) s1.textContent = match.team1_score;
    if (s2) s2.textContent = match.team2_score;
    if (status) {
      status.textContent = match.status.toUpperCase();
      status.className = `match-status-badge status-${match.status}`;
    }
  });
}

async function loadMatchTicker(container) {
  try {
    const { data } = await supabase
      .from('matches')
      .select('*, team1:teams!matches_team1_id_fkey(name, logo_url), team2:teams!matches_team2_id_fkey(name, logo_url)')
      .in('status', ['live', 'completed'])
      .order('updated_at', { ascending: false })
      .limit(5);

    if (!data || data.length === 0) {
      container.innerHTML = '<p>No recent matches</p>';
      return;
    }

    container.innerHTML = data.map(m => `
      <div class="ticker-match ${m.status === 'live' ? 'ticker-live' : ''}" data-match-id="${m.id}">
        <span class="ticker-team">${m.team1?.name || 'TBD'}</span>
        <span class="ticker-score score-team1">${m.team1_score}</span>
        <span class="ticker-vs">-</span>
        <span class="ticker-score score-team2">${m.team2_score}</span>
        <span class="ticker-team">${m.team2?.name || 'TBD'}</span>
        ${m.status === 'live' ? '<span class="live-badge">LIVE</span>' : ''}
      </div>
    `).join('');
  } catch (e) { /* silent */ }
}

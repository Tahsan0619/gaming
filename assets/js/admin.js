/**
 * Admin Panel JavaScript
 * CODM Champions League - Tournament Administration
 *
 * Depends on supabase-client.js being loaded first.
 */

/* ================================================================
   HELPERS
   ================================================================ */

/** Build <option> list from teams, with optional pre-selected id. */
async function getTeamOptions(selectedId) {
  const teams = await fetchTeams();
  return teams
    .map(
      (t) =>
        `<option value="${t.id}" ${t.id === selectedId ? 'selected' : ''}>${t.name}</option>`
    )
    .join('');
}

/** Fetch ALL announcements (including inactive) for admin list. */
async function fetchAllAnnouncements() {
  const { data, error } = await supabase
    .from('announcements')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

/** Fetch all players without team filter (admin overview). */
async function fetchAllPlayers(teamId) {
  let query = supabase.from('players').select('*, teams(name, logo_url)');
  if (teamId) query = query.eq('team_id', teamId);
  query = query.order('total_points', { ascending: false });
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/** Format a date string nicely. */
function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/** Escape HTML to prevent XSS in dynamic content. */
function esc(str) {
  if (str === null || str === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

/* ================================================================
   MODAL
   ================================================================ */

function openModal(title, bodyHTML, onSave) {
  let modal = document.getElementById('admin-modal');
  if (!modal) return;

  modal.innerHTML = `
    <div class="modal-overlay" id="modal-overlay"></div>
    <div class="modal-container">
      <div class="modal-header">
        <h3>${title}</h3>
        <button class="modal-close-btn" id="modal-close-btn">&times;</button>
      </div>
      <div class="modal-body">${bodyHTML}</div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="modal-cancel-btn">Cancel</button>
        <button class="btn btn-primary" id="modal-save-btn">Save</button>
      </div>
    </div>`;

  modal.classList.add('active');

  document.getElementById('modal-overlay').addEventListener('click', closeModal);
  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  document.getElementById('modal-cancel-btn').addEventListener('click', closeModal);
  document.getElementById('modal-save-btn').addEventListener('click', async () => {
    const saveBtn = document.getElementById('modal-save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    try {
      await onSave();
      closeModal();
    } catch (err) {
      showToast(err.message || 'Save failed', 'error');
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save';
    }
  });
}

function closeModal() {
  const modal = document.getElementById('admin-modal');
  if (modal) {
    modal.classList.remove('active');
    modal.innerHTML = '';
  }
}

/* ================================================================
   TAB NAVIGATION
   ================================================================ */

function initTabs() {
  const navItems = document.querySelectorAll('.admin-nav-item[data-tab]');
  const tabs = document.querySelectorAll('.admin-tab[data-tab]');

  navItems.forEach((item) => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const target = item.getAttribute('data-tab');

      navItems.forEach((n) => n.classList.remove('active'));
      tabs.forEach((t) => t.classList.remove('active'));

      item.classList.add('active');
      const activeTab = document.querySelector(`.admin-tab[data-tab="${target}"]`);
      if (activeTab) activeTab.classList.add('active');
    });
  });
}

/* ================================================================
   DASHBOARD TAB
   ================================================================ */

async function loadDashboard() {
  try {
    const [teams, players, matches, announcements] = await Promise.all([
      fetchTeams(),
      fetchAllPlayers(),
      fetchMatches(),
      fetchAllAnnouncements(),
    ]);

    // Stat counts
    setCount('stat-teams', teams.length);
    setCount('stat-players', players.length);
    setCount('stat-matches', matches.length);
    setCount(
      'stat-announcements',
      announcements.filter((a) => a.is_active).length
    );

    // Recent matches (last 5 completed or live)
    const recent = matches
      .filter((m) => m.status === 'completed' || m.status === 'live')
      .slice(-5)
      .reverse();

    const recentList = document.getElementById('dashboard-recent-matches');
    if (recentList) {
      if (recent.length === 0) {
        recentList.innerHTML = '<p class="empty-state">No recent matches.</p>';
      } else {
        recentList.innerHTML = `
          <table class="admin-table">
            <thead><tr>
              <th>Round</th><th>Team 1</th><th>Score</th><th>Team 2</th><th>Status</th>
            </tr></thead>
            <tbody>${recent
              .map(
                (m) => `
              <tr>
                <td>${esc(m.round) || '—'}</td>
                <td>${esc(m.team1?.name) || 'TBD'}</td>
                <td>${m.team1_score} – ${m.team2_score}</td>
                <td>${esc(m.team2?.name) || 'TBD'}</td>
                <td><span class="badge badge-${m.status}">${m.status}</span></td>
              </tr>`
              )
              .join('')}
            </tbody>
          </table>`;
      }
    }
  } catch (err) {
    showToast('Failed to load dashboard: ' + err.message, 'error');
  }
}

function setCount(id, count) {
  const el = document.getElementById(id);
  if (el) el.textContent = count;
}

/* ================================================================
   TEAMS TAB
   ================================================================ */

async function loadTeams() {
  try {
    const teams = await fetchTeams();
    const tbody = document.querySelector('#teams-table tbody');
    if (!tbody) return;

    if (teams.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="7" class="empty-state">No teams found.</td></tr>';
      return;
    }

    tbody.innerHTML = teams
      .map(
        (t) => `
      <tr>
        <td>${
          t.logo_url
            ? `<img src="${esc(t.logo_url)}" alt="${esc(t.name)}" class="table-logo" width="36" height="36">`
            : '<span class="no-logo">—</span>'
        }</td>
        <td>${esc(t.name)}</td>
        <td>${esc(t.group_name) || '—'}</td>
        <td>${t.wins}/${t.losses}/${t.draws}</td>
        <td>${t.points}</td>
        <td>${t.player_count ?? 0}</td>
        <td class="actions-cell">
          <button class="btn btn-sm btn-edit" data-edit-team="${t.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-delete-team="${t.id}">Delete</button>
        </td>
      </tr>`
      )
      .join('');

    // Bind edit buttons
    tbody.querySelectorAll('[data-edit-team]').forEach((btn) =>
      btn.addEventListener('click', () => openTeamModal(btn.dataset.editTeam))
    );

    // Bind delete buttons
    tbody.querySelectorAll('[data-delete-team]').forEach((btn) =>
      btn.addEventListener('click', () => confirmDeleteTeam(btn.dataset.deleteTeam))
    );
  } catch (err) {
    showToast('Failed to load teams: ' + err.message, 'error');
  }
}

async function openTeamModal(teamId) {
  let team = null;
  if (teamId) {
    try {
      team = await fetchTeamById(teamId);
    } catch (err) {
      showToast('Failed to load team: ' + err.message, 'error');
      return;
    }
  }

  const title = team ? 'Edit Team' : 'Add Team';
  const body = `
    <div class="form-group">
      <label for="team-name">Team Name</label>
      <input type="text" id="team-name" class="form-control" value="${esc(team?.name || '')}" required>
    </div>
    <div class="form-group">
      <label for="team-group">Group</label>
      <select id="team-group" class="form-control">
        <option value="">— None —</option>
        <option value="A" ${team?.group_name === 'A' ? 'selected' : ''}>Group A</option>
        <option value="B" ${team?.group_name === 'B' ? 'selected' : ''}>Group B</option>
      </select>
    </div>
    <div class="form-group">
      <label for="team-logo">Logo Image</label>
      <input type="file" id="team-logo" class="form-control" accept="image/*">
      ${team?.logo_url ? `<img src="${esc(team.logo_url)}" width="48" style="margin-top:8px;">` : ''}
    </div>`;

  openModal(title, body, async () => {
    const name = document.getElementById('team-name').value.trim();
    if (!name) throw new Error('Team name is required.');

    const group = document.getElementById('team-group').value || null;
    const fileInput = document.getElementById('team-logo');
    const file = fileInput.files[0];

    const payload = { name, group_name: group };
    if (team) payload.id = team.id;

    const saved = await upsertTeam(payload);

    if (file) {
      const logoUrl = await uploadTeamLogo(file, saved.id);
      await upsertTeam({ id: saved.id, logo_url: logoUrl });
    }

    showToast(`Team "${name}" ${team ? 'updated' : 'created'}.`, 'success');
    loadTeams();
  });
}

async function confirmDeleteTeam(teamId) {
  if (!confirm('Are you sure you want to delete this team? All associated players will also be deleted.'))
    return;
  try {
    await deleteTeam(teamId);
    showToast('Team deleted.', 'success');
    loadTeams();
  } catch (err) {
    showToast('Delete failed: ' + err.message, 'error');
  }
}

/* ================================================================
   PLAYERS TAB
   ================================================================ */

async function loadPlayers(teamId) {
  try {
    const players = await fetchAllPlayers(teamId || undefined);
    const tbody = document.querySelector('#players-table tbody');
    if (!tbody) return;

    if (players.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="9" class="empty-state">No players found.</td></tr>';
      return;
    }

    tbody.innerHTML = players
      .map(
        (p) => `
      <tr>
        <td>${esc(p.name)}</td>
        <td>${esc(p.teams?.name) || '—'}</td>
        <td>${esc(p.role)}</td>
        <td>${p.kills}</td>
        <td>${p.assists}</td>
        <td>${p.bomb_plants}/${p.bomb_defuses}</td>
        <td>${p.total_points}</td>
        <td>${p.matches_played ?? 0}</td>
        <td class="actions-cell">
          <button class="btn btn-sm btn-edit" data-edit-player="${p.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-delete-player="${p.id}">Delete</button>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('[data-edit-player]').forEach((btn) =>
      btn.addEventListener('click', () => openPlayerModal(btn.dataset.editPlayer))
    );

    tbody.querySelectorAll('[data-delete-player]').forEach((btn) =>
      btn.addEventListener('click', () => confirmDeletePlayer(btn.dataset.deletePlayer))
    );
  } catch (err) {
    showToast('Failed to load players: ' + err.message, 'error');
  }
}

async function buildPlayerTeamFilter() {
  const select = document.getElementById('player-team-filter');
  if (!select) return;
  const teams = await fetchTeams();
  select.innerHTML =
    '<option value="">All Teams</option>' +
    teams
      .map((t) => `<option value="${t.id}">${esc(t.name)}</option>`)
      .join('');
}

async function openPlayerModal(playerId) {
  let player = null;
  if (playerId) {
    try {
      const { data, error } = await supabase
        .from('players')
        .select('*')
        .eq('id', playerId)
        .single();
      if (error) throw error;
      player = data;
    } catch (err) {
      showToast('Failed to load player: ' + err.message, 'error');
      return;
    }
  }

  const teamOpts = await getTeamOptions(player?.team_id);
  const title = player ? 'Edit Player' : 'Add Player';

  const body = `
    <div class="form-group">
      <label for="player-name">Player Name</label>
      <input type="text" id="player-name" class="form-control" value="${esc(player?.name || '')}" required>
    </div>
    <div class="form-group">
      <label for="player-team">Team</label>
      <select id="player-team" class="form-control">
        <option value="">— Select Team —</option>
        ${teamOpts}
      </select>
    </div>
    <div class="form-group">
      <label for="player-role">Role</label>
      <select id="player-role" class="form-control">
        <option value="Member" ${player?.role === 'Member' ? 'selected' : ''}>Member</option>
        <option value="Leader" ${player?.role === 'Leader' ? 'selected' : ''}>Leader</option>
        <option value="Substitute" ${player?.role === 'Substitute' ? 'selected' : ''}>Substitute</option>
      </select>
    </div>
    ${
      player
        ? `
    <div class="form-row">
      <div class="form-group half">
        <label for="player-kills">Kills</label>
        <input type="number" id="player-kills" class="form-control" value="${player.kills}" min="0">
      </div>
      <div class="form-group half">
        <label for="player-assists">Assists</label>
        <input type="number" id="player-assists" class="form-control" value="${player.assists}" min="0">
      </div>
    </div>
    <div class="form-row">
      <div class="form-group half">
        <label for="player-bp">Bomb Plants</label>
        <input type="number" id="player-bp" class="form-control" value="${player.bomb_plants}" min="0">
      </div>
      <div class="form-group half">
        <label for="player-bd">Bomb Defuses</label>
        <input type="number" id="player-bd" class="form-control" value="${player.bomb_defuses}" min="0">
      </div>
    </div>
    <div class="form-row">
      <div class="form-group half">
        <label for="player-points">Total Points</label>
        <input type="number" id="player-points" class="form-control" value="${player.total_points}" min="0">
      </div>
      <div class="form-group half">
        <label for="player-mp">Matches Played</label>
        <input type="number" id="player-mp" class="form-control" value="${player.matches_played}" min="0">
      </div>
    </div>`
        : ''
    }`;

  openModal(title, body, async () => {
    const name = document.getElementById('player-name').value.trim();
    if (!name) throw new Error('Player name is required.');

    const team_id = document.getElementById('player-team').value || null;
    const role = document.getElementById('player-role').value;

    const payload = { name, team_id, role };
    if (player) {
      payload.id = player.id;
      payload.kills = parseInt(document.getElementById('player-kills').value) || 0;
      payload.assists = parseInt(document.getElementById('player-assists').value) || 0;
      payload.bomb_plants = parseInt(document.getElementById('player-bp').value) || 0;
      payload.bomb_defuses = parseInt(document.getElementById('player-bd').value) || 0;
      payload.total_points = parseInt(document.getElementById('player-points').value) || 0;
      payload.matches_played = parseInt(document.getElementById('player-mp').value) || 0;
    }

    await upsertPlayer(payload);
    showToast(`Player "${name}" ${player ? 'updated' : 'created'}.`, 'success');
    loadPlayers(document.getElementById('player-team-filter')?.value || undefined);
  });
}

async function confirmDeletePlayer(playerId) {
  if (!confirm('Delete this player?')) return;
  try {
    await deletePlayer(playerId);
    showToast('Player deleted.', 'success');
    loadPlayers(document.getElementById('player-team-filter')?.value || undefined);
  } catch (err) {
    showToast('Delete failed: ' + err.message, 'error');
  }
}

/* ================================================================
   MATCHES TAB
   ================================================================ */

async function loadMatches(filters = {}) {
  try {
    const matches = await fetchMatches(filters);
    const tbody = document.querySelector('#matches-table tbody');
    if (!tbody) return;

    if (matches.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="8" class="empty-state">No matches found.</td></tr>';
      return;
    }

    tbody.innerHTML = matches
      .map(
        (m) => `
      <tr>
        <td>${esc(m.round) || '—'}</td>
        <td>${esc(m.team1?.name) || 'TBD'}</td>
        <td>${m.team1_score} – ${m.team2_score}</td>
        <td>${esc(m.team2?.name) || 'TBD'}</td>
        <td><span class="badge badge-${m.status}">${m.status}</span></td>
        <td>${esc(m.bracket_type) || '—'}</td>
        <td>${fmtDate(m.match_date)}</td>
        <td class="actions-cell">
          ${
            m.status === 'upcoming'
              ? `<button class="btn btn-sm btn-live" data-golive-match="${m.id}">Go Live</button>`
              : ''
          }
          <button class="btn btn-sm btn-edit" data-edit-match="${m.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-delete-match="${m.id}">Delete</button>
        </td>
      </tr>`
      )
      .join('');

    // Go Live buttons
    tbody.querySelectorAll('[data-golive-match]').forEach((btn) =>
      btn.addEventListener('click', () => goLiveMatch(btn.dataset.goliveMatch))
    );

    // Edit buttons
    tbody.querySelectorAll('[data-edit-match]').forEach((btn) =>
      btn.addEventListener('click', () => openMatchModal(btn.dataset.editMatch))
    );

    // Delete buttons
    tbody.querySelectorAll('[data-delete-match]').forEach((btn) =>
      btn.addEventListener('click', () => confirmDeleteMatch(btn.dataset.deleteMatch))
    );
  } catch (err) {
    showToast('Failed to load matches: ' + err.message, 'error');
  }
}

function getMatchFilters() {
  const status = document.getElementById('match-status-filter')?.value || '';
  const bracket_type =
    document.getElementById('match-bracket-filter')?.value || '';
  const filters = {};
  if (status) filters.status = status;
  if (bracket_type) filters.bracket_type = bracket_type;
  return filters;
}

async function goLiveMatch(matchId) {
  try {
    await upsertMatch({ id: matchId, status: 'live' });
    showToast('Match is now LIVE!', 'success');
    loadMatches(getMatchFilters());
  } catch (err) {
    showToast('Failed to go live: ' + err.message, 'error');
  }
}

async function openMatchModal(matchId) {
  let match = null;
  if (matchId) {
    try {
      const { data, error } = await supabase
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .single();
      if (error) throw error;
      match = data;
    } catch (err) {
      showToast('Failed to load match: ' + err.message, 'error');
      return;
    }
  }

  const teamOpts1 = await getTeamOptions(match?.team1_id);
  const teamOpts2 = await getTeamOptions(match?.team2_id);
  const title = match ? 'Edit Match' : 'Add Match';

  const bracketOptions = ['group', 'quarter_final', 'semi_final', 'final', 'lower_semi_final', 'lower_final'];

  const body = `
    <div class="form-row">
      <div class="form-group half">
        <label for="match-team1">Team 1</label>
        <select id="match-team1" class="form-control">
          <option value="">— Select —</option>
          ${teamOpts1}
        </select>
      </div>
      <div class="form-group half">
        <label for="match-team2">Team 2</label>
        <select id="match-team2" class="form-control">
          <option value="">— Select —</option>
          ${teamOpts2}
        </select>
      </div>
    </div>
    ${
      match
        ? `
    <div class="form-row">
      <div class="form-group half">
        <label for="match-score1">Team 1 Score</label>
        <input type="number" id="match-score1" class="form-control" value="${match.team1_score}" min="0">
      </div>
      <div class="form-group half">
        <label for="match-score2">Team 2 Score</label>
        <input type="number" id="match-score2" class="form-control" value="${match.team2_score}" min="0">
      </div>
    </div>`
        : ''
    }
    <div class="form-row">
      <div class="form-group half">
        <label for="match-round">Round</label>
        <input type="text" id="match-round" class="form-control" value="${esc(match?.round || '')}" placeholder="e.g. Round 1">
      </div>
      <div class="form-group half">
        <label for="match-number">Match Number</label>
        <input type="number" id="match-number" class="form-control" value="${match?.match_number ?? ''}" min="1">
      </div>
    </div>
    <div class="form-row">
      <div class="form-group half">
        <label for="match-date">Date</label>
        <input type="date" id="match-date" class="form-control" value="${esc(match?.match_date || '')}">
      </div>
      <div class="form-group half">
        <label for="match-time">Time</label>
        <input type="time" id="match-time" class="form-control" value="${esc(match?.match_time || '')}">
      </div>
    </div>
    <div class="form-row">
      <div class="form-group half">
        <label for="match-bracket">Bracket Type</label>
        <select id="match-bracket" class="form-control">
          ${bracketOptions
            .map(
              (b) =>
                `<option value="${b}" ${match?.bracket_type === b ? 'selected' : ''}>${b.replace(/_/g, ' ')}</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="form-group half">
        <label for="match-group">Group Name</label>
        <select id="match-group" class="form-control">
          <option value="">— None —</option>
          <option value="A" ${match?.group_name === 'A' ? 'selected' : ''}>A</option>
          <option value="B" ${match?.group_name === 'B' ? 'selected' : ''}>B</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-group half">
        <label for="match-status">Status</label>
        <select id="match-status" class="form-control">
          <option value="upcoming" ${match?.status === 'upcoming' ? 'selected' : ''}>Upcoming</option>
          <option value="live" ${match?.status === 'live' ? 'selected' : ''}>Live</option>
          <option value="completed" ${match?.status === 'completed' ? 'selected' : ''}>Completed</option>
        </select>
      </div>
      <div class="form-group half">
        <label for="match-map">Map</label>
        <input type="text" id="match-map" class="form-control" value="${esc(match?.map_name || '')}" placeholder="e.g. Crash">
      </div>
    </div>`;

  openModal(title, body, async () => {
    const team1_id = document.getElementById('match-team1').value || null;
    const team2_id = document.getElementById('match-team2').value || null;
    const round = document.getElementById('match-round').value.trim() || null;
    const match_number =
      parseInt(document.getElementById('match-number').value) || null;
    const match_date = document.getElementById('match-date').value || null;
    const match_time = document.getElementById('match-time').value || null;
    const bracket_type = document.getElementById('match-bracket').value;
    const group_name = document.getElementById('match-group').value || null;
    const status = document.getElementById('match-status').value;
    const map_name = document.getElementById('match-map').value.trim() || null;

    const payload = {
      team1_id,
      team2_id,
      round,
      match_number,
      match_date,
      match_time,
      bracket_type,
      group_name,
      status,
      map_name,
    };

    if (match) {
      payload.id = match.id;
      payload.team1_score =
        parseInt(document.getElementById('match-score1').value) || 0;
      payload.team2_score =
        parseInt(document.getElementById('match-score2').value) || 0;

      // Auto-set winner if completed
      if (status === 'completed' && payload.team1_score !== payload.team2_score) {
        payload.winner_team_id =
          payload.team1_score > payload.team2_score ? team1_id : team2_id;
      }
    }

    await upsertMatch(payload);
    showToast(`Match ${match ? 'updated' : 'created'}.`, 'success');
    loadMatches(getMatchFilters());
  });
}

async function confirmDeleteMatch(matchId) {
  if (!confirm('Delete this match?')) return;
  try {
    await deleteMatch(matchId);
    showToast('Match deleted.', 'success');
    loadMatches(getMatchFilters());
  } catch (err) {
    showToast('Delete failed: ' + err.message, 'error');
  }
}

/* ================================================================
   ANNOUNCEMENTS TAB
   ================================================================ */

async function loadAnnouncements() {
  try {
    const announcements = await fetchAllAnnouncements();
    const tbody = document.querySelector('#announcements-table tbody');
    if (!tbody) return;

    if (announcements.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="empty-state">No announcements.</td></tr>';
      return;
    }

    tbody.innerHTML = announcements
      .map(
        (a) => `
      <tr>
        <td>${esc(a.title)}</td>
        <td class="msg-cell">${esc(a.message)}</td>
        <td><span class="badge badge-${a.type}">${a.type}</span></td>
        <td>
          <button class="btn btn-xs ${a.is_active ? 'btn-success' : 'btn-secondary'}" data-toggle-ann="${a.id}" data-active="${a.is_active}">
            ${a.is_active ? 'Active' : 'Inactive'}
          </button>
        </td>
        <td>${fmtDate(a.created_at)}</td>
        <td class="actions-cell">
          <button class="btn btn-sm btn-edit" data-edit-ann="${a.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-delete-ann="${a.id}">Delete</button>
        </td>
      </tr>`
      )
      .join('');

    // Toggle active
    tbody.querySelectorAll('[data-toggle-ann]').forEach((btn) =>
      btn.addEventListener('click', () =>
        toggleAnnouncement(btn.dataset.toggleAnn, btn.dataset.active === 'true')
      )
    );

    // Edit
    tbody.querySelectorAll('[data-edit-ann]').forEach((btn) =>
      btn.addEventListener('click', () => openAnnouncementModal(btn.dataset.editAnn))
    );

    // Delete
    tbody.querySelectorAll('[data-delete-ann]').forEach((btn) =>
      btn.addEventListener('click', () =>
        confirmDeleteAnnouncement(btn.dataset.deleteAnn)
      )
    );
  } catch (err) {
    showToast('Failed to load announcements: ' + err.message, 'error');
  }
}

async function toggleAnnouncement(id, currentlyActive) {
  try {
    await upsertAnnouncement({ id, is_active: !currentlyActive });
    showToast(
      `Announcement ${currentlyActive ? 'deactivated' : 'activated'}.`,
      'success'
    );
    loadAnnouncements();
  } catch (err) {
    showToast('Toggle failed: ' + err.message, 'error');
  }
}

async function openAnnouncementModal(annId) {
  let ann = null;
  if (annId) {
    try {
      const { data, error } = await supabase
        .from('announcements')
        .select('*')
        .eq('id', annId)
        .single();
      if (error) throw error;
      ann = data;
    } catch (err) {
      showToast('Failed to load announcement: ' + err.message, 'error');
      return;
    }
  }

  const title = ann ? 'Edit Announcement' : 'New Announcement';
  const types = ['info', 'warning', 'success', 'live'];

  const body = `
    <div class="form-group">
      <label for="ann-title">Title</label>
      <input type="text" id="ann-title" class="form-control" value="${esc(ann?.title || '')}" required>
    </div>
    <div class="form-group">
      <label for="ann-message">Message</label>
      <textarea id="ann-message" class="form-control" rows="3" required>${esc(ann?.message || '')}</textarea>
    </div>
    <div class="form-group">
      <label for="ann-type">Type</label>
      <select id="ann-type" class="form-control">
        ${types.map((t) => `<option value="${t}" ${ann?.type === t ? 'selected' : ''}>${t}</option>`).join('')}
      </select>
    </div>`;

  openModal(title, body, async () => {
    const titleVal = document.getElementById('ann-title').value.trim();
    const message = document.getElementById('ann-message').value.trim();
    if (!titleVal || !message) throw new Error('Title and message are required.');

    const type = document.getElementById('ann-type').value;
    const payload = { title: titleVal, message, type };
    if (ann) {
      payload.id = ann.id;
    } else {
      // Set created_by for new announcements
      const session = await getSession();
      if (session) payload.created_by = session.user.id;
    }

    await upsertAnnouncement(payload);
    showToast(`Announcement ${ann ? 'updated' : 'created'}.`, 'success');
    loadAnnouncements();
  });
}

async function confirmDeleteAnnouncement(id) {
  if (!confirm('Delete this announcement?')) return;
  try {
    await deleteAnnouncement(id);
    showToast('Announcement deleted.', 'success');
    loadAnnouncements();
  } catch (err) {
    showToast('Delete failed: ' + err.message, 'error');
  }
}

/* ================================================================
   SETTINGS TAB
   ================================================================ */

async function loadSettings() {
  try {
    const settings = await fetchSettings();
    const teamOpts = await getTeamOptions(settings.champion_team_id || null);

    const form = document.getElementById('settings-form');
    if (!form) return;

    form.innerHTML = `
      <div class="form-group">
        <label for="setting-site-title">Site Title</label>
        <input type="text" id="setting-site-title" class="form-control" value="${esc(settings.site_title || '')}">
      </div>
      <div class="form-group">
        <label for="setting-hero-subtitle">Hero Subtitle</label>
        <input type="text" id="setting-hero-subtitle" class="form-control" value="${esc(settings.hero_subtitle || '')}">
      </div>
      <div class="form-group">
        <label for="setting-registration">Registration Status</label>
        <select id="setting-registration" class="form-control">
          <option value="open" ${settings.registration_status === 'open' ? 'selected' : ''}>Open</option>
          <option value="closed" ${settings.registration_status === 'closed' || !settings.registration_status ? 'selected' : ''}>Closed</option>
        </select>
      </div>
      <div class="form-group">
        <label for="setting-champion">Champion Team</label>
        <select id="setting-champion" class="form-control">
          <option value="">— None —</option>
          ${teamOpts}
        </select>
      </div>
      <button type="button" class="btn btn-primary" id="save-settings-btn">Save Settings</button>`;

    document
      .getElementById('save-settings-btn')
      .addEventListener('click', saveSettings);
  } catch (err) {
    showToast('Failed to load settings: ' + err.message, 'error');
  }
}

async function saveSettings() {
  const btn = document.getElementById('save-settings-btn');
  btn.disabled = true;
  btn.textContent = 'Saving…';

  try {
    await Promise.all([
      updateSetting(
        'site_title',
        document.getElementById('setting-site-title').value.trim()
      ),
      updateSetting(
        'hero_subtitle',
        document.getElementById('setting-hero-subtitle').value.trim()
      ),
      updateSetting(
        'registration_status',
        document.getElementById('setting-registration').value
      ),
      updateSetting(
        'champion_team_id',
        document.getElementById('setting-champion').value || ''
      ),
    ]);
    showToast('Settings saved.', 'success');
  } catch (err) {
    showToast('Failed to save settings: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save Settings';
  }
}

/* ================================================================
   REALTIME SUBSCRIPTIONS
   ================================================================ */

function initSubscriptions() {
  subscribeToTeams(() => {
    loadTeams();
    loadDashboard();
  });

  subscribeToPlayers(() => {
    loadPlayers(document.getElementById('player-team-filter')?.value || undefined);
    loadDashboard();
  });

  subscribeToMatches(() => {
    loadMatches(getMatchFilters());
    loadDashboard();
  });

  subscribeToAnnouncements(() => {
    loadAnnouncements();
    loadDashboard();
  });

  subscribeToSettings(() => {
    loadSettings();
  });
}

/* ================================================================
   EVENT BINDING
   ================================================================ */

function bindActions() {
  // Add Team button
  const addTeamBtn = document.getElementById('add-team-btn');
  if (addTeamBtn) addTeamBtn.addEventListener('click', () => openTeamModal());

  // Add Player button
  const addPlayerBtn = document.getElementById('add-player-btn');
  if (addPlayerBtn)
    addPlayerBtn.addEventListener('click', () => openPlayerModal());

  // Player team filter
  const playerFilter = document.getElementById('player-team-filter');
  if (playerFilter)
    playerFilter.addEventListener('change', () =>
      loadPlayers(playerFilter.value || undefined)
    );

  // Add Match button
  const addMatchBtn = document.getElementById('add-match-btn');
  if (addMatchBtn)
    addMatchBtn.addEventListener('click', () => openMatchModal());

  // Match filters
  const matchStatusFilter = document.getElementById('match-status-filter');
  if (matchStatusFilter)
    matchStatusFilter.addEventListener('change', () =>
      loadMatches(getMatchFilters())
    );

  const matchBracketFilter = document.getElementById('match-bracket-filter');
  if (matchBracketFilter)
    matchBracketFilter.addEventListener('change', () =>
      loadMatches(getMatchFilters())
    );

  // Add Announcement button
  const addAnnBtn = document.getElementById('add-announcement-btn');
  if (addAnnBtn)
    addAnnBtn.addEventListener('click', () => openAnnouncementModal());

  // Sign out
  const signOutBtn = document.getElementById('admin-signout-btn');
  if (signOutBtn) signOutBtn.addEventListener('click', () => signOut());
}

/* ================================================================
   INIT
   ================================================================ */

document.addEventListener('DOMContentLoaded', async () => {
  // Auth guard — redirect non-admins
  try {
    const admin = await isAdmin();
    if (!admin) {
      showToast('Access denied. Admins only.', 'error');
      window.location.href = 'index.html';
      return;
    }
  } catch {
    window.location.href = 'index.html';
    return;
  }

  // Mobile sidebar toggle
  const menuToggle = document.getElementById('admin-menu-toggle');
  const sidebar = document.querySelector('.admin-sidebar');
  if (menuToggle && sidebar) {
    menuToggle.addEventListener('click', () => {
      sidebar.classList.toggle('open');
    });
    // Close sidebar when clicking a nav item on mobile
    sidebar.querySelectorAll('.admin-nav-item[data-tab]').forEach(item => {
      item.addEventListener('click', () => {
        if (window.innerWidth <= 900) sidebar.classList.remove('open');
      });
    });
  }

  // Set up UI
  initTabs();
  bindActions();

  // Build dynamic filter dropdowns
  await buildPlayerTeamFilter();

  // Load all tab data in parallel
  await Promise.all([
    loadDashboard(),
    loadTeams(),
    loadPlayers(),
    loadMatches(),
    loadAnnouncements(),
    loadSettings(),
  ]);

  // Start real-time listeners
  initSubscriptions();
});

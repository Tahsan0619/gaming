/**
 * Supabase Client Module
 * Initializes the Supabase client for use across all pages
 */

const SUPABASE_URL = 'https://qqvflukqyevmbiewcuho.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFxdmZsdWtxeWV2bWJpZXdjdWhvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE2MDg0NjgsImV4cCI6MjA4NzE4NDQ2OH0.n_GN6zIG_vmvLqT7kmYh56bpRg0xBj6ZWxtYHgH_s4E';

// Initialize Supabase client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ── AUTH HELPERS ── */

async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

async function getProfile() {
  const session = await getSession();
  if (!session) return null;
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .single();
  return data;
}

async function isAdmin() {
  const profile = await getProfile();
  return profile?.role === 'admin';
}

async function isTeamLeader() {
  const profile = await getProfile();
  return profile?.role === 'team_leader';
}

async function signUp(email, password, displayName) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName } }
  });
  if (error) throw error;
  return data;
}

async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  window.location.href = 'index.html';
}

/* ── DATA FETCH HELPERS ── */

async function fetchTeams() {
  const { data, error } = await supabase
    .from('teams')
    .select('*')
    .order('group_name')
    .order('points', { ascending: false });
  if (error) throw error;
  return data || [];
}

async function fetchTeamById(id) {
  const { data, error } = await supabase
    .from('teams')
    .select('*, players(*)')
    .eq('id', id)
    .single();
  if (error) throw error;
  return data;
}

async function fetchPlayers(teamId) {
  let query = supabase.from('players').select('*, teams(name, logo_url)');
  if (teamId) query = query.eq('team_id', teamId);
  query = query.order('total_points', { ascending: false });
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function fetchMatches(filters = {}) {
  let query = supabase.from('matches').select('*, team1:teams!matches_team1_id_fkey(*), team2:teams!matches_team2_id_fkey(*)');
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.bracket_type) query = query.eq('bracket_type', filters.bracket_type);
  if (filters.round) query = query.eq('round', filters.round);
  query = query.order('match_number', { ascending: true });
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function fetchTournaments() {
  const { data, error } = await supabase
    .from('tournaments')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

async function fetchAnnouncements() {
  const { data, error } = await supabase
    .from('announcements')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

async function fetchSettings() {
  const { data, error } = await supabase.from('site_settings').select('*');
  if (error) throw error;
  const settings = {};
  (data || []).forEach(row => { settings[row.key] = row.value; });
  return settings;
}

async function fetchPlayerRankings(sortBy = 'total_points', limit = 20) {
  const { data, error } = await supabase
    .from('players')
    .select('*, teams(name, logo_url)')
    .order(sortBy, { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

/* ── ADMIN DATA MUTATION HELPERS ── */

async function upsertTeam(team) {
  const { data, error } = await supabase.from('teams').upsert(team).select().single();
  if (error) throw error;
  return data;
}

async function deleteTeam(id) {
  const { error } = await supabase.from('teams').delete().eq('id', id);
  if (error) throw error;
}

async function upsertPlayer(player) {
  const { data, error } = await supabase.from('players').upsert(player).select().single();
  if (error) throw error;
  return data;
}

async function deletePlayer(id) {
  const { error } = await supabase.from('players').delete().eq('id', id);
  if (error) throw error;
}

async function upsertMatch(match) {
  const { data, error } = await supabase.from('matches').upsert(match).select().single();
  if (error) throw error;
  return data;
}

async function deleteMatch(id) {
  const { error } = await supabase.from('matches').delete().eq('id', id);
  if (error) throw error;
}

async function upsertTournament(tournament) {
  const { data, error } = await supabase.from('tournaments').upsert(tournament).select().single();
  if (error) throw error;
  return data;
}

async function upsertAnnouncement(announcement) {
  const { data, error } = await supabase.from('announcements').upsert(announcement).select().single();
  if (error) throw error;
  return data;
}

async function deleteAnnouncement(id) {
  const { error } = await supabase.from('announcements').delete().eq('id', id);
  if (error) throw error;
}

async function updateSetting(key, value) {
  const { error } = await supabase.from('site_settings').upsert({ key, value }, { onConflict: 'key' });
  if (error) throw error;
}

async function uploadTeamLogo(file, teamId) {
  const ext = file.name.split('.').pop();
  const path = `${teamId}.${ext}`;
  const { error } = await supabase.storage.from('team-logos').upload(path, file, { upsert: true });
  if (error) throw error;
  const { data } = supabase.storage.from('team-logos').getPublicUrl(path);
  return data.publicUrl;
}

/* ── REALTIME SUBSCRIPTIONS ── */

function subscribeToTable(table, callback) {
  return supabase
    .channel(`realtime-${table}`)
    .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
      callback(payload);
    })
    .subscribe();
}

function subscribeToMatches(callback) { return subscribeToTable('matches', callback); }
function subscribeToAnnouncements(callback) { return subscribeToTable('announcements', callback); }
function subscribeToTeams(callback) { return subscribeToTable('teams', callback); }
function subscribeToPlayers(callback) { return subscribeToTable('players', callback); }
function subscribeToSettings(callback) { return subscribeToTable('site_settings', callback); }

/* ── UI HELPERS ── */

function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => { toast.classList.add('toast-show'); }, 10);
  setTimeout(() => {
    toast.classList.remove('toast-show');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Update nav auth state
async function updateNavAuth() {
  const session = await getSession();
  const authNav = document.getElementById('auth-nav-item');
  if (!authNav) return;

  if (session) {
    const profile = await getProfile();
    if (profile?.role === 'admin') {
      authNav.innerHTML = `
        <a href="admin.html" class="navbar-link" data-nav-link>Admin</a>
        <a href="#" class="navbar-link" data-nav-link onclick="signOut(); return false;">Logout</a>`;
    } else {
      authNav.innerHTML = `
        <a href="team-dashboard.html" class="navbar-link" data-nav-link>Dashboard</a>
        <a href="#" class="navbar-link" data-nav-link onclick="signOut(); return false;">Logout</a>`;
    }
  } else {
    authNav.innerHTML = `<a href="Signin.html" class="navbar-link" data-nav-link>Login</a>`;
  }
}

// Load live announcements bar
async function loadAnnouncementBar() {
  try {
    const announcements = await fetchAnnouncements();
    const bar = document.getElementById('announcement-bar');
    if (!bar || announcements.length === 0) return;
    const latest = announcements[0];
    bar.innerHTML = `<div class="announcement-bar announcement-${latest.type}"><span>${latest.title}:</span> ${latest.message}</div>`;
    bar.style.display = 'block';

    // Real-time updates
    subscribeToAnnouncements(() => { loadAnnouncementBar(); });
  } catch (e) { /* silent */ }
}

// Init on every page
document.addEventListener('DOMContentLoaded', () => {
  updateNavAuth();
  loadAnnouncementBar();
});

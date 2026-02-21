-- ============================================================
-- CODM Champions League - Supabase Database Schema
-- Run this SQL in Supabase SQL Editor (Dashboard > SQL Editor)
-- ============================================================

-- ============================================================
-- 1. TABLES
-- ============================================================

-- Tournaments
CREATE TABLE IF NOT EXISTS tournaments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'ongoing', 'completed')),
  registration_open BOOLEAN DEFAULT false,
  max_teams INT DEFAULT 12,
  start_date DATE,
  end_date DATE,
  prize_pool TEXT,
  rules TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Teams
CREATE TABLE IF NOT EXISTS teams (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tournament_id UUID REFERENCES tournaments(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  logo_url TEXT,
  player_count INT DEFAULT 0,
  group_name TEXT CHECK (group_name IN ('A', 'B')),
  wins INT DEFAULT 0,
  losses INT DEFAULT 0,
  draws INT DEFAULT 0,
  points INT DEFAULT 0,
  leader_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Profiles (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  role TEXT NOT NULL DEFAULT 'team_leader' CHECK (role IN ('admin', 'team_leader')),
  team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Players
CREATE TABLE IF NOT EXISTS players (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT DEFAULT 'Member' CHECK (role IN ('Leader', 'Member', 'Substitute')),
  kills INT DEFAULT 0,
  assists INT DEFAULT 0,
  bomb_plants INT DEFAULT 0,
  bomb_defuses INT DEFAULT 0,
  total_points INT DEFAULT 0,
  matches_played INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Matches
CREATE TABLE IF NOT EXISTS matches (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tournament_id UUID REFERENCES tournaments(id) ON DELETE CASCADE,
  team1_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  team2_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  team1_score INT DEFAULT 0,
  team2_score INT DEFAULT 0,
  round TEXT,
  match_number INT,
  match_date TEXT,
  match_time TEXT,
  group_name TEXT,
  bracket_type TEXT DEFAULT 'group' CHECK (bracket_type IN ('group', 'quarter_final', 'semi_final', 'final', 'lower_semi_final', 'lower_final')),
  status TEXT DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'live', 'completed')),
  winner_team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  map_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Match Player Stats (per-player stats for each match)
CREATE TABLE IF NOT EXISTS match_player_stats (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID REFERENCES matches(id) ON DELETE CASCADE,
  player_id UUID REFERENCES players(id) ON DELETE CASCADE,
  team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  kills INT DEFAULT 0,
  assists INT DEFAULT 0,
  bomb_plants INT DEFAULT 0,
  bomb_defuses INT DEFAULT 0,
  points INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Announcements (real-time news/alerts)
CREATE TABLE IF NOT EXISTS announcements (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT DEFAULT 'info' CHECK (type IN ('info', 'warning', 'success', 'live')),
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Site Settings (admin-controlled global settings)
CREATE TABLE IF NOT EXISTS site_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  value TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);


-- ============================================================
-- 2. INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_players_team ON players(team_id);
CREATE INDEX IF NOT EXISTS idx_matches_tournament ON matches(tournament_id);
CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status);
CREATE INDEX IF NOT EXISTS idx_match_stats_match ON match_player_stats(match_id);
CREATE INDEX IF NOT EXISTS idx_match_stats_player ON match_player_stats(player_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_teams_group ON teams(group_name);
CREATE INDEX IF NOT EXISTS idx_announcements_active ON announcements(is_active);


-- ============================================================
-- 3. ENABLE ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE match_player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 4. RLS POLICIES
-- ============================================================

-- Helper function: check if user is admin
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- TOURNAMENTS --
CREATE POLICY "Anyone can view tournaments" ON tournaments FOR SELECT USING (true);
CREATE POLICY "Admins can insert tournaments" ON tournaments FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "Admins can update tournaments" ON tournaments FOR UPDATE USING (is_admin());
CREATE POLICY "Admins can delete tournaments" ON tournaments FOR DELETE USING (is_admin());

-- TEAMS --
CREATE POLICY "Anyone can view teams" ON teams FOR SELECT USING (true);
CREATE POLICY "Admins can insert teams" ON teams FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "Admins can update teams" ON teams FOR UPDATE USING (is_admin());
CREATE POLICY "Team leaders can update own team" ON teams FOR UPDATE USING (auth.uid() = leader_user_id);
CREATE POLICY "Admins can delete teams" ON teams FOR DELETE USING (is_admin());
CREATE POLICY "Authenticated users can insert teams" ON teams FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- PROFILES --
CREATE POLICY "Users can view own profile" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Admins can view all profiles" ON profiles FOR SELECT USING (is_admin());
CREATE POLICY "Users can insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Admins can update any profile" ON profiles FOR UPDATE USING (is_admin());

-- PLAYERS --
CREATE POLICY "Anyone can view players" ON players FOR SELECT USING (true);
CREATE POLICY "Admins can insert players" ON players FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "Admins can update players" ON players FOR UPDATE USING (is_admin());
CREATE POLICY "Admins can delete players" ON players FOR DELETE USING (is_admin());
CREATE POLICY "Team leaders can manage own players" ON players FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM teams WHERE teams.id = team_id AND teams.leader_user_id = auth.uid())
);
CREATE POLICY "Team leaders can update own players" ON players FOR UPDATE USING (
  EXISTS (SELECT 1 FROM teams WHERE teams.id = team_id AND teams.leader_user_id = auth.uid())
);

-- MATCHES --
CREATE POLICY "Anyone can view matches" ON matches FOR SELECT USING (true);
CREATE POLICY "Admins can insert matches" ON matches FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "Admins can update matches" ON matches FOR UPDATE USING (is_admin());
CREATE POLICY "Admins can delete matches" ON matches FOR DELETE USING (is_admin());

-- MATCH PLAYER STATS --
CREATE POLICY "Anyone can view match stats" ON match_player_stats FOR SELECT USING (true);
CREATE POLICY "Admins can insert match stats" ON match_player_stats FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "Admins can update match stats" ON match_player_stats FOR UPDATE USING (is_admin());
CREATE POLICY "Admins can delete match stats" ON match_player_stats FOR DELETE USING (is_admin());

-- ANNOUNCEMENTS --
CREATE POLICY "Anyone can view active announcements" ON announcements FOR SELECT USING (true);
CREATE POLICY "Admins can insert announcements" ON announcements FOR INSERT WITH CHECK (is_admin());
CREATE POLICY "Admins can update announcements" ON announcements FOR UPDATE USING (is_admin());
CREATE POLICY "Admins can delete announcements" ON announcements FOR DELETE USING (is_admin());

-- SITE SETTINGS --
CREATE POLICY "Anyone can view settings" ON site_settings FOR SELECT USING (true);
CREATE POLICY "Admins can manage settings" ON site_settings FOR ALL USING (is_admin());


-- ============================================================
-- 5. REALTIME - Enable for live updates
-- ============================================================

ALTER PUBLICATION supabase_realtime ADD TABLE matches;
ALTER PUBLICATION supabase_realtime ADD TABLE announcements;
ALTER PUBLICATION supabase_realtime ADD TABLE teams;
ALTER PUBLICATION supabase_realtime ADD TABLE players;
ALTER PUBLICATION supabase_realtime ADD TABLE match_player_stats;
ALTER PUBLICATION supabase_realtime ADD TABLE tournaments;
ALTER PUBLICATION supabase_realtime ADD TABLE site_settings;


-- ============================================================
-- 6. FUNCTIONS & TRIGGERS
-- ============================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_tournaments_updated_at BEFORE UPDATE ON tournaments FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER tr_teams_updated_at BEFORE UPDATE ON teams FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER tr_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER tr_players_updated_at BEFORE UPDATE ON players FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER tr_matches_updated_at BEFORE UPDATE ON matches FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id, email, display_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
    CASE WHEN NEW.email = 'admin@gmail.com' THEN 'admin' ELSE 'team_leader' END
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- Recalculate team player_count when players change
CREATE OR REPLACE FUNCTION update_team_player_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE teams SET player_count = (SELECT COUNT(*) FROM players WHERE team_id = OLD.team_id) WHERE id = OLD.team_id;
    RETURN OLD;
  ELSE
    UPDATE teams SET player_count = (SELECT COUNT(*) FROM players WHERE team_id = NEW.team_id) WHERE id = NEW.team_id;
    IF TG_OP = 'UPDATE' AND OLD.team_id IS DISTINCT FROM NEW.team_id THEN
      UPDATE teams SET player_count = (SELECT COUNT(*) FROM players WHERE team_id = OLD.team_id) WHERE id = OLD.team_id;
    END IF;
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER tr_player_count AFTER INSERT OR UPDATE OR DELETE ON players FOR EACH ROW EXECUTE FUNCTION update_team_player_count();

-- Recalculate player aggregate stats from match_player_stats
CREATE OR REPLACE FUNCTION recalculate_player_stats()
RETURNS TRIGGER AS $$
DECLARE
  pid UUID;
BEGIN
  pid := COALESCE(NEW.player_id, OLD.player_id);
  UPDATE players SET
    kills = COALESCE((SELECT SUM(kills) FROM match_player_stats WHERE player_id = pid), 0),
    assists = COALESCE((SELECT SUM(assists) FROM match_player_stats WHERE player_id = pid), 0),
    bomb_plants = COALESCE((SELECT SUM(bomb_plants) FROM match_player_stats WHERE player_id = pid), 0),
    bomb_defuses = COALESCE((SELECT SUM(bomb_defuses) FROM match_player_stats WHERE player_id = pid), 0),
    total_points = COALESCE((SELECT SUM(points) FROM match_player_stats WHERE player_id = pid), 0),
    matches_played = COALESCE((SELECT COUNT(DISTINCT match_id) FROM match_player_stats WHERE player_id = pid), 0)
  WHERE id = pid;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER tr_recalc_player_stats
  AFTER INSERT OR UPDATE OR DELETE ON match_player_stats
  FOR EACH ROW EXECUTE FUNCTION recalculate_player_stats();


-- ============================================================
-- 7. STORAGE BUCKET for team logos
-- ============================================================

INSERT INTO storage.buckets (id, name, public) VALUES ('team-logos', 'team-logos', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can view team logos" ON storage.objects FOR SELECT USING (bucket_id = 'team-logos');
CREATE POLICY "Authenticated users can upload logos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'team-logos' AND auth.role() = 'authenticated');
CREATE POLICY "Admins can delete logos" ON storage.objects FOR DELETE USING (bucket_id = 'team-logos' AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));


-- ============================================================
-- 8. SEED DATA — Admin user + default tournament + default settings
-- ============================================================

-- Default site settings
INSERT INTO site_settings (key, value) VALUES
  ('site_title', 'GG Presents CODM Champions League'),
  ('registration_status', 'closed'),
  ('hero_subtitle', 'Tournament Made For SND Lovers!'),
  ('announcement_banner', ''),
  ('champion_team_id', NULL)
ON CONFLICT (key) DO NOTHING;

-- Default tournament
INSERT INTO tournaments (name, description, status, registration_open, max_teams, start_date, end_date, prize_pool, rules)
VALUES (
  'CODM Champions League Season 1',
  'GG Presents Call of Duty Mobile Champions League - 12 teams compete in Search & Destroy',
  'completed',
  false,
  12,
  '2025-05-25',
  '2025-06-05',
  'TBD',
  'Format: Search & Destroy (SND)\nScoring: Kills = 3pts, Assists = 1pt, Bomb Plant/Defuse = 5pts\nGroup Stage: 6 teams per group, round-robin\nBracket: Top 4 from each group advance to Quarter Finals\nBracket Format: Higher Bracket + Lower Bracket\nMatch Format: Best of 5 (group), Best of 3 (bracket)'
);


-- ============================================================
-- NOTE: After running this SQL, create the admin user:
--
-- Go to Supabase Dashboard > Authentication > Users > Add User
-- Email: admin@gmail.com
-- Password: admin000
--
-- The trigger will auto-create a profile with role='admin'
-- because the email matches 'admin@gmail.com'
-- ============================================================

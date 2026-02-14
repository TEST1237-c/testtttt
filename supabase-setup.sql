-- Exécute ce SQL dans Supabase (SQL Editor) pour créer la table
-- Dashboard Supabase > SQL Editor > New query

CREATE TABLE IF NOT EXISTS content (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('film', 'serie')),
  title TEXT NOT NULL,
  image TEXT,
  video_url TEXT NOT NULL,
  duration TEXT DEFAULT '-',
  year TEXT DEFAULT '-',
  genre TEXT DEFAULT '-',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Autoriser lecture publique
ALTER TABLE content ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lecture publique" ON content
  FOR SELECT USING (true);

CREATE POLICY "Insert publique" ON content
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Update publique" ON content
  FOR UPDATE USING (true);

CREATE POLICY "Delete publique" ON content
  FOR DELETE USING (true);

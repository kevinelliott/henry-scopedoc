import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://cducklitnlqzaplaowow.supabase.co';
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdWNrbGl0bmxxemFwbGFvd293Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI1MTQyMTIsImV4cCI6MjA4ODA5MDIxMn0.TqDVdWNDT5fdbcEdqPQVawPaOJn5ZzGveNxrri3FDj0';

export const supabase = createClient(url, key);

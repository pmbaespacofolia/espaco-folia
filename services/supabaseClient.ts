
import { createClient } from '@supabase/supabase-js';


const SUPABASE_URL = 'https://hyjqapbuaaiuwbfqfixt.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh5anFhcGJ1YWFpdXdiZnFmaXh0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjcyOTk0MjEsImV4cCI6MjA4Mjg3NTQyMX0.dFBXTZbgqn3nVqzWmWzbRE7N2I0Z08bBWmC7qxyXhfM';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

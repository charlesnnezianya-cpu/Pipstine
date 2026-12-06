import fs from 'fs';
import path from 'path';

export function loadSupabaseSchemaSql(): string {
  const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    return fs.readFileSync(schemaPath, 'utf-8');
  }
  return '-- supabase/schema.sql not found in workspace.';
}

import { build } from 'esbuild';
import { copyFile } from 'node:fs/promises';

await build({
  stdin:{contents:"export {createClient} from '@supabase/supabase-js';",resolveDir:process.cwd(),sourcefile:'supabase-browser.js'},
  bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,
  legalComments:'inline',outfile:'src/vendor/supabase.mjs'
});
await copyFile('node_modules/@supabase/supabase-js/LICENSE','src/vendor/supabase-LICENSE');
console.log('Built the local Supabase browser client.');

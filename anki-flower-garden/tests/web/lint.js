/* bun run lint [files...]: every .js file must parse. Exits 1 and names the file if one does not.
 * With no files it checks the add-on's page files, these tests and the mockup. */
import { Glob } from 'bun';
import { existsSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
let files = process.argv.slice(2);
if (!files.length) for (const p of ['src/anki_garden/web/*.js', 'tests/web/**/*.js', 'design/mockups/glasshouse/*.js']) files.push(...new Glob(p).scanSync({ cwd: root, absolute: true }));
files = files.filter((f) => /\.[cm]?js$/.test(f));
const gone = files.filter((f) => !existsSync(f)); // a commit that deletes a file may still name it
if (gone.length) console.log('not there, skipped: ' + gone.join(', '));
files = files.filter((f) => existsSync(f));

const parser = new Bun.Transpiler({ loader: 'js' });
let bad = 0;
for (const f of files) {
  try { parser.transformSync(await Bun.file(f).text()); } catch (e) {
    bad++;
    const errors = e.errors?.length ? e.errors : [e];
    for (const x of errors) console.error(`${f}${x.position ? `:${x.position.line}:${x.position.column}` : ''}: ${x.message}`);
  }
}
console.log(`${files.length} files, ${bad} with errors`);
process.exit(bad ? 1 : 0);

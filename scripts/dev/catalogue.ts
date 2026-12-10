// The catalogue as a tool sees it: npx tsx scripts/dev/catalogue.ts [theme|all] [text|json|schema] [none|main|all] [slots|list|union]
import '../../src/node';
import { catalogueText, configSchema, describeCatalogue, Theme, THEMES } from '../../src';

const [world = 'all', what = 'text', colors = 'main', parts = 'slots'] = process.argv.slice(2);
const theme = THEMES.includes(world as Theme) ? (world as Theme) : null;
if (what === 'json') console.log(JSON.stringify(describeCatalogue(theme), null, 2));
else if (what === 'schema') console.log(JSON.stringify(configSchema(theme, { colors: colors as 'none' | 'main' | 'all', parts: parts as 'slots' | 'list' | 'union' }), null, 2));
else process.stdout.write(catalogueText(theme));

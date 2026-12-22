#!/usr/bin/env node
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {registerKuguTools,guideUri} from './tools.mjs'
import pkg from './package.json' with {type:'json'}

const server=new McpServer({name:'kugu',version:pkg.version},{
  instructions:'Read '+guideUri+' for the Custom v1 design guide. Supply 3 to 6 iPhone captures or an Apple listing. Choose 1 to 6 outputs. The default six ($5.82) combine three creative openings with three views of the app in use. Supply whole app screens for the closing trio. Listing imports check the developer’s public pages for full screens. With posters alone, use continuous excerpts of real UI. Review and limited revisions are included in the quote. Omit brief for automatic art direction and backgrounds. Include "plain backgrounds" in brief to keep all frames flat. Call kugu_estimate and kugu_usage before kugu_generate. Get explicit approval for the exact total. Local generation requires KUGU_ALLOW_LIVE=1 and approved_live_cents matching that quote. Results expire 24 hours after success.'})
registerKuguTools(server,{mode:'stdio'})
await server.connect(new StdioServerTransport())

#!/usr/bin/env node
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {registerKuguTools} from './tools.mjs'
import pkg from './package.json' with {type:'json'}

const server=new McpServer({name:'kugu',version:pkg.version,
  instructions:'Kugu designs App Store screenshot sets from three iPhone captures. Use kugu_estimate and kugu_usage before kugu_generate. Test keys render fixed layouts for free; live keys spend real money and need KUGU_ALLOW_LIVE=1 plus the exact approved_live_cents. Results expire 24 hours after success.'})
registerKuguTools(server,{mode:'stdio'})
await server.connect(new StdioServerTransport())

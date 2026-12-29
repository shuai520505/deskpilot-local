import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { writeFile } from 'node:fs/promises'
import { desktop, tools } from './desktop.js'

const [command,mode='demo',action,raw='{}',file='frame.png'] = process.argv.slice(2)
const run = desktop(mode)
if (command === 'serve') {
  const server = new McpServer({name:'deskpilot-local',version:'0.1.0'})
  for (const [name,[description,inputSchema]] of Object.entries(tools)) {
    if (mode === 'observe' && name !== 'screenshot') continue
    server.registerTool(name,{description:mode+' | '+description,inputSchema},async args=>{
      const {data,...state} = await run(name,args)
      const content = [{type:'text',text:JSON.stringify(state)}]
      if (data) content.push({type:'image',mimeType:'image/png',data})
      return {content}
    })
  }
  await server.connect(new StdioServerTransport())
} else if (command === 'run') {
  const {data,...state} = await run(action,JSON.parse(raw))
  if (data) {
    await writeFile(file,Buffer.from(data,'base64'),{flag:'wx'})
    state.file = file
  }
  console.log(JSON.stringify(state))
} else {
  console.log('node index.js serve [demo|observe|control]\nnode index.js run MODE ACTION [JSON] [new.png]\nActions: '+Object.keys(tools).join(', '))
  if (command) process.exitCode = 1
}

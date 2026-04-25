import fs from 'node:fs'
import { toJSONSchema, z } from 'zod'

const readFile = (args: { path: string }) => {
  const fileExists = fs.existsSync(args.path)

  if (!fileExists) {
    return `File does not exist at ${args.path}`
  }

  return fs.readFileSync(args.path, 'utf8')
}

const tool_defs = [
  {
    name: 'read_file',
    description: 'Read a file from the local file system',
    args: z.object({
      path: z.string(),
    }),
    execute: readFile,
  },
]

const tools = tool_defs.map((item) => ({
  name: item.name,
  description: item.description,
  input_schema: {
    ...toJSONSchema(item.args),
    type: 'object' as const,
  },
}))

console.log(JSON.stringify(tools, null, 2))

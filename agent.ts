import fs from 'node:fs'
import readline from 'node:readline'
import {
  type Content,
  type FunctionDeclaration,
  GoogleGenAI,
  Type,
} from '@google/genai'
import chalk from 'chalk'
import { toJSONSchema, z } from 'zod'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
})

const getUserInput = (): Promise<string> => {
  return new Promise((resolve) => {
    rl.question('You: ', (response) => resolve(response))
  })
}

const readFile = (args: { path: string }) => {
  if (!fs.existsSync(args.path)) {
    return `File does not exist at ${args.path}`
  }
  return fs.readFileSync(args.path, 'utf8')
}

const tool_defs = [
  {
    name: 'read_file',
    description: 'Read a file from the local file system',
    args: z.object({ path: z.string() }),
    execute: readFile,
  },
]

const functionDeclarations: FunctionDeclaration[] = tool_defs.map((item) => {
  const { $schema, ...schema } = toJSONSchema(item.args) as Record<
    string,
    unknown
  >
  return {
    name: item.name,
    description: item.description,
    parameters: { ...schema, type: Type.OBJECT },
  }
})

const executeTool = (name: string, args: any) => {
  const tool = tool_defs.find((t) => t.name === name)
  if (!tool) return 'tool not found'
  return tool.execute(tool.args.parse(args))
}

const run = async () => {
  const conversations: Content[] = []
  let processUserInput = true

  console.log(chalk.cyanBright('hi, I am Gemini. Type q or exit to quit.'))
  while (true) {
    if (processUserInput) {
      const userInput = await getUserInput()
      if (userInput === 'q' || userInput === 'exit') {
        const filename = `conversations/${Date.now()}.json`
        await Bun.write(filename, JSON.stringify(conversations, null, 2))
        break
      }
      conversations.push({ role: 'user', parts: [{ text: userInput }] })
    }

    processUserInput = true

    const completion = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: conversations,
      config: {
        tools: [{ functionDeclarations }],
      },
    })

    const parts = completion.candidates?.[0]?.content?.parts ?? []

    for (const part of parts) {
      if (part.text) {
        conversations.push({ role: 'model', parts: [{ text: part.text }] })
        console.log(chalk.cyanBright(`Gemini: ${part.text}`))
      } else if (part.functionCall) {
        const { name, args } = part.functionCall
        if (!name) continue
        console.log(chalk.yellow(`tool: ${name}(${JSON.stringify(args)})`))

        conversations.push({
          role: 'model',
          parts: [{ functionCall: { name, args } }],
        })

        const result = executeTool(name, args)
        conversations.push({
          role: 'user',
          parts: [{ functionResponse: { name, response: { result } } }],
        })

        processUserInput = false
      }
    }
  }
  rl.close()
}

run()

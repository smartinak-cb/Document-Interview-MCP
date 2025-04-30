# Using Document Interview MCP with Claude Desktop

## Quick Start

1. **Build and start the MCP server** (from the document-interview-mcp directory):
   ```bash
   # Build the TypeScript code
   npm run build
   
   # Start the MCP server
   npm start
   ```

2. **Connect Claude Desktop to your MCP server**:
   - Open Claude Desktop
   - Start a new conversation
   - Type `/mcp` in the message field
   - Enter this command in the dialog: 
     ```
     node /Users/sanskritiakhoury/Documents/coinbase/SanskritiCoop/document-interview-mcp/dist/interview-mcp.js
     ```
   - Click "Run"

3. **Start using document templates**:
   - Type "Let's create a Mini PRD document" or "Start an interview for a mini-prd template"
   - Follow Claude's guided interview process

## Troubleshooting

If you get an error like "Cannot use import statement outside a module":

1. Make sure you've compiled the TypeScript code:
   ```bash
   npm run build
   ```

2. Check that package.json has `"type": "module"` in it (it should now).

3. Make sure you're running the compiled JavaScript file from the dist directory:
   ```bash
   node dist/interview-mcp.js
   ```
   
4. If Claude can't connect to the MCP server, make sure:
   - The server is running in a terminal window
   - You're using the full path to the JavaScript file
   - You've correctly built the TypeScript code 
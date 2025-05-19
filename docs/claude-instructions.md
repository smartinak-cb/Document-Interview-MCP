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
   - Enter this command in the dialog, **making sure to replace `/path/to/your/project/` with the actual absolute path to the `document-interview-mcp` directory on your system**: 
     ```
     node /path/to/your/project/document-interview-mcp/dist/interview-mcp.js
     ```
   - Click "Run"

3. **Start using document templates**:
   - Example: "Let's create a Mini PRD document" or "Start an interview for a mini-prd template"
   - You can also say things like:
     - "Use the mini-prd tool to get questions for section 0."
     - "Ask for improvement suggestions for the current section of my mini-prd."
     - "Add an attachment named 'logo.png' of type 'image' with URL 'http://example.com/logo.png' to section 1 of the mini-prd."
     - "Generate a markdown draft of my mini-prd."
     - "Export my mini-prd document as HTML."
   - Follow Claude's guided interview process.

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
   - The server is running in a terminal window (you should see "Document Interview Server running...").
   - You're using the **correct full absolute path** to the `dist/interview-mcp.js` file in the `/mcp` command.
   - You've correctly built the TypeScript code using `npm run build`. 
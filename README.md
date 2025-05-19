# Document Interview MCP Server

A Model Context Protocol (MCP) server that helps users create structured documents through a conversational interface with an LLM like Claude.

## Features

- Interactive document creation through guided interviews.
- Section-by-section completion with LLM-driven evaluation and guidance.
- Rich media attachment support for images, diagrams, documents, and other file types within document sections.
- Multiple export formats: functional Markdown and styled HTML. DOCX and PDF exports are currently placeholders that output HTML content.
- Structured prompts (`start-interview`, `improve-section`, `add-attachment`) to initiate key workflows.
- A comprehensive `mini-prd` tool that acts as a facade for most server capabilities, streamlining the Mini PRD creation process (including starting, getting questions, updating sections, managing attachments, generating drafts, and exporting).
- Helper functions for dynamic follow-up questions, status reports, and suggesting next actions.
- In-memory state management for document templates (currently includes a "Mini PRD" template).

## Installation

### 1. Install dependencies:

```bash
# Create a new directory and navigate to it
mkdir document-interview-mcp
cd document-interview-mcp

# Initialize a new npm project
npm init -y

# Install the Model Context Protocol SDK and other dependencies
npm install @modelcontextprotocol/sdk zod
```

### 2. Copy the interview-mcp.ts file into your project directory.

### 3. Build the TypeScript file:

```bash
# Install TypeScript if you don't have it
npm install -g typescript

# Create a tsconfig.json file
echo '{
  "compilerOptions": {
    "target": "ES2020",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "esModuleInterop": true,
    "outDir": "dist",
    "strict": true
  },
  "include": ["*.ts"]
}' > tsconfig.json

# Compile the TypeScript code
tsc
```

## Using with Claude

### 1. Running the MCP Server

Ensure you have built the project using `npm run build` or `tsc`.

```bash
# Run the compiled JavaScript file from the project root
node dist/interview-mcp.js
```
You should see "Document Interview Server running..." logged to your terminal (stderr).

### 2. Connecting with Claude

To use this MCP server with Claude:

1.  Open Claude (e.g., in Claude Desktop).
2.  Start a new conversation.
3.  Type `/mcp` in the message field.
4.  Enter the command to run the server. **You MUST use the absolute path to `dist/interview-mcp.js` on your system.** For example:
    ```
    node /Users/yourusername/projects/document-interview-mcp/dist/interview-mcp.js
    ```
    Replace `/Users/yourusername/projects/document-interview-mcp/` with the actual path to the project on your machine.
5.  Click "Run".
6.  Once connected, you can start interacting with the server.

Example prompts to use with Claude:

-   "Let's create a Mini PRD document" (uses the `start-interview` prompt for `templateId: 'mini-prd'`)
-   "Start an interview for a mini-prd template"
-   "Use the mini-prd tool to get questions for section 0."
-   "Help me improve the Summary section of my mini-prd." (could trigger the `improve-section` prompt)
-   "I want to add an attachment to the Proposal Details section: name 'Architecture Diagram', type 'diagram', url 'http://example.com/arch.png'." (could trigger `add-attachment` prompt or be used with `mini-prd` tool)
-   "Generate a markdown draft of the mini-prd."
-   "Export the document as HTML."

## Available Prompts

The server provides the following built-in prompts that can be invoked by the LLM:

-   `start-interview`: Initiates a guided document creation session for a specified template (e.g., "mini-prd"). Resets template content and attachments.
-   `improve-section`: Guides the LLM to request improvement suggestions for a specific document section, providing context like section purpose, questions, and current content.
-   `add-attachment`: Facilitates adding an attachment (name, type, URL) to a specific document section.

*Note: An `export-document` prompt is defined in the source code but is not currently registered with the server, so it cannot be directly invoked as a prompt. Export functionality is available via the `export-document` tool or the `mini-prd` tool with the `export_document` action.*

## Available Templates

Currently, the system includes:

-   **Mini PRD Template**: A detailed Product Requirements Document template with sections like Summary, Timeline, Problem Definition, Proposal Details, Success Metrics, Concerns, Partner Teams, and Additional Resources.

## Extending

You can extend this MCP server by:

1. Adding new document templates
2. Creating additional prompt types
3. Supporting more export formats
4. Enhancing the evaluation logic

## Troubleshooting

If you encounter issues:

- Make sure you have installed all dependencies correctly
- Check that you're running the compiled JavaScript file (`dist/interview-mcp.js`) and not the TypeScript source file (`interview-mcp.ts`).
- Verify that Claude has been configured with the **correct absolute path** to your `dist/interview-mcp.js` file when using the `/mcp` command.
- Ensure the MCP server is running in your terminal before attempting to connect Claude (look for the "Document Interview Server running..." message). 
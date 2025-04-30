# Document Interview MCP Server

A Model Context Protocol (MCP) server that helps users create structured documents through a conversational interface with Claude.

## Features

- Interactive document creation through guided interviews
- Section-by-section completion with automatic evaluation
- Rich media attachment support for images, diagrams, and other files
- Multiple export formats (Markdown, HTML, Word, PDF)
- Structured prompts for a more natural conversation flow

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

```bash
# Run the compiled JavaScript file
node dist/interview-mcp.js
```

### 2. Connecting with Claude

To use this MCP server with Claude:

1. Open Claude in Claude Desktop or at claude.ai
2. Click the "+" button next to the home icon to start a new conversation
3. Click on the command menu (/) and select "Run MCP" or type `/mcp`
4. Enter the command to run the server (typically `node dist/interview-mcp.js`)
5. Once connected, ask Claude to start a document interview

Example prompts to use with Claude:

- "Let's create a Mini PRD document"
- "Start an interview for a mini-prd template"
- "Help me fill out the Summary section"
- "I want to improve the Timeline section"
- "Add an image attachment to the Proposal Details section"
- "Export the document as HTML"

## Available Prompts

The server provides the following built-in prompts:

- `start-interview`: Start a guided document creation session
- `improve-section`: Get suggestions for improving a specific document section
- `add-attachment`: Add rich media to a document section
- `export-document`: Generate a document in various formats

## Available Templates

Currently, the system includes:

- **Mini PRD Template**: A 2-page Product Requirements Document template with 8 sections

## Extending

You can extend this MCP server by:

1. Adding new document templates
2. Creating additional prompt types
3. Supporting more export formats
4. Enhancing the evaluation logic

## Troubleshooting

If you encounter issues:

- Make sure you have installed all dependencies correctly
- Check that you're running the compiled JavaScript file (not the TypeScript file)
- Verify that Claude has permission to access your local environment
- Ensure the MCP server is running before attempting to connect Claude 
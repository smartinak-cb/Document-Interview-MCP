# MCP Interviewer

MCP Interviewer is a Model Context Protocol (MCP) server that helps users create structured documents like Product Requirements Documents (PRDs) through a conversational interface with an LLM like Claude.

## Features

-   Interactive document creation through guided interviews.
-   Support for multiple document templates, including **Mini PRD** and **Problem and Proposed Solution (PPS)**.
-   Section-by-section completion with LLM-driven evaluation and guidance.
-   Rich media attachment support for images, diagrams, and other files.
-   Multiple export formats:
    -   **Functional**: Markdown and styled HTML.
    -   **Placeholder**: DOCX and PDF formats currently output HTML content; full support is in development.
-   Structured prompts (`start-interview`, `improve-section`, `add-attachment`, `start-pps`) to initiate key workflows.
-   Comprehensive facade tools (`mini-prd`, `pps`) for streamlined interaction.
-   In-memory state management for document templates.

## Installation

```bash
# Clone or download the repository
git clone https://github.com/your-repo/document-interview-mcp.git
cd document-interview-mcp

# Install dependencies
npm install

# Build the TypeScript code
npm run build
```

## Using with Claude Desktop

### 1. Running the MCP Server

The server is designed to be launched directly by an MCP client like Claude Desktop. Ensure you have built the project first:

```bash
npm run build
```

You can also run it standalone for testing:

```bash
npm start
```

You should see "Document Interview Server running..." in your terminal.

### 2. Connecting with Claude Desktop

To use MCP Interviewer with Claude, you must configure Claude Desktop to launch the server.

1.  Open Claude Desktop's configuration file, located at:
    *   **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
    *   **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`
    (Create the file if it doesn't exist).

2.  Add the server configuration. **You MUST use the full, absolute path to `dist/interview-mcp.js` on your system.**

    ```json
    {
      "mcpServers": {
        "mcp-interviewer": {
          "command": "node",
          "args": [
            "/path/to/your/project/document-interview-mcp/dist/interview-mcp.js"
          ]
        }
      }
    }
    ```
    Replace `/path/to/your/project/document-interview-mcp/` with the correct path on your machine.

3.  Restart Claude Desktop completely.

4.  Once connected, you can start interacting with the server.

### Example Prompts with Claude:

-   `"Let's create a Mini PRD document"`
-   `"Start an interview for a pps template"`
-   `"Use the mini-prd tool to get questions for section 0."`
-   `"Help me improve the Summary section of my mini-prd."`
-   `"Add an attachment to the Proposal Details section: name 'Architecture Diagram', type 'diagram', url 'http://example.com/arch.png'."`
-   `"Generate a markdown draft of the pps."`
-   `"Export the mini-prd as HTML."`

## Available Prompts

The server provides built-in prompts to guide the LLM for key workflows:

-   `start-interview`: Initiates a guided interview for a specified template (e.g., "mini-prd").
-   `start-pps`: A convenience prompt to start an interview for the PPS template.
-   `improve-section`: Asks the LLM to provide improvement suggestions for a section.
-   `add-attachment`: Guides the LLM to add a new attachment to a section.

*Note: An `export-document` prompt is defined but not registered, so it cannot be invoked directly. Exporting is available via the `export-document` tool or facade tools like `mini-prd`.*

## Available Templates

-   **Mini PRD Template**: A concise 2-page Product Requirements Document with sections for Summary, Timeline, Problem, Proposal, Success Metrics, and more.
-   **Problem and Proposed Solution (PPS) Template**: A hyper-concise document for surfacing issues and outlining solutions, with sections for TL;DR, Problem, Proposed Solution, and Options Analysis.

## Extending

You can extend MCP Interviewer by:

1.  Adding new `DocumentTemplate` objects to the `documentTemplates` record in `interview-mcp.ts`.
2.  Creating new tools or prompts to support new workflows.
3.  Implementing full support for DOCX and PDF exports by integrating a library like `docx` or `puppeteer`.

## Troubleshooting

-   **Server Not Connecting in Claude**:
    -   Verify the `command` and `args` in `claude_desktop_config.json` use the correct **absolute path** to the compiled `dist/interview-mcp.js`.
    -   Ensure you have run `npm run build` successfully.
    -   Restart Claude Desktop after any configuration changes.
-   **"Cannot use import statement outside a module" error**:
    -   Make sure your `package.json` includes `"type": "module"`.
    -   Confirm you are running the server from the `dist` directory. 
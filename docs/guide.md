# MCP Interviewer: A Comprehensive Guide

Welcome to MCP Interviewer! This guide provides everything you need to know, from getting started quickly to understanding the deep technical details of the server.

## Quick Start

This chapter is for anyone who wants to start using MCP Interviewer immediately, including product managers, project managers, and developers who want to see it in action.

### What is MCP Interviewer?

MCP Interviewer is a server that connects to AI applications like Claude Desktop. It uses the Model Context Protocol (MCP) to provide tools and templates that guide you through an interview process. The end result is a well-structured document, such as a Product Requirements Document (PRD).

Think of it as having an expert consultant walk you through filling out a complex form, ensuring you cover all the necessary points.

### 1.1. Prerequisites

Before you start, please ensure you have:

*   **Claude Desktop App**: Installed and updated to the latest version. You can download it from [claude.ai/download](https://claude.ai/download).
*   **Node.js**: Installed on your system. This is required to run the MCP server. You can download it from [nodejs.org](https://nodejs.org).

### Setup & Configuration

Follow these steps to connect MCP Interviewer to Claude.

#### Step 1: Build the Server

First, you need to build the server from the project's source code. Open a terminal or command prompt in the `document-interview-mcp` project directory and run:

```bash
npm install && npm run build
```

This command installs the necessary dependencies and compiles the server code.

#### Step 2: Configure Claude Desktop

Next, you need to tell Claude Desktop how to run the MCP Interviewer server.

1.  Open Claude Desktop's Developer Settings configuration file, located at:
    *   **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
    *   **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

    If the file doesn't exist, create it.

2.  Copy and paste the following configuration into the file. **Make sure to replace `/path/to/your/project/` with the actual absolute path to the `document-interview-mcp` directory on your system.**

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

#### Step 3: Restart Claude and Verify Connection

**Restart Claude Desktop completely** for the changes to take effect.

Once restarted, you should see a **hammer icon** (🔨) in the bottom-right of the chat input field. This indicates a successful connection.

### Start an Interview

You can now start an interview with a simple prompt. MCP Interviewer comes with two powerful templates:

*   **Mini PRD**: A concise Product Requirements Document.
*   **PPS**: A "Problem and Proposed Solution" document for clear issue framing.

#### Example Prompts:

*   `"Let's create a Mini PRD document"`
*   `"Start an interview for a pps template"`

Claude will then guide you through the sections of the selected template.

#### Full Workflow Example

1.  **Start**: `"Start an interview for a mini-prd template"`
2.  **Answer Questions**: Claude will ask you questions for the first section. Provide your answers.
3.  **Add an Attachment**: `"Add an attachment named 'logo.png' of type 'image' with URL 'http://example.com/logo.png' to section 1 of the mini-prd."`
4.  **Check Progress**: `"What's the status of my mini-prd?"`
5.  **Generate a Draft**: `"Generate a markdown draft of my mini-prd."`
6.  **Export**: `"Export my mini-prd document as HTML."`

### 1.4. Understanding Export Formats

You can export your document at any time. The available formats are:

*   **Markdown & HTML**: Fully functional and recommended for use.
*   **DOCX & PDF**: These are currently **placeholders** and will output HTML content. Full support is in development.

---

## Technical Details

This chapter is for developers and advanced users who want to understand the inner workings of MCP Interviewer, extend its functionality, or integrate with it.

### Architecture Overview

MCP Interviewer is a Node.js server built with TypeScript using the `@modelcontextprotocol/sdk`. It operates on a simple but powerful architecture:

*   **MCP Server Core**: Manages the connection with an MCP client (like Claude Desktop) via a standard input/output (`stdio`) transport layer.
*   **In-Memory State**: The server maintains the state of document interviews in memory. Session data is not persisted between server restarts.
*   **Template Engine**: A set of interfaces (`DocumentTemplate`, `DocumentSection`) define the structure of available documents.
*   **Helper Functions**: A `documentHelpers` module encapsulates the logic for document manipulation (generating drafts, reports, HTML exports).
*   **Tools & Prompts**: The server registers a collection of tools and prompts that the LLM uses to guide the interview and perform actions.

### Document Templates

#### Mini PRD Template

*   **ID**: `mini-prd`
*   **Description**: A concise template for capturing essential product or feature requirements.
*   **Sections**: Summary, Timeline, Problem, Proposal Details, Success Metrics, Concerns, Partner Teams, Additional Resources.

#### Problem and Proposed Solution (PPS) Template

*   **ID**: `pps`
*   **Description**: A hyper-concise document for surfacing issues and outlining solutions, emphasizing plain language and bullet points.
*   **Sections**: TL;DR, Document Metadata, Problem, Proposed Solution, Options Analysis.

### Tool Reference

#### Core Interview Tools

| Tool                               | Description                                                               |
| ---------------------------------- | ------------------------------------------------------------------------- |
| `start-document-interview`         | Initializes a new interview for a given template ID.                      |
| `get-section-questions`            | Retrieves the guiding questions for a specific section.                   |
| `update-document-section`          | Updates the content and completion state of a section.                    |
| `evaluate-section-quality`         | Asks the LLM to evaluate a section's content.                             |
| `get-section-improvement-suggestions` | Asks the LLM for suggestions to improve a section.                        |
| `get-document-status`              | Generates a report on the completion status of all sections.              |
| `get-next-incomplete-section`      | Identifies the next section that needs work.                              |
| `generate-document-draft`          | Creates a complete Markdown draft of the document.                        |
| `manage-section-attachments`       | Adds, removes, or lists attachments for a section.                        |
| `export-document`                  | Exports the document to a specified format.                               |

#### Facade Tools

To simplify workflows, the server provides facade tools that bundle core functionality for a specific template:

*   **`mini-prd`**: Manages the entire Mini PRD workflow.
*   **`pps`**: Manages the entire PPS workflow.

### Prompt Reference

| Prompt                | Description                                                          |
| --------------------- | -------------------------------------------------------------------- |
| `start-interview`     | Starts a guided interview for a specified `templateId`.              |
| `start-pps`           | A shortcut prompt to begin an interview for the `pps` template.      |
| `improve-section`     | Guides the LLM to get and present improvement suggestions for a section. |
| `add-attachment`      | Guides the LLM through the process of adding an attachment.          |

*Note: An `export-document` prompt is defined in the source code but is **not registered** and thus not invokable.*

### Potential Issues and Future Refinements

*   **State Management**: The server uses in-memory state. For production use, this should be replaced with a persistent storage solution.
*   **Export Functionality**: As noted, DOCX and PDF exports are placeholders. A future enhancement would be to integrate libraries like `docx` and `puppeteer`.
*   **Error Handling**: Current error handling is basic and could be made more robust for a production system.

---

## Troubleshooting

*   **No Hammer Icon in Claude**:
    *   Ensure the path in `claude_desktop_config.json` is the **full absolute path** and is correct.
    *   Make sure you have run `npm install && npm run build` successfully.
    *   Restart Claude Desktop completely after making changes.

*   **Errors in Terminal**:
    *   If you see "Cannot use import statement outside a module", ensure your `package.json` contains `"type": "module"`.
    *   Ensure you are running the compiled JavaScript file from the `dist` directory. 
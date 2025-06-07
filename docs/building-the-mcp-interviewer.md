# Building the MCP Interviewer

This document provides a detailed, tutorial-style guide to the `MCP Interviewer` server. It serves as both a technical explanation of the project and a practical example of how to build a feature-rich MCP server using the TypeScript SDK.

## What is MCP Interviewer?

MCP Interviewer is an MCP server designed to facilitate a guided, interactive interview process between a user and a Large Language Model (LLM). The goal is to collaboratively create a high-quality, structured document, such as a Product Requirements Document (PRD) or a Problem and Proposed Solution (PPS) document.

This guide will walk you through its construction, covering everything from server setup and data structures to implementing tools and prompts.

**Note on the code:** This server is a functional prototype. While core features are robust, aspects like persistent state management and error handling are simplified.

### The Role of MCP

The Model Context Protocol (MCP) standardizes how applications (like this server) expose data and functionality to LLMs. This allows an LLM client (e.g., Claude Desktop) to interact with many different external systems through a single, consistent interface.

This project demonstrates several key MCP concepts:
*   **Server**: The central component that handles communication and exposes capabilities.
*   **Tools**: Functions the LLM can call to perform actions (e.g., update a document section, generate a draft).
*   **Prompts**: Pre-defined conversation starters that guide the LLM on how to use the server's tools for specific tasks (e.g., starting a new interview).

---

## 1. Server Initialization

The first step is to initialize an `McpServer` instance from the SDK. This object is the core of our application.

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z, ZodTypeAny } from "zod";

// Create the MCP server
const server = new McpServer({
  version: "1.0.1"
}, {
  capabilities: {
    prompts: {} // Explicitly enable the prompts capability
  }
});
```
-   **`name` & `version`**: Basic identification for the server.
-   **`capabilities`**: Declares which MCP features the server supports. Here, we enable `prompts`. The `tools` capability is enabled implicitly when we call `server.tool()`.
-   **`zod`**: We import `zod` at the top. It's a schema declaration and validation library we use extensively to ensure type safety for tool arguments and our data structures.

## 2. Defining Data Structures

Clear data structures are crucial for managing the document's state during an interview.

#### Core Zod Schemas
We define reusable Zod schemas for common data types to ensure consistency.

```typescript
const attachmentTypeSchema = z.enum(["image", "diagram", "document", "other"]);
const exportFormatSchema = z.enum(["markdown", "html", "docx", "pdf"]);
const completionStateSchema = z.enum(["Not Started", "Rough", "Good", "Excellent"]);
const attachmentActionSchema = z.enum(["add", "remove", "list"]);
```

#### TypeScript Interfaces
We use TypeScript interfaces to define the shape of our main data objects.

The `DocumentSection` interface defines a single section within a document. Notice how we use `z.infer` to derive TypeScript types directly from our Zod schemas.

```typescript
interface DocumentSection {
  title: string;
  description: string;
  questions: string[];
  completionState: z.infer<typeof completionStateSchema>;
  content: string;
  attachments?: Array<{
    name: string;
    type: z.infer<typeof attachmentTypeSchema>;
    url: string;
    description?: string;
  }>;
}
```

The `DocumentTemplate` interface defines the structure for a complete document.

```typescript
interface DocumentTemplate {
  name: string;
  description: string;
  sections: DocumentSection[];
}
```

#### In-Memory State
For this prototype, we use a simple in-memory JavaScript `Record` to store the document templates and their state during an interview. The record is keyed by a template ID (e.g., `"mini-prd"`).

```typescript
const documentTemplates: Record<string, DocumentTemplate> = {};
// Templates are loaded into this record later in the code.
```
**Note on State:** For a production system that requires persistence or multi-user support, this in-memory object should be replaced with a database.

## 3. Implementing Helper Functions

To keep our tool handlers clean and focused, we encapsulate reusable logic in a `documentHelpers` object. This is a good practice for separating concerns.

-   **`generateFollowUpQuestions(section)`**: Generates context-aware follow-up questions based on the existing content of a section.
-   **`generateDocumentDraft(template)`**: Creates a well-formatted Markdown string of the entire document, including a table of contents and attachments. It has special logic for the `PPS` template.
-   **`generateStatusReport(template)`**: Creates a Markdown table showing the completion status of each section.
-   **`displayStatusAndPromptForNextAction(...)`**: A key helper that combines a status report with a list of suggested next actions for the user/LLM, providing dynamic guidance.
-   **`getNextIncompleteSection(sections)`**: Finds the next section that requires work.
-   **`exportToHTML(template)`**: Generates a styled HTML representation of the document, including a responsive design and navigation links.
-   **`exportToDocx(template)` & `exportToPDF(template)`**: These are **placeholders**. They currently return the HTML output. A production implementation would require a dedicated library like `docx` or `puppeteer`.

## 4. Exposing MCP Tools

Tools are functions the LLM can call. They are the primary way the state of the document is modified. Each tool is defined using `server.tool()` with a name, a Zod schema for its arguments, and a handler function.

MCP Interviewer implements a set of **core, granular tools** and two **facade tools**.

#### Core Tools
-   **`start-document-interview`**: Initializes an interview for a template.
-   **`get-section-questions`**: Retrieves questions for a section.
-   **`evaluate-section-quality`**: Asks the LLM to assess section content and assign a `completionState`.
-   **`update-document-section`**: Updates a section's content and state.
-   **`get-section-improvement-suggestions`**: Asks the LLM for ideas to improve a section.
-   **`manage-section-attachments`**: Adds, removes, or lists attachments.
-   **`generate-document-draft`**, **`get-document-status`**, **`get-next-incomplete-section`**: Various status and navigation tools.
-   **`export-document`**: Exports the document to a specified format.

#### Facade Tools: `mini-prd` and `pps`
To simplify the most common workflows, we provide two "facade" tools: `mini-prd` and `pps`. These tools wrap the logic of the core tools into a single, convenient interface for a specific template.

For example, instead of calling multiple tools, an LLM can interact with the `mini-prd` tool and specify an `action` like `get_questions` or `update_section`.

```typescript
server.tool(
  "mini-prd",
  { /* Zod schema for all possible actions and arguments */ },
  async (params) => {
    const { action, sectionIndex, content, ... } = params;
    const templateId = "mini-prd"; // This tool is hardcoded to the mini-prd template
    const template = documentTemplates[templateId];

    switch (action) {
      case "start":
        // ... logic for starting an interview
        break;
      case "get_questions":
        // ... logic for getting section questions
        break;
      // ... other cases
    }
  }
);
```
This pattern provides a simpler interface for the LLM to follow for standard procedures, while still allowing the flexibility of the granular tools. A `pps` tool is also implemented following the same pattern.

## 5. Defining MCP Prompts

Prompts are named conversation starters that guide the LLM to initiate a specific workflow, usually by suggesting an initial tool call.

We define our prompts in a central `INTERVIEW_PROMPTS` object and then register them in a loop.

```typescript
const INTERVIEW_PROMPTS = {
  "start-interview": {
    name: "start-interview",
    description: "Start a guided, interactive document interview session",
    // ... arguments
  },
  "start-pps": { /* ... */ },
  "improve-section": { /* ... */ },
  "add-attachment": { /* ... */ }
  // Note: an 'export-document' prompt is defined but not registered.
};

// Register all defined prompts
for (const promptDef of Object.values(INTERVIEW_PROMPTS)) {
  // ... logic to build a Zod schema from the arguments array ...
  
  server.prompt(
    promptDef.name,
    rawArgsSchema, // The generated Zod schema
    async (args, extra) => {
      // The handler generates an initial message for the LLM,
      // often suggesting a tool call.
    }
  );
}
```
The handler for each prompt returns an initial set of messages for the LLM, guiding it on the next step. For example, the `start-interview` prompt handler returns a message that asks the LLM to call the `get-section-questions` tool for the first section.

## 6. Server Startup

Finally, we need to connect our server logic to a transport layer to communicate with the client. This implementation uses `StdioServerTransport`, which communicates over the standard input and output streams. This is ideal for a server that is run as a local process managed by the client application (like Claude Desktop).

```typescript
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("MCP Interviewer Server running..."); // Log to stderr
}

main().catch(console.error);
```
With this, the server is complete and ready to be run.

## 7. Overall Workflow

The components above enable a structured, interactive document creation process:

1.  **Initiation**: A user starts an interview using a prompt like `start-interview` or `start-pps`.
2.  **Section Filling**: The LLM uses a tool like `get-section-questions` to ask the user for information.
3.  **Evaluation & Update**: The LLM uses `evaluate-section-quality` and `update-document-section` to assess and save the user's content. The server responds with a status update and suggests next steps.
4.  **Navigation**: The LLM uses `get-next-incomplete-section` to move through the document.
5.  **Rich Content**: The user can add attachments via the `add-attachment` prompt or `manage-section-attachments` tool.
6.  **Review & Export**: At any point, the user can generate a draft or export the final document in various formats.
7.  **Facade Tools**: For the `mini-prd` and `pps` templates, the LLM can use the corresponding facade tools to streamline the entire process. 
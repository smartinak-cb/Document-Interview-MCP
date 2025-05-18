# MCP Tutorial: Building the Document Interview Server

This document provides a detailed technical explanation and tutorial-style guide for the MCP server implemented in `interview-mcp.ts`. It demonstrates how to build an MCP server using the `@modelcontextprotocol/sdk` for TypeScript, covering server setup, data structures, helper functions, tools, and prompts.

## What is MCP?

The [Model Context Protocol (MCP)](https://modelcontextprotocol.io) provides a standardized way for applications (like this server) to expose data and functionality (called "context") to Large Language Models (LLMs). This separation allows the LLM (the "client" or "host") to interact with various external systems through a consistent interface, without needing custom integrations for each one.

Key MCP concepts demonstrated in this server include:

*   **Server:** The central piece that handles communication and exposes capabilities.
*   **Tools:** Functions the LLM can call to perform actions or computations (like API endpoints).
*   **Prompts:** Pre-defined starting points for conversations or workflows, guiding the LLM on how to interact with the server's tools for specific tasks.
*   **(Resources):** While not explicitly defined using `server.resource` in this example, the document sections conceptually act as resources whose state is managed via tools. Resources in MCP typically provide data to the LLM without side effects (like GET requests).

This server facilitates an interactive interview process where an LLM assists a user in filling out a structured document template (e.g., a Mini-PRD).

## 1. Server Initialization

An MCP server is the core component that manages connections and defines the available capabilities. We initialize it using `McpServer` from the SDK.

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod"; // Import Zod for schema validation

// Create the MCP server
const server = new McpServer({
  name: "Document Interview Server", // Identifies the server
  version: "1.0.0"                // Version number
}, {
  capabilities: {                 // Declare server capabilities
    prompts: {}                   // Enables interactive prompts
    // 'resources' or 'tools' capabilities are implicitly enabled when
    // server.resource() or server.tool() are called.
  }
});
```

-   **`name` & `version`:** Basic identification for the server.
-   **`capabilities`:** Declares which MCP features the server supports. Here, `prompts: {}` explicitly enables the prompts feature, allowing the server to define named conversation starters that the client (host LLM) can invoke. Tools are enabled implicitly when `server.tool()` is called.
-   **`zod`:** We import `zod` early on. It's a popular library used throughout this server to define schemas for tool/prompt arguments and data structures, ensuring type safety and providing validation.

## 2. Data Structures

Clear data structures are essential for managing the document's state.

### Schemas (using Zod)

We define reusable Zod schemas for common types to ensure consistency and validation:

```typescript
const attachmentTypeSchema = z.enum(["image", "diagram", "document", "other"]);
const exportFormatSchema = z.enum(["markdown", "html", "docx", "pdf"]);
const completionStateSchema = z.enum(["Not Started", "Rough", "Good", "Excellent"]);
const attachmentActionSchema = z.enum(["add", "remove", "list"]);
```

### `DocumentSection` Interface

Defines the structure for a single section within a document template.

```typescript
interface DocumentSection {
  title: string;
  description: string;
  questions: string[];
  // Use Zod schema for type safety and consistency
  completionState: z.infer<typeof completionStateSchema>;
  content: string;
  attachments?: Array<{ // Supports attachments
    name: string;
    type: z.infer<typeof attachmentTypeSchema>; // Use Zod schema
    url: string;
    description?: string;
  }>;
}
```

-   **Key Fields:** `title`, `description`, `questions` (guiding prompts for the section), `completionState` (tracks progress, using the Zod schema via `z.infer`), `content` (user-provided text).
-   **Attachments:** An optional `attachments` array allows linking external resources. `z.infer` is used to derive the TypeScript type directly from the Zod schema.

### `DocumentTemplate` Interface

Defines the structure for a complete document template.

```typescript
interface DocumentTemplate {
  name: string;
  description: string;
  sections: DocumentSection[];
}
```

-   **Key Fields:** `name`, `description`, `sections` (an array of `DocumentSection` objects).

### `documentTemplates` Record (In-Memory State)

An in-memory JavaScript object (`Record`) stores the available document templates and their current state during an interview session, keyed by a template ID (e.g., `"mini-prd"`).

```typescript
const documentTemplates: Record<string, DocumentTemplate> = {};
// Example: documentTemplates["mini-prd"] = miniPRDTemplate; (Loaded later)
```

**Note on State:** This server uses in-memory state. For production systems requiring persistence or multi-user support, a database or other persistent storage mechanism would be necessary. The current setup assumes one interview session per template ID at a time.

## 3. Helper Functions (`documentHelpers`)

Helper functions encapsulate reusable logic for operating on the document data structures. This keeps the tool and prompt handlers cleaner.

-   **`generateFollowUpQuestions(section)`:** Generates context-aware follow-up questions based on the section's current content and completion state. If the content is empty, it returns the original questions. Otherwise, it checks if original questions seem unanswered or if the content is short, suggesting further detail.
-   **`generateDocumentDraft(template)`:** Creates a well-formatted Markdown string representation of the document. Includes a Table of Contents, section content (or placeholders/questions for incomplete sections), and formatted attachment links.
-   **`generateStatusReport(template)`:** Generates a Markdown table showing the `completionState` of each section and calculates an overall progress percentage.
-   **`displayStatusAndPromptForNextAction(template, currentSectionIndex?)`:** (New Helper) Combines the status report with suggested next actions for the user/LLM (e.g., proceed to the next section, refine the current one, export). This provides guidance after updates.
-   **`getNextIncompleteSection(sections)`:** Finds the first section with `completionState` "Not Started" or "Rough" and returns it along with its index. Returns `null` if all sections are sufficiently complete.
-   **`exportToHTML(template)`:** Generates a styled HTML representation of the document, including a ToC, status indicators (using CSS classes based on `completionState`), content, and embedded/linked attachments.
-   **`exportToDocx(template)`:** Currently returns the HTML output generated by `exportToHTML`. A production implementation would use a dedicated library (e.g., `docx`) to create a native `.docx` file, but HTML can often be imported reasonably well into Word.
-   **`exportToPDF(template)`:** Currently returns the HTML output generated by `exportToHTML`. A production implementation would use a PDF generation library (e.g., `puppeteer` to render HTML to PDF, or a library like `pdf-lib`).

## 4. MCP Tools

Tools are functions exposed by the MCP server that the client (host LLM) can call to perform actions. They are analogous to API endpoints (often POST/PUT/DELETE). Tools can have side effects, like updating data or interacting with external systems.

Each tool is defined using `server.tool()` with:
1.  A unique `name`.
2.  A `zod` schema defining the expected input `arguments`.
3.  An `async` handler function that receives the validated arguments and returns a result (or throws an error).

### `evaluate-section-quality`

-   **Purpose:** Asks the host LLM to evaluate the quality/completeness of a given section's content based on its purpose and guiding questions.
-   **Input Schema:** `sectionTitle: z.string()`, `sectionDescription: z.string()`, `sectionQuestions: z.array(z.string())`, `sectionContent: z.string()`
-   **Output:** Returns a *prompt* (as a `content` object) containing the section details and specific instructions for the *host LLM* to perform the evaluation and return *only* the resulting `completionState` string (e.g., `"Good"`).
-   **Mechanism:** Leverages the host LLM's capabilities for nuanced content assessment. This is a common pattern where one tool prepares a structured request for the LLM to process.

### `start-document-interview`

-   **Purpose:** Initializes a new interview session using a specified template.
-   **Input Schema:** `templateId: z.string()`
-   **Output:** Confirmation message, template description, and guidance to call `get-section-questions` for the first section (index 0). Returns an error if the `templateId` is invalid.
-   **Side Effect:** Resets the content, completion state, and attachments of all sections in the specified template instance within the in-memory `documentTemplates` record.

### `update-document-section`

-   **Purpose:** Updates the content and completion state of a specific document section.
-   **Input Schema:** `templateId: z.string()`, `sectionIndex: z.number()`, `content: z.string()`, `evaluationResult: completionStateSchema` (the state determined by the LLM via `evaluate-section-quality`).
-   **Output:** Confirmation message, status change notification (if any), and the output of `documentHelpers.displayStatusAndPromptForNextAction` (which includes the latest status report and suggested next steps). Returns an error for invalid `templateId` or `sectionIndex`.
-   **Side Effect:** Modifies the specified `DocumentSection` within the `documentTemplates` record.

### `get-section-questions`

-   **Purpose:** Retrieves the description, guiding questions (potentially follow-up questions based on existing content), and current completion state for a specific section.
-   **Input Schema:** `templateId: z.string()`, `sectionIndex: z.number()`
-   **Output:** Formatted text containing section details. If the section has content, it shows a summary and uses `documentHelpers.generateFollowUpQuestions` to provide refinement questions. If not, it lists the primary questions. It instructs the host LLM on the next steps (evaluate response, update section). Returns an error for invalid `templateId` or `sectionIndex`.

### `generate-document-draft`

-   **Purpose:** Generates a Markdown draft of the entire document.
-   **Input Schema:** `templateId: z.string()`
-   **Output:** The Markdown document string generated by `documentHelpers.generateDocumentDraft`. Returns an error for invalid `templateId`.

### `get-document-status`

-   **Purpose:** Retrieves the current status report for the document.
-   **Input Schema:** `templateId: z.string()`
-   **Output:** The Markdown status report string generated by `documentHelpers.generateStatusReport`. Returns an error for invalid `templateId`.

### `get-next-incomplete-section`

-   **Purpose:** Identifies the next section needing work ("Not Started" or "Rough").
-   **Input Schema:** `templateId: z.string()`
-   **Output:**
    -   If an incomplete section is found: Returns its title, index, state, and guidance for the host LLM to call `get-section-questions` for that index.
    -   If all sections are complete ("Good" or "Excellent"): Returns a message indicating completion and includes the output of `documentHelpers.displayStatusAndPromptForNextAction`.
    -   Returns an error for invalid `templateId`.

### `get-section-improvement-suggestions`

-   **Purpose:** Asks the host LLM to provide specific suggestions for improving a section's content.
-   **Input Schema:** `templateId: z.string()`, `sectionIndex: z.number()`
-   **Output:** Returns a *prompt* (as a `content` object) containing the section details (purpose, questions, current content, state) and detailed instructions for the *host LLM* to analyze the content and generate actionable improvement suggestions for the user. Returns an error message if the section has no content or for invalid `templateId`/`sectionIndex`.
-   **Mechanism:** Leverages the host LLM's ability to analyze text and suggest enhancements, similar to `evaluate-section-quality`.

### `manage-section-attachments`

-   **Purpose:** Adds, removes, or lists attachments for a specific section.
-   **Input Schema:** `templateId: z.string()`, `sectionIndex: z.number()`, `action: attachmentActionSchema`, `attachmentData: z.object({...}).optional()`, `attachmentIndex: z.number().optional()`
-   **Output:** Confirmation message or list of attachments. Includes status report on add/remove actions. Returns errors for invalid input (missing data for 'add', missing index for 'remove', invalid index, invalid `templateId`).
-   **Side Effect:** Modifies the `attachments` array of the specified `DocumentSection`. Initializes the array if it doesn't exist.

### `export-document`

-   **Purpose:** Exports the entire document in a specified format.
-   **Input Schema:** `templateId: z.string()`, `format: exportFormatSchema`
-   **Output:** Returns a message confirming the export and includes the actual content for `markdown` and `html` formats. For `docx` and `pdf`, it currently returns the HTML content (as generated by the helper functions) or a placeholder message, along with the intended filename. In a real application, this tool might trigger a file download or save the file server-side. Returns errors for invalid `templateId` or `format`.
-   **Mechanism:** Uses the appropriate helper function (`generateDocumentDraft`, `exportToHTML`, `exportToDocx`, `exportToPDF`) based on the requested format.

### `mini-prd` (Composite Tool / Facade)

-   **Purpose:** Provides a simplified, single interface specifically for interacting with the "mini-prd" template. It acts as a facade, wrapping calls to the other, more granular tools. This can simplify the interaction for the host LLM if it knows it's working specifically with the Mini-PRD workflow.
-   **Input Schema:** `action: z.enum([...])` (maps to specific tool names like "start", "get_questions", "update_section", "manage_attachments", "export_document", etc.), plus any arguments required by the underlying logic (e.g., `sectionIndex`, `content`, `evaluationResult`, `attachmentAction`, `attachmentData`, `exportFormat`). Includes Zod validation (e.g., URL format for attachments).
-   **Output:** Executes the logic corresponding to the requested `action` directly within its handler and returns the appropriate output. It performs necessary input validation (e.g., checking `sectionIndex` bounds).
-   **Mechanism:** Instead of using `server.callTool` (which is intended for client-side use), this tool's handler contains `switch` statement that directly implements the logic found in the handlers of the tools it wraps (e.g., the code for `start` action mirrors the handler for `start-document-interview`). This avoids the incorrect server-side `callTool` pattern.

## 5. MCP Prompts

Prompts in MCP are named templates that the client (host LLM) can use to initiate a specific interaction flow with the server. They provide a starting point for a conversation, often guiding the LLM to make an initial tool call.

### Prompt Registration (Refactored)

Prompts are defined in the `INTERVIEW_PROMPTS` object and registered using `server.prompt()`. The registration approach has been refactored to align with the SDK:

```typescript
// Simplified registration logic
for (const promptDef of Object.values(INTERVIEW_PROMPTS)) {
  // 1. Create a raw schema object: { argName: ZodType, ... }
  const rawArgsSchema = promptDef.arguments.reduce((schema, arg) => {
      let fieldSchema: ZodTypeAny = z.string(); // Default to string
      // Apply specific Zod types (e.g., enums, numbers with coercion)
      if (arg.name === 'attachmentType') fieldSchema = attachmentTypeSchema;
      if (arg.name === 'format') fieldSchema = exportFormatSchema;
      if (arg.name === 'sectionIndex') fieldSchema = z.coerce.number().int().min(0);
      // Handle optional fields
      if (!arg.required) fieldSchema = fieldSchema.optional();
      schema[arg.name] = fieldSchema.describe(arg.description);
      return schema;
  }, {} as Record<string, ZodTypeAny>);

  // 2. Register with server.prompt(name, rawSchema, handler)
  server.prompt(
    promptDef.name,
    rawArgsSchema, // Pass the raw Record<string, ZodTypeAny>
    // 3. Handler receives args as Record<string, any>
    async (args: Record<string, any>, extra) => {
      // Handler function generates initial messages for the LLM
      // based on the prompt name and validated arguments (args).
      // Runtime checks/casting might still be useful within the handler.
      // It guides the LLM on the first tool call needed for the flow.
    }
  );
}
```

-   **Schema:** A raw schema object mapping argument names to Zod types (`Record<string, ZodTypeAny>`) is constructed. This is passed directly to `server.prompt`.
-   **Handler Signature:** The asynchronous handler function now correctly receives the validated arguments as `args: Record<string, any>`. The SDK performs validation against the provided `rawArgsSchema` before calling the handler.
-   **Result:** The handler returns an object containing initial `messages` (typically a user message) to send to the LLM, guiding its next action (usually a tool call).

### Defined Prompts

Each registered prompt handler generates an initial message for the host LLM, suggesting the next action (a tool call) to drive the interview.

-   **`start-interview`:**
    -   **Input:** `templateId`.
    -   **Output Message:** Introduces the selected template, explains its purpose, reminds the LLM about clarity/conciseness, and explicitly asks the LLM to call `get-section-questions` (or the `mini-prd` tool) for index 0.
    -   **Side Effect:** Resets the template state (content, completion, attachments) via logic within the prompt handler.
-   **`improve-section`:**
    -   **Input:** `templateId`, `sectionIndex`.
    -   **Output Message:** Provides context (current content summary, questions, state) for the specified section and gives the LLM a multi-step task:
        1.  Call `get-section-improvement-suggestions` (or `mini-prd`).
        2.  Execute the prompt returned by that tool (which asks the LLM to generate the actual suggestions).
        3.  Present the generated suggestions to the user.
-   **`add-attachment`:**
    -   **Input:** `templateId`, `sectionIndex`, `attachmentType`, `attachmentName`, `attachmentUrl`.
    -   **Output Message:** States the user's intent to add a specific attachment to a target section and gives the LLM a multi-step task:
        1.  Call `manage-section-attachments` (or `mini-prd`) with the correct arguments (`action: "add"`, etc.).
        2.  After confirmation, ask the user about adding an optional description.
-   **`export-document`:** (Note: The registration for this prompt is currently commented out in `interview-mcp.ts`)
    -   **Input:** `templateId`, `format`.
    -   **Output Message (Intended):** Would state the user's intent to export the document and ask the LLM to call the `export-document` tool (or `mini-prd`) with the specified format.

## 6. Server Startup

The server uses a **Transport** to communicate with the client. This implementation uses `StdioServerTransport`, meaning the server communicates over standard input (stdin) and standard output (stdout). This is suitable for running the server as a local process managed by the client application.

```typescript
const startServer = async () => {
  const transport = new StdioServerTransport();
  // Connect the server logic to the transport mechanism
  await server.connect(transport);
  console.error("Document Interview Server running..."); // Log to stderr
};

startServer().catch(console.error);
```

Other transports like `StreamableHTTPServerTransport` are available for web-based scenarios (see SDK documentation).

## 7. Overall Structure and Flow

The server enables a structured, interactive document creation process guided by an LLM:

1.  **Initialization:** The client (host LLM) connects. A user can initiate an interview via the `start-interview` prompt or by directly calling the `start-document-interview` / `mini-prd` tool. This resets the chosen template.
2.  **Section Filling:** The LLM uses `get-section-questions` (or `mini-prd`) to get questions for the current section. It interacts with the user to gather answers.
3.  **Evaluation:** The LLM uses `evaluate-section-quality` (or `mini-prd`) to assess the completeness and quality of the user's response against the section's requirements, receiving a `completionState` string.
4.  **Updating:** The LLM uses `update-document-section` (or `mini-prd`) to save the user's content and the evaluated `completionState` to the server's state. The server responds with status and next steps.
5.  **Navigation:** The LLM uses `get-next-incomplete-section` (or `mini-prd`) to determine the next section requiring work, or confirms completion.
6.  **Attachments:** Users can add/manage attachments via the `add-attachment` prompt or the `manage-section-attachments` / `mini-prd` tool.
7.  **Improvement:** Users can request help improving a section via the `improve-section` prompt or the `get-section-improvement-suggestions` / `mini-prd` tool.
8.  **Status/Draft:** The LLM can check progress anytime using `get-document-status` or view the current draft using `generate-document-draft` (or `mini-prd`).
9.  **Export:** Once the document is satisfactory, the user can export it via the `export-document` tool (or potentially a prompt, though it's currently commented out).
10. **Mini-PRD Tool:** The `mini-prd` tool acts as a convenient facade for the "mini-prd" template, simplifying the LLM's interaction by consolidating multiple actions into one tool.
11. **Prompts:** The prompt system allows users to initiate key workflows (start, improve, add attachment) more naturally through conversation, guiding the LLM on the correct first tool call for that workflow.

## 8. Potential Issues and Refinements

-   **State Management:** The server relies entirely on in-memory state (`documentTemplates`). This means all progress is lost when the server restarts. For persistence, integration with a database or file storage would be needed. It also implies only one active session per template ID.
-   **Error Handling:** While tools include basic checks (template existence, index bounds, required inputs), error handling could be more robust across the board. 
-   **Export Functionality:** The export-document prompt is commented out and PDF/Docx exports currently return HTML; enabling complete export would require uncommenting the prompt and integrating libraries like docx or puppeteer.

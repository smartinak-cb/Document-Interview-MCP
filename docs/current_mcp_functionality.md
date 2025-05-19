# AI Document Interview Overview: Building the MCP Server

This document provides a detailed technical explanation and tutorial-style guide for the MCP server implemented in `interview-mcp.ts`. It demonstrates how to build an MCP server using the `@modelcontextprotocol/sdk` for TypeScript, covering server setup, data structures, helper functions, tools, and prompts.

**Note:** This server is a prototype. While many features are functional, some, like DOCX/PDF export, are placeholders, and error handling could be more robust for production use.

## What is MCP?

The Model Context Protocol (MCP) provides a standardized way for applications (like this server) to expose data and functionality (called "context") to Large Language Models (LLMs). This separation allows the LLM (the "client" or "host") to interact with various external systems through a consistent interface, without needing custom integrations for each one.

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
import { z, ZodTypeAny } from "zod"; // Import Zod for schema validation

// Create the MCP server
const server = new McpServer({
  name: "Document Interview Server", // Identifies the server
  version: "1.0.1"                // Version number (updated)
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

The server version is now `1.0.1`.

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
-   **Attachments:** An optional `attachments` array allows linking external resources (images, diagrams, documents, etc.). `z.infer` is used to derive the TypeScript type directly from the Zod schema. The `interview-mcp.ts` file includes detailed comments on this enhanced structure.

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

-   **`generateFollowUpQuestions(section)`:** (Redesigned) Generates more context-aware follow-up questions. If content exists, it performs a basic analysis to see if original questions seem unanswered or if the content is short, suggesting further detail or refinement.
-   **`generateDocumentDraft(template)`:** (Refined) Creates a well-formatted Markdown string representation of the document. Includes a Table of Contents with section slugs and `completionState` indicators, section content (or placeholders/questions for incomplete sections), and formatted attachment links. It now adds horizontal rules for better separation.
-   **`generateStatusReport(template)`:** Generates a Markdown table showing the `completionState` of each section and calculates an overall progress percentage.
-   **`displayStatusAndPromptForNextAction(template, currentSectionIndex?)`:** (New Helper) Combines the status report with a list of suggested next actions for the user/LLM (e.g., proceed to the next section, refine the current one, get improvement suggestions, generate draft, export). This provides dynamic guidance after updates.
-   **`getNextIncompleteSection(sections)`:** Finds the first section with `completionState` "Not Started" or "Rough" and returns it along with its index. Returns `null` if all sections are sufficiently complete.
-   **`exportToHTML(template)`:** (Enhanced) Generates a styled HTML representation of the document. Includes a responsive design, a Table of Contents with navigation links and status indicators (using CSS classes based on `completionState`), styled headings, content (with line breaks converted to `<br>`), and embedded/linked attachments (images are embedded using `<img>` tags).
-   **`exportToDocx(template)`:** (Placeholder) Currently returns the HTML output generated by `exportToHTML`. A production implementation would use a dedicated library (e.g., `docx`) to create a native `.docx` file. The current HTML output can often be imported reasonably well into Word.
-   **`exportToPDF(template)`:** (Placeholder) Currently returns the HTML output generated by `exportToHTML`. A production implementation would use a PDF generation library (e.g., `puppeteer` to render HTML to PDF, or a library like `pdf-lib`).

The `interview-mcp.ts` file contains extensive comments detailing the enhancements for document structure (attachment support) and export formatting capabilities.

## 4. MCP Tools

Tools are functions exposed by the MCP server that the client (host LLM) can call to perform actions. They are analogous to API endpoints (often POST/PUT/DELETE). Tools can have side effects, like updating data or interacting with external systems.

Each tool is defined using `server.tool()` with:
1.  A unique `name`.
2.  A `zod` schema defining the expected input `arguments`.
3.  An `async` handler function that receives the validated arguments and returns a result (or throws an error).

### `evaluate-section-quality`

-   **Purpose:** Asks the host LLM to evaluate the quality/completeness of a given section's content based on its purpose and guiding questions.
-   **Input Schema:** `sectionTitle: z.string(), sectionDescription: z.string(), sectionQuestions: z.array(z.string()), sectionContent: z.string()`
-   **Output:** Returns a prompt (as a `content` object) for the host LLM. The prompt has been enhanced to include more detailed evaluation criteria: "Completeness", "Detail", "Scope & Context" (new), and "Clarity & Conciseness". The LLM is instructed to return only the resulting `completionState` string.
-   **Mechanism:** Leverages the host LLM's capabilities for nuanced content assessment.

### `start-document-interview`

-   **Purpose:** Initializes a new interview session using a specified template.
-   **Input Schema:** `templateId: z.string()`
-   **Output:** Confirmation message, template description, and guidance to call `get-section-questions` for the first section (index 0). Returns an error if the `templateId` is invalid.
-   **Side Effect:** Resets the content, completion state, and importantly, also clears `attachments` of all sections in the specified template instance.

### `update-document-section`

-   **Purpose:** Updates the content and completion state of a specific document section.
-   **Input Schema:** `templateId: z.string(), sectionIndex: z.number(), content: z.string(), evaluationResult: completionStateSchema`.
-   **Output:** Confirmation message, status change notification (if any), and the output of the new `documentHelpers.displayStatusAndPromptForNextAction` helper, which provides a status report and suggested next steps. Returns an error for invalid `templateId` or `sectionIndex`.
-   **Side Effect:** Modifies the specified `DocumentSection`.

### `get-section-questions`

-   **Purpose:** Retrieves the description, guiding questions, and current completion state for a specific section.
-   **Input Schema:** `templateId: z.string(), sectionIndex: z.number()`
-   **Output:** Formatted text containing section details. If the section has content and is not 'Not Started', it shows a content summary and uses the redesigned `documentHelpers.generateFollowUpQuestions` for more relevant refinement/follow-up questions. If not, it lists the primary questions. It instructs the host LLM on next steps (evaluate, update).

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
    -   If an incomplete section is found: Returns its title, index, state, and guidance for the host LLM to call `get-section-questions`.
    -   If all sections are complete ("Good" or "Excellent"): Returns a message indicating completion and includes the output of `documentHelpers.displayStatusAndPromptForNextAction` (providing next step suggestions like review or export).
    -   Returns an error for invalid `templateId`.

### `get-section-improvement-suggestions`

-   **Purpose:** Asks the host LLM to provide specific suggestions for improving a section's content.
-   **Input Schema:** `templateId: z.string(), sectionIndex: z.number()`
-   **Output:** Returns a prompt for the host LLM. The prompt is significantly enhanced with a clearer role ("Document Improvement Advisor"), task, detailed context (template name, section details, content, state), and explicit instructions. These instructions guide the LLM to focus on addressing gaps, adding detail (checking related materials), improving clarity/conciseness (plain English focus), and tailoring suggestions to achieve the next completion state. It also asks the LLM to consider deeper questions or additional dimensions of questioning if valuable. Returns an error if the section has no content.
-   **Mechanism:** Leverages the host LLM's ability to analyze text and suggest enhancements.

### `manage-section-attachments`

-   **Purpose:** Adds, removes, or lists attachments for a specific section.
-   **Input Schema:** `templateId: z.string(), sectionIndex: z.number(), action: attachmentActionSchema, attachmentData: z.object({...}).optional(), attachmentIndex: z.number().optional()`
-   **Output:** Confirmation message or list of attachments. Includes status report on add/remove actions. Returns errors for invalid input (missing data for 'add', missing index for 'remove', invalid index, invalid `templateId`).
-   **Side Effect:** Modifies the `attachments` array of the specified `DocumentSection`. Initializes the array if it doesn't exist.

### `export-document`

-   **Purpose:** Exports the entire document in a specified format.
-   **Input Schema:** `templateId: z.string(), format: exportFormatSchema`
-   **Output:**
    -   Returns a message confirming export, including the intended filename (e.g., `mini_prd_template.md`).
    -   For `markdown` and `html` formats, the actual document content is included in the response. HTML previews are also provided for these types.
    -   For `docx` and `pdf` (Placeholder formats): It currently returns the HTML content (as generated by `exportToHTML` or `exportToDocx`/`exportToPDF` helpers) and a message "Preview not available for this format in this interface." In a real application, this tool would trigger a file download or save.
    -   Returns errors for invalid `templateId` or `format`.
-   **Mechanism:** Uses `documentHelpers.generateDocumentDraft` for Markdown, `documentHelpers.exportToHTML` for HTML. `exportToDocx` and `exportToPDF` helpers are currently placeholders returning HTML.

### `mini-prd` (Composite Tool / Facade)

-   **Purpose:** Provides a simplified, single interface for the "mini-prd" template workflow.
-   **Input Schema:**
    -   `action: z.enum([...])`: Now includes `"evaluate_section"`, `"manage_attachments"`, and `"export_document"` in addition to previous actions.
    -   Other arguments (`sectionIndex`, `content`, `evaluationResult`, `attachmentAction`, `attachmentData`, `attachmentIndex`, `exportFormat`) are optional based on the action.
    -   `attachmentData.url` now includes Zod `z.string().url()` validation.
-   **Output:** Executes logic corresponding to the `action` directly and returns appropriate output. Performs input validation (e.g., `sectionIndex` bounds, required fields for specific actions like `attachmentData` for adding attachments, checking attachment type and URL validity).
-   **Mechanism:** The handler contains a `switch` statement that directly implements or mirrors the logic of the more granular tools it wraps. This tool has been significantly expanded to cover more actions from the individual tools, making it a more comprehensive facade.

## 5. MCP Prompts

Prompts in MCP are named templates that the client (host LLM) can use to initiate a specific interaction flow with the server. They provide a starting point for a conversation, often guiding the LLM to make an initial tool call.

### Prompt Registration (Refactored)

Prompts are defined in the `INTERVIEW_PROMPTS` object and registered using `server.prompt()`. The registration logic in `interview-mcp.ts` correctly creates a raw schema object and passes it to the server.

```typescript
// Simplified registration logic (reflects current code)
for (const promptDef of Object.values(INTERVIEW_PROMPTS)) {
  // 1. Create a raw schema object: { argName: ZodType, ... }
  const rawArgsSchema = promptDef.arguments.reduce((schema, arg) => {
      let fieldSchema: ZodTypeAny = z.string().describe(arg.description + (arg.required ? "" : " (optional)"));
      // Apply specific Zod types (e.g., enums, numbers with coercion)
      if (arg.name === 'attachmentType') fieldSchema = attachmentTypeSchema.describe(arg.description);
      if (arg.name === 'format') fieldSchema = exportFormatSchema.describe(arg.description);
      // Use z.coerce.number() for sectionIndex
      if (arg.name === 'sectionIndex') fieldSchema = z.coerce.number().int().min(0).describe(arg.description);

      if (!arg.required) {
          fieldSchema = fieldSchema.optional();
      }
      schema[arg.name] = fieldSchema;
      return schema;
  }, {} as Record<string, ZodTypeAny>);

  // 2. Register with server.prompt(name, rawSchema, handler)
  server.prompt(
    promptDef.name,
    rawArgsSchema, // Pass the raw Record<string, ZodTypeAny>
    // 3. Handler receives args as Record<string, any>
    async (args: Record<string, any>, extra) => {
      // console.log debug line exists in current code
      // Handler function generates initial messages for the LLM
      // ... (logic for each prompt)
    }
  );
}
```

-   **Schema:** A raw schema object `Record<string, ZodTypeAny>` is built. `z.coerce.number().int().min(0)` is now used for `sectionIndex` to handle potential string inputs. Descriptions include `(optional)` for non-required fields.
-   **Handler Signature:** The handler receives `args: Record<string, any>`. The SDK validates against `rawArgsSchema`.
-   **Result:** Handler returns initial `messages` for the LLM.

### Defined Prompts

Each registered prompt handler generates an initial message for the host LLM, suggesting the next action (a tool call) to drive the interview.

-   **`start-interview`:**
    -   **Input:** `templateId`.
    -   **Output Message:** (Enhanced) Introduces the template, explains its purpose, reminds the LLM about clarity, conciseness, and plain English, and explicitly asks the LLM to call `get-section-questions` (or the `mini-prd` tool with action `get_questions`) for index 0.
    -   **Side Effect:** Resets the template state (content, completion, and `attachments`) via logic within the prompt handler.
-   **`improve-section`:**
    -   **Input:** `templateId`, `sectionIndex`.
    -   **Output Message:** (Enhanced) Provides more detailed context for the LLM (section title, index, template ID, purpose, guiding questions, a snippet of current content, and current state). It gives the LLM a clearer multi-step task:
        1.  Call `get-section-improvement-suggestions` (or `mini-prd` with `get_improvement_suggestions`).
        2.  Execute the prompt returned by that tool (which asks the LLM to generate actual suggestions).
        3.  Present the generated suggestions to the user.
-   **`add-attachment`:**
    -   **Input:** `templateId`, `sectionIndex`, `attachmentType`, `attachmentName`, `attachmentUrl`.
    -   **Output Message:** (Enhanced) States the user's intent more clearly with all attachment details and target section. Gives the LLM a multi-step task:
        1.  Call `manage-section-attachments` (or `mini-prd` with `manage_attachments` action `add`) with validated arguments (including basic URL validation for `attachmentUrl`).
        2.  After confirmation, ask the user about adding an optional description.
-   **`export-document`:** (Still commented out in `interview-mcp.ts` and not registered)
    -   **Input:** `templateId`, `format`.
    -   **Output Message (Intended):** Would state the user's intent and ask the LLM to call `export-document` (or `mini-prd`).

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

1.  **Initialization:** Client connects. User initiates via `start-interview` prompt or `start-document-interview`/`mini-prd` tool (action `start`). Template (including attachments) is reset.
2.  **Section Filling:** LLM uses `get-section-questions` (or `mini-prd` action `get_questions`) for questions.
3.  **Evaluation:** LLM uses `evaluate-section-quality` (or `mini-prd` action `evaluate_section`) to get `completionState`.
4.  **Updating:** LLM uses `update-document-section` (or `mini-prd` action `update_section`) to save content and state. Server responds with status and next steps via `displayStatusAndPromptForNextAction`.
5.  **Navigation:** LLM uses `get-next-incomplete-section` (or `mini-prd` action `get_next_section`). If all complete, `displayStatusAndPromptForNextAction` gives options like review/export.
6.  **Attachments:** Users add/manage attachments via `add-attachment` prompt or `manage-section-attachments`/`mini-prd` tool (action `manage_attachments` with sub-actions `add`, `remove`, `list`).
7.  **Improvement:** Users request help via `improve-section` prompt or `get-section-improvement-suggestions`/`mini-prd` tool (action `get_improvement_suggestions`).
8.  **Status/Draft:** LLM uses `get-document-status` or `generate-document-draft` (or `mini-prd` actions `get_status`, `generate_draft`).
9.  **Export:** User exports via `export-document` tool (or `mini-prd` action `export_document`). The `export-document` prompt is still commented out. DOCX/PDF are placeholders.
10. **Mini-PRD Tool:** The `mini-prd` tool is a comprehensive facade for the "mini-prd" template, covering most actions of the individual tools.
11. **Prompts:** Prompts guide the LLM for key workflows (start, improve, add attachment), with enhanced messaging.

## 8. Potential Issues and Refinements

-   **State Management:** Server uses in-memory state. Progress is lost on restart. No multi-user/session support per template ID.
-   **Error Handling:** Basic checks exist, but could be more robust.
-   **Export Functionality:**
    -   The `export-document` prompt definition exists in `INTERVIEW_PROMPTS` but its registration is commented out in `interview-mcp.ts`.
    -   PDF/Docx exports are placeholders; they currently return HTML content. The `export-document` tool clearly messages this and provides the HTML for preview. True DOCX/PDF generation requires integrating libraries like `docx` or `puppeteer`.
-   **Code Comments:** The `interview-mcp.ts` file now includes extensive block comments that provide a good overview of features like attachment handling and export capabilities. These are very helpful for understanding the codebase.
-   **Prototype Nature:** The server is a prototype. Many features are functional and have been enhanced through prototype iterations (especially the `mini-prd` tool and helper functions).

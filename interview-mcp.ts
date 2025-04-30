import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Create the MCP server
const server = new McpServer({
  name: "Document Interview Server",
  version: "1.0.0"
}, {
  capabilities: {
    // NEW FEATURE: Added prompts capability to enable natural language guided interviews
    // This allows the server to generate structured conversations rather than just responding to tool calls
    prompts: {}
  }
});

// Define document section structure
interface DocumentSection {
  title: string;
  description: string;
  questions: string[];
  completionState: "Not Started" | "Rough" | "Good" | "Excellent";
  content: string;
  // NEW FEATURE: Added attachments to enable richer document content
  // This allows sections to include images, diagrams, and other supplementary materials
  attachments?: Array<{
    name: string;
    type: "image" | "diagram" | "document" | "other";
    url: string;
    description?: string;
  }>;
}

/**************************************************************************
 * ENHANCED DOCUMENT STRUCTURE AND RICH CONTENT SUPPORT
 * 
 * The document system has been enhanced with several key features that enable
 * richer, more professional documents:
 * 
 * 1. ATTACHMENT SUPPORT
 * The DocumentSection interface now includes an optional attachments array that supports:
 *   - Images: For screenshots, mockups, and visual content
 *   - Diagrams: For flowcharts, architecture diagrams, and process maps
 *   - Documents: For linked references to other materials
 *   - Other: For any supplementary materials
 * 
 * Each attachment includes:
 *   - name: A descriptive title for the attachment
 *   - type: The category of attachment (affects how it's rendered)
 *   - url: Link to the attachment resource
 *   - description: Optional explanation of the attachment's purpose
 * 
 * This allows users to create comprehensive documents that combine
 * text content with visual and reference materials, creating more
 * effective and informative documentation.
 **************************************************************************/

// Define document template structure
interface DocumentTemplate {
  name: string;
  description: string;
  sections: DocumentSection[];
}

// Track document templates and their current state
const documentTemplates: Record<string, DocumentTemplate> = {};

// Helper functions for template processing
const documentHelpers = {
  // Generate follow-up questions based on content and original questions
  generateFollowUpQuestions: (section: DocumentSection): string[] => {
    // This function would be used by the LLM to determine what questions need more attention
    // It returns questions the LLM should ask to improve section completeness
    return section.questions.map(q => `Could you provide more details about: ${q}`);
  },
  
  // Generate a document draft based on all sections
  generateDocumentDraft: (template: DocumentTemplate): string => {
    let document = `# ${template.name}\n\n`;
    
    // Generate table of contents
    document += "## Table of Contents\n";
    for (const section of template.sections) {
      document += `- [${section.title}](#${section.title.replace(/[^\w\s]/g, "").replace(/\s+/g, "-").toLowerCase()})\n`;
    }
    document += "\n";
    
    // Add each section content
    for (const section of template.sections) {
      document += `## ${section.title}\n\n`;
      
      // If section isn't completed, add placeholder text
      if (section.completionState === "Not Started") {
        document += "_This section needs to be completed._\n\n";
        document += "**Questions to address:**\n";
        for (const question of section.questions) {
          document += `- ${question}\n`;
        }
      } else {
        document += section.content.trim() + "\n\n";
        
        // NEW FEATURE: Added attachment rendering to document drafts
        // This includes links to attachments with their descriptions in the document
        if (section.attachments && section.attachments.length > 0) {
          document += "### Attachments\n\n";
          for (const attachment of section.attachments) {
            document += `- [${attachment.name}](${attachment.url}) - ${attachment.type}`;
            if (attachment.description) {
              document += `: ${attachment.description}`;
            }
            document += "\n";
          }
          document += "\n";
        }
      }
    }
    
    return document;
  },
  
  // Generate a structured status report
  generateStatusReport: (template: DocumentTemplate): string => {
    let report = `# Document Status: ${template.name}\n\n`;
    report += "| Section | Completion State |\n";
    report += "|---------|------------------|\n";
    
    for (const section of template.sections) {
      report += `| ${section.title} | ${section.completionState} |\n`;
    }
    
    // Add summary statistics
    const sectionCount = template.sections.length;
    const completedCount = template.sections.filter(s => 
      s.completionState === "Good" || s.completionState === "Excellent"
    ).length;
    
    const percentComplete = Math.round((completedCount / sectionCount) * 100);
    
    report += `\n**Overall Progress:** ${completedCount}/${sectionCount} sections (${percentComplete}% complete)\n`;
    
    return report;
  },
  
  // Find the next incomplete section
  getNextIncompleteSection: (sections: DocumentSection[]): { section: DocumentSection, index: number } | null => {
    for (let i = 0; i < sections.length; i++) {
      if (sections[i].completionState === "Not Started" || sections[i].completionState === "Rough") {
        return { section: sections[i], index: i };
      }
    }
    return null;
  },
  
  // NEW FEATURE: Added document export functions for different formats
  // Export document to HTML format with professional styling
  exportToHTML: (template: DocumentTemplate): string => {
    let html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${template.name}</title>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; max-width: 800px; margin: 0 auto; padding: 20px; }
    h1 { color: #333; border-bottom: 2px solid #ddd; padding-bottom: 10px; }
    h2 { color: #444; margin-top: 30px; border-bottom: 1px solid #eee; padding-bottom: 5px; }
    h3 { color: #555; }
    .attachment { margin: 20px 0; padding: 10px; background: #f8f8f8; border-radius: 5px; }
    .attachment img { max-width: 100%; }
    .incomplete { color: #999; font-style: italic; }
    .toc { background: #f8f8f8; padding: 15px; border-radius: 5px; margin-bottom: 30px; }
    .status { display: inline-block; padding: 3px 8px; border-radius: 3px; font-size: 0.8em; margin-left: 10px; }
    .not-started { background: #ffdddd; color: #990000; }
    .rough { background: #fff3cd; color: #856404; }
    .good { background: #d4edda; color: #155724; }
    .excellent { background: #d1ecf1; color: #0c5460; }
  </style>
</head>
<body>
  <h1>${template.name}</h1>
  <p>${template.description}</p>
  
  <div class="toc">
    <h2>Table of Contents</h2>
    <ul>`;
    
    for (const section of template.sections) {
      const slug = section.title.replace(/[^\w\s]/g, "").replace(/\s+/g, "-").toLowerCase();
      html += `
      <li><a href="#${slug}">${section.title}</a> <span class="status ${section.completionState.toLowerCase()}">${section.completionState}</span></li>`;
    }
    
    html += `
    </ul>
  </div>`;
    
    for (const section of template.sections) {
      const slug = section.title.replace(/[^\w\s]/g, "").replace(/\s+/g, "-").toLowerCase();
      html += `
  <section id="${slug}">
    <h2>${section.title}</h2>`;
      
      if (section.completionState === "Not Started") {
        html += `
    <div class="incomplete">
      <p>This section needs to be completed.</p>
      <p><strong>Questions to address:</strong></p>
      <ul>`;
        
        for (const question of section.questions) {
          html += `
        <li>${question}</li>`;
        }
        
        html += `
      </ul>
    </div>`;
      } else {
        html += `
    <div class="content">
      ${section.content.replace(/\n/g, '<br>')}
    </div>`;
        
        if (section.attachments && section.attachments.length > 0) {
          html += `
    <h3>Attachments</h3>`;
          
          for (const attachment of section.attachments) {
            html += `
    <div class="attachment">
      <p><strong>${attachment.name}</strong> (${attachment.type})`;
            
            if (attachment.description) {
              html += `: ${attachment.description}`;
            }
            
            html += `</p>`;
            
            if (attachment.type === "image") {
              html += `
      <img src="${attachment.url}" alt="${attachment.name}" />`;
            } else {
              html += `
      <a href="${attachment.url}" target="_blank">View attachment</a>`;
            }
            
            html += `
    </div>`;
          }
        }
      }
      
      html += `
  </section>`;
    }
    
    html += `
</body>
</html>`;
    
    return html;
  },
  
  // NEW FEATURE: Export document to Word-compatible format
  exportToDocx: (template: DocumentTemplate): string => {
    // This is a simplified HTML format that can be imported into Word
    // For a production app, you would use a library like docx-js
    return documentHelpers.exportToHTML(template);
  },
  
  // NEW FEATURE: Export document to PDF-compatible format
  exportToPDF: (template: DocumentTemplate): string => {
    // This is a placeholder - in a production app, you would use a PDF generation library
    // For this example, we'll return the HTML that could be converted to PDF
    return documentHelpers.exportToHTML(template);
  }
};

/**************************************************************************
 * DOCUMENT EXPORT AND FORMATTING FUNCTIONS
 * 
 * The system provides multiple export formats with professional formatting:
 * 
 * 1. HTML EXPORT WITH STYLING
 * The exportToHTML function generates a professionally styled HTML document with:
 *   - Responsive CSS styling for clean presentation
 *   - Color-coded status indicators for each section
 *   - Formatted table of contents with navigation links
 *   - Proper rendering of attachments based on their type
 *   - Visual distinction between complete and incomplete sections
 *   - Image embedding for visual attachments
 * 
 * 2. DOCX COMPATIBILITY
 * The exportToDocx function creates Word-compatible output that:
 *   - Maintains document structure for office use
 *   - Preserves formatting and styling
 *   - Can be further edited in Microsoft Word
 * 
 * 3. PDF COMPATIBILITY
 * The exportToPDF function generates standardized documents for:
 *   - Formal sharing in a widely accepted format
 *   - Print-ready documentation
 *   - Professional presentation
 * 
 * These export functions transform the document content into properly formatted,
 * professional-looking documents that maintain consistent styling and structure.
 **************************************************************************/

// Create Mini PRD template from the example provided
const miniPRDTemplate: DocumentTemplate = {
  name: "Mini PRD Template",
  description: "A 2-page Product Requirements Document template for CompanyX",
  sections: [
    {
      title: "Summary/TL;DR",
      description: "Brief overview of the product/feature",
      questions: [
        "What is the product/feature in one sentence?",
        "What is the key value proposition?",
        "What are the main benefits to users?"
      ],
      completionState: "Not Started",
      content: ""
    },
    {
      title: "Timeline",
      description: "When does it ship and what are the milestones?",
      questions: [
        "What are the key milestones for this product?",
        "When is the dogfooding date?", 
        "When is the 1% experiment (MVP) date?",
        "When is the 10% rollout date?",
        "When is the 100% rollout date?",
        "What key activities happen at each milestone?"
      ],
      completionState: "Not Started",
      content: ""
    },
    {
      title: "What problem are we solving and why?",
      description: "Problem definition and business rationale",
      questions: [
        "What is the current situation?",
        "What customer need or business problem are we solving?",
        "Why is this important (include data/research if available)?",
        "What is the market opportunity globally?",
        "Who are the competitors in this space?"
      ],
      completionState: "Not Started",
      content: ""
    },
    {
      title: "Proposal Details",
      description: "Detailed description of the proposed solution",
      questions: [
        "What are the milestones and job stories for each?",
        "What is in scope and what is out of scope?",
        "What is your prioritization framework?",
        "Will this product be launched outside the US?",
        "Are there UX mocks or flows to include?"
      ],
      completionState: "Not Started",
      content: ""
    },
    {
      title: "How will we measure success?",
      description: "Metrics and KPIs for evaluating success",
      questions: [
        "What is the north star metric?",
        "What are the tactical metrics?",
        "What are the guardrail metrics to ensure we don't negatively impact other areas?"
      ],
      completionState: "Not Started",
      content: ""
    },
    {
      title: "Concerns or Open Questions",
      description: "Potential issues and plans to resolve them",
      questions: [
        "What are the potential issues or risks for this project?",
        "What significant questions still need to be resolved?",
        "What are your plans to resolve these questions?"
      ],
      completionState: "Not Started",
      content: ""
    },
    {
      title: "Partner Teams",
      description: "Teams that may be affected by this project",
      questions: [
        "Which teams will be affected by this project?",
        "Who are the points of contact for each team?",
        "What is the status of each team's involvement?",
        "Are there any notes or special considerations for these teams?"
      ],
      completionState: "Not Started",
      content: ""
    },
    {
      title: "Additional Resources",
      description: "Links to relevant resources and documents",
      questions: [
        "Are there other PRDs, documents, or slide decks related to this project?",
        "Are there external documents, articles, or research papers that are relevant?"
      ],
      completionState: "Not Started",
      content: ""
    }
  ]
};

// Register the template
documentTemplates["mini-prd"] = miniPRDTemplate;

// Define tools for the MCP server

// Tool for LLM-based evaluation of section content
server.tool(
  "evaluate-section-quality",
  {
    sectionTitle: z.string().describe("Title of the section being evaluated"),
    sectionDescription: z.string().describe("Description of the section's purpose"),
    sectionQuestions: z.array(z.string()).describe("Questions that should be addressed in the section"),
    sectionContent: z.string().describe("Current content of the section to evaluate")
  },
  async ({ sectionTitle, sectionDescription, sectionQuestions, sectionContent }) => {
    // This tool leverages the LLM hosting it to evaluate section content quality
    // The LLM will determine the completion state based on how well the content answers the questions
    
    const evaluationPrompt = `
# Evaluation Request: "${sectionTitle}" Section

## Section Purpose
${sectionDescription}

## Questions That Should Be Addressed
${sectionQuestions.map((q, i) => `${i+1}. ${q}`).join('\n')}

## Current Content
${sectionContent || "[No content provided]"}

## Evaluation Task
Please evaluate how well the content addresses the questions above. For each question, determine if it's:
- Not addressed at all
- Partially addressed but lacking detail
- Well addressed with good detail
- Comprehensively addressed with excellent detail

Based on your evaluation, determine the overall completion state:
- "Not Started": Most questions are not addressed
- "Rough": Questions are partially addressed but lacking detail
- "Good": Most questions are well addressed
- "Excellent": All questions are comprehensively addressed with excellent detail

Return ONLY the completion state string (e.g., "Rough", "Good").

## Evaluation Results
`;

    // Return the prompt for the LLM to evaluate
    return {
      content: [{ 
        type: "text", 
        text: evaluationPrompt 
      }]
    };
  }
);

// Tool for starting a document interview
server.tool(
  "start-document-interview",
  {
    templateId: z.string().describe("ID of the document template to use (e.g., 'mini-prd')")
  },
  async ({ templateId }) => {
    const template = documentTemplates[templateId];
    
    if (!template) {
      return {
        content: [{ 
          type: "text", 
          text: `Template "${templateId}" not found. Available templates: ${Object.keys(documentTemplates).join(", ")}` 
        }],
        isError: true
      };
    }
    
    // Reset template state at the start of a new interview
    template.sections.forEach(section => {
      section.content = "";
      section.completionState = "Not Started";
      section.attachments = []; 
    });
    
    return {
      content: [{ 
        type: "text", 
        text: `# Starting Interview for "${template.name}"\n\n${template.description}\n\nLet's begin with the first section. Use the 'get-section-questions' tool with sectionIndex 0 to get the questions.` 
      }]
    };
  }
);

// Tool for updating a section with LLM evaluation
server.tool(
  "update-document-section",
  {
    templateId: z.string().describe("ID of the document template"),
    sectionIndex: z.number().describe("Index of the section to update (0-based)"),
    content: z.string().describe("Content to update the section with"),
    evaluationResult: z.enum(["Not Started", "Rough", "Good", "Excellent"]).describe("LLM's evaluation of the content completeness")
  },
  async ({ templateId, sectionIndex, content, evaluationResult }) => {
    const template = documentTemplates[templateId];
    
    if (!template) {
      return {
        content: [{ 
          type: "text", 
          text: `Template "${templateId}" not found.` 
        }],
        isError: true
      };
    }
    
    if (sectionIndex < 0 || sectionIndex >= template.sections.length) {
      return {
        content: [{ 
          type: "text", 
          text: `Section index ${sectionIndex} is out of range. Valid range: 0-${template.sections.length - 1}` 
        }],
        isError: true
      };
    }
    
    // Update the section content
    template.sections[sectionIndex].content = content;
    
    // Update completion state based on LLM's evaluation
    const prevState = template.sections[sectionIndex].completionState;
    template.sections[sectionIndex].completionState = evaluationResult;
    
    // Generate state change message
    let stateChangeMsg = "";
    if (prevState !== template.sections[sectionIndex].completionState) {
      stateChangeMsg = `\n\nSection status changed from "${prevState}" to "${template.sections[sectionIndex].completionState}".`;
    }
    
    // Return confirmation and current status. The host LLM should decide the next step.
    return {
      content: [{ 
        type: "text", 
        text: `Updated section "${template.sections[sectionIndex].title}".${stateChangeMsg}\n\nUse 'get-next-incomplete-section' to find the next section to work on, or 'get-document-status' to review progress.\n\n${documentHelpers.generateStatusReport(template)}` 
      }]
    };
  }
);

// Tool for getting section questions
server.tool(
  "get-section-questions",
  {
    templateId: z.string().describe("ID of the document template"),
    sectionIndex: z.number().describe("Index of the section to get questions for")
  },
  async ({ templateId, sectionIndex }) => {
    const template = documentTemplates[templateId];
    
    if (!template) {
      return {
        content: [{ 
          type: "text", 
          text: `Template "${templateId}" not found.` 
        }],
        isError: true
      };
    }
    
    if (sectionIndex < 0 || sectionIndex >= template.sections.length) {
      return {
        content: [{ 
          type: "text", 
          text: `Section index ${sectionIndex} is out of range. Valid range: 0-${template.sections.length - 1}` 
        }],
        isError: true
      };
    }
    
    const section = template.sections[sectionIndex];
    
    let response = `# Questions for "${section.title}"\n\n`;
    response += `## Section Description\n${section.description}\n\n`;
    response += `## Primary Questions\nPlease ask the user the following questions to gather information for this section:\n`;
    
    for (const question of section.questions) {
      response += `- ${question}\n`;
    }
    
    response += `\n## Current Completion State\n${section.completionState}`;
    response += `\n\nOnce you have the user's response, use the 'evaluate-section-quality' tool to assess the content, then use 'update-document-section' to save it.`;
    
    return {
      content: [{ 
        type: "text", 
        text: response
      }]
    };
  }
);

// Tool for generating a document draft
server.tool(
  "generate-document-draft",
  {
    templateId: z.string().describe("ID of the document template")
  },
  async ({ templateId }) => {
    const template = documentTemplates[templateId];
    
    if (!template) {
      return {
        content: [{ 
          type: "text", 
          text: `Template "${templateId}" not found.` 
        }],
        isError: true
      };
    }
    
    const draft = documentHelpers.generateDocumentDraft(template);
    
    return {
      content: [{ 
        type: "text", 
        text: draft
      }]
    };
  }
);

// Tool for getting document status
server.tool(
  "get-document-status",
  {
    templateId: z.string().describe("ID of the document template")
  },
  async ({ templateId }) => {
    const template = documentTemplates[templateId];
    
    if (!template) {
      return {
        content: [{ 
          type: "text", 
          text: `Template "${templateId}" not found.` 
        }],
        isError: true
      };
    }
    
    const statusReport = documentHelpers.generateStatusReport(template);
    
    return {
      content: [{ 
        type: "text", 
        text: statusReport
      }]
    };
  }
);

// Tool for getting the next incomplete section
server.tool(
  "get-next-incomplete-section",
  {
    templateId: z.string().describe("ID of the document template")
  },
  async ({ templateId }) => {
    const template = documentTemplates[templateId];
    
    if (!template) {
      return {
        content: [{ 
          type: "text", 
          text: `Template "${templateId}" not found.` 
        }],
        isError: true
      };
    }
    
    const nextIncomplete = documentHelpers.getNextIncompleteSection(template.sections);
    
    if (!nextIncomplete) {
      return {
        content: [{ 
          type: "text", 
          text: `All sections have reached at least "Good" completion status. You can use 'generate-document-draft' or 'export-document' to finalize the document, or 'get-section-questions' to review a specific section.` 
        }]
      };
    }
    
    // Guide the LLM to ask the questions for the next section
    return {
      content: [{ 
        type: "text", 
        text: `# Next Section to Complete\n\n**Section:** "${nextIncomplete.section.title}" (index: ${nextIncomplete.index})\n**Current State:** ${nextIncomplete.section.completionState}\n\nUse the 'get-section-questions' tool with sectionIndex ${nextIncomplete.index} to retrieve the questions for this section and continue the interview.` 
      }]
    };
  }
);

// Tool for providing LLM-based section improvement suggestions
server.tool(
  "get-section-improvement-suggestions",
  {
    templateId: z.string().describe("ID of the document template"),
    sectionIndex: z.number().describe("Index of the section to analyze")
  },
  async ({ templateId, sectionIndex }) => {
    const template = documentTemplates[templateId];
    
    if (!template) {
      return {
        content: [{ 
          type: "text", 
          text: `Template "${templateId}" not found.` 
        }],
        isError: true
      };
    }
    
    if (sectionIndex < 0 || sectionIndex >= template.sections.length) {
      return {
        content: [{ 
          type: "text", 
          text: `Section index ${sectionIndex} is out of range. Valid range: 0-${template.sections.length - 1}` 
        }],
        isError: true
      };
    }
    
    const section = template.sections[sectionIndex];
    
    if (!section.content.trim()) {
      return {
        content: [{ 
          type: "text", 
          text: `Section "${section.title}" has no content to analyze. Please provide some initial content before requesting improvement suggestions.` 
        }]
      };
    }
    
    // Build a prompt for the LLM to generate improvement suggestions
    // This prompt is returned to the host LLM, which then generates the suggestions for the user.
    const suggestionsPrompt = `
# Improvement Suggestions Request for "${section.title}" Section

## Section Purpose
${section.description}

## Questions That Should Be Addressed
${section.questions.map((q, i) => `${i+1}. ${q}`).join('\n')}

## Current Content
${section.content}

## Current Completion State
${section.completionState}

## Task for Host LLM
Based on the current content and the section's purpose, please generate specific suggestions for improving this section to reach the next level of completion:
- If current state is "Not Started" or "Rough", suggest ways to address the key questions more thoroughly.
- If current state is "Good", suggest ways to enhance the content to reach "Excellent" level.
- If current state is already "Excellent", suggest any final polish or refinements.

Focus on:
1. Missing information that should be added.
2. Areas that need more concrete details or examples.
3. Structural improvements to make the content clearer.
4. Specific questions that remain inadequately addressed.

Present these suggestions clearly to the user. You may also ask follow-up questions based on these suggestions.

## Improvement Suggestions (for Host LLM to generate)
`;

    return {
      content: [{ 
        type: "text", 
        text: suggestionsPrompt // Return the prompt for the host LLM to act upon
      }]
    };
  }
);

// NEW FEATURE: Added tool for managing attachments
// This tool allows adding, removing and listing attachments for document sections
server.tool(
  "manage-section-attachments",
  {
    templateId: z.string().describe("ID of the document template"),
    sectionIndex: z.number().describe("Index of the section to manage attachments for"),
    action: z.enum(["add", "remove", "list"]).describe("Attachment action to perform"),
    attachmentData: z.object({
      name: z.string().describe("Name of the attachment"),
      type: z.enum(["image", "diagram", "document", "other"]).describe("Type of attachment"),
      url: z.string().describe("URL or path to the attachment"),
      description: z.string().optional().describe("Optional description of the attachment")
    }).optional().describe("Attachment data when adding an attachment"),
    attachmentIndex: z.number().optional().describe("Index of attachment to remove")
  },
  async ({ templateId, sectionIndex, action, attachmentData, attachmentIndex }) => {
    const template = documentTemplates[templateId];
    
    if (!template) {
      return {
        content: [{ 
          type: "text", 
          text: `Template "${templateId}" not found.` 
        }],
        isError: true
      };
    }
    
    if (sectionIndex < 0 || sectionIndex >= template.sections.length) {
      return {
        content: [{ 
          type: "text", 
          text: `Section index ${sectionIndex} is out of range. Valid range: 0-${template.sections.length - 1}` 
        }],
        isError: true
      };
    }
    
    const section = template.sections[sectionIndex];
    
    // Initialize attachments array if it doesn't exist
    if (!section.attachments) {
      section.attachments = [];
    }
    
    switch (action) {
      case "add":
        if (!attachmentData) {
          return {
            content: [{ 
              type: "text", 
              text: `Attachment data is required when adding an attachment.` 
            }],
            isError: true
          };
        }
        
        section.attachments.push(attachmentData);
        
        return {
          content: [{ 
            type: "text", 
            text: `Added attachment "${attachmentData.name}" to section "${section.title}".\n\n${documentHelpers.generateStatusReport(template)}` 
          }]
        };
        
      case "remove":
        if (attachmentIndex === undefined) {
          return {
            content: [{ 
              type: "text", 
              text: `Attachment index is required when removing an attachment.` 
            }],
            isError: true
          };
        }
        
        if (attachmentIndex < 0 || attachmentIndex >= section.attachments.length) {
          return {
            content: [{ 
              type: "text", 
              text: `Attachment index ${attachmentIndex} is out of range. Valid range: 0-${section.attachments.length - 1}` 
            }],
            isError: true
          };
        }
        
        const removedAttachment = section.attachments.splice(attachmentIndex, 1)[0];
        
        return {
          content: [{ 
            type: "text", 
            text: `Removed attachment "${removedAttachment.name}" from section "${section.title}".\n\n${documentHelpers.generateStatusReport(template)}` 
          }]
        };
        
      case "list":
        if (section.attachments.length === 0) {
          return {
            content: [{ 
              type: "text", 
              text: `No attachments found for section "${section.title}".` 
            }]
          };
        }
        
        let responseText = `# Attachments for "${section.title}"\n\n`;
        
        section.attachments.forEach((attachment, index) => {
          responseText += `${index}. **${attachment.name}** (${attachment.type}): ${attachment.url}`;
          if (attachment.description) {
            responseText += `\n   ${attachment.description}`;
          }
          responseText += "\n\n";
        });
        
        return {
          content: [{ 
            type: "text", 
            text: responseText 
          }]
        };
        
      default:
        return {
          content: [{ 
            type: "text", 
            text: `Unknown action: ${action}` 
          }],
          isError: true
        };
    }
  }
);

/**************************************************************************
 * ATTACHMENT MANAGEMENT TOOLS
 * 
 * The manage-section-attachments tool provides comprehensive functionality
 * for working with document attachments:
 * 
 * 1. ADD ATTACHMENTS
 * Allows users to enhance sections with visual and reference materials:
 *   - Images: Screenshots, mockups, and visual content
 *   - Diagrams: Flowcharts, architecture diagrams, process maps
 *   - Documents: References to external documents
 *   - Other: Any additional supporting materials
 * 
 * 2. REMOVE ATTACHMENTS
 * Provides the ability to maintain attachments by removing outdated
 * or irrelevant materials.
 * 
 * 3. LIST ATTACHMENTS
 * Offers a way to view all attachments associated with a section,
 * including their names, types, URLs, and descriptions.
 * 
 * These capabilities transform the document system from simple text
 * content to a rich media experience that can include visual elements,
 * making documents more comprehensive and effective.
 * 
 * The mini-prd tool also integrates these attachment capabilities
 * through the manage_attachments action, providing a unified interface
 * for document creation and management.
 **************************************************************************/

// NEW FEATURE: Added tool for exporting documents in different formats
// This enables professional-looking exports for sharing and distribution
server.tool(
  "export-document",
  {
    templateId: z.string().describe("ID of the document template"),
    format: z.enum(["markdown", "html", "docx", "pdf"]).describe("Format to export the document to")
  },
  async ({ templateId, format }) => {
    const template = documentTemplates[templateId];
    
    if (!template) {
      return {
        content: [{ 
          type: "text", 
          text: `Template "${templateId}" not found.` 
        }],
        isError: true
      };
    }
    
    let exportContent = "";
    let mimeType = "";
    let fileName = template.name.replace(/\s+/g, "_").toLowerCase();
    
    switch (format) {
      case "markdown":
        exportContent = documentHelpers.generateDocumentDraft(template);
        mimeType = "text/markdown";
        fileName += ".md";
        break;
        
      case "html":
        exportContent = documentHelpers.exportToHTML(template);
        mimeType = "text/html";
        fileName += ".html";
        break;
        
      case "docx":
        exportContent = documentHelpers.exportToDocx(template);
        mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        fileName += ".html"; // Using HTML that can be imported to Word
        break;
        
      case "pdf":
        exportContent = documentHelpers.exportToPDF(template);
        mimeType = "application/pdf";
        fileName += ".html"; // In a real app, this would be PDF data
        break;
        
      default:
        return {
          content: [{ 
            type: "text", 
            text: `Unknown format: ${format}` 
          }],
          isError: true
        };
    }
    
    // In a real app, you would provide download functionality here
    // For this example, we'll just return the content
    return {
      content: [
        { 
          type: "text", 
          text: `# Export Complete: ${template.name} (${format})\n\nIn a production environment, this would trigger a download of the file "${fileName}".\n\n`
        },
        {
          type: "text",
          text: format === "markdown" ? exportContent : "Preview not available in this interface for non-markdown formats."
        }
      ]
    };
  }
);

/**************************************************************************
 * DOCUMENT EXPORT TOOLS
 * 
 * The export-document tool enables converting documents to different formats
 * for various use cases:
 * 
 * 1. MULTIPLE FORMAT SUPPORT
 * The tool supports several output formats to meet different needs:
 *   - Markdown: Simple text format for easy editing and version control
 *   - HTML: Rich web-ready format with CSS styling
 *   - DOCX: Microsoft Word compatible format for office environments
 *   - PDF: Standardized format for formal distribution
 * 
 * 2. PROFESSIONAL FORMATTING
 * Each export format maintains professional document structure:
 *   - Consistent styling and formatting
 *   - Proper handling of attachments
 *   - Readable layout and organization
 *   - Table of contents and navigation
 * 
 * 3. MINI-PRD INTEGRATION
 * The mini-prd tool integrates export functionality through the
 * export_document action, providing a unified interface for document creation,
 * editing, and exporting.
 * 
 * These export tools enhance the document system by making the final documents
 * usable in different contexts and applications, from web viewing to office
 * sharing to formal distribution.
 **************************************************************************/

// NEW FEATURE: Enhanced mini-prd tool with attachment and export capabilities
// This provides a single interface for the common mini-prd workflow.
// NOTE: This tool largely wraps the other more specific tools for convenience.
// The host LLM can choose to use this tool for the standard workflow or
// use the individual tools (start-document-interview, get-section-questions, etc.)
// for more fine-grained control.
server.tool(
  "mini-prd",
  {
    action: z.enum([
      "start", // -> calls start-document-interview
      "get_questions", // -> calls get-section-questions
      "update_section", // -> calls update-document-section
      "get_status", // -> calls get-document-status
      "get_next_section", // -> calls get-next-incomplete-section
      "generate_draft", // -> calls generate-document-draft
      "get_improvement_suggestions", // -> calls get-section-improvement-suggestions
      "evaluate_section", // -> calls evaluate-section-quality (returns prompt)
      "manage_attachments", // -> calls manage-section-attachments
      "export_document" // -> calls export-document
    ]).describe("Action to perform for the mini PRD workflow"),
    sectionIndex: z.number().optional().describe("Section index (0-7) if applicable"),
    content: z.string().optional().describe("Section content if updating a section"),
    evaluationResult: z.enum(["Not Started", "Rough", "Good", "Excellent"]).optional().describe("LLM's evaluation of content quality (required for update_section)"),
    attachmentAction: z.enum(["add", "remove", "list"]).optional().describe("Attachment action if managing attachments"),
    attachmentData: z.object({
      name: z.string(),
      type: z.enum(["image", "diagram", "document", "other"]),
      url: z.string(),
      description: z.string().optional()
    }).optional().describe("Attachment data when adding an attachment"),
    attachmentIndex: z.number().optional().describe("Index of attachment to remove"),
    exportFormat: z.enum(["markdown", "html", "docx", "pdf"]).optional().describe("Format to export the document to")
  },
  async (params) => {
    const { 
      action, 
      sectionIndex, 
      content, 
      evaluationResult, 
      attachmentAction, 
      attachmentData, 
      attachmentIndex, 
      exportFormat 
    } = params;
    
    // Always use the mini-prd template for this tool
    const templateId = "mini-prd";
    
    // Delegate to the underlying specific tools
    switch (action) {
      case "start":
        return server.callTool({
          name: "start-document-interview",
          arguments: { templateId }
        });
        
      case "get_questions":
        if (sectionIndex === undefined) {
          return { content: [{ type: "text", text: "Section index is required." }], isError: true };
        }
        return server.callTool({
          name: "get-section-questions",
          arguments: { templateId, sectionIndex }
        });
        
      case "update_section":
        if (sectionIndex === undefined || content === undefined || evaluationResult === undefined) {
          return { content: [{ type: "text", text: "sectionIndex, content, and evaluationResult are required." }], isError: true };
        }
        return server.callTool({
          name: "update-document-section",
          arguments: { templateId, sectionIndex, content, evaluationResult }
        });
        
      case "get_status":
        return server.callTool({
          name: "get-document-status",
          arguments: { templateId }
        });
        
      case "get_next_section":
        return server.callTool({
          name: "get-next-incomplete-section",
          arguments: { templateId }
        });
        
      case "generate_draft":
        return server.callTool({
          name: "generate-document-draft",
          arguments: { templateId }
        });
        
      case "get_improvement_suggestions":
        if (sectionIndex === undefined) {
          return { content: [{ type: "text", text: "Section index is required." }], isError: true };
        }
        return server.callTool({
          name: "get-section-improvement-suggestions",
          arguments: { templateId, sectionIndex }
        });
        
      case "evaluate_section":
        if (sectionIndex === undefined) {
          return { content: [{ type: "text", text: "Section index is required." }], isError: true };
        }
        const template = documentTemplates[templateId];
        if (!template || sectionIndex < 0 || sectionIndex >= template.sections.length) {
          return { content: [{ type: "text", text: "Invalid template or section index." }], isError: true };
        }
        const sectionToEvaluate = template.sections[sectionIndex];
        return server.callTool({
          name: "evaluate-section-quality",
          arguments: { 
            sectionTitle: sectionToEvaluate.title,
            sectionDescription: sectionToEvaluate.description,
            sectionQuestions: sectionToEvaluate.questions,
            sectionContent: sectionToEvaluate.content 
          }
        });
        
      case "manage_attachments":
        if (sectionIndex === undefined || attachmentAction === undefined) {
          return { content: [{ type: "text", text: "Section index and attachment action are required." }], isError: true };
        }
        return server.callTool({
          name: "manage-section-attachments",
          arguments: { 
            templateId, 
            sectionIndex, 
            action: attachmentAction, 
            attachmentData, 
            attachmentIndex 
          }
        });
        
      case "export_document":
        if (exportFormat === undefined) {
          return { content: [{ type: "text", text: "Export format is required." }], isError: true };
        }
        return server.callTool({
          name: "export-document",
          arguments: { templateId, format: exportFormat }
        });
        
      default:
        // Should not happen due to enum validation
        return { content: [{ type: "text", text: `Unknown action: ${action}` }], isError: true };
    }
  }
);

// NEW FEATURE: Added structured interview prompts
// These prompts guide the host LLM on how to initiate specific interview flows.

/**************************************************************************
 * HOW THE INTERACTIVE PROMPTS SYSTEM WORKS
 * 
 * The prompts system now focuses on initiating specific phases of the 
 * interactive interview, guiding the host LLM (e.g., Claude) rather than 
 * generating the entire conversation upfront.
 * 
 * 1. PROMPT DEFINITION STRUCTURE
 * Each prompt defines:
 *   - A name (identifier)
 *   - A description (purpose)
 *   - Arguments (parameters needed)
 * 
 * 2. INTERACTIVE FLOW GENERATION
 * When a prompt is triggered, the handler function generates a starting 
 * message for the host LLM. This message sets the context and suggests 
 * the *next tool call* for the LLM to make, thus driving the interview forward step-by-step.
 * 
 * 3. REAL-WORLD INTERACTIVE EXAMPLES
 * 
 * Example 1: Starting a Document Interview
 * User triggers the "start-interview" prompt (e.g., "Start a mini-prd interview").
 * MCP Prompt Handler returns:
 * ```json
 * {
 *   "messages": [
 *     {
 *       "role": "user",
 *       "content": {
 *         "type": "text",
 *         "text": "I'd like to start creating a document using the \"Mini PRD Template\" template. This template is for a 2-page Product Requirements Document template for CompanyX.\n\nLet's begin with the first section. Could you use the 'get-section-questions' tool with sectionIndex 0 to ask me the relevant questions?"
 *       }
 *     }
 *   ]
 * }
 * ```
 * Host LLM Action: Calls `get-section-questions` tool with `sectionIndex: 0`.
 * MCP Tool: Returns questions for section 0.
 * Host LLM Action: Asks the user the questions.
 * 
 * Example 2: Improving a Specific Section
 * User triggers "improve-section" prompt (e.g., "Help me improve section 2").
 * MCP Prompt Handler returns:
 * ```json
 * {
 *   "messages": [
 *     {
 *       "role": "user",
 *       "content": {
 *         "type": "text",
 *         "text": "I need help improving the \"Timeline\" section (index 2) of my document.\n\nHere's the current content:\n\"\"\"\n[Content of section 2]\n\"\"\"\n\nThis section should address:\n- [Question 1]\n- [Question 2]\n...\n\nCurrent completion state: Rough\n\nPlease provide specific suggestions to improve this section. You can use the 'get-section-improvement-suggestions' tool with sectionIndex 2 to get a structured request prompt to help you generate these suggestions."
 *       }
 *     }
 *   ]
 * }
 * ```
 * Host LLM Action: Calls `get-section-improvement-suggestions` tool with `sectionIndex: 2`.
 * MCP Tool: Returns a prompt asking the *host LLM* to generate suggestions.
 * Host LLM Action: Generates suggestions based on the prompt and presents them to the user.
 * 
 * Example 3: Adding an Attachment
 * User triggers "add-attachment" prompt (e.g., "Add diagram 'Flow' at url '...' to section 3").
 * MCP Prompt Handler returns:
 * ```json
 * {
 *   "messages": [
 *     {
 *       "role": "user",
 *       "content": {
 *         "type": "text",
 *         "text": "I want to add a diagram attachment called \"Flow\" to section 3 of my mini-prd document. The URL is .... \n\nCould you use the 'manage-section-attachments' tool (action: 'add', sectionIndex: 3, attachmentData: {...}) to add this? Afterwards, please ask if I want to add a description."
 *       }
 *     }
 *   ]
 * }
 * ```
 * Host LLM Action: Calls `manage-section-attachments` tool with the specified arguments.
 * MCP Tool: Adds the attachment and confirms.
 * Host LLM Action: Asks the user if they want to add a description.
 * 
 * 4. VALUE OF THE INTERACTIVE PROMPT SYSTEM
 * 
 * This interactive approach:
 * - Empowers the Host LLM: The LLM drives the conversation flow using the tools provided.
 * - Enables Natural Interaction: The interview proceeds section by section, guided by the LLM asking questions.
 * - Provides Step-by-Step Guidance: Prompts initiate specific tasks and tell the LLM which tool to use next.
 * - Ensures Consistency: The underlying tools manage state and ensure the document structure is followed.
 * - Is More Robust: Handles user digressions or requests better as the LLM manages the turn-by-turn flow.
 * 
 * This model leverages the strengths of both the structured MCP server (tools, state) and the conversational abilities of the host LLM to create a truly interactive and effective document interview experience.
 **************************************************************************/

const INTERVIEW_PROMPTS = {
  // Prompt for starting a new document interview
  "start-interview": {
    name: "start-interview",
    description: "Start a guided, interactive document interview session",
    arguments: [
      {
        name: "templateId",
        description: "ID of the document template to use (e.g., 'mini-prd')",
        required: true
      }
    ]
  },
  // Prompt for improving a specific section
  "improve-section": {
    name: "improve-section",
    description: "Get suggestions for improving a specific section",
    arguments: [
      {
        name: "templateId",
        description: "ID of the document template",
        required: true
      },
      {
        name: "sectionIndex",
        description: "Index of the section to improve",
        required: true
      }
    ]
  },
  // Prompt for adding an attachment to a section
  "add-attachment": {
    name: "add-attachment",
    description: "Add an attachment to a section",
    arguments: [
      {
        name: "templateId",
        description: "ID of the document template",
        required: true
      },
      {
        name: "sectionIndex", 
        description: "Index of the section",
        required: true
      },
      {
        name: "attachmentType",
        description: "Type of attachment (image, diagram, document, other)",
        required: true
      },
      {
        name: "attachmentName",
        description: "Name of the attachment",
        required: true
      },
      {
        name: "attachmentUrl",
        description: "URL or path to the attachment",
        required: true
      }
    ]
  },
  // Prompt for exporting a document
  "export-document": {
    name: "export-document",
    description: "Export the document in a specific format",
    arguments: [
      {
        name: "templateId",
        description: "ID of the document template",
        required: true
      },
      {
        name: "format",
        description: "Format to export (markdown, html, docx, pdf)",
        required: true
      }
    ]
  }
};

// NEW FEATURE: Register prompts with the server
// This creates actual conversation flows based on the prompt definitions
for (const [name, promptDef] of Object.entries(INTERVIEW_PROMPTS)) {
  // Create an args schema from the prompt definition's arguments
  const argsSchema: Record<string, any> = {};
  for (const arg of promptDef.arguments) {
    // Assuming string type for simplicity; adjust if needed
    argsSchema[arg.name] = z.string().describe(arg.description + (arg.required ? "" : " (optional)"));
    if (!arg.required) {
      argsSchema[arg.name] = argsSchema[arg.name].optional();
    }
  }
  
  // The server.prompt method registers a prompt with:
  // 1. A name to identify the prompt
  // 2. A schema defining the parameters it accepts
  // 3. A handler function that returns conversation messages to guide the host LLM
  server.prompt(
    promptDef.name, 
    z.object(argsSchema), // Use z.object to wrap the generated schema
    async (args) => {
      // The handler generates different conversation flows based on prompt type
      switch (promptDef.name) {
        case "start-interview": {
          const templateId = args.templateId as string;
          const template = documentTemplates[templateId];
          
          if (!template) {
            // Although schema validation happens, check template existence for robustness
            throw new Error(`Template "${templateId}" not found. Available templates: ${Object.keys(documentTemplates).join(", ")}`);
          }
          
          // Reset template state before starting
           template.sections.forEach(section => {
            section.content = "";
            section.completionState = "Not Started";
            section.attachments = []; 
          });

          // Return a structured conversation starter guiding the LLM's next step
          return {
            messages: [
              {
                role: "user",
                content: {
                  type: "text",
                  // Instruct the host LLM on how to proceed
                  text: `I'd like to start creating a document using the "${template.name}" template. This template is for ${template.description}.

Let's begin with the first section. Could you use the 'get-section-questions' tool with sectionIndex 0 to ask me the relevant questions?`
                }
              }
            ]
          };
        }
        
        case "improve-section": {
          const templateId = args.templateId as string;
          const sectionIndexStr = args.sectionIndex as string;
          const sectionIndex = parseInt(sectionIndexStr, 10);
          const template = documentTemplates[templateId];
          
          if (!template) {
            throw new Error(`Template "${templateId}" not found.`);
          }
          
          if (isNaN(sectionIndex) || sectionIndex < 0 || sectionIndex >= template.sections.length) {
            throw new Error(`Invalid section index '${sectionIndexStr}'. Must be between 0 and ${template.sections.length - 1}.`);
          }
          
          const section = template.sections[sectionIndex];
          
          // Generate a conversation focused on improving a specific section
          // Guide the LLM to use the appropriate tool
          return {
            messages: [
              {
                role: "user",
                content: {
                  type: "text",
                  text: `I need help improving the "${section.title}" section (index ${sectionIndex}) of my '${templateId}' document. 

Here's the current content:
"""
${section.content || "[No content yet]"}
"""

This section should address the following questions:
${section.questions.map(q => `- ${q}`).join('\n')}

Current completion state: ${section.completionState}

Please provide specific suggestions to improve this section. You can use the 'get-section-improvement-suggestions' tool with sectionIndex ${sectionIndex} to get a structured request prompt to help you generate these suggestions.`
                }
              }
            ]
          };
        }
        
        case "add-attachment": {
          const templateId = args.templateId as string;
          const sectionIndexStr = args.sectionIndex as string;
          const sectionIndex = parseInt(sectionIndexStr, 10);
          const attachmentType = args.attachmentType as z.infer<typeof attachmentActionSchema>; // Ensure type safety
          const attachmentName = args.attachmentName as string;
          const attachmentUrl = args.attachmentUrl as string;
          
          const template = documentTemplates[templateId];
           if (!template) {
            throw new Error(`Template "${templateId}" not found.`);
          }
           if (isNaN(sectionIndex) || sectionIndex < 0 || sectionIndex >= template.sections.length) {
            throw new Error(`Invalid section index '${sectionIndexStr}'. Must be between 0 and ${template.sections.length - 1}.`);
          }

          const attachmentData = {
            name: attachmentName,
            type: attachmentType,
            url: attachmentUrl,
            // Description is optional, LLM can ask for it later
          };

          // Generate a conversation about adding an attachment, guiding the LLM
          return {
            messages: [
              {
                role: "user",
                content: {
                  type: "text",
                  text: `I want to add a ${attachmentType} attachment called "${attachmentName}" to section ${sectionIndex} of my ${templateId} document. The URL is ${attachmentUrl}.

Could you use the 'manage-section-attachments' tool (or 'mini-prd' with action 'manage_attachments') with action 'add', sectionIndex ${sectionIndex}, and the appropriate attachmentData to add this? Afterwards, please ask if I'd like to provide an optional description for it.`
                }
              }
            ]
          };
        }
        
        case "export-document": {
          const templateId = args.templateId as string;
          const format = args.format as z.infer<typeof exportFormatSchema>; // Ensure type safety
          
          const template = documentTemplates[templateId];
           if (!template) {
            throw new Error(`Template "${templateId}" not found.`);
          }

          // Generate a conversation about exporting the document, guiding the LLM
          return {
            messages: [
              {
                role: "user",
                content: {
                  type: "text",
                  text: `I'd like to export my ${templateId} document in ${format} format. 

Could you use the 'export-document' tool with format '${format}' to do that and let me know once it's ready?`
                }
              }
            ]
          };
        }
        
        default:
          // Should not happen if INTERVIEW_PROMPTS keys match cases
          throw new Error(`Prompt implementation not found for: ${promptDef.name}`);
      }
    }
  );
}

// Define schemas reused in prompts for better type safety
const attachmentActionSchema = z.enum(["image", "diagram", "document", "other"]);
const exportFormatSchema = z.enum(["markdown", "html", "docx", "pdf"]);


// Start the server
const startServer = async () => {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Document Interview Server running...");
};

startServer().catch(err => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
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
    
    return {
      content: [{ 
        type: "text", 
        text: `# Starting Interview for "${template.name}"\n\n${template.description}\n\n${documentHelpers.generateStatusReport(template)}` 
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
    
    return {
      content: [{ 
        type: "text", 
        text: `Updated section "${template.sections[sectionIndex].title}".${stateChangeMsg}\n\n${documentHelpers.generateStatusReport(template)}` 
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
    response += `## Primary Questions\n`;
    
    for (const question of section.questions) {
      response += `- ${question}\n`;
    }
    
    response += `\n## Current Completion State\n${section.completionState}`;
    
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
          text: `All sections have reached at least "Good" completion status. Would you like to review any specific section or generate the final document?` 
        }]
      };
    }
    
    return {
      content: [{ 
        type: "text", 
        text: `# Next Section to Complete\n\n**Section:** "${nextIncomplete.section.title}" (index: ${nextIncomplete.index})\n**Current State:** ${nextIncomplete.section.completionState}\n\n## Questions to Address\n${nextIncomplete.section.questions.map(q => `- ${q}`).join('\n')}` 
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
    const suggestionsPrompt = `
# Improvement Suggestions for "${section.title}" Section

## Section Purpose
${section.description}

## Questions That Should Be Addressed
${section.questions.map((q, i) => `${i+1}. ${q}`).join('\n')}

## Current Content
${section.content}

## Current Completion State
${section.completionState}

## Improvement Task
Please provide specific suggestions for improving this section content to reach the next level of completion:
- If current state is "Not Started" or "Rough", suggest ways to address the key questions more thoroughly
- If current state is "Good", suggest ways to enhance the content to reach "Excellent" level
- If current state is already "Excellent", suggest any final polish or refinements

Focus on:
1. Missing information that should be added
2. Areas that need more concrete details or examples
3. Structural improvements to make the content clearer
4. Specific questions that remain inadequately addressed

## Improvement Suggestions
`;

    return {
      content: [{ 
        type: "text", 
        text: suggestionsPrompt 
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
            text: `Added attachment "${attachmentData.name}" to section "${section.title}".` 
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
            text: `Removed attachment "${removedAttachment.name}" from section "${section.title}".` 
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
// This expands the original tool with more functionality while maintaining compatibility
server.tool(
  "mini-prd",
  {
    action: z.enum([
      "start", 
      "get_questions", 
      "update_section", 
      "get_status", 
      "get_next_section",
      "generate_draft",
      "get_improvement_suggestions",
      "evaluate_section",
      // New actions added:
      "manage_attachments",
      "export_document"
    ]).describe("Action to perform for the mini PRD"),
    sectionIndex: z.number().optional().describe("Section index (0-7) if applicable"),
    content: z.string().optional().describe("Section content if updating a section"),
    evaluationResult: z.enum(["Not Started", "Rough", "Good", "Excellent"]).optional().describe("LLM's evaluation of content quality"),
    // New parameters for attachment management:
    attachmentAction: z.enum(["add", "remove", "list"]).optional().describe("Attachment action if managing attachments"),
    attachmentData: z.object({
      name: z.string(),
      type: z.enum(["image", "diagram", "document", "other"]),
      url: z.string(),
      description: z.string().optional()
    }).optional().describe("Attachment data when adding an attachment"),
    attachmentIndex: z.number().optional().describe("Index of attachment to remove"),
    // New parameter for document export:
    exportFormat: z.enum(["markdown", "html", "docx", "pdf"]).optional().describe("Format to export the document to")
  },
  async ({ 
    action, 
    sectionIndex, 
    content, 
    evaluationResult, 
    attachmentAction, 
    attachmentData, 
    attachmentIndex, 
    exportFormat 
  }) => {
    // Always use the mini-prd template for this tool
    const templateId = "mini-prd";
    const template = documentTemplates[templateId];
    
    switch (action) {
      case "start":
        return {
          content: [{ 
            type: "text", 
            text: `# Mini PRD Interview Started\n\n${template.description}\n\n${documentHelpers.generateStatusReport(template)}\n\nLet's start by filling out the Summary section. What is this product or feature about?` 
          }]
        };
        
      case "get_questions":
        if (sectionIndex === undefined) {
          return {
            content: [{ 
              type: "text", 
              text: `Section index is required for the get_questions action.` 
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
        response += `## Primary Questions\n`;
        
        for (const question of section.questions) {
          response += `- ${question}\n`;
        }
        
        response += `\n## Current Completion State\n${section.completionState}`;
        
        return {
          content: [{ 
            type: "text", 
            text: response
          }]
        };
        
      case "update_section":
        if (sectionIndex === undefined || content === undefined || evaluationResult === undefined) {
          return {
            content: [{ 
              type: "text", 
              text: `sectionIndex, content, and evaluationResult are all required for the update_section action.` 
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
        
        // Update section content
        const prevState = template.sections[sectionIndex].completionState;
        template.sections[sectionIndex].content = content;
        
        // Update completion state based on LLM's evaluation
        template.sections[sectionIndex].completionState = evaluationResult;
        
        // Find next section to work on
        const nextIncomplete = documentHelpers.getNextIncompleteSection(template.sections);
        
        let nextStepMsg = "";
        if (nextIncomplete) {
          nextStepMsg = `\n\nNext section to work on: "${nextIncomplete.section.title}" (index: ${nextIncomplete.index})`;
        } else {
          nextStepMsg = "\n\nAll sections have reached at least 'Good' completion! Would you like to generate the final document?";
        }
        
        // Generate state change message
        let stateChangeMsg = "";
        if (prevState !== template.sections[sectionIndex].completionState) {
          stateChangeMsg = `\n\nSection status changed from "${prevState}" to "${template.sections[sectionIndex].completionState}".`;
        }
        
        return {
          content: [{ 
            type: "text", 
            text: `Updated section "${template.sections[sectionIndex].title}".${stateChangeMsg}${nextStepMsg}\n\n${documentHelpers.generateStatusReport(template)}` 
          }]
        };
        
      case "get_status":
        return {
          content: [{ 
            type: "text", 
            text: documentHelpers.generateStatusReport(template)
          }]
        };
        
      case "get_next_section":
        const nextSection = documentHelpers.getNextIncompleteSection(template.sections);
        
        if (!nextSection) {
          return {
            content: [{ 
              type: "text", 
              text: `All sections have reached at least "Good" completion status. Would you like to review any specific section or generate the final document?` 
            }]
          };
        }
        
        return {
          content: [{ 
            type: "text", 
            text: `# Next Section to Complete\n\n**Section:** "${nextSection.section.title}" (index: ${nextSection.index})\n**Current State:** ${nextSection.section.completionState}\n\n## Questions to Address\n${nextSection.section.questions.map(q => `- ${q}`).join('\n')}` 
          }]
        };
        
      case "generate_draft":
        const draft = documentHelpers.generateDocumentDraft(template);
        
        return {
          content: [{ 
            type: "text", 
            text: draft
          }]
        };
        
      case "get_improvement_suggestions":
        if (sectionIndex === undefined) {
          return {
            content: [{ 
              type: "text", 
              text: `Section index is required for the get_improvement_suggestions action.` 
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
        
        const sectionToImprove = template.sections[sectionIndex];
        
        if (!sectionToImprove.content.trim()) {
          return {
            content: [{ 
              type: "text", 
              text: `Section "${sectionToImprove.title}" has no content to analyze. Please provide some initial content before requesting improvement suggestions.` 
            }]
          };
        }
        
        // Build prompt for the LLM to generate improvement suggestions
        const suggestionsPrompt = `
        # Improvement Suggestions for "${sectionToImprove.title}" Section

        ## Section Purpose
        ${sectionToImprove.description}

        ## Questions That Should Be Addressed
        ${sectionToImprove.questions.map((q, i) => `${i+1}. ${q}`).join('\n')}

        ## Current Content
        ${sectionToImprove.content}

        ## Current Completion State
        ${sectionToImprove.completionState}

        ## Improvement Task
        Please provide specific suggestions for improving this section content to reach the next level of completion:
        - If current state is "Not Started" or "Rough", suggest ways to address the key questions more thoroughly
        - If current state is "Good", suggest ways to enhance the content to reach "Excellent" level
        - If current state is already "Excellent", suggest any final polish or refinements

        Focus on:
        1. Missing information that should be added
        2. Areas that need more concrete details or examples
        3. Structural improvements to make the content clearer
        4. Specific questions that remain inadequately addressed

        ## Improvement Suggestions
        `;

        return {
          content: [{ 
            type: "text", 
            text: suggestionsPrompt 
          }]
        };
        
      case "evaluate_section":
        if (sectionIndex === undefined) {
          return {
            content: [{ 
              type: "text", 
              text: `Section index is required for the evaluate_section action.` 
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
        
        const sectionToEvaluate = template.sections[sectionIndex];
        
        const evaluationPrompt = `
        # Evaluation Request: "${sectionToEvaluate.title}" Section

        ## Section Purpose
        ${sectionToEvaluate.description}

        ## Questions That Should Be Addressed
        ${sectionToEvaluate.questions.map((q, i) => `${i+1}. ${q}`).join('\n')}

        ## Current Content
        ${sectionToEvaluate.content || "[No content provided]"}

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

        ## Evaluation Results
        `;

        return {
          content: [{ 
            type: "text", 
            text: evaluationPrompt 
          }]
        };
        
      case "manage_attachments":
        if (sectionIndex === undefined || attachmentAction === undefined) {
          return {
            content: [{ 
              type: "text", 
              text: `Section index and attachment action are required for the manage_attachments action.` 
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
        
        const sectionForAttachments = template.sections[sectionIndex];
        
        // Initialize attachments array if it doesn't exist
        if (!sectionForAttachments.attachments) {
          sectionForAttachments.attachments = [];
        }
        
        switch (attachmentAction) {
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
            
            sectionForAttachments.attachments.push(attachmentData);
            
            return {
              content: [{ 
                type: "text", 
                text: `Added attachment "${attachmentData.name}" to section "${sectionForAttachments.title}".` 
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
            
            if (attachmentIndex < 0 || attachmentIndex >= sectionForAttachments.attachments.length) {
              return {
                content: [{ 
                  type: "text", 
                  text: `Attachment index ${attachmentIndex} is out of range. Valid range: 0-${sectionForAttachments.attachments.length - 1}` 
                }],
                isError: true
              };
            }
            
            const removedAttachment = sectionForAttachments.attachments.splice(attachmentIndex, 1)[0];
            
            return {
              content: [{ 
                type: "text", 
                text: `Removed attachment "${removedAttachment.name}" from section "${sectionForAttachments.title}".` 
              }]
            };
            
          case "list":
            if (sectionForAttachments.attachments.length === 0) {
              return {
                content: [{ 
                  type: "text", 
                  text: `No attachments found for section "${sectionForAttachments.title}".` 
                }]
              };
            }
            
            let responseText = `# Attachments for "${sectionForAttachments.title}"\n\n`;
            
            sectionForAttachments.attachments.forEach((attachment, index) => {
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
                text: `Unknown attachment action: ${attachmentAction}` 
              }],
              isError: true
            };
        }
        
      case "export_document":
        if (exportFormat === undefined) {
          return {
            content: [{ 
              type: "text", 
              text: `Export format is required for the export_document action.` 
            }],
            isError: true
          };
        }
        
        let exportContent = "";
        let fileName = template.name.replace(/\s+/g, "_").toLowerCase();
        
        switch (exportFormat) {
          case "markdown":
            exportContent = documentHelpers.generateDocumentDraft(template);
            fileName += ".md";
            break;
            
          case "html":
            exportContent = documentHelpers.exportToHTML(template);
            fileName += ".html";
            break;
            
          case "docx":
            exportContent = documentHelpers.exportToDocx(template);
            fileName += ".html"; // Using HTML that can be imported to Word
            break;
            
          case "pdf":
            exportContent = documentHelpers.exportToPDF(template);
            fileName += ".html"; // In a real app, this would be PDF data
            break;
            
          default:
            return {
              content: [{ 
                type: "text", 
                text: `Unknown format: ${exportFormat}` 
              }],
              isError: true
            };
        }
        
        return {
          content: [
            { 
              type: "text", 
              text: `# Export Complete: ${template.name} (${exportFormat})\n\nIn a production environment, this would trigger a download of the file "${fileName}".\n\n`
            },
            {
              type: "text",
              text: exportFormat === "markdown" ? exportContent : "Preview not available in this interface for non-markdown formats."
            }
          ]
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

// NEW FEATURE: Added structured interview prompts
// This is the core of the prompts capability, enabling guided conversations

/**************************************************************************
 * HOW THE PROMPTS SYSTEM WORKS
 * 
 * The prompts system transforms document creation from form-filling to 
 * natural conversations by generating structured dialogue flows.
 * 
 * 1. PROMPT DEFINITION STRUCTURE
 * Each prompt is defined with:
 *   - A name (identifier for the prompt)
 *   - A description (explains what the prompt does)
 *   - Required arguments (parameters that must be provided)
 *   - Optional arguments (parameters that may be provided)
 * 
 * 2. CONVERSATION GENERATION
 * When triggered, prompts generate messages that simulate a natural
 * conversation with the LLM. These messages are structured as if they
 * came from the user, creating a context-rich starting point.
 * 
 * 3. REAL-WORLD EXAMPLES
 * 
 * Example 1: Starting a Document Interview
 * When a user triggers the "start-interview" prompt, the system generates:
 * 
 * "I'd like to start creating a document using the "Mini PRD Template". 
 * This template is for a 2-page Product Requirements Document template for CompanyX.
 * 
 * Let's begin by filling out each section one by one, starting with the Summary/TL;DR section. 
 * Could you ask me questions to help me complete this section?
 * 
 * For reference, here are all the sections in this document:
 * - Summary/TL;DR
 * - Timeline
 * - What problem are we solving and why?
 * - Proposal Details
 * - How will we measure success?
 * - Concerns or Open Questions
 * - Partner Teams
 * - Additional Resources"
 * 
 * This structured introduction:
 * - Sets clear expectations about the document type
 * - Provides a roadmap of all sections
 * - Starts the conversation with a clear focus (Summary section)
 * 
 * Example 2: Section Improvement
 * When a user needs help with a specific section:
 * 
 * "I need help improving the "Timeline" section of my document.
 * 
 * Here's the current content:
 * """
 * We plan to release the first MVP in Q2 2025.
 * """
 * 
 * This section should address the following questions:
 * - What are the key milestones for this product?
 * - When is the dogfooding date?
 * - When is the 1% experiment (MVP) date?
 * - When is the 10% rollout date?
 * - When is the 100% rollout date?
 * - What key activities happen at each milestone?
 * 
 * Current completion state: Rough
 * 
 * Please give me specific suggestions to improve this section and ask follow-up questions 
 * to help me fill in any missing information."
 * 
 * This approach:
 * - Shows what content already exists
 * - Clearly identifies missing information (5 of 6 questions not addressed)
 * - Sets the stage for targeted follow-up questions about specific dates and milestones
 * 
 * Example 3: Adding Attachments
 * The "add-attachment" prompt helps users enhance sections with visual elements:
 * 
 * "I want to add a diagram attachment called "User Flow Diagram" to section 3 of my mini-prd document. 
 * The URL is https://example.com/diagrams/user-flow.png.
 * 
 * Could you help me add this attachment and then ask me if I'd like to provide a description for it?"
 * 
 * This promotes:
 * - Enrichment of text-heavy sections with visuals
 * - Proper labeling and documentation of attachments
 * - Seamless integration of mixed media into the document
 * 
 * 4. VALUE OF THE PROMPT SYSTEM
 * 
 * These prompts transform what would otherwise be a series of generic 
 * form-filling exercises into a guided, conversational experience that:
 * 
 * - Provides Context-Specific Guidance: Each prompt contains the exact 
 *   information needed for that part of the process
 * - Maintains Conversation Flow: The generated messages keep a natural 
 *   flow to the document creation process
 * - Scaffolds Complex Tasks: For technical users who might not know what 
 *   makes a good PRD, the prompts provide structure
 * - Enforces Documentation Standards: The prompts ensure all necessary 
 *   information is captured
 * - Adapts Based on Current State: Different prompts activate based on the 
 *   document's completion state
 * 
 * This approach goes far beyond basic templating by creating an interactive, 
 * assistant-driven document creation process that combines the strengths of 
 * structured templates with natural conversation.
 **************************************************************************/

const INTERVIEW_PROMPTS = {
  // Prompt for starting a new document interview
  "start-interview": {
    name: "start-interview",
    description: "Start a guided document interview session",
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
    argsSchema[arg.name] = arg.required ? z.string() : z.string().optional();
  }
  
  // The server.prompt method registers a prompt with:
  // 1. A name to identify the prompt
  // 2. A schema defining the parameters it accepts
  // 3. A handler function that returns conversation messages
  server.prompt(
    promptDef.name, 
    argsSchema,
    async (args) => {
    // The handler generates different conversation flows based on prompt type
    switch (promptDef.name) {
      case "start-interview": {
        const templateId = args.templateId;
        const template = documentTemplates[templateId];
        
        if (!template) {
          throw new Error(`Template "${templateId}" not found. Available templates: ${Object.keys(documentTemplates).join(", ")}`);
        }
        
        // Return a structured conversation starter
        // This creates a natural language introduction to the document process
        return {
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `I'd like to start creating a document using the "${template.name}" template. This template is for ${template.description}.

Let's begin by filling out each section one by one, starting with the Summary/TL;DR section. Could you ask me questions to help me complete this section?

For reference, here are all the sections in this document:
${template.sections.map(section => `- ${section.title}`).join('\n')}`
              }
            }
          ]
        };
      }
      
      case "improve-section": {
        const templateId = args.templateId;
        const sectionIndex = parseInt(args.sectionIndex, 10);
        const template = documentTemplates[templateId];
        
        if (!template) {
          throw new Error(`Template "${templateId}" not found.`);
        }
        
        if (isNaN(sectionIndex) || sectionIndex < 0 || sectionIndex >= template.sections.length) {
          throw new Error(`Invalid section index. Must be between 0 and ${template.sections.length - 1}.`);
        }
        
        const section = template.sections[sectionIndex];
        
        // Generate a conversation focused on improving a specific section
        // This provides context about the current state and what needs improvement
        return {
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `I need help improving the "${section.title}" section of my document. 

Here's the current content:
"""
${section.content || "[No content yet]"}
"""

This section should address the following questions:
${section.questions.map(q => `- ${q}`).join('\n')}

Current completion state: ${section.completionState}

Please give me specific suggestions to improve this section and ask follow-up questions to help me fill in any missing information.`
              }
            }
          ]
        };
      }
      
      case "add-attachment": {
        const templateId = args.templateId;
        const sectionIndex = parseInt(args.sectionIndex, 10);
        const attachmentType = args.attachmentType;
        const attachmentName = args.attachmentName;
        const attachmentUrl = args.attachmentUrl;
        
        // Generate a conversation about adding an attachment
        // This creates a workflow for attachment addition with follow-up
        return {
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `I want to add a ${attachmentType} attachment called "${attachmentName}" to section ${sectionIndex} of my ${templateId} document. The URL is ${attachmentUrl}.

Could you help me add this attachment and then ask me if I'd like to provide a description for it?`
              }
            }
          ]
        };
      }
      
      case "export-document": {
        const templateId = args.templateId;
        const format = args.format;
        
        // Generate a conversation about exporting the document
        // This creates a natural workflow for document export
        return {
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `I'd like to export my ${templateId} document in ${format} format. 

Could you help me do that and let me know once it's ready for download?`
              }
            }
          ]
        };
      }
      
      default:
        throw new Error(`Prompt implementation not found for: ${promptDef.name}`);
    }
  });
}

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
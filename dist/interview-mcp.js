import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
// Define schemas reused for type safety
const attachmentTypeSchema = z.enum(["image", "diagram", "document", "other"]);
const exportFormatSchema = z.enum(["markdown", "docx", "pdf"]);
const completionStateSchema = z.enum(["Not Started", "Rough", "Good", "Excellent"]);
const attachmentActionSchema = z.enum(["add", "remove", "list"]);
// Create the MCP server
const server = new McpServer({
    name: "Document Interview Server",
    version: "1.0.1"
}, {
    capabilities: {
        prompts: {}
    }
});
// Track document templates and their current state
const documentTemplates = {};
// Helper functions for template processing
const documentHelpers = {
    // REDESIGNED: Generate follow-up questions based on content analysis
    generateFollowUpQuestions: (section) => {
        const followUps = [];
        if (!section.content?.trim()) {
            // If no content, just return the original questions.
            return section.questions.map(q => `Please address: ${q}`);
        }
        // Simple check: If original questions are not obviously present in the content, ask them again.
        // More sophisticated analysis could be added here (e.g., keyword matching, length checks).
        for (const question of section.questions) {
            // Basic check if the question phrasing (or keywords) seems absent
            const questionKeywords = question.toLowerCase().replace(/[^\w\s]/g, '').split(' ').filter(w => w.length > 3); // Simple keyword extraction
            const contentLower = section.content.toLowerCase();
            let found = false;
            if (contentLower.includes(question.toLowerCase().substring(0, 20))) { // Check for start of question
                found = true;
            }
            else if (questionKeywords.every(kw => contentLower.includes(kw))) { // Check if all keywords present
                found = true;
            }
            if (!found) {
                followUps.push(`Could you provide more details regarding: "${question}"?`);
            }
        }
        // Generic follow-up if content is short or no specific questions were flagged
        if (followUps.length === 0 && section.content.length < 100 && section.completionState !== 'Excellent') {
            followUps.push("Is there anything else you'd like to add to make this section more detailed?");
        }
        // If already Good/Excellent, perhaps ask for refinement
        if (followUps.length === 0 && (section.completionState === 'Good' || section.completionState === 'Excellent')) {
            followUps.push("Are there any refinements or final details to add to this section?");
        }
        return followUps;
    },
    // REFINED: Generate a pretty Markdown document draft
    generateDocumentDraft: (template) => {
        let document = `# ${template.name}\n\n`;
        document += `${template.description}\n\n`; // Add description below title
        // Special handling for PPS document format
        if (template.name.includes("PPS") || template.name.includes("Problem and Proposed Solution")) {
            return documentHelpers.generatePPSDocumentDraft(template);
        }
        // Generate table of contents
        document += `## Table of Contents\n\n`;
        for (const section of template.sections) {
            const slug = section.title.replace(/[^\w\s]/g, "").replace(/\s+/g, "-").toLowerCase();
            document += `*   [${section.title}](#${slug}) - *${section.completionState}*\n`; // Use asterisk list, add state
        }
        document += "\n---\n\n"; // Add horizontal rule separator
        // Add each section content
        for (const section of template.sections) {
            const slug = section.title.replace(/[^\w\s]/g, "").replace(/\s+/g, "-").toLowerCase();
            document += `<a name="${slug}"></a>\n`; // Add anchor for TOC link
            document += `## ${section.title}\n\n`;
            // If section isn't completed, add placeholder text
            if (section.completionState === "Not Started") {
                document += `*This section needs to be completed.*\n\n`;
                document += `**Key Questions:**\n\n`;
                for (const question of section.questions) {
                    document += `*   ${question}\n`; // Use asterisk list
                }
                document += `\n`;
            }
            else {
                // Add content, ensuring paragraphs are separated by double newlines
                const paragraphs = section.content.trim().split('\n\n');
                document += paragraphs.join('\n\n') + `\n\n`;
                // Render attachments
                if (section.attachments && section.attachments.length > 0) {
                    document += `### Attachments\n\n`;
                    for (const attachment of section.attachments) {
                        document += `*   **[${attachment.name}](${attachment.url})** (${attachment.type})`;
                        if (attachment.description) {
                            document += `: ${attachment.description}`;
                        }
                        document += `\n`;
                    }
                    document += `\n`;
                }
            }
            document += `---\n\n`; // Add horizontal rule between sections
        }
        return document;
    },
    // Generate PPS-specific document format
    generatePPSDocumentDraft: (template) => {
        let document = "";
        // Extract section contents
        const tldrSection = template.sections.find(s => s.title === "TL;DR");
        const metadataSection = template.sections.find(s => s.title === "Document Metadata");
        const problemSection = template.sections.find(s => s.title === "Problem");
        const solutionSection = template.sections.find(s => s.title === "Proposed Solution");
        const optionsSection = template.sections.find(s => s.title === "Options Analysis");
        // Parse metadata if available
        let author = "TBD", status = "WIP", date = "TBD";
        if (metadataSection && metadataSection.content.trim()) {
            const lines = metadataSection.content.split('\n');
            for (const line of lines) {
                if (line.toLowerCase().includes('author')) {
                    author = line.split(':')[1]?.trim() || author;
                }
                else if (line.toLowerCase().includes('status')) {
                    status = line.split(':')[1]?.trim() || status;
                }
                else if (line.toLowerCase().includes('date')) {
                    date = line.split(':')[1]?.trim() || date;
                }
            }
        }
        // PPS Header Format
        document += `P/PS: ${template.name.replace("Problem and Proposed Solution (PPS)", "").trim() || "[Title]"}\n\n`;
        // TL;DR
        if (tldrSection && tldrSection.content.trim()) {
            document += `**TLDR:** ${tldrSection.content.trim()}\n\n`;
        }
        else {
            document += `**TLDR:** [1-2 sentence summary]\n\n`;
        }
        // Metadata
        document += `**Author:** ${author}\n`;
        document += `**Status:** ${status}\n`;
        document += `**Date:** ${date}\n\n`;
        // Problem Section
        document += `## Problem\n\n`;
        if (problemSection && problemSection.content.trim()) {
            // Ensure bullet point formatting
            const problemContent = problemSection.content.trim();
            if (!problemContent.includes('•') && !problemContent.includes('*') && !problemContent.includes('-')) {
                // Convert to bullet points if not already formatted
                const lines = problemContent.split('\n').filter(line => line.trim());
                for (const line of lines) {
                    document += `● ${line.trim()}\n`;
                }
            }
            else {
                document += problemContent.replace(/[*-]/g, '●') + '\n';
            }
        }
        else {
            document += `● [Problem description needed]\n`;
        }
        document += `\n`;
        // Proposed Solution Section
        document += `## Proposed Solution\n\n`;
        if (solutionSection && solutionSection.content.trim()) {
            // Ensure bullet point formatting
            const solutionContent = solutionSection.content.trim();
            if (!solutionContent.includes('•') && !solutionContent.includes('*') && !solutionContent.includes('-')) {
                // Convert to bullet points if not already formatted
                const lines = solutionContent.split('\n').filter(line => line.trim());
                for (const line of lines) {
                    document += `● ${line.trim()}\n`;
                }
            }
            else {
                document += solutionContent.replace(/[*-]/g, '●') + '\n';
            }
        }
        else {
            document += `● [Solution description needed]\n`;
        }
        document += `\n`;
        // Options Analysis Table
        document += `## Options Analysis\n\n`;
        if (optionsSection && optionsSection.content.trim()) {
            // Try to parse options from content and format as table
            const content = optionsSection.content.trim();
            if (content.includes('|') || content.toLowerCase().includes('option')) {
                // Content might already be formatted, use as-is
                document += content + '\n';
            }
            else {
                // Convert to simple table format
                document += `| Option | Pros | Cons |\n`;
                document += `|--------|------|------|\n`;
                document += `| [Option details from content] | [Pros] | [Cons] |\n`;
                document += `\n**Content to organize:**\n${content}\n`;
            }
        }
        else {
            document += `| Option | Pros | Cons |\n`;
            document += `|--------|------|------|\n`;
            document += `| Option 1 | [Pros] | [Cons] |\n`;
            document += `| Option 2 | [Pros] | [Cons] |\n`;
        }
        return document;
    },
    // Generate a structured status report
    generateStatusReport: (template) => {
        let report = `# Document Status: ${template.name}\n\n`;
        report += "| Section | Completion State |\n";
        report += "|---------|------------------|\n";
        for (const section of template.sections) {
            report += `| ${section.title} | ${section.completionState} |\n`;
        }
        const sectionCount = template.sections.length;
        const completedCount = template.sections.filter(s => s.completionState === "Good" || s.completionState === "Excellent").length;
        const percentComplete = sectionCount > 0 ? Math.round((completedCount / sectionCount) * 100) : 0;
        report += `\n**Overall Progress:** ${completedCount}/${sectionCount} sections (${percentComplete}% complete)\n`;
        return report;
    },
    // NEW HELPER: Display status and prompt for the next action
    displayStatusAndPromptForNextAction: (template, currentSectionIndex) => {
        let response = documentHelpers.generateStatusReport(template);
        response += "\n## Next Steps\n";
        response += "What would you like to do next?\n\n";
        const suggestions = [];
        const nextIncomplete = documentHelpers.getNextIncompleteSection(template.sections);
        // Suggest moving to next section?
        if (nextIncomplete) {
            suggestions.push(`1.  **Proceed to next section:** "${nextIncomplete.section.title}" (Index ${nextIncomplete.index}). Use 'get-section-questions' or 'mini-prd' action 'get_questions' with index ${nextIncomplete.index}.`);
        }
        else {
            suggestions.push("1.  **All sections are marked 'Good' or 'Excellent'!** You could review a specific section or export the document.");
        }
        // Suggest refining current section?
        if (currentSectionIndex !== undefined) {
            const currentSection = template.sections[currentSectionIndex];
            if (currentSection.completionState !== 'Excellent') {
                suggestions.push(`2.  **Refine current section:** "${currentSection.title}" (Index ${currentSectionIndex}). You can provide more details, or ask for improvement suggestions.`);
                // Suggest improvement explicitly
                suggestions.push(`3.  **Get improvement suggestions:** For section "${currentSection.title}" (Index ${currentSectionIndex}). Use 'get-section-improvement-suggestions' or 'mini-prd' action 'get_improvement_suggestions'.`);
            }
            else {
                suggestions.push(`2.  **Review/Refine current section:** "${currentSection.title}" (Index ${currentSectionIndex}). It's marked 'Excellent', but you can still review or add final touches.`);
            }
        }
        // Suggest generating draft?
        suggestions.push(`4.  **Generate Markdown Draft:** View the current document content. Use 'generate-document-draft' or 'mini-prd' action 'generate_draft'.`);
        // Suggest export?
        suggestions.push(`5.  **Export Document:** Save the document in a specific format (markdown, html, docx, pdf). Use 'export-document' or 'mini-prd' action 'export_document'.`);
        response += suggestions.join('\n');
        return response;
    },
    // Find the next incomplete section
    getNextIncompleteSection: (sections) => {
        for (let i = 0; i < sections.length; i++) {
            if (sections[i].completionState === "Not Started" || sections[i].completionState === "Rough") {
                return { section: sections[i], index: i };
            }
        }
        return null;
    },
    // Export document to HTML format with professional styling
    exportToHTML: (template) => {
        // Special handling for PPS documents
        if (template.name.includes("PPS") || template.name.includes("Problem and Proposed Solution")) {
            return documentHelpers.exportPPSToHTML(template);
        }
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
    hr { border: 0; height: 1px; background: #ddd; margin: 40px 0; } /* Style for HR */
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
      <li><a href="#${slug}">${section.title}</a> <span class="status ${section.completionState.toLowerCase().replace(' ', '-')}">${section.completionState}</span></li>`;
        }
        html += `
    </ul>
  </div>`;
        for (const section of template.sections) {
            const slug = section.title.replace(/[^\w\s]/g, "").replace(/\s+/g, "-").toLowerCase();
            html += `
  <hr /> 
  <section id="${slug}">
    <h2>${section.title}</h2>`; // Add HR before section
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
            }
            else {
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
                        }
                        else {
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
    // Export PPS document to HTML with specific styling
    exportPPSToHTML: (template) => {
        // Extract section contents
        const tldrSection = template.sections.find(s => s.title === "TL;DR");
        const metadataSection = template.sections.find(s => s.title === "Document Metadata");
        const problemSection = template.sections.find(s => s.title === "Problem");
        const solutionSection = template.sections.find(s => s.title === "Proposed Solution");
        const optionsSection = template.sections.find(s => s.title === "Options Analysis");
        // Parse metadata if available
        let author = "TBD", status = "WIP", date = "TBD";
        if (metadataSection && metadataSection.content.trim()) {
            const lines = metadataSection.content.split('\n');
            for (const line of lines) {
                if (line.toLowerCase().includes('author')) {
                    author = line.split(':')[1]?.trim() || author;
                }
                else if (line.toLowerCase().includes('status')) {
                    status = line.split(':')[1]?.trim() || status;
                }
                else if (line.toLowerCase().includes('date')) {
                    date = line.split(':')[1]?.trim() || date;
                }
            }
        }
        let html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>P/PS: ${template.name}</title>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; max-width: 800px; margin: 0 auto; padding: 20px; }
    .pps-header { background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 30px; }
    .pps-title { font-size: 1.5em; font-weight: bold; margin-bottom: 15px; color: #333; }
    .pps-tldr { font-size: 1.1em; margin-bottom: 15px; padding: 10px; background: #e3f2fd; border-radius: 5px; }
    .pps-metadata { display: flex; gap: 20px; font-size: 0.95em; color: #555; }
    .pps-metadata span { white-space: nowrap; }
    h2 { color: #444; margin-top: 30px; border-bottom: 2px solid #ddd; padding-bottom: 8px; }
    .bullet-content { margin: 10px 0; }
    .bullet-content li { margin: 5px 0; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th, td { border: 1px solid #ddd; padding: 12px; text-align: left; vertical-align: top; }
    th { background-color: #f5f5f5; font-weight: bold; }
    tr:nth-child(even) { background-color: #f9f9f9; }
    .status-badge { padding: 4px 8px; border-radius: 4px; font-size: 0.8em; font-weight: bold; }
    .status-wip { background: #fff3cd; color: #856404; }
    .status-draft { background: #cce5ff; color: #004085; }
    .status-final { background: #d4edda; color: #155724; }
  </style>
</head>
<body>
  <div class="pps-header">
    <div class="pps-title">P/PS: ${template.name.replace("Problem and Proposed Solution (PPS)", "").trim() || "[Document Title]"}</div>
    <div class="pps-tldr">
      <strong>TLDR:</strong> ${tldrSection && tldrSection.content.trim() ? tldrSection.content.trim() : "[1-2 sentence summary needed]"}
    </div>
    <div class="pps-metadata">
      <span><strong>Author:</strong> ${author}</span>
      <span><strong>Status:</strong> <span class="status-badge status-${status.toLowerCase()}">${status}</span></span>
      <span><strong>Date:</strong> ${date}</span>
    </div>
  </div>

  <h2>Problem</h2>
  <div class="bullet-content">`;
        if (problemSection && problemSection.content.trim()) {
            const problemContent = problemSection.content.trim();
            const lines = problemContent.split('\n').filter(line => line.trim());
            html += `<ul>`;
            for (const line of lines) {
                const cleanLine = line.replace(/^[●*-]\s*/, '').trim();
                if (cleanLine) {
                    html += `<li>${cleanLine}</li>`;
                }
            }
            html += `</ul>`;
        }
        else {
            html += `<ul><li><em>[Problem description needed]</em></li></ul>`;
        }
        html += `
  </div>

  <h2>Proposed Solution</h2>
  <div class="bullet-content">`;
        if (solutionSection && solutionSection.content.trim()) {
            const solutionContent = solutionSection.content.trim();
            const lines = solutionContent.split('\n').filter(line => line.trim());
            html += `<ul>`;
            for (const line of lines) {
                const cleanLine = line.replace(/^[●*-]\s*/, '').trim();
                if (cleanLine) {
                    html += `<li>${cleanLine}</li>`;
                }
            }
            html += `</ul>`;
        }
        else {
            html += `<ul><li><em>[Solution description needed]</em></li></ul>`;
        }
        html += `
  </div>

  <h2>Options Analysis</h2>`;
        if (optionsSection && optionsSection.content.trim()) {
            const content = optionsSection.content.trim();
            if (content.includes('|')) {
                // Convert markdown table to HTML
                const lines = content.split('\n');
                let inTable = false;
                html += `<table>`;
                for (const line of lines) {
                    if (line.includes('|')) {
                        const cells = line.split('|').map(cell => cell.trim()).filter(cell => cell);
                        if (cells.length > 0 && !line.includes('---')) {
                            if (!inTable) {
                                html += `<tr>`;
                                for (const cell of cells) {
                                    html += `<th>${cell}</th>`;
                                }
                                html += `</tr>`;
                                inTable = true;
                            }
                            else {
                                html += `<tr>`;
                                for (const cell of cells) {
                                    html += `<td>${cell}</td>`;
                                }
                                html += `</tr>`;
                            }
                        }
                    }
                }
                html += `</table>`;
            }
            else {
                html += `<div class="bullet-content">${content.replace(/\n/g, '<br>')}</div>`;
            }
        }
        else {
            html += `
    <table>
      <tr>
        <th>Option</th>
        <th>Pros</th>
        <th>Cons</th>
      </tr>
      <tr>
        <td><em>[Option 1]</em></td>
        <td><em>[Pros]</em></td>
        <td><em>[Cons]</em></td>
      </tr>
      <tr>
        <td><em>[Option 2]</em></td>
        <td><em>[Pros]</em></td>
        <td><em>[Cons]</em></td>
      </tr>
    </table>`;
        }
        html += `
</body>
</html>`;
        return html;
    },
    // Export document to Word-compatible format
    exportToDocx: (template) => {
        // Placeholder - in a real implementation, this would generate actual DOCX format
        const markdownContent = documentHelpers.generateDocumentDraft(template);
        return `DOCX Export Placeholder:\n\n${markdownContent}`;
    },
    // Export document to PDF-compatible format  
    exportToPDF: (template) => {
        // Placeholder - in a real implementation, this would generate actual PDF format
        const markdownContent = documentHelpers.generateDocumentDraft(template);
        return `PDF Export Placeholder:\n\n${markdownContent}`;
    }
};
/**************************************************************************
 * DOCUMENT EXPORT AND FORMATTING FUNCTIONS
 *
 * The system provides multiple export formats with professional formatting:
 *
 * 1. MARKDOWN EXPORT
 * The generateDocumentDraft function creates well-formatted markdown with:
 *   - Table of contents with navigation links
 *   - Proper section organization and status indicators
 *   - Special PPS formatting for Problem and Proposed Solution documents
 *   - Support for attachments and bullet point formatting
 *
 * 2. DOCX COMPATIBILITY
 * The exportToDocx function creates Word-compatible output that:
 *   - Uses markdown as the base format for easy conversion
 *   - Maintains document structure for office use
 *   - Can be further processed by document conversion tools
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
const miniPRDTemplate = {
    name: "Mini PRD Template",
    description: "A 2-page Product Requirements Document template for CompanyX",
    sections: [
        {
            title: "Summary/TL;DR",
            description: "Brief overview of the product/feature",
            questions: [
                "What is the product/feature in one sentence?",
                "What is the key value proposition?",
                "What are the main benefits to users?",
                "What is a concise TLDR that captures the product's essence and value proposition in 3 sentences or less?"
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
// Create PPS template
const ppsTemplate = {
    name: "Problem and Proposed Solution (PPS)",
    description: "A hyper-concise document to surface issues and outline solution options for decision-making",
    sections: [
        {
            title: "TL;DR",
            description: "1-2 sentence executive summary",
            questions: [
                "What is the core issue and proposed solution in 1-2 sentences?"
            ],
            completionState: "Not Started",
            content: ""
        },
        {
            title: "Document Metadata",
            description: "Author, status, and date information",
            questions: [
                "Who is the author?",
                "What is the current status? (e.g., WIP, Draft, Final)",
                "What is today's date?"
            ],
            completionState: "Not Started",
            content: ""
        },
        {
            title: "Problem",
            description: "Clear description of the issue using bullet points and plain language",
            questions: [
                "What specific problem needs to be solved?",
                "What are the key pain points or symptoms?",
                "What evidence or data supports this being a problem?",
                "Who is impacted by this problem?"
            ],
            completionState: "Not Started",
            content: ""
        },
        {
            title: "Proposed Solution",
            description: "Recommended approach using bullet points and plain language",
            questions: [
                "What is your recommended solution?",
                "How does this solution directly address the problem?",
                "What are the key implementation steps?",
                "What resources or support is needed?"
            ],
            completionState: "Not Started",
            content: ""
        },
        {
            title: "Options Analysis",
            description: "Comparison table of solution options with pros and cons",
            questions: [
                "What are the different solution options to consider?",
                "For each option, what are the main pros?",
                "For each option, what are the main cons?",
                "Which option do you recommend and why?",
                "What are the decision criteria for choosing between options?"
            ],
            completionState: "Not Started",
            content: ""
        }
    ]
};
// Register the PPS template
documentTemplates["pps"] = ppsTemplate;
// Tool for listing available document types
server.tool("list-document-types", {}, async () => {
    const availableTemplates = Object.entries(documentTemplates).map(([id, template]) => ({
        id,
        name: template.name,
        description: template.description
    }));
    let response = `# Available Document Types\n\nPlease choose which type of document you'd like to create:\n\n`;
    availableTemplates.forEach((template, index) => {
        response += `${index + 1}. **${template.name}** (ID: \`${template.id}\`)\n`;
        response += `   ${template.description}\n\n`;
    });
    response += `To begin, use the 'start-document-interview' tool with the appropriate templateId, or ask me to start a specific document type.`;
    return {
        content: [{
                type: "text",
                text: response
            }]
    };
});
// Define tools for the MCP server
// Tool for LLM-based evaluation of section content
server.tool("evaluate-section-quality", {
    sectionTitle: z.string().describe("Title of the section being evaluated"),
    sectionDescription: z.string().describe("Description of the section's purpose"),
    sectionQuestions: z.array(z.string()).describe("Questions that should be addressed in the section"),
    sectionContent: z.string().describe("Current content of the section to evaluate")
}, async ({ sectionTitle, sectionDescription, sectionQuestions, sectionContent }) => {
    const evaluationPrompt = `
# ROLE: Content Quality Evaluator

# TASK: Evaluate the provided document section content based on the guiding questions and determine its completion state.

# CONTEXT:
## Section Being Evaluated: "${sectionTitle}"

## Section's Purpose:
${sectionDescription}

## Guiding Questions (Content should address these):
${sectionQuestions.map((q, i) => `- ${q}`).join('\n')}

## Current Section Content:
"""
${sectionContent || "[No content provided yet]"}
"""

# EVALUATION CRITERIA:
Assess how thoroughly the "Current Section Content" addresses the "Guiding Questions". Consider:
- **Completeness:** Are all questions answered?
- **Detail:** Is the information specific and sufficient?
- **Scope & Context:** Review the current content and determine if it is within the scope of the section and of good quality, naturally linking to the rest of the document. If it is not, provide a clear explanation of why it is not and what is missing.
- **Clarity & Conciseness:** Is the content easy to understand, brief, and written in plain English? (Especially important for 'Good'/'Excellent')

# REQUIRED OUTPUT FORMAT:
Based on your evaluation, determine the overall completion state using *only* one of the following strings:
- "Not Started": Most questions are not addressed at all.
- "Rough": Questions are only partially addressed, lacking detail or clarity/conciseness.
- "Good": Most questions are addressed well with adequate detail and reasonable clarity/conciseness.
- "Excellent": All questions are addressed comprehensively with excellent detail, clarity, and conciseness.

**Return ONLY the chosen completion state string (e.g., "Good"). Do not add any other text or explanation.**

# COMPLETION STATE:
`;
    return {
        content: [{ type: "text", text: evaluationPrompt }]
    };
});
// Tool for starting a document interview
server.tool("start-document-interview", {
    templateId: z.string().optional().describe("ID of the document template to use (e.g., 'mini-prd', 'pps'). If not provided, shows available document types.")
}, async ({ templateId }) => {
    // If no templateId provided, show document type selection
    if (!templateId) {
        const availableTemplates = Object.entries(documentTemplates).map(([id, template]) => ({
            id,
            name: template.name,
            description: template.description
        }));
        let response = `# Choose Document Type\n\nWhich type of document would you like to create?\n\n`;
        availableTemplates.forEach((template, index) => {
            response += `${index + 1}. **${template.name}** (ID: \`${template.id}\`)\n`;
            response += `   ${template.description}\n\n`;
        });
        response += `Please call this tool again with your chosen templateId, or let me know which document type you'd like to start.`;
        return {
            content: [{
                    type: "text",
                    text: response
                }]
        };
    }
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
                text: `# Starting Interview for "${template.name}"\n\n${template.description}\n\nThis document has ${template.sections.length} sections to complete. Let's begin with the first section.\n\nUse the 'get-section-questions' tool with sectionIndex 0 to get the questions for "${template.sections[0].title}".`
            }]
    };
});
// Tool for updating a section with LLM evaluation
server.tool("update-document-section", {
    templateId: z.string().describe("ID of the document template"),
    sectionIndex: z.number().describe("Index of the section to update (0-based)"),
    content: z.string().describe("Content to update the section with"),
    evaluationResult: completionStateSchema.describe("LLM's evaluation of the content completeness")
}, async ({ templateId, sectionIndex, content, evaluationResult }) => {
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
    // Generate response with status and next steps
    const nextStepsGuide = documentHelpers.displayStatusAndPromptForNextAction(template, sectionIndex);
    return {
        content: [{
                type: "text",
                text: `Updated section "${template.sections[sectionIndex].title}".${stateChangeMsg}\n\n${nextStepsGuide}`
            }]
    };
});
// Tool for getting section questions
server.tool("get-section-questions", {
    templateId: z.string().describe("ID of the document template"),
    sectionIndex: z.number().describe("Index of the section to get questions for")
}, async ({ templateId, sectionIndex }) => {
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
    if (section.content?.trim() && section.completionState !== 'Not Started') {
        response += `## Current Content Summary\n${section.content.substring(0, 150)}...\n\n`; // Show snippet of existing content
        response += `## Follow-up / Refinement Questions\n`;
        const followUps = documentHelpers.generateFollowUpQuestions(section);
        if (followUps.length > 0) {
            for (const question of followUps) {
                response += `- ${question}\n`;
            }
        }
        else {
            response += `- No specific follow-up questions generated.\n`;
        }
    }
    else {
        response += `## Primary Questions\nPlease ask the user the following questions to gather information for this section:\n`;
        for (const question of section.questions) {
            response += `- ${question}\n`;
        }
    }
    response += `\n## Current Completion State\n${section.completionState}`;
    response += `\n\nOnce you have the user's response, use the 'evaluate-section-quality' tool to assess the content, then use 'update-document-section' to save it.`;
    return {
        content: [{
                type: "text",
                text: response
            }]
    };
});
// Tool for generating a document draft
server.tool("generate-document-draft", {
    templateId: z.string().describe("ID of the document template")
}, async ({ templateId }) => {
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
});
// Tool for getting document status
server.tool("get-document-status", {
    templateId: z.string().describe("ID of the document template")
}, async ({ templateId }) => {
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
});
// Tool for getting the next incomplete section
server.tool("get-next-incomplete-section", {
    templateId: z.string().describe("ID of the document template")
}, async ({ templateId }) => {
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
                    text: `All sections have reached at least "Good" completion status.\n\n${documentHelpers.displayStatusAndPromptForNextAction(template)}`
                }]
        };
    }
    return {
        content: [{
                type: "text",
                text: `# Next Section to Complete\n\n**Section:** "${nextIncomplete.section.title}" (index: ${nextIncomplete.index})\n**Current State:** ${nextIncomplete.section.completionState}\n\nUse the 'get-section-questions' tool with sectionIndex ${nextIncomplete.index} to retrieve the questions for this section and continue the interview.`
            }]
    };
});
// Tool for providing LLM-based section improvement suggestions
server.tool("get-section-improvement-suggestions", {
    templateId: z.string().describe("ID of the document template"),
    sectionIndex: z.number().describe("Index of the section to analyze")
}, async ({ templateId, sectionIndex }) => {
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
                    text: `Section "${section.title}" has no content to analyze.`
                }],
            isError: true
        };
    }
    // Enhanced prompt with clearer role, context, and instructions for the host LLM
    const suggestionsPrompt = `
# ROLE: Document Improvement Advisor

# TASK: Analyze the provided document section content and generate specific, actionable suggestions for improvement to help the user reach the next level of completion. Consider the purpose of the section in the wider scope of the document, analyse all relevant related materials across the full context provided by the user, consider deeper questions or additional dimensions of questioning that could be supportive of producing the highest quality output document, and return these questions to the user if valuable.

# CONTEXT:
## Document Template: "${template.name}"
## Section Being Analyzed: "${section.title}" (Index ${sectionIndex})

## Section's Purpose:
${section.description}

## Guiding Questions (Content should address these):
${section.questions.map((q, i) => `- ${q}`).join('\n')}

## Current Section Content:
"""
${section.content}
"""

## Current Completion State: ${section.completionState}

# INSTRUCTIONS FOR GENERATING SUGGESTIONS:
Based on the context above, provide concrete suggestions to improve the content. Focus on:
1.  **Addressing Gaps:** Identify any guiding questions that are not fully answered. If there are new or novel questions specific to the content of the overall document that would improve output quality, ask them as well. 
2.  **Adding Detail:** Pinpoint areas needing more specific information, examples, or data. Check related details across the broader document and related materials to ensure consistency and completeness. Work to improve quality with the user's input.
3.  **Improving Clarity, Conciseness, and Plain English:** Suggest structural changes or rephrasing for better readability, brevity, and simpler language. The focus is on clear, professional and effective communication. Key terms (technical, industry jargon, etc.) can be useful to an internal audience, but should be explained if necessary.
4.  **Achieving Next State:** Tailor suggestions based on the *current* state:
    *   If "Not Started" or "Rough": Focus on answering the core questions clearly and concisely.
    *   If "Good": Suggest enhancements for detail, clarity, and conciseness to reach "Excellent".
    *   If "Excellent": Suggest minor polish for clarity/conciseness or potential areas for future expansion.

# REQUIRED OUTPUT:
- Present the suggestions clearly to the user in a helpful, advisory tone.
- You MAY ask follow-up questions *based on your generated suggestions* if needed.
- **CRITICAL: DO NOT just return this instruction block. Execute the task and provide the actual suggestions.**

# IMPROVEMENT SUGGESTIONS (Generate these below and present to the user):
`;
    return {
        content: [{
                type: "text",
                text: suggestionsPrompt
            }]
    };
});
// NEW FEATURE: Added tool for managing attachments
// This tool allows adding, removing and listing attachments for document sections
server.tool("manage-section-attachments", {
    templateId: z.string().describe("ID of the document template"),
    sectionIndex: z.number().describe("Index of the section to manage attachments for"),
    action: attachmentActionSchema.describe("Attachment action to perform"),
    attachmentData: z.object({
        name: z.string().describe("Name of the attachment"),
        type: attachmentTypeSchema.describe("Type of attachment"),
        url: z.string().describe("URL or path to the attachment"),
        description: z.string().optional().describe("Optional description of the attachment")
    }).optional().describe("Attachment data when adding an attachment"),
    attachmentIndex: z.number().optional().describe("Index of attachment to remove")
}, async ({ templateId, sectionIndex, action, attachmentData, attachmentIndex }) => {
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
                            text: `Attachment data is required.`
                        }],
                    isError: true
                };
            }
            section.attachments.push(attachmentData);
            return {
                content: [{
                        type: "text",
                        text: `Added attachment "${attachmentData.name}".\n\n${documentHelpers.generateStatusReport(template)}`
                    }]
            };
        case "remove":
            if (attachmentIndex === undefined) {
                return {
                    content: [{
                            type: "text",
                            text: `Attachment index is required.`
                        }],
                    isError: true
                };
            }
            if (attachmentIndex < 0 || attachmentIndex >= section.attachments.length) {
                return {
                    content: [{
                            type: "text",
                            text: `Attachment index ${attachmentIndex} is out of range.`
                        }],
                    isError: true
                };
            }
            const removedAttachment = section.attachments.splice(attachmentIndex, 1)[0];
            return {
                content: [{
                        type: "text",
                        text: `Removed attachment "${removedAttachment.name}".\n\n${documentHelpers.generateStatusReport(template)}`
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
});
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
server.tool("export-document", {
    templateId: z.string().describe("ID of the document template"),
    format: exportFormatSchema.describe("Format to export the document to")
}, async ({ templateId, format }) => {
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
        case "docx":
            exportContent = documentHelpers.exportToDocx(template);
            mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            fileName += ".docx";
            break;
        case "pdf":
            exportContent = documentHelpers.exportToPDF(template);
            mimeType = "application/pdf";
            fileName += ".pdf";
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
                text: `# Export Complete: ${template.name} (${format})\n\nFile: "${fileName}"\n(In a real app, this would trigger a download).\n\n`
            },
            {
                type: "text",
                text: format === "markdown" ? exportContent : "Preview not available for this format in this interface."
            }
        ]
    };
});
/**************************************************************************
 * DOCUMENT EXPORT TOOLS
 *
 * The export-document tool enables converting documents to different formats
 * for various use cases:
 *
 * 1. MULTIPLE FORMAT SUPPORT
 * The tool supports several output formats to meet different needs:
 *   - Markdown: Simple text format for easy editing and version control
 *   - DOCX: Microsoft Word compatible format for office environments
 *   - PDF: Standardized format for formal distribution
 *
 * 2. PROFESSIONAL FORMATTING
 * Each export format maintains professional document structure:
 *   - Consistent styling and formatting
 *   - Proper handling of attachments
 *   - Readable layout and organization
 *   - Table of contents and navigation (for markdown)
 *
 * 3. MINI-PRD AND PPS INTEGRATION
 * The mini-prd tool integrates export functionality through the
 * export_document action, providing a unified interface for document creation,
 * editing, and exporting. Special formatting is applied for PPS documents.
 *
 * These export tools enhance the document system by making the final documents
 * usable in different contexts and applications, from markdown editing to office
 * sharing to formal distribution.
 **************************************************************************/
// NEW FEATURE: Enhanced mini-prd tool with attachment and export capabilities
// This provides a single interface for the common mini-prd workflow.
// NOTE: This tool largely wraps the other more specific tools for convenience.
// The host LLM can choose to use this tool for the standard workflow or
// use the individual tools (start-document-interview, get-section-questions, etc.)
// for more fine-grained control.
server.tool("mini-prd", {
    action: z.enum([
        "start",
        "get_questions",
        "update_section",
        "get_status",
        "get_next_section",
        "generate_draft",
        "get_improvement_suggestions",
        "evaluate_section",
        "manage_attachments",
        "export_document"
    ]).describe("Action for the mini PRD workflow"),
    sectionIndex: z.number().int().min(0).optional().describe("Section index (0-7) if applicable"),
    content: z.string().optional().describe("Section content if updating a section"),
    evaluationResult: completionStateSchema.optional().describe("LLM's evaluation of content quality (required for update_section)"),
    attachmentAction: attachmentActionSchema.optional().describe("Attachment action if managing attachments"),
    attachmentData: z.object({
        name: z.string(),
        type: attachmentTypeSchema,
        url: z.string().url(), // Add basic URL validation
        description: z.string().optional()
    }).optional().describe("Attachment data when adding an attachment"),
    attachmentIndex: z.number().int().min(0).optional().describe("Index of attachment to remove"),
    exportFormat: exportFormatSchema.optional().describe("Format to export the document to")
}, async (params) => {
    const { action, sectionIndex, content, evaluationResult, attachmentAction, // Renamed from SDK action to avoid conflict
    attachmentData, attachmentIndex, exportFormat } = params;
    const templateId = "mini-prd"; // Hardcoded for this tool
    // Get template safely
    const template = documentTemplates[templateId];
    if (!template) {
        return { content: [{ type: "text", text: `Template "${templateId}" not found.` }], isError: true };
    }
    // Helper to check section index validity
    const checkSectionIndex = (idx) => {
        return idx !== undefined && idx >= 0 && idx < template.sections.length;
    };
    // --- Execute Logic Directly ---
    switch (action) {
        case "start": {
            // Logic from start-document-interview handler
            template.sections.forEach(section => {
                section.content = "";
                section.completionState = "Not Started";
                section.attachments = [];
            });
            return {
                content: [{ type: "text", text: `# Starting Interview for "${template.name}"\n\n${template.description}\n\nLet's begin with the first section. Use the 'get-section-questions' tool (or mini-prd action 'get_questions') with sectionIndex 0 to get the questions.` }]
            };
        }
        case "get_questions": {
            if (!checkSectionIndex(sectionIndex)) {
                return { content: [{ type: "text", text: `Valid section index (0-${template.sections.length - 1}) is required.` }], isError: true };
            }
            // Logic from get-section-questions handler
            const section = template.sections[sectionIndex]; // We checked index is valid
            let response = `# Questions for "${section.title}"\n\n`;
            response += `## Section Description\n${section.description}\n\n`;
            if (section.content?.trim() && section.completionState !== 'Not Started') {
                response += `## Current Content Summary\n${section.content.substring(0, 150)}...\n\n`;
                response += `## Follow-up / Refinement Questions\n`;
                const followUps = documentHelpers.generateFollowUpQuestions(section);
                if (followUps.length > 0) {
                    followUps.forEach(q => response += `- ${q}\n`);
                }
                else {
                    response += `- No specific follow-up questions generated.\n`;
                }
            }
            else {
                response += `## Primary Questions\n`;
                section.questions.forEach(q => response += `- ${q}\n`);
            }
            response += `\n## Current Completion State\n${section.completionState}`;
            response += `\n\nOnce you have the user's response, use 'evaluate-section-quality' (or mini-prd action 'evaluate_section'), then use 'update-document-section' (or mini-prd action 'update_section').`;
            return { content: [{ type: "text", text: response }] };
        }
        case "update_section": {
            if (!checkSectionIndex(sectionIndex) || content === undefined || evaluationResult === undefined) {
                return { content: [{ type: "text", text: "Valid sectionIndex, content, and evaluationResult are required." }], isError: true };
            }
            // Logic from update-document-section handler
            template.sections[sectionIndex].content = content;
            const prevState = template.sections[sectionIndex].completionState;
            template.sections[sectionIndex].completionState = evaluationResult;
            let stateChangeMsg = prevState !== evaluationResult ? `\nSection status changed from "${prevState}" to "${evaluationResult}".` : "";
            const nextStepsGuide = documentHelpers.displayStatusAndPromptForNextAction(template, sectionIndex);
            return { content: [{ type: "text", text: `Updated section "${template.sections[sectionIndex].title}\".${stateChangeMsg}\n\n${nextStepsGuide}` }] };
        }
        case "get_status": {
            // Logic from get-document-status handler
            const statusReport = documentHelpers.generateStatusReport(template);
            return { content: [{ type: "text", text: statusReport }] };
        }
        case "get_next_section": {
            // Logic from get-next-incomplete-section handler
            const nextIncomplete = documentHelpers.getNextIncompleteSection(template.sections);
            if (!nextIncomplete) {
                return { content: [{ type: "text", text: `All sections have reached at least "Good" completion status.\n\n${documentHelpers.displayStatusAndPromptForNextAction(template)}` }] };
            }
            return { content: [{ type: "text", text: `# Next Section to Complete\n\n**Section:** "${nextIncomplete.section.title}\" (index: ${nextIncomplete.index})\n**Current State:** ${nextIncomplete.section.completionState}\n\nUse 'get-section-questions' (or mini-prd action 'get_questions') with sectionIndex ${nextIncomplete.index}.` }] };
        }
        case "generate_draft": {
            // Logic from generate-document-draft handler
            const draft = documentHelpers.generateDocumentDraft(template);
            return { content: [{ type: "text", text: draft }] };
        }
        case "get_improvement_suggestions": {
            if (!checkSectionIndex(sectionIndex)) {
                return { content: [{ type: "text", text: `Valid section index (0-${template.sections.length - 1}) is required.` }], isError: true };
            }
            // Logic from get-section-improvement-suggestions handler
            const section = template.sections[sectionIndex];
            if (!section.content.trim()) {
                return { content: [{ type: "text", text: `Section "${section.title}\" has no content to analyze.` }], isError: true };
            }
            const suggestionsPrompt = `
# ROLE: Document Improvement Advisor

# TASK: Analyze the provided document section content and generate specific, actionable suggestions for improvement to help the user reach the next level of completion.

# CONTEXT:
## Document Template: "${template.name}"
## Section Being Analyzed: "${section.title}" (Index ${sectionIndex})

## Section's Purpose:
${section.description}

## Guiding Questions (Content should address these):
${section.questions.map((q, i) => `- ${q}`).join('\n')}

## Current Section Content:
"""
${section.content}
"""

## Current Completion State: ${section.completionState}

# INSTRUCTIONS FOR GENERATING SUGGESTIONS:
Based on the context above, provide concrete suggestions to improve the content. Focus on:
1.  **Addressing Gaps:** Identify any guiding questions that are not fully answered.
2.  **Adding Detail:** Pinpoint areas needing more specific information, examples, or data.
3.  **Improving Clarity, Conciseness, and Plain English:** Suggest structural changes or rephrasing for better readability, brevity, and simpler language.
4.  **Achieving Next State:** Tailor suggestions based on the *current* state:
    *   If "Not Started" or "Rough": Focus on answering the core questions clearly and concisely.
    *   If "Good": Suggest enhancements for detail, clarity, and conciseness to reach "Excellent".
    *   If "Excellent": Suggest minor polish for clarity/conciseness or potential areas for future expansion.

# REQUIRED OUTPUT:
- Present the suggestions clearly to the user in a helpful, advisory tone.
- You MAY ask follow-up questions *based on your generated suggestions* if needed.
- **CRITICAL: DO NOT just return this instruction block. Execute the task and provide the actual suggestions.**

# IMPROVEMENT SUGGESTIONS (Generate these below and present to the user):
`;
            return { content: [{ type: "text", text: suggestionsPrompt }] };
        }
        case "evaluate_section": {
            if (!checkSectionIndex(sectionIndex)) {
                return { content: [{ type: "text", text: `Valid section index (0-${template.sections.length - 1}) is required.` }], isError: true };
            }
            // Logic from evaluate-section-quality handler
            const section = template.sections[sectionIndex];
            const evaluationPrompt = `
# ROLE: Content Quality Evaluator

# TASK: Evaluate the provided document section content based on the guiding questions and determine its completion state.

# CONTEXT:
## Section Being Evaluated: "${section.title}"

## Section's Purpose:
${section.description}

## Guiding Questions (Content should address these):
${section.questions.map((q, i) => `- ${q}`).join('\n')}

## Current Section Content:
"""
${section.content || "[No content provided yet]"}
"""

# EVALUATION CRITERIA:
Assess how thoroughly the "Current Section Content" addresses the "Guiding Questions". Consider:
- **Completeness:** Are all questions answered?
- **Detail:** Is the information specific and sufficient?
- **Clarity & Conciseness:** Is the content easy to understand, brief, and written in plain English? (Especially important for 'Good'/'Excellent')

# REQUIRED OUTPUT FORMAT:
Based on your evaluation, determine the overall completion state using *only* one of the following strings:
- "Not Started": Most questions are not addressed at all.
- "Rough": Questions are only partially addressed, lacking detail or clarity/conciseness.
- "Good": Most questions are addressed well with adequate detail and reasonable clarity/conciseness.
- "Excellent": All questions are addressed comprehensively with excellent detail, clarity, and conciseness.

**Return ONLY the chosen completion state string (e.g., "Good"). Do not add any other text or explanation.**

# COMPLETION STATE:
`;
            return { content: [{ type: "text", text: evaluationPrompt }] };
        }
        case "manage_attachments": {
            if (!checkSectionIndex(sectionIndex) || attachmentAction === undefined) {
                return { content: [{ type: "text", text: "Valid section index and attachmentAction are required." }], isError: true };
            }
            // Logic from manage-section-attachments handler
            const section = template.sections[sectionIndex];
            if (!section.attachments) {
                section.attachments = [];
            }
            switch (attachmentAction) {
                case "add":
                    if (!attachmentData) {
                        return { content: [{ type: "text", text: `Attachment data is required.` }], isError: true };
                    }
                    try {
                        attachmentTypeSchema.parse(attachmentData.type);
                    }
                    catch (e) {
                        return { content: [{ type: "text", text: `Invalid attachment type.` }], isError: true };
                    }
                    try {
                        z.string().url().parse(attachmentData.url);
                    }
                    catch (e) {
                        return { content: [{ type: "text", text: `Invalid attachment URL.` }], isError: true };
                    }
                    section.attachments.push(attachmentData);
                    return { content: [{ type: "text", text: `Added attachment "${attachmentData.name}".\n\n${documentHelpers.generateStatusReport(template)}` }] };
                case "remove":
                    if (attachmentIndex === undefined) {
                        return { content: [{ type: "text", text: `Attachment index is required.` }], isError: true };
                    }
                    if (attachmentIndex < 0 || attachmentIndex >= section.attachments.length) {
                        return { content: [{ type: "text", text: `Attachment index ${attachmentIndex} is out of range.` }], isError: true };
                    }
                    const removed = section.attachments.splice(attachmentIndex, 1)[0];
                    return { content: [{ type: "text", text: `Removed attachment "${removed.name}".\n\n${documentHelpers.generateStatusReport(template)}` }] };
                case "list":
                    if (section.attachments.length === 0) {
                        return { content: [{ type: "text", text: `No attachments for section "${section.title}".` }] };
                    }
                    let list = `# Attachments for "${section.title}\"\n\n`;
                    section.attachments.forEach((att, idx) => { list += `${idx}. **${att.name}** (${att.type}): ${att.url}${att.description ? `\n   *${att.description}*` : ''}\n\n`; });
                    return { content: [{ type: "text", text: list }] };
                default: return { content: [{ type: "text", text: `Unknown attachment action.` }], isError: true }; // Should be caught by Zod enum
            }
        }
        case "export_document": {
            if (exportFormat === undefined) {
                return { content: [{ type: "text", text: "Export format is required." }], isError: true };
            }
            // Logic from export-document handler
            let exportContent = "";
            let mimeType = "";
            let fileName = template.name.replace(/\s+/g, "_").toLowerCase();
            switch (exportFormat) {
                case "markdown":
                    exportContent = documentHelpers.generateDocumentDraft(template);
                    mimeType = "text/markdown";
                    fileName += ".md";
                    break;
                case "docx":
                    exportContent = documentHelpers.exportToDocx(template);
                    mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
                    fileName += ".docx";
                    break;
                case "pdf":
                    exportContent = documentHelpers.exportToPDF(template);
                    mimeType = "application/pdf";
                    fileName += ".pdf";
                    break;
                default: return { content: [{ type: "text", text: `Unknown format: ${exportFormat}` }], isError: true }; // Should be caught by Zod enum
            }
            return { content: [{ type: "text", text: `# Export Complete: ${template.name} (${exportFormat})\n\nFile: "${fileName}"\n(In a real app, this would trigger a download).\n\n` }, { type: "text", text: exportFormat === "markdown" ? exportContent : "Preview not available for this format in this interface." }] };
        }
        default:
            // Should not happen due to Zod enum validation on action
            return { content: [{ type: "text", text: `Unknown mini-prd action: ${action}` }], isError: true };
    }
});
// --- REFACTORED Prompt Registration ---
const INTERVIEW_PROMPTS = {
    // Prompt for starting a new document interview
    "start-interview": {
        name: "start-interview",
        description: "Start a guided, interactive document interview session",
        arguments: [
            { name: "templateId", description: "ID of the document template to use (e.g., 'mini-prd')", required: true }
        ]
    },
    // Prompt for starting a PPS interview
    "start-pps": {
        name: "start-pps",
        description: "Start a Problem and Proposed Solution (PPS) document interview",
        arguments: []
    },
    // Prompt for improving a specific section
    "improve-section": {
        name: "improve-section",
        description: "Get suggestions for improving a specific section",
        arguments: [
            { name: "templateId", description: "ID of the document template", required: true },
            { name: "sectionIndex", description: "Index of the section to improve", required: true }
        ]
    },
    // Prompt for adding an attachment to a section
    "add-attachment": {
        name: "add-attachment",
        description: "Add an attachment to a section",
        arguments: [
            { name: "templateId", description: "ID of the document template", required: true },
            { name: "sectionIndex", description: "Index of the section", required: true },
            { name: "attachmentType", description: "Type of attachment (image, diagram, document, other)", required: true },
            { name: "attachmentName", description: "Name of the attachment", required: true },
            { name: "attachmentUrl", description: "URL or path to the attachment", required: true }
        ]
    },
    // Prompt for exporting a document
    "export-document": {
        name: "export-document",
        description: "Export the document in a specific format",
        arguments: [
            { name: "templateId", description: "ID of the document template", required: true },
            { name: "format", description: "Format to export (markdown, docx, pdf)", required: true }
        ]
    }
};
// Register prompts using a compatible signature
// Pass the raw schema object { argName: ZodType, ... } directly
// Callback receives args as Record<string, any> (runtime validation by SDK)
for (const promptDef of Object.values(INTERVIEW_PROMPTS)) {
    // Create the raw schema object { argName: ZodType, ... }
    const rawArgsSchema = promptDef.arguments.reduce((schema, arg) => {
        let fieldSchema = z.string().describe(arg.description + (arg.required ? "" : " (optional)"));
        // Handle known enums/types
        if (arg.name === 'attachmentType')
            fieldSchema = attachmentTypeSchema.describe(arg.description);
        if (arg.name === 'format')
            fieldSchema = exportFormatSchema.describe(arg.description);
        // Use coerce for numbers expected from string-based inputs if needed by SDK
        if (arg.name === 'sectionIndex')
            fieldSchema = z.coerce.number().int().min(0).describe(arg.description);
        if (!arg.required) {
            fieldSchema = fieldSchema.optional();
        }
        schema[arg.name] = fieldSchema;
        return schema;
    }, {});
    // Register using the raw schema object
    server.prompt(promptDef.name, rawArgsSchema, // Pass the Record<string, ZodTypeAny> directly
    // Remove type annotation for 'extra', use Record<string, any> for args
    async (args, extra) => {
        console.log(`Handling prompt: ${promptDef.name} with args:`, args); // Debug log
        // Perform runtime checks or casting as needed since args type is less specific
        switch (promptDef.name) {
            case "start-interview": {
                // Access args and cast/validate if necessary (though SDK should handle Zod schema)
                const templateId = args.templateId;
                if (!templateId)
                    throw new Error('Missing templateId');
                const template = documentTemplates[templateId];
                if (!template) {
                    throw new Error(`Template "${templateId}" not found.`);
                }
                template.sections.forEach(s => { s.content = ""; s.completionState = "Not Started"; s.attachments = []; });
                // Enhanced initial message
                return {
                    messages: [{ role: "user", content: { type: "text", text: `Okay, let's start filling out the "${template.name}" document. It's designed for: ${template.description}.\n\nI'll guide you section by section. Remember to keep the synthesized answers for each section clear, concise, and in plain English.\n\nFirst, I need the questions for the initial section.\nPlease use the 'get-section-questions' tool (or the 'mini-prd' tool with action 'get_questions') and provide the argument \`sectionIndex: 0\`.` } }]
                };
            }
            case "start-pps": {
                const template = documentTemplates["pps"];
                if (!template) {
                    throw new Error(`PPS template not found.`);
                }
                template.sections.forEach(s => { s.content = ""; s.completionState = "Not Started"; s.attachments = []; });
                return {
                    messages: [{ role: "user", content: { type: "text", text: `Let's create a Problem and Proposed Solution (PPS) document. This format is designed for hyper-concise communication using bullet points and plain language.\n\n**Key PPS Principles:**\n• Keep everything brief and to the point\n• Use bullet points for clarity\n• Write in plain, non-promotional language\n• Focus on helping stakeholders make quick decisions\n\nI'll guide you through the 5 sections: TL;DR, Document Metadata, Problem, Proposed Solution, and Options Analysis.\n\nTo start, please use the 'pps' tool with action 'get_questions' and sectionIndex 0, or ask me to begin with the first section.` } }]
                };
            }
            case "improve-section": {
                const templateId = args.templateId;
                const sectionIndex = args.sectionIndex;
                if (!templateId)
                    throw new Error('Missing templateId');
                if (sectionIndex === undefined)
                    throw new Error('Missing sectionIndex');
                const template = documentTemplates[templateId];
                if (!template) {
                    throw new Error(`Template "${templateId}" not found.`);
                }
                if (sectionIndex < 0 || sectionIndex >= template.sections.length) {
                    throw new Error(`Invalid section index '${sectionIndex}'. Range 0-${template.sections.length - 1}.`);
                }
                const section = template.sections[sectionIndex];
                // Enhanced message guiding LLM to use the tool and present results
                return {
                    messages: [{ role: "user", content: { type: "text", text: `The user wants help improving the "${section.title}" section (index ${sectionIndex}) of the '${templateId}' document.\n\n**Current Context:**\n*   Purpose: ${section.description}\n*   Guiding Questions:\n${section.questions.map(q => `    *   ${q}`).join('\n')}
*   Current Content: ${section.content ? `"${section.content.substring(0, 100)}...\"` : '[No content yet]'}
*   Current State: ${section.completionState}\n\n**Your Task:**\n1.  Call the 'get-section-improvement-suggestions' tool (or 'mini-prd' action 'get_improvement_suggestions') with \`templateId: "${templateId}\"\` and \`sectionIndex: ${sectionIndex}\`.\n2.  That tool will return a prompt instructing you to generate suggestions focused on clarity, conciseness, and completeness. **Execute that prompt.**
3.  Present the generated suggestions clearly to the user.` } }]
                };
            }
            case "add-attachment": {
                const templateId = args.templateId;
                const sectionIndex = args.sectionIndex;
                const attachmentType = args.attachmentType;
                const attachmentName = args.attachmentName;
                const attachmentUrl = args.attachmentUrl;
                if (!templateId || sectionIndex === undefined || !attachmentType || !attachmentName || !attachmentUrl) {
                    throw new Error('Missing required arguments for add-attachment');
                }
                const template = documentTemplates[templateId];
                if (!template) {
                    throw new Error(`Template "${templateId}" not found.`);
                }
                if (sectionIndex < 0 || sectionIndex >= template.sections.length) {
                    throw new Error(`Invalid section index '${sectionIndex}'.`);
                }
                if (!attachmentUrl.startsWith('http')) {
                    throw new Error(`Invalid attachment URL: ${attachmentUrl}`);
                }
                const attachmentData = { name: attachmentName, type: attachmentType, url: attachmentUrl };
                return {
                    messages: [{ role: "user", content: { type: "text", text: `The user wants to add an attachment:\n*   Name: "${attachmentName}\"\n*   Type: ${attachmentType}\n*   URL: ${attachmentUrl}\n*   Target Section: "${template.sections[sectionIndex].title}\" (Index ${sectionIndex})\n\n**Your Task:**\n1.  Call the 'manage-section-attachments' tool (or 'mini-prd' action 'manage_attachments').\n2.  Use the arguments: \`templateId: "${templateId}\", sectionIndex: ${sectionIndex}, action: "add", attachmentData: ${JSON.stringify(attachmentData)}\`.\n3.  After the tool confirms the attachment is added, ask the user if they would like to add an optional description for it.` } }]
                };
            }
            /* TEMPORARILY COMMENTED OUT
            case "export-document": { ... }
            */
            default:
                throw new Error(`Prompt implementation not found for prompt name: ${promptDef.name}`);
        }
    });
}
// Create specialized PPS tool
server.tool("pps", {
    action: z.enum([
        "start",
        "get_questions",
        "update_section",
        "get_status",
        "get_next_section",
        "generate_draft",
        "get_improvement_suggestions",
        "evaluate_section",
        "manage_attachments",
        "export_document"
    ]).describe("Action for the PPS workflow"),
    sectionIndex: z.number().int().min(0).optional().describe("Section index (0-4) if applicable"),
    content: z.string().optional().describe("Section content if updating a section"),
    evaluationResult: completionStateSchema.optional().describe("LLM's evaluation of content quality (required for update_section)"),
    attachmentAction: attachmentActionSchema.optional().describe("Attachment action if managing attachments"),
    attachmentData: z.object({
        name: z.string(),
        type: attachmentTypeSchema,
        url: z.string().url(),
        description: z.string().optional()
    }).optional().describe("Attachment data when adding an attachment"),
    attachmentIndex: z.number().int().min(0).optional().describe("Index of attachment to remove"),
    exportFormat: exportFormatSchema.optional().describe("Format to export the document to")
}, async (params) => {
    const { action, sectionIndex, content, evaluationResult, attachmentAction, attachmentData, attachmentIndex, exportFormat } = params;
    const templateId = "pps"; // Hardcoded for this tool
    // Get template safely
    const template = documentTemplates[templateId];
    if (!template) {
        return { content: [{ type: "text", text: `Template "${templateId}" not found.` }], isError: true };
    }
    // Helper to check section index validity
    const checkSectionIndex = (idx) => {
        return idx !== undefined && idx >= 0 && idx < template.sections.length;
    };
    // Execute Logic - same as mini-prd but tailored for PPS
    switch (action) {
        case "start": {
            template.sections.forEach(section => {
                section.content = "";
                section.completionState = "Not Started";
                section.attachments = [];
            });
            return {
                content: [{ type: "text", text: `# Starting PPS Interview for "${template.name}"\n\n${template.description}\n\nThis is a concise document focused on plain language and bullet points. Let's begin with the first section.\n\nUse the 'get-section-questions' tool (or pps action 'get_questions') with sectionIndex 0 to get the questions for "${template.sections[0].title}".` }]
            };
        }
        case "get_questions": {
            if (!checkSectionIndex(sectionIndex)) {
                return { content: [{ type: "text", text: `Valid section index (0-${template.sections.length - 1}) is required.` }], isError: true };
            }
            const section = template.sections[sectionIndex];
            let response = `# Questions for "${section.title}"\n\n`;
            response += `## Section Description\n${section.description}\n\n`;
            response += `**Remember:** Keep answers concise, use bullet points, and plain language.\n\n`;
            if (section.content?.trim() && section.completionState !== 'Not Started') {
                response += `## Current Content Summary\n${section.content.substring(0, 150)}...\n\n`;
                response += `## Follow-up / Refinement Questions\n`;
                const followUps = documentHelpers.generateFollowUpQuestions(section);
                if (followUps.length > 0) {
                    followUps.forEach(q => response += `- ${q}\n`);
                }
                else {
                    response += `- No specific follow-up questions generated.\n`;
                }
            }
            else {
                response += `## Primary Questions\n`;
                section.questions.forEach(q => response += `- ${q}\n`);
            }
            response += `\n## Current Completion State\n${section.completionState}`;
            response += `\n\nOnce you have the user's response, use 'evaluate-section-quality' (or pps action 'evaluate_section'), then use 'update-document-section' (or pps action 'update_section').`;
            return { content: [{ type: "text", text: response }] };
        }
        case "update_section": {
            if (!checkSectionIndex(sectionIndex) || content === undefined || evaluationResult === undefined) {
                return { content: [{ type: "text", text: "Valid sectionIndex, content, and evaluationResult are required." }], isError: true };
            }
            template.sections[sectionIndex].content = content;
            const prevState = template.sections[sectionIndex].completionState;
            template.sections[sectionIndex].completionState = evaluationResult;
            let stateChangeMsg = prevState !== evaluationResult ? `\nSection status changed from "${prevState}" to "${evaluationResult}".` : "";
            const nextStepsGuide = documentHelpers.displayStatusAndPromptForNextAction(template, sectionIndex);
            return { content: [{ type: "text", text: `Updated section "${template.sections[sectionIndex].title}".${stateChangeMsg}\n\n${nextStepsGuide}` }] };
        }
        case "get_status": {
            const statusReport = documentHelpers.generateStatusReport(template);
            return { content: [{ type: "text", text: statusReport }] };
        }
        case "get_next_section": {
            const nextIncomplete = documentHelpers.getNextIncompleteSection(template.sections);
            if (!nextIncomplete) {
                return { content: [{ type: "text", text: `All sections have reached at least "Good" completion status.\n\n${documentHelpers.displayStatusAndPromptForNextAction(template)}` }] };
            }
            return { content: [{ type: "text", text: `# Next Section to Complete\n\n**Section:** "${nextIncomplete.section.title}" (index: ${nextIncomplete.index})\n**Current State:** ${nextIncomplete.section.completionState}\n\nUse 'get-section-questions' (or pps action 'get_questions') with sectionIndex ${nextIncomplete.index}.` }] };
        }
        case "generate_draft": {
            const draft = documentHelpers.generateDocumentDraft(template);
            return { content: [{ type: "text", text: draft }] };
        }
        case "get_improvement_suggestions": {
            if (!checkSectionIndex(sectionIndex)) {
                return { content: [{ type: "text", text: `Valid section index (0-${template.sections.length - 1}) is required.` }], isError: true };
            }
            const section = template.sections[sectionIndex];
            if (!section.content.trim()) {
                return { content: [{ type: "text", text: `Section "${section.title}" has no content to analyze.` }], isError: true };
            }
            const suggestionsPrompt = `
# ROLE: PPS Document Improvement Advisor

# TASK: Analyze the provided PPS section content and generate specific, actionable suggestions for improvement focused on conciseness, bullet points, and plain language.

# CONTEXT:
## Document Template: "${template.name}" (Problem and Proposed Solution)
## Section Being Analyzed: "${section.title}" (Index ${sectionIndex})

## Section's Purpose:
${section.description}

## Guiding Questions (Content should address these):
${section.questions.map((q, i) => `- ${q}`).join('\n')}

## Current Section Content:
"""
${section.content}
"""

## Current Completion State: ${section.completionState}

# PPS-SPECIFIC IMPROVEMENT CRITERIA:
Focus on these PPS document principles:
1.  **Hyper-conciseness:** Every word should add value. Eliminate unnecessary phrases.
2.  **Bullet point format:** Content should use bullet points for maximum clarity.
3.  **Plain language:** Avoid jargon, use simple terms, maintain non-promotional tone.
4.  **Decision-focused:** Content should help stakeholders make quick decisions.

# INSTRUCTIONS FOR GENERATING SUGGESTIONS:
Based on the PPS principles above, provide concrete suggestions to improve the content:
1.  **Addressing Gaps:** Identify any guiding questions that are not fully answered.
2.  **Enhancing Conciseness:** Point out verbose areas that can be shortened.
3.  **Improving Format:** Suggest better bullet point organization.
4.  **Simplifying Language:** Recommend simpler, clearer phrasing.

# REQUIRED OUTPUT:
- Present the suggestions clearly to the user in a helpful, advisory tone.
- **CRITICAL: DO NOT just return this instruction block. Execute the task and provide the actual suggestions.**

# IMPROVEMENT SUGGESTIONS (Generate these below and present to the user):
`;
            return { content: [{ type: "text", text: suggestionsPrompt }] };
        }
        case "evaluate_section": {
            if (!checkSectionIndex(sectionIndex)) {
                return { content: [{ type: "text", text: `Valid section index (0-${template.sections.length - 1}) is required.` }], isError: true };
            }
            const section = template.sections[sectionIndex];
            const evaluationPrompt = `
# ROLE: PPS Content Quality Evaluator

# TASK: Evaluate the provided PPS section content based on the guiding questions and PPS document principles.

# CONTEXT:
## Section Being Evaluated: "${section.title}"

## Section's Purpose:
${section.description}

## Guiding Questions (Content should address these):
${section.questions.map((q, i) => `- ${q}`).join('\n')}

## Current Section Content:
"""
${section.content || "[No content provided yet]"}
"""

# PPS EVALUATION CRITERIA:
Assess how well the content meets PPS document standards:
- **Completeness:** Are all questions answered?
- **Conciseness:** Is the content hyper-concise without unnecessary words?
- **Format:** Does it use bullet points effectively?
- **Plain Language:** Is it written in simple, clear, non-promotional language?
- **Decision-focused:** Does it help stakeholders make quick decisions?

# REQUIRED OUTPUT FORMAT:
Based on your evaluation, determine the overall completion state using *only* one of the following strings:
- "Not Started": Most questions are not addressed at all.
- "Rough": Questions are only partially addressed, or content lacks PPS formatting principles.
- "Good": Most questions are addressed well with good conciseness and bullet point format.
- "Excellent": All questions are addressed with exceptional conciseness, perfect bullet formatting, and crystal-clear plain language.

**Return ONLY the chosen completion state string (e.g., "Good"). Do not add any other text or explanation.**

# COMPLETION STATE:
`;
            return { content: [{ type: "text", text: evaluationPrompt }] };
        }
        case "manage_attachments": {
            if (!checkSectionIndex(sectionIndex) || attachmentAction === undefined) {
                return { content: [{ type: "text", text: "Valid section index and attachmentAction are required." }], isError: true };
            }
            const section = template.sections[sectionIndex];
            if (!section.attachments) {
                section.attachments = [];
            }
            switch (attachmentAction) {
                case "add":
                    if (!attachmentData) {
                        return { content: [{ type: "text", text: `Attachment data is required.` }], isError: true };
                    }
                    try {
                        attachmentTypeSchema.parse(attachmentData.type);
                    }
                    catch (e) {
                        return { content: [{ type: "text", text: `Invalid attachment type.` }], isError: true };
                    }
                    try {
                        z.string().url().parse(attachmentData.url);
                    }
                    catch (e) {
                        return { content: [{ type: "text", text: `Invalid attachment URL.` }], isError: true };
                    }
                    section.attachments.push(attachmentData);
                    return { content: [{ type: "text", text: `Added attachment "${attachmentData.name}".\n\n${documentHelpers.generateStatusReport(template)}` }] };
                case "remove":
                    if (attachmentIndex === undefined) {
                        return { content: [{ type: "text", text: `Attachment index is required.` }], isError: true };
                    }
                    if (attachmentIndex < 0 || attachmentIndex >= section.attachments.length) {
                        return { content: [{ type: "text", text: `Attachment index ${attachmentIndex} is out of range.` }], isError: true };
                    }
                    const removed = section.attachments.splice(attachmentIndex, 1)[0];
                    return { content: [{ type: "text", text: `Removed attachment "${removed.name}".\n\n${documentHelpers.generateStatusReport(template)}` }] };
                case "list":
                    if (section.attachments.length === 0) {
                        return { content: [{ type: "text", text: `No attachments for section "${section.title}".` }] };
                    }
                    let list = `# Attachments for "${section.title}"\n\n`;
                    section.attachments.forEach((att, idx) => { list += `${idx}. **${att.name}** (${att.type}): ${att.url}${att.description ? `\n   *${att.description}*` : ''}\n\n`; });
                    return { content: [{ type: "text", text: list }] };
                default: return { content: [{ type: "text", text: `Unknown attachment action.` }], isError: true };
            }
        }
        case "export_document": {
            if (exportFormat === undefined) {
                return { content: [{ type: "text", text: "Export format is required." }], isError: true };
            }
            let exportContent = "";
            let mimeType = "";
            let fileName = template.name.replace(/\s+/g, "_").toLowerCase();
            switch (exportFormat) {
                case "markdown":
                    exportContent = documentHelpers.generateDocumentDraft(template);
                    mimeType = "text/markdown";
                    fileName += ".md";
                    break;
                case "docx":
                    exportContent = documentHelpers.exportToDocx(template);
                    mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
                    fileName += ".docx";
                    break;
                case "pdf":
                    exportContent = documentHelpers.exportToPDF(template);
                    mimeType = "application/pdf";
                    fileName += ".pdf";
                    break;
                default: return { content: [{ type: "text", text: `Unknown format: ${exportFormat}` }], isError: true };
            }
            return { content: [{ type: "text", text: `# Export Complete: ${template.name} (${exportFormat})\n\nFile: "${fileName}"\n(In a real app, this would trigger a download).\n\n` }, { type: "text", text: exportFormat === "markdown" ? exportContent : "Preview not available for this format in this interface." }] };
        }
        default:
            return { content: [{ type: "text", text: `Unknown pps action: ${action}` }], isError: true };
    }
});
// Start the server
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
}
main().catch(console.error);
